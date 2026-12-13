// main.js — the conductor: screens, battle interaction, animation queue, demo and screenshot states.

import { makeRng } from './rng.js';
import { MISSIONS, BOONS } from './maps.js';
import {
  newCampaign, startBattle, finishBattle, reachable, targetsFrom, canAttackFrom,
  forecast, doMove, doAttack, doAbility, abilityTiles, abilityArea, beginPhase,
  unitAt, living, threatTiles, key,
} from './battle.js';
import { phaseOrder } from './ai.js';
import { takeAiTurn } from './autopilot.js';
import { drawBattleScene, tileAtPixel, tileCenter, VIEW } from './render.js';
import { drawBackdrop, drawTopBar, drawSidePanel, drawBanner, drawScreen } from './hud.js';
import { attachInput, fitCanvas } from './input.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;
const shot = params.get('shot');
const demoMode = params.get('demo') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
fitCanvas(canvas);
window.addEventListener('resize', () => fitCanvas(canvas));

const state = {
  screen: 'title',
  campaign: newCampaign(seed),
  rng: makeRng(seed),
  battle: null,
  pendingMission: null,
  campBoons: [],
  selected: null,
  hoverUnit: null,
  hoverTile: null,
  cursor: null,
  mouse: { x: -99, y: -99 },
  mode: 'select', // 'select' | 'ability'
  moveTiles: null,
  targetable: null,
  threatSet: null,
  abilityTiles: null,
  abilityArea: null,
  pathPreview: null,
  forecastData: null,
  undoInfo: null,
  buttons: [],
  banner: null,
  helpOpen: false,
  muted: false,
  demo: demoMode,
  animating: false,
  animQueue: [],
  animCurrent: null,
  unitPos: new Map(),
  flashes: new Map(),
  fading: new Map(),
  facing: new Map(),
  floaters: [],
  particles: [],
  projectiles: [],
  shake: 0,
  lastGain: undefined,
  campaignSnapshot: null,
  demoTimer: 0,
};

function banner(text, sub, color) {
  state.banner = { text, sub, color, t0: now() };
}
const now = () => performance.now() / 1000;

// ---------- campaign flow ----------

function startCampaign() {
  state.campaign = newCampaign(seed);
  state.rng = makeRng(seed);
  showBriefing();
}

function showBriefing() {
  state.pendingMission = MISSIONS[state.campaign.missionIndex];
  state.screen = 'briefing';
  if (state.demo) state.demoTimer = now() + 1.4;
}

function deploy() {
  state.campaignSnapshot = JSON.parse(JSON.stringify(state.campaign));
  state.battle = startBattle(state.campaign, state.rng);
  state.screen = 'battle';
  state.selected = null;
  state.undoInfo = null;
  state.mode = 'select';
  state.fading.clear();
  state.unitPos.clear();
  banner(state.battle.mission.name.toUpperCase(), state.battle.mission.objective, '#e8b64c');
  sfx.turn();
  selectNextHero(true);
}

function onBattleEnd() {
  const { victory, gained } = finishBattle(state.campaign, state.battle);
  state.lastGain = gained;
  const last = state.campaign.missionIndex === MISSIONS.length - 1;
  state.screen = victory ? (last ? 'complete' : 'victory') : 'defeat';
  if (victory) sfx.victory(); else sfx.defeat();
  if (state.demo) state.demoTimer = now() + 2.2;
}

function showCamp() {
  state.campBoons = state.rng.shuffle(BOONS).slice(0, 3);
  state.screen = 'camp';
  if (state.demo) state.demoTimer = now() + 1.4;
}

function chooseBoon(index) {
  const boon = state.campBoons[index];
  boon.apply(state.campaign);
  state.campaign.boons.push(boon.id);
  state.campaign.missionIndex += 1;
  sfx.boon();
  showBriefing();
}

// ---------- selection and overlays ----------

function clearOverlays() {
  state.moveTiles = null;
  state.targetable = null;
  state.threatSet = null;
  state.abilityTiles = null;
  state.abilityArea = null;
  state.pathPreview = null;
  state.forecastData = null;
}

