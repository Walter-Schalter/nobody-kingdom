// The secret (docs/SPOILERS.md). Pure logic. Owner: island.
import { LANDS, nid, emit, on, after, active, damageEnemy, heroDmg, angDiff } from './core.js';
import { HERO } from './balance.js';

const EDGE = { x: -17.6, z: 0 }, ISLET = { x: -24.25, z: 0, r: 3.2 };
const STONES = [-18.5, -19.4, -20.3, -21.2];
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
const prop = (G, kind, x, z, r, state) => { const p = { id: nid(G), kind, x, z, r, land: null, ...state }; G.props.push(p); return p; };

function stone(G, i) {
  G.ground.push({ x: STONES[i], z: 0, r: 1 });
  prop(G, 'stone', STONES[i], 0, 1, { lit: true });
}
function islet(G) {
  G.ground.push({ ...ISLET });
  prop(G, 'relic', ISLET.x - 0.6, 0, 0.6, { taken: !!G.flags.secret.found });
}
function twin(G) {
  const h = G.hero;
  G.allies.push({ id: nid(G), kind: 'twin', x: h.x, z: h.z, px: h.x, pz: h.z, face: h.face, t: 0, life: Infinity });
}
function echo(G, { ang, heavy, n }) {
  if (!G.flags.secret.found) return;
  after(G, 0.7, () => {
    const t = G.allies.find((a) => a.kind === 'twin');
    if (!t) return;
    t.face = ang; t.swing = { n, ang, t: G.t };
    for (const e of G.enemies) {
      if (e.dead || !near(e, t, HERO.atkRange + e.r) || Math.abs(angDiff(Math.atan2(e.z - t.z, e.x - t.x), ang)) > 1.2) continue;
      damageEnemy(G, e, heroDmg(G) * 0.45 * (heavy ? HERO.heavyMul : 1), { src: 'ally' });
    }
  });
}

export function init(G) {
  G.hidden = { next: null, fly: null, still: 0, lighting: 0, trail: [] };
  const F = (G.flags.secret ||= {});
  G.ground = [];
  if (F.open) { STONES.forEach((_, i) => stone(G, i)); islet(G); }
  if (F.found) twin(G);
  on(G, 'swing', (ev) => echo(G, ev));
}

function firefly(G, dt) {
  const S = G.hidden;
  if (!G.lands.frost.owned || G.flags.secret.found) return;
  S.next ??= G.t + 8;
  if (!S.fly && G.t >= S.next) { S.next = G.t + 35; S.fly = prop(G, 'firefly', LANDS[0].x, LANDS[0].z, 0.2, { y: 1.6 }); }
  const f = S.fly;
  if (!f) return;
  f.x -= 2.8 * dt; f.z = Math.sin(f.x * 0.7) * 0.5; f.y = 1.6 + Math.sin(G.t * 3) * 0.25;
  if (f.x <= ISLET.x) { f.dead = true; S.fly = null; }
}

export function update(G, dt) {
  const S = G.hidden, F = G.flags.secret, h = G.hero;
  firefly(G, dt);

  if (!F.open && !S.lighting && active(G, 'frost')) {
    const still = !h.dead && Math.hypot(G.input.mx, G.input.mz) < 0.1 && near(h, EDGE, 2.2) && !G.enemies.some((e) => !e.dead && near(e, h, 6));
    S.still = still ? S.still + dt : 0;
    if (S.still >= 2.5) S.lighting = G.t;
  }
  if (!F.open && S.lighting) {
    const lit = G.ground.length, due = Math.min(STONES.length, Math.floor((G.t - S.lighting) / 0.5) + 1);
    for (let i = lit; i < due; i++) { stone(G, i); emit(G, 'secretStep', { i }); }
    if (due === STONES.length && G.t - S.lighting >= STONES.length * 0.5) { F.open = true; islet(G); emit(G, 'secretStep', { i: STONES.length }); }
  }

  const relic = F.open && !F.found && G.props.find((p) => p.kind === 'relic');
  if (relic && !h.dead && !(h.airborne > 0) && near(h, relic, 1.2)) {
    F.found = true; relic.taken = true; twin(G);
    emit(G, 'secretFound', { x: relic.x, z: relic.z });
  }

  const t = G.allies.find((a) => a.kind === 'twin');
  if (!t) return;
  S.trail.push({ x: h.x, z: h.z });
  if (S.trail.length > 43) S.trail.shift(); // 0.7 s at 60 ticks
  t.x = S.trail[0].x; t.z = S.trail[0].z; t.t += dt;
}
