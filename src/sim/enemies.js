// AI of every non-boss enemy, the dark spawn ring and the rare drops. Attacks only via telegraphs/projectiles.
import { TAU, LANDS, dist, angTo, rand, range, addTelegraph, addProjectile, addPickup, spawnEnemy, novelty, on, emit,
  isWalkable, ownedCount, statusSpeed } from './core.js';
import { HP_PER_LAND, MAX_ENEMIES, DROPS } from './balance.js';

const DECOY_PULL = 7, LOST = 26, DASH_LEN = 7, DASH_T = 0.3;
const RECOVER = { shade: 0.7, spitter: 0.9, charger: 1.1, brute: 1.3, raider: 0.9 };
const REACH = { shade: 1.8, raider: 1.8, charger: 6, brute: 3, spitter: 8 }; // distance at which an attack starts
const EXTRA = { shade: 2, charger: 1, brute: 1 }; // elite follow-up attacks

/** A point in the dark around the hero; ang narrows it to one side. */
function darkSpot(G, ang, d) {
  const h = G.hero; let x = h.x, z = h.z;
  for (let i = 0; i < 28; i++) {
    const a = ang !== undefined && i < 14 ? ang + range(G, -0.4, 0.4) : range(G, 0, TAU);
    const r = (d ?? range(G, 9, 13)) + Math.max(0, i - 11);
    x = h.x + Math.cos(a) * r; z = h.z + Math.sin(a) * r;
    if (i < 8 && ang === undefined && Math.abs(x - h.x) > 8) continue; // portrait screen: prefer sides in view
    if (!isWalkable(G, x, z)) break;
  }
  return [x, z];
}

export function spawnRing(G, kind, { ang, dist: d, ...opts } = {}) {
  if (G.enemies.reduce((n, e) => n + !e.dead, 0) >= MAX_ENEMIES) return null;
  const [x, z] = darkSpot(G, ang, d);
  const e = spawnEnemy(G, kind, x, z, { hpMul: 1 + HP_PER_LAND * ownedCount(G), ...opts });
  novelty(G, 'enemy:' + kind);
  if (e.elite) novelty(G, 'elite');
  return e;
}

export function init(G) {
  on(G, 'enemyKilled', ({ e, x, z }) => {
    if (e.boss || !G.skill.unlocked || !G.skill.id) return;
    const d = (G.flags.drops ||= { since: 0, count: 0, last: null });
    d.since++;
    const sure = (e.elite && !d.elite) || d.since >= DROPS.pityKills;
    if (!sure && rand(G) >= (e.elite ? DROPS.eliteChance : DROPS.chance)) return;
    if (G.pickups.some((p) => !p.dead && (p.kind === 'shiny' || p.kind === 'void'))) return;
    const other = d.last === 'shiny' ? 'void' : 'shiny';
    const kind = d.last ? (rand(G) < 0.75 ? other : d.last) : rand(G) < 0.5 ? 'shiny' : 'void';
    if (e.elite) d.elite = true;
    d.since = 0; d.count++; d.last = kind;
    addPickup(G, kind, 1, x, z);
  });
}

function targetOf(G, e) {
  let best = null, bd = DECOY_PULL;
  for (const d of G.decoys) { const k = dist(e, d); if (!d.dead && k < bd) { bd = k; best = d; } }
  return best || (G.hero.dead ? null : G.hero);
}
function beaconFor(G, e) {
  let best = null, bd = Infinity;
  for (const l of LANDS) {
    const L = G.lands[l.id];
    if (l.id === 'hearth' || !L.owned || !L.lit) continue;
    const k = dist(e, l); if (k < bd) { bd = k; best = l; }
  }
  return best;
}

const setState = (e, s) => { e.state = s; e.st = 0; };
function walk(e, ang, speed, dt) { e.face = ang; e.x += Math.cos(ang) * speed * dt; e.z += Math.sin(ang) * speed * dt; }

/** Announce the next attack. spot: beacon strike instead of an attack on the target. */
function windup(G, e, t, spot = null) {
  setState(e, 'windup');
  const a = angTo(e, spot || t); e.face = e.ang = a; e.beacon = !!spot; e.tg = null;
  const tg = (o) => (e.tg = addTelegraph(G, { dmg: e.dmg, owner: e, ...o }));
  const ahead = (d) => ({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d });
  if (spot) tg({ shape: 'circle', x: spot.x, z: spot.z, r: 1.6, windup: 0.7, beaconDmg: 10 });
  else if (e.kind === 'charger') tg({ shape: 'line', x: e.x, z: e.z, ang: a, len: DASH_LEN, w: 1.1, windup: 0.75 });
  else if (e.kind === 'brute') tg({ shape: 'circle', ...ahead(1.2), r: 2.8, windup: 1 });
  else if (e.kind !== 'spitter') tg({ shape: 'circle', ...ahead(1.1), r: 0.95, windup: 0.5 });
  // spitter: no telegraph (a harmless one would still grant the hero iframes), the windup state is the warning
}

