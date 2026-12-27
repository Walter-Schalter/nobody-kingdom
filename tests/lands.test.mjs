import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, DT, sweep, updateStatuses, spawnEnemy, isWalkable, damageBeacon, killEnemy, LANDS, LAND } from '../src/sim/core.js';
import { COST } from '../src/sim/balance.js';
import * as lands from '../src/sim/lands.js';
import * as mining from '../src/sim/mining.js';
import * as combos from '../src/sim/combos.js';
import * as secret from '../src/sim/secret.js';

// only the island systems, so hero.js/enemies.js do not matter
const SYS = [lands, mining, combos, secret];
function game(owned = [], { seed = 1, flags } = {}) {
  const G = makeState(seed);
  for (const id of owned) G.lands[id].owned = true;
  if (flags) G.flags = flags;
  for (const s of SYS) s.init(G);
  return G;
}
function run(G, secs) {
  for (let i = 0; i < Math.round(secs / DT); i++) {
    G.t += DT;
    const due = G.timers.filter((t) => t.at <= G.t); G.timers = G.timers.filter((t) => t.at > G.t); for (const t of due) t.fn(G);
    for (const s of SYS) s.update(G, DT);
    updateStatuses(G, DT);
    for (const l of [G.enemies, G.pickups, G.allies, G.ores, G.props]) sweep(l);
  }
}
const put = (G, p, dx = 0, dz = 0) => { G.hero.x = p.x + dx; G.hero.z = p.z + dz; };
const foe = (G, x, z, hp = 1000) => { const e = spawnEnemy(G, 'shade', x, z); e.hp = e.maxHp = hp; return e; };
const prop = (G, kind) => G.props.find((p) => p.kind === kind);
const log = (G, type) => { const a = []; (G.listeners[type] ||= []).push((e) => a.push(e)); return a; };
const ids = LANDS.map((l) => l.id).filter((i) => i !== 'hearth');

test('first pad is affordable, partial then complete payment', () => {
  const G = game(), pad = lands.padFor(G, 'quarry'), claimed = log(G, 'landClaimed');
  assert.equal(G.pads.length, 1); assert.deepEqual(pad.cost, COST[0]);
  G.res.ember = 4; put(G, pad); run(G, 1.5);
  assert.deepEqual(G.lands.quarry.paid, [4, 0]); assert.equal(claimed.length, 0);
  G.res.ember = COST[0][0] - 4; run(G, 1.5);
  assert.ok(G.lands.quarry.owned); assert.equal(claimed.length, 1); assert.equal(G.res.ember, 0);
  assert.equal(G.ores.length, 5); assert.ok(G.pads.length >= 1);
});

test('pads, ores and vents stay on owned ground for random purchase orders', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const G = game([], { seed });
    let r = seed;
    for (let n = 0; n < ids.length; n++) {
      assert.ok(G.pads.length >= 1 && G.pads.length <= 3, `pads at ${n}`);
      const pad = G.pads[(r = (r * 48271) % 2147483647) % G.pads.length];
      for (const p of [...G.pads, ...G.ores, ...G.props.filter((p) => p.kind === 'vent')]) assert.ok(isWalkable(G, p.x, p.z));
      for (const a of G.pads) for (const b of G.pads) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2.6, 'pads apart');
      for (const a of G.pads) for (const o of [...G.ores, ...G.props.filter((p) => p.kind === 'vent')]) assert.ok(Math.hypot(a.x - o.x, a.z - o.z) > 1.5, `seed ${seed} n ${n} ${a.id} ${a.x},${a.z} vs ${o.kind || 'ore'} ${o.land} ${o.x},${o.z} owned ${ids.filter((i) => G.lands[i].owned)} pads ${G.pads.map((p) => p.id)}`);
      G.res.ember = G.res.ore = 999; G.hero.x = 0; G.hero.z = 0; run(G, 0.05); put(G, pad); run(G, 1.6);
      assert.ok(G.lands[pad.id].owned, `claim ${pad.id}`);
      G.hero.x = 0; G.hero.z = 0; G.hero.airborne = 0; G.isle.flight = null;
    }
    assert.equal(G.pads.length, 0);
  }
});