function refreshOverlays() {
  const unit = state.selected;
  state.moveTiles = null;
  state.targetable = null;
  state.pathPreview = null;
  if (!unit || unit.side !== 'player' || unit.acted || state.battle.phase !== 'player') return;
  if (!unit.moved) state.moveTiles = reachable(state.battle, unit);
  const foes = new Set();
  const spots = unit.moved ? [{ x: unit.x, y: unit.y }] : [...state.moveTiles.values()];
  for (const foe of living(state.battle, 'enemy')) {
    if (spots.some((s) => canAttackFrom(state.battle, unit, s.x, s.y, foe))) foes.add(foe.id);
  }
  state.targetable = foes;
}

function selectUnit(unit) {
  state.selected = unit;
  state.mode = 'select';
  state.abilityTiles = null;
  state.abilityArea = null;
  state.threatSet = null;
  state.forecastData = null;
  refreshOverlays();
  if (unit) sfx.select();
}

function selectNextHero(first = false) {
  const heroes = living(state.battle, 'player').filter((u) => !u.acted);
  if (!heroes.length) { selectUnit(null); return; }
  if (first) { selectUnit(heroes[0]); return; }
  const idx = heroes.indexOf(state.selected);
  selectUnit(heroes[(idx + 1) % heroes.length]);
}

function findAttackSpot(unit, foe) {
  if (canAttackFrom(state.battle, unit, unit.x, unit.y, foe)) {
    return { x: unit.x, y: unit.y, path: [{ x: unit.x, y: unit.y }] };
  }
  if (unit.moved || !state.moveTiles) return null;
  let best = null;
  for (const spot of state.moveTiles.values()) {
    if (!canAttackFrom(state.battle, unit, spot.x, spot.y, foe)) continue;
    if (!best || spot.cost < best.cost) best = spot;
  }
  return best;
}

function updateHover() {
  const tile = tileAtPixel(state.mouse.x, state.mouse.y);
  state.hoverTile = tile;
  state.hoverUnit = tile && state.battle ? unitAt(state.battle, tile.x, tile.y) : null;
  state.pathPreview = null;
  state.forecastData = null;
  state.abilityArea = null;
  if (!state.battle || state.screen !== 'battle' || state.animating) return;
  const sel = state.selected;
  if (state.mode === 'ability' && sel && tile) {
    if (state.abilityTiles?.some((t) => t.x === tile.x && t.y === tile.y)) {
      state.abilityArea = abilityArea(state.battle, sel, tile);
    }
    return;
  }
  if (sel && sel.side === 'player' && !sel.acted && state.battle.phase === 'player') {
    if (state.hoverUnit && state.hoverUnit.side === 'enemy') {
      const spot = findAttackSpot(sel, state.hoverUnit);
      if (spot) {
        state.forecastData = {
          attacker: sel, defender: state.hoverUnit,
          f: forecast(state.battle, sel, state.hoverUnit, spot.x, spot.y),
        };
        if (spot.path.length > 1) state.pathPreview = spot.path;
      }
    } else if (tile && state.moveTiles?.has(key(tile.x, tile.y))) {
      state.pathPreview = state.moveTiles.get(key(tile.x, tile.y)).path;
    }
  }
}

// ---------- animation queue ----------

function enqueue(run, onDone) {
  state.animQueue.push({ run, onDone });
  state.animating = true;
}

function eventDuration(event) {
  if (event.type === 'move') return Math.max(0.22, (event.path.length - 1) * 0.13);
  if (event.type === 'attack' || event.type === 'counter') return 0.62;
  if (event.type === 'ability') return 0.45;
  if (event.type === 'death') return 0.55;
  return 0.42;
}

function spawnFloater(unit, text, color, big = false) {
  const pos = state.unitPos.get(unit.id) || tileCenter(unit.x, unit.y);
  state.floaters.push({ x: pos.x, y: pos.y - 62, text, color, big, t0: now() });
}

