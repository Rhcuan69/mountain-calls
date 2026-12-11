// The game's rules and state, with no drawing and no browser in it: the seeded mountain
// pass, its nine regions, the quest, the gear, the enemies and the turns. step() takes one
// player action, answers with what happened, and the caller reacts without the world
// knowing about screens or input. The same seed always builds the same mountain.
import { ENEMIES, GEAR, MAP, PLAYER, QUESTS, REGION_NAMES, TILE } from './config.js';
import { createRandom, int, pick, shuffle } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_KILL = 4;
export const EVENT_QUEST = 8;
export const EVENT_RETURN = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_BLOCKED = 128;

// Divider columns/rows between the 3x3 region blocks, and where each region sits.
const DIV_X = [20, 40];
const DIV_Y = [10, 20];
const REG_W = [19, 19, 20];
const REG_H = [9, 9, 8];
const REG_X0 = [1, 21, 41];
const REG_Y0 = [1, 11, 21];

export function regionAt(x, y) {
  const rc = x < 20 ? 0 : x < 40 ? 1 : 2;
  const rr = y < 10 ? 0 : y < 20 ? 1 : 2;
  return rr * 3 + rc;
}

function regionRect(index) {
  const rc = index % 3;
  const rr = Math.floor(index / 3);
  return { x0: REG_X0[rc], y0: REG_Y0[rr], x1: REG_X0[rc] + REG_W[rc] - 1, y1: REG_Y0[rr] + REG_H[rr] - 1 };
}

/** The gate that guards a divider gap, if any: keyed "v0", "v1", "h0", "h1", "h2". */
const GATE_SLOTS = {
  // Black Gallery: Old Shrine -> Beast Hollow (horizontal divider y=20, middle column).
  h1: { gear: 'lantern', glyph: TILE.GATE_DARK, name: 'the Black Gallery',
    need: 'The Black Gallery is pitch dark. You need the Lantern.' },
  // Rope bridge: Old Shrine -> The Chasm (vertical divider x=40, middle row).
  v1: { gear: 'rope', glyph: TILE.GATE_CHASM, name: 'the Rope Bridge',
    need: 'A chasm yawns below the broken bridge. You need the Rope.' },
  // Frozen slope: The Chasm -> The Summit (horizontal divider y=20, right column).
  h2: { gear: 'crampons', glyph: TILE.GATE_ICE, name: 'the Frozen Slope',
    need: 'The slope is sheer ice. You need the Crampons.' },
  // Blizzard gate: The Scree -> Blizzard Pass (horizontal divider y=20, left column).
  h0: { gear: 'cloak', glyph: TILE.GATE_STORM, name: 'the Blizzard Gate',
    need: 'The blizzard howls through the gate. You need the Storm Cloak.' },
};

const OBSTACLES = {
  0: ['T', 'T', 'T'],
  1: ['T', 'T', 'T', 'T', 'T'],
  2: ['~', '~', '~'],
  3: ['^', '^', '^', '%'],
  4: ['^', '%'],
  5: ['^', '^', '%', '%', '%'],
  6: ['*', '*'],
  7: ['^', '^', '%'],
  8: ['^', '^', '^', '%'],
};

const REGION_ENEMIES = {
  0: [],
  1: ['wolf'],
  2: ['wolf', 'bandit'],
  3: ['bandit', 'troll'],
  4: ['bandit'],
  5: ['troll'],
  6: ['wraith'],
  7: ['troll'],
  8: ['troll', 'wraith'],
};

function keyOf(x, y) {
  return `${x},${y}`;
}

