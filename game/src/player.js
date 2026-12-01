// The wanderer: movement, the swing of the tool, health and hunger, and the pack
// of gathered things carried on the back.

import { FOOD, PLAYER, WORLD } from './config.js';
import { clamp } from './random.js';
import { inPond } from './world.js';

export const RESOURCES = ['wood', 'stone', 'berry', 'fiber', 'stew', 'pelt'];

export function makePlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 0, // radians, toward the mouse
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    swingAt: -10, // elapsed time of the last swing
    swingSide: 1,
    hurtAt: -10,
    walkCycle: 0,
    pack: { wood: 0, stone: 0, berry: 0, fiber: 0, stew: 0, pelt: 0 },
    gathered: 0,
  };
}

/** Move by the input vector, sliding around the pond and staying inside the valley. */
export function movePlayer(player, input, dt) {
  const length = Math.hypot(input.moveX, input.moveY);
  if (length > 0.01) {
    const scale = PLAYER.speed / Math.max(1, length);
    player.vx = input.moveX * scale;
    player.vy = input.moveY * scale;
    player.walkCycle += dt * 9;
  } else {
    player.vx = 0;
    player.vy = 0;
  }
  let nextX = clamp(player.x + player.vx * dt, 40, WORLD.width - 40);
  let nextY = clamp(player.y + player.vy * dt, 40, WORLD.height - 40);
  if (inPond(nextX, nextY, 6)) {
    // Slide along the shore: try each axis on its own.
    if (!inPond(nextX, player.y, 6)) nextY = player.y;
    else if (!inPond(player.x, nextY, 6)) nextX = player.x;
    else {
      nextX = player.x;
      nextY = player.y;
    }
  }
  player.x = nextX;
  player.y = nextY;
  player.facing = Math.atan2(input.aimY - player.y, input.aimX - player.x);
}

/** Hunger always drains; an empty belly starts eating health instead. */
export function drainStats(player, dt, nearFire) {
  player.hunger = clamp(player.hunger - PLAYER.hungerPerSecond * dt, 0, PLAYER.maxHunger);
  if (player.hunger <= 0) {
    player.health = clamp(player.health - PLAYER.starveDamagePerSecond * dt, 0, PLAYER.maxHealth);
  } else if (nearFire && player.hunger > PLAYER.healHungerThreshold) {
    player.health = clamp(player.health + PLAYER.healPerSecond * dt, 0, PLAYER.maxHealth);
  }
}

/** Eat the best food in the pack (stew before raw berries). Returns what was eaten, or null. */
export function eatBestFood(player) {
  for (const food of ['stew', 'berry']) {
    if (player.pack[food] > 0) {
      player.pack[food] -= 1;
      player.hunger = clamp(player.hunger + FOOD[food].hunger, 0, PLAYER.maxHunger);
      player.health = clamp(player.health + FOOD[food].health, 0, PLAYER.maxHealth);
      return food;
    }
  }
  return null;
}

/** Can the pack pay this cost? Costs are {resource: amount} maps. */
export function canAfford(player, cost) {
  for (const [resource, amount] of Object.entries(cost)) {
    if ((player.pack[resource] || 0) < amount) return false;
  }
  return true;
}

export function payCost(player, cost) {
  for (const [resource, amount] of Object.entries(cost)) {
    player.pack[resource] -= amount;
  }
}

/** Is the swing animation mid-arc right now? */
export function isSwinging(player, elapsed) {
  return elapsed - player.swingAt < PLAYER.swingSeconds;
}

/** Swing progress 0..1 for the renderer's arm arc. */
export function swingProgress(player, elapsed) {
  return clamp((elapsed - player.swingAt) / PLAYER.swingSeconds, 0, 1);
}
