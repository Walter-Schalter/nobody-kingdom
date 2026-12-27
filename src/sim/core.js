// Shared simulation helpers. Pure logic: no DOM, no three.js, runs in Node. Owned by the lead.
// Angles: direction = (cos a, sin a) in (x, z).
import { HERO, ENEMY, ELITE, BEACON, BOSS, DMG_PER_LAND } from './balance.js';
import { LANDS, LAND, landAt } from './landdefs.js';

export const DT = 1 / 60;
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angTo = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);
export const angDiff = (a, b) => { const d = (((a - b) % TAU) + TAU) % TAU; return d > Math.PI ? d - TAU : d; };

export function makeState(seed = 1) {
  const lands = {};
  for (const l of LANDS) lands[l.id] = { owned: false, lit: true, paid: [0, 0], hp: BEACON.hp, x: l.x, z: l.z };
  lands.hearth.owned = true;
  return {
    seed, rng: seed >>> 0, nextId: 1,
    t: 0, dt: DT,
    phase: 'play', // 'play' | 'siege' | 'boss' | 'won'
    input: { mx: 0, mz: 0, skill: false }, // mx,mz: vector with length <= 1. skill: true for one step when triggered
    hero: { id: 0, x: 0, z: 2.5, px: 0, pz: 2.5, vx: 0, vz: 0, r: HERO.r, face: Math.PI / 2, hp: HERO.hp, maxHp: HERO.hp,
      dead: false, iframe: 0, heat: 0, sinceHit: 99, airborne: 0, ghost: 0 },
    enemies: [], projectiles: [], telegraphs: [], pickups: [], decoys: [], allies: [], ores: [], props: [], pads: [], pedestals: [],
    ground: [], // extra walkable circles {x,z,r}
    boss: null, // reference to the boss while it lives (also in enemies)
    lands, res: { ember: 0, ore: 0 },
    skill: { unlocked: false, id: null, cd: 0, cdMax: 1, charge: 0, chargeMax: 0, ready: false, active: 0, infusion: { rift: null, kin: null, moon: null } },
    stats: { kills: 0, deaths: 0, mined: 0, embers: 0, ore: 0, heroDmg: 0, bossTime: 0 },
    flags: {}, // everything else that must survive a reload. Plain JSON only, one key per system
    listeners: {}, timers: [],
  };
}

// ---- events
export function on(G, type, fn) { (G.listeners[type] ||= []).push(fn); }
export function emit(G, type, data = {}) {
  data.type = type;
  for (const f of G.listeners[type] || []) f(data);
  for (const f of G.listeners['*'] || []) f(data);
}
/** Announce something the player has never met. Fires 'new' once per id per run. */
export function novelty(G, id) {
  const seen = (G.flags.seen ||= {});
  if (seen[id]) return false;
  seen[id] = Math.round(G.t) || 1; emit(G, 'new', { id }); return true;
}

