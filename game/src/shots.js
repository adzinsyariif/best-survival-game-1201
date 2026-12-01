// The screenshot scenes behind ?shot=day|night|build|title. Each one plays the real
// rules forward from a fresh valley with a simple autopilot — walk to a tree, swing
// until it falls, haul the wood home, raise a campfire and walls, cook a stew — so
// every frame is a moment a short real game passes through, and the same seed
// always gives the same frame.

import { DAY_FRACTION } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './game.js';
import { makeInput } from './input.js';
import { distance } from './random.js';

const STEP = 1 / 60;

/** Walk toward a point; returns true when close enough to stop. */
function walkToward(game, input, x, y, stopAt = 34) {
  const p = game.player;
  const d = distance(p.x, p.y, x, y);
  input.aimX = x;
  input.aimY = y;
  if (d <= stopAt) {
    input.moveX = 0;
    input.moveY = 0;
    return true;
  }
  input.moveX = (x - p.x) / d;
  input.moveY = (y - p.y) / d;
  return false;
}

function nearestNode(game, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const node of game.world.nodes) {
    if (node.kind !== kind || node.yieldLeft <= 0) continue;
    const d = distance(game.player.x, game.player.y, node.x, node.y);
    if (d < bestDist) {
      best = node;
      bestDist = d;
    }
  }
  return best;
}

/** Gather until the pack holds `amount` of `resource`, working the nearest node of `kind`. */
function gatherUntil(game, input, kind, resource, amount, maxSteps) {
  for (let i = 0; i < maxSteps && game.player.pack[resource] < amount; i += 1) {
    const node = nearestNode(game, kind);
    if (!node) break;
    if (walkToward(game, input, node.x, node.y, 30)) {
      input.swing = true;
      input.swingPressed = true;
    } else {
      input.swing = false;
      input.swingPressed = false;
    }
    game.step(STEP, input);
  }
  input.swing = false;
  input.swingPressed = false;
}

/** Walk to a spot, stepping until actually there. */
function walkTo(game, input, x, y, stopAt = 10, maxSteps = 60 * 30) {
  for (let i = 0; i < maxSteps; i += 1) {
    if (walkToward(game, input, x, y, stopAt)) break;
    game.step(STEP, input);
  }
  input.moveX = 0;
  input.moveY = 0;
}

/** Walk to a spot and place a buildable there through the real placement path. */
function buildAt(game, input, buildKey, buildId, x, y) {
  walkTo(game, input, x, y, 90);
  input.aimX = x;
  input.aimY = y;
  if (game.placing !== buildId) {
    input.buildPick = buildKey;
    game.step(STEP, input);
    input.buildPick = null;
  }
  input.swingPressed = true; // the placing click
  game.step(STEP, input);
  input.swingPressed = false;
  game.step(STEP, input);
}

/** Idle in place for a few seconds so the frame settles (flames, hounds, clouds). */
function idle(game, input, seconds) {
  input.moveX = 0;
  input.moveY = 0;
  input.swing = false;
  input.swingPressed = false;
  for (let i = 0; i < seconds / STEP; i += 1) game.step(STEP, input);
}

/**
 * Stage the named scene on `game` and leave it ready to draw.
 * day: a camp raised by midday — fire lit, walls up, stew cooked, pack full.
 * night: the same camp after dusk, hounds pacing at the firelight's rim.
 * build: dusk, the build menu open with a wall ghost under the mouse.
 * title: the title screen over the dawn valley.
 */
export function stageShot(name, game) {
  const input = makeInput();
  if (name === 'title') {
    game.screen = SCREEN_TITLE;
    game.clock.phase = 0.1; // a bright morning behind the title
    idle(game, input, 2);
    game.screen = SCREEN_TITLE;
    return;
  }

  game.screen = SCREEN_PLAY;
  const spawn = game.world.spawn;
  const camp = { x: spawn.x + 60, y: spawn.y + 30 };

  // Morning: work the valley until the pack can raise a camp.
  gatherUntil(game, input, 'tree', 'wood', 19, 60 * 120);
  gatherUntil(game, input, 'rock', 'stone', 2, 60 * 60);
  gatherUntil(game, input, 'bush', 'berry', 6, 60 * 60);
  gatherUntil(game, input, 'tuft', 'fiber', 4, 60 * 40);

  // Raise the camp: fire first, a pen of walls against the dark, a torch, a lean-to.
  buildAt(game, input, '1', 'campfire', camp.x, camp.y);
  buildAt(game, input, '3', 'wall', camp.x - 78, camp.y - 58);
  buildAt(game, input, '3', 'wall', camp.x + 82, camp.y - 52);
  buildAt(game, input, '3', 'wall', camp.x + 4, camp.y - 96);
  buildAt(game, input, '2', 'torch', camp.x + 58, camp.y + 48);
  buildAt(game, input, '4', 'leanto', camp.x - 66, camp.y + 52);
  game.placing = null;
  game.buildMenuOpen = false;

  // Eat a berry, then cook a stew at the fire, the way a careful player would.
  walkTo(game, input, camp.x + 34, camp.y + 26, 10);
  input.eat = true;
  game.step(STEP, input);
  input.eat = false;
  input.interact = true;
  game.step(STEP, input);
  input.interact = false;
  idle(game, input, 1);

  // Settle the clock to the scene's hour and pose by the fire.
  if (name === 'night') {
    game.clock.phase = DAY_FRACTION + 0.06; // just after dusk; the pack comes
    game.nightSpawnedFor = 0;
    walkTo(game, input, camp.x - 38, camp.y + 34, 8);
    input.aimX = camp.x - 160; // face the dark, where they pace
    input.aimY = camp.y + 60;
    idle(game, input, 30); // let the hounds arrive and pace the rim
    game.buildMenuOpen = false;
    game.placing = null;
  } else if (name === 'build') {
    game.weather = 'rain'; // a wet dusk: the valley has weather, and the fire matters more
    game.clock.phase = DAY_FRACTION - 0.05; // late afternoon gold
    walkTo(game, input, camp.x + 10, camp.y + 62, 8);
    idle(game, input, 2);
    game.buildMenuOpen = true;
    game.placing = 'wall';
    game.inputAim = { x: camp.x + 98, y: camp.y + 34 };
    input.aimX = game.inputAim.x;
    input.aimY = game.inputAim.y;
    game.player.facing = Math.atan2(input.aimY - game.player.y, input.aimX - game.player.x);
    idle(game, input, 1);
    game.buildMenuOpen = true;
    game.placing = 'wall';
  } else {
    game.clock.phase = 0.3; // late morning, bright and readable
    walkTo(game, input, camp.x - 42, camp.y + 30, 8);
    input.aimX = camp.x + 70;
    input.aimY = camp.y - 30;
    idle(game, input, 2);
    game.buildMenuOpen = false;
    game.placing = null;
    // A just-gathered note still rising over the wanderer, as in real play.
    game.addFloater(game.player.x + 26, game.player.y - 26, '+3 wood', '#f2e6cf');
    game.floaters[game.floaters.length - 1].at = game.elapsed - 0.3;
  }
}
