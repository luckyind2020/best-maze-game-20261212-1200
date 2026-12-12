// Canvas rendering for Tidechart Labyrinth: a dusk coastal stone garden on the left,
// the cartographer's parchment chart filling in on the right, HUD pills along the top.
// Everything is drawn with gradients and paths — no images, no fonts, no network.

import { cellHash, isWall, key } from './maze.js';
import { formatTime } from './levels.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const BOARD = { x: 20, y: 78, w: 856, h: 622 };
const PANEL = { x: 892, y: 78, w: 368, h: 622 };

/** Pixel geometry of the maze board for a depth config (shared with mouse input). */
export function mazeGeometry(cfg) {
  const cell = Math.floor(Math.min(BOARD.w / cfg.cols, BOARD.h / cfg.rows));
  const w = cell * cfg.cols, h = cell * cfg.rows;
  return { cell, x: BOARD.x + (BOARD.w - w) / 2, y: BOARD.y + (BOARD.h - h) / 2, w, h };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, color = '#fff', align = 'left', weight = 600, font = 'Georgia, "Times New Roman", serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawSky(ctx, cfg, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, cfg.sky[0]); g.addColorStop(0.55, cfg.sky[1]); g.addColorStop(1, cfg.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Stars fading in over the dusk, deterministic positions.
  for (let i = 0; i < 90; i++) {
    const sx = cellHash(i, 3, 11) * VIEW_W, sy = cellHash(i, 7, 12) * 300;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.fillStyle = `rgba(255,244,214,${(0.55 * tw * (1 - sy / 340)).toFixed(3)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Low sun disc and a glittering sea strip along the very bottom.
  const sun = ctx.createRadialGradient(1140, 96, 4, 1140, 96, 90);
  sun.addColorStop(0, 'rgba(255,214,150,0.95)');
  sun.addColorStop(0.35, 'rgba(255,170,110,0.55)');
  sun.addColorStop(1, 'rgba(255,170,110,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(1020, 0, 260, 220);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(1140, 96, 26, 0, Math.PI * 2); ctx.fill();
}

function drawBoardFrame(ctx, geo) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,8,30,0.55)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  rr(ctx, geo.x - 12, geo.y - 12, geo.w + 24, geo.h + 24, 16);
  ctx.fillStyle = '#2c2f4a';
  ctx.fill();
  ctx.restore();
  rr(ctx, geo.x - 12, geo.y - 12, geo.w + 24, geo.h + 24, 16);
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawFloors(ctx, s, geo, t) {
  const { cfg, maze } = s;
  const c = geo.cell;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (isWall(maze, x, y)) continue;
      const px = geo.x + x * c, py = geo.y + y * c;
      ctx.fillStyle = (x + y) % 2 ? cfg.floorA : cfg.floorB;
      ctx.fillRect(px, py, c, c);
      // Worn stone speckle and the odd tuft of grass or tiny flower.
      const h1 = cellHash(x, y, 21);
      ctx.fillStyle = 'rgba(90,70,45,0.18)';
      ctx.fillRect(px + h1 * (c - 4), py + cellHash(x, y, 22) * (c - 4), 3, 2);
      if (cellHash(x, y, 23) > 0.86) {
        ctx.strokeStyle = 'rgba(63,140,90,0.8)';
        ctx.lineWidth = 1.4;
        const gx = px + c * 0.3, gy = py + c * 0.78;
        for (let b = -1; b <= 1; b++) {
          ctx.beginPath(); ctx.moveTo(gx, gy);
          ctx.quadraticCurveTo(gx + b * 3, gy - c * 0.22, gx + b * 5, gy - c * 0.34); ctx.stroke();
        }
      }
      if (cellHash(x, y, 24) > 0.93) {
        ctx.fillStyle = cellHash(x, y, 25) > 0.5 ? '#ff9fb2' : '#ffe29a';
        ctx.beginPath(); ctx.arc(px + c * 0.72, py + c * 0.3, Math.max(1.6, c * 0.07), 0, Math.PI * 2); ctx.fill();
      }
      // Flooded low cells: translucent tide water with a moving shine line.
      if (s.lowCells.has(key(x, y)) && s.tide > 0.34) {
        const depth = Math.min(1, (s.tide - 0.34) / 0.4);
        ctx.fillStyle = `rgba(46,140,190,${0.25 + depth * 0.45})`;
        ctx.fillRect(px, py, c, c);
        ctx.strokeStyle = `rgba(190,240,255,${0.35 + depth * 0.4})`;
        ctx.lineWidth = 1.3;
        const wy = py + c * (0.35 + 0.3 * Math.sin(t * 2.2 + x * 0.9 + y * 1.3));
        ctx.beginPath(); ctx.moveTo(px + 2, wy);
        ctx.quadraticCurveTo(px + c / 2, wy - 3, px + c - 2, wy); ctx.stroke();
      }
    }
  }
}

function drawWalls(ctx, s, geo) {
  const { cfg, maze } = s;
  const c = geo.cell;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!isWall(maze, x, y)) continue;
      const px = geo.x + x * c, py = geo.y + y * c;
      const lift = Math.max(3, c * 0.16);
      // South face then the lit top, giving the hedges of stone a low relief.
      ctx.fillStyle = cfg.wallFace;
      ctx.fillRect(px, py, c, c);
      const shade = 0.9 + cellHash(x, y, 31) * 0.25;
      ctx.fillStyle = shadeColor(cfg.wallTop, shade);
      rr(ctx, px + 1, py - lift + 1, c - 2, c - 2, Math.min(5, c * 0.18));
      ctx.fill();
      ctx.strokeStyle = 'rgba(18,20,40,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Moss patches creeping over the stone.
      if (cellHash(x, y, 32) > 0.45) {
        ctx.fillStyle = hexA(cfg.moss, 0.5);
        ctx.beginPath();
        ctx.ellipse(px + c * (0.25 + cellHash(x, y, 33) * 0.5), py - lift + c * 0.4,
          c * 0.24, c * 0.13, cellHash(x, y, 34), 0, Math.PI * 2);
        ctx.fill();
      }
      // A pine or blossom tree crowns the occasional wall block.
      const tree = cellHash(x, y, 35);
      if (tree > 0.93 && y > 0) drawTree(ctx, px + c / 2, py - lift + c * 0.55, c, tree > 0.97);
    }
  }
}

function drawTree(ctx, cx, baseY, c, blossom) {
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(cx - 1.5, baseY - c * 0.28, 3, c * 0.3);
  const blobs = [[0, -0.62, 0.34], [-0.2, -0.42, 0.26], [0.2, -0.42, 0.26]];
  for (const [dx, dy, r] of blobs) {
    ctx.fillStyle = blossom ? '#e58bb0' : '#2f7d5c';
    ctx.beginPath(); ctx.arc(cx + dx * c, baseY + dy * c, r * c, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = blossom ? 'rgba(255,205,226,0.7)' : 'rgba(120,220,170,0.5)';
    ctx.beginPath(); ctx.arc(cx + dx * c - r * c * 0.3, baseY + dy * c - r * c * 0.35, r * c * 0.45, 0, Math.PI * 2); ctx.fill();
  }
}

function shadeColor(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawGate(ctx, s, geo, t) {
  const c = geo.cell;
  const cx = geo.x + (s.exit.x + 0.5) * c;
  const baseY = geo.y + (s.exit.y + 1) * c;
  const open = s.gateOpen;
  // Beacon of light so the goal reads from anywhere in the garden.
  const beam = ctx.createLinearGradient(0, baseY - c * 4.4, 0, baseY);
  beam.addColorStop(0, 'rgba(255,226,150,0)');
  beam.addColorStop(1, open ? 'rgba(255,226,150,0.5)' : 'rgba(160,190,255,0.28)');
  ctx.fillStyle = beam;
  const bw = c * (0.5 + 0.08 * Math.sin(t * 2.4));
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.4, baseY); ctx.lineTo(cx - bw, baseY - c * 4.4);
  ctx.lineTo(cx + bw, baseY - c * 4.4); ctx.lineTo(cx + bw * 0.4, baseY);
  ctx.closePath(); ctx.fill();
  // Portal glow between the pillars.
  const glow = ctx.createRadialGradient(cx, baseY - c * 0.55, 2, cx, baseY - c * 0.55, c * 0.95);
  glow.addColorStop(0, open ? 'rgba(255,240,190,0.95)' : 'rgba(120,150,220,0.55)');
  glow.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - c, baseY - c * 1.6, c * 2, c * 1.7);
  // Stone arch: two pillars, lintel, hanging lanterns.
  ctx.fillStyle = '#46506e';
  rr(ctx, cx - c * 0.52, baseY - c * 1.25, c * 0.24, c * 1.25, 3); ctx.fill();
  rr(ctx, cx + c * 0.28, baseY - c * 1.25, c * 0.24, c * 1.25, 3); ctx.fill();
  ctx.fillStyle = '#59678c';
  rr(ctx, cx - c * 0.62, baseY - c * 1.48, c * 1.24, c * 0.3, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  for (const dx of [-0.4, 0.4]) {
    ctx.beginPath(); ctx.arc(cx + dx * c, baseY - c * 1.05, Math.max(2, c * 0.09), 0, Math.PI * 2); ctx.fill();
  }
  if (open) {
    // Swirling doorway.
    ctx.strokeStyle = 'rgba(255,248,220,0.9)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, baseY - c * 0.55, c * (0.16 + i * 0.11), t * 2 + i * 2.1, t * 2 + i * 2.1 + 3.6);
      ctx.stroke();
    }
  } else {
    // Sealed: crossed chains and a padlock that names the price.
    ctx.strokeStyle = 'rgba(30,34,58,0.85)';
    ctx.lineWidth = Math.max(2, c * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx - c * 0.3, baseY - c * 1.15); ctx.lineTo(cx + c * 0.3, baseY - c * 0.15);
    ctx.moveTo(cx + c * 0.3, baseY - c * 1.15); ctx.lineTo(cx - c * 0.3, baseY - c * 0.15);
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    rr(ctx, cx - c * 0.16, baseY - c * 0.78, c * 0.32, c * 0.3, 3); ctx.fill();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = Math.max(2, c * 0.06);
    ctx.beginPath(); ctx.arc(cx, baseY - c * 0.78, c * 0.11, Math.PI, 0); ctx.stroke();
  }
  // Floating label so the exit is unmistakable in any screenshot.
  const label = open ? 'EXIT OPEN' : `EXIT · ${s.shardsTaken}/${s.shards.length} ◆`;
  ctx.font = `700 ${Math.max(11, c * 0.42)}px Georgia, serif`;
  const tw = ctx.measureText(label).width;
  const labelX = Math.max(geo.x + tw / 2 + 10, Math.min(geo.x + geo.w - tw / 2 - 10, cx));
  const labelY = Math.max(geo.y + 4, baseY - c * 1.98);
  rr(ctx, labelX - tw / 2 - 8, labelY, tw + 16, Math.max(18, c * 0.62), 9);
  ctx.fillStyle = open ? 'rgba(90,64,10,0.88)' : 'rgba(24,28,54,0.88)';
  ctx.fill();
  ctx.strokeStyle = open ? '#ffd98a' : 'rgba(170,195,255,0.7)';
  ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, label, labelX, labelY + Math.max(18, c * 0.62) / 2,
    { size: Math.max(11, c * 0.42), color: open ? '#ffe9b0' : '#cfe0ff', align: 'center', weight: 700 });
}

function drawShards(ctx, s, geo, t) {
  const c = geo.cell;
  for (const sh of s.shards) {
    if (sh.taken) continue;
    const cx = geo.x + (sh.x + 0.5) * c;
    const cy = geo.y + (sh.y + 0.52) * c + Math.sin(t * 2.6 + sh.id * 1.9) * c * 0.07;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, c * 0.75);
    glow.addColorStop(0, 'rgba(140,240,255,0.65)');
    glow.addColorStop(1, 'rgba(140,240,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - c * 0.75, cy - c * 0.75, c * 1.5, c * 1.5);
    // Faceted crystal.
    const r = c * 0.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.25); ctx.lineTo(cx + r * 0.72, cy - r * 0.1);
    ctx.lineTo(cx, cy + r * 1.1); ctx.lineTo(cx - r * 0.72, cy - r * 0.1);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, '#d8fbff'); g.addColorStop(0.5, '#4fd8e8'); g.addColorStop(1, '#1b7fb8');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(230,255,255,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.25); ctx.lineTo(cx, cy + r * 1.1);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
    // Sparkle cross.
    const sp = r * (0.7 + 0.3 * Math.sin(t * 4 + sh.id * 2.4));
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - sp, cy - r * 0.9); ctx.lineTo(cx + sp, cy - r * 0.9);
    ctx.moveTo(cx, cy - r * 0.9 - sp * 0.6); ctx.lineTo(cx, cy - r * 0.9 + sp * 0.6);
    ctx.stroke();
  }
}

function drawPlayer(ctx, s, geo, t) {
  const c = geo.cell;
  const p = s.player;
  const cx = geo.x + p.x * c;
  const cy = geo.y + p.y * c;
  const bob = p.moving ? Math.abs(Math.sin(p.walk * 9)) * c * 0.07 : Math.sin(t * 2) * c * 0.02;
  // Lantern light pool.
  const light = ctx.createRadialGradient(cx, cy, 4, cx, cy, c * 3.4);
  light.addColorStop(0, 'rgba(255,214,140,0.34)');
  light.addColorStop(0.6, 'rgba(255,190,110,0.13)');
  light.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = light;
  ctx.fillRect(cx - c * 3.4, cy - c * 3.4, c * 6.8, c * 6.8);
  // Shadow.
  ctx.fillStyle = 'rgba(20,18,40,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + c * 0.34, c * 0.3, c * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  const blink = p.invuln > 0 && Math.floor(t * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  const flip = p.face < 0 ? -1 : 1;
  ctx.translate(cx, cy - bob);
  ctx.scale(flip, 1);
  // Teal cloak with a gold hem.
  ctx.beginPath();
  ctx.moveTo(0, -c * 0.34);
  ctx.quadraticCurveTo(c * 0.34, -c * 0.05, c * 0.3, c * 0.34);
  ctx.quadraticCurveTo(0, c * 0.44, -c * 0.3, c * 0.34);
  ctx.quadraticCurveTo(-c * 0.34, -c * 0.05, 0, -c * 0.34);
  const cloak = ctx.createLinearGradient(0, -c * 0.34, 0, c * 0.4);
  cloak.addColorStop(0, '#2a9d8f'); cloak.addColorStop(1, '#17685f');
  ctx.fillStyle = cloak; ctx.fill();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(1.4, c * 0.05);
  ctx.beginPath(); ctx.moveTo(-c * 0.29, c * 0.3); ctx.quadraticCurveTo(0, c * 0.42, c * 0.29, c * 0.3); ctx.stroke();
  // Scroll tube across the back.
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillStyle = '#e8d5a8';
  rr(ctx, -c * 0.3, -c * 0.12, c * 0.6, c * 0.15, c * 0.07); ctx.fill();
  ctx.fillStyle = '#b8452e';
  ctx.fillRect(-c * 0.05, -c * 0.12, c * 0.1, c * 0.15);
  ctx.restore();
  // Head and wide cartographer's hat.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(0, -c * 0.42, c * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#24304a';
  ctx.beginPath(); ctx.arc(c * 0.07, -c * 0.43, Math.max(1.3, c * 0.035), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.ellipse(0, -c * 0.56, c * 0.36, c * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -c * 0.56, c * 0.2, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-c * 0.2, -c * 0.6, c * 0.4, c * 0.06);
  // Arm holding the lantern out front.
  ctx.strokeStyle = '#17685f';
  ctx.lineWidth = Math.max(2.4, c * 0.11);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(c * 0.14, -c * 0.08); ctx.lineTo(c * 0.42, c * 0.02); ctx.stroke();
  const lx = c * 0.48, ly = c * 0.14 + Math.sin(t * 3.1) * c * 0.03;
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, c * 0.55);
  lg.addColorStop(0, 'rgba(255,236,180,0.95)'); lg.addColorStop(1, 'rgba(255,200,110,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(lx - c * 0.55, ly - c * 0.55, c * 1.1, c * 1.1);
  ctx.fillStyle = '#3a2c1c';
  rr(ctx, lx - c * 0.11, ly - c * 0.16, c * 0.22, c * 0.3, 2); ctx.fill();
  ctx.fillStyle = '#ffe6a8';
  rr(ctx, lx - c * 0.075, ly - c * 0.11, c * 0.15, c * 0.2, 2); ctx.fill();
  ctx.restore();
}

function drawWisps(ctx, s, geo, t) {
  const c = geo.cell;
  for (const w of s.wisps) {
    const cx = geo.x + w.x * c;
    const cy = geo.y + w.y * c + Math.sin(t * 3 + w.phase) * c * 0.08;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, c * 0.85);
    glow.addColorStop(0, 'rgba(150,230,255,0.5)');
    glow.addColorStop(1, 'rgba(150,230,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - c * 0.85, cy - c * 0.85, c * 1.7, c * 1.7);
    // Ghostly body with a wavy hem.
    ctx.beginPath();
    ctx.arc(cx, cy - c * 0.08, c * 0.3, Math.PI, 0);
    for (let i = 0; i <= 4; i++) {
      const hx = cx + c * 0.3 - (i / 4) * c * 0.6;
      const hy = cy + c * 0.34 + Math.sin(t * 6 + w.phase + i * 1.6) * c * 0.06;
      ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, cy - c * 0.4, 0, cy + c * 0.4);
    g.addColorStop(0, 'rgba(225,250,255,0.95)');
    g.addColorStop(1, 'rgba(110,200,240,0.55)');
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = '#173a5e';
    for (const dx of [-0.11, 0.11]) {
      ctx.beginPath(); ctx.arc(cx + dx * c, cy - c * 0.12, Math.max(1.6, c * 0.05), 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, cy + c * 0.05, Math.max(1.4, c * 0.045), 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticlesAndFloaters(ctx, s, geo) {
  const c = geo.cell;
  for (const p of s.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(geo.x + p.x * c, geo.y + p.y * c, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of s.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    text(ctx, f.text, geo.x + f.x * c, geo.y + f.y * c - f.age * 34,
      { size: 19, color: f.color, align: 'center', weight: 700 });
  }
  ctx.globalAlpha = 1;
}

function drawHintArrow(ctx, s, geo, t) {
  if (!s.hintTarget || s.hintTimer <= 0) return;
  const c = geo.cell;
  const px = geo.x + s.player.x * c, py = geo.y + s.player.y * c;
  const tx = geo.x + (s.hintTarget.x + 0.5) * c, ty = geo.y + (s.hintTarget.y + 0.5) * c;
  const ang = Math.atan2(ty - py, tx - px);
  const r = c * (1.5 + 0.15 * Math.sin(t * 5));
  const ax = px + Math.cos(ang) * r, ay = py + Math.sin(ang) * r;
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = '#ffe29a';
  ctx.strokeStyle = 'rgba(90,64,10,0.8)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(c * 0.42, 0); ctx.lineTo(-c * 0.3, -c * 0.24); ctx.lineTo(-c * 0.12, 0); ctx.lineTo(-c * 0.3, c * 0.24);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  // Dotted route the compass is pointing along.
  if (s.hintPath) {
    ctx.fillStyle = 'rgba(255,226,154,0.75)';
    s.hintPath.forEach(([x, y], i) => {
      if (i % 2) return;
      ctx.beginPath();
      ctx.arc(geo.x + (x + 0.5) * c, geo.y + (y + 0.5) * c, Math.max(2, c * 0.09), 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

/** The parchment chart: explored cells inked in, the rest lost to sea-fog. */
function drawChart(ctx, s, t) {
  const { maze } = s;
  const px = PANEL.x, py = PANEL.y, pw = PANEL.w, ph = PANEL.h;
  ctx.save();
  ctx.shadowColor = 'rgba(10,8,30,0.55)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  rr(ctx, px, py, pw, ph, 14);
  const parch = ctx.createLinearGradient(px, py, px + pw, py + ph);
  parch.addColorStop(0, '#f3e3bc'); parch.addColorStop(0.5, '#ecd9ab'); parch.addColorStop(1, '#e2c98f');
  ctx.fillStyle = parch; ctx.fill();
  ctx.restore();
  rr(ctx, px, py, pw, ph, 14);
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 2.5; ctx.stroke();
  rr(ctx, px + 8, py + 8, pw - 16, ph - 16, 10);
  ctx.strokeStyle = 'rgba(138,106,59,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Age spots on the parchment.
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = 'rgba(160,120,60,0.10)';
    ctx.beginPath();
    ctx.arc(px + cellHash(i, 41) * pw, py + cellHash(i, 42) * ph, 6 + cellHash(i, 43) * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, '✦  T I D E C H A R T  ✦', px + pw / 2, py + 30, { size: 21, color: '#5d4320', align: 'center', weight: 700 });
  text(ctx, s.cfg.name, px + pw / 2, py + 54, { size: 14.5, color: '#7a5c2e', align: 'center', weight: 600 });

  // Map viewport, letterboxed to the maze aspect.
  const mapBox = { x: px + 26, y: py + 70, w: pw - 52, h: 318 };
  const mc = Math.min(mapBox.w / maze.cols, mapBox.h / maze.rows);
  const mw = mc * maze.cols, mh = mc * maze.rows;
  const mx = mapBox.x + (mapBox.w - mw) / 2, my = mapBox.y + (mapBox.h - mh) / 2;
  // Sea-fog base for the uncharted.
  rr(ctx, mx - 5, my - 5, mw + 10, mh + 10, 8);
  const fog = ctx.createLinearGradient(mx, my, mx + mw, my + mh);
  fog.addColorStop(0, '#5d6f96'); fog.addColorStop(1, '#42557c');
  ctx.fillStyle = fog; ctx.fill();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = s.explored.has(key(x, y));
      const cxp = mx + x * mc, cyp = my + y * mc;
      if (!seen) {
        // Faint wave marks drifting in the fog.
        if (cellHash(x, y, 51) > 0.72) {
          ctx.strokeStyle = 'rgba(210,230,255,0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cxp + mc / 2, cyp + mc * 0.62, mc * 0.3, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
        continue;
      }
      if (isWall(maze, x, y)) {
        ctx.fillStyle = '#6d5636';
        ctx.fillRect(cxp, cyp, mc + 0.5, mc + 0.5);
        ctx.fillStyle = 'rgba(255,240,200,0.25)';
        ctx.fillRect(cxp, cyp, mc + 0.5, Math.max(1, mc * 0.22));
      } else {
        ctx.fillStyle = s.lowCells.has(key(x, y)) ? '#bcd9c9' : '#f7ecc9';
        ctx.fillRect(cxp, cyp, mc + 0.5, mc + 0.5);
      }
    }
  }
  // Charted landmarks: shards, gate, start flag, and the cartographer herself.
  for (const sh of s.shards) {
    if (sh.taken || !s.explored.has(key(sh.x, sh.y))) continue;
    const cxp = mx + (sh.x + 0.5) * mc, cyp = my + (sh.y + 0.5) * mc;
    ctx.fillStyle = '#0e9db8';
    ctx.beginPath();
    ctx.moveTo(cxp, cyp - mc * 0.42); ctx.lineTo(cxp + mc * 0.3, cyp);
    ctx.lineTo(cxp, cyp + mc * 0.42); ctx.lineTo(cxp - mc * 0.3, cyp);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#eafcff'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (s.explored.has(key(s.exit.x, s.exit.y)) || s.gateOpen) {
    const cxp = mx + (s.exit.x + 0.5) * mc, cyp = my + (s.exit.y + 0.5) * mc;
    const pulse = 1 + 0.18 * Math.sin(t * 3.4);
    ctx.fillStyle = s.gateOpen ? '#e8a812' : '#7a6a4a';
    ctx.beginPath(); ctx.arc(cxp, cyp, mc * 0.62 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, '⚑', cxp, cyp + 1, { size: Math.max(11, mc * 0.95), color: '#fff8e0', align: 'center', weight: 700 });
  }
  const pcx = mx + s.player.x * mc, pcy = my + s.player.y * mc;
  ctx.fillStyle = '#c23b2a';
  ctx.beginPath(); ctx.arc(pcx, pcy, Math.max(3.4, mc * 0.34), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(194,59,42,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(pcx, pcy, Math.max(6, mc * (0.6 + 0.12 * Math.sin(t * 3))), 0, Math.PI * 2); ctx.stroke();

  // Compass rose in the chart's corner.
  drawCompass(ctx, px + pw - 52, py + 108, 24);

  // Charted percentage bar.
  const pct = s.chartedPct;
  const barY = py + 404;
  text(ctx, `Charted ${Math.round(pct * 100)}%`, px + 28, barY, { size: 15, color: '#5d4320', weight: 700 });
  text(ctx, s.gateOpen ? 'Gate unsealed — sail out!' : `Shards ${s.shardsTaken}/${s.shards.length} to unseal the gate`,
    px + pw - 28, barY, { size: 13.5, color: '#7a5c2e', align: 'right', weight: 600 });
  rr(ctx, px + 28, barY + 12, pw - 56, 12, 6);
  ctx.fillStyle = 'rgba(120,90,45,0.3)'; ctx.fill();
  if (pct > 0.01) {
    rr(ctx, px + 28, barY + 12, (pw - 56) * pct, 12, 6);
    const bg = ctx.createLinearGradient(px + 28, 0, px + pw - 28, 0);
    bg.addColorStop(0, '#2a9d8f'); bg.addColorStop(1, '#57c785');
    ctx.fillStyle = bg; ctx.fill();
  }

  // Tide gauge: how high the water stands right now.
  const tideY = barY + 48;
  text(ctx, 'Tide', px + 28, tideY, { size: 15, color: '#5d4320', weight: 700 });
  text(ctx, s.tide > 0.72 ? 'HIGH — low paths flooded' : s.tide > 0.4 ? 'rising…' : 'low — paths dry',
    px + pw - 28, tideY, { size: 13.5, color: '#2a6d8f', align: 'right', weight: 700 });
  rr(ctx, px + 28, tideY + 12, pw - 56, 12, 6);
  ctx.fillStyle = 'rgba(90,130,170,0.35)'; ctx.fill();
  rr(ctx, px + 28, tideY + 12, (pw - 56) * Math.min(1, s.tide), 12, 6);
  const tg = ctx.createLinearGradient(px + 28, 0, px + pw - 28, 0);
  tg.addColorStop(0, '#7fd4e8'); tg.addColorStop(1, '#1b7fb8');
  ctx.fillStyle = tg; ctx.fill();

  // Legend + controls, kept small but legible.
  const legY = tideY + 46;
  text(ctx, '● you    ◆ Tide Shard    ⚑ exit gate    ▦ charted wall', px + pw / 2, legY,
    { size: 13.5, color: '#6d5636', align: 'center', weight: 600 });
  text(ctx, `WASD / arrows move · click a cell to walk there`, px + pw / 2, legY + 24,
    { size: 13, color: '#7a5c2e', align: 'center', weight: 600 });
  text(ctx, `H compass (${s.hints} left) · P pause · R restart · M mute`, px + pw / 2, legY + 46,
    { size: 13, color: '#7a5c2e', align: 'center', weight: 600 });
}

function drawCompass(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(247,236,201,0.85)';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = i === 0 ? '#c23b2a' : '#6d5636';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92); ctx.lineTo(r * 0.16, 0); ctx.lineTo(-r * 0.16, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  text(ctx, 'N', 0, -r - 8, { size: 13, color: '#5d4320', align: 'center', weight: 700 });
  ctx.restore();
}

function pill(ctx, x, y, label, value, accent = '#ffd98a') {
  ctx.font = '700 17px Georgia, serif';
  const w = 26 + ctx.measureText(`${label} ${value}`).width + 14;
  rr(ctx, x, y, w, 38, 19);
  ctx.fillStyle = 'rgba(20,22,46,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, label, x + 16, y + 20, { size: 13, color: '#b9c4e8', weight: 700 });
  ctx.font = '700 13px Georgia, serif';
  const lw = ctx.measureText(label).width;
  text(ctx, value, x + 22 + lw, y + 20, { size: 18, color: accent, weight: 700 });
  return w;
}

function drawHud(ctx, s) {
  text(ctx, 'TIDECHART LABYRINTH', 24, 34, { size: 25, color: '#ffe9b0', weight: 700 });
  text(ctx, 'chart the garden · gather the shards · beat the tide', 24, 58, { size: 13.5, color: '#d9def5', weight: 600 });
  let x = 430;
  x += pill(ctx, x, 16, 'DEPTH', `${s.depth + 1} / 3`) + 10;
  x += pill(ctx, x, 16, '⏱ TIME', formatTime(s.time), '#fff') + 10;
  x += pill(ctx, x, 16, 'STEPS', String(s.steps), '#fff') + 10;
  x += pill(ctx, x, 16, '◆ SHARDS', `${s.shardsTaken}/${s.shards.length}`, '#8ef0ff') + 10;
  pill(ctx, x, 16, 'BEST', s.best ? formatTime(s.best) : '—', '#a8e6b0');
  if (s.message && s.messageTimer > 0) {
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(s.message).width + 36;
    rr(ctx, BOARD.x + (BOARD.w - w) / 2, 84, w, 36, 18);
    ctx.fillStyle = 'rgba(24,26,54,0.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, s.message, BOARD.x + BOARD.w / 2, 103, { size: 17, color: '#ffe9b0', align: 'center', weight: 700 });
  }
}

function button(ctx, s, id, x, y, w, h, label, { primary = false, selected = false } = {}) {
  s.buttons.push({ id, x, y, w, h });
  const hover = s.mouse.x >= x && s.mouse.x <= x + w && s.mouse.y >= y && s.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 12);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) { g.addColorStop(0, hover ? '#ffc95e' : '#f2b63e'); g.addColorStop(1, '#d98e1f'); }
  else if (selected) { g.addColorStop(0, '#2a9d8f'); g.addColorStop(1, '#1d7268'); }
  else { g.addColorStop(0, hover ? 'rgba(70,80,130,0.95)' : 'rgba(44,50,88,0.92)'); g.addColorStop(1, 'rgba(30,34,66,0.95)'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = primary ? '#ffe2a0' : 'rgba(255,217,138,0.55)';
  ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size: primary ? 21 : 16.5, color: primary ? '#4a2f05' : '#f4ecd8', align: 'center', weight: 700,
  });
}

function overlayPanel(ctx, w, h) {
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(12,13,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 10;
  rr(ctx, x, y, w, h, 20);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#f6e7c2'); g.addColorStop(1, '#e8d09c');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 20);
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3; ctx.stroke();
  rr(ctx, x + 9, y + 9, w - 18, h - 18, 14);
  ctx.strokeStyle = 'rgba(138,106,59,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, s, t) {
  const { x, y } = overlayPanel(ctx, 760, 560);
  const cx = VIEW_W / 2;
  text(ctx, '✦  A  C A R T O G R A P H E R \' S  M A Z E  ✦', cx, y + 52, { size: 15, color: '#8a6a3b', align: 'center', weight: 700 });
  text(ctx, 'Tidechart', cx, y + 104, { size: 74, color: '#31406b', align: 'center', weight: 700 });
  text(ctx, 'LABYRINTH', cx, y + 158, { size: 44, color: '#17685f', align: 'center', weight: 700 });
  text(ctx, 'Three dusk gardens sunk in stone. Your parchment chart fills in as you walk —', cx, y + 198, { size: 16.5, color: '#5d4320', align: 'center', weight: 600 });
  text(ctx, 'gather every Tide Shard to unseal the glowing exit gate before the tide takes the paths.', cx, y + 222, { size: 16.5, color: '#5d4320', align: 'center', weight: 600 });
  const lines = [
    ['◆  Tide Shards', 'seal the exit gate — collect them all, then step through'],
    ['✎  Your chart', 'inks in cell by cell; fog hides the rest of the garden'],
    ['🌊  The tide', 'floods low paths on a cycle and slows your boots'],
    ['👻  Wisps', 'patrol the corridors — a touch costs +5s and your checkpoint'],
  ];
  lines.forEach(([a, b], i) => {
    const ly = y + 262 + i * 34;
    text(ctx, a, cx - 300, ly, { size: 16.5, color: '#31406b', weight: 700 });
    text(ctx, b, cx - 128, ly, { size: 15.5, color: '#5d4320', weight: 600 });
  });
  text(ctx, 'Start at depth:', cx - 300, y + 414, { size: 16, color: '#5d4320', weight: 700 });
  ['I · Shallow', 'II · Drowned', 'III · Sunken'].forEach((label, i) => {
    button(ctx, s, `depth-${i}`, cx - 168 + i * 168, y + 392, 156, 44, label, { selected: s.selectedDepth === i });
  });
  button(ctx, s, 'play', cx - 130, y + 456, 260, 58, '▶  SET SAIL', { primary: true });
  text(ctx, 'WASD / arrows or click-to-walk · H compass · P pause · R restart · M mute', cx, y + 536,
    { size: 13.5, color: '#7a5c2e', align: 'center', weight: 600 });
  void x; void t;
}

function drawClear(ctx, s) {
  const { y } = overlayPanel(ctx, 620, 440);
  const cx = VIEW_W / 2;
  const last = s.depth >= 2;
  text(ctx, last ? '✦  THE CHART IS COMPLETE  ✦' : '✦  DEPTH CHARTED  ✦', cx, y + 58, { size: 16, color: '#8a6a3b', align: 'center', weight: 700 });
  text(ctx, last ? 'You outran the tide!' : s.cfg.name.split('—')[1].trim(), cx, y + 108, { size: 42, color: '#31406b', align: 'center', weight: 700 });
  const rows = [
    ['⏱  Time', formatTime(s.time)],
    ['👣  Steps', String(s.steps)],
    ['◆  Tide Shards', `${s.shardsTaken}/${s.shards.length}`],
    ['✎  Charted', `${Math.round(s.chartedPct * 100)}%${s.chartBonus ? `  (−${s.chartBonus}s bonus)` : ''}`],
    ['⏱  Total so far', formatTime(s.totalTime)],
  ];
  rows.forEach(([a, b], i) => {
    const ly = y + 162 + i * 38;
    text(ctx, a, cx - 190, ly, { size: 18, color: '#5d4320', weight: 600 });
    text(ctx, b, cx + 190, ly, { size: 20, color: '#17685f', align: 'right', weight: 700 });
  });
  if (last) {
    text(ctx, `Grade ${s.finalGrade.grade} — ${s.finalGrade.title}`, cx, y + 362, { size: 24, color: '#b8452e', align: 'center', weight: 700 });
    button(ctx, s, 'again', cx - 130, y + 384, 260, 50, '↻  CHART AGAIN', { primary: true });
  } else {
    button(ctx, s, 'next', cx - 150, y + 362, 300, 54, `▼  DESCEND TO DEPTH ${['I', 'II', 'III'][s.depth + 1]}`, { primary: true });
  }
}

function drawPause(ctx, s) {
  const { y } = overlayPanel(ctx, 460, 360);
  const cx = VIEW_W / 2;
  text(ctx, '⏸  Paused', cx, y + 70, { size: 40, color: '#31406b', align: 'center', weight: 700 });
  text(ctx, `${s.cfg.name} · ${formatTime(s.time)} · ${s.steps} steps`, cx, y + 112, { size: 16, color: '#5d4320', align: 'center', weight: 600 });
  button(ctx, s, 'resume', cx - 120, y + 146, 240, 50, '▶  RESUME', { primary: true });
  button(ctx, s, 'restart', cx - 120, y + 210, 240, 46, '↻  RESTART DEPTH');
  button(ctx, s, 'menu', cx - 120, y + 268, 240, 46, '⌂  TITLE SCREEN');
}

/** Draw one full frame. `s` is the game state owned by main.js. */
export function drawScene(ctx, s, t) {
  s.buttons = [];
  drawSky(ctx, s.cfg, t);
  const geo = mazeGeometry(s.cfg);
  s.geo = geo;
  drawBoardFrame(ctx, geo);
  ctx.save();
  rr(ctx, geo.x, geo.y, geo.w, geo.h, 8);
  ctx.clip();
  drawFloors(ctx, s, geo, t);
  // Landing flag where the cartographer came ashore (also the first checkpoint).
  {
    const fx = geo.x + 1.5 * geo.cell, fy = geo.y + 1.5 * geo.cell;
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, fy + geo.cell * 0.32); ctx.lineTo(fx, fy - geo.cell * 0.42); ctx.stroke();
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath();
    ctx.moveTo(fx, fy - geo.cell * 0.42);
    ctx.lineTo(fx + geo.cell * 0.42, fy - geo.cell * 0.28 + Math.sin(t * 4) * 1.6);
    ctx.lineTo(fx, fy - geo.cell * 0.14);
    ctx.closePath(); ctx.fill();
  }
  drawWalls(ctx, s, geo);
  drawShards(ctx, s, geo, t);
  drawGate(ctx, s, geo, t);
  drawHintArrow(ctx, s, geo, t);
  drawWisps(ctx, s, geo, t);
  drawPlayer(ctx, s, geo, t);
  drawParticlesAndFloaters(ctx, s, geo);
  ctx.restore();
  drawChart(ctx, s, t);
  drawHud(ctx, s);
  if (s.screen === 'title') drawTitle(ctx, s, t);
  else if (s.screen === 'clear' || s.screen === 'final') drawClear(ctx, s);
  else if (s.screen === 'pause') drawPause(ctx, s);
}