// ---- random (seeded; never use Math.random in src/sim)
export function rand(G) {
  let t = (G.rng = (G.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (G, a, b) => a + (b - a) * rand(G);
export const pick = (G, arr) => arr[Math.floor(rand(G) * arr.length)];
export const nid = (G) => G.nextId++;
export function after(G, secs, fn) { G.timers.push({ at: G.t + secs, fn }); }

// ---- land queries and movement
export const active = (G, id) => G.lands[id].owned && G.lands[id].lit; // use this to gate every land effect
export const ownedCount = (G) => LANDS.reduce((n, l) => n + (l.id !== 'hearth' && G.lands[l.id].owned ? 1 : 0), 0);
export function isWalkable(G, x, z) {
  const l = landAt(x, z);
  if (l && G.lands[l.id].owned) return true;
  for (const g of G.ground) if ((g.x - x) ** 2 + (g.z - z) ** 2 < g.r * g.r) return true;
  return false;
}
/** Move along the land; slides along edges. Returns true if any movement happened. */
export function moveOnLand(G, e, dx, dz) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  if (isWalkable(G, e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; return true; }
  const a = Math.atan2(dz, dx);
  for (let s = 0.2; s < 1.5; s += 0.2) for (const k of [1, -1]) {
    const l = len * Math.cos(s), nx = e.x + Math.cos(a + s * k) * l, nz = e.z + Math.sin(a + s * k) * l;
    if (isWalkable(G, nx, nz)) { e.x = nx; e.z = nz; return true; }
  }
  return false;
}

// ---- status effects on enemies: chill, burn, snare, stun, mark (seconds left)
export function applyStatus(G, e, kind, secs) {
  if (e.dead || (e.boss && (kind === 'stun' || kind === 'snare'))) return;
  if (!(e[kind] > 0)) emit(G, 'status', { e, kind });
  e[kind] = Math.max(e[kind] || 0, secs);
}
export function statusSpeed(e) {
  if (e.stun > 0) return 0;
  let m = 1;
  if (e.chill > 0) m *= e.boss ? 0.85 : 0.5;
  if (e.snare > 0) m *= 0.35;
  return m;
}
export function updateStatuses(G, dt) {
  for (const e of G.enemies) {
    for (const k of ['chill', 'snare', 'stun', 'mark']) if (e[k] > 0) e[k] -= dt;
    if (e.burn > 0) {
      e.burn -= dt; e.burnTick = (e.burnTick || 0) - dt;
      if (e.burnTick <= 0) { e.burnTick = 0.5; damageEnemy(G, e, heroDmg(G) * 0.35, { src: 'burn' }); }
    }
  }
}

// ---- damage
export const heroDmg = (G) => HERO.dmg * (1 + HERO.dmgPerLand * ownedCount(G));
/** src: 'blade' | 'skill' count as the hero. Everything else ('burn','land','ally') is reduced against the boss. */
export function damageEnemy(G, e, dmg, { src = 'land', kx = 0, kz = 0, heavy = false } = {}) {
  if (e.dead || e.invuln) return 0;
  if (e.boss && src !== 'blade' && src !== 'skill') dmg *= BOSS.allyDmgMul;
  if (e.armor) dmg *= e.armor; // multiplier, set by the boss module
  if (e.mark > 0) dmg *= 1.35;
  e.hp -= dmg;
  if (!e.boss) { e.kx = (e.kx || 0) + kx; e.kz = (e.kz || 0) + kz; } // knockback velocity, consumed by enemies.js
  e.flash = 0.12;
  emit(G, 'enemyHit', { e, dmg, src, heavy, x: e.x, z: e.z });
  if (e.hp <= 0) killEnemy(G, e, src);
  return dmg;
}
export function killEnemy(G, e, src) {
  if (e.dead) return;
  e.dead = true; e.hp = 0; G.stats.kills++;
  emit(G, 'enemyKilled', { e, src, x: e.x, z: e.z });
  const n = Math.round((e.ember || 0) * (G.flags.lootMul || 1));
  if (n > 0) dropLoot(G, 'ember', n, e.x, e.z);
}
export function damageHero(G, dmg, src = '') {
  const h = G.hero;
  if (!(dmg > 0) || h.dead || h.airborne > 0 || h.ghost > 0 || G.phase === 'won') return false;
  if (h.iframe > 0) { if (dmg <= h.lastDmg) return false; dmg -= h.lastDmg; h.lastDmg += dmg; } // a small hit must not shield from a big one
  else h.lastDmg = dmg;
  h.hp -= dmg; h.iframe = HERO.iframes; h.sinceHit = 0;
  emit(G, 'heroHit', { dmg, src, x: h.x, z: h.z });
  if (h.hp <= 0) { h.hp = 0; h.dead = true; G.stats.deaths++; emit(G, 'heroDied', { x: h.x, z: h.z, src }); }
  return true;
}
export function healHero(G, n) {
  const h = G.hero; if (h.dead || h.hp >= h.maxHp) return;
  const v = Math.min(n, h.maxHp - h.hp); h.hp += v; if (n >= 5) emit(G, 'heroHeal', { n: v, x: h.x, z: h.z });
}
export function damageBeacon(G, id, dmg) {
  const L = G.lands[id];
  if (!L || !L.owned || !L.lit || id === 'hearth') return;
  L.hp -= dmg; emit(G, 'beaconHit', { id, x: L.x, z: L.z });
  if (L.hp <= 0) { L.hp = 0; L.lit = false; emit(G, 'beaconOut', { id, x: L.x, z: L.z }); }
}

// ---- telegraphs: the ONLY way besides enemy projectiles that anything hurts the hero
// shape 'circle' {x,z,r} | 'cone' {x,z,ang,half,r} | 'line' {x,z,ang,len,w} | 'ring' {x,z,r1,speed,w,gaps:[{ang,half}]}
// common: windup (s), dmg, owner (enemy; cancels if it dies unless persist), follow (x,z track owner), beaconDmg, onFire(G,tg)
// A ring first warns for `windup`, then expands from its centre to r1 as a moving hazard.
export function addTelegraph(G, tg) {
  tg.id = nid(G); tg.t = 0; tg.fired = false; tg.dead = false; tg.x ??= 0; tg.z ??= 0;
  if (tg.shape === 'ring') tg.rad = 0;
  G.telegraphs.push(tg); emit(G, 'telegraph', { tg }); return tg;
}
export function insideTelegraph(tg, p) {
  const dx = p.x - tg.x, dz = p.z - tg.z, d = Math.hypot(dx, dz), pr = (p.r || 0) * 0.5;
  if (tg.shape === 'circle') return d < tg.r + pr;
  if (tg.shape === 'cone') return d < tg.r + pr && (d < 0.6 || Math.abs(angDiff(Math.atan2(dz, dx), tg.ang)) < tg.half);
  if (tg.shape === 'line') {
    const c = Math.cos(tg.ang), s = Math.sin(tg.ang), f = dx * c + dz * s, l = Math.abs(-dx * s + dz * c);
    return f > -pr && f < tg.len + pr && l < tg.w / 2 + pr;
  }
  if (Math.abs(d - tg.rad) > tg.w / 2 + pr) return false;
  const a = Math.atan2(dz, dx);
  return !(tg.gaps || []).some((g) => Math.abs(angDiff(a, g.ang)) < g.half);
}
function strike(G, tg) {
  const h = G.hero;
  if (insideTelegraph(tg, h)) damageHero(G, tg.dmg, tg.owner?.kind || 'boss');
  else if (tg.wasIn > G.t - 0.35 && !h.dead) emit(G, 'nearMiss', { x: h.x, z: h.z }); // dodged at the last moment
  for (const d of G.decoys) if (insideTelegraph(tg, d)) { d.hp -= tg.dmg; emit(G, 'decoyHit', { d, dmg: tg.dmg }); }
  if (tg.beaconDmg) for (const l of LANDS) if (insideTelegraph(tg, { x: l.x, z: l.z, r: 1.2 })) damageBeacon(G, l.id, tg.beaconDmg);
}
export function updateTelegraphs(G, dt) {
  for (const tg of G.telegraphs) {
    if (tg.dead) continue;
    if (tg.owner && (tg.owner.dead || (tg.owner.stun > 0 && !tg.fired)) && !tg.persist) { tg.dead = true; emit(G, 'telegraphCancel', { tg }); continue; }
    if (tg.follow && tg.owner && !tg.fired) { tg.x = tg.owner.x; tg.z = tg.owner.z; }
    tg.t += dt;
    if (tg.shape === 'ring') {
      if (tg.t < tg.windup) continue;
      if (!tg.fired) { tg.fired = true; emit(G, 'telegraphFire', { tg }); tg.onFire?.(G, tg); }
      tg.rad += tg.speed * dt;
      if (!tg.hit && insideTelegraph(tg, G.hero) && damageHero(G, tg.dmg, 'boss')) tg.hit = true;
      if (tg.rad >= tg.r1) tg.dead = true;
      continue;
    }
    if (insideTelegraph(tg, G.hero)) tg.wasIn = G.t;
    if (tg.t >= tg.windup) { tg.fired = true; tg.dead = true; strike(G, tg); emit(G, 'telegraphFire', { tg }); tg.onFire?.(G, tg); }
  }
}

// ---- projectiles: {x,z,vx,vz,r,dmg,life,friendly}. Enemy ones are drawn in WARN; friendly ones hurt enemies as 'skill'
export function addProjectile(G, p) { p.id = nid(G); p.r ??= 0.3; p.life ??= 4; p.px = p.x; p.pz = p.z; G.projectiles.push(p); emit(G, 'projectile', { p }); return p; }
export function updateProjectiles(G, dt) {
  for (const p of G.projectiles) {
    if (p.dead) continue;
    p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
    if (p.life <= 0) { p.dead = true; continue; }
    if (p.friendly) {
      for (const e of G.enemies) if (!e.dead && dist2(e, p) < (e.r + p.r) ** 2) { damageEnemy(G, e, p.dmg, { src: 'skill' }); p.dead = true; break; }
      continue;
    }
    for (const d of G.decoys) if (dist2(d, p) < (d.r + p.r) ** 2) { d.hp -= p.dmg; p.dead = true; emit(G, 'decoyHit', { d, dmg: p.dmg, p }); break; }
    if (!p.dead && !G.hero.dead && dist2(G.hero, p) < (G.hero.r * 0.8 + p.r) ** 2 && damageHero(G, p.dmg, 'spitter')) p.dead = true;
  }
}

// ---- pickups: kind 'ember' | 'ore' | 'berry' (magnetic) | 'shiny' | 'void' (must be walked onto)
export function addPickup(G, kind, n, x, z) {
  const p = { id: nid(G), kind, n, x, z, px: x, pz: z, t: 0, vx: range(G, -3, 3), vz: range(G, -3, 3) };
  if (kind === 'shiny' || kind === 'void') G.flags.rare = { kind, x, z }; // survives a reload, see restoreRare
  G.pickups.push(p); emit(G, 'drop', { p }); return p;
}
export function restoreRare(G) { const r = G.flags.rare; if (r) addPickup(G, r.kind, 1, r.x, r.z); }
export function dropLoot(G, kind, n, x, z) { // few orbs, big values
  const orbs = Math.min(n, 5); let left = n;
  for (let i = 0; i < orbs; i++) { const v = Math.ceil(left / (orbs - i)); left -= v; addPickup(G, kind, v, x, z); }
}
export function updatePickups(G, dt) {
  const h = G.hero;
  for (const p of G.pickups) {
    if (p.dead) continue;
    p.t += dt;
    const rare = p.kind === 'shiny' || p.kind === 'void';
    p.vx *= 0.9; p.vz *= 0.9; p.x += p.vx * dt; p.z += p.vz * dt;
    if (h.dead || p.t < 0.35) continue;
    const d = dist(h, p);
    // loot that ended up over the dark comes to the hero on its own, so nothing is ever lost
    const stranded = p.t > 0.8 && (p.stray ??= !isWalkable(G, p.x, p.z));
    if (!rare && (d < HERO.magnet || (stranded && d < 14) || p.pull)) {
      p.pull = true; const s = Math.min(d, (9 + p.t * 4) * dt); p.x += ((h.x - p.x) / (d || 1)) * s; p.z += ((h.z - p.z) / (d || 1)) * s;
    } else if (rare && stranded && d > 1.5) { const s = 3 * dt; p.x += ((h.x - p.x) / d) * s; p.z += ((h.z - p.z) / d) * s; if (isWalkable(G, p.x, p.z)) p.stray = false; }
    if (d < (rare ? 0.9 : 0.6)) {
      p.dead = true; if (rare) G.flags.rare = null;
      if (p.kind === 'ember') { G.res.ember += p.n; G.stats.embers += p.n; }
      else if (p.kind === 'ore') { G.res.ore += p.n; G.stats.ore += p.n; }
      else if (p.kind === 'berry') healHero(G, p.n);
      emit(G, 'pickup', { p, kind: p.kind, n: p.n, x: h.x, z: h.z });
    } else if (!rare && p.t > 45) p.dead = true;
  }
}

/** Create an enemy. opts: {elite, raider target etc.}. AI lives in enemies.js. */
export function spawnEnemy(G, kind, x, z, opts = {}) {
  const b = ENEMY[kind], m = opts.elite ? ELITE : null, hpk = opts.hpMul ?? 1;
  const e = { id: nid(G), kind, x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0, face: angTo({ x, z }, G.hero), t: 0, state: 'walk', st: 0, dead: false,
    hp: b.hp * hpk * (m ? m.hpMul : 1), speed: b.speed * (m ? 0.9 : 1), dmg: b.dmg * (m ? m.dmgMul : 1) * (1 + DMG_PER_LAND * ownedCount(G)), r: b.r * (m ? m.rMul : 1), ember: b.ember * (m ? m.emberMul : 1), elite: !!m, ...opts };
  e.maxHp = e.hp; G.enemies.push(e); emit(G, 'spawn', { e }); return e;
}
export const sweep = (arr) => { let j = 0; for (const a of arr) if (!a.dead) arr[j++] = a; arr.length = j; };
export { LANDS, LAND, landAt };
