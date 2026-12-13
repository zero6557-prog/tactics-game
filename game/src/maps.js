// maps.js — the six-mission campaign: hand-drawn 12x8 battlefields, spawns, and camp boons.
// Legend: . plain  r road  f forest  h hill  w river  b bridge  # ruins  v village

export const MAP_W = 12;
export const MAP_H = 8;

export const MISSIONS = [
  {
    name: 'The Ashen Ford',
    objective: 'Rout every foe east of the river.',
    story: [
      'The banner burned at Cinder Keep, and its ashes blew',
      'west across the ford. Goblin raiders hold the far bank,',
      'picking through what the fire left. Take the bridge back.',
    ],
    grid: [
      '....f..w..f.',
      '..f....w....',
      '....f..w.f..',
      '.f..rrrbb...',
      '....rrrbb.f.',
      '..h....w....',
      '....f..w..h.',
      '.f.....w.f..',
    ],
    squad: [[2, 3], [1, 2], [1, 5], [2, 4], [3, 6]],
    foes: [
      ['goblin', 9, 1], ['wolf', 10, 2], ['goblin', 9, 4],
      ['wolf', 10, 5], ['goblin', 9, 6],
    ],
  },
  {
    name: 'Thornwood Ambush',
    objective: 'Survive the ambush. Rout them all.',
    story: [
      'Thornwood swallows the road and the light with it.',
      'Something in the trees has been waiting for you,',
      'and the dead here learned to shoot long ago.',
    ],
    grid: [
      '.ff...ff..f.',
      '..f.f....f..',
      '.f..rr..f.f.',
      '....rr......',
      '.f..rr..ff..',
      '..f.rr.f....',
      '.ff.rr...f..',
      '....rr..f.f.',
    ],
    squad: [[4, 3], [4, 4], [3, 4], [3, 3], [5, 4]],
    foes: [
      ['goblin', 1, 1], ['goblin', 10, 1], ['skeleton', 2, 6],
      ['skeleton', 9, 6], ['goblin', 6, 0], ['goblin', 6, 7],
      ['wolf', 10, 4],
    ],
  },
  {
    name: 'Hill of Banners',
    objective: 'Take the hill. Break the orc line.',
    story: [
      'Orcs have planted their own rags on the old muster hill,',
      'and a cinder acolyte blesses them from the crest.',
      'High ground wins battles. Go and prove it.',
    ],
    grid: [
      '....f.......',
      '..f...hh..f.',
      '.....hhhh...',
      '.f..hhhh..f.',
      '....hhhh....',
      '..f..hh...f.',
      '......f.....',
      '.h....f...h.',
    ],
    squad: [[1, 3], [0, 2], [0, 5], [1, 4], [2, 6]],
    foes: [
      ['orc', 7, 2], ['orc', 7, 5], ['acolyte', 9, 3],
      ['goblin', 9, 1], ['goblin', 9, 6], ['wolf', 10, 4], ['goblin', 8, 6],
    ],
  },
  {
    name: 'The Drowned Chapel',
    objective: 'Silence the acolytes. Rout the chapel guard.',
    story: [
      'The river took the chapel a century ago, but its bell',
      'still tolls under the water on windless nights.',
      'The cinder cult came to listen. End the service.',
    ],
    grid: [
      '..w..##..w..',
      '.ww..#...ww.',
      '..w......w..',
      '....f..f....',
      '.#..f..f..#.',
      '....w..w....',
      '..ww....ww..',
      '...w.ff.w...',
    ],
    squad: [[5, 7], [4, 7], [6, 7], [5, 6], [3, 6]],
    foes: [
      ['acolyte', 5, 1], ['acolyte', 7, 2], ['skeleton', 3, 2],
      ['skeleton', 8, 4], ['orc', 6, 3], ['goblin', 2, 4],
    ],
  },
  {
    name: 'Night of Wolves',
    objective: 'The pack is coming. Hold together, rout them.',
    story: [
      'No moon, no road, only eyes at the edge of the firelight.',
      'Ash wolves hunt in a ring and take the straggler first.',
      'Stay close. Let the knight be the wall.',
    ],
    grid: [
      '.f....f...f.',
      '....h.......',
      '..f.....f...',
      '.....vv.....',
      '.....vv..f..',
      '..f.........',
      '.......h....',
      '.f....f...f.',
    ],
    squad: [[5, 3], [4, 3], [4, 4], [5, 4], [6, 4]],
    foes: [
      ['wolf', 0, 0], ['wolf', 11, 0], ['wolf', 0, 7], ['wolf', 11, 7],
      ['wolf', 11, 3], ['wolf', 0, 4], ['goblin', 6, 0], ['goblin', 6, 7],
    ],
  },
  {
    name: 'The Cinder Keep',
    objective: 'Slay Ghor, the Cinder Ogre. Avenge the banner.',
    story: [
      'Here the banner burned, and here its ashes settled',
      'into the shape of an ogre who wears a standard-pole',
      'for a toothpick. Raise a new banner over his bones.',
    ],
    grid: [
      '..#......#..',
      '..#..vv..#..',
      '.....vv.....',
      '.f........f.',
      '.f...hh...f.',
      '.....hh.....',
      '..f......f..',
      '....f..f....',
    ],
    squad: [[5, 7], [4, 7], [6, 7], [5, 6], [3, 6]],
    foes: [
      ['ogre', 6, 2], ['orc', 4, 3], ['orc', 8, 3],
      ['acolyte', 6, 0], ['skeleton', 2, 1], ['skeleton', 9, 1],
    ],
  },
];

// Camp boons: pick one of three between missions. apply() mutates the campaign.
export const BOONS = [
  { id: 'banner', name: 'War Banner', icon: 'flag', text: 'Every hero gains +1 Attack, for good.',
    apply: (c) => { c.bonus.atk += 1; } },
  { id: 'rations', name: 'Iron Rations', icon: 'bread', text: 'Every hero gains +4 max HP and heals 6.',
    apply: (c) => { c.bonus.hp += 4; c.squad.forEach((s) => { s.hp = Math.min(s.maxHp + 4, s.hp + 6); }); } },
  { id: 'medic', name: 'Field Medic', icon: 'cross', text: 'The squad heals fully; injuries are forgotten.',
    apply: (c) => { c.squad.forEach((s) => { s.hp = s.maxHp + c.bonus.hp; s.injured = false; }); } },
  { id: 'boots', name: 'Swift Boots', icon: 'boot', text: 'Every hero gains +1 Move, for good.',
    apply: (c) => { c.bonus.mov += 1; } },
  { id: 'charm', name: 'Lucky Charm', icon: 'clover', text: 'Every hero gains +10% critical chance.',
    apply: (c) => { c.bonus.crit += 10; } },
  { id: 'mail', name: 'Riveted Mail', icon: 'shield', text: 'Every hero gains +1 Defence, for good.',
    apply: (c) => { c.bonus.def += 1; } },
  { id: 'whetstone', name: 'Whetstone', icon: 'sword', text: 'Every hero gains +8% hit chance.',
    apply: (c) => { c.bonus.hit += 8; } },
  { id: 'tonic', name: 'Ember Tonic', icon: 'flask', text: 'Abilities recharge 1 turn faster.',
    apply: (c) => { c.bonus.cd = Math.max(0, c.bonus.cd - 1); } },
];

export const HERO_ORDER = ['knight', 'archer', 'mage', 'cleric', 'scout'];