function burst(unit, color, count = 14, speed = 90) {
  const pos = state.unitPos.get(unit.id) || tileCenter(unit.x, unit.y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.75);
    state.particles.push({
      x: pos.x, y: pos.y - 24, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 46,
      life: 0.75 + Math.random() * 0.4, color, size: 2 + Math.random() * 3,
    });
  }
}

function startEvent(event) {
  const t = now();
  state.animCurrent = { event, t0: t, dur: eventDuration(event), struck: false };
  if (event.type === 'move') {
    sfx.move();
    const end = event.path[event.path.length - 1];
    if (end.x !== event.unit.x) state.facing.set(event.unit.id, end.x > event.unit.x ? 1 : -1);
  } else if (event.type === 'ability') {
    if (event.id === 'fireball' || event.id === 'volley') {
      const from = tileCenter(event.unit.x, event.unit.y);
      const to = tileCenter(event.tile.x, event.tile.y);
      state.projectiles.push({
        x0: from.x, y0: from.y - 44, x1: to.x, y1: to.y - 10,
        t0: t, dur: 0.42, kind: event.id === 'fireball' ? 'fire' : 'arrow',
      });
      if (event.id === 'fireball') sfx.fire(); else sfx.bow();
    } else if (event.id === 'smoke') {
      sfx.smoke();
      burst(event.unit, 'rgba(200,208,220,0.9)', 22, 60);
    } else if (event.id === 'cleave' || event.id === 'slam') {
      sfx.sword();
      state.shake = 5;
    }
  } else if (event.type === 'attack' || event.type === 'counter') {
    const { unit, target } = event;
    state.facing.set(unit.id, target.x >= unit.x ? 1 : -1);
    if (unit.rng[1] > 1) {
      const from = tileCenter(unit.x, unit.y);
      const to = tileCenter(target.x, target.y);
      state.projectiles.push({
        x0: from.x, y0: from.y - 44, x1: to.x, y1: to.y - 30,
        t0: t, dur: 0.34, kind: unit.cls === 'mage' || unit.cls === 'acolyte' ? 'fire' : 'arrow',
      });
      if (unit.cls === 'mage' || unit.cls === 'acolyte') sfx.fire(); else sfx.bow();
    } else {
      sfx.sword();
    }
  } else if (event.type === 'heal') {
    sfx.heal();
    spawnFloater(event.target, '+' + event.amount, '#7dc95e');
    burst(event.target, '#a8e68a', 12, 55);
  } else if (event.type === 'burn') {
    spawnFloater(event.unit, '-' + event.dmg + ' 🔥', '#ff9a3d');
    burst(event.unit, '#ff8a3d', 10, 60);
  } else if (event.type === 'death') {
    sfx.death();
    state.fading.set(event.unit.id, 1);
    burst(event.unit, '#e8e0c8', 18, 80);
  }
}

function strikeMoment(event) {
  const { target } = event;
  if (!event.hit) {
    spawnFloater(target, 'MISS', '#c8d4e4');
    sfx.miss();
    return;
  }
  state.flashes.set(target.id, 0.9);
  spawnFloater(target, String(event.dmg), event.crit ? '#ffd23d' : '#ffffff', event.crit);
  if (event.crit) { sfx.crit(); state.shake = 6; } else sfx.hit();
  burst(target, event.crit ? '#ffd23d' : '#e05252', event.crit ? 20 : 11, 95);
  if (event.notes?.length) {
    const pos = tileCenter(target.x, target.y);
    state.floaters.push({
      x: pos.x, y: pos.y - 88, text: event.notes[0], color: '#9fb0c3', big: false, t0: now(),
    });
  }
}

