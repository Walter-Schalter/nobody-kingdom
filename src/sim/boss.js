// The final fight. Specification: docs/SPOILERS.md.
import { TAU, LANDS, dist, angTo, angDiff, clamp, rand, emit, on, novelty, addTelegraph, damageBeacon, dropLoot, statusSpeed, nid } from './core.js';
import { BOSS } from './balance.js';
import { spawnRing } from './enemies.js';

const ARMOR = 0.35;
const DMG = { crownfall: 42, reap: 28, decree: 34, verdict: 28 };
const PHASE1 = ['crownfall', 'reap', 'decree'];
// Crownfall follows the hero, then locks where he is heading and stays still for LOCKED s
const LOCKED = 0.85, CROWN_R = 3, KIN_RANGE = 8, KIN_PULL = 0.6;

export function spawnBoss(G) {
  if (G.boss) return G.boss;
  const { x, z } = G.lands.throne;
  const e = { id: nid(G), kind: 'boss', boss: true, name: "Nobody's King", x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0,
    face: angTo({ x, z }, G.hero), t: 0, st: 0, state: 'intro', phase: 1, armor: ARMOR, invuln: true, dead: false,
    hp: BOSS.hp, maxHp: BOSS.hp, r: BOSS.r, speed: BOSS.speed, dmg: 0, ember: 0, elite: false,
    attack: null, last: null, bag: [], chain: 0, rest: 0.8, tgs: [], decoy: null, mv: { vx: 0, vz: 0, w: 0, th: null } };
  G.enemies.push(e); G.boss = e;
  emit(G, 'spawn', { e }); emit(G, 'bossSpawn'); emit(G, 'bossIntro'); novelty(G, 'boss');
  return e;
}

export function init(G) {
  on(G, 'heroDied', () => { // he recovers to the start of the current phase
    const e = G.boss;
    if (!e || e.dead) return;
    (G.flags.boss ||= { falls: 0 }).falls++;
    cancel(G, e); e.invuln = false; e.next = null; e.hp = e.maxHp * (e.phase === 2 ? BOSS.phase2At : 1); set(e, 'wait');
  });
  on(G, 'enemyKilled', ({ e }) => {
    if (!e.boss) return;
    cancel(G, e); G.boss = null;
    emit(G, 'bossDown', { x: e.x, z: e.z });
    for (let i = 0; i < 6; i++) dropLoot(G, 'ember', 25, e.x, e.z);
  });
}

const set = (e, state) => { e.state = state; e.st = 0; e.armor = state === 'open' ? 1 : ARMOR; };
function cancel(G, e) {
  for (const tg of e.tgs) if (!tg.dead) { tg.dead = true; emit(G, 'telegraphCancel', { tg }); }
  e.tgs = [];
}
const mercy = (G) => 1 - Math.min(BOSS.mercyMax, BOSS.mercy * (G.flags.boss?.falls || 0));
function cast(G, e, o) { const tg = addTelegraph(G, { owner: e, ...o, dmg: o.dmg * mercy(G) }); e.tgs.push(tg); return tg; }

/** Random order, all kinds before a repeat, never the same twice in a row. */
function draw(G, e) {
  if (!e.bag.some((a) => a !== e.last)) {
    const all = e.phase === 2 ? [...PHASE1, 'verdict'] : [...PHASE1];
    while (all.length) e.bag.push(all.splice(Math.floor(rand(G) * all.length), 1)[0]);
  }
  return e.bag.splice(e.bag.findIndex((a) => a !== e.last), 1)[0];
}

