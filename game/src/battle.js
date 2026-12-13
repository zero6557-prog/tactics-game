// battle.js — the tactics engine: movement, line of sight, combat maths, abilities, turns.
// Pure logic with no DOM: the browser animates the events it returns, and the
// headless verifier plays whole campaigns through the same functions.

import { CLASSES, FOES, TERRAIN } from './classes.js';
import { MISSIONS, MAP_W, MAP_H, HERO_ORDER } from './maps.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

let nextId = 1;

export function newCampaign(seed) {
  return {
    seed,
    missionIndex: 0,
    squad: HERO_ORDER.map((cls) => ({ cls, hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp, injured: false })),
    bonus: { atk: 0, hp: 0, mov: 0, crit: 0, def: 0, hit: 0, cd: 0 },
    score: 0, kills: 0, boons: [],
  };
}

function makeUnit(side, cls, def, x, y, bonus) {
  const b = bonus || { atk: 0, hp: 0, mov: 0, crit: 0, def: 0, hit: 0, cd: 0 };
  return {
    id: nextId++, side, cls, x, y,
    name: side === 'player' ? def.hero : def.name,
    title: def.name,
    maxHp: def.hp + b.hp, hp: def.hp + b.hp,
    atk: def.atk + b.atk, def: def.def + b.def, mov: def.mov + b.mov,
    rng: def.rng.slice(), hit: def.hit + b.hit, crit: def.crit + b.crit,
    ability: def.ability || (def.boss ? { id: 'slam', name: 'Slam', cd: 3, text: 'Smash every adjacent hero.' } : null),
    cdLeft: 0, moved: false, acted: false, alive: true,
    burn: 0, smoke: 0, score: def.score || 0, boss: !!def.boss, burns: !!def.burns,
  };
}

export function startBattle(campaign, rng) {
  const mission = MISSIONS[campaign.missionIndex];
  const units = [];
  campaign.squad.forEach((member, i) => {
    const [x, y] = mission.squad[i];
    const unit = makeUnit('player', member.cls, CLASSES[member.cls], x, y, campaign.bonus);
    unit.hp = Math.max(1, Math.min(unit.maxHp, member.hp));
    if (member.injured) unit.hp = Math.max(1, Math.floor(unit.maxHp / 2));
    units.push(unit);
  });
  for (const [cls, x, y] of mission.foes) units.push(makeUnit('enemy', cls, FOES[cls], x, y, null));
  return {
    mission, missionIndex: campaign.missionIndex, grid: mission.grid,
    units, turn: 1, phase: 'player', over: null, rng,
    log: [`${mission.name} — ${mission.objective}`],
    kills: 0, scoreGained: 0,
  };
}

