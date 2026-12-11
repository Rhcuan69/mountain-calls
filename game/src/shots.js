// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real
// rules forward from a fresh world with a simple autopilot (collect gear, settle the
// quest, come home; drink when hurt, rest when safe, and step around foes instead
// of ending a turn beside them), so every frame is what a short game really looks
// like and the same seed always gives the same frame.
import { TILE } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

// The autopilot's memory across its turns: how long the target has not got closer.
const pilotMemory = { targetKey: '', stallTurns: 0, lastDist: Infinity };

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function tilesOf(world, glyph) {
  const found = [];
  for (let y = 0; y < world.state.map.length; y += 1) {
    for (let x = 0; x < world.state.map[y].length; x += 1) {
      if (world.state.map[y][x] === glyph) found.push({ x, y });
    }
  }
  return found;
}

function adjacentFoe(world) {
  const p = world.state.player;
  for (const [dx, dy] of DIRS8) {
    const foe = world.enemyAt(p.x + dx, p.y + dy);
    if (foe) return foe;
  }
  return null;
}

function nearestEnemy(world, maxDist) {
  const p = world.state.player;
  let best = null;
  let bestDist = Infinity;
  for (const e of world.state.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d < bestDist && (maxDist === undefined || d <= maxDist)) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function nearestTile(world, tiles) {
  const p = world.state.player;
  let best = null;
  let bestDist = Infinity;
  for (const t of tiles) {
    const d = Math.abs(t.x - p.x) + Math.abs(t.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function pickTarget(world, reckless) {
  const state = world.state;
  if (state.returning) {
    return nearestTile(world, tilesOf(world, TILE.TRAILHEAD));
  }
  // A reckless run leaves the Storm Cloak where it lies: the blizzard is how
  // such a run ends, and no route to the quest needs the cloak.
  const gearTiles = tilesOf(world, TILE.GEAR).filter((t) => {
    if (!reckless) return true;
    return state.gearAt.get(`${t.x},${t.y}`) !== 'cloak';
  });
  const gear = nearestTile(world, gearTiles);
  if (gear) return gear;
  if (state.quest.key === 'relic') return nearestTile(world, tilesOf(world, TILE.RELIC));
  if (state.quest.key === 'curse') return nearestTile(world, tilesOf(world, TILE.SHRINE));
  if (state.quest.key === 'beast') {
    const beast = state.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
    return beast ? { x: beast.x, y: beast.y } : nearestTile(world, tilesOf(world, TILE.TRAILHEAD));
  }
  return null;
}

/** Breadth-first distances from `target` over tiles the player can walk. */
function bfsDistances(world, target) {
  const dist = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: target.x, y: target.y }];
  dist.set(key(target.x, target.y), 0);
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    for (const [dx, dy] of DIRS8) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!world.walkableTile(nx, ny, world.state.player.gear)) continue;
      if (dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function foeBeside(world, x, y) {
  for (const [dx, dy] of DIRS8) {
    if (world.enemyAt(x + dx, y + dy)) return true;
  }
  return false;
}

/**
 * The next step toward `target` that keeps the adventurer out of a foe's reach
 * where possible: ending a turn beside a foe is a free hit for it, so the step
 * prefers tiles no foe stands beside, and only steps onto a foe to attack it.
 */
function safeStep(world, target) {
  const p = world.state.player;
  const dist = bfsDistances(world, target);
  const key = (x, y) => `${x},${y}`;
  let best = null;
  let bestD = Infinity;
  let fallback = null;
  let fallbackD = Infinity;
  for (const [dx, dy] of DIRS8) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!world.walkableTile(nx, ny, p.gear)) continue;
    const d = dist.get(key(nx, ny)) ?? Infinity;
    if (d === Infinity) continue;
    if (world.enemyAt(nx, ny)) {
      if (d < fallbackD) { fallbackD = d; fallback = { x: nx, y: ny }; }
      continue;
    }
    if (!foeBeside(world, nx, ny)) {
      if (d < bestD) { bestD = d; best = { x: nx, y: ny }; }
    } else if (d < fallbackD) {
      fallbackD = d;
      fallback = { x: nx, y: ny };
    }
  }
  return best ?? fallback;
}

/** One autopilot turn. Returns false when there is nothing sensible left to do. */
function autopilotStep(world, reckless) {
  const state = world.state;
  const p = state.player;
  if (!reckless) {
    if (p.hp <= 8 && p.potions > 0) {
      world.step({ type: 'potion' });
      return true;
    }
    // Rest only when no foe can reach you: a wraith chills from three cells away.
    if (p.hp < 14 && !nearestEnemy(world, 6)) {
      world.step({ type: 'rest' });
      return true;
    }
    // A wraith on a true line is worth a stone: it keeps you out of its chill.
    const wraith = nearestEnemy(world, 5);
    if (wraith && wraith.ranged && p.stones > 0) {
      const dx = wraith.x - p.x;
      const dy = wraith.y - p.y;
      if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) {
        world.step({ type: 'throw', dx: Math.sign(dx), dy: Math.sign(dy) });
        return true;
      }
    }
  }
  if (reckless && state.objectiveDone) {
    // Hunt the nearest foe until the mountain takes its due.
    const prey = nearestEnemy(world, 6);
    if (prey) {
      const path = world.findPath(p, { x: prey.x, y: prey.y });
      if (path && path.length >= 2) {
        const hunt = path[1];
        world.step({ type: 'move', dx: Math.sign(hunt.x - p.x), dy: Math.sign(hunt.y - p.y) });
        return true;
      }
    }
    // Nothing in reach: walk into the Blizzard Pass and wait for the cold.
    const centre = { x: 10, y: 24 };
    if (world.regionAt(p.x, p.y) === 6) {
      world.step({ type: 'rest' });
      return true;
    }
    const path = world.findPath(p, centre);
    if (path && path.length >= 2) {
      const step = path[1];
      world.step({ type: 'move', dx: Math.sign(step.x - p.x), dy: Math.sign(step.y - p.y) });
      return true;
    }
    return false;
  }
  const target = pickTarget(world, reckless);
  if (!target) return false;
  // A foe can block the way so the safe step circles it forever: if the target
  // has not got closer for six turns, go and kill the nearest foe instead.
  const targetKey = `${target.x},${target.y}`;
  const distNow = Math.abs(p.x - target.x) + Math.abs(p.y - target.y);
  if (targetKey !== pilotMemory.targetKey) {
    pilotMemory.targetKey = targetKey;
    pilotMemory.stallTurns = 0;
    pilotMemory.lastDist = distNow;
  } else if (distNow >= pilotMemory.lastDist) {
    pilotMemory.stallTurns += 1;
  } else {
    pilotMemory.stallTurns = 0;
  }
  pilotMemory.lastDist = distNow;
  if (pilotMemory.stallTurns >= 6) {
    const prey = nearestEnemy(world, 8);
    if (prey) {
      const path = world.findPath(p, { x: prey.x, y: prey.y });
      if (path && path.length >= 2) {
        const next = path[1];
        world.step({ type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
        pilotMemory.stallTurns = 0;
        return true;
      }
    }
    pilotMemory.stallTurns = 0;
  }
  const step = safeStep(world, target);
  if (!step) {
    // Nowhere safe to go: strike what stands beside us, or wait for it to come.
    const foe = adjacentFoe(world);
    if (foe) {
      world.step({ type: 'move', dx: foe.x - p.x, dy: foe.y - p.y });
      return true;
    }
    world.step({ type: 'wait' });
    return true;
  }
  world.step({ type: 'move', dx: Math.sign(step.x - p.x), dy: Math.sign(step.y - p.y) });
  return true;
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  pilotMemory.targetKey = '';
  pilotMemory.stallTurns = 0;
  pilotMemory.lastDist = Infinity;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Play forward, then walk up to the nearest foe and stop beside it: an
    // ordinary encounter with a real choice on screen.
    for (let turn = 0; turn < 220; turn += 1) {
      if (world.state.dead || world.state.won) break;
      const foe = nearestEnemy(world, 2);
      if (foe && turn > 10) {
        const p = world.state.player;
        world.step({ type: 'move', dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
        break;
      }
      if (!autopilotStep(world, false)) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    // Play to the quest's end, then a little way home down the changed pass.
    for (let turn = 0; turn < 600; turn += 1) {
      if (world.state.returning) break;
      if (world.state.dead || world.state.won) break;
      if (!autopilotStep(world, false)) break;
    }
    if (!world.state.returning) return { screen: SCREEN_PLAY, best: 0 };
    for (let turn = 0; turn < 30; turn += 1) {
      if (world.state.dead || world.state.won) break;
      if (!autopilotStep(world, false)) break;
      if (world.regionAt(world.state.player.x, world.state.player.y) <= 5) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: a reckless run that ends the way runs end — dead, with its outcome shown.
  for (let turn = 0; turn < 800; turn += 1) {
    if (world.state.dead || world.state.won) break;
    if (!autopilotStep(world, true)) break;
  }
  if (world.state.won) return { screen: SCREEN_WIN, best: world.state.turns };
  if (world.state.dead) return { screen: SCREEN_OVER, best: 0 };
  // The reckless run somehow survived: walk it into the Blizzard Pass and let
  // the cold finish the run, the way the rules say it must.
  const centre = { x: 10, y: 24 };
  for (let turn = 0; turn < 300 && !world.state.dead; turn += 1) {
    if (world.regionAt(world.state.player.x, world.state.player.y) === 6) {
      world.step({ type: 'rest' });
    } else {
      const path = world.findPath(world.state.player, centre);
      if (!path || path.length < 2) break;
      const next = path[1];
      world.step({ type: 'move', dx: Math.sign(next.x - world.state.player.x), dy: Math.sign(next.y - world.state.player.y) });
    }
  }
  return { screen: SCREEN_OVER, best: 0 };
}