/** Watch how the hero moves: velocity and how steadily his heading turns. */
function track(G, e, dt) {
  const h = G.hero, m = e.mv, vx = (h.x - h.px) / dt, vz = (h.z - h.pz) / dt, v = Math.hypot(vx, vz);
  if (v > 9) return; // dash, flight or respawn says nothing about his path
  const th = v > 1 ? Math.atan2(vz, vx) : null;
  const rate = th === null || m.th === null ? 0 : clamp(angDiff(th, m.th) / dt, -4, 4);
  m.w += (rate - m.w) * Math.min(1, dt / 0.4);
  m.vx = vx; m.vz = vz; m.th = th;
}
/** Where an attack aimed t seconds ahead should go: along his curve, or at the stone kin that drew it. */
function aim(G, e, t) {
  const h = G.hero, { vx, vz, w, th } = e.mv;
  if (e.decoy) return { x: e.decoy.x, z: e.decoy.z };
  if (th === null) return { x: h.x, z: h.z };
  const v = Math.hypot(vx, vz), k = t * e.lead;
  if (Math.abs(w) < 0.15) return { x: h.x + vx * k, z: h.z + vz * k };
  return { x: h.x + (v / w) * (Math.sin(th + w * k) - Math.sin(th)), z: h.z - (v / w) * (Math.cos(th + w * k) - Math.cos(th)) };
}

function jump(G, e, windup) {
  const t = e.decoy || G.hero;
  e.from = { x: e.x, z: e.z }; e.to = { x: t.x, z: t.z }; e.leapT = windup; e.face = angTo(e, t);
  set(e, 'leap'); e.locked = false;
  e.crown = cast(G, e, { shape: 'circle', x: t.x, z: t.z, r: CROWN_R, windup, dmg: DMG.crownfall });
}
function steerCrown(G, e) {
  if (e.locked) return;
  const lock = e.leapT - LOCKED;
  e.locked = e.st >= lock;
  e.to = aim(G, e, e.locked ? LOCKED : 0);
  e.crown.x = e.to.x; e.crown.z = e.to.z;
}

/** Lines of the Verdict: one on the hero, one where he is heading, the rest fanned to the other side. */
function fan(G, e, offset, windup) {
  const now = angTo(e, e.decoy || G.hero) + offset, lead = angTo(e, aim(G, e, windup));
  const side = angDiff(lead, now) < 0 ? -0.5 : 0.5;
  const angs = [now, lead];
  for (let i = 1; angs.length < e.lines; i++) angs.push(now - side * i);
  for (const ang of angs) cast(G, e, { shape: 'line', x: e.x, z: e.z, ang, len: 16, w: 1.3, windup, dmg: DMG.verdict });
}

function attack(G, e, name) {
  const h = G.hero, p2 = e.phase === 2;
  const kin = G.decoys.find((d) => !d.dead && dist(d, e) < KIN_RANGE);
  e.decoy = kin && name !== 'decree' && rand(G) < KIN_PULL ? kin : null;
  e.lead = 0.75 + rand(G) * 0.3;
  const a = angTo(e, e.decoy || h);
  e.attack = e.last = name; e.face = a; e.tgs = [];
  emit(G, 'bossAttack', { name });
  if (name === 'crownfall') { e.chain = p2 ? 2 + Math.floor(rand(G) * 2) : 1; return jump(G, e, 1.4); }
  set(e, 'windup');
  if (name === 'reap') { // two swings, the second where he would be by then; the back stays safe
    const side = rand(G) < 0.5 ? 0.3 : -0.3;
    [side, -side].forEach((o, i) => {
      const windup = 0.9 + i * 0.55;
      cast(G, e, { shape: 'cone', x: e.x, z: e.z, ang: angTo(e, aim(G, e, windup)) + o, half: 1.15, r: 6, windup, dmg: DMG.reap });
    });
    e.dur = 1.55;
  } else if (name === 'decree') { // gaps lie beside the place he is heading to, never on it
    const o = (rand(G) < 0.5 ? 1 : -1) * (0.65 + rand(G) * 0.35);
    for (let i = 0; i < (p2 ? 2 : 1); i++) {
      const windup = 0.9 + i * 0.7, g = angTo(e, aim(G, e, windup + dist(e, h) / 6.5)) + o * (1 + i * 0.4);
      cast(G, e, { shape: 'ring', x: e.x, z: e.z, r1: 13, speed: 6.5, w: 1, windup, dmg: DMG.decree,
        gaps: [{ ang: g, half: 0.38 }, { ang: g + Math.PI, half: 0.38 }] });
    }
    e.dur = p2 ? 2.3 : 1.6;
  } else {
    e.lines = 3 + Math.floor(rand(G) * 3); e.second = false; fan(G, e, 0, 1); e.dur = 1.95;
  }
}

