import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/sim/game.js';
import * as hero from '../src/sim/hero.js';
import * as skills from '../src/sim/skills.js';
import { DT, on, emit, sweep, spawnEnemy, addProjectile, updateProjectiles, updateStatuses, updateTelegraphs, isWalkable, damageHero } from '../src/sim/core.js';

// only hero + skills + core, so enemy AI and other systems can't disturb the measurements
function make({ skill = null, inf = null } = {}) {
  const apply = (G) => skill && Object.assign(G.skill, { unlocked: true, id: skill, charge: skill === 'rift' ? 2 : 0, infusion: { rift: null, kin: null, moon: null, [skill]: inf } });
  const G = createGame({ save: {}, apply });
  G.ores = []; G.enemies = []; G.hero.x = G.hero.z = 0;
  return G;
}
function run(G, secs, each) {
  for (let i = 0; i < secs / DT; i++) {
    G.t += DT; each?.(G, i);
    hero.update(G, DT); skills.update(G, DT); updateStatuses(G, DT); updateTelegraphs(G, DT); updateProjectiles(G, DT);
    for (const l of [G.enemies, G.decoys, G.projectiles, G.telegraphs]) sweep(l);
    G.input.skill = false;
  }
}
const dummy = (G, x, z, opts) => spawnEnemy(G, 'shade', x, z, { hpMul: 1e5, ...opts });
const tap = (G) => { G.input.skill = true; };

