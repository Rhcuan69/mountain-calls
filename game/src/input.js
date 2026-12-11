// Keyboard and mouse, turned into game actions. Movement is turn-based: every key
// press is one turn, so the game never needs the key to repeat. Mouse clicks step the
// adventurer toward the clicked tile or attack an adjacent foe.
import { MAP } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

export function createInput(canvas, hooks) {
  const moveQueue = [];
  const throwQueue = [];
  const actions = { flags: 0, rest: false, wait: false, potion: false, newSeed: false };
  let throwing = false;
  let mouseTarget = null;

  function onKey(event) {
    if (event.repeat) return;
    const key = event.key;
    if (key === ' ' || key === 'Enter') {
      // Space waits a turn in play and confirms on the title / end screens; the
      // caller decides by the screen it is on.
      actions.flags |= ACTION_CONFIRM;
      actions.wait = true;
      event.preventDefault();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      actions.flags |= ACTION_PAUSE;
      return;
    }
    if (key === 'r' || key === 'R') {
      actions.flags |= ACTION_RESTART;
      return;
    }
    if (key === '.' || key === '>') {
      actions.rest = true;
      return;
    }
    if (key === 'f' || key === 'F') {
      throwing = true;
      hooks.onThrowArm?.();
      return;
    }
    if (key === 'q' || key === 'Q') {
      actions.potion = true;
      return;
    }
    const move = MOVES[key];
    if (move) {
      if (key === 'n') actions.newSeed = true; // only read on the title screen
      if (throwing) {
        throwing = false;
        throwQueue.push({ dx: move[0], dy: move[1] });
      } else {
        moveQueue.push({ dx: move[0], dy: move[1] });
      }
      event.preventDefault();
    }
  }

  function onMouse(event) {
    // Mirror the renderer's letterbox: the 1280x720 field is scaled to fit the
    // canvas and centred, so invert that transform before reading the cell.
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const offX = (rect.width - 1280 * scale) / 2;
    const offY = (rect.height - 720 * scale) / 2;
    const fieldX = (event.clientX - rect.left - offX) / scale;
    const fieldY = (event.clientY - rect.top - offY) / scale;
    const col = Math.floor((fieldX - MAP.x) / MAP.cellW);
    const row = Math.floor((fieldY - MAP.y) / MAP.cellH);
    if (col >= 0 && col < MAP.cols && row >= 0 && row < MAP.rows) {
      mouseTarget = { x: col, y: row };
    }
  }

  canvas.addEventListener('click', onMouse);
  window.addEventListener('keydown', onKey);

  return {
    /** The next queued move, or null. */
    takeMove() {
      return moveQueue.shift() ?? null;
    },
    takeThrow() {
      return throwQueue.shift() ?? null;
    },
    takeMouseTarget() {
      const t = mouseTarget;
      mouseTarget = null;
      return t;
    },
    takeActions() {
      const out = { ...actions };
      actions.flags = 0;
      actions.rest = false;
      actions.wait = false;
      actions.potion = false;
      actions.newSeed = false;
      return out;
    },
    isThrowing() {
      return throwing;
    },
    cancelThrow() {
      throwing = false;
    },
  };
}
