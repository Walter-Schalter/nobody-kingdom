import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/sim/core.js';
import * as enemies from '../src/sim/enemies.js';
import * as director from '../src/sim/director.js';
import * as boss from '../src/sim/boss.js';

// own mini loop, so hero.js / lands.js are not needed
function make({ seed = 1, lands = [], phase = 'play', systems = [director, enemies, boss] } = {}) {
  const G = C.makeState(seed);
  for (const id of lands) G.lands[id].owned = true;
  G.phase = phase;
  G.log = [];
  C.on(G, '*', (ev) => ev.type !== 'tick' && G.log.push({ ...ev, at: G.t }));
  for (const s of [director, enemies, boss]) s.init(G);
  G.systems = systems;
  return G;
}
function run(G, secs, each) {
  for (let i = 0; i < secs * 60; i++) {
    G.t += C.DT;
    const due = G.timers.filter((t) => t.at <= G.t); G.timers = G.timers.filter((t) => t.at > G.t); due.forEach((t) => t.fn(G));
    G.hero.iframe -= C.DT;
    for (const s of G.systems) s.update(G, C.DT);
    C.updateStatuses(G, C.DT); C.updateTelegraphs(G, C.DT); C.updateProjectiles(G, C.DT); C.updatePickups(G, C.DT);
    for (const l of [G.enemies, G.projectiles, G.telegraphs, G.pickups]) C.sweep(l);
    if (each?.(G) === false) return;
  }
}
const seen = (G, type) => G.log.filter((e) => e.type === type);
const revive = (G) => { if (G.hero.dead) { G.hero.dead = false; G.hero.hp = G.hero.maxHp; G.hero.x = 0; G.hero.z = 2.5; } };
const ALL = ['quarry', 'briar', 'gale', 'frost', 'spore', 'forge', 'spire', 'barrow', 'moon', 'throne'];

test('first contact comes before 7 s', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const G = make({ seed });
    run(G, 7);
    assert.ok(seen(G, 'heroHit').length, 'seed ' + seed);
  }
});

const solo = (kind, elite = false, x = 6) => {
  const G = make({ systems: [enemies] });
  G.hero.x = G.hero.z = 0; G.hero.hp = G.hero.maxHp = 1000;
  C.spawnEnemy(G, kind, x, 0, { elite });
  return G;
};

test('every kind hurts a still hero, elites with their twist', () => {
  for (const kind of ['shade', 'spitter', 'charger', 'brute', 'raider']) for (const elite of [false, true]) {
    const G = solo(kind, elite);
    run(G, 8);
    assert.ok(seen(G, 'heroHit').length, kind);
  }
  const count = (kind, type, secs) => { const G = solo(kind, true); run(G, 8, () => !seen(G, type).length); run(G, secs); return seen(G, type).length; };
  assert.equal(count('shade', 'telegraph', 1.4), 3);
  assert.equal(count('charger', 'telegraph', 1.2), 2);
  assert.equal(count('brute', 'telegraph', 1.3), 2);
  assert.equal(count('spitter', 'projectile', 0), 8);
});

test('leaving the telegraph 0.3 s after it appears avoids the hit', () => {
  for (const kind of ['shade', 'charger', 'brute']) for (const elite of [false, true]) {
    const G = solo(kind, elite);
    run(G, 8, () => !G.telegraphs.length);
    run(G, 0.3);
    const tg = G.telegraphs[0], h = G.hero;
    // circle: straight away from the centre; line: sideways
    const a = tg.shape === 'line' ? tg.ang + Math.PI / 2 : Math.atan2(h.z - tg.z, h.x - tg.x);
    run(G, 1.2, () => { if (!tg.dead) { h.x += Math.cos(a) * 6.2 * C.DT; h.z += Math.sin(a) * 6.2 * C.DT; } });
    assert.ok(tg.fired, kind);
    assert.equal(seen(G, 'heroHit').length, 0, kind + elite);
  }
});

test('raiders put out a beacon', () => {
  const G = make({ lands: ['quarry'], systems: [enemies] });
  G.hero.x = -5;
  for (let i = 0; i < 4; i++) C.spawnEnemy(G, 'raider', 20, i);
  run(G, 20);
  assert.equal(G.lands.quarry.lit, false);
});

test('raid starts and ends', () => {
  const G = make({ lands: ['quarry', 'briar', 'gale', 'frost'] });
  run(G, 75, revive);
  assert.equal(seen(G, 'raidStart').length, 1);
  assert.equal(seen(G, 'raidEnd').length, 1);
  assert.equal(G.flags.director.raids, 1);
});