function updateAnimation(t, dt) {
  // particles and floaters always tick
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  state.floaters = state.floaters.filter((f) => t - f.t0 < 1.2);
  state.projectiles = state.projectiles.filter((p) => t - p.t0 < p.dur + 0.05);
  for (const [id, v] of state.flashes) {
    if (v - dt * 2.6 <= 0) state.flashes.delete(id); else state.flashes.set(id, v - dt * 2.6);
  }
  for (const [id, v] of state.fading) {
    if (v - dt * 1.7 <= 0) state.fading.delete(id); else state.fading.set(id, v - dt * 1.7);
  }
  state.shake = Math.max(0, state.shake - dt * 26);

  if (!state.animCurrent) {
    const step = state.animQueue[0];
    if (!step) { state.animating = false; return; }
    if (!step.events) step.events = step.run ? step.run() : [];
    if (!step.events.length) {
      state.animQueue.shift();
      if (step.onDone) step.onDone();
      return;
    }
    startEvent(step.events.shift());
    return;
  }
  const { event, t0, dur } = state.animCurrent;
  const k = Math.min(1, (t - t0) / dur);
  if (event.type === 'move') {
    const path = event.path;
    const total = path.length - 1;
    const at = Math.min(total - 0.001, k * total);
    const i = Math.floor(at);
    const frac = at - i;
    const a = tileCenter(path[i].x, path[i].y);
    const b = tileCenter(path[i + 1].x, path[i + 1].y);
    state.unitPos.set(event.unit.id, { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac });
  } else if ((event.type === 'attack' || event.type === 'counter') && event.unit.rng[1] === 1) {
    const from = tileCenter(event.unit.x, event.unit.y);
    const to = tileCenter(event.target.x, event.target.y);
    const lunge = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.34;
    state.unitPos.set(event.unit.id, {
      x: from.x + (to.x - from.x) * lunge,
      y: from.y + (to.y - from.y) * lunge,
    });
  }
  if ((event.type === 'attack' || event.type === 'counter') && !state.animCurrent.struck && k >= 0.45) {
    state.animCurrent.struck = true;
    strikeMoment(event);
  }
  if (k >= 1) {
    if (event.type === 'move' || event.type === 'attack' || event.type === 'counter') {
      state.unitPos.delete(event.unit.id);
    }
    state.animCurrent = null;
  }
}

// ---------- player actions ----------

function afterHeroActs() {
  state.undoInfo = null;
  clearOverlays();
  if (state.battle.over) {
    enqueue(null, onBattleEnd);
    return;
  }
  const remaining = living(state.battle, 'player').filter((u) => !u.acted);
  if (remaining.length) selectUnit(remaining[0]);
  else selectUnit(null);
}

function heroMove(unit, path) {
  state.undoInfo = { unit, x: unit.x, y: unit.y };
  enqueue(() => doMove(state.battle, unit, path), () => {
    refreshOverlays();
    updateHover();
  });
}

function heroAttack(unit, foe) {
  const spot = findAttackSpot(unit, foe);
  if (!spot) return;
  state.undoInfo = null;
  if (spot.path.length > 1) {
    state.undoInfo = { unit, x: unit.x, y: unit.y };
    enqueue(() => doMove(state.battle, unit, spot.path));
  }
  enqueue(() => doAttack(state.battle, unit, foe), afterHeroActs);
  clearOverlays();
}

function heroAbility(unit, tile) {
  state.mode = 'select';
  state.abilityTiles = null;
  state.abilityArea = null;
  enqueue(() => doAbility(state.battle, unit, tile, state.campaign.bonus.cd), afterHeroActs);
  clearOverlays();
}

function endTurn() {
  if (state.battle.phase !== 'player' || state.animating) return;
  selectUnit(null);
  clearOverlays();
  state.undoInfo = null;
  banner('ENEMY TURN', '', '#e05252');
  sfx.enemyTurn();
  enqueue(() => beginPhase(state.battle, 'enemy'));
  for (const foe of phaseOrder(state.battle, 'enemy')) {
    enqueue(() => (state.battle.over ? [] : takeAiTurn(state.battle, foe)));
  }
  enqueue(() => {
    if (state.battle.over) return [];
    state.battle.turn += 1;
    return beginPhase(state.battle, 'player');
  }, () => {
    if (state.battle.over) { onBattleEnd(); return; }
    banner('YOUR TURN', `Turn ${state.battle.turn}`, '#5aa2ff');
    sfx.turn();
    selectNextHero(true);
  });
}

