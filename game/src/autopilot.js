// autopilot.js — plays a whole battle with the AI brain on both sides.
// Used by the demo mode (?demo=1) and by the headless verifier in tools/.

import { beginPhase, doMove, doAttack, doAbility, living, checkEnd } from './battle.js';
import { chooseAction, phaseOrder } from './ai.js';

// One unit's full turn. Returns the events for the animator (or [] headlessly).
export function takeAiTurn(battle, unit, bonusCd = 0) {
  if (!unit.alive || battle.over) return [];
  const action = chooseAction(battle, unit);
  const events = [];
  if (action.path.length > 1) events.push(...doMove(battle, unit, action.path));
  else unit.moved = true;
  if (action.kind === 'attack' && action.target.alive) {
    events.push(...doAttack(battle, unit, action.target));
  } else if (action.kind === 'ability') {
    events.push(...doAbility(battle, unit, action.tile, bonusCd));
  } else {
    unit.acted = true;
  }
  return events;
}

// A full round: player phase then enemy phase, both by AI. Returns all events.
export function playAiRound(battle, bonusCd = 0) {
  const events = [];
  events.push(...beginPhase(battle, 'player'));
  for (const unit of phaseOrder(battle, 'player')) {
    if (battle.over) break;
    events.push(...takeAiTurn(battle, unit, bonusCd));
  }
  if (!battle.over) {
    events.push(...beginPhase(battle, 'enemy'));
    for (const unit of phaseOrder(battle, 'enemy')) {
      if (battle.over) break;
      events.push(...takeAiTurn(battle, unit, bonusCd));
    }
    battle.turn += 1;
  }
  checkEnd(battle);
  return events;
}

// Plays to the end (with a hard round cap so a stalemate can never hang the game).
export function playBattleToEnd(battle, bonusCd = 0, maxRounds = 60) {
  let rounds = 0;
  while (!battle.over && rounds < maxRounds) {
    playAiRound(battle, bonusCd);
    rounds += 1;
  }
  if (!battle.over) battle.over = living(battle, 'player').length >= living(battle, 'enemy').length ? 'victory' : 'defeat';
  return { outcome: battle.over, rounds };
}
