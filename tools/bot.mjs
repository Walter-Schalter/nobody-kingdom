// Plays whole runs headless and measures pacing.
// node tools/bot.mjs [--runs 3] [--skill rift|kin|moon|all] [--react 0.28] [--sloppy 0.12] [--seed 1] [--reload] [--shuffle] [--log] [--check]
import { createGame, step } from '../src/sim/game.js';
import { on, ownedCount, LANDS } from '../src/sim/core.js';
import { createBot } from '../src/dev/bot.js';
import { BOSS } from '../src/sim/balance.js';
import { serialize, apply } from '../src/ui/save.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes('--' + n);
const mmss = (s) => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function run({ seed = 1, skill = 'rift', react = 0.28, sloppy = 0.12, reload = false, order = null, maxMin = 45, log = false }) {
  const M = { seed, skill, claims: [], news: [], ttk: {}, oreT: [], quiet: 0, quietAt: 0, nearMiss: 0, skillUses: 0, hits: {}, bossTry: 0, infuse: 0, combos: {}, minHp: 1, reloads: 0 };
  let G, last = 0; const first = new Map();
  const wire = () => {
    const act = () => { const q = G.t - last; if (q > M.quiet) { M.quiet = q; M.quietAt = last; } last = G.t; };
    for (const t of ['enemyHit', 'heroHit', 'mineHit', 'pickup', 'landClaimed', 'skillPick', 'pay', 'beaconLit']) on(G, t, act);
    on(G, 'enemyHit', ({ e, dmg }) => { if (e.boss) M.bossDmg = (M.bossDmg || 0) + dmg; M.firstFight ??= G.t; if (!first.has(e)) first.set(e, G.t); });
    on(G, 'heroHit', ({ src }) => { M.firstFight ??= G.t; M.hits[src] = (M.hits[src] || 0) + 1; });
    on(G, 'enemyKilled', ({ e }) => { const k = e.kind + (e.elite ? '*' : ''); (M.ttk[k] ||= []).push(G.t - (first.get(e) ?? G.t)); first.delete(e); });
    on(G, 'mineHit', ({ o }) => first.set(o, (first.get(o) || 0) + 0.42)); // swinging time only
    on(G, 'oreBroken', ({ o }) => { if (first.has(o)) M.oreT.push(first.get(o)); first.delete(o); });
    on(G, 'landClaimed', ({ id }) => { M.claims.push([id, G.t]); if (log) console.log(mmss(G.t), 'land', id, 'earned', G.stats.embers, G.stats.ore); });
    on(G, 'new', ({ id }) => { M.news.push([id, G.t]); if (log) console.log(mmss(G.t), 'new', id); });
    on(G, 'nearMiss', () => M.nearMiss++); on(G, 'skillUse', () => M.skillUses++); on(G, 'infuse', () => M.infuse++);
    on(G, 'combo', ({ id }) => (M.combos[id] = (M.combos[id] || 0) + 1));
    on(G, 'heroDied', ({ src }) => { if (log) console.log(mmss(G.t), 'DIED', src, G.phase); if (G.phase === 'boss') M.bossTry++; });
    on(G, 'siegeStart', () => (M.siege ??= G.t)); on(G, 'bossSpawn', () => (M.boss = G.t)); on(G, 'bossDown', () => (M.bossDown = G.t));
  };
  G = createGame({ seed }); wire();
  const bot = createBot({ skill, react, sloppy, order });
  let nextReload = reload ? 100 : Infinity;
  while (G.phase !== 'won' && G.t < maxMin * 60) {
    bot(G); step(G);
    if (![G.hero.x, G.hero.z, G.hero.hp, G.res.ember, G.res.ore].every(Number.isFinite)) throw new Error('NaN at ' + G.t);
    if (G.t > nextReload && G.phase !== 'won' && !(G.phase === 'boss' && M.bossReload)) { M.bossReload = G.phase === 'boss'; // the fight restarts, so only once there
      nextReload = G.t + 100; const d = JSON.parse(JSON.stringify(serialize(G))); G = createGame({ seed: seed + 1000 + M.reloads++, save: d, apply }); wire(); }
  }
  M.won = G.phase === 'won'; M.t = G.t; M.stats = G.stats; M.lands = ownedCount(G); M.stucks = bot.stucks;
  M.clean = M.bossDmg ? (G.stats.bossTime * BOSS.hp) / M.bossDmg : 0; // length of the fight without the healing after deaths
  const marks = [0, ...M.news.map((n) => n[1]).filter((t) => !(t > M.boss)), M.boss ?? G.t]; M.newGap = Math.max(...marks.slice(1).map((v, i) => v - marks[i]));
  return M;
}

if (process.argv[1]?.endsWith('bot.mjs')) {
  const sk = arg('skill', 'all'), skills = sk === 'all' ? ['rift', 'kin', 'moon'] : [sk], runs = Number(arg('runs', 2)), s0 = Number(arg('seed', 1)); let bad = 0;
  for (const skill of skills) for (let i = 0; i < runs; i++) {
    const seed = s0 + i; let order = null;
    if (has('shuffle')) { let r = seed * 7919; order = LANDS.map((l) => l.id).map((id) => [((r = (r * 16807) % 2147483647)), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); }
    const M = run({ seed, skill, react: Number(arg('react', 0.28)), sloppy: Number(arg('sloppy', 0.12)), reload: has('reload'), order, log: has('log') });
    const bossLen = M.bossDown ? M.stats.bossTime : null;
    const checks = { won: M.won, fight10s: M.firstFight <= 10, land60s: M.claims[0]?.[1] <= 60, wait45s: M.quiet <= 45, new2min: M.newGap <= 150, boss60to120: M.clean >= 55 && M.clean <= 125 };
    const fail = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k); if (fail.length) bad++;
    console.log(`\n${skill} seed ${seed}  ${M.won ? 'WON' : 'NOT WON'} in ${mmss(M.t)}  fight ${M.firstFight?.toFixed(1)}s  land1 ${M.claims[0]?.[1].toFixed(0)}s  quiet ${M.quiet.toFixed(1)}s@${mmss(M.quietAt)}  newGap ${M.newGap.toFixed(0)}s  deaths ${M.stats.deaths} (boss ${M.bossTry})  kills ${M.stats.kills}  stuck ${M.stucks} reloads ${M.reloads}`);
    console.log('  claims ' + M.claims.map(([id, t]) => id + ' ' + mmss(t)).join(', '));
    console.log(`  siege ${mmss(M.siege)}  boss ${mmss(M.boss)}-${mmss(M.bossDown)} total ${bossLen?.toFixed(0)}s clean ${M.clean.toFixed(0)}s  skillUses ${M.skillUses} infusions ${M.infuse} nearMiss ${M.nearMiss}  combos ${JSON.stringify(M.combos)}`);
    console.log('  ttk ' + Object.entries(M.ttk).map(([k, a]) => `${k} ${avg(a).toFixed(1)}s x${a.length}`).join(', ') + `  ore ${avg(M.oreT).toFixed(1)}s x${M.oreT.length}  hurt by ${JSON.stringify(M.hits)}`);
    if (has('log')) console.log('  new ' + M.news.map(([id, t]) => id + ' ' + mmss(t)).join(', '));
    console.log(fail.length ? '  FAIL ' + fail.join(' ') : '  all checks ok');
  }
  if (has('check')) process.exit(bad ? 1 : 0);
}