function approach(G, e, to, stop, dt) {
  if (dist(e, to) <= stop) return;
  const a = angTo(e, to), v = e.speed * (e.phase === 2 ? 1.2 : 1) * statusSpeed(e) * dt;
  e.face = a; e.x += Math.cos(a) * v; e.z += Math.sin(a) * v;
}

function enrage(G, e) {
  cancel(G, e);
  e.phase = 2; e.invuln = true; e.bag = ['verdict']; set(e, 'rage');
  emit(G, 'bossPhase', { n: 2 });
  const lit = LANDS.filter((l) => l.id !== 'hearth' && G.lands[l.id].owned && G.lands[l.id].lit);
  for (let i = 0; i < 2 && lit.length; i++) damageBeacon(G, lit.splice(Math.floor(rand(G) * lit.length), 1)[0].id, 1e6);
  for (let i = 0; i < 4; i++) spawnRing(G, 'shade', { ang: (i * TAU) / 4 });
}

export function update(G, dt) {
  const e = G.boss, h = G.hero;
  if (!e || e.dead) return;
  e.t += dt; e.st += dt;
  track(G, e, dt);
  if (h.dead) return approach(G, e, G.lands.hearth, 3, dt);
  if (e.state === 'wait') { e.rest = 1.5; set(e, 'walk'); }
  if (e.state !== 'intro') G.stats.bossTime += dt;
  if (e.phase === 1 && e.hp <= e.maxHp * BOSS.phase2At) return enrage(G, e);
  const p2 = e.phase === 2;
  if (e.state === 'intro' || e.state === 'rage') {
    if (e.st >= (e.state === 'intro' ? 2 : 2.5)) { e.invuln = false; e.rest = 0.8; set(e, 'walk'); }
  } else if (e.state === 'walk') {
    approach(G, e, h, 3, dt);
    if (e.st < e.rest || h.airborne > 0) return; // no swinging at someone in mid air
    const d = dist(e, h);
    if (d > 9) {
      if (e.last !== 'crownfall') return attack(G, e, 'crownfall');
      const a = angTo(h, e); // plain leap closer, harmless
      e.from = { x: e.x, z: e.z }; e.to = { x: h.x + Math.cos(a) * 4, z: h.z + Math.sin(a) * 4 }; e.leapT = 0.8; e.chain = 0; e.attack = null;
      e.face = angTo(e, h);
      return set(e, 'leap');
    }
    e.next ||= draw(G, e);
    if (e.next === 'reap' && d > 5.5) {
      if (e.st < e.rest + 1.2) return;
      e.bag.unshift('reap'); e.next = e.last === 'crownfall' ? 'decree' : 'crownfall';
    }
    const name = e.next; e.next = null;
    attack(G, e, name);
  } else if (e.state === 'leap') {
    if (e.attack) steerCrown(G, e);
    const k = Math.min(1, e.st / e.leapT);
    e.x = e.from.x + (e.to.x - e.from.x) * k; e.z = e.from.z + (e.to.z - e.from.z) * k;
    if (k < 1) return;
    if (!e.attack) { e.rest = 0.4; return set(e, 'walk'); }
    if (--e.chain > 0) jump(G, e, 1.3); else set(e, 'open');
  } else if (e.state === 'windup') {
    if (e.attack === 'verdict' && !e.second && e.st >= 1) { e.second = true; fan(G, e, 0.25, 0.85); }
    if (e.st >= e.dur) set(e, 'open');
  } else if (e.state === 'open') {
    // step off the hero after landing on him
    const d = dist(e, h);
    if (d < e.r + h.r) { const a = d > 0.01 ? angTo(h, e) : e.face + Math.PI; e.x += Math.cos(a) * 4 * dt; e.z += Math.sin(a) * 4 * dt; }
    if (e.st >= (p2 ? 1.5 : 1.7)) { e.rest = p2 ? 0.6 : 1; set(e, 'walk'); }
  }
}
