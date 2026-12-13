// classes.js — the five heroes of the Ashen Banner and the foes they face.
// Stats: hp, atk, def, mov (tiles per turn), rng [min,max] attack distance,
// hit (base %), crit (base %). Every hero has one active ability and one passive.

export const CLASSES = {
  knight: {
    name: 'Knight', hero: 'Ser Bram', hp: 32, atk: 9, def: 4, mov: 4, rng: [1, 1], hit: 92, crit: 5,
    color: '#b8c4d4', trim: '#3f6fb5', skin: '#e8b48c',
    ability: { id: 'cleave', name: 'Cleave', cd: 3, text: 'Strike every adjacent foe for 80% damage.' },
    passive: 'Bulwark: adjacent allies take 2 less damage.',
    blurb: 'A wall with a sword. Holds the bridge so others do not have to.',
  },
  archer: {
    name: 'Archer', hero: 'Wren', hp: 21, atk: 8, def: 1, mov: 5, rng: [2, 4], hit: 96, crit: 18,
    color: '#7fae5a', trim: '#2e5d33', skin: '#f0c8a0',
    ability: { id: 'volley', name: 'Volley', cd: 3, text: 'Rain arrows on a 3x3 area at range 2-4 for 65% damage.' },
    passive: 'Deadeye: +1 range and +10 hit from a hill.',
    blurb: 'Counts the wind, the range, and your remaining heartbeats.',
  },
  mage: {
    name: 'Mage', hero: 'Odile', hp: 19, atk: 11, def: 0, mov: 4, rng: [1, 3], hit: 87, crit: 10,
    color: '#8a5fc0', trim: '#4b2a73', skin: '#e5b8d8',
    ability: { id: 'fireball', name: 'Fireball', cd: 4, text: 'Hurl fire into a 3x3 area at range 1-3 for full damage.' },
    passive: 'Ember: her hits set foes burning, 3 damage for 2 turns.',
    blurb: 'The banner burned once. She keeps the ashes in her sleeve.',
  },
  cleric: {
    name: 'Cleric', hero: 'Sister Mabel', hp: 23, atk: 6, def: 2, mov: 4, rng: [1, 2], hit: 90, crit: 5,
    color: '#e8e0c8', trim: '#c9a227', skin: '#d99e73',
    ability: { id: 'mend', name: 'Mend', cd: 2, text: 'Restore 13 HP to an ally within range 3.' },
    passive: 'Grace: adjacent allies recover 2 HP each turn.',
    blurb: 'Prays with one hand and swings a mace with the other.',
  },
  scout: {
    name: 'Scout', hero: 'Pip', hp: 22, atk: 7, def: 1, mov: 7, rng: [1, 1], hit: 96, crit: 22,
    color: '#c96f3f', trim: '#6e3a1e', skin: '#f2d0ac',
    ability: { id: 'smoke', name: 'Smoke Bomb', cd: 3, text: 'Pip and adjacent allies gain +40 evasion for a turn.' },
    passive: 'Flanker: +50% damage when an ally also threatens the target.',
    blurb: 'Seventeen, fearless, and always somehow behind you.',
  },
};

export const FOES = {
  goblin: {
    name: 'Goblin', hp: 14, atk: 6, def: 0, mov: 6, rng: [1, 1], hit: 86, crit: 8,
    color: '#6fae4e', trim: '#33511f', skin: '#8fce62', score: 40,
    blurb: 'Quick, spiteful, and allergic to standing still.',
  },
  wolf: {
    name: 'Ash Wolf', hp: 16, atk: 7, def: 0, mov: 8, rng: [1, 1], hit: 90, crit: 12,
    color: '#5a5f6e', trim: '#2c2f38', skin: '#7d8494', score: 50,
    blurb: 'It hunts by the smell of campfire smoke.',
  },
  orc: {
    name: 'Orc Mauler', hp: 27, atk: 9, def: 2, mov: 4, rng: [1, 1], hit: 86, crit: 8,
    color: '#4e7d46', trim: '#243d20', skin: '#63995a', score: 80,
    blurb: 'Every problem looks like a nail to an orc.',
  },
  acolyte: {
    name: 'Cinder Acolyte', hp: 17, atk: 9, def: 0, mov: 4, rng: [1, 3], hit: 86, crit: 10,
    color: '#7a3038', trim: '#3d1418', skin: '#c9a189', score: 90, burns: true,
    blurb: 'Serves the thing that burned the banner. Sets you alight.',
  },
  skeleton: {
    name: 'Bone Archer', hp: 15, atk: 7, def: 0, mov: 5, rng: [2, 3], hit: 90, crit: 10,
    color: '#d8d2c0', trim: '#5c5648', skin: '#efe9d8', score: 70,
    blurb: 'It has been aiming at you since before you were born.',
  },
  ogre: {
    name: 'Ghor, the Cinder Ogre', hp: 52, atk: 13, def: 3, mov: 4, rng: [1, 1], hit: 82, crit: 10,
    color: '#8a6a4a', trim: '#4a3620', skin: '#a8845e', score: 400, boss: true,
    blurb: 'He ate the old standard-bearer. Banner and all.',
  },
};

// Terrain: move cost to enter, cover (hit% penalty for attackers), and notes for the panel.
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, cover: 0, text: 'Open ground. No cover.' },
  r: { name: 'Road', cost: 1, cover: 0, text: 'A worn road. Fast and exposed.' },
  f: { name: 'Forest', cost: 2, cover: 25, text: 'Cover: attackers suffer -25 hit. Costs 2 to enter.' },
  h: { name: 'Hill', cost: 2, cover: 10, text: 'High ground: +10 hit, +1 range for bows. Costs 2.' },
  w: { name: 'River', cost: 99, cover: 0, text: 'Deep, cold, impassable.' },
  b: { name: 'Bridge', cost: 1, cover: 0, text: 'A narrow crossing. Hold it or lose it.' },
  '#': { name: 'Ruins', cost: 99, cover: 0, text: 'Broken walls. Impassable, blocks shots.' },
  v: { name: 'Village', cost: 1, cover: 20, text: 'Cover -20 hit, and restores 3 HP each turn.' },
};
