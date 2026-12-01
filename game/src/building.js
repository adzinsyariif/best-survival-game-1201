// What the wanderer can raise from gathered things: a campfire to cook and heal by,
// a torch post to widen the light, a plank wall to pen the hounds out, and a lean-to
// to sleep the dangerous hours away.

import { canAfford, payCost } from './player.js';
import { distance } from './random.js';

export const BUILDABLES = [
  {
    id: 'campfire',
    name: 'Campfire',
    key: '1',
    cost: { wood: 3, stone: 2 },
    blurb: 'Cook berries into stew. Firelight holds the hounds back and mends you while you are fed.',
    lightRadius: 185,
    solid: false,
  },
  {
    id: 'torch',
    name: 'Torch post',
    key: '2',
    cost: { wood: 2, fiber: 1 },
    blurb: 'A smaller, cheaper light to stretch the safe ground around your camp.',
    lightRadius: 120,
    solid: false,
  },
  {
    id: 'wall',
    name: 'Plank wall',
    key: '3',
    cost: { wood: 2 },
    blurb: 'A short fence of split planks. Hounds cannot cross it; neither can you.',
    lightRadius: 0,
    solid: true,
  },
  {
    id: 'leanto',
    name: 'Lean-to',
    key: '4',
    cost: { wood: 5, fiber: 3 },
    blurb: 'Sleep through the night at a cost of hunger, and wake mended at dawn.',
    lightRadius: 0,
    solid: false,
  },
];

export function buildableById(id) {
  return BUILDABLES.find((b) => b.id === id) || null;
}

export function makeStructure(kind, x, y, angle) {
  return { kind, x, y, angle: angle || 0, builtAt: 0, flicker: Math.random() * 10 };
}

/** Try to place a structure: pays the cost only when the spot is clear and affordable. */
export function tryBuild(player, structures, kind, x, y, angle, elapsed) {
  const spec = buildableById(kind);
  if (!spec || !canAfford(player, spec.cost)) return null;
  for (const s of structures) {
    if (distance(x, y, s.x, s.y) < 34) return null;
  }
  payCost(player, spec.cost);
  const structure = makeStructure(kind, x, y, angle);
  structure.builtAt = elapsed;
  structures.push(structure);
  return structure;
}

/** Every lit circle in the valley right now, for the hounds and the renderer. */
export function lightSources(structures) {
  const lights = [];
  for (const s of structures) {
    const spec = buildableById(s.kind);
    if (spec && spec.lightRadius > 0) lights.push({ x: s.x, y: s.y, radius: spec.lightRadius });
  }
  return lights;
}

/** Is this point inside any firelight? */
export function inLight(lights, x, y) {
  for (const light of lights) {
    if (distance(x, y, light.x, light.y) < light.radius) return true;
  }
  return false;
}

/** Push a circle (the wanderer, a hound) out of every solid wall segment. */
export function collideWalls(structures, body, radius) {
  for (const s of structures) {
    if (s.kind !== 'wall') continue;
    // A wall is a 56px segment centred on (x, y), turned by angle.
    const half = 28;
    const ax = s.x - Math.cos(s.angle) * half;
    const ay = s.y - Math.sin(s.angle) * half;
    const bx = s.x + Math.cos(s.angle) * half;
    const by = s.y + Math.sin(s.angle) * half;
    const abx = bx - ax;
    const aby = by - ay;
    const t = Math.max(0, Math.min(1, ((body.x - ax) * abx + (body.y - ay) * aby) / (abx * abx + aby * aby)));
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = body.x - cx;
    const dy = body.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = radius + 7;
    if (dist > 0.001 && dist < minDist) {
      body.x = cx + (dx / dist) * minDist;
      body.y = cy + (dy / dist) * minDist;
    }
  }
}