function spit(G, e) {
  e.shots = (e.shots || 0) + 1;
  const angs = e.elite ? Array.from({ length: 8 }, (_, i) => e.ang + (i * TAU) / 8)
    : e.shots % 3 === 0 ? [e.ang - 0.3, e.ang, e.ang + 0.3] : [e.ang];
  for (const a of angs) addProjectile(G, { x: e.x, z: e.z, vx: Math.cos(a) * 6.5, vz: Math.sin(a) * 6.5, dmg: e.dmg, r: 0.3, life: 2.2, friendly: false });
}

function think(G, e, dt, budget) {
  const t = targetOf(G, e), speed = e.speed * statusSpeed(e);
  if (e.state === 'windup') {
    if (e.kind === 'spitter' && !e.tg) {
      if (t) e.face = e.ang = angTo(e, t);
      if (e.st >= 0.6) { spit(G, e); setState(e, 'recover'); }
    } else if (e.tg.fired) setState(e, 'attack');
    else if (e.tg.dead) setState(e, 'recover');
    return;
  }
  if (e.state === 'attack') {
    const dash = e.kind === 'charger', dur = dash ? DASH_T : 0.12;
    if (!e.beacon && e.kind !== 'brute') walk(e, e.ang, dash ? DASH_LEN / DASH_T : 4, dt);
    if (e.st < dur) return;
    if (!(e.chain > 0 && t)) return setState(e, 'recover');
    e.chain--;
    if (e.kind !== 'brute') return windup(G, e, t);
    const { x, z } = e.tg;
    setState(e, 'windup'); e.tg = addTelegraph(G, { shape: 'circle', x, z, r: 4, windup: 0.8, dmg: e.dmg, owner: e });
    return;
  }
  if (e.state === 'recover') { if (e.st >= RECOVER[e.kind]) setState(e, 'walk'); return; }

  // walk
  if (e.kind === 'raider') {
    const spot = beaconFor(G, e);
    if (spot && !(t && (t !== G.hero || dist(e, t) < 2.5))) {
      if (dist(e, spot) < 1.8) windup(G, e, t, spot);
      else walk(e, angTo(e, spot), speed, dt);
      return;
    }
  }
  if (!t) return walk(e, e.id + G.t * 0.5, speed * 0.3, dt); // hero down: mill about
  const d = dist(e, t), a = angTo(e, t), side = e.id % 2 ? 1 : -1, spitter = e.kind === 'spitter';
  const ready = d < REACH[e.kind] && (!spitter || e.st >= 0.8);
  if (ready && budget.n > 0 && speed > 0) { budget.n--; e.chain = e.elite ? EXTRA[e.kind] || 0 : 0; return windup(G, e, t); }
  if (spitter) walk(e, d > 7 ? a : d < 5 ? a + Math.PI : a + (side * Math.PI) / 2, d >= 5 && d <= 7 ? speed * 0.5 : speed, dt);
  else if (d < REACH[e.kind] + 0.6 && budget.n <= 0) walk(e, a + (side * Math.PI) / 2, speed * 0.6, dt); // wait for a turn
  else if (d > e.r + t.r + 0.1) walk(e, a, speed, dt);
}

export function update(G, dt) {
  const h = G.hero, budget = { n: 3 + Math.floor(ownedCount(G) / 2) };
  const list = G.enemies.filter((e) => !e.dead && !e.boss);
  for (const e of list) if (e.state === 'windup' && !e.beacon) budget.n--;
  const decay = Math.exp(-8 * dt);
  for (const e of list) {
    if (e.kind !== 'raider' && dist(e, h) > LOST) { [e.x, e.z] = darkSpot(G); e.px = e.x; e.pz = e.z; setState(e, 'walk'); if (e.tg && !e.tg.dead) { e.tg.dead = true; emit(G, 'telegraphCancel', { tg: e.tg }); } }
    const heavy = e.elite || e.kind === 'brute' ? 0.5 : 1;
    e.x += (e.kx || 0) * heavy * dt; e.z += (e.kz || 0) * heavy * dt; e.kx = (e.kx || 0) * decay; e.kz = (e.kz || 0) * decay;
    if (e.stun > 0) { if (e.state === 'windup' || e.state === 'attack') setState(e, 'recover'); continue; }
    e.st += dt;
    think(G, e, dt, budget);
  }
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j], dx = b.x - a.x, dz = b.z - a.z, min = a.r + b.r, d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01, k = ((min - d) / d) * 5 * dt, ux = dx || 0.01;
      a.x -= ux * k; a.z -= dz * k; b.x += ux * k; b.z += dz * k;
    }
    if (h.dead || (a.kind === 'charger' && a.state === 'attack')) continue;
    const d = dist(a, h), min = a.r + h.r;
    if (d < min) { const g = d > 0.01 ? angTo(h, a) : a.id; a.x = h.x + Math.cos(g) * min; a.z = h.z + Math.sin(g) * min; }
  }
}
