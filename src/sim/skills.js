// The three active skills, one equipped at a time. Contract: docs/INTERFACES.md
import {
  emit, on, after, nid, clamp, dist, angTo, TAU, isWalkable, novelty, ownedCount, heroDmg,
  damageEnemy, applyStatus, healHero, addProjectile, dropLoot,
} from './core.js';

// shortcut: tuned against stationary dummies (tests/hero.test.mjs), retune after playtests
export const TUNE = {
  rift: { len: 5.5, time: 0.16, recharge: 3.2, dash: 2, tear: 1.4, voidBurst: 2.4, steerGrace: 0.6, blindBoss: 0.2, blindRecharge: 6 },
  kin: { cd: 9, life: 7, hp: 160, min: 6, max: 14, r: 3.6 },
  moon: { min: 4, max: 12, perHit: 0.34, dmg: 0.68, rehit: 0.35 },
};
const PEDESTALS = [['rift', -3.4, -2.2], ['kin', 0, -4], ['moon', 3.4, -2.2]];

export function init(G) {
  const S = G.skill, mem = (G.flags.skills ||= {});
  const K = G.sk = { // transient; only mem.moon and G.skill survive a reload
    charges: S.id === 'rift' ? clamp(Math.floor(S.charge), 0, 2) : 2, recharge: TUNE.rift.recharge,
    kinCd: 0, steered: -9, dash: null, tears: [], trails: [], orbit: null, fliers: [], hold: 0, holdId: null, wasReady: false,
  };
  if (S.id === 'moon') mem.moon = S.charge; else mem.moon ||= 0;
  if (S.unlocked) placePedestals(G);
  let pending = false;
  const scheduleUnlock = () => { if (!pending && !S.unlocked) { pending = true; after(G, 6, unlock); } };
  if (ownedCount(G) > 0) scheduleUnlock();
  on(G, 'landClaimed', scheduleUnlock);
  const gain = (n) => { if (S.id === 'moon' && !K.orbit && !K.fliers.length) mem.moon = Math.min(TUNE.moon.max, mem.moon + n); };
  on(G, 'enemyHit', (ev) => { if (ev.src === 'blade') gain(TUNE.moon.perHit); });
  on(G, 'enemyKilled', () => {
    gain(1);
    const o = K.orbit;
    if (o && o.inf === 'void' && o.bonus < 4) { o.bonus += 0.4; o.left += 0.4; }
  });
  on(G, 'nearMiss', () => { gain(2); if (S.id === 'rift') tickRift(G, 1.2); });
  on(G, 'pickup', ({ kind }) => {
    if (kind !== 'shiny' && kind !== 'void') return;
    const id = S.id || 'rift';
    S.infusion[id] = kind; emit(G, 'infuse', { id, kind }); novelty(G, 'infuse:' + kind);
  });
  on(G, 'decoyHit', ({ d, p }) => { if (p && d.infusion === 'shiny') reflect(G, d, p); });
  on(G, 'heroDied', () => { K.dash = null; K.orbit = null; K.fliers = []; G.blades = []; });
  G.blades = []; G.wells = [];
  sync(G);
}

function unlock(G) {
  G.skill.unlocked = true; placePedestals(G); emit(G, 'skillUnlock');
}
function placePedestals(G) {
  G.pedestals = PEDESTALS.map(([id, x, z]) => ({ id, x, z, r: 1.1 }));
}

function equip(G, id) {
  const S = G.skill, K = G.sk, swap = S.id !== null;
  K.dash = K.orbit = null; K.fliers = []; K.tears = []; K.trails = []; G.blades = []; G.wells = []; G.hero.dash = 0;
  for (const d of G.decoys) d.dead = true;
  S.id = id;
  // a swap never arrives charged, so the pedestals are no free recharge
  if (swap) { K.charges = 0; K.recharge = TUNE.rift.recharge; K.kinCd = TUNE.kin.cd / 2; G.flags.skills.moon = 0; }
  K.wasReady = false;
  emit(G, 'skillPick', { id }); novelty(G, 'skill:' + id);
}

