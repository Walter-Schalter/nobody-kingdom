// Renderer, camera, lights and the wiring from game events to effects. Reads G, never changes it.
import * as THREE from 'three';
import { on } from '../sim/core.js';
import { LAND } from '../sim/landdefs.js';
import { PAL } from '../palette.js';
import { createFx } from './fx.js';
import { createWorld } from './world.js';
import { createActors } from './actors.js';

const TAU = Math.PI * 2, PITCH = (52 * Math.PI) / 180;

export function createView({ canvas, G, clock }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); // three restores by itself
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.night);
  scene.fog = new THREE.Fog(PAL.night, 40, 90);
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 160);

  const hemi = new THREE.HemisphereLight(0xaebcf0, 0x55465a, 1.9);
  const moon = new THREE.DirectionalLight(0xcdd8ff, 1.5); moon.position.set(-6, 10, 5);
  const fire = new THREE.PointLight(0xffa858, 30, 16, 1.6); fire.position.set(0, 2.4, 0);
  scene.add(hemi, moon, fire);
  const hemiBase = new THREE.Color(0xaebcf0), hemiSilver = new THREE.Color(0xe4ecff);

  const fx = createFx(scene, G);
  const world = createWorld(scene, G, fx);
  const actors = createActors(scene, G, fx);

  // faint motes drifting in the dark below the islands
  const N = 160, motes = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { motes[i * 3] = (Math.random() - 0.5) * 80; motes[i * 3 + 1] = -3 - Math.random() * 10; motes[i * 3 + 2] = (Math.random() - 0.5) * 80; }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(motes, 3));
  const stars = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0x6c7cc0, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 }));
  scene.add(stars);

  // full-screen darkness that closes around a point (void infusion); drawn below telegraphs
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Vector2() }, uR: { value: 2 }, uA: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec2 uC; uniform float uR, uA, uAspect; varying vec2 vP; void main(){ vec2 d = (vP - uC) * vec2(uAspect, 1.0); gl_FragColor = vec4(0.015, 0.0, 0.05, uA * smoothstep(uR, uR + 0.25, length(d))); }',
    transparent: true, depthTest: false, depthWrite: false,
  }));
  veil.frustumCulled = false; veil.renderOrder = 9; veil.visible = false; scene.add(veil);

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let trauma = 0, shakeMax = 0.3, t = 0, silver = 0, moonFull = false, infuse = null, sweep = null;
  let W = 390, H = 844, dpr = 1, ratio = 1, lastMs = 0, slowFrames = 0, frames = 0, dist = 42, baseDist = 42;
  const look = new THREE.Vector3(), lead = new THREE.Vector3(), v = new THREE.Vector3();
  let placed = false;

  const shake = (a, max = 0.3) => { if (reduced) return; trauma = Math.min(1, trauma + a); shakeMax = Math.max(shakeMax, max); };
  const h = () => G.hero;

  // ---- events
  on(G, 'swing', (e) => { actors.swing(e); fx.arc(e.x ?? h().x, e.z ?? h().z, e.ang || 0, e.heavy ? 3 : e.n, e.hot ? 0xff8a20 : 0xcfe0ff, e.heavy ? 0.6 : 0.45); });
  const sparked = new WeakMap();
  on(G, 'enemyHit', (ev) => {
    if (!ev.heavy && ev.e) { if (t - (sparked.get(ev.e) ?? -1) < 0.2) return; sparked.set(ev.e, t); }
    const big = ev.heavy || ev.e?.kind === 'brute' || ev.e?.elite, boss = ev.e?.boss;
    const y = boss ? 2.2 : 0.8;
    fx.burst(ev.x, y, ev.z, ev.heavy ? 9 : 4, ev.src === 'burn' ? PAL.fire : ev.src === 'blade' ? 0xfff2c8 : 0x6478c8, ev.heavy ? 7 : 4.5, ev.heavy ? 0.18 : 0.12, 0.22);
    if (ev.src !== 'blade') return;
    if (ev.heavy) { clock.hitstop(big ? 0.055 : 0.035); shake(boss ? 0.35 : 0.22, boss ? 0.4 : 0.25); fx.ring(ev.x, ev.z, 0.3, 1.6, 0.2, 0xfff2c8, false, 0.6); }
  });
  on(G, 'enemyKilled', ({ e }) => { actors.die(e); if (e.elite || e.kind === 'brute') { clock.hitstop(0.075); shake(0.45); fx.ring(e.x, e.z, 0.5, 3, 0.35, 0xe9e2ff, true); } });
  on(G, 'heroHit', (e) => { actors.hurt(); shake(0.4); fx.burst(e.x, 1, e.z, 10, 0xffffff, 5, 0.15, 0.3); });
  on(G, 'heroDied', (e) => { fx.burst(e.x, 1, e.z, 24, PAL.heroGlow, 5, 0.25, 0.9); shake(0.6); });
  on(G, 'heroRespawn', (e) => { fx.ring(e.x, e.z, 3, 0.4, 0.6, PAL.heroGlow, true); fx.burst(e.x, 0.5, e.z, 16, PAL.heroGlow, 2, 0.2, 0.7); });
  on(G, 'heroHeal', (e) => { for (let i = 0; i < 8; i++) fx.glow(e.x + Math.random() - 0.5, 0.4 + Math.random(), e.z + Math.random() - 0.5, 0, 1.4, 0, 0.7, 0.16, PAL.heal); });
  on(G, 'nearMiss', (e) => fx.ring(e.x, e.z, 0.6, 2.2, 0.3, 0xffffff, false, 0.7, 0.3));
  on(G, 'telegraphFire', ({ tg }) => { fx.tgFired(tg); if (tg.owner?.boss) actors.strike(); if (tg.owner?.boss || tg.owner?.kind === 'brute') shake(tg.owner.boss ? 0.55 : 0.3, tg.owner.boss ? 0.55 : 0.3); });
  on(G, 'pickup', (e) => {
    const c = { ember: PAL.ember, ore: PAL.ore, berry: PAL.berry, shiny: PAL.shiny, void: 0x9a6cff }[e.kind] || 0xffffff;
    fx.burst(e.x, 1, e.z, e.kind === 'shiny' || e.kind === 'void' ? 18 : 3, c, 2.5, 0.12, 0.3);
  });
  on(G, 'mineHit', ({ o }) => { if (!o) return; fx.burst(o.x, 0.8, o.z, 4, PAL.ore, 3.5, 0.13, 0.3); fx.burst(o.x, 0.6, o.z, 3, 0x8a8f98, 3, 0.16, 0.5, true); });
  on(G, 'oreBroken', (e) => { fx.burst(e.x, 0.6, e.z, 12, 0x8a8f98, 4.5, 0.28, 0.7, true); fx.burst(e.x, 0.8, e.z, 8, PAL.ore, 5, 0.16, 0.4); shake(0.18); });
  on(G, 'beaconHit', (e) => fx.burst(e.x, 1.7, e.z, 5, PAL.ember, 3, 0.12, 0.3));
  on(G, 'beaconOut', (e) => { fx.burst(e.x, 1.7, e.z, 20, 0x8890a8, 2, 0.3, 1.1); fx.ring(e.x, e.z, 1, 7, 0.8, 0x5a6488, true); });
  on(G, 'beaconLit', ({ id }) => { const l = LAND[id]; if (l) { fx.ring(l.x, l.z, 0.5, 7, 0.8, PAL.heroGlow, true); fx.burst(l.x, 1.8, l.z, 18, PAL.ember, 3, 0.18, 0.8); } });
  on(G, 'landClaimed', ({ id, x, z }) => {
    const l = LAND[id], cx = l?.x ?? x, cz = l?.z ?? z;
    sweep = { x: cx, z: cz, t: 0 }; shake(0.5);
    fx.ring(cx, cz, 3, 11, 1.1, 0xffe2a0, false, 0.9, 0.2);
    for (let i = 0; i < 50; i++) { const a = (i / 50) * TAU; fx.glow(cx + Math.cos(a) * 6, -0.5, cz + Math.sin(a) * 6, Math.cos(a) * 3, 1 + Math.random() * 2, Math.sin(a) * 3, 1 + Math.random() * 0.5, 0.28, 0xb8a890); }
  });
  on(G, 'pay', (e) => { const p = G.pads.find((q) => q.id === e.id); if (p) fx.coin(h().x, h().z, p.x + Math.random() - 0.5, p.z + Math.random() - 0.5, e.kind === 'ore' || e.kind === 1 ? PAL.ore : PAL.ember); });
  on(G, 'skillUnlock', () => { for (const p of G.pedestals || []) { fx.ring(p.x, p.z, 0.2, 1.8, 0.7, PAL.heroGlow); fx.burst(p.x, 1, p.z, 10, PAL.heroGlow, 2, 0.14, 0.8); } });
  on(G, 'skillPick', () => { fx.ring(h().x, h().z, 0.4, 2.4, 0.4, PAL.heroGlow); fx.burst(h().x, 1, h().z, 12, PAL.heroGlow, 3, 0.14, 0.4); });
  const skillColor = (inf) => (inf === 'shiny' ? PAL.shiny : inf === 'void' ? 0x8a50ff : 0xbfe0ff);
  on(G, 'skillUse', (e) => {
    const c = skillColor(e.infusion);
    if (e.id === 'rift') {
      const x2 = e.x2 ?? h().x, z2 = e.z2 ?? h().z;
      fx.streak(e.x, 0.7, e.z, x2, 0.7, z2, 0.45, 0.25, c);
      const dx = x2 - e.x, dz = z2 - e.z, len = Math.hypot(dx, dz) || 1;
      // the tear left behind: jagged glowing slashes across the path
      for (let i = 0; i <= 8; i++) { const k = i / 8, s = (i % 2 ? 1 : -1) * 0.55, px = e.x + dx * k, pz = e.z + dz * k; fx.streak(px - (dz / len) * s, 0.15, pz + (dx / len) * s, px + (dx / len) * 0.5 + (dz / len) * s * 0.4, 0.15, pz + (dz / len) * 0.5 - (dx / len) * s * 0.4, 0.09, 0.9, c); }
      fx.ring(e.x, e.z, 1.2, 0.2, 0.25, c); fx.ring(x2, z2, 0.2, 1.8, 0.3, c);
    } else { fx.ring(e.x, e.z, 0.3, e.id === 'moon' ? 4 : 2, 0.45, e.id === 'kin' ? PAL.heroGlow : c, false); fx.burst(e.x, 0.8, e.z, 14, e.id === 'kin' ? 0xd8d0b0 : c, 4, 0.18, 0.4); }
  });
  on(G, 'skillReady', () => fx.ring(h().x, h().z, 2, 0.6, 0.35, 0xffffff, false, 0.45));
  on(G, 'skillEnd', (e) => fx.burst(e.x ?? h().x, 0.8, e.z ?? h().z, 8, 0xd8e4ff, 2.5, 0.14, 0.4));
  const BOOM = { mushroom: 0xc9a0ff, comet: PAL.fire, shard: PAL.frost, frost: PAL.frost, geode: PAL.ore, void: 0x8a50ff, shiny: PAL.shiny, kin: PAL.heroGlow };
  const boom = (e) => {
    const c = BOOM[e.kind] || 0xffd98a, r = e.r || 2;
    fx.ring(e.x, e.z, r * 0.25, r, 0.35, c, true, 0.6); fx.ring(e.x, e.z, r * 0.2, r, 0.28, 0xffffff, false, 0.7);
    fx.burst(e.x, 0.6, e.z, 18, c, r * 3, 0.24, 0.4); shake(0.25); if (r > 2.5) clock.hitstop(0.04);
  };
  on(G, 'blast', boom); on(G, 'boom', boom);
  on(G, 'launch', (e) => { fx.ring(e.x, e.z, 0.4, 2.4, 0.35, 0xe6fbff, true); fx.burst(e.x, 0.3, e.z, 16, 0xe6fbff, 3, 0.18, 0.5); });
  on(G, 'land', (e) => { fx.ring(e.x, e.z, 0.5, e.r || 2, 0.35, 0xe6fbff, true); fx.burst(e.x, 0.2, e.z, 14, 0xb8b0a0, 5, 0.2, 0.45, true); shake(0.3); });
  on(G, 'bolt', (e) => {
    if (!e.chain) fx.bolt(e.x, 7, e.z, e.x2 ?? e.x, 0.2, e.z2 ?? e.z);
    else fx.bolt(e.x, 0.9, e.z, e.x2 ?? e.x, 0.9, e.z2 ?? e.z, PAL.frost, 0.1);
    fx.burst(e.x2 ?? e.x, 0.6, e.z2 ?? e.z, 7, PAL.storm, 4, 0.14, 0.25);
  });
  on(G, 'rise', (e) => { fx.ring(e.x, e.z, 1.4, 0.2, 0.5, 0x8ff0d0); for (let i = 0; i < 12; i++) fx.glow(e.x + Math.random() - 0.5, 0.1, e.z + Math.random() - 0.5, 0, 1.5 + Math.random(), 0, 0.8, 0.16, 0x8ff0d0); });
  on(G, 'bladeHot', () => fx.burst(h().x, 1, h().z, 16, PAL.fire, 3.5, 0.2, 0.4));
  on(G, 'moonFull', (e) => { moonFull = !!e.on; if (e.on) fx.ring(h().x, h().z, 1, 18, 1.4, 0xdce8ff, true, 0.5); });
  on(G, 'combo', (e) => { if (e.first) { fx.ring(h().x, h().z, 0.5, 6, 0.8, 0xfff2b0, false, 0.9, 0.4); fx.burst(h().x, 1.4, h().z, 24, 0xfff2b0, 6, 0.2, 0.6); clock.slowmo(0.4, 0.4); } });
  on(G, 'secretStep', () => { const g = G.ground?.[G.ground.length - 1]; if (g) { fx.ring(g.x, g.z, 0.2, g.r * 1.4, 0.8, 0x9fc4ff, false, 0.6); fx.burst(g.x, 0.2, g.z, 6, 0xcfe0ff, 1, 0.1, 0.9); } });
  on(G, 'secretFound', () => { fx.ring(h().x, h().z, 0.5, 9, 1.6, 0xcfd8ff, true, 0.7); });
  on(G, 'infuse', ({ kind }) => {
    infuse = { kind, t: 0, snapped: false };
    actors.spin(); clock.slowmo(0.35, 0.5);
    if (kind === 'shiny') { fx.ring(h().x, h().z, 0.3, 5, 0.6, PAL.shiny, true); fx.burst(h().x, 1.2, h().z, 40, PAL.shiny, 8, 0.24, 0.8); }
  });
  on(G, 'bossSpawn', () => shake(0.6, 0.5));
  on(G, 'bossIntro', () => { const b = G.boss; if (b) { fx.ring(b.x, b.z, 1, 10, 1.2, 0x8a78d0, true); fx.burst(b.x, 2, b.z, 40, 0x8a78d0, 6, 0.3, 1); } shake(0.8, 0.5); });
  on(G, 'bossPhase', () => { const b = G.boss; clock.slowmo(0.35, 0.5); shake(0.9, 0.6); if (b) { fx.ring(b.x, b.z, 1, 12, 0.9, 0xc8b8ff, true); fx.burst(b.x, 4.6, b.z, 30, 0xfff0b0, 7, 0.3, 0.9); } });
  on(G, 'bossDown', (e) => {
    clock.slowmo(0.25, 1.2); shake(1, 0.6);
    fx.burst(e.x, 2.5, e.z, 60, 0xcfc9ea, 8, 0.45, 1.6, true); fx.burst(e.x, 2.5, e.z, 60, 0xfff0c0, 9, 0.3, 1.4);
    fx.ring(e.x, e.z, 0.5, 14, 1.6, 0xfff0c0, true);
  });
  on(G, 'won', () => { for (let i = 0; i < 80; i++) fx.glow(h().x + (Math.random() - 0.5) * 14, Math.random() * 1, h().z + (Math.random() - 0.5) * 18, 0, 0.6 + Math.random() * 1.6, 0, 2.5 + Math.random() * 2, 0.14, i % 2 ? PAL.ember : 0xffffff); });

  // draw everything once (hidden effects included) so no shader compiles in the middle of a fight
  function prewarm() {
    world.warm(); fx.warm();
    const undo = [];
    scene.traverse((o) => {
      const { visible, frustumCulled, count } = o;
      undo.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; if (o.isInstancedMesh) o.count = count; });
      o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !count) o.count = 1;
    });
    renderer.compile(scene, camera); renderer.render(scene, camera);
    for (const f of undo) f();
  }
  prewarm();

  function resize(w, hh, d = 1) {
    W = w; H = hh; dpr = Math.min(d, 2); ratio = ratio < 1 ? ratio : 1;
    renderer.setPixelRatio(Math.max(1, dpr * ratio)); renderer.setSize(w, hh, false);
    canvas.style.width = w + 'px'; canvas.style.height = hh + 'px';
    camera.aspect = w / hh;
    const k = 2 * Math.tan((camera.fov * Math.PI) / 360);
    baseDist = Math.max(13.5 / (k * camera.aspect), 20 / k); // portrait: width 13.5; wide: height 20
    camera.updateProjectionMatrix(); veil.material.uniforms.uAspect.value = camera.aspect;
  }

  function adapt() { // lower the pixel ratio when frames stay slow
    const now = performance.now(), ms = now - lastMs; lastMs = now;
    if (ms > 200) return;
    frames++; if (ms > 20) slowFrames++;
    if (frames < 60) return;
    if (slowFrames > 45 && dpr * ratio > 1) { ratio *= 0.8; renderer.setPixelRatio(Math.max(1, dpr * ratio)); renderer.setSize(W, H, false); }
    frames = slowFrames = 0;
  }

  function camUpdate(dt, real) {
    const hr = G.hero;
    const vx = (hr.x - hr.px) * 60, vz = (hr.z - hr.pz) * 60, k = 1 - Math.exp(-real * 3);
    const boost = hr.airborne > 0 ? 0 : 0.22;
    lead.x += (Math.max(-7, Math.min(7, vx)) * boost - lead.x) * k; lead.z += (Math.max(-7, Math.min(7, vz)) * boost - lead.z) * k;
    let tx = hr.x + lead.x, tz = hr.z + lead.z - 1.4;
    const b = G.boss;
    if (b && !b.dead) { tx += Math.max(-3, Math.min(3, (b.x - hr.x) * 0.22)); tz += Math.max(-4, Math.min(3, (b.z - hr.z) * 0.22)); }
    if (!placed || Math.hypot(tx - look.x, tz - look.z) > 20) { look.set(tx, 0, tz); dist = baseDist; placed = true; }
    const f = 1 - Math.exp(-real * 7);
    look.x += (tx - look.x) * f; look.z += (tz - look.z) * f;
    dist += (baseDist * (G.phase === 'boss' ? 1.2 : 1) - dist) * (1 - Math.exp(-real * 1.5));
    trauma = Math.max(0, trauma - real * 2.4);
    if (!trauma) shakeMax = 0.3;
    const s = trauma * trauma * shakeMax;
    camera.position.set(look.x + Math.sin(t * 71) * s, Math.sin(PITCH) * dist + Math.sin(t * 89) * s, look.z + Math.cos(PITCH) * dist);
    camera.lookAt(camera.position.x, 0, look.z + Math.sin(t * 57) * s * 0.5);
    scene.fog.near = dist + 6; scene.fog.far = dist + 55;
    camera.updateMatrixWorld();
  }

  let lastT = 0;
  function render(dt, alpha) {
    adapt();
    const now = performance.now() / 1000, real = Math.min(0.1, now - lastT || 0.016); lastT = now;
    t += dt;
    camUpdate(dt, real);

    // light: warm hearth flicker, silver night under a full moon
    const m = moonFull ? 1 : (G.moon || 0) * 0.3;
    silver += (m - silver) * Math.min(1, real * 2);
    hemi.intensity = 1.9 + silver * 0.6; hemi.color.copy(hemiBase).lerp(hemiSilver, silver); moon.intensity = 1.5 + silver * 0.5;
    fire.intensity = 28 + Math.sin(t * 11) * 3 + Math.sin(t * 27) * 2;
    if (sweep) {
      sweep.t += dt;
      if (sweep.t > 1.3) sweep = null;
      else { const k = sweep.t / 1.3, x = sweep.x - 6 + k * 12; for (let i = 0; i < 4; i++) fx.glow(x + (Math.random() - 0.5), 0.2 + Math.random() * 1.5, sweep.z + (Math.random() - 0.5) * 11, 0, 2.5, 0, 0.6, 0.2, 0xfff0c8); }
    }
    fire.distance = 16;

    world.sync(dt, t);
    actors.sync(dt, t, alpha, world.halos);
    fx.pickups(t, alpha, world.halos);
    fx.projectiles(alpha);
    world.end();

    veil.visible = false;
    if (infuse) {
      infuse.t += real; const k = infuse.t / 1.2, hr = G.hero;
      if (k >= 1) infuse = null;
      else if (infuse.kind === 'shiny') {
        for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, r = 0.5 + Math.random() * 1.8, x = hr.x + Math.cos(a) * r, z = hr.z + Math.sin(a) * r, y = Math.random() * 1.5; fx.streak(x, y, z, x, y + 1.2 + Math.random() * 2, z, 0.08, 0.3, PAL.shiny); }
        for (let i = 0; i < 8; i++) { const a = infuse.t * 3 + (i / 8) * TAU, r = 1 + k * 2.5; fx.streak(hr.x + Math.cos(a) * 0.9, 0.15, hr.z + Math.sin(a) * 0.9, hr.x + Math.cos(a) * r, 0.15, hr.z + Math.sin(a) * r, 0.12 * (1 - k), 0.03, PAL.shiny); }
      } else {
        const u = veil.material.uniforms;
        v.set(hr.x, 0.8, hr.z).project(camera); u.uC.value.set(v.x, v.y);
        const c = Math.min(1, k / 0.6);
        u.uR.value = 0.1 + (1 - c) ** 1.4 * 1.5; u.uA.value = k < 0.6 ? Math.min(0.92, c * 1.6) : Math.max(0, 0.92 * (1 - (k - 0.6) * 6)); veil.visible = true;
        if (k < 0.55) { const a = Math.random() * TAU; fx.glow(hr.x + Math.cos(a) * 4, 0.8, hr.z + Math.sin(a) * 4, -Math.cos(a) * 9, 0, -Math.sin(a) * 9, 0.42, 0.2, 0x9a6cff); }
        else if (!infuse.snapped) { infuse.snapped = true; fx.ring(hr.x, hr.z, 0.3, 8, 0.55, 0x8a50ff, true, 1); fx.ring(hr.x, hr.z, 0.3, 6, 0.4, 0xd0b8ff); fx.burst(hr.x, 1, hr.z, 30, 0x9a6cff, 9, 0.24, 0.6); shake(0.6); }
      }
    }
    fx.update(dt, t);
    stars.position.set(look.x * 0.7, 0, look.z * 0.7);
    renderer.render(scene, camera);
  }

  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
  }

  return { render, resize, project, info: renderer.info };
}
