// Effects: particles, streaks, shockwaves, blade arcs, telegraphs, projectiles, pickups.
import * as THREE from 'three';
import { mat, glowMat, Pool, PRIM, WHITE, make } from './geo.js';
import { pickupGeo } from './models.js';
import { PAL } from '../palette.js';

const TAU = Math.PI * 2;
const colors = new Map();
export const C = (hex) => colors.get(hex) || (colors.set(hex, new THREE.Color(hex)), colors.get(hex));
const tmp = new THREE.Color();

function softTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Fixed ring buffer of particles written straight into an InstancedMesh. */
class Particles {
  constructor(scene, geo, material, cap) {
    this.pool = new Pool(scene, geo, material, cap);
    this.cap = cap; this.i = 0;
    this.d = Array.from({ length: cap }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.1, g: 0, c: WHITE, tx: null, tz: 0 }));
  }
  add(x, y, z, vx, vy, vz, life, s, color, g = 0) {
    const p = this.d[this.i]; this.i = (this.i + 1) % this.cap;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.s = s; p.c = C(color); p.g = g; p.tx = null;
    return p;
  }
  update(dt) {
    const pool = this.pool; pool.begin();
    for (const p of this.d) {
      if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) continue;
      const k = p.life / p.max;
      if (p.tx !== null) { // flies in an arc to a target (coins)
        const t = 1 - k;
        pool.put(p.x + (p.tx - p.x) * t, p.y * k + 0.15 + Math.sin(t * Math.PI) * 1.6, p.z + (p.tz - p.z) * t, p.s, p.s, p.s, p.life * 14, p.c);
        continue;
      }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.g && p.y < 0.05 && p.y > -0.5) { p.y = 0.05; p.vy *= -0.4; p.vx *= 0.8; p.vz *= 0.8; }
      const s = p.s * Math.min(1, k * 1.8);
      pool.put(p.x, p.y, p.z, s, s, s, p.life * 7, p.c, p.life * 5);
    }
    pool.end();
  }
}

