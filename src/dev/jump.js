// Dev only: builds a save that starts later in the game.
import { LANDS } from '../sim/landdefs.js';
export function jumpSave(where, skill) {
  const order = LANDS.filter((l) => l.id !== 'hearth').map((l) => l.id);
  const n = where === 'siege' || where === 'boss' ? order.length : Math.min(Number(where) || 0, order.length - 1);
  const lands = Object.fromEntries(order.slice(0, n).map((id) => [id, { owned: true, lit: true }]));
  return { v: 1, t: 60 + n * 90, seed: 5, phase: n === order.length ? where : 'play', lands, res: { ember: 60, ore: 30 },
    skill: { unlocked: n > 0, id: n > 0 ? skill || 'rift' : null, infusion: { rift: null, kin: null, moon: null } }, stats: {}, flags: {} };
}
