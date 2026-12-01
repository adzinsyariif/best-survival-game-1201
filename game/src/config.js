// Duskbound tuning and palette. Every number the game balances on lives here so the
// other modules read like rules, not arithmetic.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1792, tile: 64 };

/** One full day-night cycle, in seconds of play. */
export const DAY_SECONDS = 150;
export const NIGHT_SECONDS = 90;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
/** Fraction of the cycle that is daylight (the rest is night). */
export const DAY_FRACTION = DAY_SECONDS / CYCLE_SECONDS;

export const PLAYER = {
  speed: 178,
  radius: 14,
  maxHealth: 100,
  maxHunger: 100,
  hungerPerSecond: 0.42,
  starveDamagePerSecond: 1.4,
  healPerSecond: 1.1,
  healHungerThreshold: 55,
  swingSeconds: 0.34,
  swingRange: 46,
  gatherRange: 58,
  buildRange: 150,
};

export const HOUND = {
  speed: 128,
  radius: 15,
  health: 2,
  biteDamage: 7,
  biteCooldownSeconds: 1.0,
  firstNightCount: 3,
  perDayExtra: 1,
  maxCount: 9,
};

/** What each resource node gives when it is worked out. */
export const NODE_YIELD = {
  tree: { resource: 'wood', amount: 3, hits: 3 },
  rock: { resource: 'stone', amount: 2, hits: 3 },
  bush: { resource: 'berry', amount: 2, hits: 2 },
  tuft: { resource: 'fiber', amount: 2, hits: 1 },
};

/** Eating: hunger restored, and a little health for a cooked meal. */
export const FOOD = {
  berry: { hunger: 16, health: 0 },
  stew: { hunger: 48, health: 6 },
};

/** The dusk-valley palette: muted greens, parchment, ember, night indigo. */
export const PALETTE = {
  grass: '#55855c',
  grassDark: '#47754f',
  grassLight: '#679a6b',
  dirt: '#8a6b4a',
  pond: '#5d8fa8',
  pondDeep: '#4a7590',
  trunk: '#6e4a2f',
  canopy: '#2e5d3a',
  canopyLight: '#3f7a4c',
  stone: '#8a8f98',
  stoneDark: '#6d727b',
  berry: '#c94f6d',
  fiber: '#c9b458',
  wood: '#8a5a33',
  woodDark: '#6e4525',
  parchment: '#f2e6cf',
  parchmentEdge: '#c9b48a',
  ink: '#2b2118',
  ember: '#e8843c',
  emberBright: '#f6b352',
  health: '#c94f4f',
  hunger: '#d98a3d',
  night: '#1b2340',
  hound: '#23202e',
  houndEye: '#ffb03a',
  cloak: '#7a4a63',
  cloakDark: '#5d3850',
  skin: '#e8b98d',
  scarf: '#e8843c',
};

export const FONT = {
  title: 'Georgia, "Palatino Linotype", "Book Antiqua", serif',
  hud: '"Segoe UI", "Trebuchet MS", Verdana, sans-serif',
};
