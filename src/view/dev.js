// View test bench with a fake state (no sim systems). Drive from a script via window.dev.
import { makeState, emit, addTelegraph, addProjectile, spawnEnemy, addPickup, LANDS, LAND } from '../sim/core.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';

const G = makeState(3);
G.blades = []; G.wells = [];
const clock = { hitstop() {}, slowmo() {} };
const view = createView({ canvas: document.getElementById('c'), G, clock });
const audio = createAudio(G);
const resize = () => view.resize(innerWidth, innerHeight, devicePixelRatio);
addEventListener('resize', resize); resize();
let frozen = false;
const step = (dt) => {
  if (!frozen) { G.t += dt; for (const tg of G.telegraphs) { tg.t = (tg.t + dt) % (tg.windup * 1.05); } }
  emit(G, 'tick'); view.render(dt, 1);
};
let last = performance.now();
(function loop(now) { requestAnimationFrame(loop); step(Math.min(0.05, Math.max(0, (now - last) / 1000))); last = now; })(last);

function lands(n) { LANDS.forEach((l, i) => (G.lands[l.id].owned = i <= n)); }
function props() {
  G.props.length = 0; G.ores.length = 0; let id = 1;
  const put = (land, kind, dx, dz, o = {}) => G.lands[land].owned && G.props.push({ id: id++, kind, x: LAND[land].x + dx, z: LAND[land].z + dz, r: 1, land, ...o });
  for (const [x, z] of [[-2, 2], [2.5, 1], [0, 3.5]]) if (G.lands.quarry.owned) G.ores.push({ id: id++, x: LAND.quarry.x + x, z: LAND.quarry.z + z, r: 0.8, hp: 60, maxHp: 60, charged: x > 2, land: 'quarry' });
  put('briar', 'bramble', -2, 1); put('briar', 'bramble', 2, 2, { burning: true }); put('briar', 'bush', 2.5, -1, { ripe: true });
  put('gale', 'vent', 2, 1); put('spore', 'mushroom', -2, 1, { ready: true }); put('spore', 'mushroom', 2, 2, { ready: true }); put('spore', 'mushroom', 1, -2, { ready: false });
  put('forge', 'anvil', -2, 1); put('spire', 'tower', 2, -1, { charge: 0.7 }); put('barrow', 'grave', -2, 1); put('barrow', 'grave', 0, 3); put('moon', 'well', 0, -2.5);
}
window.dev = {
  G, view, audio, emit: (type, d) => emit(G, type, d), freeze: (f = true) => (frozen = f),
  run(sec) { for (let i = 0; i < sec * 60; i++) step(1 / 60); },
  scene(name, opts = {}) {
    G.enemies.length = G.telegraphs.length = G.projectiles.length = G.pickups.length = G.decoys.length = G.blades.length = G.wells.length = G.allies.length = G.pads.length = G.pedestals.length = 0;
    G.boss = null; G.phase = 'play';
    lands(opts.lands ?? 0); props();
    const h = G.hero; h.x = h.px = opts.x ?? 0; h.z = h.pz = opts.z ?? 2.5; h.face = -0.6; h.heat = 0;
    if (name === 'start') {
      G.pads.push({ id: 'quarry', x: 4.4, z: 0, r: 1.3, cost: [6, 0], paid: [2, 0], canAfford: true });
      spawnEnemy(G, 'shade', -3.5, -2.5); spawnEnemy(G, 'shade', 3, 6);
      for (let i = 0; i < 4; i++) addPickup(G, 'ember', 1, h.x - 2 + i * 0.6, h.z + 1.5);
    }
    if (name === 'combat') {
      const kinds = ['shade', 'spitter', 'charger', 'brute', 'raider'];
      for (let i = 0; i < 20; i++) { const a = i * 2.4, r = 2.5 + (i % 5); const e = spawnEnemy(G, kinds[i % 5], h.x + Math.cos(a) * r, h.z + Math.sin(a) * r * 1.3, { elite: i === 3 || i === 4 }); if (i === 6) e.chill = 99; if (i === 7) e.burn = 99; if (i === 10) e.snare = 99; if (i === 11) e.stun = 99; if (i === 12) e.mark = 99; if (i === 2) { e.state = 'windup'; e.st = 1; } }
      addTelegraph(G, { shape: 'circle', x: h.x - 2.6, z: h.z - 3, r: 1.8, windup: 1.2 });
      addTelegraph(G, { shape: 'cone', x: h.x + 4, z: h.z + 1, ang: Math.PI, half: 0.6, r: 3.5, windup: 1.4 });
      addTelegraph(G, { shape: 'line', x: h.x - 5, z: h.z + 4, ang: -0.25, len: 8, w: 1.2, windup: 1.7 });
      addProjectile(G, { x: h.x + 2, z: h.z - 3, vx: -3, vz: 3, dmg: 1 }); addProjectile(G, { x: h.x - 3, z: h.z + 1, vx: 5, vz: 1, dmg: 1 });
      addPickup(G, 'shiny', 1, h.x + 2, h.z + 3.5); addPickup(G, 'void', 1, h.x - 1.5, h.z + 4.5); addPickup(G, 'ore', 2, h.x + 1, h.z + 2); addPickup(G, 'berry', 8, h.x, h.z + 3); addPickup(G, 'ember', 3, h.x - 1, h.z + 1.5);
      h.heat = opts.hot ? 99 : 0;
    }
    if (name === 'ring') { addTelegraph(G, { shape: 'ring', x: h.x, z: h.z - 4, r1: 9, speed: 6, w: 1, windup: 1, gaps: [{ ang: 1.2, half: 0.35 }, { ang: 3.8, half: 0.35 }] }); spawnEnemy(G, 'spitter', h.x, h.z - 4); }
    if (name === 'skills') {
      for (let i = 0; i < 6; i++) spawnEnemy(G, 'shade', h.x + Math.cos(i) * 3.5, h.z + Math.sin(i) * 4);
      G.decoys.push({ id: 900, x: h.x - 2.5, z: h.z + 2.5, r: 0.6, t: 1, life: 8 }, { id: 901, x: h.x + 2.5, z: h.z - 2, r: 0.6, t: 1, life: 8, infusion: 'void' });
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; G.blades.push({ x: h.x + Math.cos(a) * 2.4, z: h.z + Math.sin(a) * 2.4 }); }
      G.wells.push({ id: 902, x: h.x + 2.5, z: h.z + 4, r: 2, t: 1, life: 3 });
      G.allies.push({ id: 903, kind: 'wisp', x: h.x - 2, z: h.z - 2 }, { id: 904, kind: 'twin', x: h.x - 1.4, z: h.z + 0.4, face: -0.6 });
      G.skill.id = 'rift';
      for (const [i, id] of ['rift', 'kin', 'moon'].entries()) G.pedestals.push({ id, x: -3 + i * 3, z: -3.2, r: 0.6 });
    }
    if (name === 'boss') {
      G.phase = 'boss';
      const b = spawnEnemy(G, 'brute', h.x - 0.5, h.z - 6); Object.assign(b, { kind: 'boss', boss: true, r: 1.7, phase: opts.phase || 1, state: opts.state || 'windup', st: 0.4, armor: opts.state === 'open' ? 1 : 0.35, face: Math.PI / 2 - 0.25 }); G.boss = b;
      if (opts.state !== 'open') { if (opts.phase === 2) for (let i = -2; i <= 2; i++) addTelegraph(G, { shape: 'line', owner: b, x: b.x, z: b.z, ang: Math.PI / 2 + i * 0.5, len: 16, w: 1.3, windup: 1 }); else addTelegraph(G, { shape: 'cone', owner: b, x: b.x, z: b.z, ang: Math.PI / 2 - 0.25, half: 0.8, r: 6, windup: 0.9 }); }
    }
  },
};
dev.scene('start');
