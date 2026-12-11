// Every tuning number, colour, name and quest text in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the size of the screen it is played on.

export const FIELD = { width: 1280, height: 720 };

// The map, in character cells: 62 columns of map plus a side panel.
export const MAP = { cols: 62, rows: 30, cellW: 14, cellH: 20, x: 10, y: 44 };
export const PANEL = { x: 888, width: 382, y: 44 };

// Nine regions in a 3x3 arrangement, each a room block inside the map grid.
export const REGION_GRID = { cols: 3, rows: 3 };
export const REGION_NAMES = [
  'Trailhead', 'Pinewood', 'Frozen Creek',
  'The Scree', 'Old Shrine', 'The Chasm',
  'Blizzard Pass', 'Beast Hollow', 'The Summit',
];

export const PLAYER = {
  maxHp: 24,
  attack: 3,
  critChance: 0.25,
  sight: 9,
  maxPotions: 4,
  maxStones: 9,
  potionHeal: 8,
  restHeal: 2,
};

// Glyphs and what they mean. Walls are '#'; everything else a player can stand on is
// listed in world.js as walkable, with gates that need gear.
export const TILE = {
  WALL: '#',
  FLOOR: '.',
  GRASS: ',',
  PINE: 'T',
  WATER: '~',
  PEAK: '^',
  SNOW: '*',
  BRIDGE: '=',
  RUBBLE: '%',
  ICE: '~', // frozen creek surface, drawn icy blue; walkable
  CHASM: ' ',
  GATE_DARK: 'D',
  GATE_ICE: 'I',
  GATE_CHASM: 'C',
  GATE_STORM: 'S',
  SHRINE: '§',
  RELIC: '♦',
  SIGN: '?',
  POTION: '!',
  STONE: 'o',
  GEAR: 'g',
  BEAST_LAIR: 'B',
  TRAILHEAD: 'H',
};

// The four pieces of gear, where each is found, and what it opens.
export const GEAR = {
  lantern: {
    name: 'Lantern', glyph: 'g',
    desc: 'Its light opens the Black Gallery and weakens the Beast.',
    foundIn: 1, // Pinewood, the warden's hut
  },
  crampons: {
    name: 'Crampons', glyph: 'g',
    desc: 'Spiked irons that grip the frozen slope.',
    foundIn: 3, // The Scree, a climber's cache
  },
  rope: {
    name: 'Rope', glyph: 'g',
    desc: 'Sixty feet of hemp: the only way across the Chasm.',
    foundIn: 2, // Frozen Creek, the ferryman's hut
  },
  cloak: {
    name: 'Storm Cloak', glyph: 'g',
    desc: 'Oiled wool that turns the blizzard aside.',
    foundIn: 4, // Old Shrine, an offering left behind
  },
};

// One quest per seed. The clue is always true: it names where the goal really is.
export const QUESTS = {
  relic: {
    key: 'relic',
    title: 'Recover the Relic',
    goal: 'Carry the Sunken Relic back to the Trailhead.',
    clue: 'CLUE: "The relic sleeps where the river bends, past the frozen gate — bring light."',
    objectiveGlyph: TILE.RELIC,
    objectiveRegion: 8, // The Summit vault
  },
  curse: {
    key: 'curse',
    title: 'Break the Curse',
    goal: 'Smash all three black shrines, then return to the Trailhead.',
    clue: 'CLUE: "Three black shrines bind the mountain. Smash them all — then run."',
    objectiveGlyph: TILE.SHRINE,
    objectiveRegion: 8,
  },
  beast: {
    key: 'beast',
    title: 'Drive Out the Beast',
    goal: 'Slay the Beast of the Hollow, then return to the Trailhead.',
    clue: 'CLUE: "The beast nests at the summit. It fears fire — bring the lantern."',
    objectiveGlyph: TILE.BEAST_LAIR,
    objectiveRegion: 8,
  },
};

// Enemies: glyph, hit points, damage, sight range, speed (turns between moves) and habits.
export const ENEMIES = {
  wolf: { glyph: 'w', name: 'Grey Wolf', hp: 3, dmg: 1, sight: 6, speed: 1, ranged: false },
  bandit: { glyph: 'b', name: 'Pass Bandit', hp: 3, dmg: 2, sight: 6, speed: 1, ranged: false },
  wraith: { glyph: 'W', name: 'Ice Wraith', hp: 3, dmg: 2, sight: 5, speed: 2, ranged: true, range: 3 },
  troll: { glyph: 'T', name: 'Rock Troll', hp: 8, dmg: 3, sight: 5, speed: 2, ranged: false },
  beast: { glyph: 'B', name: 'The Beast', hp: 12, dmg: 3, sight: 7, speed: 1, ranged: false },
};

export const PALETTE = {
  backdrop: '#0b0e14',
  panel: '#141926',
  panelEdge: '#2c3550',
  text: '#e8e4d8',
  muted: '#8b93a3',
  gold: '#f2c94c',
  green: '#7dc383',
  red: '#e5534b',
  blue: '#6fb3e8',
  purple: '#b48ce8',
  orange: '#e8915a',
  snow: '#cdd7e4',
  wall: '#5a6274',
  floor: '#3a4152',
  grass: '#4a6b4a',
  pine: '#3f7a4a',
  water: '#3d7ea6',
  ice: '#9fd8e8',
  peak: '#8a93a8',
  dark: '#000000',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';

/** Where the best run (fewest turns to win) is kept between visits, this browser only. */
export const BEST_KEY = 'mountain-calls.best-turns';