export function update(G, dt) {
  const S = G.skill, K = G.sk, h = G.hero;
  if (S.unlocked && !h.dead) {
    const p = G.pedestals.find((q) => dist(h, q) < q.r);
    if (!p || p.id !== K.holdId) { K.holdId = p?.id; K.hold = 0; }
    else if ((K.hold += dt) >= (S.id ? 1.2 : 0.35) && S.id !== p.id) equip(G, p.id);
  }
  if (Math.hypot(G.input.mx, G.input.mz) > 0.2) K.steered = G.t;
  if (S.id === 'rift') tickRift(G, dt);
  if (K.kinCd > 0) K.kinCd -= dt;
  if (G.input.skill && S.unlocked && S.id && !h.dead && !(h.airborne > 0)) USE[S.id](G);
  updateDash(G, dt);
  updateTears(G, dt);
  updateWells(G, dt);
  updateKin(G, dt);
  updateMoon(G, dt);
  steerBolts(G, dt);
  sync(G);
  if (S.ready && !K.wasReady) emit(G, 'skillReady', { id: S.id });
  K.wasReady = S.ready;
}

function sync(G) {
  const S = G.skill, K = G.sk;
  S.cd = 0; S.cdMax = 1; S.charge = 0; S.chargeMax = 0; S.active = 0; S.ready = false;
  if (S.id === 'rift') {
    S.charge = K.charges; S.chargeMax = 2; S.cdMax = TUNE.rift.recharge; S.cd = K.charges < 2 ? K.recharge : 0;
    S.active = K.dash ? TUNE.rift.time - K.dash.t : 0; S.ready = K.charges > 0 && !K.dash;
  } else if (S.id === 'kin') {
    const d = G.decoys.find((q) => !q.dead && !q.half);
    S.cdMax = TUNE.kin.cd; S.cd = Math.max(0, K.kinCd); S.active = d ? d.life - d.t : 0; S.ready = !!d || S.cd === 0;
  } else if (S.id === 'moon') {
    S.charge = G.flags.skills.moon; S.chargeMax = TUNE.moon.max; S.active = K.orbit ? K.orbit.left : 0;
    S.ready = !K.orbit && S.charge >= TUNE.moon.min;
  }
}

/** Skill damage; returns true if it killed. */
function hurt(G, e, mul, kx = 0, kz = 0, blind = false) {
  const was = e.dead;
  if (blind && e.boss) mul *= TUNE.rift.blindBoss;
  G.stats.heroDmg += damageEnemy(G, e, heroDmg(G) * mul, { src: 'skill', kx, kz });
  return !was && e.dead;
}
function burst(G, x, z, r, mul, kind, push = 5, blind = false) {
  emit(G, 'blast', { x, z, r, kind });
  let kills = 0;
  for (const e of G.enemies) {
    if (e.dead || dist(e, { x, z }) >= r + e.r) continue;
    const a = angTo({ x, z }, e);
    if (hurt(G, e, mul, Math.cos(a) * push, Math.sin(a) * push, blind)) kills++;
  }
  return kills;
}
function segDist(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const k = l2 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l2, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
}
function drag(G, c, r, speed, dt) {
  for (const e of G.enemies) {
    const d = dist(e, c);
    if (e.dead || e.boss || d > r || d < 0.3) continue;
    const s = Math.min(d - 0.3, speed * dt);
    e.x += ((c.x - e.x) / d) * s; e.z += ((c.z - e.z) / d) * s;
  }
}

