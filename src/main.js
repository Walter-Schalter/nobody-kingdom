// Boot and main loop. Owned by the lead.
// Dev URL params: ?bot=1 &speed=4 &seed=3 &skill=rift|kin|moon &new=1 &jump=<owned lands>|siege|boss &nosave=1
import { createGame, step } from './sim/game.js';
import { DT } from './sim/core.js';
import { createView } from './view/view.js';
import { createAudio } from './view/audio.js';
import { createUI } from './ui/ui.js';
import { createInput } from './input.js';
import * as save from './ui/save.js';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('game'), root = document.getElementById('ui');
const nosave = q.has('nosave') || q.has('jump');
if (q.has('new')) save.clearSave();

let data = nosave ? null : save.loadSave();
if (q.has('jump')) data = (await import('./dev/jump.js')).jumpSave(q.get('jump'), q.get('skill'));
const seed = Number(q.get('seed')) || (Date.now() & 0xffffff) || 1;
const G = createGame({ seed, save: data, apply: save.apply });

// Presentation-only time control: hitstop(seconds) freezes, slowmo(scale, seconds) slows. The simulation never sees it.
const clock = {
  stop: 0, slow: 1, slowT: 0,
  hitstop(s) { this.stop = Math.max(this.stop, Math.min(s, 0.12)); },
  slowmo(k, s) { this.slow = k; this.slowT = s; },
};
let started = false, paused = false, wiped = false;
const actions = {
  start() { if (!started) { started = true; audio.unlock(); } },
  restart() { wiped = true; save.clearSave(); location.href = location.pathname; },
  setPaused(p) { paused = p; audio.setPaused?.(p); },
  get started() { return started; },
};
const store = () => { if (!nosave && !wiped && started) save.writeSave(G); };

const view = createView({ canvas, G, clock });
const audio = createAudio(G);
const input = createInput(canvas, { onFirst: () => actions.start() });
const ui = createUI({ root, G, view, input, audio, actions });

const speed = Number(q.get('speed')) || 1;
let bot = null;
if (q.has('bot')) { const { createBot } = await import('./dev/bot.js'); bot = createBot({ skill: q.get('skill') || 'rift' }); actions.start(); }

function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
addEventListener('resize', resize); resize();
addEventListener('pagehide', store);
let last = performance.now(), acc = 0, saveT = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) store(); last = performance.now(); });
const stats = { frames: 0, slow: 0, worst: 0 };

function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min((now - last) / 1000, 0.1); last = now;
  stats.frames++; if (real > 0.025) stats.slow++; stats.worst = Math.max(stats.worst, real);
  let dt = 0;
  if (started && !paused) {
    dt = real * speed;
    if (clock.stop > 0) { clock.stop -= real; dt = 0; } else if (clock.slowT > 0) { clock.slowT -= real; dt *= clock.slow; }
    acc += dt;
    while (acc >= DT) { if (bot) bot(G); else input.read(G); step(G); acc -= DT; }
    saveT += real; if (saveT > 5) { saveT = 0; store(); }
  }
  view.render(dt, acc / DT);
  ui.update(real);
}
requestAnimationFrame(frame);
window.__game = { G, view, clock, actions, stats, store };
