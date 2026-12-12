// Tidechart Labyrinth — game state, input and the main loop.
// A lantern cartographer charts three dusk stone-garden mazes: the parchment map
// inks in as she walks, Tide Shards unseal the exit gate, wisps patrol, the tide rises.

import { makeRng, generateMaze, findPath, farthestCell, placeShards, placeLowCells, isWall, key } from './maze.js';
import { DEPTHS, HINTS_PER_DEPTH, WISP_PENALTY_SECONDS, gradeFor, formatTime } from './levels.js';
import { SoundBank } from './audio.js';
import { drawScene, mazeGeometry, VIEW_W, VIEW_H } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || (Date.now() % 100000);
const shotMode = params.get('shot');

const s = {
  screen: 'title',
  depth: 0,
  selectedDepth: 0,
  cfg: DEPTHS[0],
  maze: null,
  explored: new Set(),
  lowCells: new Set(),
  shards: [],
  shardsTaken: 0,
  exit: { x: 1, y: 1 },
  gateOpen: false,
  player: { x: 1.5, y: 1.5, face: 1, walk: 0, moving: false, invuln: 0 },
  checkpoint: { x: 1.5, y: 1.5 },
  wisps: [],
  steps: 0,
  time: 0,
  totalTime: 0,
  hints: HINTS_PER_DEPTH,
  hintTarget: null,
  hintPath: null,
  hintTimer: 0,
  tide: 0,
  tideClock: 0,
  particles: [],
  floaters: [],
  message: '',
  messageTimer: 0,
  buttons: [],
  mouse: { x: -99, y: -99 },
  geo: null,
  chartedPct: 0,
  best: loadBest(),
  finalGrade: { grade: 'S', title: '' },
  autoPath: [],
  lastCell: '1,1',
  gateMsgCooldown: 0,
  stepSoundClock: 0,
};
const keys = new Set();

function loadBest() {
  try { return Number(localStorage.getItem('tidechart-best')) || 0; } catch { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem('tidechart-best', String(Math.round(v))); } catch { /* offline file: fine */ }
}

function reveal(cx, cy, radius = 3.2) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= s.maze.cols || y >= s.maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius + 0.4) s.explored.add(key(x, y));
    }
  }
  s.chartedPct = s.explored.size / (s.maze.cols * s.maze.rows);
}

function say(message, seconds = 3.2) {
  s.message = message;
  s.messageTimer = seconds;
}

function burst(x, y, color, n = 16, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    s.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      age: 0, life: 0.55 + Math.random() * 0.5, size: 2 + Math.random() * 3, color,
    });
  }
}

/** Build one depth: maze, gate at the far end, shards, tide pools, wisp patrols. */
function setupDepth(depth) {
  s.depth = depth;
  s.cfg = DEPTHS[depth];
  const rng = makeRng(baseSeed + depth * 1013);
  s.maze = generateMaze(s.cfg.cols, s.cfg.rows, rng);
  const start = [1, 1];
  const far = farthestCell(s.maze, start[0], start[1]);
  s.exit = { x: far.cell[0], y: far.cell[1] };
  s.shards = placeShards(s.maze, s.cfg.shards, rng, start, far.cell, far.dist);
  s.lowCells = placeLowCells(s.maze, rng, start);
  s.shardsTaken = 0;
  s.gateOpen = false;
  s.explored = new Set();
  s.player = { x: 1.5, y: 1.5, face: 1, walk: 0, moving: false, invuln: 0 };
  s.checkpoint = { x: 1.5, y: 1.5 };
  s.lastCell = '1,1';
  s.steps = 0;
  s.time = 0;
  s.hints = HINTS_PER_DEPTH;
  s.hintTarget = null; s.hintPath = null; s.hintTimer = 0;
  s.tide = 0; s.tideClock = 0;
  s.particles = []; s.floaters = [];
  s.autoPath = [];
  s.gateMsgCooldown = 0;
  // Wisps patrol between two distant floor cells, away from the spawn.
  s.wisps = [];
  const farCells = s.maze.floors.filter(([x, y]) => (far.dist.get(key(x, y)) ?? 0) > 14);
  for (let i = 0; i < s.cfg.wisps && farCells.length > 4; i++) {
    const a = farCells[Math.floor(rng() * farCells.length)];
    let b = farCells[Math.floor(rng() * farCells.length)];
    for (let tries = 0; tries < 12 && Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) < 9; tries++) {
      b = farCells[Math.floor(rng() * farCells.length)];
    }
    const path = findPath(s.maze, a[0], a[1], b[0], b[1]) || [];
    s.wisps.push({
      x: a[0] + 0.5, y: a[1] + 0.5, home: a, path, pathIdx: 0, dir: 1, phase: rng() * 6.28,
    });
  }
  reveal(1, 1, 3.4);
}

