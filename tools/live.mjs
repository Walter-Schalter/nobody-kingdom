// Final check in Chromium at phone size: node tools/live.mjs <url> <skill>. Full run, touch, save and reload, console errors.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const [url, skill = 'rift'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'], proxy: process.env.HTTPS_PROXY && !url.includes('127.0.0.1') ? { server: process.env.HTTPS_PROXY } : undefined });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const p = await ctx.newPage(), errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(e.stack)); p.on('requestfailed', (r) => errs.push('failed ' + r.url()));
const st = () => p.evaluate(() => { const { G } = window.__game; return { t: +G.t.toFixed(1), phase: G.phase, ember: G.res.ember, ore: G.res.ore, lands: Object.values(G.lands).filter((l) => l.owned).length - 1, skill: G.skill.id, x: +G.hero.x.toFixed(1), z: +G.hero.z.toFixed(1), kills: G.stats.kills }; });
// touch drag by hand
await p.goto(url); await p.waitForTimeout(1500); const c = await ctx.newCDPSession(p);
const touch = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await touch('touchStart', 190, 600); for (let i = 1; i < 12; i++) { await touch('touchMove', 190 + i * 6, 600); await p.waitForTimeout(80); } await p.waitForTimeout(500); await touch('touchEnd');
console.log(skill, 'touch', JSON.stringify(await st()));
// whole run by the bot, with a reload in the middle
await p.goto(`${url}?new=1&bot=1&speed=10&seed=4&skill=${skill}`); await p.waitForFunction(() => window.__game?.G.t > 420, null, { timeout: 240000 });
await p.evaluate(() => window.__game.store()); console.log(skill, 'before reload', JSON.stringify(await st()));
await p.goto(`${url}?bot=1&speed=10&skill=${skill}`); await p.waitForFunction(() => window.__game); console.log(skill, 'after reload ', JSON.stringify(await st()));
await p.waitForFunction(() => window.__game.G.phase === 'won', null, { timeout: 280000 }); await p.waitForTimeout(6000);
console.log(skill, 'end', JSON.stringify(await st()), 'end screen', await p.evaluate(() => /still empty/.test(document.body.innerText)));
await p.goto(url); await p.waitForTimeout(1500); console.log(skill, 'reload after win', JSON.stringify(await st()), 'errors', errs.length, errs.slice(0, 3));
await b.close();