test('a raid cut off by a reload comes back, a won run shows its end again', () => {
  const G = make({ lands: ['quarry', 'briar', 'gale', 'frost'] });
  run(G, 30, revive);
  assert.ok(G.raid);
  assert.equal(G.flags.director.raids, 0);
  const W = make({ phase: 'won' });
  run(W, 3);
  assert.equal(seen(W, 'won').length, 1);
  assert.equal(W.enemies.length, 0);
});

const fight = (G) => { revive(G); for (const e of G.enemies) if (!e.boss && e.t++ > 600) C.killEnemy(G, e, 'blade'); };

test('siege runs three waves, then the boss', () => {
  const G = make({ lands: ALL });
  run(G, 200, (g) => { fight(g); return !g.boss; });
  assert.deepEqual(seen(G, 'waveStart').map((e) => e.n), [1, 2, 3]);
  assert.equal(seen(G, 'siegeStart').length, 1);
  assert.equal(G.phase, 'boss');
  assert.ok(G.boss);
});

test('resume in siege repeats the wave, resume in boss restarts the fight', () => {
  const G = make({ lands: ALL, phase: 'siege' });
  G.flags.director.wave = 2; G.dir = null; director.init(G);
  run(G, 4);
  assert.equal(seen(G, 'waveStart')[0].n, 2);
  const B = make({ lands: ALL, phase: 'boss' });
  run(B, 4);
  assert.equal(B.boss.hp, B.boss.maxHp);
});

test('standing still never wins', () => {
  for (const [seed, x, z] of [[1, 0, 2.5], [2, 12, 0], [3, -12, 10]]) {
    const G = make({ seed, lands: ALL, phase: 'boss' });
    const place = () => { G.hero.x = x; G.hero.z = z; };
    G.hero.hp = G.hero.maxHp = 160; place();
    let firstDeath = 0;
    run(G, 300, () => {
      revive(G); place();
      const b = G.boss;
      if (b && C.dist(b, G.hero) < 4) C.damageEnemy(G, b, 40 * C.DT, { src: 'blade' });
      firstDeath ||= seen(G, 'heroDied').length && G.t;
    });
    assert.ok(G.boss && !G.boss.dead, 'seed ' + seed);
    assert.ok(firstDeath && firstDeath < 3 + 2 + 16, 'died at ' + firstDeath);
  }
});

test('walking a fixed circle does not avoid the hits', () => {
  for (const seed of [1, 2]) {
    const G = make({ seed, lands: ALL, phase: 'boss' });
    const h = G.hero; h.hp = h.maxHp = 160;
    let a = 0;
    run(G, 100, () => {
      revive(G);
      a += (6.2 / 4) * C.DT;
      h.px = h.x; h.pz = h.z; h.x = Math.cos(a) * 4; h.z = Math.sin(a) * 4;
    });
    assert.ok(seen(G, 'heroDied').length >= 4, 'seed ' + seed + ' deaths ' + seen(G, 'heroDied').length);
  }
});

test('all attacks and both phases occur, victory ends the run', () => {
  const G = make({ lands: ALL, phase: 'boss' });
  run(G, 30, (g) => { g.hero.hp = g.hero.maxHp; });
  const names = () => seen(G, 'bossAttack').map((e) => e.name);
  assert.equal(new Set(names()).size, 3);
  G.boss.hp = G.boss.maxHp * 0.4;
  run(G, 40, (g) => { g.hero.hp = g.hero.maxHp; });
  assert.equal(new Set(names()).size, 4);
  assert.ok(names().every((n, i, a) => n !== a[i - 1]));
  assert.equal(seen(G, 'bossPhase').length, 1);
  G.boss.invuln = false;
  C.damageEnemy(G, G.boss, 1e9, { src: 'blade' });
  run(G, 5);
  assert.equal(G.phase, 'won');
  assert.equal(seen(G, 'won').length, 1);
  assert.equal(G.enemies.length, 0);
});

test('first elite after picking a skill drops a rare, never two lying around', () => {
  const G = make({ systems: [] });
  const elite = () => C.killEnemy(G, C.spawnEnemy(G, 'shade', 20, 0, { elite: true }), 'blade');
  const rares = () => G.pickups.filter((p) => p.kind === 'shiny' || p.kind === 'void').length;
  elite();
  assert.equal(rares(), 0);
  G.skill.unlocked = true; G.skill.id = 'rift';
  elite();
  assert.equal(rares(), 1);
  for (let i = 0; i < 20; i++) elite();
  assert.equal(rares(), 1);
});