// ---- Riftstep
function tickRift(G, dt) {
  const K = G.sk;
  if (K.charges >= 2) return;
  K.recharge -= dt;
  if (K.recharge <= 0) { K.charges++; K.recharge += TUNE.rift.recharge; if (K.charges >= 2) K.recharge = TUNE.rift.recharge; }
}
function useRift(G) {
  const K = G.sk, h = G.hero, T = TUNE.rift, { mx, mz } = G.input;
  if (K.charges < 1 || K.dash) return;
  const a = Math.hypot(mx, mz) > 0.2 ? Math.atan2(mz, mx) : h.face, c = Math.cos(a), s = Math.sin(a);
  let len = T.len;
  while (len > 0 && !isWalkable(G, h.x + c * len, h.z + s * len)) len -= 0.25; // gaps are fine, the end must be land
  len = Math.max(0, len);
  K.charges--;
  const inf = G.skill.infusion.rift, x = h.x, z = h.z, x2 = x + c * len, z2 = z + s * len;
  // mashing without steering must not beat the boss; a tap right after lifting the thumb still counts as steered
  const blind = G.t - K.steered > T.steerGrace;
  K.dash = { t: 0, x, z, x2, z2, inf, blind, hit: new Set() };
  h.face = a; h.dash = T.time;
  if (blind) K.recharge += T.blindRecharge; else h.ghost = Math.max(h.ghost, T.time + 0.1);
  K.tears.push({ x, z, t: 0.6, r: 2, mul: T.tear, inf, blind });
  if (inf !== 'void') K.tears.push({ x: x2, z: z2, t: 0.6, r: 2, mul: T.tear, inf, blind });
  if (inf === 'shiny') K.trails.push({ a: { x, z }, b: { x: x2, z: z2 }, t: 2 });
  emit(G, 'skillUse', { id: 'rift', x, z, x2, z2, infusion: inf });
}
function riftKills(G, n, e) {
  for (let i = 0; i < n; i++) { dropLoot(G, 'ember', 1, e.x, e.z); tickRift(G, 0.6); }
}
function updateDash(G, dt) {
  const K = G.sk, D = K.dash, h = G.hero;
  if (!D) return;
  if (h.airborne > 0) { K.dash = null; h.dash = 0; return; } // a vent caught him mid-dash
  const from = { x: h.x, z: h.z };
  D.t += dt;
  const k = Math.min(1, D.t / TUNE.rift.time);
  h.x = D.x + (D.x2 - D.x) * k; h.z = D.z + (D.z2 - D.z) * k; h.dash = TUNE.rift.time - D.t;
  for (const e of G.enemies) {
    if (e.dead || D.hit.has(e.id) || segDist(e, from, h) > 1.2 + e.r) continue;
    D.hit.add(e.id);
    if (hurt(G, e, TUNE.rift.dash, 0, 0, D.blind) && D.inf === 'shiny') riftKills(G, 1, e);
  }
  if (k < 1) return;
  K.dash = null; h.dash = 0;
  if (D.inf === 'void') G.wells.push({ id: nid(G), x: D.x2, z: D.z2, r: 3.5, t: 0, life: 1.2, blind: D.blind });
  emit(G, 'skillEnd', { id: 'rift', x: h.x, z: h.z });
}
function updateTears(G, dt) {
  const K = G.sk;
  K.tears = K.tears.filter((t) => {
    if ((t.t -= dt) > 0) return true;
    const kills = burst(G, t.x, t.z, t.r, t.mul, 'rift', 5, t.blind);
    if (t.inf === 'shiny') riftKills(G, kills, t);
    return false;
  });
  K.trails = K.trails.filter((l) => {
    for (const e of G.enemies) if (!e.dead && segDist(e, l.a, l.b) < 0.9 + e.r) applyStatus(G, e, 'burn', 1);
    return (l.t -= dt) > 0;
  });
}
function updateWells(G, dt) {
  G.wells = G.wells.filter((w) => {
    drag(G, w, w.r, 6, dt);
    if ((w.t += dt) < w.life) return true;
    burst(G, w.x, w.z, 2.8, TUNE.rift.voidBurst, 'void', 5, w.blind);
    return false;
  });
}

// ---- Stone Kin
function plant(G, x, z, half) {
  const T = TUNE.kin, hp = T.hp * (1 + 0.1 * ownedCount(G)) * (half ? 0.5 : 1), inf = half ? null : G.skill.infusion.kin;
  G.decoys.push({ id: nid(G), x, z, px: x, pz: z, r: half ? 0.45 : 0.6, hp, maxHp: hp, t: 0, life: half ? T.life / 2 : T.life, infusion: inf, half });
}
function useKin(G) {
  const K = G.sk, h = G.hero, live = G.decoys.filter((d) => !d.dead);
  const main = live.find((d) => !d.half);
  if (main) return detonate(G, main);
  if (K.kinCd > 0) { if (live[0]) detonate(G, live[0]); return; }
  K.kinCd = TUNE.kin.cd;
  const { mx, mz } = G.input, a = Math.hypot(mx, mz) > 0.2 ? Math.atan2(mz, mx) : h.face; // behind him, so he is not inside it
  let x = h.x - Math.cos(a), z = h.z - Math.sin(a);
  if (!isWalkable(G, x, z)) { x = h.x; z = h.z; }
  plant(G, x, z, false);
  emit(G, 'skillUse', { id: 'kin', x, z, x2: x, z2: z, infusion: G.skill.infusion.kin });
}
function detonate(G, d) {
  const T = TUNE.kin, absorbed = 1 - Math.max(0, d.hp) / d.maxHp;
  const mul = Math.min(T.max, T.min + (d.t / T.life) * (T.max - T.min) + absorbed * (T.max - T.min)) * (d.half ? 0.5 : 1);
  d.dead = true;
  burst(G, d.x, d.z, T.r, mul, 'kin', 14);
  if (d.infusion === 'void') plant(G, d.x, d.z, true);
  emit(G, 'skillEnd', { id: 'kin', x: d.x, z: d.z });
}
function updateKin(G, dt) {
  const h = G.hero;
  for (const d of [...G.decoys]) {
    if (d.dead) continue;
    d.t += dt;
    if (d.infusion === 'shiny' && !h.dead && dist(h, d) < 3) healHero(G, 3 * dt);
    if (d.infusion === 'void') drag(G, d, 5, 1.2, dt);
    if (d.hp <= 0 || d.t >= d.life) detonate(G, d);
  }
}
function nearestEnemy(G, p, max = Infinity, not = null) {
  let best = null, bd = max;
  for (const e of G.enemies) { const d = dist(e, p); if (!e.dead && !e.invuln && e !== not && d < bd) { best = e; bd = d; } }
  return best;
}
function reflect(G, d, p) {
  const e = nearestEnemy(G, d), a = e ? angTo(d, e) : Math.atan2(-p.vz, -p.vx);
  addProjectile(G, { x: d.x, z: d.z, vx: Math.cos(a) * 12, vz: Math.sin(a) * 12, dmg: heroDmg(G) * 1.2, friendly: true, homing: true, life: 2 });
}
function steerBolts(G, dt) {
  for (const p of G.projectiles) {
    if (p.dead || !p.homing) continue;
    const e = nearestEnemy(G, p, 8);
    if (!e) continue;
    const a = angTo(p, e), k = Math.min(1, 8 * dt);
    p.vx += (Math.cos(a) * 12 - p.vx) * k; p.vz += (Math.sin(a) * 12 - p.vz) * k;
  }
}

