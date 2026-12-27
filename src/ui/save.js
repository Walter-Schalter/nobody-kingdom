// Save format: docs/INTERFACES.md. Pure except loadSave/writeSave/clearSave.
import { LANDS, LAND } from '../sim/landdefs.js';
import { HERO, BEACON } from '../sim/balance.js';

const KEY = 'nobodys-kingdom';
const SKILLS = ['rift', 'kin', 'moon'];
const PHASES = ['play', 'siege', 'boss', 'won'];
const num = (v) => Number.isFinite(v) && v >= 0;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const plain = (v) => JSON.parse(JSON.stringify(v));
const CHARGE_MAX = 12;
// Drops non-finite numbers (JSON turns 1e999 into Infinity).
const clean = (v) => (Array.isArray(v) ? v.filter(finite).map(clean)
  : obj(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== '__proto__' && finite(x)).map(([k, x]) => [k, clean(x)])) : v);
const finite = (v) => typeof v !== 'number' || Number.isFinite(v);

/** Every flag is a per-system object, except the number lootMul and rare {kind,x,z}|null. */
function applyFlags(G, flags) {
  for (const [k, v] of Object.entries(flags)) {
    if (k === 'lootMul') { if (num(v)) G.flags.lootMul = v; continue; }
    if (k === '__proto__' || !obj(v)) continue;
    if (k === 'rare' && !(['shiny', 'void'].includes(v.kind) && Number.isFinite(v.x) && Number.isFinite(v.z))) continue;
    G.flags[k] = clean(v);
  }
  const s = G.flags.skills;
  if (s && 'moon' in s) s.moon = num(s.moon) ? Math.min(s.moon, CHARGE_MAX) : 0;
  const d = G.flags.director; // the wave indexes the siege's three waves
  if (d && 'wave' in d) d.wave = num(d.wave) ? Math.min(Math.floor(d.wave), 3) : 0;
}

export function serialize(G) {
  const lands = {};
  for (const { id } of LANDS) { const { owned, lit, paid, hp } = G.lands[id]; lands[id] = { owned, lit, paid: [...paid], hp }; }
  const { unlocked, id, charge, infusion } = G.skill;
  return plain({ v: 1, seed: G.seed, t: G.t, phase: G.phase, lands, res: G.res,
    skill: { unlocked, id, charge, infusion }, stats: G.stats, flags: G.flags, hp: G.hero.hp });
}

/** Writes into a fresh state, before the systems initialise. Bad fields are skipped one by one. */
export function apply(G, data) {
  if (!obj(data)) return;
  if (num(data.seed)) G.seed = data.seed;
  if (num(data.t)) G.t = data.t;
  if (PHASES.includes(data.phase)) G.phase = data.phase;
  for (const [id, s] of Object.entries(obj(data.lands) ? data.lands : {})) {
    if (!Object.hasOwn(LAND, id) || !obj(s)) continue;
    const L = G.lands[id];
    if (typeof s.owned === 'boolean' && id !== 'hearth') L.owned = s.owned;
    if (typeof s.lit === 'boolean') L.lit = s.lit;
    if (Array.isArray(s.paid)) L.paid = [0, 1].map((i) => (num(s.paid[i]) ? s.paid[i] : 0));
    if (num(s.hp)) L.hp = Math.min(s.hp, BEACON.hp);
  }
  for (const k of ['res', 'stats']) if (obj(data[k])) for (const n of Object.keys(G[k])) if (num(data[k][n])) G[k][n] = data[k][n];
  const s = obj(data.skill) ? data.skill : {};
  if (SKILLS.includes(s.id)) G.skill.id = s.id;
  if (s.unlocked === true || G.skill.id) G.skill.unlocked = true;
  if (num(s.charge)) G.skill.charge = Math.min(s.charge, CHARGE_MAX);
  for (const k of SKILLS) { const v = s.infusion?.[k]; if (v === 'shiny' || v === 'void') G.skill.infusion[k] = v; }
  if (obj(data.flags)) applyFlags(G, data.flags);
  if (num(data.hp) && data.hp > 0) { // 0 = saved while dead: stay at full health
    const owned = LANDS.filter((l) => l.id !== 'hearth' && G.lands[l.id].owned).length;
    G.hero.maxHp = HERO.hp + HERO.hpPerLand * owned;
    G.hero.hp = Math.min(data.hp, G.hero.maxHp);
  }
}

// localStorage may be missing or throw (private mode, blocked cookies).
export function loadSave() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); return obj(d) && d.v === 1 ? d : null; } catch { return null; }
}
export function writeSave(G) { try { localStorage.setItem(KEY, JSON.stringify(serialize(G))); } catch { /* not saved */ } }
export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } }
