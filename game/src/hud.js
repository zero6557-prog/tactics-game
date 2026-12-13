// hud.js — everything around the board: top bar, unit cards, combat forecast,
// turn order, log, and the title / briefing / camp / end screens.

import { VIEW, BOARD, PANEL, PALETTE, roundRect, drawUnitFigure } from './render.js';
import { CLASSES, FOES, TERRAIN } from './classes.js';
import { MAP_W, MAP_H } from './maps.js';
import { living } from './battle.js';

export function text(ctx, str, x, y, opts = {}) {
  ctx.font = `${opts.bold ? 'bold ' : ''}${opts.size || 15}px ${opts.font || 'system-ui, sans-serif'}`;
  ctx.textAlign = opts.align || 'left';
  ctx.fillStyle = opts.color || PALETTE.parchment;
  if (opts.shadow) {
    ctx.fillStyle = 'rgba(10,14,20,0.75)';
    ctx.fillText(str, x + 2, y + 2);
    ctx.fillStyle = opts.color || PALETTE.parchment;
  }
  ctx.fillText(str, x, y);
}

export function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineHeight;
}

export function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const hover = state.mouse && state.mouse.x >= x && state.mouse.x <= x + w &&
    state.mouse.y >= y && state.mouse.y <= y + h;
  const enabled = opts.enabled !== false;
  ctx.fillStyle = !enabled ? '#2a3342' : hover ? (opts.primary ? '#c9932f' : '#3d4a5f') : (opts.primary ? '#a87a24' : '#2f3a4c');
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = opts.primary ? PALETTE.gold : PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (opts.size || 16) / 2 - 1, {
    size: opts.size || 16, bold: true, align: 'center',
    color: enabled ? '#fff6e0' : '#6b7a8d',
  });
  if (enabled) state.buttons.push({ id, x, y, w, h });
  return hover;
}

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(35,44,58,0.96)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#1a2230');
  grad.addColorStop(1, '#12161f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

export function drawTopBar(ctx, state) {
  ctx.fillStyle = 'rgba(24,31,43,0.97)';
  ctx.fillRect(0, 0, VIEW.w, 68);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 68, VIEW.w, 2);
  // little banner mark
  ctx.strokeStyle = '#c9b083';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(30, 12); ctx.lineTo(30, 56); ctx.stroke();
  ctx.fillStyle = '#b03a3a';
  ctx.beginPath();
  ctx.moveTo(30, 14); ctx.lineTo(58, 20); ctx.lineTo(30, 28);
  ctx.closePath(); ctx.fill();
  text(ctx, 'ASHEN BANNER', 68, 30, { size: 19, bold: true, color: PALETTE.parchment });
  const mission = state.battle?.mission;
  text(ctx, mission ? `Mission ${state.campaign.missionIndex + 1} of 6 — ${mission.name}` : 'A squad tactics campaign',
    68, 53, { size: 13.5, color: PALETTE.muted });
  if (mission) {
    text(ctx, mission.objective, VIEW.w / 2, 42, { size: 16.5, bold: true, align: 'center', color: PALETTE.gold });
  }
  text(ctx, `Score ${state.campaign.score}`, 1010, 42, { size: 16, bold: true, align: 'right' });
  button(ctx, state, 'mute', 1030, 16, 104, 38, state.muted ? 'Sound: Off' : 'Sound: On', { size: 13.5 });
  button(ctx, state, 'help', 1146, 16, 104, 38, 'How to Play', { size: 13.5 });
  text(ctx, 'Click a hero, then a blue tile to move. Click a red-ringed foe to attack.  Tab: next hero   Space: end turn   A: ability   Z: undo move   Esc: cancel',
    BOARD.x, VIEW.h - 14, { size: 13, color: PALETTE.muted });
}

function statCell(ctx, label, value, x, y) {
  text(ctx, label, x, y, { size: 11, bold: true, color: PALETTE.muted });
  text(ctx, String(value), x, y + 19, { size: 17, bold: true });
}

