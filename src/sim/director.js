// Who comes when: ambient pressure, raids, the siege, the end. Persists G.flags.director {raids, wave}.
import { TAU, rand, range, pick, emit, on, after, novelty, ownedCount, dropLoot, killEnemy } from './core.js';
import { PRESSURE } from './balance.js';
import { spawnRing } from './enemies.js';
import { spawnBoss } from './boss.js';

const UNLOCK = { shade: 0, spitter: 2, charger: 3, brute: 5 };
const WEIGHT = { shade: 5, spitter: 2, charger: 2, brute: 1 };
const RAIDS = [{ lands: 4, n: 5 }, { lands: 7, n: 8 }];
// per wave: number of sides and three groups. s shade, r raider, p spitter, c charger, b brute, E random elite
const WAVES = [
  { sides: 1, groups: ['rrrssss', 'rrssss', 'rrrsss'] },
  { sides: 2, groups: ['rrccpp', 'rrrccp', 'rrccpp'] },
  { sides: 6, groups: ['ssrpcb', 'ssrpcb', 'Essrpc'] },
];
const CODE = { s: 'shade', r: 'raider', p: 'spitter', c: 'charger', b: 'brute' };
const GROUP_GAP = 14, WAVE_MAX = 55;

const living = (G) => G.enemies.filter((e) => !e.dead && !e.boss);
const unlocked = (n) => Object.keys(UNLOCK).filter((k) => n >= UNLOCK[k]);

export function init(G) {
  G.flags.director ||= { raids: 0, wave: 0 };
  const s = (G.dir = { spawnAt: G.t + 1.5, cycle: G.t, first: true, eliteAt: 0, raidAt: 0, siegeAt: 0, waveAt: 0, bossAt: 0, group: 0, groupAt: 0, waveStart: 0 });
  if (G.phase === 'siege') { G.flags.director.wave ||= 1; G.siege = { wave: G.flags.director.wave, waves: 3, left: 0, next: 3 }; s.waveAt = G.t + 3; }
  if (G.phase === 'boss') s.bossAt = G.t + 3;
  if (G.phase === 'won') after(G, 1, () => emit(G, 'won')); // reloaded after the victory: end screen again
  G.raid = null;
  on(G, 'bossDown', () => {
    G.phase = 'won';
    for (const e of living(G)) killEnemy(G, e, 'land');
    for (const p of G.projectiles) if (!p.friendly) p.dead = true;
    after(G, 3, () => emit(G, 'won'));
  });
}

function pickKind(G, n) {
  const kinds = unlocked(n), fresh = kinds.find((k) => !G.flags.seen?.['enemy:' + k]);
  if (fresh) return fresh; // a new kind shows up right away
  const list = living(G), cap = { brute: 1 + Math.floor(n / 4), spitter: 2 + Math.floor(n / 3) };
  const bag = kinds.filter((k) => !(list.filter((e) => e.kind === k).length >= cap[k])).flatMap((k) => Array(WEIGHT[k]).fill(k));
  return pick(G, bag);
}

function ambient(G, s) {
  const n = ownedCount(G), p = PRESSURE[Math.min(n, PRESSURE.length - 1)];
  const c = G.t - s.cycle, alive = living(G).length;
  if (c >= 40) {
    s.cycle = G.t;
    const ang = range(G, 0, TAU);
    for (let i = 3 + Math.floor(rand(G) * 3); i > 0; i--) spawnRing(G, pickKind(G, n), { ang });
  }
  let target = c >= 34 && c < 40 ? Math.ceil(p.alive / 2) : p.alive;
  if (G.t < 30) target = Math.min(target, 2);
  if (G.t >= s.spawnAt && alive < target) {
    spawnRing(G, pickKind(G, n), s.first && n === 0 ? { dist: 8 } : {});
    s.first = false;
    s.spawnAt = G.t + p.every / (G.moon > 0.95 ? 1.6 : 1);
  }
  if (n >= 3) {
    s.eliteAt ||= G.t + range(G, 8, 15);
    if (G.t >= s.eliteAt) { spawnRing(G, pick(G, unlocked(n)), { elite: true }); s.eliteAt = G.t + range(G, 50, 70); }
  }
}

