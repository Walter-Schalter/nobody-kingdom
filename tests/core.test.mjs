import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../src/sim/game.js';
import { landAt, LANDS, addTelegraph, spawnEnemy, damageEnemy, moveOnLand, isWalkable } from '../src/sim/core.js';

test('hex lookup finds every land centre', () => { for (const l of LANDS) assert.equal(landAt(l.x, l.z).id, l.id); });
test('hero cannot leave owned land', () => {
  const G = createGame(); const h = G.hero;
  for (let a = 0; a < 6.28; a += 0.3) { h.x = 0; h.z = 0; for (let i = 0; i < 400; i++) moveOnLand(G, h, Math.cos(a) * 0.1, Math.sin(a) * 0.1); assert.ok(isWalkable(G, h.x, h.z)); assert.ok(Math.hypot(h.x, h.z) < 7.1); }
});
test('telegraph hurts inside, spares outside', () => {
  const G = createGame(); const h = G.hero; h.iframe = 0;
  addTelegraph(G, { shape: 'circle', x: h.x, z: h.z, r: 2, windup: 0.5, dmg: 10 });
  addTelegraph(G, { shape: 'cone', x: h.x + 5, z: h.z, ang: 0, half: 1, r: 6, windup: 0.5, dmg: 50 });
  for (let i = 0; i < 40; i++) step(G);
  assert.ok(h.hp >= 90 && h.hp < 92);
});
test('kill drops embers', () => {
  const G = createGame(); const e = spawnEnemy(G, 'brute', 9, 9); damageEnemy(G, e, 9999, { src: 'blade' });
  assert.equal(G.stats.kills, 1); assert.equal(G.pickups.reduce((n, p) => n + p.n, 0), 5);
});
