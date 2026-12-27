// Ores on the quarry and, later, scattered over further lands. Pure logic. Owner: island.
import { LANDS, LAND, rand, range, nid, emit, novelty, active, dropLoot, addPickup } from './core.js';
import { neighbors } from './landdefs.js';
import { ORE } from './balance.js';
import { geodeBurst } from './combos.js';

const R = 0.8;
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;

/** How many ores a land carries: 5 on the quarry, 1-2 on every land claimed third or later. */
function wanted(G, id) {
  if (!G.lands[id].owned || id === 'hearth' || id === 'throne') return 0;
  if (id === 'quarry') return 5;
  const i = G.flags.lands.order.indexOf(id);
  return i >= 2 ? 1 + (i % 2) : 0;
}
const free = (G, land, p) => !near(p, G.hero, 2.5) && G.ores.every((o) => o.dead || !near(p, o, 2.4))
  // keep clear of where a later land's pad will appear
  && neighbors(land).every((n) => G.lands[n.id].owned || !near(p, { x: LAND[land].x * 0.64 + n.x * 0.36, z: LAND[land].z * 0.64 + n.z * 0.36 }, 2.1))
  && G.pads.every((q) => !near(p, q, q.r + R))
  && G.props.every((q) => q.kind === 'firefly' || !near(p, q, q.r + R));

function spawn(G, land, old) {
  const L = LAND[land];
  let p = old && free(G, land, old) ? old : null;
  for (let i = 0; !p && i < 40; i++) {
    const a = range(G, 0, Math.PI * 2), d = range(G, 2.4, 4.9);
    const q = { x: L.x + Math.cos(a) * d, z: L.z + Math.sin(a) * d };
    if (free(G, land, q)) p = q;
  }
  if (p) G.ores.push({ id: nid(G), x: p.x, z: p.z, r: R, hp: ORE.hp, maxHp: ORE.hp, charged: false, land });
  return !!p;
}

export function hitOre(G, o, dmg, src = 'blade') {
  if (o.dead) return;
  o.hp -= o.charged ? o.hp : dmg;
  if (o.hp > 0) return;
  o.hp = 0; o.dead = true; G.stats.mined++;
  G.mine.wait.push({ land: o.land, t: ORE.respawn, at: { x: o.x, z: o.z } });
  emit(G, 'oreBroken', { o, x: o.x, z: o.z, src });
  novelty(G, 'ore');
  dropLoot(G, 'ore', ORE.yield * (o.charged ? 3 : 1) * (G.flags.lootMul || 1), o.x, o.z);
  if (o.charged) geodeBurst(G, o);
  const F = (G.flags.mining ||= {});
  if (G.skill.id && G.stats.mined >= 12 && (!F.shiny || rand(G) < 0.03)
    && !G.pickups.some((p) => !p.dead && (p.kind === 'shiny' || p.kind === 'void'))) { F.shiny = true; addPickup(G, 'shiny', 1, o.x, o.z); }
}

function fill(G) {
  for (const l of LANDS) {
    if (!active(G, l.id)) continue;
    let n = wanted(G, l.id) - G.ores.filter((o) => !o.dead && o.land === l.id).length - G.mine.wait.filter((w) => w.land === l.id).length;
    while (n-- > 0 && spawn(G, l.id));
  }
}

export function init(G) { G.mine = { wait: [] }; G.ores = []; fill(G); }

export function update(G, dt) {
  for (const o of G.ores) if (!active(G, o.land)) o.dead = true; // a dark land has no rocks; they return with the light
  const speed = G.flags.lootMul > 1 ? 3 : 1; // full moon
  G.mine.wait = G.mine.wait.filter((w) => (w.t -= dt * speed) > 0 || (active(G, w.land) && !spawn(G, w.land, w.at)));
  fill(G);
}
