// Hero: movement, auto attack / mining, health, death. Contract: docs/INTERFACES.md
import { HERO, BEACON } from './balance.js';
import { emit, on, clamp, dist, angTo, angDiff, moveOnLand, applyStatus, damageEnemy, healHero, heroDmg, ownedCount } from './core.js';
import * as lands from './lands.js';
import * as mining from './mining.js';

const ARC = (200 * Math.PI) / 360; // half angle of hits 1 and 2
const ACCEL = 0.08, ICE_ACCEL = 0.7, CHAIN_RESET = 1.2;
const maxHpFor = (G) => HERO.hp + HERO.hpPerLand * ownedCount(G);

export function init(G) {
  on(G, 'nearMiss', () => healHero(G, HERO.dodgeHeal)); // dodging late pays, standing still never does
  const h = G.hero;
  h.maxHp = maxHpFor(G); h.hp = Math.min(h.hp, h.maxHp);
  h.atkT = 0; h.deadT = 0; h.lunge = 0; h.dash = 0; h.moving = false; h.mineTarget = null;
}

export function update(G, dt) {
  const h = G.hero, max = maxHpFor(G);
  if (max > h.maxHp) { if (!h.dead) h.hp += max - h.maxHp; h.maxHp = max; }
  if (h.dead) {
    h.moving = false; h.mineTarget = null;
    if (!h.deadT) G.res.ember = Math.floor(G.res.ember * (1 - HERO.deathLoss)); // now, so the UI can show the loss
    if ((h.deadT += dt) >= HERO.respawn) respawn(G);
    return;
  }
  if (h.iframe > 0) h.iframe -= dt;
  if (h.ghost > 0) h.ghost -= dt;
  h.sinceHit += dt;
  if (h.sinceHit > HERO.regenDelay) healHero(G, (Math.hypot(h.x, h.z) < 5 ? HERO.regenHearth : HERO.regen) * dt);
  h.atkT -= dt;
  if (h.airborne > 0) { h.vx = h.vz = h.lunge = 0; h.moving = false; h.mineTarget = null; return; } // lands.js flies him
  if (h.dash > 0) { h.vx = h.vz = h.lunge = 0; } else move(G, dt); // skills.js moves him while dashing
  act(G);
}

function move(G, dt) {
  const h = G.hero, speed = HERO.speed * (h.speedMul ?? 1);
  let { mx, mz } = G.input;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const dvx = mx * speed - h.vx, dvz = mz * speed - h.vz, dv = Math.hypot(dvx, dvz);
  const k = dv ? Math.min(1, ((speed / (ACCEL + (h.slide || 0) * ICE_ACCEL)) * dt) / dv) : 0;
  h.vx += dvx * k; h.vz += dvz * k;
  let dx = h.vx * dt, dz = h.vz * dt;
  if (h.lunge > 0) { h.lunge -= dt; dx += Math.cos(h.swing.ang) * 4 * dt; dz += Math.sin(h.swing.ang) * 4 * dt; }
  if ((dx || dz) && !moveOnLand(G, h, dx, dz)) h.vx = h.vz = 0;
  for (const o of G.ores) {
    const ox = h.x - o.x, oz = h.z - o.z, d = Math.hypot(ox, oz), over = o.r + h.r * 0.8 - d;
    if (over <= 0 || o.dead) continue;
    const nx = d ? ox / d : 1, nz = d ? oz / d : 0;
    const side = -nz * h.vx + nx * h.vz < 0 ? -1 : 1; // the sideways nudge keeps a head-on walk from sticking
    moveOnLand(G, h, nx * over - nz * side * over * 0.8, nz * over + nx * side * over * 0.8);
  }
  h.moving = Math.hypot(h.vx, h.vz) > 0.4;
  if (h.moving && len > 0.05) h.face = Math.atan2(mz, mx);
}

function nearest(G, list, reach, ok) {
  let best = null, bd = Infinity;
  for (const o of list) {
    if (o.dead || !ok(o)) continue;
    const d = dist(G.hero, o) - o.r;
    if (d < reach && d < bd) { best = o; bd = d; }
  }
  return best;
}

function act(G) {
  const h = G.hero;
  const foe = nearest(G, G.enemies, HERO.atkRange, (e) => !e.invuln);
  const ore = foe ? null : nearest(G, G.ores, 2, (o) => o.hp > 0);
  h.mineTarget = ore;
  const target = foe || ore;
  if (!target) return;
  h.face = angTo(h, target);
  if (h.atkT > 0) return;
  h.atkT = HERO.atkPeriod;
  const n = !h.swing || G.t - h.swing.t > CHAIN_RESET ? 1 : (h.swing.n % 3) + 1;
  const heavy = n === 3, ang = h.face, hot = h.heat > 0, range = HERO.atkRange + (heavy ? 0.6 : 0);
  h.swing = { n, ang, t: G.t };
  emit(G, 'swing', { n, ang, x: h.x, z: h.z, heavy, hot });
  if (heavy && dist(h, target) > target.r + 1) h.lunge = 0.1;
  if (foe) {
    const dmg = heroDmg(G) * (heavy ? HERO.heavyMul : 1), push = heavy ? 9 : 3;
    for (const e of G.enemies) {
      const d = dist(h, e), a = angTo(h, e);
      if (e.dead || d >= range + e.r || (!heavy && d > e.r + 0.6 && Math.abs(angDiff(a, ang)) > ARC)) continue;
      const done = damageEnemy(G, e, dmg, { src: 'blade', heavy, kx: Math.cos(a) * push, kz: Math.sin(a) * push });
      G.stats.heroDmg += done;
      if (done && hot) applyStatus(G, e, 'burn', 2.5);
    }
  } else {
    mining.hitOre?.(G, ore, HERO.mineDmg * (heavy ? HERO.heavyMul : 1));
    emit(G, 'mineHit', { o: ore, x: ore.x, z: ore.z });
    if (ore.dead || ore.hp <= 0) h.mineTarget = null;
  }
  lands.onBladeHit?.(G, h.x, h.z, range, heavy);
}

function respawn(G) {
  const h = G.hero, c = G.lands.hearth;
  Object.assign(h, { dead: false, deadT: 0, x: c.x, z: c.z + 2.5, px: c.x, pz: c.z + 2.5, vx: 0, vz: 0, hp: h.maxHp,
    ghost: 2, iframe: 0, heat: 0, airborne: 0, lunge: 0, dash: 0, sinceHit: 99 });
  const clear = BEACON.relight + 6;
  for (const e of G.enemies) {
    const d = dist(e, c);
    if (e.boss || d >= clear) continue;
    const a = d ? angTo(c, e) : 0;
    e.x = c.x + Math.cos(a) * clear; e.z = c.z + Math.sin(a) * clear;
  }
  emit(G, 'heroRespawn', { x: h.x, z: h.z });
}
