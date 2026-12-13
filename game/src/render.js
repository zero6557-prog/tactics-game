// render.js — paints the battlefield: terrain, procedural unit figures, range
// overlays that never hide the board, and combat effects. Canvas only, no images.

import { MAP_W, MAP_H } from './maps.js';
import { tileHash } from './rng.js';
import { key } from './battle.js';

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 16, y: 84, tile: 72 };
export const PANEL = { x: 896, w: 368 };
export const PALETTE = {
  ink: '#1c2430', panel: '#232c3a', panelEdge: '#3d4a5f', gold: '#e8b64c',
  parchment: '#f2e4c4', muted: '#9fb0c3', red: '#e05252', blue: '#5aa2ff',
  green: '#7dc95e', orange: '#ff9a3d',
};

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});
export const tileAtPixel = (px, py) => {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H ? { x, y } : null;
};

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function grassBase(ctx, x, y, dark) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, s = BOARD.tile;
  ctx.fillStyle = dark ? '#6d9a50' : ((x + y) % 2 ? '#7fae5c' : '#86b663');
  ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = 'rgba(46,74,34,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const gx = px + 8 + tileHash(x, y, i) * (s - 16);
    const gy = py + 10 + tileHash(x, y, i + 9) * (s - 14);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
  if (tileHash(x, y, 31) > 0.86) {
    ctx.fillStyle = '#f6e27a';
    const fx = px + 12 + tileHash(x, y, 32) * 44, fy = py + 12 + tileHash(x, y, 33) * 44;
    for (let p = 0; p < 5; p++) {
      ctx.beginPath();
      ctx.arc(fx + Math.cos(p * 1.256) * 3.4, fy + Math.sin(p * 1.256) * 3.4, 2.6, 0, 7);
      ctx.fill();
    }
  }
}

