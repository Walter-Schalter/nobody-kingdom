// Land slabs, scenery, beacons, pads, pedestals, ores, props, secret stones.
import * as THREE from 'three';
import { Builder, mat, make, Pool, glowMat, WHITE } from './geo.js';
import * as M from './models.js';
import { LANDS, LAND, HEX_R } from '../sim/landdefs.js';
import { PAL } from '../palette.js';

const TAU = Math.PI * 2, KEY = { frost: 'frostLand' };
const TINT = { forge: 0x60574a }; // the palette's forge brown turns pinkish under the cool light
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const col = new THREE.Color(), col2 = new THREE.Color();
const shade = (hex, k, to = 0xffffff) => col.set(hex).lerp(col2.set(k < 0 ? 0x000000 : to), Math.abs(k)).getHex();
const corner = (i, r, y = 0) => { const a = (i / 6) * TAU - Math.PI / 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function slab(b, base, R) {
  const N = 4, TOP = HEX_R * 0.965;
  const jit = new Map();
  // height and tint per shared vertex so facets stay watertight
  const v = (p) => { const k = Math.round(p[0] * 10) + ',' + Math.round(p[2] * 10); let y = jit.get(k); if (y === undefined) jit.set(k, (y = -R() * 0.045)); return [p[0], y, p[2]]; };
  for (let s = 0; s < 6; s++) {
    const A = corner(s, TOP), B = corner(s + 1, TOP), O = [0, 0, 0];
    const P = (i, j) => v(mix(mix(O, A, i / N), mix(O, B, i / N), i ? j / i : 0));
    for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) {
      const tone = () => shade(base, (R() - 0.5) * 0.17 + (i === N - 1 ? 0.04 : 0));
      b.tri(P(i, j), P(i + 1, j + 1), P(i + 1, j), tone());
      if (j < i) b.tri(P(i, j), P(i, j + 1), P(i + 1, j + 1), tone());
    }
    // bevelled rim, then earthy cliffs falling into the dark
    const rings = [[TOP, 0], [HEX_R, -0.22], [HEX_R * 0.97, -1.1], [HEX_R * 0.86, -2.8], [HEX_R * 0.62, -6]];
    const colors = [shade(base, 0.22), shade(0x7a5a45, 0.0), 0x604436, 0x33263a];
    for (let k = 0; k < 4; k++) {
      const [r0, y0] = rings[k], [r1, y1] = rings[k + 1];
      for (let h = 0; h < 2; h++) {
        const p = (r, y, t) => { const c = mix(corner(s, r), corner(s + 1, r), t); return [c[0], y, c[2]]; };
        const t0 = h / 2, t1 = (h + 1) / 2, c = shade(colors[k], (R() - 0.5) * 0.2);
        b.tri(p(r0, y0, t0), p(r0, y0, t1), p(r1, y1, t1), c).tri(p(r0, y0, t0), p(r1, y1, t1), p(r1, y1, t0), c);
      }
    }
  }
}

// ---- scenery (local coordinates; tall things only along the rear edge, z < -3.5)
const tree = (b, x, z, s, c) => b.add('cyl', 0x6a4a36, x, 0.35 * s, z, 0.25 * s, 0.7 * s, 0.25 * s).add('cone', c, x, 1.05 * s, z, 1.3 * s, 1.2 * s).add('cone', shade(c, 0.14), x, 1.65 * s, z, 0.9 * s, 0.9 * s);
const rock = (b, x, z, s, c) => b.add('ico', c, x, 0.2 * s, z, s, s * 0.7, s * 0.9, 0, x * 3, 0);
const tuft = (b, x, z, s, c) => { for (let i = -1; i <= 1; i++) b.add('cone4', c, x + i * 0.14 * s, 0.17 * s, z + Math.abs(i) * 0.07, 0.13 * s, (0.4 - Math.abs(i) * 0.1) * s, 0.13 * s, 0, 0, -i * 0.4); };
const flower = (b, x, z, c, glow = 0.3) => b.add('box', 0x4c7a3c, x, 0.12, z, 0.05, 0.24, 0.05).add('octa', c, x, 0.27, z, 0.2, 0.12, 0.2, 0, 0, 0, glow);
function scatter(R, n, fn, min = 1.8, max = 5.6) {
  for (let i = 0; i < n; i++) { const a = R() * TAU, d = min + Math.sqrt(R()) * (max - min); fn(Math.cos(a) * d, Math.sin(a) * d, i); }
}
const rear = (R, n, fn) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; const x = (t - 0.5) * 8.4 + (R() - 0.5); fn(x, -5.9 + Math.abs(x) * 0.42 + (R() - 0.5) * 0.5, i); } };