export function drawUnitCard(ctx, state, unit, x, y, w) {
  panelBox(ctx, x, y, w, 190);
  const def = unit.side === 'player' ? CLASSES[unit.cls] : FOES[unit.cls];
  ctx.fillStyle = unit.side === 'player' ? 'rgba(90,162,255,0.14)' : 'rgba(224,82,82,0.14)';
  roundRect(ctx, x + 10, y + 10, 84, 96, 10);
  ctx.fill();
  drawUnitFigure(ctx, unit, x + 52, y + 98, 76, {});
  text(ctx, unit.name, x + 106, y + 34, { size: 19, bold: true });
  text(ctx, unit.title + (unit.boss ? '  ★ BOSS' : ''), x + 106, y + 55, {
    size: 13, color: unit.side === 'player' ? PALETTE.blue : PALETTE.red, bold: true,
  });
  // hp bar
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = '#141a24';
  roundRect(ctx, x + 106, y + 64, w - 122, 14, 5); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? PALETTE.green : frac > 0.25 ? PALETTE.gold : PALETTE.red;
  if (frac > 0) { roundRect(ctx, x + 106, y + 64, (w - 122) * frac, 14, 5); ctx.fill(); }
  text(ctx, `HP ${Math.ceil(unit.hp)} / ${unit.maxHp}`, x + 106 + (w - 122) / 2, y + 75.5,
    { size: 11.5, bold: true, align: 'center', color: '#fff' });
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def], ['MOV', unit.mov],
    ['RNG', unit.rng[0] === unit.rng[1] ? unit.rng[0] : `${unit.rng[0]}-${unit.rng[1]}`],
    ['HIT', unit.hit + '%'], ['CRIT', unit.crit + '%'],
  ];
  stats.forEach(([label, value], i) => {
    statCell(ctx, label, value, x + 14 + (i % 6) * ((w - 24) / 6), y + 120);
  });
  let cy = y + 152;
  if (unit.ability) {
    const ready = unit.cdLeft <= 0;
    text(ctx, `✦ ${unit.ability.name}${ready ? '' : `  (ready in ${unit.cdLeft})`}`,
      x + 14, cy, { size: 13.5, bold: true, color: ready ? PALETTE.gold : PALETTE.muted });
    cy += 17;
    cy = wrapText(ctx, unit.ability.text, x + 14, cy, w - 28, 15, { size: 12.5, color: PALETTE.parchment });
  } else if (def.blurb) {
    cy = wrapText(ctx, def.blurb, x + 14, cy, w - 28, 15, { size: 12.5, color: PALETTE.muted });
  }
  return 190;
}

export function drawForecast(ctx, state, x, y, w) {
  const { attacker, defender, f } = state.forecastData;
  panelBox(ctx, x, y, w, 116);
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, 116, 12);
  ctx.stroke();
  text(ctx, '⚔ COMBAT FORECAST', x + 14, y + 24, { size: 13, bold: true, color: PALETTE.red });
  drawUnitFigure(ctx, attacker, x + 42, y + 92, 52, {});
  drawUnitFigure(ctx, defender, x + w - 42, y + 92, 52, {});
  text(ctx, attacker.name, x + 42, y + 112, { size: 11.5, bold: true, align: 'center' });
  text(ctx, defender.name, x + w - 42, y + 112, { size: 11.5, bold: true, align: 'center' });
  const mid = x + w / 2;
  text(ctx, `${f.hit}% hit`, mid, y + 48, { size: 19, bold: true, align: 'center', color: f.hit >= 75 ? PALETTE.green : f.hit >= 50 ? PALETTE.gold : PALETTE.red });
  text(ctx, `${f.lo}-${f.hi} damage · ${f.crit}% crit`, mid, y + 70, { size: 14, align: 'center' });
  if (f.kills) {
    text(ctx, '☠ LETHAL', mid, y + 90, { size: 14, bold: true, align: 'center', color: PALETTE.red });
  } else if (f.counter) {
    text(ctx, `Counter: ${f.counter.hit}% for ${f.counter.lo}-${f.counter.hi}`, mid, y + 90,
      { size: 13, align: 'center', color: PALETTE.orange });
  } else {
    text(ctx, 'No counterattack', mid, y + 90, { size: 13, align: 'center', color: PALETTE.muted });
  }
  if (f.notes.length) {
    text(ctx, f.notes.join(' · '), mid, y + 110, { size: 12, align: 'center', color: PALETTE.muted });
  }
  return 116;
}