function startRun(fromDepth) {
  s.totalTime = 0;
  setupDepth(fromDepth);
  s.screen = 'play';
  say(`Chart ${s.cfg.name} — find ${s.cfg.shards} Tide Shards ◆`, 3.6);
  announce(`Depth ${s.depth + 1}. Find ${s.cfg.shards} Tide Shards to unseal the exit gate.`);
}

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function collides(x, y) {
  const r = 0.31;
  for (const [cx, cy] of [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]]) {
    if (isWall(s.maze, Math.floor(cx), Math.floor(cy))) return true;
  }
  return false;
}

function movePlayer(dt) {
  let dx = 0, dy = 0;
  if (keys.has('left')) dx -= 1;
  if (keys.has('right')) dx += 1;
  if (keys.has('up')) dy -= 1;
  if (keys.has('down')) dy += 1;
  if (dx || dy) s.autoPath = [];
  else if (s.autoPath.length) {
    const [tx, ty] = s.autoPath[0];
    const gx = tx + 0.5, gy = ty + 0.5;
    const vx = gx - s.player.x, vy = gy - s.player.y;
    if (Math.hypot(vx, vy) < 0.09) s.autoPath.shift();
    else { dx = vx; dy = vy; }
  }
  const len = Math.hypot(dx, dy);
  s.player.moving = len > 0.01;
  if (!s.player.moving) return;
  dx /= len; dy /= len;
  if (Math.abs(dx) > 0.2) s.player.face = dx > 0 ? 1 : -1;
  const cellX = Math.floor(s.player.x), cellY = Math.floor(s.player.y);
  const flooded = s.lowCells.has(key(cellX, cellY)) && s.tide > 0.45;
  const speed = flooded ? 2.5 : 4.6; // cells per second; flooded paths drag at your boots
  const nx = s.player.x + dx * speed * dt;
  const ny = s.player.y + dy * speed * dt;
  if (!collides(nx, s.player.y)) s.player.x = nx;
  if (!collides(s.player.x, ny)) s.player.y = ny;
  s.player.walk += dt * speed * 0.62;
  s.stepSoundClock -= dt;
  if (s.stepSoundClock <= 0) { sound.step(flooded); s.stepSoundClock = flooded ? 0.34 : 0.26; }
  const nowCell = key(Math.floor(s.player.x), Math.floor(s.player.y));
  if (nowCell !== s.lastCell) {
    s.lastCell = nowCell;
    s.steps++;
    reveal(Math.floor(s.player.x), Math.floor(s.player.y));
  }
}

function updateWisps(dt) {
  for (const w of s.wisps) {
    if (!w.path.length) continue;
    const target = w.path[w.pathIdx];
    const gx = target[0] + 0.5, gy = target[1] + 0.5;
    const vx = gx - w.x, vy = gy - w.y;
    const d = Math.hypot(vx, vy);
    const step = s.cfg.wispSpeed * dt;
    if (d < step) {
      w.x = gx; w.y = gy;
      w.pathIdx += w.dir;
      if (w.pathIdx >= w.path.length || w.pathIdx < 0) {
        w.dir *= -1;
        w.pathIdx = Math.max(0, Math.min(w.path.length - 1, w.pathIdx + w.dir));
      }
    } else {
      w.x += (vx / d) * step;
      w.y += (vy / d) * step;
    }
    if (Math.random() < dt * 6) {
      s.particles.push({
        x: w.x, y: w.y + 0.25, vx: (Math.random() - 0.5) * 0.3, vy: 0.35,
        age: 0, life: 0.7, size: 2.2, color: 'rgba(160,230,255,0.8)',
      });
    }
  }
}