const SCENERY = {
  hearth(b, R) {
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; rock(b, Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.42, 0x7c8682); }
    for (const [x, z, r] of [[-2.2, 0.8, 1.2], [2.2, 0.6, -1.1]]) b.add('cyl', 0x5c5a46, x, 0.2, z, 0.45, 1.6, 0.45, Math.PI / 2, r * 0.4, 0);
    rear(R, 4, (x, z, i) => i % 3 ? rock(b, x, z, 0.9, 0x8b8f86) : tree(b, x, z, 0.85, 0x3f7a55));
    scatter(R, 36, (x, z) => tuft(b, x, z, 0.8, 0x8fb367)); scatter(R, 10, (x, z) => flower(b, x, z, 0xfff0a8), 2.5);
  },
  quarry(b, R) {
    rear(R, 6, (x, z) => { const h = 0.6 + R() * 1.1; b.add('box', 0x9aa0ac, x, h / 2, z, 1.2, h, 0.9, 0, (R() - 0.5) * 0.6, 0).add('box', 0xb4bac4, x + 0.2, h + 0.12, z, 0.7, 0.25, 0.6, 0, R(), 0); });
    b.add('box', 0x7a563c, 3.6, 0.45, 2.2, 1.1, 0.5, 0.75).add('cyl', 0x3c3438, 3.2, 0.2, 2.62, 0.35, 0.1, 0.35, 1.57).add('cyl', 0x3c3438, 4, 0.2, 2.62, 0.35, 0.1, 0.35, 1.57).add('octa', PAL.ore, 3.6, 0.82, 2.2, 0.45, 0.45, 0.45, 0, 0, 0, 0.6);
    scatter(R, 24, (x, z) => rock(b, x, z, 0.18 + R() * 0.28, 0xb0b5bf));
  },
  briar(b, R) {
    rear(R, 7, (x, z, i) => tree(b, x, z + (i % 2) * 0.6, 0.85 + R() * 0.25, i % 2 ? 0x2f7048 : 0x3d8a52));
    tree(b, -5, 1.2, 0.7, 0x2f7048); tree(b, 5.1, 0.6, 0.75, 0x3d8a52);
    scatter(R, 34, (x, z) => tuft(b, x, z, 0.9, 0x6fae58)); scatter(R, 12, (x, z, i) => flower(b, x, z, i % 2 ? 0xdfffb0 : 0xfff3c0));
  },
  gale(b, R) {
    b.add('taper', 0xe8dcc0, -3.4, 0.65, -4.2, 0.9, 1.3, 0.9).add('cone', 0x8a6a4a, -3.4, 1.55, -4.2, 1.0, 0.55, 1.0);
    b.add('cyl', 0x6a4a36, -3.4, 1.15, -3.75, 0.2, 0.3, 0.2, 1.57);
    scatter(R, 90, (x, z) => tuft(b, x, z, 0.8 + R() * 0.7, R() < 0.5 ? 0xd9e27e : 0xbcd267), 1.4, 5.9);
    rear(R, 3, (x, z) => rock(b, x + 2, z, 0.8, 0x9aa084));
  },
  frost(b, R) {
    rear(R, 6, (x, z) => { const h = 0.9 + R() * 1.1; b.add('octa', 0xd8f6ff, x, h * 0.4, z, 0.7, h, 0.7, 0, R(), (R() - 0.5) * 0.4, 0.3).add('octa', 0xb4e6fa, x + 0.45, h * 0.2, z + 0.3, 0.4, h * 0.55, 0.4, 0, 0, -0.4, 0.3); });
    scatter(R, 18, (x, z) => b.add('cyl', 0xf2fbff, x, 0.012, z, 0.6 + R() * 1.1, 0.02, 0.35 + R() * 0.6, 0, R() * 3, 0));
    scatter(R, 8, (x, z) => b.add('octa', 0xe8fbff, x, 0.15, z, 0.22, 0.45, 0.22, 0, 0, R() - 0.5, 0.4), 3);
    for (const x of [-4.6, 4.4]) b.add('cone', 0x7fb7c4, x, 0.6, -2, 0.9, 1.2, 0.9).add('cone', 0xf2fbff, x, 1.05, -2, 0.55, 0.55, 0.55);
  },
  spore(b, R) {
    rear(R, 5, (x, z, i) => { const s = 0.45 + R() * 0.3, c = i % 2 ? 0x8f64c4 : 0x5f8fc0; b.add('taper', 0xd9cde6, x, 0.8 * s, z, 0.5 * s, 1.6 * s, 0.5 * s).add('dome', c, x, 1.45 * s, z, 2.1 * s, 1.3 * s, 2.1 * s).add('ico', 0xc8fff0, x + 0.4 * s, 1.95 * s, z + 0.5 * s, 0.22 * s, 0.14 * s, 0.22 * s, 0, 0, 0, 1); });
    scatter(R, 30, (x, z, i) => b.add('dome', i % 3 ? 0xb793e0 : 0x7fe0d0, x, 0.1, z, 0.3, 0.24, 0.3, 0, 0, 0, 0.5).add('cyl', 0xe8ddc8, x, 0.06, z, 0.08, 0.13, 0.08));
  },
  forge(b, R) {
    // kept low: a tall smithy would hide whoever fights on the land behind it
    b.add('box', 0x776c5a, 2.6, 0.45, -4.4, 1.7, 0.9, 1.2).add('box', 0x4a4438, 2.6, 1.0, -4.4, 1.9, 0.22, 1.4).add('box', 0x5e5646, 3.1, 1.3, -4.6, 0.45, 0.7, 0.45);
    b.add('box', PAL.fire, 2.6, 0.32, -3.77, 0.7, 0.48, 0.06, 0, 0, 0, 1).add('box', 0xffd060, 2.6, 0.22, -3.75, 0.4, 0.25, 0.06, 0, 0, 0, 1);
    scatter(R, 14, (x, z) => b.add('box', PAL.fire, x, 0.01, z, 0.12, 0.02, 0.5 + R() * 0.9, 0, R() * 3, 0, 1), 2.4);
    scatter(R, 16, (x, z) => rock(b, x, z, 0.2 + R() * 0.25, 0x76705c), 2.5);
    rear(R, 3, (x, z) => rock(b, x - 3, z, 1.1, 0x686452));
  },
  spire(b, R) {
    rear(R, 5, (x, z, i) => { const h = 0.7 + (i % 3) * 0.6; b.add('cyl', 0x9eacc8, x, h / 2, z, 0.55, h, 0.55).add('box', 0xbcc8e0, x, h + 0.08, z, 0.75, 0.16, 0.75); });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.add('box', PAL.storm, Math.cos(a) * 3.4, 0.012, Math.sin(a) * 3.4, 0.9, 0.02, 0.1, 0, -a - 1.57, 0, 0.75); }
    scatter(R, 16, (x, z) => b.add('box', 0x8fa0c4, x, 0.02, z, 0.8, 0.04, 0.8, 0, R(), 0));
  },
  barrow(b, R) {
    rear(R, 6, (x, z) => b.add('box', 0xa8b2a0, x, 0.55, z, 0.6, 1.1, 0.2, (R() - 0.5) * 0.3, (R() - 0.5) * 0.5, (R() - 0.5) * 0.45));
    b.add('dome', 0x66735f, -3.8, 0, -2.6, 2.6, 1.5, 2.2).add('cyl', 0x5a4636, 3.9, 0.7, -3.4, 0.22, 1.4, 0.22, 0, 0, 0.2).add('cyl', 0x5a4636, 4.15, 1.25, -3.4, 0.1, 0.8, 0.1, 0, 0, -0.7);
    scatter(R, 20, (x, z) => tuft(b, x, z, 0.8, 0x9aa878)); scatter(R, 8, (x, z) => b.add('box', 0xe8e4d2, x, 0.04, z, 0.35, 0.07, 0.09, 0, R() * 3, 0));
  },
  moon(b, R) {
    for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.12 + (i / 6) * 0.76), h = 0.9 + Math.sin((i / 6) * Math.PI) * 0.8; b.add('box', 0xa8bce4, Math.cos(a) * 5.2, h / 2, Math.sin(a) * 5.2, 0.45, h, 0.3, 0, -a - 1.57, 0).add('octa', 0xeaf4ff, Math.cos(a) * 5.2, h + 0.22, Math.sin(a) * 5.2, 0.22, 0.34, 0.22, 0, 0, 0, 1); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; b.add('box', 0xcfe0ff, Math.cos(a) * 3, 0.012, Math.sin(a) * 3, 0.5, 0.02, 0.09, 0, -a - 1.57, 0, 0.7); }
    scatter(R, 18, (x, z) => flower(b, x, z, 0xd8ecff, 1), 2);
  },
  throne(b, R) {
    const gold = 0xf0d690, stone = 0xd8ccb0;
    b.add('box', stone, 0, 0.12, -4.3, 4.6, 0.24, 2.2).add('box', 0xc6b89c, 0, 0.34, -4.6, 3.2, 0.22, 1.5);
    b.add('box', 0xb3a488, 0, 0.75, -4.7, 1.4, 0.6, 1).add('box', 0xb3a488, 0, 1.75, -5.1, 1.5, 2.4, 0.35);
    for (const k of [-1, 1]) { b.add('box', gold, k * 0.8, 1.0, -4.65, 0.25, 0.8, 1).add('cone4', gold, k * 0.65, 3.2, -5.1, 0.35, 0.7, 0.35, 0, 0, 0, 0.3); b.add('cyl', stone, k * 3.6, 0.9, -3.8, 0.55, 1.8, 0.55).add('octa', gold, k * 3.6, 2.1, -3.8, 0.45, 0.6, 0.45, 0, 0, 0, 0.6); }
    b.add('box', 0x6a5aa8, 0, 0.03, -1.9, 1.5, 0.05, 3.2);
    scatter(R, 22, (x, z) => b.add('box', stone, x, 0.012, z, 0.8, 0.025, 0.8, 0, 0.78, 0), 2);
  },
};