function demoRound() {
  banner('YOUR TURN', `Turn ${state.battle.turn} — demo`, '#5aa2ff');
  enqueue(() => beginPhase(state.battle, 'player'));
  for (const hero of phaseOrder(state.battle, 'player')) {
    enqueue(() => (state.battle.over ? [] : takeAiTurn(state.battle, hero, state.campaign.bonus.cd)));
  }
  enqueue(() => (state.battle.over ? [] : beginPhase(state.battle, 'enemy')));
  for (const foe of phaseOrder(state.battle, 'enemy')) {
    enqueue(() => (state.battle.over ? [] : takeAiTurn(state.battle, foe, state.campaign.bonus.cd)));
  }
  enqueue(() => { state.battle.turn += 1; return []; }, () => {
    if (state.battle.over) onBattleEnd();
    else demoRound();
  });
}

// ---------- input handling ----------

function handleButton(id) {
  ensureAudio();
  if (id === 'mute') state.muted = toggleMute();
  else if (id === 'help') state.helpOpen = true;
  else if (id === 'close-help') state.helpOpen = false;
  else if (id === 'start') { state.demo = false; startCampaign(); }
  else if (id === 'demo') { state.demo = true; startCampaign(); }
  else if (id === 'deploy') { deploy(); if (state.demo) demoRound(); }
  else if (id === 'continue') showCamp();
  else if (id.startsWith('boon-')) chooseBoon(Number(id.slice(5)));
  else if (id === 'retry') {
    state.campaign = state.campaignSnapshot;
    showBriefing();
  } else if (id === 'again') startCampaign();
  else if (id === 'title') { state.screen = 'title'; state.demo = demoMode; }
  else if (id === 'end-turn') endTurn();
  else if (id === 'wait' && state.selected) {
    state.selected.acted = true;
    state.selected.moved = true;
    afterHeroActs();
  } else if (id === 'undo' && state.undoInfo) {
    const { unit, x, y } = state.undoInfo;
    unit.x = x; unit.y = y; unit.moved = false;
    state.undoInfo = null;
    sfx.select();
    refreshOverlays();
  } else if (id === 'ability' && state.selected) {
    const unit = state.selected;
    if (['cleave', 'smoke'].includes(unit.ability.id)) {
      heroAbility(unit, { x: unit.x, y: unit.y });
    } else {
      state.mode = 'ability';
      state.abilityTiles = abilityTiles(state.battle, unit);
      sfx.select();
    }
  }
}

function onClick(pos, buttonIndex) {
  ensureAudio();
  if (state.helpOpen) {
    const hit = state.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
    if (hit) handleButton(hit.id);
    return;
  }
  const hit = state.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  if (state.screen !== 'battle' || state.animating || state.demo) return;
  if (state.battle.phase !== 'player' || state.battle.over) return;
  const tile = tileAtPixel(pos.x, pos.y);
  if (!tile) return;
  state.cursor = tile;
  if (buttonIndex === 2) {
    if (state.mode === 'ability') { state.mode = 'select'; state.abilityTiles = null; state.abilityArea = null; }
    else selectUnit(null);
    return;
  }
  const clicked = unitAt(state.battle, tile.x, tile.y);
  const sel = state.selected;
  if (state.mode === 'ability' && sel) {
    if (state.abilityTiles?.some((t) => t.x === tile.x && t.y === tile.y)) {
      heroAbility(sel, tile);
    }
    return;
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) {
    selectUnit(clicked);
    return;
  }
  if (sel && sel.side === 'player' && !sel.acted) {
    if (clicked && clicked.side === 'enemy' && findAttackSpot(sel, clicked)) {
      heroAttack(sel, clicked);
      return;
    }
    if (!sel.moved && state.moveTiles?.has(key(tile.x, tile.y)) &&
        !(tile.x === sel.x && tile.y === sel.y)) {
      heroMove(sel, state.moveTiles.get(key(tile.x, tile.y)).path);
      return;
    }
  }
  if (clicked && clicked.side === 'enemy') {
    selectUnit(null);
    state.hoverUnit = clicked;
    state.threatSet = threatTiles(state.battle, clicked);
    sfx.select();
    return;
  }
  selectUnit(null);
}