const TG_VERT = `uniform float uExt; varying vec2 vP;
void main(){ vP = position.xz * uExt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TG_FRAG = `uniform int uShape; uniform float uT, uR, uHalf, uLen, uW, uRad, uTime, uFade; uniform vec2 uGap[4]; uniform vec3 uColor;
varying vec2 vP;
float wrap(float a){ return abs(mod(a + 3.14159265, 6.2831853) - 3.14159265); }
void main(){
  float r = length(vP), d, prog = 0.0;
  if (uShape == 0) { d = r - uR; prog = step(r, uR * uT); }
  else if (uShape == 1) { float a = abs(atan(vP.y, vP.x)); d = max(r - uR, (a - uHalf) * r); prog = step(r, uR * uT); }
  else if (uShape == 2) { d = max(max(-vP.x, vP.x - uLen), abs(vP.y) - uW * 0.5); prog = step(abs(vP.y), uW * 0.5 * uT); }
  else {
    float ang = atan(vP.y, vP.x), gd = -100.0;
    for (int i = 0; i < 4; i++) if (uGap[i].y > 0.0) gd = max(gd, (uGap[i].y - wrap(ang - uGap[i].x)) * r);
    if (uRad < 0.0) { d = max(r - uR, gd); prog = step(r, uR * uT) * 0.6; }
    else d = max(abs(r - uRad) - uW * 0.5, gd);
  }
  float aa = fwidth(d) + 0.001;
  float inside = 1.0 - smoothstep(-aa, aa, d);
  float border = 1.0 - smoothstep(0.075, 0.075 + aa, abs(d + 0.075));
  float edge = smoothstep(-aa, aa, d) * (1.0 - smoothstep(0.08, 0.08 + aa, d)); // dark rim for contrast on light ground
  float hot = smoothstep(0.75, 1.0, uT);
  float pulse = hot * (0.5 + 0.5 * sin(uTime * 34.0));
  float alpha = inside * (0.32 + prog * 0.18 + pulse * 0.15);
  if (uShape == 3 && uRad >= 0.0) alpha = inside * 0.78;
  if (uShape == 3 && uRad < 0.0) alpha *= 0.8;
  alpha = max(alpha, max(border * 0.98, edge * 0.7));
  if (alpha * uFade < 0.01) discard;
  vec3 c = mix(uColor, vec3(1.0), border * pulse * 0.4);
  gl_FragColor = vec4(mix(c, vec3(0.03, 0.0, 0.012), edge), alpha * uFade);
  #include <colorspace_fragment>
}`;

export function createFx(scene, G) {
  const softTex = softTexture();
  const glows = new Particles(scene, PRIM.octa, glowMat(), 700);
  const shards = new Particles(scene, PRIM.tetra, new THREE.MeshBasicMaterial(), 320);

  // ---- streaks: bolts, rays, tears, dash lines
  const streakPool = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), glowMat(), 180);
  const streaks = Array.from({ length: 180 }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, len: 1, ry: 0, rz: 0, w: 0.1, c: WHITE }));
  let si = 0;
  function streak(x, y, z, x2, y2, z2, w, life, color) {
    const s = streaks[si]; si = (si + 1) % streaks.length;
    const dx = x2 - x, dy = y2 - y, dz = z2 - z, flatLen = Math.hypot(dx, dz);
    s.x = (x + x2) / 2; s.y = (y + y2) / 2; s.z = (z + z2) / 2; s.len = Math.hypot(flatLen, dy); s.ry = Math.atan2(-dz, dx); s.rz = Math.atan2(dy, flatLen);
    s.w = w; s.life = s.max = life; s.c = C(color);
  }
  function bolt(x, y, z, x2, y2, z2, color = PAL.storm, w = 0.12) {
    let px = x, py = y, pz = z;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6, j = i < 6 ? 0.45 : 0;
      const nx = x + (x2 - x) * t + (Math.random() - 0.5) * j, ny = y + (y2 - y) * t + (Math.random() - 0.5) * j, nz = z + (z2 - z) * t + (Math.random() - 0.5) * j;
      streak(px, py, pz, nx, ny, nz, w, 0.18, color); px = nx; py = ny; pz = nz;
    }
  }

  // ---- expanding shockwave rings and blade arcs (pooled meshes)
  const flatMat = () => glowMat({ side: THREE.DoubleSide });
  const thin = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), thick = new THREE.RingGeometry(0.62, 1, 48).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(thin, flatMat()); m.visible = false; scene.add(m); return { m, t: 0, dur: 1, r0: 0, r1: 1, a: 1 }; });
  let ri = 0;
  function ring(x, z, r0, r1, dur, color, wide = false, a = 0.9, y = 0.1) {
    const r = rings[ri]; ri = (ri + 1) % rings.length;
    r.t = 0; r.dur = dur; r.r0 = r0; r.r1 = r1; r.a = a; r.m.geometry = wide ? thick : thin; r.m.material.color.set(color); r.m.position.set(x, y, z); r.m.visible = true;
  }
  const arcGeo = (inner, outer, span) => {
    const g = new THREE.RingGeometry(inner, outer, 32, 2, -span / 2, span).rotateX(-Math.PI / 2), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(-p.getZ(i), p.getX(i)), rr = Math.hypot(p.getX(i), p.getZ(i));
      const k = Math.min(1, Math.max(0, (a + span / 2) / span)) ** 1.6 * (0.2 + 0.8 * ((rr - inner) / (outer - inner)));
      c.push(k, k, k);
    }
    return g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  };
  const arcGeos = [arcGeo(0.9, 2.3, 2.6), arcGeo(1.2, 2.6, 2.9), arcGeo(0.8, 3.0, TAU * 0.96)];
  const arcs = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(arcGeos[0], glowMat({ side: THREE.DoubleSide, vertexColors: true })); m.visible = false; scene.add(m); return { m, t: 0, dur: 0.2, ang: 0, dir: 1, a: 0.7 }; });
  let ai = 0;
  function arc(x, z, ang, n, color, a = 0.6) {
    const s = arcs[ai]; ai = (ai + 1) % arcs.length;
    const k = n === 3 ? 2 : n === 2 ? 1 : 0;
    s.t = 0; s.dur = k === 2 ? 0.26 : 0.18; s.ang = ang; s.dir = n === 2 ? -1 : 1; s.a = a;
    s.m.geometry = arcGeos[k]; s.m.material.color.set(color); s.m.position.set(x, 0.75, z); s.m.scale.set(1, 1, s.dir); s.m.visible = true;
  }

  // ---- telegraphs (enemy attacks only; the single place besides enemy shots that uses PAL.WARN)
  const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const tgMeshes = [];
  const tgMesh = (i) => tgMeshes[i] || (tgMeshes[i] = (() => {
    const u = { uShape: { value: 0 }, uT: { value: 0 }, uR: { value: 1 }, uHalf: { value: 1 }, uLen: { value: 1 }, uW: { value: 1 }, uRad: { value: -1 }, uExt: { value: 1 }, uTime: { value: 0 }, uFade: { value: 1 }, uGap: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) }, uColor: { value: new THREE.Color(PAL.WARN) } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, vertexShader: TG_VERT, fragmentShader: TG_FRAG, transparent: true, depthWrite: false, fog: false }));
    m.renderOrder = 10; m.frustumCulled = false; scene.add(m); return m;
  })());
  const flashes = Array.from({ length: 12 }, () => ({ tg: null, t: 0 }));
  let fi = 0;
  function drawTg(i, tg, k, fade, t) {
    const m = tgMesh(i), u = m.material.uniforms;
    const shape = tg.shape === 'circle' ? 0 : tg.shape === 'cone' ? 1 : tg.shape === 'line' ? 2 : 3;
    u.uShape.value = shape; u.uT.value = k; u.uFade.value = fade; u.uTime.value = t;
    u.uR.value = shape === 3 ? tg.r1 || 1 : tg.r || 1; u.uHalf.value = tg.half || 1; u.uLen.value = tg.len || 1; u.uW.value = tg.w || 1;
    u.uRad.value = shape === 3 && (tg.fired || tg.t >= tg.windup) ? tg.rad || 0 : -1;
    const ext = (shape === 2 ? Math.hypot(u.uLen.value, u.uW.value) : shape === 3 ? u.uR.value + u.uW.value : u.uR.value) + 0.3;
    u.uExt.value = ext; m.scale.setScalar(ext);
    for (let g = 0; g < 4; g++) { const gap = tg.gaps?.[g]; u.uGap.value[g].set(gap?.ang || 0, gap?.half || 0); }
    m.position.set(tg.x, 0.07 + (i % 8) * 0.002, tg.z); m.rotation.y = shape === 3 ? 0 : -(tg.ang || 0);
    m.visible = true;
  }
  function telegraphs(dt, t) {
    let n = 0;
    for (const tg of G.telegraphs || []) if (!tg.dead) drawTg(n++, tg, Math.min(1, tg.t / (tg.windup || 1)), 1, t);
    for (const f of flashes) if (f.tg) { f.t += dt; if (f.t > 0.16) f.tg = null; else drawTg(n++, f.tg, 1, 1 - f.t / 0.16, t); }
    for (let i = n; i < tgMeshes.length; i++) tgMeshes[i].visible = false;
  }
  const tgFired = (tg) => { if (tg.shape === 'ring') return; const f = flashes[fi]; fi = (fi + 1) % flashes.length; f.tg = tg; f.t = 0; };

  // ---- projectiles
  const shotCore = new Pool(scene, PRIM.ball, new THREE.MeshBasicMaterial({ fog: false }), 80);
  const shotShell = new Pool(scene, PRIM.ball, new THREE.MeshBasicMaterial({ color: PAL.WARN, transparent: true, opacity: 0.8, depthWrite: false, fog: false }), 320);
  const allyShell = new Pool(scene, PRIM.octa, glowMat(), 160);
  shotShell.mesh.renderOrder = 11; shotCore.mesh.renderOrder = 12;
  function projectiles(alpha) {
    shotCore.begin(); shotShell.begin(); allyShell.begin();
    for (const p of G.projectiles || []) {
      const x = (p.px ?? p.x) + (p.x - (p.px ?? p.x)) * alpha, z = (p.pz ?? p.z) + (p.z - (p.pz ?? p.z)) * alpha, s = (p.r || 0.3) * 2;
      const v = Math.hypot(p.vx, p.vz) || 1, dx = p.vx / v, dz = p.vz / v, friendly = p.friendly;
      const shell = friendly ? allyShell : shotShell;
      shotCore.put(x, 0.7, z, s * 0.7, s * 0.7, s * 0.7, 0, friendly ? C(0xfff6d0) : C(0xffe6ee));
      shell.put(x, 0.7, z, s * 1.35, s * 1.35, s * 1.35, 0, friendly ? C(PAL.heroGlow) : WHITE);
      for (let k = 1; k < 4; k++) { const sk = s * (1.1 - k * 0.24); shell.put(x - dx * k * 0.3, 0.7, z - dz * k * 0.3, sk, sk, sk, 0, friendly ? C(PAL.ember) : WHITE); }
    }
    shotCore.end(); shotShell.end(); allyShell.end();
  }

  // ---- pickups
  const picks = {};
  for (const k in pickupGeo) picks[k] = new Pool(scene, pickupGeo[k](), mat(), 90);
  function pickups(t, alpha, halos) {
    for (const k in picks) picks[k].begin();
    for (const p of G.pickups || []) {
      const P = picks[p.kind]; if (!P) continue;
      const x = (p.px ?? p.x) + (p.x - (p.px ?? p.x)) * alpha, z = (p.pz ?? p.z) + (p.z - (p.pz ?? p.z)) * alpha;
      const rare = p.kind === 'shiny' || p.kind === 'void', y = (rare ? 0.85 : 0.35) + Math.sin(t * 4 + p.id) * 0.08, s = rare ? 1.15 : 1 + Math.min(0.5, (p.n || 1) * 0.03);
      P.put(x, y, z, s, s, s, rare ? Math.sin(t * 2) * 0.4 : t * 3 + p.id);
      if (!rare) continue;
      const shiny = p.kind === 'shiny';
      halos.put(x, 0.05, z, 2.1, 1, 2.1, 0, shiny ? tmp.setRGB(0.5, 0.36, 0.05) : tmp.setRGB(0.2, 0.06, 0.6));
      if (Math.random() < 0.5) {
        const a = Math.random() * TAU, d = 1.3;
        if (shiny) glows.add(x, y, z, Math.cos(a) * 0.6, 1.6, Math.sin(a) * 0.6, 0.7, 0.14, PAL.shiny);
        else glows.add(x + Math.cos(a) * d, y, z + Math.sin(a) * d, -Math.cos(a) * d * 2, 0, -Math.sin(a) * d * 2, 0.5, 0.14, 0xa070ff);
      }
      if (shiny) for (let i = 0; i < 4; i++) { const a = t + i * TAU / 4; streak(x, y, z, x + Math.cos(a) * 1.1, y + Math.sin(a) * 1.1, z, 0.05, 0.02, 0x806a20); }
    }
    for (const k in picks) picks[k].end();
  }

  function burst(x, y, z, n, color, speed = 4, size = 0.14, life = 0.35, solid = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8);
      (solid ? shards : glows).add(x, y, z, Math.cos(a) * v, (Math.random() - (solid ? -0.3 : 0.3)) * speed, Math.sin(a) * v, life * (0.7 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.7), color, solid ? 16 : 3);
    }
  }
  function coin(x, z, tx, tz, color) { const p = glows.add(x, 0.9, z, 0, 0, 0, 0.45, 0.22, color); p.tx = tx; p.tz = tz; }

  function update(dt, t) {
    glows.update(dt); shards.update(dt);
    streakPool.begin();
    for (const s of streaks) {
      if (s.life <= 0) continue;
      const w = s.w * Math.min(1, (s.life / s.max) * 2);
      streakPool.put(s.x, s.y, s.z, s.len, w, w, s.ry, s.c, 0, s.rz); s.life -= dt || 0.001;
    }
    streakPool.end();
    for (const r of rings) if (r.m.visible) {
      r.t += dt; const k = r.t / r.dur;
      if (k >= 1) { r.m.visible = false; continue; }
      const e = 1 - (1 - k) * (1 - k); r.m.scale.setScalar(Math.max(0.01, r.r0 + (r.r1 - r.r0) * e)); r.m.material.opacity = r.a * (1 - k);
    }
    for (const s of arcs) if (s.m.visible) {
      s.t += dt; const k = s.t / s.dur;
      if (k >= 1) { s.m.visible = false; continue; }
      s.m.rotation.y = -(s.ang + s.dir * (k - 0.6) * 1.6); s.m.material.opacity = s.a * Math.min(1, (1 - k) * 2);
    }
    telegraphs(dt, t);
  }

  return { softTex, warm: () => { for (let i = 0; i < 4; i++) tgMesh(i); }, glow: glows.add.bind(glows), burst, coin, streak, bolt, ring, arc, tgFired, projectiles, pickups, update };
}
