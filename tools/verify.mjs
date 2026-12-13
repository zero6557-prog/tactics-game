// verify.mjs — plays full campaigns headlessly (AI vs AI) to prove there are
// no soft-locks and the campaign is winnable but not trivial.
// Run: node tools/verify.mjs [seeds]

import { makeRng } from '../game/src/rng.js';
import { newCampaign, startBattle, finishBattle } from '../game/src/battle.js';
import { playBattleToEnd } from '../game/src/autopilot.js';
import { MISSIONS, BOONS } from '../game/src/maps.js';

const seeds = Number(process.argv[2] || 8);
let campaignsWon = 0;
const missionWins = MISSIONS.map(() => 0);
const missionPlays = MISSIONS.map(() => 0);

for (let seed = 1; seed <= seeds; seed++) {
  const campaign = newCampaign(seed * 7919);
  const rng = makeRng(seed * 104729);
  let result = 'won';
  for (let m = 0; m < MISSIONS.length; m++) {
    campaign.missionIndex = m;
    const battle = startBattle(campaign, rng);
    const { outcome, rounds } = playBattleToEnd(battle, campaign.bonus.cd);
    missionPlays[m] += 1;
    if (outcome === 'victory') missionWins[m] += 1;
    const { gained } = finishBattle(campaign, battle);
    console.log(
      `seed ${seed} mission ${m + 1} ${MISSIONS[m].name}: ${outcome} in ${rounds} rounds, ` +
      `heroes standing ${battle.units.filter((u) => u.side === 'player' && u.alive).length}/5, +${gained} score`);
    if (outcome !== 'victory') { result = `fell at mission ${m + 1}`; break; }
    if (m < MISSIONS.length - 1) {
      const boon = rng.pick(BOONS);
      boon.apply(campaign);
      campaign.boons.push(boon.id);
    }
  }
  if (result === 'won') campaignsWon += 1;
  console.log(`seed ${seed}: campaign ${result}, final score ${campaign.score}, kills ${campaign.kills}\n`);
}

console.log(`campaigns won: ${campaignsWon}/${seeds}`);
MISSIONS.forEach((mission, i) => {
  console.log(`  ${mission.name}: ${missionWins[i]}/${missionPlays[i]} won`);
});
