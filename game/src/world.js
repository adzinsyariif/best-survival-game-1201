// The valley itself: where the trees, rocks, berry bushes and fiber tufts stand,
// the pond in the south-east, and the clock that turns day into night.

import { CYCLE_SECONDS, DAY_FRACTION, NODE_YIELD, WORLD } from './config.js';
import { intIn, makeRandom, range } from './random.js';

export const NODE_KINDS = ['tree', 'rock', 'bush', 'tuft'];

/** How many of each node the valley starts with. */
const NODE_COUNTS = { tree: 46, rock: 26, bush: 20, tuft: 34 };

/** The pond: a decorative ellipse the wanderer walks around, not through. */
export const POND = { x: 1960, y: 1330, rx: 300, ry: 190 };

/** A fresh valley for a seed: nodes scattered away from the spawn clearing and the pond. */
export function generateWorld(seed) {
  const random = makeRandom(seed);
  const nodes = [];
  const spawn = { x: WORLD.width / 2, y: WORLD.height / 2 };
  for (const kind of NODE_KINDS) {
    for (let i = 0; i < NODE_COUNTS[kind]; i += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = range(random, 90, WORLD.width - 90);
        y = range(random, 90, WORLD.height - 90);
        tries += 1;
      } while (tries < 24 && (nearSpawn(x, y, spawn) || inPond(x, y, 30) || crowded(nodes, x, y)));
      nodes.push(makeNode(kind, x, y, random));
    }
  }
  // Decorative grass blades, flowers, mushrooms and pebbles, drawn once into the ground.
  const deco = [];
  for (let i = 0; i < 560; i += 1) {
    const roll = random();
    deco.push({
      x: range(random, 20, WORLD.width - 20),
      y: range(random, 20, WORLD.height - 20),
      kind: roll < 0.62 ? 'blade' : roll < 0.8 ? 'flower' : roll < 0.9 ? 'shroom' : 'pebble',
      lean: range(random, -0.4, 0.4),
      size: range(random, 5, 10),
      hue: intIn(random, 0, 2),
    });
  }
  return { nodes, deco, spawn };
}

function makeNode(kind, x, y, random) {
  const spec = NODE_YIELD[kind];
  return {
    kind,
    x,
    y,
    radius: kind === 'tree' ? 26 : kind === 'rock' ? 20 : kind === 'bush' ? 17 : 12,
    hitsLeft: spec.hits,
    maxHits: spec.hits,
    yieldLeft: spec.amount,
    resource: spec.resource,
    sway: range(random, 0, Math.PI * 2),
    size: range(random, 0.85, 1.2),
    regrowAt: 0,
    shake: 0,
  };
}

function nearSpawn(x, y, spawn) {
  const dx = x - spawn.x;
  const dy = y - spawn.y;
  return dx * dx + dy * dy < 150 * 150;
}

export function inPond(x, y, pad = 0) {
  const dx = (x - POND.x) / (POND.rx + pad);
  const dy = (y - POND.y) / (POND.ry + pad);
  return dx * dx + dy * dy < 1;
}

function crowded(nodes, x, y) {
  for (const node of nodes) {
    const dx = node.x - x;
    const dy = node.y - y;
    if (dx * dx + dy * dy < 58 * 58) return true;
  }
  return false;
}

/**
 * The day/night clock. `phase` runs 0..1 over one cycle: 0 is dawn, DAY_FRACTION is dusk,
 * and the rest of the cycle is night. `day` counts dawns survived, starting at 1.
 */
export function makeClock() {
  return { phase: 0.06, day: 1, elapsed: 0 };
}

export function advanceClock(clock, dt) {
  clock.elapsed += dt;
  const before = clock.phase;
  clock.phase += dt / CYCLE_SECONDS;
  if (clock.phase >= 1) {
    clock.phase -= 1;
    clock.day += 1;
  }
  return { dawned: before > clock.phase, dusked: before < DAY_FRACTION && clock.phase >= DAY_FRACTION };
}

export function isNight(clock) {
  return clock.phase >= DAY_FRACTION;
}

/** How dark it is, 0 at noon to 1 in deep night, easing through dawn and dusk. */
export function darkness(clock) {
  const p = clock.phase;
  if (p < 0.06) return 0.55 - (p / 0.06) * 0.55; // dawn lifts
  if (p < DAY_FRACTION - 0.07) return 0;
  if (p < DAY_FRACTION + 0.03) return ((p - (DAY_FRACTION - 0.07)) / 0.1) * 0.92; // dusk falls
  if (p > 0.94) return 0.92 - ((p - 0.94) / 0.06) * 0.37; // pre-dawn
  return 0.92;
}

/** A short label for the time of day, for the HUD dial. */
export function phaseLabel(clock) {
  const p = clock.phase;
  if (p < 0.08) return 'Dawn';
  if (p < DAY_FRACTION - 0.08) return 'Day';
  if (p < DAY_FRACTION + 0.02) return 'Dusk';
  return 'Night';
}

/** Weather for a day: some days it rains, which only changes the mood (and the light). */
export function weatherForDay(seed, day) {
  const random = makeRandom(seed * 7919 + day * 104729);
  return random() < 0.3 ? 'rain' : 'clear';
}

/** Worked-out nodes grow back after a while so a long run never starves the valley bare. */
export function regrowNodes(world, elapsedSeconds) {
  for (const node of world.nodes) {
    if (node.yieldLeft <= 0 && node.regrowAt > 0 && elapsedSeconds >= node.regrowAt) {
      const spec = NODE_YIELD[node.kind];
      node.hitsLeft = spec.hits;
      node.yieldLeft = spec.amount;
      node.regrowAt = 0;
    }
    if (node.shake > 0) node.shake = Math.max(0, node.shake - 0.06);
  }
}
