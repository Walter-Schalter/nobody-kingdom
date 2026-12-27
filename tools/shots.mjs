// Screenshots at phone size: node tools/shots.mjs [name...]  -> shots/<name>.png. Reports console errors.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/')('playwright');
const port = 8200 + (process.pid % 700), srv = spawn('node', [new URL('serve.mjs', import.meta.url).pathname, port]);
await new Promise((r) => srv.stdout.once('data', r));
const SC = {
  title: ['?new=1', 2500, false], start: ['?bot=1&nosave=1&seed=1', 6000], first: ['?bot=1&nosave=1&seed=1&speed=4', 9000],
  mid: ['?bot=1&jump=5&skill=kin&seed=2', 14000], fight: ['?bot=1&jump=9&skill=moon&seed=3', 20000],
  siege: ['?bot=1&jump=siege&skill=rift&seed=3&speed=2', 22000], boss: ['?bot=1&jump=boss&skill=kin&seed=3', 15000], boss2: ['?bot=1&jump=boss&skill=moon&seed=2', 9000, 'p2'], end: ['?bot=1&jump=boss&skill=moon&seed=2', 6000, 'kill'],
};
const want = process.argv.slice(2), names = want.length ? want : Object.keys(SC);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const n of names) {
  const [url, ms, mode] = SC[n], p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(n, m.type(), m.text()); }); p.on('pageerror', (e) => console.log(n, 'PAGEERROR', e.stack));
  await p.goto(`http://127.0.0.1:${port}/${url}`); await p.waitForTimeout(ms);
  if (mode === 'p2') { await p.evaluate(() => { const g = window.__game.G; g.boss.hp = g.boss.maxHp * 0.5; }); await p.waitForTimeout(9000); }
  if (mode === 'kill') { await p.evaluate(() => { const g = window.__game.G; g.boss.hp = 1; }); await p.waitForTimeout(16000); }
  await p.screenshot({ path: `shots/${n}.png` });
  console.log(n, JSON.stringify(await p.evaluate(() => { const { G, stats } = window.__game; return { t: G.t | 0, phase: G.phase, enemies: G.enemies.length, hp: G.hero.hp | 0, fps: (stats.frames / (performance.now() / 1000)).toFixed(0) }; })));
  await p.close();
}
await b.close(); srv.kill();
