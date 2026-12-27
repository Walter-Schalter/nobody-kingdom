// Land purchase pads, beacons and what each land does. Pure logic. Owner: island.
import { TAU, LANDS, LAND, landAt, rand, range, nid, after, emit, on, novelty, active, ownedCount, isWalkable, moveOnLand,
  applyStatus, damageEnemy, heroDmg, healHero, addPickup } from './core.js';
import { COST, THRONE_NEEDS, BEACON } from './balance.js';
import { neighbors, HEX_R } from './landdefs.js';
import { trigger, hotBlade } from './combos.js';

const APOTHEM = HEX_R * Math.sqrt(3) / 2;
const PAD_R = 1.25, DWELL = 0.3, PAY_TIME = 0.9;
const PEDESTALS = [[-3.4, -2.2], [0, -4], [3.4, -2.2]];
const BOLT_WALK = 26, HEAT = 25, MOON_DARK = 45, MOON_FULL = 12;

const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
const foes = (G, p, r) => G.enemies.filter((e) => !e.dead && !e.invuln && near(e, p, r + e.r));
const nearest = (list, p) => list.reduce((best, e) => (!best || (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < (best.x - p.x) ** 2 + (best.z - p.z) ** 2 ? e : best), null);
export const propsOf = (G, kind) => G.props.filter((p) => p.kind === kind && !p.dead);

/** Damage with knockback away from (x,z). */
export function hurtAround(G, x, z, r, mul, kb, after_ = () => {}) {
  for (const e of foes(G, { x, z }, r)) {
    const d = Math.hypot(e.x - x, e.z - z) || 1;
    after_(e);
    damageEnemy(G, e, heroDmg(G) * mul, { src: 'land', kx: ((e.x - x) / d) * kb, kz: ((e.z - z) / d) * kb });
  }
}

// ---- layout: [land, kind, angle in degrees, radius from centre, prop radius, initial state]
const LAYOUT = [
  ...[30, 90, 150, 210, 330].map((a) => ['briar', 'bramble', a, 3.9, 1.5, { burning: 0, regrow: 0 }]),
  ['briar', 'bush', 270, 4.4, 0.6, { ripe: true, wait: 0 }], ['briar', 'bush', 90, 2, 0.6, { ripe: true, wait: 0 }],
  ...[30, 150, 270].map((a) => ['gale', 'vent', a, 3.8, 0.9, { cd: 0 }]),
  ...[30, 90, 150, 210, 270, 330].map((a) => ['spore', 'mushroom', a, 2.8, 0.5, { ready: true, fuse: 0, wait: 0 }]),
  ['forge', 'anvil', 90, 2.3, 0.8, {}],
  ['spire', 'tower', 270, 2.4, 0.8, { charge: 0 }],
  ['moon', 'well', 90, 2.4, 1, {}],
];
const spot = (id, deg, rad) => ({ x: LAND[id].x + Math.cos((deg * TAU) / 360) * rad, z: LAND[id].z + Math.sin((deg * TAU) / 360) * rad });

function syncProps(G) {
  const list = LAYOUT.filter(([land]) => G.lands[land].owned).map((l) => [...l]);
  if (G.lands.gale.owned) { // two more vents elsewhere make a travel network
    const others = ['hearth', 'quarry', 'briar', 'frost'].filter((id) => G.lands[id].owned).slice(0, 2);
    for (const id of others) list.push([id, 'vent', 90, id === 'hearth' ? 4.8 : 4.4, 0.9, { cd: 0 }]);
  }
  for (const [land, kind, deg, rad, r, state] of list) {
    const key = `${land}:${kind}:${deg}`;
    if (!G.props.some((p) => p.key === key)) G.props.push({ id: nid(G), key, kind, land, r, off: false, ...spot(land, deg, rad), ...state });
  }
}

// ---- pads
function padFits(G, p, pads) {
  return isWalkable(G, p.x, p.z) && LANDS.every((l) => !near(p, l, 2.2))
    && PEDESTALS.every(([x, z]) => !near(p, { x, z }, 2.3))
    && G.props.every((q) => q.kind === 'bramble' || q.kind === 'firefly' || !near(p, q, PAD_R + q.r))
    && G.ores.every((o) => !near(p, o, PAD_R + o.r))
    && pads.every((q) => !near(p, q, 2.6));
}
function padSpot(G, id, pads) {
  const L = LAND[id];
  const owners = neighbors(id).filter((n) => G.lands[n.id].owned).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  for (const n of owners) {
    const ux = (L.x - n.x) / (2 * APOTHEM), uz = (L.z - n.z) / (2 * APOTHEM);
    for (const depth of [1.7, 1.4, 1, 2.6, 3.4]) for (const s of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
      const p = { x: n.x + ux * (APOTHEM - depth) - uz * s, z: n.z + uz * (APOTHEM - depth) + ux * s };
      if (landAt(p.x, p.z)?.id === n.id && padFits(G, p, pads)) return p;
    }
  }
  // shortcut: a crowded edge falls back to an overlapping spot rather than hiding the land
  const n = owners[0];
  return { x: n.x + (L.x - n.x) * 0.36, z: n.z + (L.z - n.z) * 0.36 };
}
function syncPads(G) {
  const n = ownedCount(G);
  const open = LANDS.filter((l) => !G.lands[l.id].owned && (l.id === 'throne' ? n >= THRONE_NEEDS : l.unlockAt <= n)
    && neighbors(l.id).some((m) => G.lands[m.id].owned));
  open.sort((a, b) => (b.id === 'throne') - (a.id === 'throne') || a.unlockAt - b.unlockAt);
  const want = open.slice(0, 3).map((l) => l.id);
  const pads = [];
  for (const old of G.pads) if (want.includes(old.id) && padFits(G, old, pads)) pads.push(old);
  for (const id of want) {
    if (pads.some((p) => p.id === id)) continue;
    const p = { id, ...padSpot(G, id, pads), r: PAD_R, paid: G.lands[id].paid };
    p.armed = !near(G.hero, p, PAD_R); // never start paying under the hero's feet
    pads.push(p);
  }
  for (const p of pads) p.cost = [...COST[p.id === 'throne' ? COST.length - 1 : Math.min(n, COST.length - 1)]];
  G.pads = pads; price(G);
}
function price(G) {
  for (const p of G.pads) p.canAfford = G.res.ember >= p.cost[0] - p.paid[0] && G.res.ore >= p.cost[1] - p.paid[1];
}
export const padFor = (G, id) => G.pads.find((p) => p.id === id) || null;

function claim(G, id) {
  const L = G.lands[id];
  Object.assign(L, { owned: true, lit: true, hp: BEACON.hp });
  G.flags.lands.order.push(id);
  emit(G, 'landClaimed', { id, n: ownedCount(G), x: L.x, z: L.z });
  novelty(G, 'land:' + id);
  healHero(G, G.hero.maxHp * 0.25);
  for (const e of G.enemies) {
    if (e.dead || e.boss || landAt(e.x, e.z)?.id !== id) continue;
    const d = Math.hypot(e.x - L.x, e.z - L.z) || 1;
    damageEnemy(G, e, heroDmg(G) * 0.5, { src: 'land', kx: ((e.x - L.x) / d) * 9, kz: ((e.z - L.z) / d) * 9 });
  }
}

function pay(G, dt) {
  const S = G.isle, h = G.hero;
  const p = !h.dead && !(h.airborne > 0) && G.pads.find((q) => near(h, q, q.r));
  for (const q of G.pads) if (q !== p && !near(h, q, q.r)) q.armed = true;
  if (!p || !p.armed) { S.dwell = 0; S.stream = 0; return; }
  if ((S.dwell += dt) < DWELL) return;
  S.stream += (dt * (p.cost[0] + p.cost[1])) / PAY_TIME;
  for (const [i, kind] of ['ember', 'ore'].entries()) {
    const n = Math.min(Math.floor(S.stream), p.cost[i] - p.paid[i], Math.floor(G.res[kind]));
    if (n <= 0) continue;
    S.stream -= n; G.res[kind] -= n; p.paid[i] += n;
    emit(G, 'pay', { id: p.id, kind, n, x: p.x, z: p.z });
  }
  S.stream = Math.min(S.stream, 2);
  if (p.paid[0] >= p.cost[0] && p.paid[1] >= p.cost[1]) { claim(G, p.id); S.dwell = 0; S.stream = 0; }
}

function beacons(G, dt) {
  const S = G.isle, h = G.hero;
  for (const l of LANDS) {
    const L = G.lands[l.id];
    if (!L.owned || l.id === 'hearth') continue;
    if (L.lit) { L.hp = Math.min(BEACON.hp, L.hp + 4 * dt); L.relight = 0; delete S.outAt[l.id]; continue; }
    S.outAt[l.id] ??= G.t;
    const close = !h.dead && !(h.airborne > 0) && near(h, L, 2.2);
    L.relight = Math.max(0, (L.relight || 0) + (close ? dt : -dt) / BEACON.relight);
    if (L.relight >= 1 || (G.phase === 'play' && G.t - S.outAt[l.id] > 60)) {
      Object.assign(L, { lit: true, hp: BEACON.hp, relight: 0 }); delete S.outAt[l.id];
      emit(G, 'beaconLit', { id: l.id });
    }
  }
}

// ---- land effects
export function explode(G, x, z) { // a mushroom going off, also used by spore-carrying wisps
  const r = 2.6;
  emit(G, 'boom', { x, z, r, kind: 'spore' });
  hurtAround(G, x, z, r, 3.2, 10);
  for (const m of propsOf(G, 'mushroom')) if (m.ready && !m.off && near(m, { x, z }, 3)) light(m, 0.25);
  const h = G.hero;
  if (!h.dead && !(h.airborne > 0) && near(h, { x, z }, r)) {
    const a = Math.hypot(h.x - x, h.z - z) > 0.05 ? Math.atan2(h.z - z, h.x - x) : h.face + Math.PI;
    G.isle.toss = { vx: (Math.cos(a) * 1.5) / 0.2, vz: (Math.sin(a) * 1.5) / 0.2, t: 0.2 };
  }
}
const light = (m, fuse) => { m.ready = false; m.fuse = fuse; };

function landingSpot(G, ang, dist, fallback) {
  const solid = (x, z) => [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([a, b]) => isWalkable(G, x + a, z + b));
  for (let k = 0; k <= 18; k++) {
    const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
    for (let d = dist; d >= 4; d -= 0.5) {
      const x = G.hero.x + Math.cos(a) * d, z = G.hero.z + Math.sin(a) * d;
      if (solid(x, z)) return { x, z };
    }
  }
  return { x: fallback.x, z: fallback.z };
}
function flight(G, dt) {
  const S = G.isle, h = G.hero, f = S.flight;
  if (!f) return;
  if (h.dead) { S.flight = null; h.airborne = 0; return; }
  f.t += dt;
  const k = Math.min(1, f.t / f.dur);
  h.x = f.x + (f.x2 - f.x) * k; h.z = f.z + (f.z2 - f.z) * k;
  h.airborne = Math.max(0, f.dur - f.t);
  if (k < 1) return;
  S.flight = null; h.airborne = 0;
  for (const v of propsOf(G, 'vent')) if (near(h, v, v.r + h.r)) v.cd = G.boss ? 8 : 3;
  hurtAround(G, h.x, h.z, 2.6, 1.8, 9);
  emit(G, 'land', { x: h.x, z: h.z, r: 2.6 });
}
function vents(G, dt) {
  const S = G.isle, h = G.hero, on_ = active(G, 'gale');
  for (const v of propsOf(G, 'vent')) {
    v.off = !on_; if (v.cd > 0) v.cd -= dt;
    if (!on_ || v.cd > 0 || S.flight || h.dead || !near(h, v, v.r)) continue;
    const m = Math.hypot(G.input.mx, G.input.mz), c = LAND[v.land];
    const ang = m > 0.1 ? Math.atan2(G.input.mz, G.input.mx) : Math.atan2(c.z - h.z, c.x - h.x);
    const to = landingSpot(G, ang, range(G, 9, 11), c);
    v.cd = G.boss ? 8 : 3; S.flight = { x: h.x, z: h.z, x2: to.x, z2: to.z, t: 0, dur: 0.7 }; h.airborne = 0.7;
    emit(G, 'launch', { x: h.x, z: h.z, x2: to.x, z2: to.z });
  }
}

function briar(G, dt) {
  const S = G.isle, h = G.hero, on_ = active(G, 'briar');
  const bite = (S.thorn -= dt) <= 0; if (bite) S.thorn = 0.5;
  const hit = new Set();
  for (const b of propsOf(G, 'bramble')) {
    b.off = !on_;
    if (!on_ || b.regrow > 0 || b.burning > 0) continue;
    for (const e of foes(G, b, b.r - 0.3)) { applyStatus(G, e, 'snare', 0.3); hit.add(e); }
  }
  if (bite) for (const e of hit) damageEnemy(G, e, heroDmg(G) * 0.12, { src: 'land' });
  for (const b of propsOf(G, 'bush')) {
    b.off = !on_;
    if (!on_) continue;
    if (!b.ripe && (b.wait -= dt) <= 0) b.ripe = true;
    if (b.ripe && !h.dead && !(h.airborne > 0) && near(h, b, 1)) { b.ripe = false; b.wait = 14; addPickup(G, 'berry', 22, b.x, b.z); }
  }
}

function frost(G) {
  const h = G.hero, on_ = active(G, 'frost'), ice = on_ && !(h.airborne > 0) && landAt(h.x, h.z)?.id === 'frost';
  h.slide = ice ? 0.75 : 0; h.speedMul = ice ? 1.25 : 1;
  if (on_) for (const e of G.enemies) if (!e.dead && landAt(e.x, e.z)?.id === 'frost') applyStatus(G, e, 'chill', 0.4);
}

function spores(G, dt) {
  const on_ = active(G, 'spore');
  for (const m of propsOf(G, 'mushroom')) {
    m.off = !on_;
    if (m.fuse > 0) { if ((m.fuse -= dt) <= 0) { m.fuse = 0; m.wait = 9; explode(G, m.x, m.z); } }
    else if (!m.ready && (m.wait -= dt) <= 0) m.ready = true;
  }
}

export function onBladeHit(G, x, z, r, heavy) {
  const p = { x, z };
  for (const m of propsOf(G, 'mushroom')) if (m.ready && active(G, 'spore') && near(m, p, r + m.r)) light(m, 0.55);
  if (G.hero.heat > 0) hotBlade(G, x, z, r);
  if (!heavy || !active(G, 'frost')) return;
  // includes enemies this very swing has just killed: their ice still shatters
  for (const e of G.enemies.filter((e) => e.chill > 0 && near(e, p, r + e.r) && landAt(e.x, e.z)?.id === 'frost')) {
    e.chill = 0;
    emit(G, 'boom', { x: e.x, z: e.z, r: 1.8, kind: 'shatter' });
    hurtAround(G, e.x, e.z, 1.8, 1.5, 5);
  }
}

function forge(G, dt) {
  const h = G.hero;
  let heat = Math.max(0, h.heat - dt); // lands owns the countdown
  for (const a of propsOf(G, 'anvil')) {
    a.off = !active(G, 'forge');
    if (a.off || h.dead || !near(h, a, 3)) continue;
    if (heat <= 0) emit(G, 'bladeHot', {});
    heat = HEAT;
  }
  h.heat = heat;
}

/** Sky strike on an enemy (or, with a quarry, on a closer ore). Returns false if there is no target. */
function strikeBolt(G) {
  const h = G.hero;
  const e = nearest(foes(G, h, 9), h);
  const ore = active(G, 'quarry') && nearest(G.ores.filter((o) => !o.dead && !o.charged && active(G, o.land) && near(o, h, 9)), h);
  if (ore && (!e || Math.hypot(ore.x - h.x, ore.z - h.z) < Math.hypot(e.x - h.x, e.z - h.z))) {
    ore.charged = true; emit(G, 'bolt', { x: ore.x, z: ore.z, x2: ore.x, z2: ore.z, chain: 0 });
    return true;
  }
  if (!e) return false;
  const chain = foes(G, e, 4).filter((o) => o !== e).slice(0, 2);
  for (const [i, t] of [e, ...chain].entries()) {
    const from = i ? e : t;
    emit(G, 'bolt', { x: from.x, z: from.z, x2: t.x, z2: t.z, chain: i, e: t }); // before damage: combos read the target's state
    damageEnemy(G, t, heroDmg(G) * (i ? 1.8 : 3), { src: 'land' });
  }
  return true;
}
function spire(G, walked) {
  const S = G.isle, on_ = active(G, 'spire');
  if (on_) S.charge = Math.min(1, S.charge + walked / BOLT_WALK);
  if (on_ && S.charge >= 1 && !G.hero.dead && strikeBolt(G)) S.charge = 0;
  for (const t of propsOf(G, 'tower')) { t.off = !on_; t.charge = S.charge; }
}

function wisps(G, dt) {
  const h = G.hero;
  for (const w of G.allies) {
    if (w.kind !== 'wisp' || w.dead) continue;
    w.t += dt; w.cd -= dt;
    if (w.t >= w.life || !active(G, 'barrow')) { w.dead = true; continue; }
    const e = nearest(foes(G, h, 10), w);
    const a = w.id * 2.4 + w.t * 1.5;
    const tx = e ? e.x : h.x + Math.cos(a) * 1.8, tz = e ? e.z : h.z + Math.sin(a) * 1.8;
    const d = Math.hypot(tx - w.x, tz - w.z);
    w.face = Math.atan2(tz - w.z, tx - w.x);
    const stop = e ? e.r + 0.4 : 0;
    if (d > stop) { const s = Math.min(d - stop, 7 * dt); w.x += Math.cos(w.face) * s; w.z += Math.sin(w.face) * s; }
    if (!e || w.cd > 0 || d > e.r + 0.7) continue;
    w.cd = 0.8;
    if (w.carry) { w.dead = true; trigger(G, 'spores'); explode(G, e.x, e.z); }
    else damageEnemy(G, e, heroDmg(G) * 0.7, { src: 'ally' });
  }
}
function onKill(G, { e, x, z }) {
  if (e.boss || !active(G, 'barrow') || !near(G.hero, { x, z }, 9)) return;
  if (landAt(x, z)?.id !== 'barrow' && rand(G) >= 0.35) return;
  after(G, 0.6, () => {
    if (!active(G, 'barrow') || G.allies.filter((a) => a.kind === 'wisp' && !a.dead).length >= 5) return;
    G.allies.push({ id: nid(G), kind: 'wisp', x, z, px: x, pz: z, face: 0, t: 0, life: 12, cd: 0.4 });
    emit(G, 'rise', { x, z });
  });
}

function moon(G) {
  const on_ = active(G, 'moon'), F = G.flags.lands;
  let u = 0, full = false;
  if (G.lands.moon.owned) {
    F.moonAt ??= G.t - (MOON_DARK - 6); // first full moon 6 s after claiming
    u = (G.t - F.moonAt) % (MOON_DARK + MOON_FULL); full = on_ && u >= MOON_DARK;
  }
  const rise = (u - MOON_DARK + 3) / 3, set = G.t - (F.moonAt ?? G.t) > MOON_DARK ? 1 - u / 2 : 0;
  G.moon = on_ ? Math.max(0, Math.min(1, rise), set) : 0;
  G.flags.lootMul = full ? 2 : 1;
  if (full !== G.isle.full) { G.isle.full = full; emit(G, 'moonFull', { on: full }); }
  for (const w of propsOf(G, 'well')) w.off = !on_;
}

function sync(G) {
  const sig = LANDS.map((l) => +G.lands[l.id].owned).join('');
  if (sig !== G.isle.sig) { G.isle.sig = sig; syncProps(G); syncPads(G); }
}

export function init(G) {
  G.isle = { sig: '', dwell: 0, stream: 0, outAt: {}, flight: null, toss: null, thorn: 0, charge: 0, full: false, lx: G.hero.x, lz: G.hero.z };
  G.flags.lands ||= {};
  G.flags.lands.order ||= LANDS.filter((l) => l.id !== 'hearth' && G.lands[l.id].owned).map((l) => l.id);
  G.moon = 0; G.flags.lootMul = 1; G.pads = [];
  on(G, 'enemyKilled', (ev) => onKill(G, ev));
  sync(G);
}

export function update(G, dt) {
  const S = G.isle, h = G.hero;
  const step = Math.hypot(h.x - S.lx, h.z - S.lz), walked = step < 1 && !h.dead ? step : 0; // jumps (respawn, dash) do not charge
  sync(G);
  beacons(G, dt);
  flight(G, dt);
  vents(G, dt);
  if (S.toss && !S.flight) { moveOnLand(G, h, S.toss.vx * dt, S.toss.vz * dt); if ((S.toss.t -= dt) <= 0) S.toss = null; }
  pay(G, dt);
  sync(G);
  price(G);
  briar(G, dt);
  frost(G);
  spores(G, dt);
  forge(G, dt);
  spire(G, walked);
  wisps(G, dt);
  moon(G);
  S.lx = h.x; S.lz = h.z;
}
