// ai.js — one brain for both armies: it weighs every reachable tile, every shot,
// every ability, the counterattack it would eat, and the danger of standing there.

import {
  reachable, targetsFrom, forecast, dist, unitAt, living, abilityArea, key,
} from './battle.js';
import { MAP_W, MAP_H } from './maps.js';

const PRIORITY = { mage: 9, cleric: 9, archer: 7, scout: 5, knight: 2, acolyte: 8, skeleton: 6, ogre: 4 };

function terrainScore(battle, unit, x, y) {
  const t = battle.grid[y][x];
  if (t === 'f') return 4.5;
  if (t === 'v') return 5;
  if (t === 'h') return unit.rng[1] > 1 ? 6 : 3.5;
  return 0;
}

// How much pain could the other side deal to a unit standing on (x, y) next turn?
function exposure(battle, unit, x, y) {
  let threat = 0;
  for (const foe of living(battle, unit.side === 'player' ? 'enemy' : 'player')) {
    const reach = foe.mov + foe.rng[1];
    if (Math.abs(foe.x - x) + Math.abs(foe.y - y) <= reach) {
      threat += Math.max(1, foe.atk - unit.def) * 0.32;
    }
  }
  const frailty = unit.hp <= unit.maxHp * 0.4 ? 1.6 : 1;
  return threat * frailty;
}

function shotScore(battle, unit, tile, target) {
  const f = forecast(battle, unit, target, tile.x, tile.y);
  const avg = (f.lo + f.hi) / 2;
  let score = 6 + (f.hit / 100) * avg * 1.15;
  if (f.lo >= target.hp) score += 45;
  else if (avg >= target.hp) score += 26;
  score += (1 - target.hp / target.maxHp) * 9 + (PRIORITY[target.cls] || 3);
  if (unit.cls === 'scout' && f.notes.some((n) => n.includes('Flanked'))) score += 5;
  if (f.counter && target.hp > avg) {
    const counterAvg = (f.counter.lo + f.counter.hi) / 2;
    score -= (f.counter.hit / 100) * counterAvg * 0.75;
    if (counterAvg >= unit.hp) score -= 42;
  }
  return score;
}

function abilityOptions(battle, unit, spots) {
  const options = [];
  if (!unit.ability || unit.cdLeft > 0) return options;
  const id = unit.ability.id;
  const foeSide = unit.side === 'player' ? 'enemy' : 'player';
  if (id === 'cleave' || id === 'slam') {
    for (const spot of spots) {
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => unitAt(battle, spot.x + dx, spot.y + dy))
        .filter((t) => t && t.side === foeSide);
      if (!around.length) continue;
      let score = 4 + around.reduce((sum, t) => sum + Math.min(t.hp, unit.atk * 0.8), 0) * 1.1;
      if (around.some((t) => unit.atk * 0.8 >= t.hp)) score += 24;
      if (around.length === 1 && unit.atk * 0.8 < around[0].hp) score -= 7; // save it for a crowd
      options.push({ kind: 'ability', path: spot.path, tile: { x: spot.x, y: spot.y }, score });
    }
  } else if (id === 'fireball' || id === 'volley') {
    const [lo, hi] = id === 'volley' ? [2, 4] : [1, 3];
    const mult = id === 'volley' ? 0.65 : 1;
    for (const spot of spots) {
      for (let x = 0; x < MAP_W; x++) {
        for (let y = 0; y < MAP_H; y++) {
          const d = Math.abs(x - spot.x) + Math.abs(y - spot.y);
          if (d < lo || d > hi) continue;
          const caught = abilityArea(battle, unit, { x, y })
            .map((t) => unitAt(battle, t.x, t.y))
            .filter((t) => t && t.side === foeSide);
          if (!caught.length) continue;
          let score = 3 + caught.reduce(
            (sum, t) => sum + Math.min(t.hp, Math.max(1, unit.atk - t.def) * mult) * 1.05, 0);
          score += caught.filter((t) => Math.max(1, unit.atk - t.def) * mult >= t.hp).length * 22;
          if (caught.length === 1 && score < 26) score -= 9; // hold the big spell
          options.push({ kind: 'ability', path: spot.path, tile: { x, y }, score });
        }
      }
    }
  } else if (id === 'mend') {
    for (const spot of spots) {
      for (const ally of living(battle, unit.side)) {
        if (ally.hp >= ally.maxHp * 0.75) continue;
        if (Math.abs(ally.x - spot.x) + Math.abs(ally.y - spot.y) > 3) continue;
        const missing = ally.maxHp - ally.hp;
        const score = 10 + Math.min(13, missing) * 1.2 + (ally.hp <= ally.maxHp * 0.35 ? 18 : 0);
        options.push({ kind: 'ability', path: spot.path, tile: { x: ally.x, y: ally.y }, score });
      }
    }
  } else if (id === 'smoke') {
    for (const spot of spots) {
      const covered = living(battle, unit.side)
        .filter((a) => Math.abs(a.x - spot.x) + Math.abs(a.y - spot.y) <= 1).length;
      const danger = exposure(battle, unit, spot.x, spot.y);
      if (covered >= 2 && danger > 3) {
        options.push({ kind: 'ability', path: spot.path, tile: { x: spot.x, y: spot.y }, score: 8 + danger });
      }
    }
  }
  return options;
}

// The best thing this unit can do with its turn: { kind, path, target?, tile?, score }.
export function chooseAction(battle, unit) {
  const spots = [...reachable(battle, unit).values()];
  const foes = living(battle, unit.side === 'player' ? 'enemy' : 'player');
  let best = null;
  const consider = (option) => { if (!best || option.score > best.score) best = option; };

  for (const spot of spots) {
    const ground = terrainScore(battle, unit, spot.x, spot.y) - exposure(battle, unit, spot.x, spot.y);
    for (const target of targetsFrom(battle, unit, spot.x, spot.y)) {
      consider({
        kind: 'attack', path: spot.path, target,
        score: shotScore(battle, unit, spot, target) + ground * 0.55,
      });
    }
    // Moving without attacking: close on the nearest foe, keep formation, use cover.
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - spot.x) + Math.abs(f.y - spot.y)));
    let moveScore = ground - nearest * 1.7;
    if (unit.rng[1] > 1 && nearest <= 1) moveScore -= 6; // archers dislike company
    if (unit.cls === 'cleric') {
      const hurt = living(battle, unit.side).filter((a) => a.hp < a.maxHp * 0.7);
      if (hurt.length) {
        moveScore -= Math.min(...hurt.map((a) => Math.abs(a.x - spot.x) + Math.abs(a.y - spot.y))) * 1.2;
      }
    }
    consider({ kind: 'wait', path: spot.path, score: moveScore });
  }
  for (const option of abilityOptions(battle, unit, spots)) {
    const end = option.path[option.path.length - 1];
    option.score += (terrainScore(battle, unit, end.x, end.y) - exposure(battle, unit, end.x, end.y)) * 0.55;
    consider(option);
  }
  return best;
}

// Enemy phase order: wolves and goblins dart first, the ogre lumbers last.
export function phaseOrder(battle, side) {
  return living(battle, side).slice().sort((a, b) => {
    if (a.boss !== b.boss) return a.boss ? 1 : -1;
    return b.mov - a.mov;
  });
}

export { key };
