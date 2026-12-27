// The final fight. Specification: docs/SPOILERS.md.
import { TAU, LANDS, dist, angTo, rand, emit, on, novelty, addTelegraph, damageBeacon, dropLoot, statusSpeed, nid } from './core.js';
import { BOSS } from './balance.js';
import { spawnRing } from './enemies.js';

const ARMOR = 0.35;
const DMG = { crownfall: 42, reap: 28, decree: 34, verdict: 28 };
const PHASE1 = ['crownfall', 'reap', 'decree'];

export function spawnBoss(G) {
  if (G.boss) return G.boss;
  const { x, z } = G.lands.throne;
  const e = { id: nid(G), kind: 'boss', boss: true, name: "Nobody's King", x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0,
    face: angTo({ x, z }, G.hero), t: 0, st: 0, state: 'intro', phase: 1, armor: ARMOR, invuln: true, dead: false,
    hp: BOSS.hp, maxHp: BOSS.hp, r: BOSS.r, speed: BOSS.speed, dmg: 0, ember: 0, elite: false,
    attack: null, last: null, bag: [], chain: 0, rest: 0.8, tgs: [] };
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

function jump(G, e, windup) {
  const h = G.hero;
  e.from = { x: e.x, z: e.z }; e.to = { x: h.x, z: h.z }; e.leapT = windup; e.face = angTo(e, h);
  set(e, 'leap');
  cast(G, e, { shape: 'circle', x: h.x, z: h.z, r: 3.4, windup, dmg: DMG.crownfall });
}

function fan(G, e, offset, windup) {
  for (let i = 0; i < e.lines; i++)
    cast(G, e, { shape: 'line', x: e.x, z: e.z, ang: e.aim + (i - (e.lines - 1) / 2) * 0.5 + offset, len: 16, w: 1.3, windup, dmg: DMG.verdict });
}

function attack(G, e, name) {
  const h = G.hero, a = angTo(e, h), p2 = e.phase === 2;
  e.attack = e.last = name; e.face = e.aim = a; e.tgs = [];
  emit(G, 'bossAttack', { name });
  if (name === 'crownfall') { e.chain = p2 ? 2 + Math.floor(rand(G) * 2) : 1; return jump(G, e, 1.1); }
  set(e, 'windup');
  if (name === 'reap') { // two overlapping swings, both cover the hero's spot, the back stays safe
    const side = rand(G) < 0.5 ? 0.45 : -0.45;
    [side, -side].forEach((o, i) => cast(G, e, { shape: 'cone', x: e.x, z: e.z, ang: a + o, half: 1.15, r: 6, windup: 0.9 + i * 0.55, dmg: DMG.reap }));
    e.dur = 1.55;
  } else if (name === 'decree') { // gaps lie beside the hero, never on him
    const o = (rand(G) < 0.5 ? 1 : -1) * (0.65 + rand(G) * 0.35);
    for (let i = 0; i < (p2 ? 2 : 1); i++) {
      const g = a + o * (1 + i * 0.4);
      cast(G, e, { shape: 'ring', x: e.x, z: e.z, r1: 13, speed: 6.5, w: 1, windup: 0.9 + i * 0.7, dmg: DMG.decree,
        gaps: [{ ang: g, half: 0.38 }, { ang: g + Math.PI, half: 0.38 }] });
    }
    e.dur = p2 ? 2.3 : 1.6;
  } else {
    e.lines = 3 + Math.floor(rand(G) * 3); e.second = false; fan(G, e, 0, 1); e.dur = 1.9;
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
  if (h.dead) return approach(G, e, G.lands.hearth, 3, dt);
  if (e.state === 'wait') { e.rest = 1.5; set(e, 'walk'); }
  if (e.state !== 'intro') G.stats.bossTime += dt;
  if (e.phase === 1 && e.hp <= e.maxHp * BOSS.phase2At) return enrage(G, e);
  const p2 = e.phase === 2;
  if (e.state === 'intro' || e.state === 'rage') {
    if (e.st >= (e.state === 'intro' ? 2 : 2.5)) { e.invuln = false; e.rest = 0.8; set(e, 'walk'); }
  } else if (e.state === 'walk') {
    approach(G, e, h, 3, dt);
    if (e.st < e.rest) return;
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
    const k = Math.min(1, e.st / e.leapT);
    e.x = e.from.x + (e.to.x - e.from.x) * k; e.z = e.from.z + (e.to.z - e.from.z) * k;
    if (k < 1) return;
    if (!e.attack) { e.rest = 0.4; return set(e, 'walk'); }
    if (--e.chain > 0) jump(G, e, 1); else set(e, 'open');
  } else if (e.state === 'windup') {
    if (e.attack === 'verdict' && !e.second && e.st >= 1) { e.second = true; fan(G, e, 0.25, 0.8); }
    if (e.st >= e.dur) set(e, 'open');
  } else if (e.state === 'open') {
    // step off the hero after landing on him
    const d = dist(e, h);
    if (d < e.r + h.r) { const a = d > 0.01 ? angTo(h, e) : e.face + Math.PI; e.x += Math.cos(a) * 4 * dt; e.z += Math.sin(a) * 4 * dt; }
    if (e.st >= (p2 ? 1.5 : 1.7)) { e.rest = p2 ? 0.6 : 1; set(e, 'walk'); }
  }
}
