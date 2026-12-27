// Hero, enemies, boss, stone kin, allies, orbiting blades, wells, blob shadows.
import * as THREE from 'three';
import { mat, glowMat, make, Pool, PRIM, WHITE } from './geo.js';
import * as M from './models.js';
import { C } from './fx.js';
import { PAL } from '../palette.js';

const TAU = Math.PI * 2;
const col = new THREE.Color();
const lerp = (a, b, t) => a + (b - a) * t;
const at = (o, k, pk, alpha) => (o[pk] === undefined ? o[k] : lerp(o[pk], o[k], alpha));

export function createActors(scene, G, fx) {
  const enemyMat = mat({ rim: 0.55 });
  const enemies = {}; for (const k in M.enemyGeo) enemies[k] = new Pool(scene, M.enemyGeo[k](), enemyMat, 50);
  const crowns = new Pool(scene, M.eliteCrown(), mat(), 12);
  const shadows = new Pool(scene, new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05060c, transparent: true, opacity: 0.42, depthWrite: false }), 70);
  const vines = new Pool(scene, make((b) => { for (let i = 0; i < 6; i++) { const a = i * 1.05; b.add('torus', 0x6fae4a, Math.cos(a) * 0.55, 0.2, Math.sin(a) * 0.55, 0.55, 0.7, 0.4, 0, -a, 0.5, 0.25); } }), mat(), 30);
  const marks = new Pool(scene, PRIM.octa, new THREE.MeshBasicMaterial(), 100);
  const kins = new Pool(scene, M.kinGeo(), mat({ rim: 0.3 }), 8);
  const wisps = new Pool(scene, PRIM.ball, glowMat(), 40);
  const blades = new Pool(scene, M.bladeGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }), 16);
  const wellDisc = new Pool(scene, new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0524, transparent: true, opacity: 0.6, depthWrite: false }), 8);
  const wellRing = new Pool(scene, new THREE.RingGeometry(0.86, 1, 40, 1, 0, 5).rotateX(-Math.PI / 2), glowMat({ color: PAL.void, side: THREE.DoubleSide }), 24);

  // ---- hero
  const hero = new THREE.Group(), tilt = new THREE.Group(); hero.add(tilt); scene.add(hero);
  const heroG = M.heroGeo(), heroMat = mat({ rim: 0.5 });
  const body = new THREE.Mesh(heroG, heroMat); body.renderOrder = 2;
  const outline = new THREE.Mesh(heroG, new THREE.MeshBasicMaterial({ color: 0xff9a1e, side: THREE.BackSide })); outline.scale.set(1.13, 1.07, 1.13); outline.position.y = -0.05; outline.renderOrder = 2;
  const xray = new THREE.Mesh(heroG, new THREE.MeshBasicMaterial({ color: 0xffc04a, depthFunc: THREE.GreaterDepth, depthWrite: false })); xray.renderOrder = 1; // shows through scenery
  const bladeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const bladePivot = new THREE.Group(), blade = new THREE.Mesh(M.bladeGeo(), bladeMat); blade.position.x = 0.45; bladePivot.add(blade); bladePivot.position.y = 0.72; bladePivot.scale.setScalar(1.1);
  tilt.add(xray, outline, body, bladePivot);
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.82, 0.93, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.75, depthWrite: false }));
  foot.renderOrder = 3; scene.add(foot);
  const twin = new THREE.Group(), twinMat = new THREE.MeshBasicMaterial({ color: 0xbfd0ff, transparent: true, opacity: 0.45, depthWrite: false });
  const twinBlade = new THREE.Mesh(blade.geometry, twinMat); twinBlade.position.set(0.3, 0.72, 0.45); twin.add(new THREE.Mesh(heroG, twinMat), twinBlade); twin.visible = false; scene.add(twin);
  const hs = { swingT: 1, n: 1, ang: 0, face: Math.PI / 2, walk: 0, air: 0, spin: 0, flash: 0, dead: 0, lift: 0 };

  // ---- boss
  const boss = new THREE.Group(), bossTilt = new THREE.Group(); boss.add(bossTilt); boss.visible = false; scene.add(boss);
  const bossMat = mat({ rim: 0.75 });
  const robe = 0x6c6494, robeD = 0x3b3458, bone = 0xaaa3cf;
  const bossBody = new THREE.Mesh(make((b) => {
    b.add('taper', robe, 0, 1.1, 0, 2.0, 2.2, 2.2).add('cyl', robeD, 0, 2.35, 0, 1.2, 0.5, 1.5).add('box', bone, 0, 2.9, 0, 1.0, 0.9, 1.7).add('box', 0x120d22, 0.51, 2.75, 0, 0.05, 0.7, 0.75);
    for (const k of [-1, 1]) b.add('ico', bone, -0.05, 3.25, k * 1.15, 1.25, 0.95, 1.1).add('cone4', bone, -0.1, 3.85, k * 1.35, 0.4, 0.8, 0.4, k * 0.5, 0, 0);
    b.add('ball', bone, 0.12, 3.85, 0, 1.0, 1.05, 0.95).add('box', 0x100b1e, 0.58, 3.8, 0, 0.1, 0.6, 0.68);
    for (const k of [-1, 1]) b.add('ico', 0xffffff, 0.66, 3.88, k * 0.17, 0.14, 0.2, 0.18, 0, 0, 0, 1);
    for (let i = -2; i <= 2; i++) b.add('box', robeD, -0.8 - (i % 2) * 0.08, 1.85, i * 0.55, 0.14, 2.9 - Math.abs(i % 2) * 0.4, 0.6, 0, 0, -0.22);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.add('cone4', robeD, Math.cos(a) * 0.95, 0.1, Math.sin(a) * 1.05, 0.5, 0.6, 0.5, Math.PI, 0, 0); }
  }), bossMat);
  const armR = new THREE.Group(); armR.position.set(0.1, 3.0, 1.25);
  armR.add(new THREE.Mesh(make((b) => {
    b.add('cyl', robe, 0.35, -0.45, 0.1, 0.45, 1.2, 0.45, 0, 0, 0.65).add('ico', bone, 0.75, -0.95, 0.15, 0.55);
    b.add('box', 0x2c2440, 1.05, -0.95, 0.15, 0.7, 0.2, 0.2).add('box', bone, 1.45, -0.95, 0.15, 0.2, 0.25, 1.1);
    b.add('box', 0xe9e6ff, 2.9, -0.95, 0.15, 2.7, 0.14, 0.6, 0, 0, 0, 0.55).add('cone4', 0xe9e6ff, 4.6, -0.95, 0.15, 0.6, 0.75, 0.16, 0, 0, -Math.PI / 2, 0.55);
  }), bossMat));
  const armL = new THREE.Mesh(make((b) => { b.add('cyl', robe, 0.3, -0.55, 0, 0.45, 1.3, 0.45, 0, 0, 0.45).add('ico', bone, 0.6, -1.2, 0, 0.62); }), bossMat); armL.position.set(0.1, 3.0, -1.25);
  const crownBit = make((b) => { b.add('box', 0xfff0b0, 0, 0, 0, 0.16, 0.22, 0.44, 0, 0, 0, 0.85).add('cone4', 0xfff0b0, 0, 0.36, 0, 0.28, 0.55, 0.28, 0, 0, 0, 0.85); });
  const crown = new Pool(bossTilt, crownBit, bossMat, 6);
  const heart = new THREE.Mesh(make((b) => { b.add('octa', 0xfff6d8, 0, 0, 0, 0.6, 0.9, 0.7, 0, 0, 0, 1); }), bossMat); heart.position.set(0.85, 2.7, 0);
  bossTilt.add(bossBody, armR, armL, heart);
  const bs = { arm: 0, lean: 0, drop: 0, face: 0, strike: 0 };

  // ---- dying enemies: quick squash, then shards
  const dying = Array.from({ length: 24 }, () => ({ t: 1, kind: 'shade', x: 0, z: 0, ry: 0, s: 1 }));
  let di = 0;
  const born = new WeakMap();
  // hit flash: short, dim and rate-limited, or fast multi-hit skills keep everything white
  const flashed = new WeakMap();
  const flashing = (e, t, every) => {
    let f = flashed.get(e);
    if (e.flash > 0 && (f === undefined || t - f >= every)) flashed.set(e, (f = t));
    return f !== undefined && t - f < 0.07;
  };
  function die(e) {
    const P = enemies[e.kind]; if (!P) return;
    const d = dying[di]; di = (di + 1) % dying.length;
    d.t = 0; d.kind = e.kind; d.x = e.x; d.z = e.z; d.ry = -e.face; d.s = e.elite ? 1.45 : 1;
    const h = M.HEIGHT[e.kind] || 1;
    fx.burst(e.x, h * 0.55, e.z, e.kind === 'brute' || e.elite ? 16 : 8, PAL.enemy, 4.5, e.elite ? 0.3 : 0.22, 0.6, true);
    fx.burst(e.x, h * 0.5, e.z, 6, 0xf4f0ff, 5, 0.14, 0.25);
  }

  function drawEnemies(dt, t, alpha) {
    for (const k in enemies) enemies[k].begin();
    crowns.begin(); vines.begin(); marks.begin();
    for (const e of G.enemies || []) {
      const P = enemies[e.kind]; if (!P || e.dead) continue;
      let b = born.get(e); if (b === undefined) born.set(e, (b = t));
      const x = at(e, 'x', 'px', alpha), z = at(e, 'z', 'pz', alpha), H = M.HEIGHT[e.kind] || 1;
      const es = (e.elite ? 1.45 : 1) * Math.min(1, 0.25 + (t - b) * 3);
      let sx = es, sy = es, y = 0, rz = 0, ox = 0;
      const still = e.stun > 0;
      if (e.state === 'windup') { const k = Math.min(1, (e.st || 0) * 3); sy *= 1 - 0.2 * k; sx *= 1 + 0.14 * k; rz = 0.22 * k; ox = Math.sin(t * 55) * 0.05; }
      else if (e.state === 'attack') { sx *= 1.12; sy *= 0.92; rz = -0.35; }
      else if (!still) { const w = t * (e.speed || 2) * 3.4 + e.id; y = Math.abs(Math.sin(w)) * (e.kind === 'brute' ? 0.09 : 0.14); sy *= 1 + Math.sin(w * 2) * 0.05; }
      if (e.kind === 'shade') y += 0.06;
      col.setRGB(1, 1, 1);
      if (e.chill > 0) col.setRGB(0.42, 0.85, 1.55);
      if (e.burn > 0) col.setRGB(1.5, 1.15 + Math.sin(t * 20) * 0.08, 0.35);
      if (flashing(e, t, 0.25)) col.multiplyScalar(1.9);
      P.put(x + ox, y, z, sx, sy, sx, -(e.face || 0), col, 0, rz);
      shadows.put(x, 0.025, z, (e.r || 0.5) * 1.15, 1, (e.r || 0.5) * 1.15);
      if (e.elite) crowns.put(x, H * es + 0.45 + Math.sin(t * 3) * 0.08, z, 1.1, 1.1, 1.1, t);
      if (e.snare > 0) vines.put(x, 0, z, e.r * 1.9, es, e.r * 1.9, e.id);
      if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; marks.put(x + Math.cos(a) * 0.45, H * es + 0.25, z + Math.sin(a) * 0.45, 0.18, 0.18, 0.18, a, C(0xfff2a0)); }
      if (e.mark > 0) marks.put(x, H * es + 0.55, z, 0.3, 0.42, 0.3, t * 3, C(0xb18cff));
      if (e.burn > 0 && Math.random() < 0.3) fx.glow(x + (Math.random() - 0.5) * 0.6, H * 0.6, z + (Math.random() - 0.5) * 0.6, 0, 1.8, 0, 0.4, 0.2, PAL.fire);
      if (e.chill > 0 && Math.random() < 0.08) fx.glow(x + (Math.random() - 0.5), H * 0.8, z + (Math.random() - 0.5), 0, -0.5, 0, 0.6, 0.1, PAL.frost);
    }
    for (const d of dying) if (d.t < 0.14) {
      d.t += dt; const k = d.t / 0.14;
      enemies[d.kind].put(d.x, 0, d.z, d.s * (1 + k * 0.6), d.s * (1 - k * 0.75), d.s * (1 + k * 0.6), d.ry, col.setRGB(2.4, 2.4, 2.6));
    }
    for (const k in enemies) enemies[k].end();
    crowns.end(); vines.end(); marks.end();
  }

  function drawHero(dt, t, alpha, halos) {
    const h = G.hero, x = at(h, 'x', 'px', alpha), z = at(h, 'z', 'pz', alpha);
    const moving = h.moving ?? Math.hypot(h.x - h.px, h.z - h.pz) > 0.01;
    let d = (h.face ?? 0) - hs.face; d = Math.atan2(Math.sin(d), Math.cos(d)); hs.face += d * Math.min(1, dt * 18);
    hs.walk += dt * (moving ? 13 : 0);
    // vent flight: height follows the share of the flight that is left
    if (h.airborne > 0) { hs.air = Math.max(hs.air, h.airborne); hs.lift = Math.sin(Math.PI * (1 - h.airborne / hs.air)) * 3.2; } else { hs.air = 0; hs.lift = 0; }
    const bob = moving && !hs.lift ? Math.abs(Math.sin(hs.walk)) : 0;
    const sq = moving ? 1 + Math.sin(hs.walk * 2) * 0.06 : 1 + Math.sin(t * 2.5) * 0.015;
    hs.spin = Math.max(0, hs.spin - dt); hs.flash = Math.max(0, hs.flash - dt); hs.dead = h.dead ? Math.min(1, hs.dead + dt * 3) : 0;
    const y = hs.lift + bob * 0.13 + (hs.spin > 0 ? Math.sin((1 - hs.spin / 1.2) * Math.PI) * 0.8 : 0);
    hero.position.set(x, y, z);
    hero.rotation.y = -hs.face + (hs.spin > 0 ? (hs.spin / 1.2) ** 2 * TAU * 3 : 0);
    tilt.rotation.z = hs.dead * 1.45 - (moving ? 0.12 : 0);
    tilt.scale.set(1.2 / Math.sqrt(sq), 1.2 * sq * (1 - hs.dead * 0.3), 1.2 / Math.sqrt(sq));
    // blade: rests low at the side, sweeps through the swing
    hs.swingT += dt;
    const k = hs.swingT / (hs.n === 3 ? 0.24 : 0.16);
    if (k < 1) {
      const e = 1 - (1 - k) ** 3, span = hs.n === 3 ? TAU : 3.2, dir = hs.n === 2 ? -1 : 1;
      bladePivot.rotation.set(0, -(hs.ang - hs.face + dir * span * (e - 0.5)), 0.05);
    } else bladePivot.rotation.set(0, -1.25, 0.5);
    if (h.heat > 0) { bladeMat.color.setRGB(1.25, 0.62, 0.18); if (Math.random() < 0.6) { const a = hs.face + 1.3; fx.glow(x + Math.cos(a) * (0.8 + Math.random() * 0.8), y + 0.9, z + Math.sin(a) * (0.8 + Math.random() * 0.8), 0, 1.4, 0, 0.35, 0.18, PAL.fire); } }
    else bladeMat.color.setRGB(1, 1, 1);
    heroMat.color.setScalar(hs.flash > 0 ? 2.5 : 1);
    outline.material.color.set(hs.flash > 0 ? 0xffffff : 0xff9a1e);
    foot.position.set(x, 0.05, z); foot.visible = !h.dead; foot.material.opacity = 0.65 + Math.sin(t * 3) * 0.12;
    halos.put(x, 0.045, z, 2.0, 1, 2.0, 0, h.heat > 0 ? col.setRGB(0.4, 0.15, 0.02) : col.setRGB(0.2, 0.14, 0.05));
    shadows.put(x, 0.03, z, 0.6 - hs.lift * 0.07, 1, 0.6 - hs.lift * 0.07);
    if (h.ghost > 0) fx.glow(x, 0.7, z, 0, 0, 0, 0.25, 0.55, 0xffd98a);
  }

  function drawBoss(dt, t, alpha, halos) {
    const b = G.boss;
    boss.visible = !!b && !b.dead; crown.begin(); boss.scale.setScalar(1.15);
    if (boss.visible) {
      const x = at(b, 'x', 'px', alpha), z = at(b, 'z', 'pz', alpha), p2 = b.phase === 2;
      const open = b.state === 'open';
      const leap = b.state === 'leap' ? Math.sin(Math.PI * Math.min(1, b.st / (b.leapT || 1))) * 4 : 0;
      bs.strike = Math.max(0, bs.strike - dt);
      // the simulation has no 'attack' state: the blade comes down when one of his telegraphs fires
      const atk = bs.strike > 0, wind = !atk && (b.state === 'windup' || b.state === 'leap'), rage = b.state === 'rage' || b.state === 'intro';
      const arm = wind || rage ? 1.35 : atk ? -0.25 : open ? -0.55 : 0.25 + Math.sin(t * 2) * 0.08;
      const k = Math.min(1, dt * (atk ? 25 : 8));
      bs.arm += (arm - bs.arm) * k; bs.lean += ((wind ? 0.18 : atk ? -0.3 : open ? -0.2 : -0.05) - bs.lean) * k; bs.drop += ((open ? -0.95 : 0) - bs.drop) * k;
      let d = (b.face ?? 0) - bs.face; bs.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 8);
      const step = b.state === 'walk' ? Math.abs(Math.sin(t * 4)) * 0.18 : 0;
      boss.position.set(x, leap + step, z); boss.rotation.y = -bs.face;
      bossTilt.position.y = bs.drop; bossTilt.rotation.z = bs.lean;
      armR.rotation.z = bs.arm; armR.rotation.y = atk ? 0.9 : wind ? -0.4 : 0;
      armL.rotation.z = wind || rage ? 1.1 : open ? -0.3 : 0.1;
      heart.visible = open; heart.scale.setScalar(1.5 + Math.sin(t * 10) * 0.3);
      if (open) { halos.put(x, 0.06, z, 2.4 + (t % 0.8) * 2, 1, 2.4 + (t % 0.8) * 2, 0, col.setRGB(0.3, 0.22, 0.05)); }
      bossMat.color.setRGB(1, 1, 1);
      if (b.invuln) bossMat.color.setRGB(1.5 + Math.sin(t * 16) * 0.4, 1.5, 2);
      if (b.chill > 0) bossMat.color.setRGB(0.7, 0.95, 1.4);
      if (flashing(b, t, 0.35)) bossMat.color.multiplyScalar(1.3);
      for (let i = 0; i < 5; i++) {
        if (p2) { const a = t * 1.3 + (i / 5) * TAU; crown.put(Math.cos(a) * 1.05, 4.9 + Math.sin(t * 2.5 + i * 2) * 0.22, Math.sin(a) * 1.05, 1, 1, 1, -a, WHITE, Math.sin(t + i) * 0.5, 0.35); }
        else { const a = (i / 5) * TAU; crown.put(0.12 + Math.cos(a) * 0.38, 4.45, Math.sin(a) * 0.38, 0.85, 0.85, 0.85, -a); }
      }
      shadows.put(x, 0.03, z, 1.9 - leap * 0.2, 1, 1.9 - leap * 0.2);
      halos.put(x, 0.04, z, 3.4, 1, 3.4, 0, open ? col.setRGB(0.45, 0.34, 0.12) : col.setRGB(0.14, 0.1, 0.34));
      if (open) { fx.glow(x + Math.cos(bs.face) * 0.9, 1.8, z + Math.sin(bs.face) * 0.9, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0.5, 0.16, 0xfff0b0); }
      for (let i = 0; i < (p2 ? 3 : 1); i++) if (Math.random() < 0.6) fx.glow(x + (Math.random() - 0.5) * 2, leap + Math.random() * (p2 ? 2.5 : 1), z + (Math.random() - 0.5) * 2, 0, p2 ? 3 : 1.2, 0, p2 ? 0.8 : 0.6, p2 ? 0.32 : 0.18, p2 ? 0xb9a8ff : 0x6a5aa8);
    }
    crown.end();
  }

  function drawOthers(dt, t, alpha, halos) {
    kins.begin(); wisps.begin(); blades.begin(); wellDisc.begin(); wellRing.begin();
    for (const k of G.decoys || []) {
      const inf = k.infusion; col.setRGB(1, 1, 1);
      if (inf === 'shiny') col.setRGB(1.5, 1.25, 0.45); else if (inf === 'void') col.setRGB(0.7, 0.45, 1.5);
      if (k.flash > 0) col.setRGB(3, 3, 3);
      const pop = Math.min(1, (k.t ?? 1) * 5) * (k.half ? 0.75 : 1), shake = k.life !== undefined && k.life - (k.t || 0) < 1 ? Math.sin(t * 40) * 0.04 : 0;
      kins.put(k.x + shake, 0, k.z, pop, pop * (1 + Math.sin(t * 4) * 0.02), pop, -(G.hero.face || 0), col);
      shadows.put(k.x, 0.025, k.z, 0.65, 1, 0.65);
      halos.put(k.x, 0.04, k.z, 1.7, 1, 1.7, 0, inf === 'void' ? col.setRGB(0.18, 0.06, 0.45) : col.setRGB(0.25, 0.18, 0.05));
    }
    let tw = null;
    for (const a of G.allies || []) {
      const x = at(a, 'x', 'px', alpha), z = at(a, 'z', 'pz', alpha);
      if (a.kind === 'twin') { tw = a; twin.position.set(x, 0.05 + Math.sin(t * 2) * 0.06, z); twin.rotation.y = -(a.face || 0); continue; }
      const y = 1.1 + Math.sin(t * 5 + a.id) * 0.2;
      wisps.put(x, y, z, 0.3, 0.3, 0.3, 0, C(0xeafff4)); wisps.put(x, y, z, 0.7, 0.7, 0.7, 0, C(0x1f6a5a));
      halos.put(x, 0.03, z, 0.8, 1, 0.8, 0, col.setRGB(0.1, 0.25, 0.2));
      if (Math.random() < 0.35) fx.glow(x, y, z, 0, -0.3, 0, 0.45, 0.13, 0x8ff0d0);
    }
    twin.visible = !!tw;
    for (const b of G.blades || []) {
      const x = at(b, 'x', 'px', alpha), z = at(b, 'z', 'pz', alpha), spin = t * 22;
      blades.put(x - Math.cos(spin) * 0.8, 0.8, z + Math.sin(spin) * 0.8, 1.15, 1.15, 1.15, spin, col.setRGB(0.4, 0.6, 1.1));
      halos.put(x, 0.04, z, 1.2, 1, 1.2, 0, col.setRGB(0.06, 0.09, 0.22));
      if (Math.random() < 0.4) fx.glow(x + Math.random() - 0.5, 0.8, z + Math.random() - 0.5, 0, 0, 0, 0.2, 0.14, 0x4a62b0);
    }
    for (const w of G.wells || []) {
      const r = (w.r || 2) * Math.min(1, (w.t ?? 1) * 4 + 0.2);
      wellDisc.put(w.x, 0.04, w.z, r, 1, r);
      for (let i = 0; i < 3; i++) { const s = r * (1 - ((t * 0.9 + i / 3) % 1) * 0.8); wellRing.put(w.x, 0.055, w.z, s, 1, s, t * 6 + i * 2); }
      if (Math.random() < 0.6) { const a = Math.random() * TAU; fx.glow(w.x + Math.cos(a) * r, 0.3, w.z + Math.sin(a) * r, -Math.cos(a) * r * 2, 0.2, -Math.sin(a) * r * 2, 0.45, 0.13, 0xa070ff); }
    }
    kins.end(); wisps.end(); blades.end(); wellDisc.end(); wellRing.end();
  }

  return {
    die,
    strike() { bs.strike = 0.25; },
    swing(ev) { hs.swingT = 0; hs.n = ev.n || 1; hs.ang = ev.ang || 0; },
    hurt() { hs.flash = 0.12; },
    spin() { hs.spin = 1.2; },
    sync(dt, t, alpha, halos) { shadows.begin(); drawHero(dt, t, alpha, halos); drawEnemies(dt, t, alpha); drawBoss(dt, t, alpha, halos); drawOthers(dt, t, alpha, halos); shadows.end(); },
  };
}