// ---- Harvest Moon
function useMoon(G) {
  const K = G.sk, mem = G.flags.skills, h = G.hero, T = TUNE.moon;
  if (K.orbit || mem.moon < T.min) return;
  const k = (mem.moon - T.min) / (T.max - T.min), n = Math.round(3 + 3 * k);
  mem.moon = 0;
  K.orbit = { left: 2.5 + 3 * k, t: 0, bonus: 0, inf: G.skill.infusion.moon };
  G.blades = Array.from({ length: n }, () => ({ x: h.x, z: h.z, px: h.x, pz: h.z, hits: new Map() }));
  orbitBlades(G);
  for (const b of G.blades) { b.px = b.x; b.pz = b.z; }
  emit(G, 'skillUse', { id: 'moon', x: h.x, z: h.z, x2: h.x, z2: h.z, infusion: K.orbit.inf });
}
function orbitBlades(G) {
  const h = G.hero, t = G.sk.orbit.t, r = 2.3 + 0.7 * Math.sin(t * 3);
  G.blades.forEach((b, i) => {
    const a = t * 4.5 + (i / G.blades.length) * TAU;
    b.px = b.x; b.pz = b.z; b.x = h.x + Math.cos(a) * r; b.z = h.z + Math.sin(a) * r;
  });
}
function updateMoon(G, dt) {
  const K = G.sk, o = K.orbit, T = TUNE.moon;
  if (o) {
    o.t += dt; o.left -= dt;
    orbitBlades(G);
    for (const b of G.blades) for (const e of G.enemies) {
      if (e.dead || e.invuln || dist(b, e) > 1 + e.r || G.t - (b.hits.get(e.id) ?? -9) < T.rehit) continue;
      b.hits.set(e.id, G.t);
      hurt(G, e, T.dmg);
      if (o.inf === 'void' && !e.boss && !e.dead && e.hp < e.maxHp * 0.25) G.stats.heroDmg += damageEnemy(G, e, 1e6, { src: 'skill' });
    }
    if (o.left > 0) return;
    K.orbit = null;
    if (o.inf === 'shiny') K.fliers = G.blades.map((b) => ({ ...b, target: nearestEnemy(G, b, 10), hops: 3 })).filter((b) => b.target);
    G.blades = K.fliers;
    emit(G, 'skillEnd', { id: 'moon', x: G.hero.x, z: G.hero.z });
  } else if (K.fliers.length) {
    K.fliers = K.fliers.filter((b) => {
      const e = b.target, d = dist(b, e), s = Math.min(d, 16 * dt);
      b.px = b.x; b.pz = b.z;
      if (e.dead) return !!(b.target = nearestEnemy(G, b, 8));
      if (d) { b.x += ((e.x - b.x) / d) * s; b.z += ((e.z - b.z) / d) * s; }
      if (d - s > e.r) return true;
      hurt(G, e, 1.2);
      // a lone target is hit again after swinging out and back
      b.target = nearestEnemy(G, b, 8, e) || (e.dead ? null : e);
      return --b.hops > 0 && !!b.target;
    });
    G.blades = K.fliers;
  }
}

const USE = { rift: useRift, kin: useKin, moon: useMoon };
