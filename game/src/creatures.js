// The Gloomhounds: shadow wolves that slip in from the valley's edge after dusk.
// They hunt the wanderer, but firelight is a wall they will not cross — they pace
// at its rim, waiting for the flame to die or the wanderer to stray.

import { HOUND, WORLD } from './config.js';
import { clamp, distance } from './random.js';

export function makeHound(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    health: HOUND.health,
    biteAt: -10,
    hurtAt: -10,
    walkCycle: Math.random() * 6,
    facing: 0,
    fleeing: false,
    dead: false,
    deathAt: 0,
  };
}

/** How many hounds come on a given night: more every day survived. */
export function houndCountForNight(day) {
  return Math.min(HOUND.maxCount, HOUND.firstNightCount + (day - 1) * HOUND.perDayExtra);
}

/** A spawn point on the valley's edge, away from the wanderer. */
export function edgeSpawn(random, player) {
  for (let tries = 0; tries < 12; tries += 1) {
    const side = Math.floor(random() * 4);
    const x = side === 0 ? 30 : side === 1 ? WORLD.width - 30 : random() * WORLD.width;
    const y = side === 2 ? 30 : side === 3 ? WORLD.height - 30 : random() * WORLD.height;
    if (distance(x, y, player.x, player.y) > 520) return { x, y };
  }
  return { x: 30, y: 30 };
}

/**
 * One hound's step. It runs at the wanderer, but stops at the rim of any firelight
 * and circles there. At dawn it flees for the edge and is gone.
 * `lights` is a list of {x, y, radius}. Returns 'bite' when it lands a bite.
 */
export function stepHound(hound, player, lights, night, elapsed, dt) {
  if (hound.dead) return null;
  hound.walkCycle += dt * 11;
  let targetX = player.x;
  let targetY = player.y;
  if (!night) {
    hound.fleeing = true;
    targetX = hound.x < WORLD.width / 2 ? -60 : WORLD.width + 60;
    targetY = hound.y;
  }
  const dx = targetX - hound.x;
  const dy = targetY - hound.y;
  const dist = Math.hypot(dx, dy) || 1;
  hound.facing = Math.atan2(dy, dx);

  // Firelight check: the next step must not enter a lit circle (unless fleeing).
  let speed = HOUND.speed * (hound.fleeing ? 1.25 : 1);
  let stepX = (dx / dist) * speed * dt;
  let stepY = (dy / dist) * speed * dt;
  // Close enough to bite is close enough: never pile onto the wanderer's own spot.
  if (!hound.fleeing && dist < HOUND.radius + 15) {
    stepX = 0;
    stepY = 0;
  }
  if (!hound.fleeing) {
    for (const light of lights) {
      const nextDist = distance(hound.x + stepX, hound.y + stepY, light.x, light.y);
      if (nextDist < light.radius) {
        // Pace along the rim instead of crossing it.
        const rimAngle = Math.atan2(hound.y - light.y, hound.x - light.x) + dt * 0.9;
        hound.x = light.x + Math.cos(rimAngle) * light.radius;
        hound.y = light.y + Math.sin(rimAngle) * light.radius;
        hound.facing = rimAngle + Math.PI / 2;
        return null;
      }
    }
  }
  hound.x += stepX;
  hound.y += stepY;

  if (!hound.fleeing && dist < HOUND.radius + 16 && elapsed - hound.biteAt >= HOUND.biteCooldownSeconds) {
    hound.biteAt = elapsed;
    return 'bite';
  }
  return null;
}

/** A swing lands on a hound: knock it back, and kill it on the last hit. */
export function hitHound(hound, fromX, fromY, elapsed) {
  hound.health -= 1;
  hound.hurtAt = elapsed;
  const dx = hound.x - fromX;
  const dy = hound.y - fromY;
  const dist = Math.hypot(dx, dy) || 1;
  hound.x = clamp(hound.x + (dx / dist) * 26, 10, WORLD.width - 10);
  hound.y = clamp(hound.y + (dy / dist) * 26, 10, WORLD.height - 10);
  if (hound.health <= 0) {
    hound.dead = true;
    hound.deathAt = elapsed;
    return true;
  }
  return false;
}
