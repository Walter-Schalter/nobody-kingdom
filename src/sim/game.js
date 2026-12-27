// Composes the systems. Owned by the lead.
import { makeState, DT, updateTelegraphs, updateProjectiles, updatePickups, updateStatuses, sweep, emit, restoreRare } from './core.js';
import * as hero from './hero.js';
import * as skills from './skills.js';
import * as enemies from './enemies.js';
import * as director from './director.js';
import * as boss from './boss.js';
import * as lands from './lands.js';
import * as mining from './mining.js';
import * as combos from './combos.js';
import * as secret from './secret.js';

const SYSTEMS = [lands, mining, combos, secret, hero, skills, director, enemies, boss];

/** save: object from ui/save.js applied before the systems initialise. */
export function createGame({ seed = 1, save = null, apply = null } = {}) {
  const G = makeState(seed);
  if (save && apply) apply(G, save);
  for (const s of SYSTEMS) s.init(G);
  restoreRare(G);
  return G;
}

/** Advance exactly one fixed tick (DT). */
export function step(G) {
  const dt = DT;
  G.t += dt;
  for (const l of [G.enemies, G.projectiles, G.pickups, G.allies, G.decoys]) for (const e of l) { e.px = e.x; e.pz = e.z; if (e.flash > 0) e.flash -= dt; }
  G.hero.px = G.hero.x; G.hero.pz = G.hero.z;
  if (G.timers.length) { const due = G.timers.filter((t) => t.at <= G.t); if (due.length) { G.timers = G.timers.filter((t) => t.at > G.t); for (const t of due) t.fn(G); } }
  for (const s of SYSTEMS) s.update(G, dt);
  updateStatuses(G, dt);
  updateTelegraphs(G, dt);
  updateProjectiles(G, dt);
  updatePickups(G, dt);
  for (const l of [G.enemies, G.projectiles, G.telegraphs, G.pickups, G.allies, G.decoys, G.ores, G.props]) sweep(l);
  G.input.skill = false;
  emit(G, 'tick');
}