function landMesh(id) {
  const b = new Builder(), R = rng(41 + LANDS.indexOf(LAND[id]) * 977);
  slab(b, TINT[id] ?? PAL[KEY[id] || id], R);
  SCENERY[id](b, R);
  M.beaconPost(b, 0, 0);
  const m = new THREE.Mesh(b.build(), mat());
  m.position.set(LAND[id].x, 0, LAND[id].z);
  return m;
}

// hex outline as a flat dashed band
function dashedHex(r, width, dashes, color) {
  const b = new Builder();
  for (let s = 0; s < 6; s++) for (let d = 0; d < dashes; d++) {
    const A = corner(s, r), B = corner(s + 1, r), Ai = corner(s, r - width), Bi = corner(s + 1, r - width), t0 = (d + 0.15) / dashes, t1 = (d + 0.8) / dashes;
    b.tri(mix(A, B, t0), mix(Ai, Bi, t0), mix(Ai, Bi, t1), color, 1).tri(mix(A, B, t0), mix(Ai, Bi, t1), mix(A, B, t1), color, 1);
  }
  return b.build();
}

export function createWorld(scene, G, fx) {
  const root = new THREE.Group(); scene.add(root);
  const meshes = {}, rise = {};
  const flames = new Pool(root, make((b) => b.add('cone', 0xffc45a, 0, 0.18, 0, 0.3, 0.46, 0.3, 0, 0, 0, 1).add('octa', 0xfff2c0, 0, 0.05, 0, 0.2, 0.28, 0.2, 0, 0, 0, 1)), mat(), 40);
  const halos = new Pool(root, new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), glowMat({ map: fx.softTex }), 80);
  const soft = new Pool(root, new THREE.PlaneGeometry(2, 2).rotateX(-0.9), new THREE.MeshBasicMaterial({ map: fx.softTex, transparent: true, depthWrite: false, fog: false }), 16);
  const wake = Array.from({ length: 7 }, () => new THREE.Vector3());
  let wakeT = 0, wakeId = null;
  const ringGeo = new THREE.RingGeometry(0.82, 1, 40, 1).rotateX(-Math.PI / 2);
  const relight = LANDS.map(() => null);
  const sails = new THREE.Mesh(make((b) => { for (let i = 0; i < 4; i++) { const a = i * 1.5708; b.add('box', 0x6a4a36, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0, 1.6, 0.09, 0.08, 0, 0, a).add('box', 0xf2e8cc, Math.cos(a) * 0.95 - Math.sin(a) * 0.2, Math.sin(a) * 0.95 + Math.cos(a) * 0.2, 0, 1.1, 0.36, 0.04, 0, 0, a); } }), mat());
  sails.visible = false; root.add(sails);

  const pool = (geo, cap) => new Pool(root, geo, mat(), cap);
  const ores = pool(M.oreGeo(), 30);
  const props = {}; for (const k in M.propGeo) props[k] = pool(M.propGeo[k](), k === 'bramble' || k === 'grave' ? 40 : 24);
  const stones = pool(make((b) => b.add('cyl', 0x848aa4, 0, -0.35, 0, 2, 0.6, 2).add('cone', 0x4b4660, 0, -1.3, 0, 1.8, 1.4, 1.8, Math.PI, 0, 0).add('cyl', 0x9aa2bc, 0, -0.06, 0, 1.7, 0.05, 1.7)), 24);

  // pads and pedestals
  const padViews = [];
  function padView(i) {
    if (padViews[i]) return padViews[i];
    const g = new THREE.Group(), flat = (o) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: o });
    const rim = new THREE.Mesh(dashedHex(1, 0.12, 3, 0xffe2a0), flat(1));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.88, 6, Math.PI / 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd470, transparent: true, depthWrite: false, opacity: 0.55 }));
    const ghost = new THREE.Mesh(dashedHex(HEX_R * 0.95, 0.16, 7, 0x9fb4ee), flat(0.6));
    const base = new THREE.Mesh(new THREE.CircleGeometry(1, 6, Math.PI / 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1c1830, transparent: true, depthWrite: false, opacity: 0.45 }));
    g.add(base, fill, rim); root.add(g, ghost);
    return (padViews[i] = { g, rim, fill, ghost, base });
  }
  const pedGeo = {}, pedViews = [];

  let firstSync = true;
  function syncLands(dt, t) {
    for (let i = 0; i < LANDS.length; i++) {
      const l = LANDS[i], s = G.lands[l.id];
      if (!s?.owned) { if (meshes[l.id]) meshes[l.id].visible = false; if (relight[i]) relight[i].visible = false; continue; }
      let m = meshes[l.id];
      if (!m) { m = meshes[l.id] = landMesh(l.id); root.add(m); if (!firstSync) rise[l.id] = 0; }
      m.visible = true;
      if (rise[l.id] !== undefined) {
        const k = (rise[l.id] += dt) / 1.1;
        if (k >= 1) { delete rise[l.id]; m.position.y = 0; } // ease-out-back: overshoot once
        else { const p = k - 1; m.position.y = -12 * -(p * p * (2.6 * p + 1.6)); }
      }
      const y = m.position.y, u = m.material.userData.uDim;
      u.value += ((s.lit === false ? 0.85 : 0) - u.value) * Math.min(1, dt * 3);
      if (s.lit !== false) {
        const fl = 1 + Math.sin(t * 9 + i * 2) * 0.12 + Math.sin(t * 23 + i) * 0.07, big = l.id === 'hearth';
        flames.put(l.x, y + 1.62, l.z, 1, fl, 1);
        halos.put(l.x, y + 0.04, l.z, big ? 3 : 2, 1, big ? 3 : 2, 0, col.setRGB(0.22, 0.11, 0.03));
        if (big) { flames.put(l.x + 0.45, y, l.z + 0.4, 1.3, fl * 1.5, 1.3); flames.put(l.x - 0.5, y, l.z + 0.3, 1.1, (2.2 - fl) * 1.3, 1.1); }
        if (Math.random() < dt * (big ? 5 : 1)) fx.glow(l.x, y + 1.8, l.z, 0, 0.9, 0, 1.2, 0.07, 0xffc45a);
      }
      const prog = s.lit === false ? Math.min(1, s.relight || 0) : 0;
      if (s.lit === false) {
        let r = relight[i];
        if (!r) { r = relight[i] = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: PAL.heroGlow, transparent: true, depthWrite: false })); r.position.set(l.x, 0.05, l.z); r.scale.setScalar(2.2); root.add(r); r.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x8890b0, transparent: true, opacity: 0.35, depthWrite: false }))); }
        r.visible = true; r.geometry.setDrawRange(0, Math.floor(prog * 40) * 6);
      } else if (relight[i]) relight[i].visible = false;
      if (l.id === 'gale') { sails.visible = true; sails.position.set(l.x - 3.4, y + 1.15, l.z - 3.55); sails.scale.setScalar(0.65); if (s.lit !== false) sails.rotation.z = t * 0.9; }
      if (l.id === 'forge' && s.lit !== false && Math.random() < dt * 5) fx.glow(l.x + 3.1, y + 1.75, l.z - 4.6, (Math.random() - 0.5) * 0.4, 1.1, 0, 1.4, 0.14, PAL.fire);
      if (l.id === 'spore' && s.lit !== false && Math.random() < dt * 4) fx.glow(l.x + (Math.random() - 0.5) * 11, 0.2, l.z + (Math.random() - 0.5) * 11, 0, 0.35, 0, 3, 0.07, 0x9ff0d8);
    }
    firstSync = false;
  }

  function syncProps(t) {
    for (const o of G.ores || []) {
      const k = 0.75 + 0.25 * (o.maxHp ? o.hp / o.maxHp : 1), s = (o.r ? o.r / 0.8 : 1) * k;
      ores.put(o.x, 0, o.z, s, s, s, o.id * 1.7, o.charged ? col.setRGB(1.8, 2.2, 3) : WHITE);
      if (o.charged && Math.random() < 0.2) fx.glow(o.x + Math.random() - 0.5, 0.8, o.z + Math.random() - 0.5, 0, 1.5, 0, 0.35, 0.12, PAL.storm);
    }
    for (const p of G.props || []) {
      const P = props[p.kind]; if (!P) continue;
      const id = p.id || 0;
      switch (p.kind) {
        case 'mushroom': {
          const fuse = p.fuse > 0, s = p.ready === false ? 0.6 : 1 + (fuse ? Math.sin(t * 30) * 0.12 + 0.2 : Math.sin(t * 2 + id) * 0.04);
          P.put(p.x, 0, p.z, s, s, s, id, fuse ? col.setRGB(2.4, 2.4, 1.6) : p.ready === false ? col.setRGB(0.55, 0.55, 0.6) : WHITE); break;
        }
        case 'vent':
          P.put(p.x, 0, p.z, 1, 1, 1, t * 0.5, p.cd > 0 || p.off ? col.setRGB(0.45, 0.5, 0.55) : WHITE);
          if (!(p.cd > 0) && !p.off && Math.random() < 0.2) fx.glow(p.x + Math.random() - 0.5, 0.2, p.z + Math.random() - 0.5, 0, 2.4, 0, 0.5, 0.08, 0xd8faff);
          break;
        case 'bush': P.put(p.x, 0, p.z, 1, 1, 1, id); if (p.ripe) props.berries.put(p.x, 0, p.z, 1, 1, 1, id); break;
        case 'bramble':
          P.put(p.x, 0, p.z, p.r || 1, 1, p.r || 1, id, p.burning ? col.setRGB(2.2, 1.7, 0.4) : WHITE);
          if (p.burning) for (let k = 0; k < 2; k++) if (Math.random() < 0.35) fx.glow(p.x + (Math.random() - 0.5) * 1.4, 0.3, p.z + (Math.random() - 0.5) * 1.4, 0, 2, 0, 0.45, 0.24, k ? PAL.fire : 0xffd060);
          break;
        case 'tower': P.put(p.x, 0, p.z); props.orb.put(p.x, 3.15 + Math.sin(t * 2) * 0.1, p.z, 0.6 + (p.charge || 0) * 0.7, 0.6 + (p.charge || 0) * 0.7, 0.6 + (p.charge || 0) * 0.7, t * (1 + 4 * (p.charge || 0))); break;
        case 'firefly': { const y = p.y ?? 1.5; const fy = y + Math.sin(t * 3) * 0.12;
          if (wakeId !== p.id) { wakeId = p.id; for (const w of wake) w.set(p.x, fy, p.z); }
          if (t - wakeT > 0.16) { wakeT = t; for (let i = wake.length - 1; i > 0; i--) wake[i].copy(wake[i - 1]); wake[0].set(p.x, fy, p.z); }
          for (let i = wake.length - 1; i >= 0; i--) { const s = 0.3 - i * 0.033; soft.put(wake[i].x, wake[i].y, wake[i].z, s, s, s, 0, col.set(0xd8f04a)); }
          soft.put(p.x, fy, p.z, 0.75 + Math.sin(t * 7) * 0.08, 0.75, 0.75, 0, col.set(0xe6ff3c));
          P.put(p.x, fy, p.z, 1.3, 1.3, 1.3); halos.put(p.x, 0.04, p.z, 0.9, 1, 0.9, 0, col.setRGB(0.2, 0.25, 0.2)); if (Math.random() < 0.25) fx.glow(p.x, y, p.z, 0, -0.2, 0, 0.9, 0.08, 0xe8ffe0); break; }
        case 'stone': P.put(p.x, 0, p.z, 1, 1, 1, id, p.lit ? WHITE : col.setRGB(0.45, 0.45, 0.55)); if (p.lit) halos.put(p.x, 0.05, p.z, 1.4, 1, 1.4, 0, col.setRGB(0.12, 0.18, 0.3)); break;
        case 'relic': P.put(p.x, 0, p.z); if (!p.taken) { props.crown.put(p.x + 0.05, 0.85, p.z, 1, 1, 1, 0.4, WHITE, 0.12, 0.3); halos.put(p.x, 0.05, p.z, 1.6, 1, 1.6, 0, col.setRGB(0.18, 0.15, 0.06)); } break;
        default: P.put(p.x, 0, p.z, 1, 1, 1, p.kind === 'grave' ? ((id % 5) - 2) * 0.18 : 0);
      }
    }
    for (const g of G.ground || []) { const s = g.r; stones.put(g.x, 0, g.z, s, Math.min(s, 1.6), s, g.x * 3); }
  }

  function syncPads(dt, t) {
    const pads = G.pads || [];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i], v = padView(i), r = p.r || 1.4, can = p.canAfford;
      v.g.visible = true; v.g.position.set(p.x, 0.035, p.z); v.g.scale.setScalar(r);
      const need = (p.cost?.[0] || 0) + (p.cost?.[1] || 0), paid = (p.paid?.[0] || 0) + (p.paid?.[1] || 0), k = need ? Math.min(1, paid / need) : 0;
      v.fill.visible = k > 0; v.fill.scale.setScalar(k);
      v.rim.material.opacity = can ? 0.85 + Math.sin(t * 6) * 0.15 : 0.45; v.rim.scale.setScalar(can ? 1 + Math.sin(t * 6) * 0.04 : 1);
      const l = LAND[p.id];
      v.ghost.visible = !!l && !G.lands[p.id]?.owned;
      if (v.ghost.visible) { v.ghost.position.set(l.x, -0.25, l.z); v.ghost.material.opacity = can ? 0.7 : 0.4; }
      if (can) { halos.put(p.x, 0.02, p.z, r * 1.7, 1, r * 1.7, 0, col.setRGB(0.3, 0.22, 0.07)); if (Math.random() < dt * 8) fx.glow(p.x + (Math.random() - 0.5) * r, 0.2, p.z + (Math.random() - 0.5) * r, 0, 1.5, 0, 0.8, 0.08, 0xffe2a0); }
    }
    for (let i = pads.length; i < padViews.length; i++) padViews[i].g.visible = padViews[i].ghost.visible = false;
    const peds = G.pedestals || [];
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      let v = pedViews[i];
      if (!v) { v = pedViews[i] = new THREE.Mesh(pedGeo[p.id] ||= M.pedestalGeo(p.id), mat()); root.add(v); }
      v.geometry = pedGeo[p.id] ||= M.pedestalGeo(p.id);
      const on = G.skill?.id === p.id; // equipped one glows, the others are dimmed
      v.visible = true; v.position.set(p.x, on ? Math.sin(t * 3) * 0.04 : 0, p.z);
      v.material.userData.uDim.value = on ? 0 : 0.35;
      halos.put(p.x, 0.03, p.z, on ? 1.5 : 0.7, 1, on ? 1.5 : 0.7, 0, on ? col.setRGB(0.55, 0.38, 0.1) : col.setRGB(0.1, 0.1, 0.16));
    }
    for (let i = peds.length; i < pedViews.length; i++) pedViews[i].visible = false;
  }

  function warm() {
    padView(0);
    for (const id of ['rift', 'kin', 'moon']) { const v = new THREE.Mesh(pedGeo[id] = M.pedestalGeo(id), mat()); v.visible = false; root.add(v); pedViews.push(v); }
  }

  return {
    halos, warm,
    /** halos stays open after sync so actors can add ground light; call end() afterwards. */
    sync(dt, t) {
      flames.begin(); soft.begin(); halos.begin(); ores.begin(); stones.begin(); for (const k in props) props[k].begin();
      syncLands(dt, t); syncProps(t); syncPads(dt, t);
    },
    end() { flames.end(); soft.end(); halos.end(); ores.end(); stones.end(); for (const k in props) props[k].end(); },
  };
}