function raids(G, s) {
  const f = G.flags.director;
  if (G.raid) {
    const left = G.raid.list.filter((e) => !e.dead).length;
    G.raid.left = left;
    if (left && G.t < G.raid.until) return;
    G.raid = null; f.raids++; emit(G, 'raidEnd'); // counted only now, so a reload replays it
    dropLoot(G, 'ember', Math.round(range(G, 8, 15)), G.hero.x, G.hero.z);
    return;
  }
  const r = RAIDS[f.raids];
  if (!r || ownedCount(G) < r.lands || G.lands.throne.owned) return;
  s.raidAt ||= G.t + 25;
  if (G.t < s.raidAt) return;
  const ang = range(G, 0, TAU), list = [];
  for (let i = 0; i < r.n; i++) { const e = spawnRing(G, 'raider', { ang }); if (e) list.push(e); }
  s.raidAt = 0;
  G.raid = { left: list.length, list, until: G.t + 40 };
  emit(G, 'raidStart'); novelty(G, 'raid');
}

function spawnGroup(G, wave, code) {
  const base = range(G, 0, TAU);
  [...code].forEach((c, i) => {
    const ang = base + ((i % wave.sides) * TAU) / wave.sides;
    if (c === 'E') spawnRing(G, pick(G, ['shade', 'spitter', 'charger', 'brute']), { ang, elite: true });
    else spawnRing(G, CODE[c], { ang });
  });
}

function siege(G, s) {
  const g = G.siege, wave = WAVES[g.wave - 1];
  if (s.waveAt) { // waiting for the wave
    g.next = Math.max(0, s.waveAt - G.t);
    if (G.t < s.waveAt) return;
    s.waveAt = 0; s.group = 0; s.groupAt = G.t; s.waveStart = G.t;
    G.flags.director.wave = g.wave;
    emit(G, 'waveStart', { n: g.wave, of: g.waves });
  }
  if (s.bossAt) {
    if (G.t >= s.bossAt) { s.bossAt = 0; G.phase = 'boss'; G.siege = null; spawnBoss(G); }
    return;
  }
  let alive = living(G).length;
  const early = alive <= 3 && G.t >= s.groupAt - GROUP_GAP + 11;
  if (s.group < wave.groups.length && (G.t >= s.groupAt || early)) {
    spawnGroup(G, wave, wave.groups[s.group++]);
    s.groupAt = G.t + GROUP_GAP; alive = living(G).length;
  }
  const pending = wave.groups.slice(s.group).join('').length;
  g.left = alive + pending;
  if ((pending || alive > 1) && G.t - s.waveStart < WAVE_MAX) return;
  emit(G, 'waveEnd', { n: g.wave });
  if (g.wave < g.waves) { g.wave++; G.flags.director.wave = g.wave; s.waveAt = G.t + 5; } else s.bossAt = G.t + 4;
}

export function update(G) {
  const s = G.dir;
  if (G.phase === 'play') {
    if (G.lands.throne.owned) {
      s.siegeAt ||= G.t + 5;
      if (G.t >= s.siegeAt) {
        G.phase = 'siege'; G.raid = null;
        G.siege = { wave: 1, waves: WAVES.length, left: 0, next: 0 };
        G.flags.director.wave = 1; s.waveAt = G.t;
        emit(G, 'siegeStart'); novelty(G, 'siege');
        return;
      }
    }
    raids(G, s); ambient(G, s);
  } else if (G.phase === 'siege') siege(G, s);
  else if (G.phase === 'boss') {
    if (s.bossAt && G.t >= s.bossAt) { s.bossAt = 0; spawnBoss(G); }
    if (G.boss && G.t >= s.spawnAt && living(G).length < 3) { spawnRing(G, 'shade'); s.spawnAt = G.t + 5; }
  }
}
