// Everything synthesised with WebAudio: quiet, warm, silent until unlock().
import { on } from '../sim/core.js';
import { LANDS } from '../sim/landdefs.js';

const MAX_VOICES = 24;
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];
const note = (n) => 110 * 2 ** (n / 12);

export function createAudio(G) {
  let ctx = null, master, noiseBuf, ambient, tension, layers = [], voices = 0, muted = false, nextPluck = 0;
  let paused = false, streak = 0, streakT = 0, pick = 0, pickT = 0;
  const lastPlayed = {};
  try { muted = localStorage.getItem('nk-muted') === '1'; } catch { /* storage blocked */ }

  const ok = (name, gap) => {
    if (!ctx || muted || ctx.state !== 'running' || voices >= MAX_VOICES) return false;
    if (ctx.currentTime - (lastPlayed[name] ?? -9) < gap) return false;
    lastPlayed[name] = ctx.currentTime; return true;
  };
  function envelope(src, out, gain, dur, attack, delay) {
    const t = ctx.currentTime + delay, g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g); g.connect(out);
    voices++; src.onended = () => { voices--; g.disconnect(); };
    src.start(t); src.stop(t + dur + 0.02);
  }
  function tone(freq, { type = 'sine', dur = 0.15, gain = 0.15, to = 0, attack = 0.005, delay = 0 } = {}) {
    const o = ctx.createOscillator(), t = ctx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    envelope(o, master, gain, dur, attack, delay);
  }
  function noise({ freq = 1000, to = 0, q = 1, type = 'bandpass', dur = 0.15, gain = 0.15, attack = 0.005, delay = 0 } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + delay;
    s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(f);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(master);
    voices++; s.onended = () => { voices--; f.disconnect(); g.disconnect(); };
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  const chord = (notes, o = {}) => notes.forEach((n, i) => tone(note(n), { type: 'triangle', dur: 1.4, gain: 0.09, ...o, delay: (o.delay || 0) + i * (o.spread ?? 0.07) }));

  // a drone layer: two slightly detuned oscillators that breathe
  function drone(freq, type, out, cutoff) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = cutoff;
    for (const d of [-4, 4]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = d; o.connect(f); o.start(); }
    lfo.frequency.value = 0.05 + Math.random() * 0.1; lg.gain.value = cutoff * 0.35; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    f.connect(g); g.connect(out);
    return g.gain;
  }

  let wanted = false;
  // touch only counts as a user gesture on release, so retry there; without any gesture browsers refuse to start
  for (const type of ['pointerup', 'touchend', 'keydown']) window.addEventListener(type, () => { if (wanted && ctx?.state !== 'running') unlock(); });
  function unlock() {
    wanted = true;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (ctx) { sync(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; comp.connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(comp);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      ambient = ctx.createGain(); ambient.gain.value = 1; ambient.connect(master);
      // pad layers: root, fifth, third, octave, ninth. More land, more layers.
      layers = [[note(0), 'triangle', 500], [note(7), 'sine', 900], [note(15), 'triangle', 700], [note(12), 'sine', 1200], [note(26), 'sine', 1600]].map(([f, t, c]) => drone(f, t, ambient, c));
      tension = drone(note(-11), 'sawtooth', ambient, 260);
      sync();
    } catch { ctx = null; }
  }
  function setMuted(b) {
    muted = !!b;
    try { localStorage.setItem('nk-muted', muted ? '1' : '0'); } catch { /* ignore */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
  }
  function sync() { if (ctx) (paused || document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); }
  function setPaused(b) { paused = !!b; sync(); }
  document.addEventListener('visibilitychange', sync);

  let tick = 0;
  on(G, 'tick', () => {
    if (!ctx || tick++ % 20) return;
    const owned = LANDS.reduce((n, l) => n + (l.id !== 'hearth' && G.lands[l.id].owned ? 1 : 0), 0);
    const now = ctx.currentTime, fight = G.phase === 'siege' || G.phase === 'boss';
    layers.forEach((g, i) => g.setTargetAtTime(owned >= [0, 1, 3, 5, 8][i] ? [0.05, 0.028, 0.018, 0.015, 0.009][i] : 0, now, 2));
    tension.setTargetAtTime(fight ? 0.05 : 0, now, 1.5);
    if (fight && ok('pulse', G.phase === 'boss' ? 0.55 : 0.8)) tone(62, { dur: 0.22, gain: 0.16, to: 40 });
    if (now > nextPluck && G.phase !== 'won') {
      nextPluck = now + (fight ? 1.2 : 2.5) + Math.random() * 3;
      if (ok('pluck', 0.5)) tone(note(24 + PENTA[Math.floor(Math.random() * PENTA.length)]), { type: 'triangle', dur: 1.8, gain: 0.035, attack: 0.02 });
    }
  });

  on(G, 'swing', (e) => { if (ok('swing', 0.1)) noise({ freq: [700, 950, 450][(e.heavy ? 3 : e.n || 1) - 1] || 700, to: e.heavy ? 1600 : 2400, q: 1.4, dur: e.heavy ? 0.22 : 0.13, gain: e.heavy ? 0.14 : 0.08, attack: 0.03 }); });
  on(G, 'enemyHit', (e) => {
    if (e.src === 'burn') return;
    if (e.heavy) { if (ok('heavy', 0.09)) { tone(95, { dur: 0.22, gain: 0.3, to: 40 }); noise({ freq: 1200, to: 200, type: 'lowpass', dur: 0.14, gain: 0.2 }); } }
    else if (ok('hit', 0.05)) { tone(190 + Math.random() * 40, { type: 'square', dur: 0.06, gain: 0.05, to: 90 }); noise({ freq: 2200, dur: 0.05, gain: 0.08 }); }
  });
  on(G, 'enemyKilled', ({ e }) => {
    const now = ctx?.currentTime || 0; streak = now - streakT < 1.2 ? Math.min(12, streak + 1) : 0; streakT = now;
    if (!ok('kill', 0.05)) return;
    tone(note(17 + PENTA[streak % 8] + (streak > 7 ? 12 : 0)), { type: 'triangle', dur: 0.14, gain: 0.11, to: note(29 + PENTA[streak % 8]) });
    noise({ freq: 3000, to: 600, dur: 0.12, gain: 0.07 });
    if (e?.elite || e?.kind === 'brute') tone(75, { dur: 0.45, gain: 0.3, to: 32 });
  });
  on(G, 'mineHit', () => { if (ok('mine', 0.08)) { tone(1500 + Math.random() * 300, { type: 'triangle', dur: 0.09, gain: 0.08 }); tone(2350, { dur: 0.05, gain: 0.04 }); noise({ freq: 4000, dur: 0.04, gain: 0.07 }); } });
  on(G, 'oreBroken', () => { if (ok('ore', 0.1)) { noise({ freq: 700, to: 150, type: 'lowpass', dur: 0.35, gain: 0.22 }); chord([36, 43], { dur: 0.3, gain: 0.07 }); } });
  on(G, 'pickup', (e) => {
    if (e.kind === 'shiny' || e.kind === 'void') { if (ok('rare', 0.1)) chord(e.kind === 'shiny' ? [36, 40, 43, 48] : [12, 15, 18], { dur: 0.7 }); return; }
    const now = ctx?.currentTime || 0; pick = now - pickT < 0.6 ? Math.min(14, pick + 1) : 0; pickT = now;
    if (ok('pickup', 0.04)) tone(note(31 + pick), { dur: 0.08, gain: 0.07 });
  });
  on(G, 'pay', () => { if (ok('pay', 0.07)) tone(note(38 + Math.random() * 5), { type: 'triangle', dur: 0.09, gain: 0.07 }); });
  on(G, 'landClaimed', () => { if (ok('claim', 0.3)) { noise({ freq: 100, to: 700, type: 'lowpass', dur: 0.9, gain: 0.25, attack: 0.2 }); chord([12, 19, 24, 28, 31], { dur: 2.4, spread: 0.11 }); } });
  on(G, 'telegraph', ({ tg }) => { if (tg.windup >= 0.8 && ok('warn', 0.18)) { tone(660, { type: 'square', dur: 0.09, gain: 0.035 }); tone(660, { type: 'square', dur: 0.09, gain: 0.035, delay: 0.13 }); } });
  on(G, 'telegraphFire', ({ tg }) => { if ((tg.owner?.boss || tg.owner?.kind === 'brute') && ok('slam', 0.2)) { tone(70, { dur: 0.4, gain: 0.28, to: 30 }); noise({ freq: 600, to: 100, type: 'lowpass', dur: 0.3, gain: 0.2 }); } });
  on(G, 'heroHit', () => { if (ok('hurt', 0.1)) { tone(220, { type: 'sawtooth', dur: 0.22, gain: 0.13, to: 80 }); noise({ freq: 500, type: 'lowpass', dur: 0.2, gain: 0.2 }); } });
  on(G, 'heroDied', () => { if (ok('died', 1)) chord([12, 8, 3], { dur: 1.2, spread: 0.22, gain: 0.11 }); });
  on(G, 'heroHeal', () => { if (ok('heal', 0.3)) chord([31, 36], { dur: 0.4, gain: 0.05 }); });
  on(G, 'nearMiss', () => { if (ok('near', 0.2)) noise({ freq: 5000, to: 1500, q: 3, dur: 0.2, gain: 0.07, attack: 0.05 }); });
  on(G, 'skillUse', (e) => {
    if (!ok('skill', 0.08)) return;
    if (e.id === 'rift') { noise({ freq: 400, to: 4000, q: 2, dur: 0.22, gain: 0.2 }); tone(300, { dur: 0.18, gain: 0.1, to: 1200 }); }
    else if (e.id === 'kin') { tone(110, { type: 'triangle', dur: 0.35, gain: 0.25, to: 60 }); noise({ freq: 300, type: 'lowpass', dur: 0.3, gain: 0.22 }); }
    else { chord([24, 31, 36], { dur: 0.7, spread: 0.04 }); noise({ freq: 900, to: 2500, q: 4, dur: 0.6, gain: 0.08, attack: 0.15 }); }
    if (e.infusion === 'shiny') chord([43, 48], { dur: 0.3, gain: 0.04 }); else if (e.infusion === 'void') tone(55, { dur: 0.5, gain: 0.18, to: 35 });
  });
  on(G, 'skillReady', () => { if (ok('ready', 0.4)) chord([36, 43], { dur: 0.25, gain: 0.05 }); });
  const boom = () => { if (ok('boom', 0.09)) { tone(110, { dur: 0.3, gain: 0.25, to: 35 }); noise({ freq: 1500, to: 150, type: 'lowpass', dur: 0.3, gain: 0.22 }); } };
  on(G, 'blast', boom); on(G, 'boom', boom);
  on(G, 'bolt', () => { if (ok('bolt', 0.09)) { noise({ freq: 5000, to: 800, type: 'highpass', dur: 0.16, gain: 0.11 }); tone(1800, { type: 'sawtooth', dur: 0.07, gain: 0.04, to: 200 }); } });
  on(G, 'launch', () => { if (ok('launch', 0.2)) noise({ freq: 300, to: 2200, q: 1.5, dur: 0.6, gain: 0.18, attack: 0.1 }); });
  on(G, 'land', () => { if (ok('landing', 0.2)) { tone(120, { dur: 0.2, gain: 0.22, to: 50 }); noise({ freq: 800, type: 'lowpass', dur: 0.18, gain: 0.16 }); } });
  on(G, 'bladeHot', () => { if (ok('hot', 0.5)) noise({ freq: 600, to: 2000, dur: 0.4, gain: 0.1, attack: 0.1 }); });
  on(G, 'beaconHit', () => { if (ok('beacon', 0.5)) tone(520, { type: 'triangle', dur: 0.15, gain: 0.08, to: 390 }); });
  on(G, 'beaconOut', () => { if (ok('out', 0.3)) { tone(330, { type: 'triangle', dur: 0.9, gain: 0.14, to: 82 }); noise({ freq: 2000, to: 200, type: 'lowpass', dur: 0.7, gain: 0.1 }); } });
  on(G, 'beaconLit', () => { if (ok('lit', 0.3)) chord([19, 24, 31], { dur: 0.8 }); });
  on(G, 'skillUnlock', () => { if (ok('unlock', 0.5)) chord([24, 27, 31, 36], { spread: 0.14 }); });
  on(G, 'skillPick', () => { if (ok('pickskill', 0.2)) chord([31, 36], { dur: 0.35 }); });
  on(G, 'moonFull', (e) => { if (e.on && ok('moon', 1)) chord([36, 43, 50], { dur: 2, spread: 0.2, gain: 0.06 }); });
  on(G, 'combo', (e) => { if (ok('combo', 0.4)) chord(e.first ? [24, 31, 36, 40, 43, 48] : [36, 43], { spread: 0.06, dur: e.first ? 1.6 : 0.4, gain: e.first ? 0.09 : 0.05 }); });
  on(G, 'infuse', ({ kind }) => {
    if (!ok('infuse', 0.3)) return;
    if (kind === 'shiny') chord([36, 40, 43, 48, 52, 55], { spread: 0.09, dur: 1.3, gain: 0.08 });
    else { noise({ freq: 150, to: 3000, q: 2, dur: 0.7, gain: 0.22, attack: 0.65 }); tone(40, { dur: 0.7, gain: 0.2, to: 160, attack: 0.6 }); tone(70, { dur: 1, gain: 0.3, to: 30, delay: 0.7 }); }
  });
  on(G, 'secretStep', (e) => { if (ok('secret', 0.2)) tone(note(31 + PENTA[(e.i || 0) % 8]), { dur: 1.2, gain: 0.08, attack: 0.02 }); });
  on(G, 'secretFound', () => { if (ok('found', 1)) chord([12, 15, 19, 26, 31], { dur: 3, spread: 0.3, gain: 0.08 }); });
  const roar = () => { if (!ok('roar', 0.8)) return; tone(90, { type: 'sawtooth', dur: 1.4, gain: 0.2, to: 42, attack: 0.15 }); tone(97, { type: 'sawtooth', dur: 1.4, gain: 0.16, to: 45, attack: 0.15 }); noise({ freq: 400, to: 120, type: 'lowpass', dur: 1.3, gain: 0.25, attack: 0.2 }); };
  on(G, 'bossSpawn', roar); on(G, 'bossIntro', roar); on(G, 'bossPhase', roar);
  on(G, 'siegeStart', () => { if (ok('siege', 1)) chord([0, 1, 7], { type: 'sawtooth', dur: 1.6, gain: 0.07 }); });
  on(G, 'raidStart', () => { if (ok('raid', 1)) chord([12, 13], { type: 'sawtooth', dur: 0.8, gain: 0.05, spread: 0.25 }); });
  on(G, 'bossDown', () => { if (ok('down', 1)) { tone(60, { dur: 2, gain: 0.35, to: 25 }); noise({ freq: 2000, to: 80, type: 'lowpass', dur: 2, gain: 0.25 }); } });
  on(G, 'won', () => { if (ok('won', 2)) { chord([12, 19, 24, 28], { dur: 2, spread: 0.18 }); chord([17, 24, 29, 33], { dur: 2, spread: 0.1, delay: 1.1 }); chord([24, 31, 36, 40, 43], { dur: 3.5, spread: 0.1, delay: 2.2 }); } });

  return { unlock, setMuted, setPaused, get muted() { return muted; } };
}