test('movement is fast and stays on land', () => {
  const G = make(), h = G.hero;
  G.input.mx = 1;
  run(G, 0.1); assert.ok(h.vx > 6);
  run(G, 5); assert.ok(isWalkable(G, h.x, h.z) && h.x > 4);
});
test('rocks do not trap a head-on walk', () => {
  const G = make(), h = G.hero;
  G.ores = [{ id: 1, x: 2, z: 0, r: 0.8, hp: 0 }];
  G.input.mx = 1; run(G, 0.8); assert.ok(h.x > 3, String(h.x));
});
test('3-hit chain kills a shade quickly; idle hero does nothing', () => {
  const G = make(), hits = [];
  on(G, 'swing', (e) => hits.push(e.n));
  run(G, 1); assert.equal(hits.length, 0);
  const e = spawnEnemy(G, 'shade', 2, 0); e.hp = 35; run(G, 1.5);
  assert.ok(e.dead); assert.deepEqual(hits.slice(0, 3), [1, 2, 3]);
});
test('death, respawn and hp per land', () => {
  const G = make(), h = G.hero;
  G.res.ember = 100; G.lands.quarry.owned = true; run(G, DT);
  assert.equal(h.maxHp, 106);
  damageHero(G, 999); assert.ok(h.dead);
  run(G, 2.4); assert.ok(!h.dead && h.hp === 106 && h.ghost > 1.5 && G.res.ember === 85);
});
test('unlock, pedestals and swapping', () => {
  const G = make();
  emit(G, 'landClaimed', { id: 'quarry' });
  for (const t of G.timers) t.fn(G);
  assert.ok(G.skill.unlocked && G.pedestals.length === 3);
  const stand = (id) => { Object.assign(G.hero, { x: G.pedestals.find((p) => p.id === id).x, z: G.pedestals.find((p) => p.id === id).z }); run(G, 0.5); };
  stand('kin'); assert.equal(G.skill.id, 'kin'); assert.ok(G.skill.ready);
  stand('rift'); assert.equal(G.skill.charge, 0);
});
test('save fields are respected', () => {
  const G = createGame({ save: {}, apply: (G) => Object.assign(G.skill, { unlocked: true, id: 'moon', charge: 7, infusion: { rift: null, kin: null, moon: 'void' } }) });
  assert.equal(G.skill.charge, 7); assert.equal(G.pedestals.length, 3); assert.ok(G.skill.ready);
});
for (const inf of [null, 'shiny', 'void']) {
  test(`rift ${inf}`, () => {
    const G = make({ skill: 'rift', inf }), e = dummy(G, 2.5, 0);
    let hit = 0; on(G, 'enemyHit', (ev) => { if (ev.src === 'skill') hit++; });
    G.input.mx = 1; tap(G); run(G, DT); G.input.mx = 0; run(G, 2);
    assert.ok(hit >= 1 && G.hero.x > 4 && e.hp < e.maxHp && G.skill.charge === 1);
  });
  test(`kin ${inf}`, () => {
    const G = make({ skill: 'kin', inf }), e = dummy(G, 3.2, 0);
    tap(G); run(G, DT); assert.equal(G.decoys.length, 1);
    const k = G.decoys[0];
    assert.ok(Math.abs(Math.hypot(k.x, k.z) - 1) < 0.01);
    addProjectile(G, { x: k.x + 0.5, z: k.z, vx: -5, vz: 0, dmg: 5 });
    let bolts = 0; on(G, 'projectile', ({ p }) => { if (p.friendly) bolts++; });
    run(G, 1); tap(G); run(G, DT);
    assert.ok(e.hp < e.maxHp);
    assert.equal(G.decoys.length, inf === 'void' ? 1 : 0);
    assert.equal(bolts, inf === 'shiny' ? 1 : 0);
  });
  test(`moon ${inf}`, () => {
    const G = make({ skill: 'moon', inf }), e = dummy(G, 2, 0);
    const weak = spawnEnemy(G, 'brute', -2.3, 0); weak.hp = weak.maxHp * 0.25 + 5;
    G.flags.skills.moon = 12; tap(G); run(G, DT); assert.equal(G.blades.length, 6);
    run(G, 12); assert.ok(e.hp < e.maxHp && weak.dead && !G.blades.length);
  });
}
test('unsteered rift is weak against the boss', () => {
  const dmg = (mx) => {
    const G = make({ skill: 'rift' }); dummy(G, 2.5, 0, { boss: true });
    let skill = 0; on(G, 'enemyHit', (ev) => { if (ev.src === 'skill') skill += ev.dmg; });
    G.hero.face = 0; G.input.mx = mx; tap(G); run(G, DT); G.input.mx = 0; run(G, 1);
    return skill;
  };
  assert.ok(dmg(0) < dmg(1) * 0.5);
});
test('skills are similarly strong', () => {
  const scene = {
    boss: (G) => dummy(G, 2.8, 0, { boss: true, r: 1.7 }),
    pack: (G) => { for (let i = 0; i < 8; i++) dummy(G, 1 + 1.8 * Math.cos(i * 0.785), 1.8 * Math.sin(i * 0.785)); },
  };
  // dummies behave like a mob: walk to the stone kin if there is one, else to the hero
  const chase = (G) => G.enemies.forEach((e, i) => {
    const t = G.decoys[0] || G.hero, a = i * 0.785, keep = e.boss ? 2.6 : 1.2;
    const x = t.x + Math.cos(a) * keep - e.x, z = t.z + Math.sin(a) * keep - e.z, d = Math.hypot(x, z), v = Math.min(d, 3 * DT);
    if (d) { e.x += (x / d) * v; e.z += (z / d) * v; }
  });
  for (const [name, set] of Object.entries(scene)) {
    const dps = {}, total = {};
    for (const id of ['rift', 'kin', 'moon']) {
      const G = make({ skill: id }); set(G);
      let skill = 0, all = 0;
      on(G, 'enemyHit', (ev) => { all += ev.dmg; if (ev.src === 'skill') skill += ev.dmg; });
      run(G, 90, () => {
        chase(G);
        const S = G.skill, d = G.decoys[0];
        G.input.mx = id === 'rift' && S.ready ? Math.cos(G.hero.face) : 0; G.input.mz = G.input.mx && Math.sin(G.hero.face); // rift is steered
        if (id === 'kin' ? (!d && S.ready) || (d && d.t > 6) : id === 'moon' ? S.charge >= 8 && S.ready : S.ready) tap(G);
      });
      dps[id] = +(skill / 90).toFixed(1); total[id] = +(all / 90).toFixed(1);
    }
    console.log(name, 'skill dps', JSON.stringify(dps), 'with blade', JSON.stringify(total));
    assert.ok(Math.max(...Object.values(dps)) / Math.min(...Object.values(dps)) < 1.2, name + JSON.stringify(dps));
  }
});