function onKey(keyName) {
  ensureAudio();
  if (keyName === 'm' || keyName === 'M') { state.muted = toggleMute(); return; }
  if (keyName === 'h' || keyName === 'H') { state.helpOpen = !state.helpOpen; return; }
  if (state.helpOpen) { if (keyName === 'Escape') state.helpOpen = false; return; }
  if (state.screen === 'title' && keyName === 'Enter') { state.demo = false; startCampaign(); return; }
  if (state.screen === 'briefing' && keyName === 'Enter') { deploy(); return; }
  if (state.screen !== 'battle' || state.animating || state.demo) return;
  const battle = state.battle;
  if (!state.cursor) state.cursor = state.selected ? { x: state.selected.x, y: state.selected.y } : { x: 0, y: 0 };
  const moveCursor = (dx, dy) => {
    state.cursor = {
      x: Math.max(0, Math.min(11, state.cursor.x + dx)),
      y: Math.max(0, Math.min(7, state.cursor.y + dy)),
    };
    const c = tileCenter(state.cursor.x, state.cursor.y);
    state.mouse = { x: c.x, y: c.y };
    updateHover();
  };
  if (keyName === 'ArrowLeft' || keyName === 'a') moveCursor(-1, 0);
  else if (keyName === 'ArrowRight' || keyName === 'd') moveCursor(1, 0);
  else if (keyName === 'ArrowUp' || keyName === 'w') moveCursor(0, -1);
  else if (keyName === 'ArrowDown' || keyName === 's') moveCursor(0, 1);
  else if (keyName === 'Enter') {
    const c = tileCenter(state.cursor.x, state.cursor.y);
    onClick(c, 0);
  } else if (keyName === 'Escape') {
    if (state.mode === 'ability') { state.mode = 'select'; state.abilityTiles = null; state.abilityArea = null; }
    else selectUnit(null);
  } else if (keyName === 'Tab') {
    if (battle.phase === 'player') selectNextHero();
  } else if (keyName === ' ') {
    endTurn();
  } else if (keyName === 'A') {
    handleButton('ability');
  } else if (keyName === 'z' || keyName === 'Z') {
    handleButton('undo');
  } else if (['1', '2', '3', '4', '5'].includes(keyName)) {
    const hero = battle.units.filter((u) => u.side === 'player')[Number(keyName) - 1];
    if (hero && hero.alive && !hero.acted) selectUnit(hero);
  }
}

attachInput(canvas, {
  onMove: (pos) => { state.mouse = pos; updateHover(); },
  onClick,
  onKey,
});

// ---------- screenshot states ----------

