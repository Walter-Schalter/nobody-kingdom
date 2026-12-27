// Low-poly building kit: merged vertex-coloured geometry, one patched Lambert material, instance pools.
import * as THREE from 'three';
import { PAL } from '../palette.js';

const flat = (g) => (g.index ? g.toNonIndexed() : g);
export const PRIM = {
  box: flat(new THREE.BoxGeometry(1, 1, 1)),
  cone: flat(new THREE.ConeGeometry(0.5, 1, 6)),
  cone4: flat(new THREE.ConeGeometry(0.5, 1, 4)),
  cyl: flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)),
  taper: flat(new THREE.CylinderGeometry(0.3, 0.5, 1, 7)),
  ico: flat(new THREE.IcosahedronGeometry(0.5, 0)),
  ball: flat(new THREE.IcosahedronGeometry(0.5, 1)),
  dome: flat(new THREE.SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2)),
  octa: flat(new THREE.OctahedronGeometry(0.5)),
  tetra: flat(new THREE.TetrahedronGeometry(0.5)),
  torus: flat(new THREE.TorusGeometry(0.4, 0.11, 4, 8)),
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

export class Builder {
  constructor() { this.pos = []; this.col = []; this.glow = []; }
  tri(a, b, c, color, glow = 0) {
    _c.set(color);
    for (const v of [a, b, c]) { this.pos.push(v[0], v[1], v[2]); this.col.push(_c.r, _c.g, _c.b); this.glow.push(glow); }
    return this;
  }
  /** prim name, colour, position, scale, rotation, glow (1 = unlit, shines in the dark) */
  add(prim, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, glow = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    const a = PRIM[prim].attributes.position; _c.set(color);
    for (let i = 0; i < a.count; i++) {
      _v.fromBufferAttribute(a, i).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z); this.col.push(_c.r, _c.g, _c.b); this.glow.push(glow);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
export const make = (fn) => { const b = new Builder(); fn(b); return b.build(); };

/** Lambert + glow attribute + optional fresnel rim + grey-out (uDim) + depth fade into the night. */
export function mat({ rim = 0, ...opts } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });
  const u = { uDim: { value: 0 }, uRim: { value: new THREE.Color(0xd8d2ff).multiplyScalar(rim) }, uNight: { value: new THREE.Color(PAL.night) } };
  m.userData = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute float glow;\nvarying float vGlow;\nvarying float vH;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vGlow = glow; vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      #endif
      vH = (modelMatrix * wp).y;`);
    s.fragmentShader = 'uniform float uDim;\nuniform vec3 uRim;\nuniform vec3 uNight;\nvarying float vGlow;\nvarying float vH;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, vGlow);
      float fr = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      outgoingLight += uRim * fr * fr;
      outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.3, 0.55, 0.15))) * 0.65, uDim);
      outgoingLight = mix(uNight, outgoingLight, smoothstep(-6.0, -0.4, vH));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'nk';
  return m;
}

export const WHITE = new THREE.Color(1, 1, 1);
/** InstancedMesh that is refilled every frame: begin(), put()..., end(). No allocations. */
export class Pool {
  constructor(parent, geometry, material, cap) {
    const m = (this.mesh = new THREE.InstancedMesh(geometry, material, cap));
    m.frustumCulled = false; this.cap = cap; this.n = 0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, WHITE); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.visible = false; parent.add(m);
  }
  begin() { this.n = 0; }
  put(x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, color = WHITE, rx = 0, rz = 0) {
    if (this.n >= this.cap) return;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, _m); this.mesh.setColorAt(this.n, color); this.n++;
    _e.order = 'XYZ';
  }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    if (this.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
export const glowMat = (opts = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...opts });
