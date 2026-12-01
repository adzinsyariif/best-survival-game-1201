// Duskbound's rules in one place: the wanderer gathers by day, builds a firelit
// camp, cooks, and holds the Gloomhounds off by night. Survive as many dawns as
// you can. This module owns the state; render.js only draws it.

import { BUILDABLES, buildableById, collideWalls, inLight, lightSources, tryBuild } from './building.js';
import { HOUND, PLAYER } from './config.js';
import { edgeSpawn, hitHound, houndCountForNight, makeHound, stepHound } from './creatures.js';
import { drainStats, eatBestFood, makePlayer, movePlayer } from './player.js';
import { clamp, distance, makeRandom } from './random.js';
import { advanceClock, generateWorld, isNight, makeClock, regrowNodes, weatherForDay } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const REGROW_SECONDS = 70;
const SLEEP_HUNGER_COST = 22;
const SLEEP_HEAL = 28;

export class Game {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.random = makeRandom(this.seed);
    this.world = generateWorld(this.seed);
    this.clock = makeClock();
    this.player = makePlayer(this.world.spawn);
    this.structures = [];
    this.hounds = [];
    this.screen = SCREEN_TITLE;
    this.elapsed = 0;
    this.weather = weatherForDay(this.seed, 1);
    this.placing = null; // buildable id being placed, or null
    this.buildMenuOpen = false;
    this.message = '';
    this.messageAt = -10;
    this.nightSpawnedFor = 0; // the day number whose night pack already came
    this.floaters = []; // little "+2 wood" texts that rise and fade
    this.pelts = 0;
    this.bestDays = 0;
    this.camera = { x: this.player.x, y: this.player.y };
    this.inputAim = { x: this.player.x + 40, y: this.player.y };
  }

  get score() {
    return (this.clock.day - 1) * 100 + this.pelts * 25 + this.player.gathered * 2;
  }

  say(text) {
    this.message = text;
    this.messageAt = this.elapsed;
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, at: this.elapsed });
    if (this.floaters.length > 14) this.floaters.shift();
  }

  /** One fixed step of the whole game under one input. */
  step(dt, input) {
    if (this.screen === SCREEN_TITLE) {
      if (input.start) {
        this.screen = SCREEN_PLAY;
        this.say('Gather wood and stone before dusk. The hounds come at night.');
      }
      return;
    }
    if (this.screen === SCREEN_OVER) {
      if (input.restart) {
        const best = Math.max(this.bestDays, this.clock.day - 1);
        this.reset();
        this.bestDays = best;
        this.screen = SCREEN_PLAY;
      }
      return;
    }

    this.elapsed += dt;
    this.inputAim = { x: input.aimX, y: input.aimY };
    const clockEvents = advanceClock(this.clock, dt);
    if (clockEvents.dawned) {
      this.weather = weatherForDay(this.seed, this.clock.day);
      this.say(`Dawn of day ${this.clock.day}. The hounds melt away.`);
    }
    if (clockEvents.dusked) this.say('Dusk. Get to the firelight — the Gloomhounds are coming.');

    const lights = lightSources(this.structures);
    const nearFire = inLight(lights, this.player.x, this.player.y);

    this.handleBuildInput(input);
    movePlayer(this.player, input, dt);
    collideWalls(this.structures, this.player, PLAYER.radius);
    drainStats(this.player, dt, nearFire);
    if (input.eat) {
      const ate = eatBestFood(this.player);
      if (ate) this.addFloater(this.player.x, this.player.y - 30, ate === 'stew' ? 'Warm stew' : 'Berries', '#f6b352');
    }
    if (input.interact) this.interact();
    if (input.swingPressed || input.swing) this.swing();

    regrowNodes(this.world, this.elapsed);
    this.stepHounds(dt, lights);
    this.floaters = this.floaters.filter((f) => this.elapsed - f.at < 1.4);

    this.camera.x += (this.player.x - this.camera.x) * Math.min(1, dt * 5);
    this.camera.y += (this.player.y - this.camera.y) * Math.min(1, dt * 5);

    if (this.player.health <= 0) {
      this.bestDays = Math.max(this.bestDays, this.clock.day - 1);
      this.screen = SCREEN_OVER;
    }
  }

  handleBuildInput(input) {
    if (input.buildMenu) this.buildMenuOpen = !this.buildMenuOpen;
    if (input.cancel) {
      this.placing = null;
      this.buildMenuOpen = false;
    }
    if (input.buildPick) {
      const spec = BUILDABLES.find((b) => b.key === input.buildPick);
      if (spec) {
        this.placing = this.placing === spec.id ? null : spec.id;
        this.buildMenuOpen = true;
      }
    }
    if (this.placing && input.swingPressed) {
      const spec = buildableById(this.placing);
      const dist = distance(this.player.x, this.player.y, input.aimX, input.aimY);
      if (dist <= PLAYER.buildRange) {
        const angle = spec.id === 'wall' ? this.player.facing + Math.PI / 2 : 0;
        const built = tryBuild(this.player, this.structures, spec.id, input.aimX, input.aimY, angle, this.elapsed);
        if (built) {
          this.addFloater(input.aimX, input.aimY - 24, `${spec.name} built`, '#f2e6cf');
          if (spec.id !== 'wall') this.placing = null;
        } else {
          this.say(`Not enough for a ${spec.name.toLowerCase()} yet.`);
        }
      }
      input.swingPressed = false; // placing uses the click; do not also swing
    }
  }

  /** E near things: cook at a campfire, or sleep in a lean-to. */
  interact() {
    for (const s of this.structures) {
      if (distance(this.player.x, this.player.y, s.x, s.y) > 62) continue;
      if (s.kind === 'campfire') {
        if (this.player.pack.berry >= 2) {
          this.player.pack.berry -= 2;
          this.player.pack.stew += 1;
          this.addFloater(s.x, s.y - 30, 'Berry stew cooked', '#f6b352');
        } else {
          this.say('Cooking takes 2 berries. Gather more from the bushes.');
        }
        return;
      }
      if (s.kind === 'leanto') {
        if (isNight(this.clock)) {
          this.sleepToDawn();
        } else {
          this.say('Rest comes at night. There is gathering to do.');
        }
        return;
      }
    }
    this.say('Nothing to do here. E works at a campfire or a lean-to.');
  }

  sleepToDawn() {
    const nightLeft = 1 - this.clock.phase;
    this.clock.phase = 0.02;
    this.clock.day += 1;
    this.elapsed += nightLeft * 240;
    this.player.hunger = clamp(this.player.hunger - SLEEP_HUNGER_COST, 0, PLAYER.maxHunger);
    this.player.health = clamp(this.player.health + SLEEP_HEAL, 0, PLAYER.maxHealth);
    this.hounds = this.hounds.filter((h) => h.dead);
    this.weather = weatherForDay(this.seed, this.clock.day);
    this.say(`You slept through the night. Dawn of day ${this.clock.day}.`);
  }

  /** One swing of the tool: works a node in front of the wanderer, or strikes a hound. */
  swing() {
    if (this.elapsed - this.player.swingAt < PLAYER.swingSeconds) return;
    this.player.swingAt = this.elapsed;
    this.player.swingSide *= -1;
    const reachX = this.player.x + Math.cos(this.player.facing) * PLAYER.swingRange;
    const reachY = this.player.y + Math.sin(this.player.facing) * PLAYER.swingRange;

    for (const hound of this.hounds) {
      if (hound.dead) continue;
      if (distance(reachX, reachY, hound.x, hound.y) < 34) {
        if (hitHound(hound, this.player.x, this.player.y, this.elapsed)) {
          this.pelts += 1;
          this.player.pack.pelt += 1;
          this.addFloater(hound.x, hound.y - 22, 'Gloom pelt', '#c9b8e8');
        }
        return;
      }
    }

    // The swing is an arc, not a point: the best node within reach and roughly
    // in front of the wanderer takes the hit.
    let nearest = null;
    let nearestScore = Infinity;
    for (const node of this.world.nodes) {
      if (node.yieldLeft <= 0) continue;
      const d = distance(this.player.x, this.player.y, node.x, node.y);
      if (d > PLAYER.gatherRange + node.radius) continue;
      const angleTo = Math.atan2(node.y - this.player.y, node.x - this.player.x);
      let angleDiff = Math.abs(angleTo - this.player.facing) % (Math.PI * 2);
      if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
      if (angleDiff > 1.25) continue;
      const score = d + angleDiff * 30;
      if (score < nearestScore) {
        nearest = node;
        nearestScore = score;
      }
    }
    if (nearest) this.workNode(nearest);
  }

  workNode(node) {
    node.shake = 1;
    node.hitsLeft -= 1;
    if (node.hitsLeft > 0) return;
    const amount = node.yieldLeft;
    node.yieldLeft = 0;
    node.regrowAt = this.elapsed + REGROW_SECONDS;
    this.player.pack[node.resource] += amount;
    this.player.gathered += amount;
    const label = { wood: 'wood', stone: 'stone', berry: 'berries', fiber: 'fiber' }[node.resource];
    this.addFloater(node.x, node.y - node.radius - 8, `+${amount} ${label}`, '#f2e6cf');
  }

  stepHounds(dt, lights) {
    const night = isNight(this.clock);
    if (night && this.nightSpawnedFor !== this.clock.day) {
      this.nightSpawnedFor = this.clock.day;
      const count = houndCountForNight(this.clock.day);
      for (let i = 0; i < count; i += 1) {
        const at = edgeSpawn(this.random, this.player);
        this.hounds.push(makeHound(at.x, at.y));
      }
    }
    for (const hound of this.hounds) {
      const event = stepHound(hound, this.player, lights, night, this.elapsed, dt);
      collideWalls(this.structures, hound, 15);
      if (event === 'bite') {
        this.player.health = clamp(this.player.health - HOUND.biteDamage, 0, PLAYER.maxHealth);
        this.player.hurtAt = this.elapsed;
        // A bite shoves the wanderer a step away from the teeth.
        const dx = this.player.x - hound.x;
        const dy = this.player.y - hound.y;
        const dist = Math.hypot(dx, dy) || 1;
        this.player.x += (dx / dist) * 12;
        this.player.y += (dy / dist) * 12;
        this.addFloater(this.player.x, this.player.y - 34, 'Bitten!', '#ff8a7a');
      }
    }
    // Hounds keep a body's width from each other, so a pack reads as a pack.
    for (let i = 0; i < this.hounds.length; i += 1) {
      for (let j = i + 1; j < this.hounds.length; j += 1) {
        const a = this.hounds[i];
        const b = this.hounds[j];
        if (a.dead || b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && dist < 30) {
          const push = ((30 - dist) / 2) * 0.6;
          a.x -= (dx / dist) * push;
          a.y -= (dy / dist) * push;
          b.x += (dx / dist) * push;
          b.y += (dy / dist) * push;
        }
      }
    }
    // Gone at dawn (fled off the edge) or long dead: drop them.
    this.hounds = this.hounds.filter((h) => {
      if (h.dead) return this.elapsed - h.deathAt < 2.5;
      if (h.fleeing && (h.x < -40 || h.x > 2600)) return false;
      return true;
    });
  }
}
