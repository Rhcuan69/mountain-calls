// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The map is drawn as ASCII glyphs on a canvas; the side panel names the seed,
// the region, the quest, the true clue and the gear, so the game reads at a glance.
import { FIELD, FONT, GEAR, MAP, PALETTE, PANEL, PLAYER, REGION_NAMES, TILE } from './config.js';
import { seedName } from './random.js';
import { regionAt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const GLYPH_COLOR = {
  [TILE.WALL]: PALETTE.wall,
  [TILE.FLOOR]: PALETTE.floor,
  [TILE.GRASS]: PALETTE.grass,
  [TILE.PINE]: PALETTE.pine,
  [TILE.WATER]: PALETTE.water,
  [TILE.PEAK]: PALETTE.peak,
  [TILE.SNOW]: PALETTE.snow,
  [TILE.BRIDGE]: PALETTE.gold,
  [TILE.RUBBLE]: '#7a6a55',
  [TILE.GATE_DARK]: PALETTE.purple,
  [TILE.GATE_ICE]: PALETTE.ice,
  [TILE.GATE_CHASM]: '#a9805a',
  [TILE.GATE_STORM]: '#dfe9f5',
  [TILE.SHRINE]: PALETTE.purple,
  [TILE.RELIC]: PALETTE.gold,
  [TILE.SIGN]: '#7fd4d4',
  [TILE.POTION]: PALETTE.red,
  [TILE.STONE]: '#9aa3b2',
  [TILE.GEAR]: PALETTE.gold,
  [TILE.TRAILHEAD]: PALETTE.green,
};

const ENEMY_COLOR = {
  wolf: '#b9c0cc',
  bandit: PALETTE.orange,
  wraith: PALETTE.ice,
  troll: '#c98a6b',
  beast: '#ff5a6e',
};

const TITLE_ART = [
  '        /\\        /\\        /\\',
  '       /  \\  /\\  /  \\  /\\  /  \\',
  '      /    \\/  \\/    \\/  \\/    \\',
  '     /  /\\      /\\      /\\  /\\  \\',
  '    /  /  \\    /  \\    /  \\/  \\  \\',
  '   /__/    \\__/    \\__/    \\__/   \\',
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function wrap(value, maxChars) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
        lines.push(line.trim());
        line = word;
      } else {
        line += ' ' + word;
      }
    }
    if (line.trim().length > 0) lines.push(line.trim());
    return lines;
  }

  function drawTopBar(state) {
    text('WHEN THE MOUNTAIN CALLS', 16, 28, 22, PALETTE.gold, 'left', true);
    text(`Seed ${seedName(state.seed)}`, FIELD.width - 16, 28, 16, PALETTE.muted, 'right');
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 38, FIELD.width, 1);
  }

  function drawBottomBar() {
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 652, FIELD.width, 1);
    text('Arrows / WASD move · . rest · Q potion · F throw stone · P pause · R restart · click a tile to step', 16, 676, 13, PALETTE.muted);
    text('All art is original ASCII drawn in code — no external assets. Built for make.fun.', 16, 698, 13, PALETTE.muted);
  }

  function isDark(state, x, y) {
    // Beast Hollow is pitch dark without the lantern: only the tiles beside you show.
    if (state.player.gear.lantern) return false;
    if (regionAt(x, y) !== 7) return false;
    const dx = Math.abs(x - state.player.x);
    const dy = Math.abs(y - state.player.y);
    return Math.max(dx, dy) > 3;
  }

  function drawMap(world) {
    const state = world.state;
    context.fillStyle = '#05070b';
    context.fillRect(MAP.x - 4, MAP.y - 4, MAP.cols * MAP.cellW + 8, MAP.rows * MAP.cellH + 8);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(MAP.x - 4.5, MAP.y - 4.5, MAP.cols * MAP.cellW + 9, MAP.rows * MAP.cellH + 9);
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const glyph = world.tileAt(x, y);
        const cx = MAP.x + x * MAP.cellW + MAP.cellW / 2;
        const cy = MAP.y + y * MAP.cellH + MAP.cellH / 2 + 5;
        if (isDark(state, x, y)) {
          // Pitch dark, but not a void: the map's shape shows faintly, the way
          // a dark hollow feels when you know it is there.
          context.globalAlpha = 0.16;
          context.font = `16px ${FONT}`;
          context.fillStyle = GLYPH_COLOR[glyph] ?? PALETTE.floor;
          context.textAlign = 'center';
          context.textBaseline = 'middle';
          context.fillText(glyph, cx, cy);
          context.globalAlpha = 1;
          continue;
        }
        // The goat trail the avalanche opens glows faintly gold underfoot.
        if (state.trail.has(`${x},${y}`) && glyph === TILE.FLOOR) {
          context.fillStyle = '#2e2a18';
          context.fillRect(MAP.x + x * MAP.cellW, MAP.y + y * MAP.cellH, MAP.cellW, MAP.cellH);
        }
        if (glyph === TILE.FLOOR || glyph === TILE.GRASS || glyph === TILE.SNOW || glyph === TILE.CHASM) {
          context.font = `16px ${FONT}`;
          context.fillStyle = GLYPH_COLOR[glyph] ?? PALETTE.floor;
          context.textAlign = 'center';
          context.textBaseline = 'middle';
          context.fillText(glyph, cx, cy);
          continue;
        }
        context.font = `bold 16px ${FONT}`;
        context.fillStyle = GLYPH_COLOR[glyph] ?? PALETTE.text;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(glyph, cx, cy);
      }
    }
    // Foes, then the adventurer on top.
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0) continue;
      if (isDark(state, enemy.x, enemy.y)) continue;
      const cx = MAP.x + enemy.x * MAP.cellW + MAP.cellW / 2;
      const cy = MAP.y + enemy.y * MAP.cellH + MAP.cellH / 2 + 5;
      context.font = `bold 16px ${FONT}`;
      context.fillStyle = ENEMY_COLOR[enemy.kind] ?? PALETTE.red;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(enemy.glyph, cx, cy);
      if (enemy.maxHp > 1) {
        context.fillStyle = '#20242e';
        context.fillRect(cx - 7, MAP.y + enemy.y * MAP.cellH + 1, 14, 2);
        context.fillStyle = PALETTE.red;
        context.fillRect(cx - 7, MAP.y + enemy.y * MAP.cellH + 1, 14 * (enemy.hp / enemy.maxHp), 2);
      }
    }
    const p = state.player;
    const pcx = MAP.x + p.x * MAP.cellW + MAP.cellW / 2;
    const pcy = MAP.y + p.y * MAP.cellH + MAP.cellH / 2 + 5;
    context.font = 'bold 17px ' + FONT;
    context.fillStyle = PALETTE.gold;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('@', pcx, pcy);
  }

  function drawPanel(world, screen, extras) {
    const state = world.state;
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x - 8, PANEL.y - 8, w + 16, MAP.rows * MAP.cellH + 16);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x - 8.5, PANEL.y - 8.5, w + 17, MAP.rows * MAP.cellH + 17);
    let y = PANEL.y + 18;
    const lineH = 19;

    function heading(label) {
      text(label, x, y, 12, PALETTE.muted, 'left', true);
      y += lineH;
    }

    // Region and quest.
    const region = world.regionAt(state.player.x, state.player.y);
    text(`REGION ${region + 1} / 9 — ${REGION_NAMES[region]}`, x, y, 15, PALETTE.text, 'left', true);
    y += 24;
    heading('QUEST');
    text(state.quest.title, x, y, 15, PALETTE.gold, 'left', true);
    y += lineH;
    let status = '';
    if (state.quest.key === 'relic') status = state.objectiveDone ? 'Relic recovered ✓' : 'Relic: not found';
    if (state.quest.key === 'curse') status = state.objectiveDone ? 'Curse broken ✓' : `Shrines smashed: ${3 - state.shrinesLeft}/3`;
    if (state.quest.key === 'beast') {
      const beast = state.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
      status = state.objectiveDone ? 'Beast driven out ✓' : beast ? `Beast: alive (HP ${beast.hp})` : 'Beast: alive';
    }
    text(status, x, y, 14, state.objectiveDone ? PALETTE.green : PALETTE.text);
    y += lineH;
    for (const line of wrap(state.quest.goal, 44)) {
      text(line, x, y, 13, PALETTE.muted);
      y += 17;
    }
    y += 4;
    heading('TRUE CLUE');
    for (const line of wrap(state.quest.clue, 44)) {
      text(line, x, y, 13, '#7fd4d4');
      y += 17;
    }
    y += 6;

    // Gear.
    heading('GEAR');
    for (const [key, gear] of Object.entries(GEAR)) {
      const got = state.player.gear[key] === true;
      text(`${got ? '[✓]' : '[ ]'} ${gear.name}`, x, y, 14, got ? PALETTE.green : PALETTE.muted);
      y += lineH;
    }
    y += 4;

    // Health, potions, stones, turns, kills.
    heading('ADVENTURER');
    const hpFrac = state.player.hp / PLAYER.maxHp;
    text(`HP ${state.player.hp}/${PLAYER.maxHp}`, x, y, 14, hpFrac > 0.5 ? PALETTE.text : PALETTE.red, 'left', true);
    context.fillStyle = '#20242e';
    context.fillRect(x + 110, y - 11, 150, 10);
    context.fillStyle = hpFrac > 0.5 ? PALETTE.green : PALETTE.red;
    context.fillRect(x + 110, y - 11, 150 * hpFrac, 10);
    y += lineH + 2;
    text(`Potions ${state.player.potions} · Stones ${state.player.stones} · Turns ${state.turns} · Kills ${state.player.kills}`, x, y, 13, PALETTE.text);
    y += lineH + 2;

    // The foe in reach, if any: the tactical choice on screen.
    const foe = adjacentFoe(world);
    if (foe) {
      text(`FOE IN REACH: ${foe.name} — HP ${foe.hp}/${foe.maxHp}, hits ${foe.dmg}`, x, y, 13, PALETTE.red, 'left', true);
      y += lineH;
      text('Bump to attack · F + direction to throw · . to rest', x, y, 12, PALETTE.muted);
      y += lineH;
    } else {
      text('No foe in reach.', x, y, 13, PALETTE.muted);
      y += lineH;
    }
    if (extras.throwing) {
      text('THROW: press a direction key (arrows / WASD)', x, y, 13, PALETTE.gold, 'left', true);
      y += lineH;
    }
    y += 4;

    // The mountain's change, when it happens.
    if (state.returning) {
      text('THE PASS HAS CHANGED!', x, y, 14, PALETTE.gold, 'left', true);
      y += lineH;
      text('Avalanche buried your way in. A goat', x, y, 13, PALETTE.gold);
      y += 17;
      text('trail winds down the east face. Go home!', x, y, 13, PALETTE.gold);
      y += 17;
      y += 2;
    }

    // Message log.
    heading('LOG');
    const lines = state.log.slice(-6);
    for (const line of lines) {
      for (const part of wrap(line, 44)) {
        text(part, x, y, 12, PALETTE.muted);
        y += 15;
      }
    }
  }

  function adjacentFoe(world) {
    const p = world.state.player;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const foe = world.enemyAt(p.x + dx, p.y + dy);
      if (foe) return foe;
    }
    return null;
  }

  function drawCentrePanel(title, lines, prompt, titleColor) {
    const width = 760;
    const height = 120 + lines.length * 26 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 12, 18, 0.94)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 64, 40, titleColor, 'center', true);
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 112 + i * 26, 17, PALETTE.text, 'center');
    });
    text(prompt, FIELD.width / 2, y + height - 30, 18, PALETTE.gold, 'center');
  }

  function drawTitle(world, best) {
    drawMap(world);
    // Dim the map behind the title.
    context.fillStyle = 'rgba(5, 7, 11, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const cx = FIELD.width / 2;
    let y = 120;
    context.font = `bold 20px ${FONT}`;
    context.fillStyle = PALETTE.snow;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    for (const line of TITLE_ART) {
      context.fillText(line, cx, y);
      y += 24;
    }
    y += 26;
    text('WHEN THE MOUNTAIN CALLS', cx, y, 44, PALETTE.gold, 'center', true);
    y += 44;
    text('An ASCII roguelike · nine regions · one quest · gear opens the way', cx, y, 17, PALETTE.text, 'center');
    y += 30;
    text(`Seed ${seedName(world.state.seed)} — Quest: ${world.state.quest.title}`, cx, y, 17, '#7fd4d4', 'center');
    y += 26;
    text(world.state.quest.clue, cx, y, 15, PALETTE.muted, 'center');
    y += 44;
    text('Arrows / WASD to move · . rest · Q potion · F throw a stone · P pause', cx, y, 16, PALETTE.text, 'center');
    y += 26;
    text('Cross the pass, settle the quest, and come home alive.', cx, y, 16, PALETTE.text, 'center');
    y += 46;
    text('Press SPACE to begin · N for a new mountain', cx, y, 20, PALETTE.gold, 'center', true);
    if (best > 0) {
      y += 30;
      text(`Best run so far: ${best} turns to the Trailhead`, cx, y, 15, PALETTE.muted, 'center');
    }
  }

  function drawEnd(world, won, best) {
    drawMap(world);
    context.fillStyle = won ? 'rgba(10, 16, 8, 0.78)' : 'rgba(16, 8, 8, 0.78)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const s = world.state;
    const gearFound = Object.keys(s.player.gear).length;
    const lines = won
      ? [
          'You step onto the Trailhead as the sun breaks over the pass.',
          `Quest: ${s.quest.title} — settled.`,
          `Turns ${s.turns} · Kills ${s.player.kills} · Regions visited ${s.regionsVisited.size}/9 · Gear found ${gearFound}/4`,
          s.turns < best || best === 0 ? 'A new best run!' : `Best run: ${best} turns.`,
        ]
      : [
          s.deathCause,
          s.objectiveDone
            ? `Quest: ${s.quest.title} — settled, but the mountain kept you on the way home.`
            : `Quest: ${s.quest.title} — unfinished.`,
          `Turns ${s.turns} · Kills ${s.player.kills} · Regions visited ${s.regionsVisited.size}/9 · Gear found ${gearFound}/4`,
          'The mountain keeps its secrets — this time.',
        ];
    drawCentrePanel(
      won ? 'THE MOUNTAIN LETS YOU GO' : 'THE RUN ENDS',
      lines,
      'Press R to climb again · N for a new mountain',
      won ? PALETTE.gold : PALETTE.red,
    );
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, best, extras = {}) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTopBar(world.state);
    drawBottomBar();
    if (screen === SCREEN_TITLE) {
      drawTitle(world, best);
      return;
    }
    drawMap(world);
    drawPanel(world, screen, extras);
    if (screen === SCREEN_PAUSED) {
      drawCentrePanel('Paused', ['The mountain waits.'], 'Press P to carry on', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      drawEnd(world, false, best);
    } else if (screen === SCREEN_WIN) {
      drawEnd(world, true, best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