function checkPickupsAndGate() {
  for (const sh of s.shards) {
    if (sh.taken) continue;
    if (Math.hypot(s.player.x - (sh.x + 0.5), s.player.y - (sh.y + 0.5)) < 0.58) {
      sh.taken = true;
      s.shardsTaken++;
      s.checkpoint = { x: sh.x + 0.5, y: sh.y + 0.5 };
      burst(sh.x + 0.5, sh.y + 0.5, '#8ef0ff', 22, 2.6);
      s.floaters.push({ x: sh.x + 0.5, y: sh.y, text: '◆ Tide Shard!', color: '#aef4ff', age: 0, life: 1.4 });
      sound.shard();
      if (s.shardsTaken >= s.shards.length) {
        s.gateOpen = true;
        reveal(s.exit.x, s.exit.y, 2.2);
        say('✦ The exit gate is unsealed — sail out! ⚑', 4);
        sound.gateOpen();
        announce('All Tide Shards gathered. The exit gate is open.');
      } else {
        say(`◆ Shard ${s.shardsTaken}/${s.shards.length} — checkpoint set`, 2.6);
      }
    }
  }
  const onGate = Math.floor(s.player.x) === s.exit.x && Math.floor(s.player.y) === s.exit.y;
  if (onGate && s.gateOpen) finishDepth();
  else if (onGate && s.gateMsgCooldown <= 0) {
    say(`🔒 Sealed — ${s.shards.length - s.shardsTaken} Tide Shard(s) still missing ◆`, 2.8);
    sound.gateLocked();
    s.gateMsgCooldown = 2.2;
  }
}

function checkWispTouch() {
  if (s.player.invuln > 0) return;
  for (const w of s.wisps) {
    if (Math.hypot(s.player.x - w.x, s.player.y - w.y) < 0.55) {
      s.time += WISP_PENALTY_SECONDS;
      s.floaters.push({ x: s.player.x, y: s.player.y - 0.6, text: `+${WISP_PENALTY_SECONDS}s wisp!`, color: '#ffb3a0', age: 0, life: 1.6 });
      burst(s.player.x, s.player.y, '#bfeaff', 20, 2.4);
      sound.wispHit();
      s.player.x = s.checkpoint.x;
      s.player.y = s.checkpoint.y;
      s.player.invuln = 2.5;
      s.autoPath = [];
      s.lastCell = key(Math.floor(s.player.x), Math.floor(s.player.y));
      reveal(Math.floor(s.player.x), Math.floor(s.player.y));
      say('👻 A wisp brushes you back to your checkpoint (+5s)', 3);
      announce('A wisp caught you. Five seconds added; back to your checkpoint.');
      break;
    }
  }
}

function finishDepth() {
  // A thoroughly charted garden earns a surveyor's time bonus.
  s.chartBonus = s.chartedPct >= 0.9 ? 10 : s.chartedPct >= 0.75 ? 5 : 0;
  if (s.chartBonus) {
    s.time = Math.max(1, s.time - s.chartBonus);
    s.floaters.push({
      x: s.exit.x + 0.5, y: s.exit.y - 0.4,
      text: `✎ charted ${Math.round(s.chartedPct * 100)}%  −${s.chartBonus}s bonus`,
      color: '#ffe29a', age: 0, life: 1.8,
    });
  }
  s.totalTime += s.time;
  burst(s.exit.x + 0.5, s.exit.y + 0.5, '#ffd98a', 42, 3.4);
  sound.win();
  if (s.depth >= DEPTHS.length - 1) {
    const par = DEPTHS.slice(s.selectedDepth).reduce((sum, d) => sum + d.par, 0);
    s.finalGrade = gradeFor(s.totalTime, par);
    if (s.selectedDepth === 0 && (!s.best || s.totalTime < s.best)) {
      s.best = s.totalTime;
      saveBest(s.best);
    }
    s.screen = 'final';
    announce(`Chart complete in ${formatTime(s.totalTime)}. Grade ${s.finalGrade.grade}.`);
  } else {
    s.screen = 'clear';
    announce(`Depth charted in ${formatTime(s.time)}.`);
  }
}

function useHint() {
  if (s.screen !== 'play') return;
  if (s.hints <= 0) { say('🧭 The compass is spent for this depth', 2.4); return; }
  const px = Math.floor(s.player.x), py = Math.floor(s.player.y);
  let target = null, bestPath = null;
  for (const sh of s.shards) {
    if (sh.taken) continue;
    const path = findPath(s.maze, px, py, sh.x, sh.y);
    if (path && (!bestPath || path.length < bestPath.length)) { bestPath = path; target = sh; }
  }
  if (!target) {
    bestPath = findPath(s.maze, px, py, s.exit.x, s.exit.y);
    target = s.exit;
  }
  if (!bestPath) return;
  s.hints--;
  s.hintTarget = { x: target.x, y: target.y };
  s.hintPath = bestPath;
  s.hintTimer = 3.6;
  sound.hint();
  say(s.gateOpen ? '🧭 Compass: to the exit gate ⚑' : '🧭 Compass: nearest Tide Shard ◆', 2.6);
}