test('vents never drop the hero into the dark', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const G = game(['gale', ...ids.filter((_, i) => (seed >> (i % 8)) & 1 && i !== 9)], { seed });
    for (const v of G.props.filter((p) => p.kind === 'vent')) {
      const a = seed * 1.7 + v.id; G.input.mx = seed % 3 ? Math.cos(a) : 0; G.input.mz = seed % 3 ? Math.sin(a) : 0;
      v.cd = 0; put(G, v); run(G, DT); assert.ok(G.isle.flight, 'launched');
      run(G, 0.75); assert.equal(G.hero.airborne, 0); assert.ok(isWalkable(G, G.hero.x, G.hero.z), `seed ${seed}`);
    }
  }
});

test('land effects', () => {
  let G = game(['briar']);
  const b = prop(G, 'bramble'), e = foe(G, b.x, b.z); G.hero.hp = 50; run(G, 1);
  assert.ok(e.snare > 0 && e.hp < 1000);
  put(G, prop(G, 'bush')); run(G, 0.1); assert.equal(G.pickups[0].kind, 'berry');

  G = game(['frost']);
  put(G, LAND.frost, 2, 0); const c = foe(G, LAND.frost.x, 1); run(G, 0.1);
  assert.ok(c.chill > 0 && G.hero.slide > 0 && G.hero.speedMul > 1);
  lands.onBladeHit(G, c.x, c.z, 1, true); assert.ok(c.hp < 1000);

  G = game(['spore']);
  const m = prop(G, 'mushroom'), v = foe(G, m.x, m.z), booms = log(G, 'boom');
  lands.onBladeHit(G, m.x, m.z, 0.5, false); run(G, 2); assert.ok(v.hp < 1000); assert.equal(booms.length, 6, 'chain');
  run(G, 10); assert.ok(m.ready);

  G = game(['forge']); put(G, prop(G, 'anvil'), 1, 0); const hot = log(G, 'bladeHot'); run(G, 1);
  assert.ok(G.hero.heat > 24); assert.equal(hot.length, 1); G.hero.x = 0; run(G, 26); assert.equal(G.hero.heat, 0);

  G = game(['spire']);
  const s = foe(G, 1, 1); run(G, 3); assert.equal(s.hp, 1000, 'standing still never charges');
  for (let i = 0; i < 400; i++) { G.hero.x = Math.sin(i / 12) * 2; run(G, DT); }
  assert.ok(s.hp < 1000);

  G = game(['barrow']); put(G, LAND.barrow); const k = foe(G, LAND.barrow.x + 2, LAND.barrow.z), w = foe(G, LAND.barrow.x - 2, LAND.barrow.z);
  killEnemy(G, k, 'blade'); run(G, 2); assert.equal(G.allies[0].kind, 'wisp'); assert.ok(w.hp < 1000); run(G, 12); assert.equal(G.allies.length, 0);

  G = game(['moon']); const moons = log(G, 'moonFull'); run(G, 7);
  assert.equal(G.flags.lootMul, 2); assert.equal(G.moon, 1); run(G, 13); assert.equal(G.flags.lootMul, 1); assert.equal(moons.length, 2);
});

test('mining breaks, drops, respawns and frees a shiny', () => {
  const G = game(['quarry']); G.skill.id = 'x';
  for (let i = 0; i < 12; i++) { if (!G.ores.length) run(G, 17); mining.hitOre(G, G.ores[0], 999); run(G, DT); }
  assert.equal(G.stats.mined, 12); assert.ok(G.pickups.some((p) => p.kind === 'shiny'));
  run(G, 20); assert.equal(G.ores.length, 5);
});

