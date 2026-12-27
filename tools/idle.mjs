// Standing still must never win: idle hero in every boss start and in a whole run.
import { createGame, step } from '../src/sim/game.js';
import { on } from '../src/sim/core.js';
import { apply } from '../src/ui/save.js';
import { jumpSave } from '../src/dev/jump.js';
for (const skill of ['rift', 'kin', 'moon']) for (const spam of [false, true]) for (const seed of [1, 2]) {
  const G = createGame({ seed, save: jumpSave('boss', skill), apply }); const deaths = []; let min = 1;
  on(G, 'heroDied', () => deaths.push(Math.round(G.t)));
  const t0 = G.t; while (G.t < t0 + 600 && G.phase !== 'won') { G.input.skill = spam; step(G); if (G.boss) min = Math.min(min, G.boss.hp / G.boss.maxHp); }
  console.log(skill, spam ? 'skill spam' : 'idle', 'seed', seed, G.phase === 'won' ? 'WON (BAD)' : 'ok', 'deaths', deaths.length, 'first', deaths[0] - t0, 'lowest boss hp', min.toFixed(2));
  if (G.phase === 'won') process.exitCode = 1;
}
for (const seed of [1, 2]) { const G = createGame({ seed }); while (G.t < 1200) step(G); console.log('idle run 20 min: embers', G.stats.embers, 'kills', G.stats.kills, 'deaths', G.stats.deaths); }