export const terrainAt = (battle, x, y) => TERRAIN[battle.grid[y][x]];
export const unitAt = (battle, x, y) => battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (battle, side) => battle.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs. Foes block the path; allies may be passed but not stood on.
export function reachable(battle, unit) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const node = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = node.x + dx, y = node.y + dy;
      if (!inBounds(x, y)) continue;
      const cost = node.cost + terrainAt(battle, x, y).cost;
      if (cost > unit.mov) continue;
      const occupant = unitAt(battle, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const entry = { x, y, cost, path: [...node.path, { x, y }] };
      best.set(k, entry);
      queue.push(entry);
    }
  }
  for (const [k, entry] of best) {
    const occupant = unitAt(battle, entry.x, entry.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Ruins block shots. Sampled along the line between tile centres.
export function hasLineOfSight(battle, from, to) {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(from.x + ((to.x - from.x) * i) / steps);
    const y = Math.round(from.y + ((to.y - from.y) * i) / steps);
    if ((x === from.x && y === from.y) || (x === to.x && y === to.y)) continue;
    if (battle.grid[y][x] === '#') return false;
  }
  return true;
}

export function effectiveRange(battle, unit, x = unit.x, y = unit.y) {
  let [lo, hi] = unit.rng;
  if (unit.cls === 'archer' && battle.grid[y][x] === 'h') hi += 1;
  return [lo, hi];
}

export function canAttackFrom(battle, unit, x, y, target) {
  const d = Math.abs(target.x - x) + Math.abs(target.y - y);
  const [lo, hi] = effectiveRange(battle, unit, x, y);
  if (d < lo || d > hi) return false;
  if (hi > 1 && !hasLineOfSight(battle, { x, y }, target)) return false;
  return true;
}

export function targetsFrom(battle, unit, x, y) {
  return living(battle, unit.side === 'player' ? 'enemy' : 'player')
    .filter((t) => canAttackFrom(battle, unit, x, y, t));
}

// Every tile the unit could threaten after moving — the red overlay.
export function threatTiles(battle, unit) {
  const tiles = new Set();
  const spots = unit.moved ? [{ x: unit.x, y: unit.y }] : [...reachable(battle, unit).values()];
  const [, hi] = effectiveRange(battle, unit);
  for (const spot of spots) {
    for (let x = Math.max(0, spot.x - hi - 1); x <= Math.min(MAP_W - 1, spot.x + hi + 1); x++) {
      for (let y = Math.max(0, spot.y - hi - 1); y <= Math.min(MAP_H - 1, spot.y + hi + 1); y++) {
        const ghost = { x, y };
        if (canAttackFrom(battle, unit, spot.x, spot.y, ghost)) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

function hitChance(battle, attacker, defender, fromX, fromY) {
  const notes = [];
  let hit = attacker.hit;
  if (battle.grid[fromY][fromX] === 'h') { hit += 10; notes.push('High ground +10'); }
  const cover = terrainAt(battle, defender.x, defender.y).cover;
  if (cover) { hit -= cover; notes.push(`${terrainAt(battle, defender.x, defender.y).name} cover -${cover}`); }
  if (defender.smoke > 0) { hit -= 40; notes.push('Smoke -40'); }
  return { hit: Math.max(5, Math.min(100, hit)), notes };
}

function damageRange(battle, attacker, defender, mult) {
  const notes = [];
  let m = mult;
  if (attacker.cls === 'scout' && living(battle, attacker.side).some(
    (ally) => ally !== attacker && dist(ally, defender) === 1)) {
    m *= 1.5;
    notes.push('Flanked +50%');
  }
  let base = Math.max(1, attacker.atk - defender.def) * m;
  const guarded = living(battle, defender.side).some(
    (ally) => ally !== defender && ally.cls === 'knight' && dist(ally, defender) === 1);
  if (guarded) { base = Math.max(1, base - 2); notes.push('Bulwark -2'); }
  return { lo: Math.max(1, Math.round(base * 0.85)), hi: Math.max(1, Math.round(base * 1.15)), notes };
}

export function forecast(battle, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const { hit, notes } = hitChance(battle, attacker, defender, fromX, fromY);
  const dmg = damageRange(battle, attacker, defender, 1);
  let counter = null;
  if (canAttackFrom(battle, defender, defender.x, defender.y, { x: fromX, y: fromY })) {
    const cHit = hitChance(battle, defender, { ...attacker, x: fromX, y: fromY }, defender.x, defender.y);
    const cDmg = damageRange(battle, defender, attacker, 0.7);
    counter = { hit: cHit.hit, lo: cDmg.lo, hi: cDmg.hi };
  }
  return {
    hit, lo: dmg.lo, hi: dmg.hi, crit: attacker.crit,
    kills: dmg.lo >= defender.hp, counter,
    notes: [...notes, ...dmg.notes],
  };
}

function strike(battle, attacker, defender, mult, events, kind) {
  const rng = battle.rng;
  const { hit, notes } = hitChance(battle, attacker, defender, attacker.x, attacker.y);
  const dmg = damageRange(battle, attacker, defender, mult);
  if (!rng.chance(hit)) {
    events.push({ type: kind, unit: attacker, target: defender, hit: false, dmg: 0, notes });
    battle.log.push(`${attacker.name} misses ${defender.name}${notes.length ? ' (' + notes.join(', ') + ')' : ''}.`);
    return false;
  }
  const crit = rng.chance(attacker.crit);
  let amount = rng.int(dmg.lo, dmg.hi);
  if (crit) amount = Math.round(amount * 1.5);
  defender.hp -= amount;
  const killed = defender.hp <= 0;
  events.push({ type: kind, unit: attacker, target: defender, hit: true, crit, dmg: amount, killed, notes: [...notes, ...dmg.notes] });
  battle.log.push(`${attacker.name} hits ${defender.name} for ${amount}${crit ? ' — CRITICAL' : ''}${killed ? ' and fells them' : ''}.`);
  if ((attacker.cls === 'mage' || attacker.burns) && !killed) defender.burn = Math.max(defender.burn, 2);
  if (killed) killUnit(battle, defender, events);
  return true;
}

function killUnit(battle, unit, events) {
  unit.alive = false;
  unit.hp = 0;
  events.push({ type: 'death', unit });
  if (unit.side === 'enemy') {
    battle.kills += 1;
    battle.scoreGained += unit.score;
  }
  checkEnd(battle);
}

export function doMove(battle, unit, path) {
  const events = [{ type: 'move', unit, path }];
  const end = path[path.length - 1];
  unit.x = end.x;
  unit.y = end.y;
  unit.moved = true;
  return events;
}

export function doAttack(battle, attacker, defender) {
  const events = [];
  attacker.acted = true;
  attacker.moved = true;
  strike(battle, attacker, defender, 1, events, 'attack');
  if (defender.alive && !battle.over &&
      canAttackFrom(battle, defender, defender.x, defender.y, attacker)) {
    strike(battle, defender, attacker, 0.7, events, 'counter');
  }
  checkEnd(battle);
  return events;
}

// Tiles an ability may be aimed at (empty for self/adjacent abilities).
export function abilityTiles(battle, unit) {
  if (!unit.ability) return [];
  const tiles = [];
  const id = unit.ability.id;
  const range = id === 'volley' ? [2, 4] : id === 'fireball' ? [1, 3] : id === 'mend' ? [0, 3] : null;
  if (!range) return tiles;
  for (let x = 0; x < MAP_W; x++) {
    for (let y = 0; y < MAP_H; y++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d < range[0] || d > range[1]) continue;
      if (!hasLineOfSight(battle, unit, { x, y })) continue;
      if (id === 'mend') {
        const ally = unitAt(battle, x, y);
        if (!ally || ally.side !== unit.side || ally.hp >= ally.maxHp) continue;
      }
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function abilityArea(battle, unit, tile) {
  const id = unit.ability.id;
  if (id === 'volley' || id === 'fireball') {
    const area = [];
    for (let x = tile.x - 1; x <= tile.x + 1; x++) {
      for (let y = tile.y - 1; y <= tile.y + 1; y++) {
        if (inBounds(x, y)) area.push({ x, y });
      }
    }
    return area;
  }
  if (id === 'cleave' || id === 'slam') {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: unit.x + dx, y: unit.y + dy }))
      .filter((t) => inBounds(t.x, t.y));
  }
  return [tile];
}

export function doAbility(battle, unit, tile, bonusCd = 0) {
  const events = [{ type: 'ability', unit, id: unit.ability.id, tile }];
  unit.acted = true;
  unit.moved = true;
  unit.cdLeft = Math.max(1, unit.ability.cd + bonusCd);
  const foeSide = unit.side === 'player' ? 'enemy' : 'player';
  const id = unit.ability.id;
  if (id === 'cleave' || id === 'slam') {
    battle.log.push(`${unit.name} unleashes ${unit.ability.name}!`);
    for (const t of abilityArea(battle, unit, tile)) {
      const target = unitAt(battle, t.x, t.y);
      if (target && target.side === foeSide) strike(battle, unit, target, 0.8, events, 'attack');
      if (battle.over) break;
    }
  } else if (id === 'volley' || id === 'fireball') {
    battle.log.push(`${unit.name} calls down ${unit.ability.name}!`);
    const mult = id === 'volley' ? 0.65 : 1;
    for (const t of abilityArea(battle, unit, tile)) {
      const target = unitAt(battle, t.x, t.y);
      if (target && target.side === foeSide) strike(battle, unit, target, mult, events, 'attack');
      if (battle.over) break;
    }
  } else if (id === 'mend') {
    const ally = unitAt(battle, tile.x, tile.y);
    if (ally) {
      const amount = Math.min(13, ally.maxHp - ally.hp);
      ally.hp += amount;
      events.push({ type: 'heal', unit, target: ally, amount });
      battle.log.push(`${unit.name} mends ${ally.name} for ${amount}.`);
    }
  } else if (id === 'smoke') {
    for (const ally of living(battle, unit.side)) {
      if (dist(ally, unit) <= 1) ally.smoke = 1;
    }
    battle.log.push(`${unit.name} vanishes into smoke — allies are hard to hit.`);
  }
  checkEnd(battle);
  return events;
}

export function checkEnd(battle) {
  if (battle.over) return battle.over;
  if (living(battle, 'enemy').length === 0) battle.over = 'victory';
  else if (living(battle, 'player').length === 0) battle.over = 'defeat';
  return battle.over;
}

// Phase-start upkeep for one side: burn ticks, village and grace healing, cooldowns.
export function beginPhase(battle, side) {
  const events = [];
  battle.phase = side;
  if (side === 'player') battle.turn += 0; // turn increments when the enemy phase ends
  for (const unit of living(battle, side)) {
    unit.moved = false;
    unit.acted = false;
    if (unit.cdLeft > 0) unit.cdLeft -= 1;
    if (unit.smoke > 0) unit.smoke -= 1;
    if (unit.burn > 0) {
      unit.burn -= 1;
      unit.hp -= 3;
      events.push({ type: 'burn', unit, dmg: 3, killed: unit.hp <= 0 });
      battle.log.push(`${unit.name} burns for 3.`);
      if (unit.hp <= 0) { killUnit(battle, unit, events); continue; }
    }
    let heal = 0;
    if (battle.grid[unit.y][unit.x] === 'v') heal += 3;
    if (living(battle, side).some((a) => a !== unit && a.cls === 'cleric' && dist(a, unit) === 1)) heal += 2;
    if (heal && unit.hp < unit.maxHp) {
      const amount = Math.min(heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      events.push({ type: 'heal', unit, target: unit, amount });
    }
  }
  checkEnd(battle);
  return events;
}

export function finishBattle(campaign, battle) {
  const victory = battle.over === 'victory';
  let gained = battle.scoreGained;
  if (victory) {
    gained += 250 + Math.max(0, 240 - battle.turn * 20);
    gained += living(battle, 'player').length * 25;
  }
  campaign.score += gained;
  campaign.kills += battle.kills;
  campaign.squad.forEach((member, i) => {
    const unit = battle.units[i];
    member.hp = unit.alive ? unit.hp : 1;
    member.injured = !unit.alive;
    member.maxHp = CLASSES[member.cls].hp;
  });
  return { victory, gained };
}
