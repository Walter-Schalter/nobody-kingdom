// Test player. Sees only what a player sees, reacts with a delay, writes nothing but G.input.
import { landAt, LAND, dist, isWalkable, insideTelegraph, ownedCount, TAU } from '../sim/core.js';
import { neighbors } from '../sim/landdefs.js';

const HEX_EDGE = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

/** Next point to walk to on the way from hero to target across owned land. */
function route(G, h, t) {
  const a = landAt(h.x, h.z), b = landAt(t.x, t.z);
  if (!a || !b || a === b || !G.lands[a.id].owned || !G.lands[b.id].owned) return t;
  const prev = new Map([[a.id, null]]), queue = [a];
  while (queue.length) {
    const c = queue.shift(); if (c === b) break;
    for (const n of neighbors(c.id)) if (G.lands[n.id].owned && !prev.has(n.id)) { prev.set(n.id, c); queue.push(n); }
  }
  if (!prev.has(b.id)) return t;
  let n = b; while (prev.get(n.id) !== a) n = prev.get(n.id);
  const e = HEX_EDGE(a, n);
  return dist(h, e) < 1.2 ? n : e;
}

/** opts: skill, react (s), sloppy (share of telegraphs it overlooks), order (preferred land ids), idle */
export function createBot({ skill = 'rift', react = 0.28, sloppy = 0.12, order = null, idle = false } = {}) {
  let wander = null, wanderT = 0, avoidStuck = 0, lastX = 0, lastZ = 0, stuck = 0, goal = '';
  const seen = new Map(); let r = 1234567;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const bot = (G) => {
    const h = G.hero, inp = G.input; inp.mx = inp.mz = 0; inp.skill = false;
    if (idle || h.dead) return;
    const danger = (p, look) => {
      let d = 0;
      for (const tg of G.telegraphs) {
        if (!seen.has(tg.id)) seen.set(tg.id, rnd() < sloppy);
        if (seen.get(tg.id) || tg.t < react || !tg.dmg) continue;
        if (tg.shape === 'ring') {
          if (!tg.fired) continue;
          const when = (dist(p, tg) - tg.rad) / tg.speed;
          if (when > -0.15 && when < 0.7) { const a = Math.atan2(p.z - tg.z, p.x - tg.x); if (!(tg.gaps || []).some((g) => Math.abs(Math.atan2(Math.sin(a - g.ang), Math.cos(a - g.ang))) < g.half * 0.8)) d += 1; }
        } else if (insideTelegraph(tg, { x: p.x, z: p.z, r: 0.9 })) d += 2;
      }
      for (const q of G.projectiles) if (!q.friendly) {
        const t = Math.max(0, Math.min(look + 0.35, ((p.x - q.x) * q.vx + (p.z - q.z) * q.vz) / (q.vx ** 2 + q.vz ** 2)));
        if (Math.hypot(q.x + q.vx * t - p.x, q.z + q.vz * t - p.z) < 0.9) d += 1.2;
      }
      return d;
    };
    const near = (rad, p = h) => G.enemies.filter((e) => !e.dead && !e.invuln && dist(e, p) < rad + e.r);
    const s = G.skill, B = G.boss, foes = near(12).sort((a, b) => dist(a, h) - dist(b, h));

    // --- goal
    let t = null, hold = 0; goal = 'wander';
    const rare = G.pickups.find((p) => p.kind === 'shiny' || p.kind === 'void');
    const out = Object.keys(G.lands).filter((id) => G.lands[id].owned && !G.lands[id].lit).map((id) => LAND[id]);
    const pads = G.pads.filter((p) => G.res.ember + p.paid[0] >= p.cost[0] && G.res.ore + p.paid[1] >= p.cost[1]);
    if (order) pads.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); else pads.sort((a, b) => dist(a, h) - dist(b, h));
    const ped = G.pedestals.find((p) => p.id === skill);
    const needOre = G.pads.length && G.pads.every((p) => G.res.ore + p.paid[1] < p.cost[1]);
    const raider = G.enemies.filter((e) => e.kind === 'raider').sort((a, b) => dist(a, h) - dist(b, h))[0];
    if (h.hp < h.maxHp * 0.3 && !B && G.phase === 'play') {
      const bush = G.props.filter((p) => p.kind === 'bush' && p.ripe).sort((a, b) => dist(a, h) - dist(b, h))[0];
      t = bush || LAND.hearth; hold = bush ? 0.2 : 2; goal = 'heal';
    } else if (rare && dist(rare, h) < 14) { t = rare; goal = 'rare'; }
    else if (B) { t = B.hp > 0 ? B : null; hold = B.r + 1.5; goal = 'boss'; }
    else if (s.unlocked && s.id !== skill && ped) { t = ped; hold = 0.2; goal = 'pedestal'; }
    else if (pads.length && G.phase === 'play') { t = pads[0]; hold = 0.3; goal = 'pad ' + pads[0].id; }
    else if (raider && isNearLand(G, raider)) { t = raider; hold = 1.8; goal = 'raider'; }
    else if (out.length && foes.length < 4) { t = out.sort((a, b) => dist(a, h) - dist(b, h))[0]; hold = 1; goal = 'relight'; }
    else {
      const ore = G.ores.slice().sort((a, b) => dist(a, h) - dist(b, h))[0];
      if (needOre && ore && foes.filter((e) => dist(e, h) < 4).length < 3) { t = ore; hold = ore.r + 1.1; goal = 'ore'; }
      else if (foes[0]) { t = foes[0]; hold = 1.7; goal = 'fight'; }
    }
    if (!t) {
      wanderT -= 1 / 60;
      if (!wander || wanderT < 0 || dist(wander, h) < 1.5) { const own = Object.keys(G.lands).filter((id) => G.lands[id].owned); wander = LAND[own[Math.floor(rnd() * own.length)]]; wanderT = 6; }
      t = wander;
    }
    // --- steer
    let mx = 0, mz = 0; const wp = route(G, h, t), d = dist(h, wp);
    if (wp !== t || d > hold) { mx = (wp.x - h.x) / (d || 1); mz = (wp.z - h.z) / (d || 1); }
    if (goal === 'heal' && foes[0] && dist(foes[0], h) < 3) { mx -= ((foes[0].x - h.x) / dist(foes[0], h)) * 1.2; mz -= ((foes[0].z - h.z) / dist(foes[0], h)) * 1.2; }
    // stuck: sidestep for a moment
    if (Math.hypot(mx, mz) > 0.5 && Math.hypot(h.x - lastX, h.z - lastZ) < 0.02) stuck++; else stuck = Math.max(0, stuck - 2);
    lastX = h.x; lastZ = h.z;
    if (stuck > 25) { avoidStuck = 40; stuck = 0; bot.stucks++; }
    if (avoidStuck-- > 0) [mx, mz] = [-mz + mx * 0.3, mx + mz * 0.3];
    // --- dodge
    const step = 0.45 * 6.2, now = danger(h, 0), ahead = danger({ x: h.x + mx * 1.2, z: h.z + mz * 1.2 }, 0.2);
    if (now > 0 || ahead > 0) {
      let best = 1e9, bx = 0, bz = 0;
      for (let i = 0; i < 17; i++) {
        const a = (i / 16) * TAU, k = i === 16 ? 0 : 1, dx = Math.cos(a) * k, dz = Math.sin(a) * k;
        let c = 0;
        for (const f of [0.4, 0.8, 1.2]) { const p = { x: h.x + dx * step * f, z: h.z + dz * step * f }; c += isWalkable(G, p.x, p.z) ? danger(p, f * 0.45) : 1.5; }
        c -= (dx * mx + dz * mz) * 0.3;
        if (c < best) { best = c; bx = dx; bz = dz; }
      }
      mx = bx; mz = bz;
    }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    inp.mx = mx; inp.mz = mz;
    // --- skill
    if (!s.id || h.airborne > 0) return;
    const c5 = near(5).length, boss = B && dist(B, h) < 5;
    if (s.id === 'rift') { if (s.charge >= 1 && s.ready && (now > 1.5 || (l > 0.3 && near(5).some((e) => ((e.x - h.x) * mx + (e.z - h.z) * mz) / dist(e, h) > 0.75) && (s.charge >= s.chargeMax || c5 >= 3) && rnd() < 0.08))) inp.skill = true; }
    else if (s.id === 'kin') {
      const k = G.decoys[0];
      if (s.active > 0 && k) { if (k.t > 1.5 && (near(3.2, k).length >= 4 || k.t > 5 || (B && k.t > 4 && dist(B, k) < 3.4))) inp.skill = true; }
      else if (s.ready && (c5 >= 3 || boss || (c5 && foes[0].elite))) inp.skill = true;
    } else if (s.ready && !(s.active > 0) && ((s.charge >= 8 && c5 >= 2) || (s.charge >= s.chargeMax && c5) || (boss && s.charge >= 6))) inp.skill = true;
  };
  bot.stucks = 0; bot.goal = () => goal;
  return bot;
}
const isNearLand = (G, e) => { for (let i = 0; i < 8; i++) if (isWalkable(G, e.x + Math.cos(i * 0.785) * 2, e.z + Math.sin(i * 0.785) * 2)) return true; return false; };
