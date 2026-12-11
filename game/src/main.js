// Boot and the one loop: the game is turn-based, so the loop only reads input, applies
// one action a turn, and paints what is there. The game moves between five screens:
// title, play, paused, game over and victory.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, {
    onThrowArm() {
      status.textContent = 'Throwing: press a direction key.';
    },
  });
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.title}. ${world.state.quest.clue}`);
  }

  function newMountain() {
    seed = Math.floor(Math.random() * 4294967296);
    world.state.seed = seed;
    world.reset();
    screen = SCREEN_TITLE;
    announce(`A new mountain. Seed ${seed}. Quest: ${world.state.quest.title}.`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (won && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(won
      ? `Victory! The quest is settled in ${world.state.turns} turns.`
      : `The run ends. ${world.state.deathCause}`);
  }

  /** One step toward a clicked tile, attacking an adjacent foe instead. */
  function stepToward(target) {
    const p = world.state.player;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) {
      return world.step({ type: 'move', dx: Math.sign(dx), dy: Math.sign(dy) });
    }
    const path = world.findPath(p, target);
    if (path && path.length >= 2) {
      const next = path[1];
      return world.step({ type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
    }
    return { events: 0, messages: [] };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions.flags & ACTION_RESTART && screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED) {
      startGame();
      return;
    }
    if (actions.newSeed && screen === SCREEN_TITLE) {
      newMountain();
      return;
    }
    if (actions.flags & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions.flags & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;

    const thrown = input.takeThrow();
    if (thrown) {
      const result = world.step({ type: 'throw', dx: thrown.dx, dy: thrown.dy });
      if (result.events & EVENT_OVER) endGame(false);
      return;
    }
    const target = input.takeMouseTarget();
    if (target) {
      input.cancelThrow();
      const result = stepToward(target);
      if (result.events & EVENT_WIN) endGame(true);
      else if (result.events & EVENT_OVER) endGame(false);
      return;
    }
    const move = input.takeMove();
    if (move) {
      const result = world.step({ type: 'move', dx: move.dx, dy: move.dy });
      if (result.events & EVENT_WIN) endGame(true);
      else if (result.events & EVENT_OVER) endGame(false);
      return;
    }
    if (actions.rest) {
      const result = world.step({ type: 'rest' });
      if (result.events & EVENT_OVER) endGame(false);
      return;
    }
    if (actions.potion) {
      const result = world.step({ type: 'potion' });
      if (result.events & EVENT_OVER) endGame(false);
      return;
    }
    if (actions.wait) {
      const result = world.step({ type: 'wait' });
      if (result.events & EVENT_OVER) endGame(false);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world, screen, best, { throwing: input.isThrowing() });
  }

  // Leaving the tab pauses a running game rather than letting turns pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
