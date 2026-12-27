// All balance numbers live here. Owned by the lead: propose changes, don't edit.
export const HERO = {
  hp: 100, speed: 6.2, r: 0.5,
  atkRange: 2.7, atkPeriod: 0.42, dmg: 10, heavyMul: 2, // every 3rd hit is heavy
  iframes: 0.45, respawn: 2.2, regenDelay: 5, regen: 3, regenHearth: 9,
  magnet: 3.4, dmgPerLand: 0.07, hpPerLand: 6, mineDmg: 10, dodgeHeal: 7,
  deathLoss: 0.15, // share of carried embers lost on death
};

export const ENEMY = {
  shade:   { hp: 20, speed: 3.0, dmg: 8,  r: 0.45, ember: 1 },
  spitter: { hp: 26, speed: 2.4, dmg: 9,  r: 0.5,  ember: 2 },
  charger: { hp: 34, speed: 2.8, dmg: 14, r: 0.55, ember: 2 },
  brute:   { hp: 95, speed: 1.9, dmg: 20, r: 0.9,  ember: 5 },
  raider:  { hp: 42, speed: 2.7, dmg: 10, r: 0.55, ember: 2 }, // walks to beacons and snuffs them
};
export const ELITE = { hpMul: 3.2, dmgMul: 1.3, rMul: 1.45, emberMul: 6 };
export const HP_PER_LAND = 0.13;   // enemy hp multiplier per owned land
export const DMG_PER_LAND = 0.08;  // enemy damage multiplier per owned land
export const MAX_ENEMIES = 40;

// index = number of lands already claimed. [embers, ore]
export const COST = [
  [10, 0], [36, 9], [75, 18], [105, 27], [135, 36], [165, 45], [195, 54], [220, 62], [245, 70], [275, 80],
];
export const THRONE_NEEDS = 8; // lands claimed before the last one is offered

// Spawn pressure by owned lands: target number of living enemies, seconds between spawns.
export const PRESSURE = [
  { alive: 3, every: 1.5 }, { alive: 5, every: 1.5 }, { alive: 6, every: 1.4 },
  { alive: 8, every: 1.3 }, { alive: 9, every: 1.2 }, { alive: 11, every: 1.1 },
  { alive: 12, every: 1.0 }, { alive: 14, every: 0.95 }, { alive: 15, every: 0.9 },
  { alive: 17, every: 0.85 }, { alive: 18, every: 0.8 },
];

export const ORE = { hp: 60, yield: 3, respawn: 16 }; // ~2-3 s per rock
export const BEACON = { hp: 120, relight: 2.5 };
export const BOSS = { hp: 3900, r: 1.7, speed: 2.6, phase2At: 0.5, allyDmgMul: 0.15,
  mercy: 0.13, mercyMax: 0.5 } // every fall in the fight takes this share off his damage;
export const DROPS = { chance: 0.001, eliteChance: 0.12, pityKills: 280 }; // shiny / void