function update(dt) {
  s.messageTimer = Math.max(0, s.messageTimer - dt);
  s.gateMsgCooldown = Math.max(0, s.gateMsgCooldown - dt);
  s.hintTimer = Math.max(0, s.hintTimer - dt);
  for (const p of s.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1.6 * dt;
  }
  s.particles = s.particles.filter((p) => p.age < p.life);
  for (const f of s.floaters) f.age += dt;
  s.floaters = s.floaters.filter((f) => f.age < f.life);
  if (s.screen !== 'play') return;
  s.time += dt;
  s.player.invuln = Math.max(0, s.player.invuln - dt);
  s.tideClock += dt;
  const phase = (s.tideClock % s.cfg.tidePeriod) / s.cfg.tidePeriod;
  const wasHigh = s.tide > 0.72;
  s.tide = s.cfg.tideHeight * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
  if (!wasHigh && s.tide > 0.72) say('🌊 High tide — low paths are flooded!', 2.8);
  movePlayer(dt);
  updateWisps(dt);
  checkPickupsAndGate();
  if (s.screen === 'play') checkWispTouch();
  // Lantern sparks drifting up now and then.
  if (Math.random() < dt * 3) {
    s.particles.push({
      x: s.player.x + 0.45 * s.player.face, y: s.player.y,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.55,
      age: 0, life: 0.9, size: 1.8, color: 'rgba(255,220,150,0.9)',
    });
  }
}

// ---------- input ----------

const KEYMAP = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
};
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  sound.unlock();
  if (KEYMAP[k]) { keys.add(KEYMAP[k]); e.preventDefault(); }
  else if (k === 'p' || k === 'escape') {
    if (s.screen === 'play') s.screen = 'pause';
    else if (s.screen === 'pause') s.screen = 'play';
  } else if (k === 'r' && (s.screen === 'play' || s.screen === 'pause')) {
    setupDepth(s.depth); s.screen = 'play'; say('↻ Depth restarted — fresh parchment', 2.4);
  } else if (k === 'h') useHint();
  else if (k === 'm') say(sound.toggleMute() ? '🔇 Sound off' : '🔊 Sound on', 1.8);
  else if ((k === 'enter' || k === ' ') && s.screen === 'title') startRun(s.selectedDepth);
  else if ((k === 'enter' || k === ' ') && s.screen === 'clear') { setupDepth(s.depth + 1); s.screen = 'play'; }
  else if ((k === 'enter' || k === ' ') && s.screen === 'final') { s.screen = 'title'; setupDepth(0); }
});
window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.key.toLowerCase()];
  if (k) keys.delete(k);
});

function toView(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
  };
}
canvas.addEventListener('mousemove', (e) => { s.mouse = toView(e); });
canvas.addEventListener('click', (e) => {
  sound.unlock();
  const { x, y } = toView(e);
  s.mouse = { x, y };
  for (const b of s.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      sound.click();
      handleButton(b.id);
      return;
    }
  }
  if (s.screen !== 'play' || !s.geo) return;
  // Click a floor cell: BFS-walk there. Clicking a wall walks to its nearest open neighbour.
  let cx = Math.floor((x - s.geo.x) / s.geo.cell);
  let cy = Math.floor((y - s.geo.y) / s.geo.cell);
  if (cx < 0 || cy < 0 || cx >= s.maze.cols || cy >= s.maze.rows) return;
  if (isWall(s.maze, cx, cy)) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [cx + dx, cy + dy])
      .find(([nx, ny]) => !isWall(s.maze, nx, ny));
    if (!near) return;
    [cx, cy] = near;
  }
  const path = findPath(s.maze, Math.floor(s.player.x), Math.floor(s.player.y), cx, cy);
  if (path && path.length) {
    s.autoPath = path;
    burst(cx + 0.5, cy + 0.5, '#ffe29a', 8, 1.4);
  }
});

function handleButton(id) {
  if (id.startsWith('depth-')) s.selectedDepth = Number(id.slice(6));
  else if (id === 'play') startRun(s.selectedDepth);
  else if (id === 'next') { setupDepth(s.depth + 1); s.screen = 'play'; say(`Chart ${s.cfg.name} — find ${s.cfg.shards} Tide Shards ◆`, 3.6); }
  else if (id === 'again') { s.screen = 'title'; s.selectedDepth = 0; setupDepth(0); }
  else if (id === 'resume') s.screen = 'play';
  else if (id === 'restart') { setupDepth(s.depth); s.screen = 'play'; }
  else if (id === 'menu') { s.screen = 'title'; setupDepth(s.selectedDepth); }
}

// ---------- deterministic screenshot setups (?shot=start|play|map|end&seed=7) ----------