const COMBOS = {
  glass: [['frost', 'spire'], (G) => {
    put(G, LAND.hearth, -4, 0); foe(G, -8, 0); run(G, DT);
    for (let i = 0; i < 800; i++) { G.hero.x = -4 + Math.sin(i / 12); run(G, DT); }
  }],
  wildfire: [['briar', 'forge'], (G) => { const b = prop(G, 'bramble') || { x: 0, z: 0 }; G.hero.heat = 10; lands.onBladeHit(G, b.x, b.z, 2, false); run(G, 1); }],
  spores: [['barrow', 'spore'], (G) => {
    const m = prop(G, 'mushroom') || LAND.spore; put(G, m);
    put(G, LAND.barrow, 0, -2); killEnemy(G, foe(G, LAND.barrow.x, LAND.barrow.z), 'blade'); run(G, 1);
    for (const w of G.allies) { w.x = m.x; w.z = m.z; }
    put(G, m); run(G, DT); foe(G, m.x + 1, m.z); run(G, 2);
  }],
  comet: [['gale', 'forge'], (G) => { const v = prop(G, 'vent') || { x: 0, z: 0 }; G.hero.heat = 10; put(G, v); run(G, 1); }],
  geode: [['quarry', 'spire'], (G) => {
    const o = G.ores[0] || { x: LAND.quarry.x, z: 0 };
    for (let i = 0; i < 800; i++) { put(G, o, Math.sin(i / 12), 1.5); run(G, DT); }
    for (const r of G.ores.filter((r) => r.charged)) mining.hitOre(G, r, 1);
  }],
};
for (const [id, [need, play]] of Object.entries(COMBOS)) {
  test(`combo ${id}`, () => {
    const G = game(need), seen = log(G, 'combo'); play(G);
    assert.ok(G.flags.combos?.[id] > 0); assert.ok(seen[0].first && seen[0].id === id);
    for (const only of need) { const H = game([only]); play(H); assert.equal(H.flags.combos?.[id], undefined, only); }
  });
}

test('secret needs frost, quiet and standing still; then persists', () => {
  let G = game(); put(G, { x: -17.6, z: 0 }); run(G, 4); assert.equal(G.ground.length, 0);
  G = game(['frost']); const flies = log(G, 'secretFound');
  run(G, 9); assert.ok(prop(G, 'firefly'));
  put(G, { x: -17.6, z: 0 }); G.input.mx = 1; run(G, 4); assert.equal(G.ground.length, 0, 'moving');
  G.input.mx = 0; const e = foe(G, -13, 0); run(G, 4); assert.equal(G.ground.length, 0, 'enemy near');
  e.dead = true; run(G, 2); assert.equal(G.ground.length, 0, 'too early'); run(G, 3);
  assert.equal(G.ground.length, 5);
  for (let x = -17.6; x > -23.5; x -= 0.1) assert.ok(isWalkable(G, x, 0), `path at ${x}`);
  put(G, prop(G, 'relic')); run(G, 0.1); assert.equal(flies.length, 1);
  assert.equal(G.allies[0].kind, 'twin');
  const H = game(['frost'], { flags: JSON.parse(JSON.stringify(G.flags)) });
  assert.equal(H.ground.length, 5); assert.equal(H.allies[0].kind, 'twin'); assert.ok(prop(H, 'relic').taken);
});

test('a dark beacon disables the land and can be relit', () => {
  const G = game(['briar']), b = prop(G, 'bramble'), e = foe(G, b.x, b.z);
  damageBeacon(G, 'briar', 999); run(G, 1); assert.equal(e.hp, 1000);
  put(G, LAND.briar, 1, 0); run(G, 2.7); assert.ok(G.lands.briar.lit); run(G, 1); assert.ok(e.hp < 1000);
  G.hero.x = 0; damageBeacon(G, 'briar', 999); run(G, 61); assert.ok(G.lands.briar.lit, 'relights alone');
});

test('init rebuilds from a saved island', () => {
  const A = game(); A.lands.quarry.owned = true; A.lands.gale.paid[0] = 5;
  const G = makeState(1);
  Object.assign(G.lands.quarry, { owned: true }); G.lands.gale.paid = [5, 0];
  for (const s of SYS) s.init(G);
  assert.equal(G.ores.length, 5); assert.deepEqual(lands.padFor(G, 'gale').paid, [5, 0]); assert.deepEqual(lands.padFor(G, 'gale').cost, COST[1]);
});
