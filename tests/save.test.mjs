import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState } from '../src/sim/core.js';
import { createGame, step } from '../src/sim/game.js';
import { serialize, apply, loadSave, writeSave, clearSave } from '../src/ui/save.js';

const store = new Map();
const memory = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };

test('round trip keeps progress, partial payment, skill and phase', () => {
  globalThis.localStorage = memory;
  const G = makeState(7);
  Object.assign(G, { t: 321, phase: 'won' });
  Object.assign(G.lands.quarry, { owned: true, lit: false, hp: 0 });
  G.lands.briar.paid = [5, 2];
  G.res = { ember: 12, ore: 3 };
  Object.assign(G.skill, { unlocked: true, id: 'kin', infusion: { rift: null, kin: 'void', moon: null } });
  G.flags = { combos: { a: true } }; G.stats.kills = 40; G.hero.hp = 55;
  writeSave(G);
  const H = makeState(1); apply(H, loadSave());
  assert.deepEqual(serialize(H), serialize(G));
  clearSave(); assert.equal(loadSave(), null);
});

test('garbage is ignored field by field', () => {
  const G = makeState(), before = serialize(G);
  apply(G, null); apply(G, 'x');
  apply(G, { seed: -1, t: 'a', phase: 'lost', hp: NaN, res: { ember: -5, ore: Infinity, gold: 1 }, stats: [1], flags: 'no',
    lands: { atlantis: { owned: true }, __proto__x: 1, quarry: { owned: 'yes', paid: [-1, 'a'], hp: -3 }, hearth: { owned: false } },
    skill: { id: 'laser', charge: -1, infusion: { rift: 'gold' } } });
  assert.deepEqual(serialize(G), before);
});

test('broken, wrong version and blocked storage give null and never throw', () => {
  globalThis.localStorage = memory;
  for (const raw of ['{', 'null', '[]', '{"v":2}']) { store.set('nobodys-kingdom', raw); assert.equal(loadSave(), null); }
  const blocked = () => { throw new Error('blocked'); };
  globalThis.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  assert.equal(loadSave(), null); writeSave(makeState()); clearSave();
  delete globalThis.localStorage;
  assert.equal(loadSave(), null);
});

test('flags of the wrong type or size are dropped and the game still runs', () => {
  const G = makeState();
  apply(G, JSON.parse('{"flags":{"lands":7,"seen":[1],"lootMul":"x","rare":{"kind":"gold","x":1,"z":1},"director":{"wave":1e999,"raids":2}},"skill":{"charge":1e308}}'));
  assert.deepEqual(G.flags, { director: { raids: 2 } });
  assert.equal(G.skill.charge, 12);
  apply(G, { flags: { lootMul: 2, rare: { kind: 'void', x: 1, z: 2 } } });
  assert.deepEqual([G.flags.lootMul, G.flags.rare], [2, { kind: 'void', x: 1, z: 2 }]);

  const bad = [7, 'x', [1], null, true];
  const keys = ['boss', 'combos', 'director', 'drops', 'lands', 'mining', 'rare', 'secret', 'seen', 'skills', 'lootMul', 'ui'];
  for (const phase of ['play', 'siege', 'boss', 'won']) for (const v of bad) for (const id of ['rift', 'kin', 'moon']) {
    const H = createGame({ save: { v: 1, phase, flags: Object.fromEntries(keys.map((k) => [k, v])), skill: { id, charge: 1e308 } }, apply });
    for (let i = 0; i < 60; i++) step(H);
  }
});