function setupShot(name) {
  if (name === 'title') { state.screen = 'title'; return; }
  if (name === 'camp') {
    state.campaign = newCampaign(seed);
    state.campaign.missionIndex = 1;
    state.campaign.score = 1615;
    state.campaign.kills = 12;
    state.campaign.squad[0].hp = 21;
    state.campaign.squad[2].hp = 1;
    state.campaign.squad[2].injured = true;
    state.campaign.squad[4].hp = 14;
    state.campBoons = [BOONS[0], BOONS[2], BOONS[3]];
    state.screen = 'camp';
    return;
  }
  state.campaign = newCampaign(seed);
  state.rng = makeRng(seed);
  if (name === 'cover') {
    state.campaign.missionIndex = 2;
    state.campaign.score = 1615;
    state.battle = startBattle(state.campaign, state.rng);
    const place = (cls, x, y, hp) => {
      const unit = state.battle.units.find((u) => u.cls === cls && u.side === 'player') ||
        state.battle.units.find((u) => u.cls === cls);
      unit.x = x; unit.y = y; if (hp) unit.hp = hp;
      return unit;
    };
    place('knight', 6, 4, 24);
    const archer = place('archer', 5, 3, 21);
    place('mage', 4, 4, 16);
    place('cleric', 3, 4, 23);
    place('scout', 6, 2, 18);
    const foes = state.battle.units.filter((u) => u.side === 'enemy');
    const orc = foes.find((u) => u.cls === 'orc');
    orc.x = 8; orc.y = 3; orc.hp = 19;
    const orc2 = foes.filter((u) => u.cls === 'orc')[1];
    orc2.x = 7; orc2.y = 5;
    const acolyte = foes.find((u) => u.cls === 'acolyte');
    acolyte.x = 9; acolyte.y = 3;
    state.battle.turn = 3;
    state.battle.log = [
      'Hill of Banners — Take the hill. Break the orc line.',
      'Ser Bram hits Orc Mauler for 8.',
      'Orc Mauler hits Ser Bram for 5.',
      'Odile hits Goblin for 11 and fells them.',
      'Wren takes the high ground…',
    ];
    state.screen = 'battle';
    selectUnit(archer);
    const c = tileCenter(orc.x, orc.y);
    state.mouse = { x: c.x, y: c.y };
    state.cursor = { x: orc.x, y: orc.y };
    updateHover();
    return;
  }
  if (name === 'fireball') {
    state.campaign.missionIndex = 3;
    state.campaign.score = 2470;
    state.battle = startBattle(state.campaign, state.rng);
    const hero = (cls) => state.battle.units.find((u) => u.cls === cls && u.side === 'player');
    hero('knight').x = 4; hero('knight').y = 5;
    hero('archer').x = 3; hero('archer').y = 6;
    const mage = hero('mage'); mage.x = 5; mage.y = 5;
    hero('cleric').x = 6; hero('cleric').y = 6;
    hero('scout').x = 7; hero('scout').y = 5;
    const foes = state.battle.units.filter((u) => u.side === 'enemy');
    const acolytes = foes.filter((u) => u.cls === 'acolyte');
    acolytes[0].x = 6; acolytes[0].y = 2;
    acolytes[1].x = 7; acolytes[1].y = 3;
    const skeletons = foes.filter((u) => u.cls === 'skeleton');
    skeletons[0].x = 7; skeletons[0].y = 2;
    skeletons[1].x = 8; skeletons[1].y = 4;
    const orc = foes.find((u) => u.cls === 'orc');
    orc.x = 6; orc.y = 3; orc.hp = 21;
    const goblin = foes.find((u) => u.cls === 'goblin');
    goblin.x = 2; goblin.y = 4;
    state.battle.turn = 2;
    state.battle.log = [
      'The Drowned Chapel — Silence the acolytes.',
      'Pip hits Goblin for 7.',
      'Cinder Acolyte hits Ser Bram for 5 — burning!',
      'Odile raises her staff…',
    ];
    state.screen = 'battle';
    selectUnit(mage);
    state.mode = 'ability';
    state.abilityTiles = abilityTiles(state.battle, mage);
    const c = tileCenter(6, 2);
    state.mouse = { x: c.x, y: c.y };
    state.cursor = { x: 6, y: 2 };
    updateHover();
  }
}

if (shot) setupShot(shot);
else if (demoMode) { state.demo = true; startCampaign(); }

// ---------- main loop ----------

let lastT = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, t - lastT);
  lastT = t;
  state.buttons = [];
  updateAnimation(t, dt);
  if (state.demo && state.demoTimer && t >= state.demoTimer && !state.animating) {
    state.demoTimer = 0;
    if (state.screen === 'briefing') { deploy(); demoRound(); }
    else if (state.screen === 'victory') showCamp();
    else if (state.screen === 'camp') chooseBoon(Math.floor(Math.random() * 3));
    else if (state.screen === 'defeat' || state.screen === 'complete') startCampaign();
  }
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  if (state.screen === 'battle' || state.screen === 'victory' ||
      state.screen === 'defeat' || state.screen === 'complete') {
    drawBackdrop(ctx);
    if (state.battle) {
      drawBattleScene(ctx, state, t);
      drawSidePanel(ctx, state);
      drawBanner(ctx, state, t);
    }
    drawTopBar(ctx, state);
    if (state.screen !== 'battle') drawScreen(ctx, state, t);
  } else {
    drawScreen(ctx, state, t);
  }
  if (state.helpOpen && state.screen === 'battle') drawScreen(ctx, state, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
