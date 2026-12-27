import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState } from '../src/sim/core.js';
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