export function createWorld(random, seed) {
  // The seed fixes the mountain: every reset re-rolls from it, so the same
  // seed always builds the same pass, quest and encounters.
  let rng = random;
  const state = {
    seed,
    quest: null,
    map: [],
    gearAt: new Map(),
    enemies: [],
    player: { x: 0, y: 0, hp: PLAYER.maxHp, potions: 1, stones: 3, gear: {}, kills: 0 },
    log: [],
    turns: 0,
    regionsVisited: new Set([0]),
    returning: false,
    objectiveDone: false,
    shrinesLeft: 0,
    shrineSpots: null,
    won: false,
    dead: false,
    deathCause: '',
    changed: false,
    justReturned: false,
    trail: new Set(),
    entryGap: null,
    best: 0,
  };

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return TILE.WALL;
    return state.map[y][x];
  }

  function setTile(x, y, glyph) {
    if (x > 0 && y > 0 && x < MAP.cols - 1 && y < MAP.rows - 1) state.map[y][x] = glyph;
  }

  function enemyAt(x, y) {
    for (const e of state.enemies) if (e.x === x && e.y === y && e.hp > 0) return e;
    return null;
  }

  function log(message) {
    state.log.push(message);
    if (state.log.length > 40) state.log.shift();
  }

  /** A tile the player may step on, given the gear carried (gates aside, for pathing). */
  function walkableTile(x, y, gear) {
    const t = tileAt(x, y);
    if (t === TILE.WALL || t === TILE.PEAK || t === TILE.PINE || t === TILE.RUBBLE) return false;
    if (t === TILE.WATER) return false;
    if (t === TILE.CHASM) return false;
    if (t === TILE.GATE_DARK || t === TILE.GATE_ICE || t === TILE.GATE_CHASM || t === TILE.GATE_STORM) {
      if (!gear) return true; // for connectivity checks, gates count as passable
      const gate = gateForGlyph(t);
      return gate !== null && gear[gate.gear] === true;
    }
    return true;
  }

  function gateForGlyph(glyph) {
    for (const slot of Object.values(GATE_SLOTS)) if (slot.glyph === glyph) return slot;
    return null;
  }

  function randomFloorIn(region, avoid) {
    const r = regionRect(region);
    for (let tries = 0; tries < 200; tries += 1) {
      const x = r.x0 + int(rng, r.x1 - r.x0 + 1);
      const y = r.y0 + int(rng, r.y1 - r.y0 + 1);
      if (tileAt(x, y) !== TILE.FLOOR && tileAt(x, y) !== TILE.GRASS && tileAt(x, y) !== TILE.SNOW) continue;
      if (avoid && avoid.has(keyOf(x, y))) continue;
      if (enemyAt(x, y)) continue;
      return { x, y };
    }
    return { x: r.x0 + 1, y: r.y0 + 1 };
  }

  function buildMap() {
    // Start open, walled at the edges; dividers split the nine regions.
    state.map = [];
    for (let y = 0; y < MAP.rows; y += 1) {
      const row = [];
      for (let x = 0; x < MAP.cols; x += 1) {
        row.push(x === 0 || y === 0 || x === MAP.cols - 1 || y === MAP.rows - 1 ? TILE.WALL : TILE.FLOOR);
      }
      state.map.push(row);
    }
    for (const x of DIV_X) for (let y = 1; y < MAP.rows - 1; y += 1) state.map[y][x] = TILE.WALL;
    for (const y of DIV_Y) for (let x = 1; x < MAP.cols - 1; x += 1) state.map[y][x] = TILE.WALL;

    // One gap per divider segment, so every neighbouring pair of regions connects.
    // Slots name the divider: w* is the west divider (x=20), v* the east (x=40),
    // n* the north divider (y=10), h* the south (y=20); only h0/h1/h2 and v1 hold
    // gates, so the north and west dividers are always open passes.
    const gaps = [];
    for (let rr = 0; rr < 3; rr += 1) {
      for (let di = 0; di < DIV_X.length; di += 1) {
        const x = DIV_X[di];
        const y = REG_Y0[rr] + 1 + int(rng, REG_H[rr] - 2);
        gaps.push({ x, y, slot: di === 0 ? `w${rr}` : `v${rr}`, vertical: true });
      }
    }
    for (let rc = 0; rc < 3; rc += 1) {
      for (let di = 0; di < DIV_Y.length; di += 1) {
        const y = DIV_Y[di];
        const x = REG_X0[rc] + 1 + int(rng, REG_W[rc] - 2);
        gaps.push({ x, y, slot: di === 0 ? `n${rc}` : `h${rc}`, vertical: false });
      }
    }
    for (const gap of gaps) {
      const gate = GATE_SLOTS[gap.slot];
      const glyph = gate ? gate.glyph : TILE.FLOOR;
      setTile(gap.x, gap.y, glyph);
      // Widen the gap by one cell so the pass reads at a glance.
      if (gap.vertical) setTile(gap.x, gap.y + 1, gate ? gate.glyph : TILE.FLOOR);
      else setTile(gap.x + 1, gap.y, gate ? gate.glyph : TILE.FLOOR);
      if (gate) state[`${gap.slot}Gap`] = { x: gap.x, y: gap.y };
    }

    // Region flavour on the open floor.
    for (let region = 0; region < 9; region += 1) {
      const r = regionRect(region);
      const floorGlyph = region === 0 ? TILE.GRASS : region === 6 ? TILE.SNOW : TILE.FLOOR;
      for (let y = r.y0; y <= r.y1; y += 1) {
        for (let x = r.x0; x <= r.x1; x += 1) {
          if (tileAt(x, y) === TILE.FLOOR) state.map[y][x] = floorGlyph;
        }
      }
      // Scattered obstacles, kept off the divider gaps.
      const protectedCells = new Set();
      for (const gap of gaps) {
        protectedCells.add(keyOf(gap.x, gap.y));
        protectedCells.add(keyOf(gap.x, gap.y + 1));
        protectedCells.add(keyOf(gap.x + 1, gap.y));
      }
      for (const glyph of OBSTACLES[region] ?? []) {
        for (let tries = 0; tries < 12; tries += 1) {
          const x = r.x0 + 1 + int(rng, r.x1 - r.x0 - 1);
          const y = r.y0 + 1 + int(rng, r.y1 - r.y0 - 1);
          if (protectedCells.has(keyOf(x, y))) continue;
          if (tileAt(x, y) === floorGlyph) { state.map[y][x] = glyph; break; }
        }
      }
    }

    // The trailhead, where the run starts and must end.
    const r0 = regionRect(0);
    const start = { x: r0.x0 + 2, y: r0.y0 + 2 };
    setTile(start.x, start.y, TILE.TRAILHEAD);
    state.player.x = start.x + 1;
    state.player.y = start.y;
    return start;
  }

  function placeQuestAndGear() {
    // The quest is set by the seed: relic, curse or beast.
    const questKeys = ['relic', 'curse', 'beast'];
    state.quest = QUESTS[questKeys[int(rng, 3)]];
    const r8 = regionRect(8);
    const centre8 = { x: Math.floor((r8.x0 + r8.x1) / 2), y: Math.floor((r8.y0 + r8.y1) / 2) };
    if (state.quest.key === 'relic') {
      setTile(centre8.x, centre8.y, TILE.RELIC);
    } else if (state.quest.key === 'curse') {
      const spots = [4, 6, 8].map((region) => {
        const spot = randomFloorIn(region);
        setTile(spot.x, spot.y, TILE.SHRINE);
        return spot;
      });
      state.shrineSpots = spots;
      state.shrinesLeft = 3;
    }
    // Gear, one piece per region, in its named hiding place.
    for (const [gearKey, gear] of Object.entries(GEAR)) {
      const spot = randomFloorIn(gear.foundIn);
      setTile(spot.x, spot.y, TILE.GEAR);
      state.gearAt.set(keyOf(spot.x, spot.y), gearKey);
    }
    // The true clue, on a signpost in the Pinewood beside the lantern's hut.
    const sign = randomFloorIn(1);
    setTile(sign.x, sign.y, TILE.SIGN);
    // Potions and throwing stones, scattered where a traveller would drop them.
    const avoid = new Set();
    for (let i = 0; i < 9; i += 1) {
      const spot = randomFloorIn(int(rng, 9), avoid);
      avoid.add(keyOf(spot.x, spot.y));
      setTile(spot.x, spot.y, TILE.POTION);
    }
    for (let i = 0; i < 7; i += 1) {
      const spot = randomFloorIn(int(rng, 9), avoid);
      avoid.add(keyOf(spot.x, spot.y));
      setTile(spot.x, spot.y, TILE.STONE);
    }
  }

  function placeEnemies() {
    for (let region = 0; region < 9; region += 1) {
      for (const kind of REGION_ENEMIES[region] ?? []) {
        const spot = randomFloorIn(region);
        const def = ENEMIES[kind];
        state.enemies.push({
          kind, glyph: def.glyph, name: def.name, x: spot.x, y: spot.y,
          hp: def.hp, maxHp: def.hp, dmg: def.dmg, sight: def.sight,
          speed: def.speed, ranged: def.ranged, range: def.range ?? 0, cooldown: 0,
        });
      }
    }
    if (state.quest.key === 'beast') {
      const r8 = regionRect(8);
      let spot = { x: Math.floor((r8.x0 + r8.x1) / 2), y: Math.floor((r8.y0 + r8.y1) / 2) + 1 };
      if (enemyAt(spot.x, spot.y) || tileAt(spot.x, spot.y) === TILE.RELIC) spot = randomFloorIn(8);
      const def = ENEMIES.beast;
      state.enemies.push({
        kind: 'beast', glyph: def.glyph, name: def.name, x: spot.x, y: spot.y,
        hp: def.hp, maxHp: def.hp, dmg: def.dmg, sight: def.sight,
        speed: def.speed, ranged: false, range: 0, cooldown: 0,
      });
    }
  }

  /** Breadth-first reachability from the start, gates counted as passable. */
  function reachableFrom(start) {
    const seen = new Set([keyOf(start.x, start.y)]);
    const queue = [start];
    while (queue.length > 0) {
      const cur = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!walkableTile(nx, ny, null) || seen.has(keyOf(nx, ny))) continue;
        seen.add(keyOf(nx, ny));
        queue.push({ x: nx, y: ny });
      }
    }
    return seen;
  }

  /** Carve an L-shaped corridor from a reachable tile to a cut-off key tile. */
  function carveTo(from, to) {
    let { x, y } = from;
    while (x !== to.x) {
      x += Math.sign(to.x - x);
      if (tileAt(x, y) !== TILE.TRAILHEAD) setTile(x, y, TILE.FLOOR);
    }
    while (y !== to.y) {
      y += Math.sign(to.y - y);
      if (tileAt(x, y) !== TILE.TRAILHEAD) setTile(x, y, TILE.FLOOR);
    }
  }

  function ensureConnected(start) {
    const keys = [];
    for (const [k] of state.gearAt) {
      const [x, y] = k.split(',').map(Number);
      keys.push({ x, y });
    }
    keys.push({ x: Math.floor((regionRect(8).x0 + regionRect(8).x1) / 2), y: Math.floor((regionRect(8).y0 + regionRect(8).y1) / 2) });
    if (state.shrineSpots) keys.push(...state.shrineSpots);
    keys.push(start);
    const seen = reachableFrom(start);
    for (const k of keys) {
      if (seen.has(keyOf(k.x, k.y))) continue;
      // Find the reachable tile nearest the cut-off one and carve to it.
      let best = null;
      let bestDist = Infinity;
      for (const s of seen) {
        const [sx, sy] = s.split(',').map(Number);
        const d = Math.abs(sx - k.x) + Math.abs(sy - k.y);
        if (d < bestDist) { bestDist = d; best = { x: sx, y: sy }; }
      }
      if (best) carveTo(best, k);
    }
  }

  function reset() {
    rng = createRandom(seed);
    state.enemies = [];
    state.gearAt = new Map();
    state.player = { x: 0, y: 0, hp: PLAYER.maxHp, potions: 2, stones: 3, gear: {}, kills: 0 };
    state.log = [];
    state.turns = 0;
    state.regionsVisited = new Set([0]);
    state.returning = false;
    state.objectiveDone = false;
    state.shrinesLeft = 0;
    state.shrineSpots = null;
    state.won = false;
    state.dead = false;
    state.deathCause = '';
    state.changed = false;
    state.justReturned = false;
    state.trail = new Set();
    state.entryGap = null;
    const start = buildMap();
    placeQuestAndGear();
    placeEnemies();
    ensureConnected(start);
    log(`Seed ${state.seed}. Quest: ${state.quest.title}.`);
    log(state.quest.clue);
    log('Reach the Summit (region 9), then come home.');
  }

  // ---- combat and movement ----

  function lineClear(x0, y0, x1, y1) {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = Math.sign(x1 - x0);
    const sy = Math.sign(y1 - y0);
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (let i = 0; i < 64; i += 1) {
      if (x === x1 && y === y1) return true;
      const t = tileAt(x, y);
      if (t === TILE.WALL || t === TILE.PEAK || t === TILE.PINE) return false;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return true;
  }

  function damageEnemy(enemy, amount, source) {
    enemy.hp -= amount;
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      state.player.kills += 1;
      log(`${enemy.name} is slain! (${state.player.kills} kill${state.player.kills === 1 ? '' : 's'})`);
      if (enemy.kind === 'beast') {
        completeObjective('The Beast is driven out! The mountain exhales.');
      }
      return true;
    }
    return false;
  }

  function playerAttack(enemy) {
    let dmg = PLAYER.attack;
    let note = '';
    if (enemy.kind === 'beast' && state.player.gear.lantern) {
      dmg *= 2;
      note = ' The lantern light sears it!';
    }
    if (rng() < PLAYER.critChance) {
      dmg *= 2;
      note += ' Critical hit!';
    }
    const killed = damageEnemy(enemy, dmg, 'player');
    log(`You strike the ${enemy.name} for ${dmg}.${note}`);
    return killed ? EVENT_KILL : EVENT_NONE;
  }

  function enemyTurn() {
    const p = state.player;
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || state.dead || state.won) continue;
      if (enemy.cooldown > 0) { enemy.cooldown -= 1; continue; }
      if (enemy.speed > 1) enemy.cooldown = enemy.speed - 1;
      const dist = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
      if (dist > enemy.sight) continue;
      if (dist === 1) {
        p.hp -= enemy.dmg;
        log(`${enemy.name} hits you for ${enemy.dmg}.`);
        if (p.hp <= 0) {
          p.hp = 0;
          state.dead = true;
          state.deathCause = `Slain by ${enemy.name} in ${REGION_NAMES[regionAt(p.x, p.y)]}.`;
        }
        continue;
      }
      if (enemy.ranged && dist <= enemy.range && lineClear(enemy.x, enemy.y, p.x, p.y)) {
        p.hp -= enemy.dmg;
        log(`${enemy.name} chills you for ${enemy.dmg}.`);
        if (p.hp <= 0) {
          p.hp = 0;
          state.dead = true;
          state.deathCause = `Frozen by ${enemy.name} in ${REGION_NAMES[regionAt(p.x, p.y)]}.`;
        }
        continue;
      }
      // One greedy step toward the player, keeping out of walls and other foes.
      const steps = [];
      const dx = Math.sign(p.x - enemy.x);
      const dy = Math.sign(p.y - enemy.y);
      if (dx !== 0 && dy !== 0) steps.push([dx, dy]);
      if (dx !== 0) steps.push([dx, 0]);
      if (dy !== 0) steps.push([0, dy]);
      steps.push([dx, 0], [0, dy], [-dy, dx], [dy, -dx]);
      for (const [sx, sy] of steps) {
        const nx = enemy.x + sx;
        const ny = enemy.y + sy;
        if (!walkableTile(nx, ny, state.player.gear)) continue;
        if (enemyAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
        enemy.x = nx;
        enemy.y = ny;
        break;
      }
    }
  }

  function blizzardTick() {
    const p = state.player;
    if (state.dead || state.won) return;
    if (regionAt(p.x, p.y) === 6 && !p.gear.cloak && state.turns % 2 === 0) {
      p.hp -= 1;
      log('The blizzard bites through your clothes! (-1 HP)');
      if (p.hp <= 0) {
        p.hp = 0;
        state.dead = true;
        state.deathCause = 'Frozen in the Blizzard Pass.';
      }
    }
  }

  function completeObjective(message) {
    if (state.objectiveDone) return;
    state.objectiveDone = true;
    log(message);
    triggerReturn();
  }

  /** The pass changes behind the player: the way in is buried, a goat trail opens. */
  function triggerReturn() {
    state.returning = true;
    state.changed = true;
    state.justReturned = true;
    // Bury the gap the player entered the Summit through.
    if (state.entryGap) {
      const { x, y } = state.entryGap;
      for (let i = -1; i <= 1; i += 1) {
        setTile(x + i, y, TILE.RUBBLE);
        setTile(x, y + i, TILE.RUBBLE);
      }
      log('An avalanche buries the pass behind you!');
    }
    // A goat trail tears open down the east face, Summit to Frozen Creek.
    for (let y = 5; y <= 25; y += 1) {
      setTile(60, y, TILE.FLOOR);
      state.trail.add(keyOf(60, y));
    }
    for (let x = 56; x <= 60; x += 1) {
      setTile(x, 5, TILE.FLOOR);
      setTile(x, 25, TILE.FLOOR);
      state.trail.add(keyOf(x, 5));
      state.trail.add(keyOf(x, 25));
    }
    log('The mountain wakes! A goat trail winds down the east face.');
    log('THE PASS HAS CHANGED — find your way home to the Trailhead!');
    // Fresh foes stir on the way home.
    for (const region of [2, 5, 7]) {
      const kind = pick(rng, ['wolf', 'bandit']);
      const spot = randomFloorIn(region);
      const def = ENEMIES[kind];
      state.enemies.push({
        kind, glyph: def.glyph, name: def.name, x: spot.x, y: spot.y,
        hp: def.hp, maxHp: def.hp, dmg: def.dmg, sight: def.sight,
        speed: def.speed, ranged: false, range: 0, cooldown: 0,
      });
    }
    log('New foes stir in the pass...');
  }

  function pickUp(tile) {
    const p = state.player;
    let events = EVENT_NONE;
    const region = regionAt(p.x, p.y);
    const floorGlyph = region === 0 ? TILE.GRASS : region === 6 ? TILE.SNOW : TILE.FLOOR;
    if (tile === TILE.POTION) {
      if (p.potions < PLAYER.maxPotions) {
        p.potions += 1;
        log(`Picked up a potion. (${p.potions}/${PLAYER.maxPotions})`);
      } else {
        log('Potion pouch is full — left it where it lay.');
      }
      events |= EVENT_PICKUP;
    } else if (tile === TILE.STONE) {
      p.stones = Math.min(PLAYER.maxStones, p.stones + 3);
      log(`Picked up throwing stones. (${p.stones})`);
      events |= EVENT_PICKUP;
    } else if (tile === TILE.GEAR) {
      const gearKey = state.gearAt.get(keyOf(p.x, p.y));
      if (gearKey) {
        p.gear[gearKey] = true;
        log(`Found the ${GEAR[gearKey].name}! ${GEAR[gearKey].desc}`);
        events |= EVENT_PICKUP;
      }
    } else if (tile === TILE.RELIC && state.quest.key === 'relic') {
      setTile(p.x, p.y, floorGlyph);
      log('You lift the Sunken Relic. It is warm as a coal.');
      completeObjective('The Relic is yours! Now — home, before the mountain wakes.');
      events |= EVENT_QUEST;
    }
    if (tile === TILE.POTION || tile === TILE.STONE || tile === TILE.GEAR) setTile(p.x, p.y, floorGlyph);
    return events;
  }

  function tryMove(dx, dy) {
    const p = state.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const tile = tileAt(nx, ny);
    const foe = enemyAt(nx, ny);
    if (foe) return { events: playerAttack(foe), moved: false, tookTurn: true };
    if (tile === TILE.SHRINE) {
      // A shrine is smashed by striking it, not by walking onto it.
      setTile(nx, ny, TILE.FLOOR);
      state.shrinesLeft -= 1;
      log(`You smash a black shrine! ${state.shrinesLeft} shrine${state.shrinesLeft === 1 ? '' : 's'} left.`);
      if (state.shrinesLeft <= 0) completeObjective('The last shrine shatters. The curse lifts like smoke.');
      return { events: EVENT_QUEST, moved: false, tookTurn: true };
    }
    const gate = gateForGlyph(tile);
    if (gate) {
      if (p.gear[gate.gear]) {
        // The gate opens for the geared traveller; the tile stays a gate.
      } else {
        log(gate.need);
        return { events: EVENT_BLOCKED, moved: false, tookTurn: false };
      }
    }
    if (!walkableTile(nx, ny, p.gear)) {
      if (tile === TILE.WATER) log('The creek is too deep here. Find a crossing.');
      else if (tile === TILE.RUBBLE) log('Rubble blocks the way. The avalanche buried it.');
      return { events: EVENT_BLOCKED, moved: false, tookTurn: false };
    }
    // Record which gap the player used to enter the Summit, for the avalanche.
    const fromRegion = regionAt(p.x, p.y);
    const toRegion = regionAt(nx, ny);
    if (toRegion === 8 && fromRegion !== 8) {
      state.entryGap = { x: nx, y: ny };
    }
    p.x = nx;
    p.y = ny;
    state.regionsVisited.add(toRegion);
    // A signpost is read by stepping up to it: the clue is the point of the climb.
    if (tile === TILE.SIGN) log(state.quest.clue);
    let events = pickUp(tile);
    if (tile === TILE.TRAILHEAD && state.returning && state.objectiveDone) {
      state.won = true;
      events |= EVENT_WIN;
      log('You step onto the Trailhead. The mountain lets you go.');
    }
    return { events, moved: true, tookTurn: true };
  }

  function throwStone(dx, dy) {
    const p = state.player;
    if (p.stones <= 0) {
      log('No stones left to throw.');
      return { events: EVENT_BLOCKED, tookTurn: false };
    }
    p.stones -= 1;
    let x = p.x;
    let y = p.y;
    for (let i = 0; i < 5; i += 1) {
      x += dx;
      y += dy;
      const tile = tileAt(x, y);
      if (tile === TILE.WALL || tile === TILE.PEAK || tile === TILE.PINE || tile === TILE.RUBBLE) {
        log('The stone clatters off the rock.');
        return { events: EVENT_NONE, tookTurn: true };
      }
      const foe = enemyAt(x, y);
      if (foe) {
        const killed = damageEnemy(foe, 1, 'stone');
        log(`Your stone strikes the ${foe.name} for 1.`);
        return { events: killed ? EVENT_KILL : EVENT_NONE, tookTurn: true };
      }
    }
    log('The stone sails into the dark.');
    return { events: EVENT_NONE, tookTurn: true };
  }

  /** One player turn. Returns the events that happened, as bit flags. */
  function step(action) {
    if (state.won || state.dead) return { events: EVENT_NONE, messages: [] };
    const before = state.log.length;
    let result = { events: EVENT_NONE, tookTurn: false };
    if (action.type === 'move') result = tryMove(action.dx, action.dy);
    else if (action.type === 'rest') {
      if (state.player.hp < PLAYER.maxHp) {
        state.player.hp = Math.min(PLAYER.maxHp, state.player.hp + PLAYER.restHeal);
        log(`You catch your breath. (+${PLAYER.restHeal} HP)`);
      } else {
        log('You wait, listening to the mountain.');
      }
      result = { events: EVENT_NONE, tookTurn: true };
    } else if (action.type === 'wait') {
      result = { events: EVENT_NONE, tookTurn: true };
    } else if (action.type === 'potion') {
      const p = state.player;
      if (p.potions <= 0) {
        log('No potions left.');
        result = { events: EVENT_BLOCKED, tookTurn: false };
      } else if (p.hp >= PLAYER.maxHp) {
        log('Already at full health.');
        result = { events: EVENT_BLOCKED, tookTurn: false };
      } else {
        p.potions -= 1;
        p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.potionHeal);
        log(`You drink a potion. (+${PLAYER.potionHeal} HP)`);
        result = { events: EVENT_PICKUP, tookTurn: true };
      }
    } else if (action.type === 'throw') {
      result = throwStone(action.dx, action.dy);
    }
    if (result.tookTurn) {
      state.turns += 1;
      enemyTurn();
      blizzardTick();
    }
    let events = result.events;
    if (state.justReturned) {
      events |= EVENT_RETURN;
      state.justReturned = false;
    }
    if (state.won) events |= EVENT_WIN;
    if (state.dead) events |= EVENT_OVER;
    return { events, messages: state.log.slice(before) };
  }

  /** Breadth-first path from `from` to `to`, avoiding foes and gated tiles without gear. */
  function findPath(from, to) {
    const prev = new Map();
    const startKey = keyOf(from.x, from.y);
    prev.set(startKey, null);
    const queue = [from];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) {
        const path = [];
        let k = keyOf(cur.x, cur.y);
        while (k !== null) {
          const [x, y] = k.split(',').map(Number);
          path.unshift({ x, y });
          k = prev.get(k);
        }
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!walkableTile(nx, ny, state.player.gear)) continue;
        if (enemyAt(nx, ny) && !(nx === to.x && ny === to.y)) continue;
        const k = keyOf(nx, ny);
        if (prev.has(k)) continue;
        prev.set(k, keyOf(cur.x, cur.y));
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  reset();

  return {
    state,
    reset,
    step,
    tileAt,
    enemyAt,
    walkableTile,
    findPath,
    regionAt,
    gateForGlyph,
    log,
  };
}
