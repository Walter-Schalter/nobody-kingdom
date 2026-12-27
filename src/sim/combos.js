// Hidden interactions between lands (docs/SPOILERS.md). Pure logic. Owner: island.
import { emit, on, novelty, active, damageEnemy, heroDmg, applyStatus } from './core.js';
import { hurtAround, propsOf } from './lands.js';

const NAMES = { glass: 'Stormglass', wildfire: 'Wildfire', spores: 'Restless Spores', comet: 'Comet', geode: 'Living Ore' };
const NEEDS = { glass: ['frost', 'spire'], wildfire: ['briar', 'forge'], spores: ['barrow', 'spore'], comet: ['gale', 'forge'], geode: ['quarry', 'spire'] };
const ready = (G, id) => NEEDS[id].every((l) => active(G, l));
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;

export function trigger(G, id) {
  const count = (G.flags.combos ||= {}), first = !count[id];
  count[id] = (count[id] || 0) + 1;
  if (!first && G.t - (G.comboAt[id] ?? -9) < 2) return;
  G.comboAt[id] = G.t;
  emit(G, 'combo', { id, name: NAMES[id], first });
  novelty(G, 'combo:' + id);
}

// ---- Stormglass: a bolt into a chilled enemy shatters every chilled enemy around it
function glass(G, { e }) {
  if (!e || !(e.chill > 0) || !ready(G, 'glass')) return;
  trigger(G, 'glass');
  for (const o of G.enemies.filter((o) => !o.dead && o.chill > 0 && near(o, e, 7))) {
    o.chill = 0;
    if (o !== e) emit(G, 'bolt', { x: e.x, z: e.z, x2: o.x, z2: o.z, chain: 3 }); // no `e`: arcs do not recurse
    emit(G, 'boom', { x: o.x, z: o.z, r: 1.8, kind: 'glass' });
    damageEnemy(G, o, heroDmg(G) * 4, { src: 'land' });
  }
}

// ---- Wildfire
function ignite(G, b) {
  if (b.burning > 0 || b.regrow > 0) return;
  b.burning = 3; b.spread = 0.35; b.tick = 0;
  trigger(G, 'wildfire');
  emit(G, 'boom', { x: b.x, z: b.z, r: b.r, kind: 'wildfire' });
}
export function hotBlade(G, x, z, r) {
  if (ready(G, 'wildfire')) for (const b of propsOf(G, 'bramble')) if (near(b, { x, z }, r + b.r * 0.5)) ignite(G, b);
}
function wildfire(G, dt) {
  const all = propsOf(G, 'bramble'), on_ = ready(G, 'wildfire');
  for (const b of all) {
    if (b.regrow > 0) b.regrow -= dt;
    if (on_ && !(b.burning > 0) && G.enemies.some((e) => !e.dead && e.burn > 0 && near(e, b, b.r))) ignite(G, b);
    if (!(b.burning > 0)) continue;
    if (b.spread > 0 && (b.spread -= dt) <= 0) for (const n of all) if (n !== b && near(n, b, 4.6)) ignite(G, n);
    if ((b.tick -= dt) <= 0) { b.tick = 0.5; hurtAround(G, b.x, b.z, b.r, 0.6, 0, (e) => applyStatus(G, e, 'burn', 2)); }
    if ((b.burning -= dt) <= 0) { b.burning = 0; b.regrow = 12; }
  }
}

// ---- Restless Spores: a wisp picks up a ripe mushroom (lands.js detonates it)
function carry(G) {
  if (!ready(G, 'spores')) return;
  for (const w of G.allies) {
    if (w.kind !== 'wisp' || w.dead || w.carry) continue;
    const m = propsOf(G, 'mushroom').find((m) => m.ready && near(m, w, 1));
    if (m) { m.ready = false; m.wait = 9; w.carry = true; }
  }
}

// ---- Comet: landing from a vent with a hot blade
function comet(G, { x, z }) {
  if (!(G.hero.heat > 0) || !ready(G, 'comet')) return;
  trigger(G, 'comet');
  emit(G, 'boom', { x, z, r: 4.8, kind: 'comet' });
  hurtAround(G, x, z, 4.8, 3.5, 12, (e) => applyStatus(G, e, 'burn', 4));
}

// ---- Living Ore: a bolt-charged ore bursts when broken
export function geodeBurst(G, o) {
  trigger(G, 'geode');
  emit(G, 'boom', { x: o.x, z: o.z, r: 4, kind: 'geode' });
  hurtAround(G, o.x, o.z, 4, 4, 11);
}

export function init(G) {
  G.comboAt = {};
  on(G, 'bolt', (ev) => glass(G, ev));
  on(G, 'land', (ev) => comet(G, ev));
}

export function update(G, dt) { wildfire(G, dt); carry(G); }