export function drawSidePanel(ctx, state) {
  const { battle } = state;
  const x = PANEL.x, w = PANEL.w;
  let y = BOARD.y;
  // turn order strip
  panelBox(ctx, x, y, w, 74);
  const playerTurn = battle.phase === 'player';
  text(ctx, `TURN ${battle.turn}`, x + 14, y + 26, { size: 17, bold: true, color: PALETTE.gold });
  text(ctx, state.demo ? 'DEMO — AI vs AI' : playerTurn ? 'YOUR MOVE' : 'ENEMY MOVE',
    x + 104, y + 26, { size: 15, bold: true, color: playerTurn ? PALETTE.blue : PALETTE.red });
  text(ctx, `Foes left: ${living(battle, 'enemy').length}`, x + w - 14, y + 26,
    { size: 14, bold: true, align: 'right', color: PALETTE.muted });
  const heroes = battle.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    const cx = x + 40 + i * 66;
    ctx.fillStyle = state.selected === hero ? 'rgba(232,182,76,0.28)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, cx - 29, y + 32, 58, 38, 8);
    ctx.fill();
    drawUnitFigure(ctx, hero, cx, y + 68, 34, {
      alpha: !hero.alive ? 0.25 : hero.acted && playerTurn ? 0.45 : 1,
    });
    if (!hero.alive) text(ctx, '✕', cx, y + 56, { size: 17, bold: true, align: 'center', color: PALETTE.red });
  });
  y += 84;
  if (state.forecastData) {
    y += drawForecast(ctx, state, x, y, w) + 10;
  }
  const shown = state.hoverUnit || state.selected;
  if (shown && shown.alive) {
    y += drawUnitCard(ctx, state, shown, x, y, w) + 10;
  } else if (state.hoverTile) {
    const terrain = TERRAIN[battle.grid[state.hoverTile.y][state.hoverTile.x]];
    panelBox(ctx, x, y, w, 76);
    text(ctx, terrain.name, x + 14, y + 28, { size: 17, bold: true });
    wrapText(ctx, terrain.text, x + 14, y + 50, w - 28, 16, { size: 13, color: PALETTE.muted });
    y += 86;
  }
  // action buttons
  const sel = state.selected;
  const canAct = sel && sel.side === 'player' && !sel.acted && playerTurn && !state.animating && !state.demo;
  if (canAct) {
    const bw = (w - 20) / 3;
    const abilityLabel = sel.ability
      ? (sel.cdLeft > 0 ? `${sel.ability.name} (${sel.cdLeft})` : `✦ ${sel.ability.name}`)
      : 'No ability';
    button(ctx, state, 'ability', x, y, bw, 42, abilityLabel, {
      size: 13.5, enabled: !!sel.ability && sel.cdLeft <= 0, primary: state.mode === 'ability',
    });
    button(ctx, state, 'wait', x + bw + 10, y, bw, 42, 'Wait', { size: 14 });
    button(ctx, state, 'undo', x + 2 * (bw + 10), y, bw, 42, 'Undo move', {
      size: 13.5, enabled: !!state.undoInfo,
    });
    y += 52;
  }
  // log
  const logH = Math.max(64, BOARD.y + MAP_H * BOARD.tile - y - 58);
  panelBox(ctx, x, y, w, logH);
  text(ctx, 'BATTLE LOG', x + 14, y + 22, { size: 11.5, bold: true, color: PALETTE.muted });
  const lines = battle.log.slice(-Math.floor((logH - 34) / 17));
  lines.forEach((line, i) => {
    text(ctx, line.length > 52 ? line.slice(0, 51) + '…' : line, x + 14, y + 42 + i * 17,
      { size: 12.5, color: i === lines.length - 1 ? PALETTE.parchment : PALETTE.muted });
  });
  const endY = BOARD.y + MAP_H * BOARD.tile - 48;
  button(ctx, state, 'end-turn', x, endY, w, 48,
    state.demo ? 'Demo running…' : playerTurn ? 'END TURN  (Space)' : 'Enemy is moving…',
    { size: 17, primary: true, enabled: playerTurn && !state.animating && !state.demo });
}