function walkExploredTo(targetCell, fraction = 1) {
  const path = findPath(s.maze, 1, 1, targetCell.x, targetCell.y) || [];
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) reveal(path[i][0], path[i][1], 3.2);
  const end = path[upto - 1] || [1, 1];
  s.player.x = end[0] + 0.5;
  s.player.y = end[1] + 0.5;
  s.lastCell = key(end[0], end[1]);
  return path;
}

function arrangeShot(mode) {
  s.best = 214;
  if (mode === 'start') {
    setupDepth(0);
    walkExploredTo(s.exit, 0.4);
    s.player.x = 1.5; s.player.y = 1.5;
    s.screen = 'title';
  } else if (mode === 'play') {
    setupDepth(0);
    s.screen = 'play';
    walkExploredTo(s.exit, 0.46);
    // One shard already in the satchel, the rest still glittering in the garden.
    const first = s.shards[0];
    first.taken = true;
    s.shardsTaken = 1;
    s.checkpoint = { x: first.x + 0.5, y: first.y + 0.5 };
    reveal(first.x, first.y, 3.2);
    for (const sh of s.shards) if (!sh.taken) reveal(sh.x, sh.y, 2.1);
    reveal(s.exit.x, s.exit.y, 1.8);
    s.time = 47; s.steps = 132; s.tide = 0.8; s.tideClock = s.cfg.tidePeriod / 2;
    s.hints = 2;
    const px = Math.floor(s.player.x), py = Math.floor(s.player.y);
    const next = s.shards.find((sh) => !sh.taken);
    s.hintTarget = { x: next.x, y: next.y };
    s.hintPath = findPath(s.maze, px, py, next.x, next.y);
    s.hintTimer = 3.6;
    say('🌊 High tide — low paths are flooded!', 9);
    burst(s.player.x, s.player.y - 0.4, '#ffd98a', 10, 1.6);
  } else if (mode === 'map') {
    setupDepth(1);
    s.screen = 'play';
    // Nearly the whole chart inked in; a foggy corner still hides in the south-west.
    for (let y = 0; y < s.maze.rows; y++) {
      for (let x = 0; x < s.maze.cols; x++) {
        if (x < 6 && y > s.maze.rows - 7) continue;
        s.explored.add(key(x, y));
      }
    }
    s.chartedPct = s.explored.size / (s.maze.cols * s.maze.rows);
    for (const sh of s.shards) sh.taken = true;
    s.shardsTaken = s.shards.length;
    s.gateOpen = true;
    const near = findPath(s.maze, 1, 1, s.exit.x, s.exit.y) || [];
    const stand = near[Math.max(0, near.length - 4)] || [s.exit.x, s.exit.y];
    s.player.x = stand[0] + 0.5;
    s.player.y = stand[1] + 0.5;
    s.time = 98; s.steps = 286; s.tide = 0.34; s.hints = 1;
    say('✦ The exit gate is unsealed — sail out! ⚑', 9);
    burst(s.exit.x + 0.5, s.exit.y + 0.5, '#ffd98a', 18, 2.2);
  } else if (mode === 'end') {
    setupDepth(2);
    for (let y = 0; y < s.maze.rows; y++) {
      for (let x = 0; x < s.maze.cols; x++) s.explored.add(key(x, y));
    }
    s.chartedPct = 1;
    for (const sh of s.shards) sh.taken = true;
    s.shardsTaken = s.shards.length;
    s.gateOpen = true;
    s.player.x = s.exit.x + 0.5;
    s.player.y = s.exit.y + 0.5;
    s.time = 121; s.steps = 402; s.totalTime = 268; s.tide = 0.5;
    s.finalGrade = gradeFor(268, DEPTHS.reduce((sum, d) => sum + d.par, 0));
    s.screen = 'final';
  }
}

// ---------- canvas sizing + loop ----------

function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW_W * scale * dpr);
  canvas.height = Math.round(VIEW_H * scale * dpr);
  canvas.style.width = `${Math.round(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

if (shotMode) arrangeShot(shotMode);
else setupDepth(0);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotMode) update(dt);
  else {
    // Screenshot mode: freeze the run, keep only the ambient animation alive.
    s.messageTimer = Math.max(s.messageTimer, 1);
    for (const p of s.particles) { p.age += dt * 0.35; p.x += p.vx * dt * 0.35; p.y += p.vy * dt * 0.35; }
    s.particles = s.particles.filter((p) => p.age < p.life);
  }
  const scale = canvas.width / VIEW_W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawScene(ctx, s, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local verification scripts; harmless in play.
window.__tidechart = { state: s, setupDepth, startRun, mazeGeometry };