function drawPine(ctx, cx, cy, scale, lean) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(lean);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#5a4028';
  ctx.fillRect(-2.5, -6, 5, 9);
  const greens = ['#2e5d33', '#35703c', '#3f8347'];
  for (let i = 0; i < 3; i++) {
    const w = 26 - i * 6, top = -34 + i * 10;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(0, top - 12);
    ctx.lineTo(w / 2, top + 8);
    ctx.lineTo(-w / 2, top + 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawHouse(ctx, px, py, s) {
  const cx = px + s / 2, base = py + s - 12;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(cx, base + 4, 26, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e6d7b8';
  ctx.fillRect(cx - 20, base - 26, 40, 26);
  ctx.fillStyle = '#a34a38';
  ctx.beginPath();
  ctx.moveTo(cx - 25, base - 24);
  ctx.lineTo(cx, base - 44);
  ctx.lineTo(cx + 25, base - 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6e4526';
  ctx.fillRect(cx - 5, base - 16, 10, 16);
  ctx.fillStyle = '#ffd873';
  ctx.fillRect(cx - 15, base - 19, 7, 7);
  ctx.fillRect(cx + 9, base - 19, 7, 7);
}

function drawTerrainTile(ctx, battle, x, y, t) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, s = BOARD.tile;
  const kind = battle.grid[y][x];
  if (kind === 'w' || kind === 'b') {
    const grad = ctx.createLinearGradient(px, py, px, py + s);
    grad.addColorStop(0, '#3d7ea6');
    grad.addColorStop(1, '#2c5f82');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, s, s);
    ctx.strokeStyle = 'rgba(200,235,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 20 + Math.sin(t * 1.6 + x * 1.3 + i * 2) * 2.5;
      ctx.beginPath();
      for (let wx = 0; wx <= s; wx += 8) {
        const yy = wy + Math.sin((wx / s) * 6.28 + t * 2.2 + i) * 2;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
    if (kind === 'b') {
      ctx.fillStyle = '#8a6844';
      ctx.fillRect(px, py + 10, s, s - 20);
      ctx.fillStyle = '#9c7850';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 14, py + 12, 11, s - 24);
      ctx.fillStyle = '#6e5133';
      ctx.fillRect(px, py + 8, s, 5);
      ctx.fillRect(px, py + s - 13, s, 5);
    }
    return;
  }
  grassBase(ctx, x, y, kind === 'f');
  if (kind === 'r') {
    ctx.fillStyle = '#c9b083';
    ctx.fillRect(px, py + 8, s, s - 16);
    ctx.fillStyle = 'rgba(140,110,70,0.5)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + tileHash(x, y, i + 40) * 56, py + 14 + tileHash(x, y, i + 50) * 44, 2.4, 0, 7);
      ctx.fill();
    }
  } else if (kind === 'f') {
    drawPine(ctx, px + 20, py + 46, 0.95, (tileHash(x, y, 1) - 0.5) * 0.08);
    drawPine(ctx, px + 50, py + 40, 1.15, (tileHash(x, y, 2) - 0.5) * 0.08);
    drawPine(ctx, px + 36, py + 62, 0.8, (tileHash(x, y, 3) - 0.5) * 0.08);
  } else if (kind === 'h') {
    ctx.fillStyle = '#b5c46a';
    ctx.beginPath(); ctx.ellipse(px + 36, py + 44, 32, 22, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(122,96,52,0.65)';
    ctx.lineWidth = 2;
    for (const [rx, ry] of [[24, 15], [15, 9]]) {
      ctx.beginPath(); ctx.ellipse(px + 36, py + 42, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    }
    ctx.fillStyle = '#9aa3a8';
    ctx.beginPath(); ctx.ellipse(px + 18, py + 58, 7, 5, 0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(px + 55, py + 60, 5, 4, -0.3, 0, 7); ctx.fill();
  } else if (kind === '#') {
    ctx.fillStyle = '#8d9299';
    ctx.fillRect(px + 4, py + 4, s - 8, s - 8);
    ctx.fillStyle = '#a7adb5';
    ctx.fillRect(px + 8, py + 8, s - 16, 14);
    ctx.fillRect(px + 8, py + 40, 20, s - 48);
    ctx.fillRect(px + 44, py + 34, s - 52, s - 42);
    ctx.strokeStyle = 'rgba(60,66,74,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 20, py + 10); ctx.lineTo(px + 27, py + 26); ctx.lineTo(px + 22, py + 40);
    ctx.moveTo(px + 52, py + 36); ctx.lineTo(px + 47, py + 52);
    ctx.stroke();
    ctx.fillStyle = '#6d9a50';
    ctx.beginPath(); ctx.ellipse(px + 58, py + 14, 9, 5, 0.5, 0, 7); ctx.fill();
  } else if (kind === 'v') {
    drawHouse(ctx, px, py, s);
  }
}

// One chibi figure per class, drawn from shapes so silhouettes read at a glance.
export function drawUnitFigure(ctx, unit, cx, cy, size, opts = {}) {
  const u = size / 56; // unit scale: a figure is ~56px tall at size 56
  const facing = opts.facing || (unit.side === 'player' ? 1 : -1);
  const bob = opts.bob || 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(20,30,18,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 2, 17 * u, 5 * u, 0, 0, 7); ctx.fill();
  ctx.scale(facing * u, u);
  ctx.translate(0, bob);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  const body = unit.cls === 'ogre' ? 1.32 : 1;
  ctx.scale(body, body);
  const C = unit.colorCache || (unit.colorCache = figureColors(unit));
  if (unit.cls === 'wolf') drawWolf(ctx, C);
  else drawHumanoid(ctx, unit, C);
  if (opts.flash > 0) {
    ctx.globalAlpha = Math.min(0.85, opts.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, -26, 17, 27, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function figureColors(unit) {
  const table = {
    knight: ['#b8c4d4', '#3f6fb5', '#e8b48c'], archer: ['#7fae5a', '#2e5d33', '#f0c8a0'],
    mage: ['#8a5fc0', '#4b2a73', '#e5b8d8'], cleric: ['#e8e0c8', '#c9a227', '#d99e73'],
    scout: ['#c96f3f', '#6e3a1e', '#f2d0ac'], goblin: ['#6fae4e', '#33511f', '#8fce62'],
    wolf: ['#5a5f6e', '#2c2f38', '#7d8494'], orc: ['#4e7d46', '#243d20', '#63995a'],
    acolyte: ['#7a3038', '#3d1418', '#c9a189'], skeleton: ['#d8d2c0', '#5c5648', '#efe9d8'],
    ogre: ['#8a6a4a', '#4a3620', '#a8845e'],
  };
  const [main, trim, skin] = table[unit.cls] || table.goblin;
  return { main, trim, skin };
}

function drawWolf(ctx, C) {
  ctx.strokeStyle = C.trim;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const lx of [-13, -6, 9, 16]) {
    ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx + (lx < 0 ? -2 : 2), 0); ctx.stroke();
  }
  ctx.fillStyle = C.main;
  ctx.beginPath(); ctx.ellipse(0, -20, 21, 11, -0.06, 0, 7); ctx.fill();
  ctx.strokeStyle = C.main;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-19, -24); ctx.quadraticCurveTo(-30, -30, -31, -18); ctx.stroke();
  ctx.fillStyle = C.skin;
  ctx.beginPath(); ctx.ellipse(4, -15, 15, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = C.main;
  ctx.beginPath(); ctx.arc(20, -27, 9.5, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -34); ctx.lineTo(16, -44); ctx.lineTo(21, -35);
  ctx.moveTo(22, -35); ctx.lineTo(26, -43); ctx.lineTo(28, -33);
  ctx.fill();
  ctx.fillStyle = C.skin;
  ctx.beginPath(); ctx.ellipse(29, -23, 7, 4.6, 0.15, 0, 7); ctx.fill();
  ctx.fillStyle = '#22252c';
  ctx.beginPath(); ctx.arc(35, -24, 2, 0, 7); ctx.fill();
  ctx.fillStyle = '#e05252';
  ctx.beginPath(); ctx.arc(22, -29, 1.9, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(30, -19); ctx.lineTo(32, -14); ctx.lineTo(34, -19);
  ctx.fill();
}

function drawHumanoid(ctx, unit, C) {
  const cls = unit.cls;
  // boots and cloak-body
  ctx.fillStyle = '#3a2e22';
  ctx.fillRect(-10, -7, 8, 7);
  ctx.fillRect(3, -7, 8, 7);
  ctx.fillStyle = C.main;
  ctx.beginPath();
  ctx.moveTo(-13, -2);
  ctx.quadraticCurveTo(-15, -26, -9, -34);
  ctx.lineTo(9, -34);
  ctx.quadraticCurveTo(15, -26, 13, -2);
  ctx.quadraticCurveTo(0, 2, -13, -2);
  ctx.fill();
  ctx.fillStyle = C.trim;
  ctx.fillRect(-11, -17, 22, 4.5); // belt
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(-9, -34); ctx.lineTo(-2, -34); ctx.lineTo(-4, -4); ctx.lineTo(-11, -3);
  ctx.closePath(); ctx.fill();
  if (cls === 'knight') {
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(0, -26, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f6fb5';
    ctx.beginPath(); ctx.arc(0, -26, 2.2, 0, 7); ctx.fill();
  }
  if (cls === 'cleric') {
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(-1.6, -31, 3.2, 11);
    ctx.fillRect(-4.6, -27.5, 9.2, 3.2);
  }
  if (cls === 'skeleton') {
    ctx.strokeStyle = '#efe9d8';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, -30 + i * 5, 7.5 - i, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }
  if (cls === 'ogre') {
    ctx.fillStyle = C.skin;
    ctx.beginPath(); ctx.ellipse(0, -18, 10, 9, 0, 0, 7); ctx.fill();
  }
  drawWeapon(ctx, cls, C);
  // head
  ctx.fillStyle = C.skin;
  ctx.beginPath(); ctx.arc(0, -43, 10.5, 0, 7); ctx.fill();
  drawHeadgear(ctx, cls, C);
  // face
  if (cls === 'skeleton') {
    ctx.fillStyle = '#23201a';
    ctx.beginPath(); ctx.arc(-3.6, -44, 2.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(3.6, -44, 2.6, 0, 7); ctx.fill();
    ctx.fillRect(-4, -35.5, 8, 2.6);
  } else if (cls === 'acolyte') {
    ctx.fillStyle = '#ffb03d';
    ctx.beginPath(); ctx.arc(-3.4, -43, 1.7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(3.4, -43, 1.7, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#26221e';
    ctx.beginPath(); ctx.arc(-3.4, -43, 1.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(3.8, -43, 1.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(38,34,30,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (cls === 'goblin' || cls === 'orc' || cls === 'ogre') {
      ctx.arc(0, -37.5, 4.6, 0.15 * Math.PI, 0.85 * Math.PI);
    } else {
      ctx.arc(0.4, -38.5, 3.4, 0.2 * Math.PI, 0.8 * Math.PI);
    }
    ctx.stroke();
  }
  if (cls === 'orc' || cls === 'ogre') {
    ctx.fillStyle = '#f4ecd8';
    for (const sx of [-5.5, 5.5]) {
      ctx.beginPath();
      ctx.moveTo(sx - 1.8, -36); ctx.lineTo(sx, -41); ctx.lineTo(sx + 1.8, -36);
      ctx.fill();
    }
  }
}

function drawHeadgear(ctx, cls, C) {
  if (cls === 'knight') {
    ctx.fillStyle = '#cfd9e6';
    ctx.beginPath(); ctx.arc(0, -45, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11, -46, 22, 4);
    ctx.fillStyle = '#3f6fb5';
    ctx.beginPath();
    ctx.moveTo(-2, -56); ctx.quadraticCurveTo(8, -62, 13, -54); ctx.quadraticCurveTo(5, -52, 0, -52);
    ctx.fill();
  } else if (cls === 'archer' || cls === 'acolyte') {
    ctx.fillStyle = C.trim;
    ctx.beginPath();
    ctx.moveTo(-12, -38);
    ctx.quadraticCurveTo(-13, -56, 0, -57);
    ctx.quadraticCurveTo(13, -56, 12, -38);
    ctx.quadraticCurveTo(6, -50, 0, -50);
    ctx.quadraticCurveTo(-6, -50, -12, -38);
    ctx.fill();
    if (cls === 'acolyte') {
      ctx.fillStyle = 'rgba(20,8,10,0.55)';
      ctx.beginPath(); ctx.ellipse(0, -43, 8.4, 9, 0, 0, 7); ctx.fill();
    }
  } else if (cls === 'mage') {
    ctx.fillStyle = C.trim;
    ctx.beginPath(); ctx.ellipse(0, -50, 15, 4, -0.06, 0, 7); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -50);
    ctx.quadraticCurveTo(-6, -68, 5, -74);
    ctx.quadraticCurveTo(3, -62, 9, -50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(5, -73, 2.6, 0, 7); ctx.fill();
  } else if (cls === 'cleric') {
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath();
    ctx.moveTo(-11, -36);
    ctx.quadraticCurveTo(-12, -55, 0, -56);
    ctx.quadraticCurveTo(12, -55, 11, -36);
    ctx.quadraticCurveTo(5, -49, 0, -49);
    ctx.quadraticCurveTo(-5, -49, -11, -36);
    ctx.fill();
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -50, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else if (cls === 'scout') {
    ctx.fillStyle = C.trim;
    ctx.beginPath(); ctx.arc(0, -47, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(2, -49, 13, 3.4);
    ctx.fillStyle = '#e8b64c';
    ctx.fillRect(-13, -38, 26, 4); // scarf
    ctx.fillRect(-15, -38, 5, 12);
  } else if (cls === 'goblin') {
    ctx.fillStyle = C.skin;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 8, -47);
      ctx.lineTo(dir * 21, -52);
      ctx.lineTo(dir * 9, -40);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#33511f';
    ctx.beginPath(); ctx.arc(0, -51, 7, Math.PI, 0); ctx.fill();
  } else if (cls === 'orc') {
    ctx.fillStyle = '#1e1a16';
    ctx.beginPath();
    ctx.moveTo(-8, -50); ctx.lineTo(-4, -58); ctx.lineTo(-1, -51);
    ctx.lineTo(3, -59); ctx.lineTo(6, -51); ctx.lineTo(9, -56); ctx.lineTo(9, -49);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'ogre') {
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -50); ctx.lineTo(8, -50); ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(9.5, -40, 2.6, 0, 7); ctx.fill();
  }
}

function drawWeapon(ctx, cls, C) {
  ctx.lineCap = 'round';
  if (cls === 'knight') {
    // shield on the near arm, sword raised
    ctx.fillStyle = '#3f6fb5';
    ctx.beginPath();
    ctx.moveTo(-19, -34); ctx.lineTo(-8, -34); ctx.lineTo(-8, -18);
    ctx.quadraticCurveTo(-13.5, -11, -19, -18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(-13.5, -26, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(13, -24); ctx.lineTo(24, -42); ctx.stroke();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, -27); ctx.lineTo(16, -21); ctx.stroke();
  } else if (cls === 'archer' || cls === 'skeleton') {
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(15, -28, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    const topX = 15 + Math.cos(-1.25) * 15, topY = -28 + Math.sin(-1.25) * 15;
    const botX = 15 + Math.cos(1.25) * 15, botY = -28 + Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(13, -28); ctx.lineTo(botX, botY); ctx.stroke();
    ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(11, -28); ctx.lineTo(27, -28); ctx.stroke();
  } else if (cls === 'mage' || cls === 'acolyte') {
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(17, -48); ctx.stroke();
    const glow = cls === 'mage' ? '#b78cff' : '#ff8a3d';
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(17.5, -52, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(15.8, -54, 1.8, 0, 7); ctx.fill();
  } else if (cls === 'cleric') {
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, -18); ctx.lineTo(19, -34); ctx.stroke();
    ctx.fillStyle = '#cfd9e6';
    ctx.beginPath(); ctx.arc(20, -37, 5.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(20, -37, 2.2, 0, 7); ctx.fill();
  } else if (cls === 'scout' || cls === 'goblin') {
    ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(22, -30); ctx.stroke();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(9, -17); ctx.lineTo(13, -21); ctx.stroke();
  } else if (cls === 'orc') {
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(13, -14); ctx.lineTo(20, -38); ctx.stroke();
    ctx.fillStyle = '#a7adb5';
    ctx.beginPath();
    ctx.moveTo(20, -44);
    ctx.quadraticCurveTo(31, -40, 29, -29);
    ctx.quadraticCurveTo(24, -33, 19, -32);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'ogre') {
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(15, -22); ctx.lineTo(27, -46); ctx.stroke();
    ctx.fillStyle = '#6e5133';
    ctx.beginPath(); ctx.ellipse(29, -50, 7, 10, 0.5, 0, 7); ctx.fill();
  }
}

function drawHealthBar(ctx, unit, cx, cy, size) {
  const w = 42 * (size / 56), h = 6;
  const x = cx - w / 2, y = cy - size - 12;
  ctx.fillStyle = 'rgba(18,24,32,0.82)';
  roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 3);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'player'
    ? (frac > 0.5 ? '#7dc95e' : frac > 0.25 ? '#e8b64c' : '#e05252')
    : (frac > 0.5 ? '#e05252' : '#ff8a5c');
  if (frac > 0) {
    roundRect(ctx, x, y, w * frac, h, 2.5);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.ceil(unit.hp)), cx, y + h - 0.5);
}

// The whole board: terrain, overlays, units (back to front), effects.
export function drawBattleScene(ctx, state, t) {
  const { battle } = state;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  // board frame
  ctx.fillStyle = '#141a24';
  roundRect(ctx, BOARD.x - 6, BOARD.y - 6, MAP_W * BOARD.tile + 12, MAP_H * BOARD.tile + 12, 10);
  ctx.fill();
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) drawTerrainTile(ctx, battle, x, y, t);
  }
  drawOverlays(ctx, state, t);
  const units = battle.units.filter((u) => u.alive || state.fading?.has(u.id))
    .slice().sort((a, b) => a.y - b.y);
  for (const unit of units) {
    const pos = state.unitPos?.get(unit.id) || tileCenter(unit.x, unit.y);
    const groundY = pos.y + 26;
    const isSelected = state.selected === unit;
    if (isSelected) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, groundY + 2, 24 + Math.sin(t * 5) * 2, 9, 0, 0, 7);
      ctx.stroke();
    }
    if (state.targetable?.has(unit.id)) {
      ctx.strokeStyle = `rgba(224,82,82,${0.65 + Math.sin(t * 6) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, groundY + 2, 25, 9.5, 0, 0, 7);
      ctx.stroke();
    }
    const acted = unit.side === 'player' && unit.acted && battle.phase === 'player' && !state.demo;
    const bob = acted || !unit.alive ? 0 : Math.sin(t * 2.4 + unit.id * 1.7) * 1.6;
    const fade = state.fading?.get(unit.id);
    drawUnitFigure(ctx, unit, pos.x, groundY, 56, {
      bob, alpha: fade !== undefined ? Math.max(0, fade) : acted ? 0.55 : 1,
      flash: state.flashes?.get(unit.id) || 0,
      facing: state.facing?.get(unit.id),
    });
    if (unit.alive) {
      drawHealthBar(ctx, unit, pos.x, groundY, 56);
      if (unit.burn > 0) {
        ctx.fillStyle = '#ff8a3d';
        ctx.beginPath(); ctx.arc(pos.x + 20, groundY - 58, 4.4, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd873';
        ctx.beginPath(); ctx.arc(pos.x + 20, groundY - 59, 2.2, 0, 7); ctx.fill();
      }
      if (unit.smoke > 0) {
        ctx.fillStyle = 'rgba(200,208,220,0.8)';
        for (const [ox, oy, r] of [[-16, -52, 5], [-9, -57, 6.5], [-2, -52, 5]]) {
          ctx.beginPath(); ctx.arc(pos.x + ox, groundY + oy, r, 0, 7); ctx.fill();
        }
      }
      if (acted) {
        ctx.fillStyle = 'rgba(242,228,196,0.9)';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✓', pos.x + 21, groundY - 44);
      }
    }
  }
  drawEffects(ctx, state, t);
  ctx.restore();
}

function drawOverlays(ctx, state, t) {
  const s = BOARD.tile;
  const fillTile = (x, y, style, inset = 2) => {
    ctx.fillStyle = style;
    roundRect(ctx, BOARD.x + x * s + inset, BOARD.y + y * s + inset, s - inset * 2, s - inset * 2, 8);
    ctx.fill();
  };
  if (state.threatSet) {
    for (const k of state.threatSet) {
      const [x, y] = k.split(',').map(Number);
      fillTile(x, y, 'rgba(224,82,82,0.20)', 3);
    }
  }
  if (state.moveTiles && state.mode !== 'ability') {
    for (const entry of state.moveTiles.values()) {
      fillTile(entry.x, entry.y, 'rgba(90,162,255,0.26)');
      ctx.strokeStyle = 'rgba(190,220,255,0.55)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, BOARD.x + entry.x * s + 2, BOARD.y + entry.y * s + 2, s - 4, s - 4, 8);
      ctx.stroke();
    }
  }
  if (state.abilityTiles) {
    for (const tile of state.abilityTiles) fillTile(tile.x, tile.y, 'rgba(255,154,61,0.34)');
  }
  if (state.abilityArea) {
    for (const tile of state.abilityArea) {
      fillTile(tile.x, tile.y, `rgba(255,110,40,${0.52 + Math.sin(t * 7) * 0.12})`, 1);
      ctx.strokeStyle = 'rgba(255,190,90,0.95)';
      ctx.lineWidth = 2.2;
      roundRect(ctx, BOARD.x + tile.x * s + 1, BOARD.y + tile.y * s + 1, s - 2, s - 2, 8);
      ctx.stroke();
    }
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([1, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = tileCenter(state.pathPreview[state.pathPreview.length - 1].x,
      state.pathPreview[state.pathPreview.length - 1].y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(end.x, end.y, 5, 0, 7); ctx.fill();
  }
  if (state.cursor) {
    const { x, y } = state.cursor;
    const px = BOARD.x + x * s, py = BOARD.y + y * s;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + s - 3, py + 3, -1, 1],
      [px + 3, py + s - 3, 1, -1], [px + s - 3, py + s - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }
}

function drawEffects(ctx, state, t) {
  if (state.projectiles) {
    for (const p of state.projectiles) {
      const k = Math.min(1, (t - p.t0) / p.dur);
      const x = p.x0 + (p.x1 - p.x0) * k;
      const y = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * 46;
      if (p.kind === 'fire') {
        ctx.fillStyle = '#ff8a3d';
        ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd873';
        ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 7); ctx.fill();
      } else {
        const angle = Math.atan2(p.y1 - p.y0 - Math.cos(k * Math.PI) * 46, p.x1 - p.x0);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.strokeStyle = '#e8dcc0';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
        ctx.fillStyle = '#dfe7f2';
        ctx.beginPath();
        ctx.moveTo(9, -3); ctx.lineTo(15, 0); ctx.lineTo(9, 3);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  if (state.particles) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (state.floaters) {
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      const age = t - f.t0;
      ctx.globalAlpha = Math.max(0, 1 - age / 1.15);
      ctx.font = `bold ${f.big ? 30 : 21}px system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(18,24,32,0.85)';
      const y = f.y - age * 44;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
  }
}

export { key };