export function drawBanner(ctx, state, t) {
  if (!state.banner) return;
  const age = t - state.banner.t0;
  if (age > 1.5) return;
  const alpha = age < 0.18 ? age / 0.18 : age > 1.15 ? Math.max(0, (1.5 - age) / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cy = BOARD.y + (MAP_H * BOARD.tile) / 2;
  ctx.fillStyle = 'rgba(16,21,30,0.82)';
  ctx.fillRect(BOARD.x - 6, cy - 52, MAP_W * BOARD.tile + 12, 104);
  ctx.fillStyle = state.banner.color;
  ctx.fillRect(BOARD.x - 6, cy - 52, MAP_W * BOARD.tile + 12, 3);
  ctx.fillRect(BOARD.x - 6, cy + 49, MAP_W * BOARD.tile + 12, 3);
  text(ctx, state.banner.text, BOARD.x + (MAP_W * BOARD.tile) / 2, cy + 8,
    { size: 44, bold: true, align: 'center', color: state.banner.color, shadow: true });
  if (state.banner.sub) {
    text(ctx, state.banner.sub, BOARD.x + (MAP_W * BOARD.tile) / 2, cy + 38,
      { size: 16, align: 'center', color: PALETTE.parchment });
  }
  ctx.restore();
}

// ---------- full screens ----------

function drawTitleScene(ctx, state, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#2b3350');
  sky.addColorStop(0.45, '#7a4a52');
  sky.addColorStop(0.72, '#d98a4e');
  sky.addColorStop(1, '#3a3a34');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // sun and ash motes
  ctx.fillStyle = '#f6c873';
  ctx.beginPath(); ctx.arc(1010, 300, 62, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(246,200,115,0.25)';
  ctx.beginPath(); ctx.arc(1010, 300, 96, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,190,0.7)';
  for (let i = 0; i < 40; i++) {
    const mx = (i * 173 + t * (14 + i % 5 * 6)) % (VIEW.w + 40) - 20;
    const my = (i * 97 + Math.sin(t + i) * 9) % 430;
    ctx.beginPath(); ctx.arc(mx, my, 1.8, 0, 7); ctx.fill();
  }
  // mountain layers
  const ridge = (base, amp, color, seed) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.h);
    for (let x = 0; x <= VIEW.w; x += 40) {
      ctx.lineTo(x, base - Math.abs(Math.sin(x * 0.004 + seed)) * amp - Math.sin(x * 0.013 + seed * 2) * amp * 0.3);
    }
    ctx.lineTo(VIEW.w, VIEW.h);
    ctx.closePath(); ctx.fill();
  };
  ridge(470, 150, '#4a4258', 1.7);
  ridge(540, 110, '#38334a', 4.2);
  // the keep on its hill, banner flying
  ctx.fillStyle = '#23202e';
  ctx.beginPath();
  ctx.moveTo(120, 620); ctx.quadraticCurveTo(320, 470, 520, 620);
  ctx.lineTo(520, 720); ctx.lineTo(120, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(268, 400, 104, 150);
  ctx.fillRect(240, 440, 40, 110);
  ctx.fillRect(360, 440, 40, 110);
  for (const bx of [240, 268, 360]) {
    for (let i = 0; i < 4; i++) ctx.fillRect(bx + i * 11, (bx === 268 ? 386 : 426), 7, 16);
  }
  ctx.fillStyle = '#ffd873';
  for (const [wx, wy] of [[292, 440], [330, 470], [254, 480], [374, 480], [310, 520]]) {
    ctx.fillRect(wx, wy, 9, 13);
  }
  ctx.strokeStyle = '#17141f';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(320, 400); ctx.lineTo(320, 300); ctx.stroke();
  ctx.fillStyle = '#b03a3a';
  ctx.beginPath();
  ctx.moveTo(320, 302);
  ctx.quadraticCurveTo(368, 296 + Math.sin(t * 3.2) * 7, 414, 312 + Math.sin(t * 3.2 + 1) * 9);
  ctx.quadraticCurveTo(366, 326 + Math.sin(t * 3.2 + 0.5) * 7, 320, 334);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.arc(348, 314 + Math.sin(t * 3.2 + 0.4) * 5, 7, 0, 7); ctx.fill();
  // pine silhouettes and ground
  ctx.fillStyle = '#1d1f26';
  ctx.fillRect(0, 618, VIEW.w, 102);
  for (let i = 0; i < 26; i++) {
    const px = i * 52 + (i % 3) * 13;
    if (px > 200 && px < 470) continue;
    const h = 52 + (i % 5) * 13;
    ctx.beginPath();
    ctx.moveTo(px, 626 - h);
    ctx.lineTo(px + 17, 626);
    ctx.lineTo(px - 17, 626);
    ctx.closePath(); ctx.fill();
  }
  // the squad, watching the keep
  const heroes = ['knight', 'archer', 'mage', 'cleric', 'scout'];
  heroes.forEach((cls, i) => {
    drawUnitFigure(ctx, { cls, side: 'player', id: i }, 760 + i * 92, 676, 84, {
      bob: Math.sin(t * 2 + i * 1.3) * 1.6,
    });
  });
  text(ctx, 'ASHEN BANNER', VIEW.w / 2, 138, {
    size: 84, bold: true, align: 'center', color: '#f6e3b4', shadow: true, font: 'Georgia, serif',
  });
  text(ctx, 'Five heroes. Six battlefields. One banner to raise again.', VIEW.w / 2, 178,
    { size: 20, align: 'center', color: '#f2e4c4', shadow: true });
  text(ctx, 'Turn-based squad tactics — terrain, abilities, permadeath-lite, and an ogre who ate the standard-bearer.',
    VIEW.w / 2, 208, { size: 15.5, align: 'center', color: 'rgba(242,228,196,0.9)', shadow: true });
  button(ctx, state, 'start', VIEW.w / 2 - 170, 238, 340, 56, '⚔  BEGIN CAMPAIGN', { size: 20, primary: true });
  button(ctx, state, 'help', VIEW.w / 2 - 170, 306, 164, 46, 'How to Play', { size: 15.5 });
  button(ctx, state, 'demo', VIEW.w / 2 + 6, 306, 164, 46, 'Watch Demo', { size: 15.5 });
  text(ctx, 'Mouse or keyboard · seeded battles (?seed=123) · sound on first click (M to mute)',
    VIEW.w / 2, 700, { size: 13, align: 'center', color: 'rgba(242,228,196,0.75)' });
}

function squadStatusRow(ctx, state, cx, y) {
  state.campaign.squad.forEach((member, i) => {
    const x = cx + (i - 2) * 118;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    roundRect(ctx, x - 54, y - 58, 108, 114, 10);
    ctx.fill();
    drawUnitFigure(ctx, { cls: member.cls, side: 'player', id: i }, x, y + 14, 58, {
      alpha: member.injured ? 0.55 : 1,
    });
    const def = CLASSES[member.cls];
    const maxHp = def.hp + state.campaign.bonus.hp;
    text(ctx, def.hero, x, y + 32, { size: 13, bold: true, align: 'center' });
    text(ctx, member.injured ? 'INJURED — half HP' : `HP ${Math.min(member.hp, maxHp)} / ${maxHp}`,
      x, y + 49, { size: 11.5, align: 'center', color: member.injured ? PALETTE.red : PALETTE.muted });
  });
}

function drawBriefing(ctx, state) {
  drawBackdrop(ctx);
  const mission = state.pendingMission;
  const cx = VIEW.w / 2;
  text(ctx, `MISSION ${state.campaign.missionIndex + 1} OF 6`, cx, 92,
    { size: 15, bold: true, align: 'center', color: PALETTE.muted });
  text(ctx, mission.name, cx, 140, {
    size: 52, bold: true, align: 'center', color: '#f6e3b4', font: 'Georgia, serif', shadow: true,
  });
  mission.story.forEach((line, i) => {
    text(ctx, line, cx, 188 + i * 27, { size: 17.5, align: 'center', color: PALETTE.parchment });
  });
  text(ctx, `Objective: ${mission.objective}`, cx, 292,
    { size: 18, bold: true, align: 'center', color: PALETTE.gold });
  // foe roster
  const counts = {};
  for (const [cls] of mission.foes) counts[cls] = (counts[cls] || 0) + 1;
  const kinds = Object.keys(counts);
  text(ctx, 'THE ENEMY', cx, 336, { size: 13, bold: true, align: 'center', color: PALETTE.red });
  kinds.forEach((cls, i) => {
    const x = cx + (i - (kinds.length - 1) / 2) * 132;
    drawUnitFigure(ctx, { cls, side: 'enemy', id: 20 + i }, x, 404, 62, {});
    text(ctx, `${FOES[cls].name} ×${counts[cls]}`, x, 428, { size: 13.5, bold: true, align: 'center' });
  });
  text(ctx, 'YOUR SQUAD', cx, 472, { size: 13, bold: true, align: 'center', color: PALETTE.blue });
  squadStatusRow(ctx, state, cx, 540);
  button(ctx, state, 'deploy', cx - 150, 616, 300, 54, '⚔  DEPLOY', { size: 20, primary: true });
}

function drawBoonIcon(ctx, icon, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.gold;
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  if (icon === 'flag') {
    ctx.beginPath(); ctx.moveTo(-8, 20); ctx.lineTo(-8, -20); ctx.stroke();
    ctx.fillStyle = '#b03a3a';
    ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(20, -12); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
  } else if (icon === 'bread') {
    ctx.fillStyle = '#d9a55c';
    ctx.beginPath(); ctx.ellipse(0, 2, 22, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a8742f';
    for (const ox of [-10, 0, 10]) {
      ctx.beginPath(); ctx.moveTo(ox - 4, -6); ctx.lineTo(ox + 2, 2); ctx.stroke();
    }
  } else if (icon === 'cross') {
    ctx.fillStyle = '#e05252';
    ctx.fillRect(-5, -19, 10, 38);
    ctx.fillRect(-17, -7, 34, 10);
  } else if (icon === 'boot') {
    ctx.fillStyle = '#8a6844';
    ctx.beginPath();
    ctx.moveTo(-12, -20); ctx.lineTo(4, -20); ctx.lineTo(4, 4);
    ctx.quadraticCurveTo(20, 8, 20, 16); ctx.lineTo(20, 20); ctx.lineTo(-12, 20);
    ctx.closePath(); ctx.fill();
  } else if (icon === 'clover') {
    ctx.fillStyle = '#7dc95e';
    for (const [ox, oy] of [[-8, -8], [8, -8], [-8, 6], [8, 6]]) {
      ctx.beginPath(); ctx.arc(ox, oy, 9, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#4e7d46';
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(4, 18, 10, 22); ctx.stroke();
  } else if (icon === 'shield') {
    ctx.fillStyle = '#5aa2ff';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(17, -13); ctx.lineTo(17, 4);
    ctx.quadraticCurveTo(17, 16, 0, 22);
    ctx.quadraticCurveTo(-17, 16, -17, 4);
    ctx.lineTo(-17, -13);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
  } else if (icon === 'sword') {
    ctx.strokeStyle = '#dfe7f2';
    ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(-14, 16); ctx.lineTo(14, -16); ctx.stroke();
    ctx.strokeStyle = '#e8b64c';
    ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(-4, 16); ctx.stroke();
  } else if (icon === 'flask') {
    ctx.fillStyle = '#b78cff';
    ctx.beginPath();
    ctx.moveTo(-5, -20); ctx.lineTo(5, -20); ctx.lineTo(5, -8);
    ctx.lineTo(16, 14); ctx.quadraticCurveTo(16, 20, 9, 20);
    ctx.lineTo(-9, 20); ctx.quadraticCurveTo(-16, 20, -16, 14);
    ctx.lineTo(-5, -8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(-4, 8, 3, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(5, 13, 2.2, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawCamp(ctx, state) {
  drawBackdrop(ctx);
  const cx = VIEW.w / 2;
  // campfire glow
  const glow = ctx.createRadialGradient(cx, 640, 30, cx, 640, 460);
  glow.addColorStop(0, 'rgba(255,150,60,0.30)');
  glow.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 180, VIEW.w, 540);
  text(ctx, 'CAMP', cx, 84, { size: 15, bold: true, align: 'center', color: PALETTE.muted });
  text(ctx, 'The fire is lit. Choose a boon.', cx, 128, {
    size: 40, bold: true, align: 'center', color: '#f6e3b4', font: 'Georgia, serif', shadow: true,
  });
  text(ctx, `Score ${state.campaign.score} · Foes felled ${state.campaign.kills} · Next: Mission ${state.campaign.missionIndex + 2} of 6`,
    cx, 162, { size: 15.5, align: 'center', color: PALETTE.muted });
  state.campBoons.forEach((boon, i) => {
    const x = cx + (i - 1) * 330 - 150, y = 206, w = 300, h = 236;
    const hover = state.mouse && state.mouse.x >= x && state.mouse.x <= x + w &&
      state.mouse.y >= y && state.mouse.y <= y + h;
    panelBox(ctx, x, y, w, h);
    if (hover) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.6;
      roundRect(ctx, x, y, w, h, 12);
      ctx.stroke();
    }
    drawBoonIcon(ctx, boon.icon, x + w / 2, y + 66);
    text(ctx, boon.name, x + w / 2, y + 128, { size: 22, bold: true, align: 'center', color: PALETTE.gold });
    wrapText(ctx, boon.text, x + w / 2, y + 160, w - 44, 21, { size: 15.5, align: 'center' });
    state.buttons.push({ id: 'boon-' + i, x, y, w, h });
  });
  squadStatusRow(ctx, state, cx, 548);
  text(ctx, 'Fallen heroes return injured at half HP. A medic can mend that.', cx, 640,
    { size: 14, align: 'center', color: PALETTE.muted });
}

function drawEndScreen(ctx, state) {
  drawBackdrop(ctx);
  const cx = VIEW.w / 2;
  const kind = state.screen;
  const title = kind === 'complete' ? 'THE BANNER RISES' : kind === 'victory' ? 'VICTORY' : 'THE BANNER FALLS';
  const sub = kind === 'complete'
    ? 'Ghor is dead, the keep is yours, and the new banner catches the morning wind.'
    : kind === 'victory'
      ? `${state.battle.mission.name} is won. The squad breathes again.`
      : 'The squad is broken. But ashes remember how to burn.';
  text(ctx, title, cx, 170, {
    size: 62, bold: true, align: 'center', font: 'Georgia, serif', shadow: true,
    color: kind === 'defeat' ? '#e05252' : '#f6e3b4',
  });
  wrapText(ctx, sub, cx, 216, 760, 26, { size: 17.5, align: 'center', color: PALETTE.parchment });
  const rows = [
    ['Campaign score', state.campaign.score],
    ['Foes felled', state.campaign.kills],
    ['Heroes standing', state.battle.units.filter((u) => u.side === 'player' && u.alive).length + ' / 5'],
    ['Turns taken', state.battle.turn],
  ];
  if (state.lastGain !== undefined && kind !== 'defeat') rows.splice(1, 0, ['Mission score', '+' + state.lastGain]);
  rows.forEach(([label, value], i) => {
    const y = 300 + i * 40;
    text(ctx, label, cx - 30, y, { size: 17, align: 'right', color: PALETTE.muted });
    text(ctx, String(value), cx + 30, y, { size: 19, bold: true, color: PALETTE.gold });
  });
  squadStatusRow(ctx, state, cx, 556);
  if (kind === 'victory') {
    button(ctx, state, 'continue', cx - 150, 632, 300, 52, 'Make Camp  →', { size: 18, primary: true });
  } else if (kind === 'complete') {
    button(ctx, state, 'again', cx - 150, 632, 300, 52, 'New Campaign', { size: 18, primary: true });
  } else {
    button(ctx, state, 'retry', cx - 310, 632, 300, 52, 'Retry Mission', { size: 18, primary: true });
    button(ctx, state, 'title', cx + 10, 632, 300, 52, 'Back to Title', { size: 18 });
  }
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 190, y = 66, w = 900, h = 588;
  panelBox(ctx, x, y, w, h);
  text(ctx, 'HOW TO PLAY', x + w / 2, y + 48, {
    size: 32, bold: true, align: 'center', color: '#f6e3b4', font: 'Georgia, serif',
  });
  const lines = [
    ['Your turn', 'Each hero may move once and act once, in any order. Click a hero, click a blue tile to move, then click a red-ringed foe to attack — or use an ability, or Wait. Undo takes back a move before acting. Space ends your turn; then the enemy moves.'],
    ['The forecast', 'Hover a foe you can attack to see hit chance, damage, crit, and the counterattack you would eat. Forests give cover (-25 hit), hills give +10 hit and +1 bow range, villages heal. Ruins block shots entirely.'],
    ['Abilities', 'Every hero has one: Cleave, Volley, Fireball, Mend, Smoke Bomb. They recharge over a few turns — save the Fireball for a crowd. Passives matter too: keep allies beside the knight, flank with the scout, burn with the mage.'],
    ['The campaign', 'Six missions, one squad. Fallen heroes return injured at half HP. Between missions, camp and choose one of three boons. Slay Ghor the Cinder Ogre in the last mission to raise the banner.'],
    ['Keys', 'Arrows/WASD move the cursor, Enter confirms, Tab cycles heroes, 1-5 select, A ability, Z undo, Space end turn, Esc cancel, M mute.'],
  ];
  let cy = y + 92;
  for (const [head, body] of lines) {
    text(ctx, head, x + 44, cy, { size: 17, bold: true, color: PALETTE.gold });
    ctx.font = '15px system-ui, sans-serif';
    cy = wrapText(ctx, body, x + 44, cy + 24, w - 88, 21, { size: 15 }) + 14;
  }
  button(ctx, state, 'close-help', x + w / 2 - 110, y + h - 66, 220, 46, 'Close', { size: 16, primary: true });
}

export function drawScreen(ctx, state, t) {
  if (state.screen === 'title') drawTitleScene(ctx, state, t);
  else if (state.screen === 'briefing') drawBriefing(ctx, state);
  else if (state.screen === 'camp') drawCamp(ctx, state);
  else if (state.screen === 'victory' || state.screen === 'defeat' || state.screen === 'complete') drawEndScreen(ctx, state);
  if (state.helpOpen) drawHelp(ctx, state);
}
