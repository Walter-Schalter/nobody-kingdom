// All characters and interactive objects, built from primitives. Characters face +x.
import { make, Builder } from './geo.js';
import { PAL } from '../palette.js';

const HP = Math.PI / 2;
const E = PAL.enemy, ED = PAL.enemyDark, EYE = PAL.enemyEye;
const eyes = (b, x, y, gap, s) => { for (const k of [-1, 1]) b.add('ico', EYE, x, y, k * gap, s, s * 1.3, s, 0, 0, 0, 1); };

export const enemyGeo = {
  shade: () => make((b) => {
    b.add('ball', E, 0, 0.48, 0, 0.85, 0.8, 0.85).add('cone', E, -0.3, 0.75, 0, 0.35, 0.55, 0.35, 0, 0, 0.9);
    eyes(b, 0.38, 0.55, 0.17, 0.17);
    for (const k of [-1, 1]) { b.add('cone4', ED, 0.38, 0.2, k * 0.36, 0.2, 0.45, 0.2, 0, 0, -HP); b.add('cone4', ED, -0.05, 0.1, k * 0.25, 0.2, 0.22, 0.2, Math.PI, 0, 0); }
  }),
  spitter: () => make((b) => {
    b.add('taper', E, 0, 0.55, 0, 0.8, 1.1, 0.8).add('ball', E, 0.05, 1.28, 0, 0.85, 0.75, 0.85);
    b.add('ico', ED, 0.36, 1.12, 0, 0.35, 0.5, 0.55).add('torus', E, 0.47, 1.12, 0, 0.6, 0.7, 0.6, 0, HP, 0);
    eyes(b, 0.37, 1.5, 0.19, 0.16);
    for (const k of [-1, 1]) b.add('cone4', ED, -0.2, 1.75, k * 0.22, 0.18, 0.5, 0.18, k * 0.5, 0, 0.4);
  }),
  charger: () => make((b) => {
    b.add('cone4', E, 0.05, 0.6, 0, 1.0, 1.55, 1.0, 0, 0, -HP).add('ico', E, -0.3, 0.7, 0, 0.85, 0.75, 0.95);
    for (const k of [-1, 1]) {
      b.add('cone4', 0xf4f0ff, 0.62, 0.95, k * 0.34, 0.22, 0.85, 0.22, k * 0.35, 0, -0.95);
      b.add('cyl', ED, -0.35, 0.2, k * 0.35, 0.25, 0.4, 0.25).add('cyl', ED, 0.25, 0.2, k * 0.3, 0.22, 0.4, 0.22);
    }
    eyes(b, 0.48, 0.72, 0.19, 0.15);
  }),
  brute: () => make((b) => {
    b.add('taper', E, -0.05, 0.85, 0, 1.0, 1.1, 1.2).add('ico', E, -0.1, 1.45, 0, 1.3, 1.0, 1.5);
    b.add('ico', ED, 0.45, 1.65, 0, 0.6, 0.55, 0.6); eyes(b, 0.76, 1.72, 0.14, 0.15);
    for (const k of [-1, 1]) {
      b.add('ico', E, -0.05, 1.65, k * 0.9, 0.95, 0.85, 0.8).add('cone4', 0xf4f0ff, -0.1, 2.15, k * 0.95, 0.3, 0.55, 0.3, k * 0.35, 0, 0);
      b.add('taper', E, 0.2, 0.95, k * 1.02, 0.45, 1.1, 0.45, Math.PI, 0, -0.3).add('ico', ED, 0.38, 0.35, k * 1.02, 0.6);
      b.add('cyl', ED, -0.1, 0.22, k * 0.35, 0.42, 0.45, 0.42);
    }
  }),
  raider: () => make((b) => {
    b.add('taper', E, 0, 0.62, 0, 0.75, 1.0, 0.75).add('ball', E, 0.06, 1.3, 0, 0.62);
    b.add('cone', ED, 0, 1.62, 0, 0.7, 0.35, 0.7); eyes(b, 0.34, 1.32, 0.13, 0.13);
    b.add('cyl', ED, -0.25, 1.35, 0.3, 0.09, 2.2, 0.09).add('box', 0xf1ecff, -0.55, 2.1, 0.3, 0.6, 0.55, 0.06, 0, 0, 0, 0.45).add('tetra', ED, -0.55, 2.1, 0.3, 0.3);
    b.add('box', 0xf4f0ff, 0.45, 0.75, -0.42, 0.7, 0.1, 0.06, 0, 0, 0.5);
    for (const k of [-1, 1]) b.add('cyl', ED, 0, 0.1, k * 0.2, 0.22, 0.25, 0.22);
  }),
};
export const HEIGHT = { shade: 0.9, spitter: 1.75, charger: 1.3, brute: 2.3, raider: 1.9 };
export const eliteCrown = () => make((b) => {
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add('cone4', 0xfff6c8, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35, 0.16, i % 2 ? 0.3 : 0.48, 0.16, 0, 0, 0, 1); }
  b.add('torus', 0xfff6c8, 0, -0.15, 0, 0.92, 0.92, 0.4, HP, 0, 0, 1);
});

export const heroGeo = () => make((b) => {
  const cloak = PAL.hero, scarf = PAL.heroGlow;
  b.add('taper', cloak, 0, 0.62, 0, 0.82, 0.85, 0.82, 0, 0, 0, 0.55);
  for (const k of [-1, 1]) b.add('box', 0x6a4c3a, 0.06, 0.12, k * 0.17, 0.3, 0.24, 0.22);
  b.add('ball', cloak, 0, 1.25, 0, 0.72, 0.68, 0.72, 0, 0, 0, 0.35); // hood
  b.add('cone', cloak, -0.18, 1.55, 0, 0.5, 0.55, 0.55, 0, 0, 0.75, 0.35);
  b.add('ball', 0x2b2238, 0.2, 1.19, 0, 0.45, 0.45, 0.5);
  for (const k of [-1, 1]) b.add('ico', 0xffffff, 0.43, 1.22, k * 0.11, 0.09, 0.11, 0.09, 0, 0, 0, 1);
  b.add('torus', scarf, 0, 0.97, 0, 0.82, 0.82, 1.3, HP, 0, 0, 1);
  b.add('box', scarf, -0.45, 0.88, 0.14, 0.55, 0.09, 0.24, 0, -0.2, 0.35, 1).add('box', 0xffb54d, -0.75, 0.74, 0.19, 0.3, 0.08, 0.2, 0, -0.35, 0.55, 1);
});
/** Blade along +x from the grip. */
export const bladeGeo = () => make((b) => {
  b.add('box', 0x5a4030, 0.1, 0, 0, 0.32, 0.1, 0.1).add('box', PAL.heroGlow, 0.3, 0, 0, 0.1, 0.1, 0.46, 0, 0, 0, 1);
  b.add('box', PAL.blade, 0.84, 0, 0, 1.0, 0.09, 0.27, 0, 0, 0, 0.8).add('cone4', PAL.blade, 1.51, 0, 0, 0.27, 0.36, 0.09, 0, 0, -HP, 0.8);
});

export const oreGeo = () => make((b) => {
  b.add('ico', 0x7d828e, 0, 0.3, 0, 1.3, 0.8, 1.2).add('ico', 0x6c707c, 0.45, 0.2, 0.35, 0.6);
  for (const [x, z, s, r] of [[-0.15, 0, 1, 0.15], [0.3, -0.2, 0.7, -0.5], [-0.35, 0.3, 0.6, 0.6]]) b.add('octa', PAL.ore, x, 0.75 * s + 0.15, z, 0.38 * s, 1.0 * s, 0.38 * s, 0, 0, r, 0.75);
});

export const propGeo = {
  mushroom: () => make((b) => { b.add('taper', 0xe8ddc8, 0, 0.35, 0, 0.45, 0.7, 0.45).add('dome', 0x9c6fd6, 0, 0.6, 0, 1.3, 0.95, 1.3, 0, 0, 0, 0.2); for (const [x, z] of [[0.3, 0.2], [-0.25, 0.3], [0, -0.35]]) b.add('ico', 0xc8fff0, x, 0.98, z, 0.18, 0.1, 0.18, 0, 0, 0, 1); }),
  vent: () => make((b) => { b.add('torus', 0x8d948a, 0, 0.1, 0, 2.0, 2.0, 1.2, HP).add('cyl', 0x20303a, 0, 0.02, 0, 1.4, 0.06, 1.4); for (let i = 0; i < 3; i++) b.add('torus', 0xe6fbff, 0, 0.12 + i * 0.02, 0, 0.45 + i * 0.4, 0.45 + i * 0.4, 0.25, HP, 0, 0, 0.8); }),
  bush: () => make((b) => { b.add('ico', 0x3f8a4c, 0, 0.3, 0, 0.9, 0.7, 0.9).add('ico', 0x4f9f55, 0.35, 0.22, 0.25, 0.55); }),
  berries: () => make((b) => { for (const [x, y, z] of [[0, 0.68, 0.1], [0.3, 0.5, 0.3], [-0.3, 0.52, 0.2], [0.15, 0.6, -0.25]]) b.add('ico', PAL.berry, x, y, z, 0.22, 0.22, 0.22, 0, 0, 0, 0.8); }),
  bramble: () => make((b) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.28; b.add('torus', i % 2 ? 0x6d5a3a : 0x55713c, Math.cos(a) * r, 0.18, Math.sin(a) * r, 0.7, 0.55, 0.5, i, a, i * 0.7); b.add('cone4', 0xc9bd8c, Math.cos(a) * (r + 0.15), 0.36, Math.sin(a) * r, 0.1, 0.25, 0.1, 0.4, 0, 0.4); } }),
  anvil: () => make((b) => { b.add('box', 0x6b6470, 0, 0.2, 0, 0.6, 0.4, 0.5).add('box', 0x8c8796, 0, 0.55, 0, 1.2, 0.32, 0.6).add('cone4', 0x8c8796, 0.8, 0.55, 0, 0.3, 0.5, 0.5, 0, 0, -HP).add('box', PAL.fire, -0.1, 0.73, 0, 0.5, 0.05, 0.25, 0, 0, 0, 1); }),
  tower: () => make((b) => { b.add('taper', 0x8392b4, 0, 1.2, 0, 1.3, 2.4, 1.3).add('cyl', 0xa3b0cc, 0, 2.45, 0, 1.15, 0.2, 1.15); for (let i = 0; i < 4; i++) { const a = i * HP + 0.7; b.add('box', 0x8392b4, Math.cos(a) * 0.48, 2.7, Math.sin(a) * 0.48, 0.2, 0.4, 0.2); b.add('box', PAL.storm, Math.cos(a) * 0.45, 1.3, Math.sin(a) * 0.45, 0.14, 0.4, 0.14, 0, 0, 0, 1); } }),
  orb: () => make((b) => { b.add('octa', PAL.storm, 0, 0, 0, 0.6, 0.85, 0.6, 0, 0, 0, 1); }),
  well: () => make((b) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b.add('box', i % 2 ? 0x9fb0d0 : 0x8699c0, Math.cos(a) * 1.1, 0.25, Math.sin(a) * 1.1, 0.55, 0.5, 0.5, 0, -a, 0); } b.add('cyl', 0x9fd4ff, 0, 0.18, 0, 1.9, 0.1, 1.9, 0, 0, 0, 0.8).add('torus', 0xf2fbff, 0, 0.25, 0, 0.9, 0.9, 0.25, HP, 0, 0, 1); }),
  firefly: () => make((b) => { b.add('ico', 0xf4fff0, 0, 0, 0, 0.2, 0.2, 0.2, 0, 0, 0, 1); }),
  stone: () => make((b) => { b.add('cyl', 0x8a90a8, 0, -0.15, 0, 1.6, 0.3, 1.6).add('cyl', 0xd6e4ff, 0, 0.02, 0, 0.8, 0.04, 0.8, 0, 0, 0, 0.6); }),
  relic: () => make((b) => { b.add('ico', 0x767a90, 0, 0.3, 0, 1.2, 0.8, 1.1).add('box', 0x8a8ea6, 0, 0.6, 0, 0.7, 0.2, 0.7); }),
  crown: () => make((b) => { b.add('torus', 0xf6e7a8, 0, 0, 0, 0.75, 0.75, 1.1, HP, 0, 0, 0.55); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; b.add('cone4', 0xf6e7a8, Math.cos(a) * 0.3, 0.17, Math.sin(a) * 0.3, 0.16, 0.34, 0.16, 0, 0, 0, 0.55); } }),
  grave: () => make((b) => { b.add('box', 0x9aa596, 0, 0.45, 0, 0.55, 0.85, 0.18, 0, 0, 0.16).add('cyl', 0x9aa596, -0.07, 0.88, 0, 0.55, 0.18, 0.55, HP, 0, 0.16).add('box', 0x55604f, 0.1, 0.05, 0.3, 0.6, 0.12, 0.7); }),
};

export const kinGeo = () => make((b) => {
  const c = 0xc3c0b0;
  b.add('taper', c, 0, 0.65, 0, 0.95, 1.2, 0.95).add('ico', c, 0, 1.5, 0, 0.75);
  for (const k of [-1, 1]) b.add('ico', 0xa9a695, 0, 1.0, k * 0.6, 0.5, 0.7, 0.45).add('ico', PAL.heroGlow, 0.34, 1.55, k * 0.14, 0.11, 0.11, 0.11, 0, 0, 0, 1);
  b.add('octa', PAL.heroGlow, 0.45, 0.85, 0, 0.22, 0.35, 0.22, 0, 0, 0, 1);
});
export const pedestalGeo = (id) => make((b) => {
  b.add('cyl', 0x8d8b98, 0, 0.25, 0, 0.95, 0.5, 0.95).add('cyl', 0xa8a5b4, 0, 0.55, 0, 0.75, 0.14, 0.75);
  const c = 0xfff0c4, y = 1.05;
  if (id === 'rift') { for (const k of [-1, 1]) b.add('box', c, 0, y - 0.05, k * 0, 0.5, 0.11, 0.11, 0, 0, HP + k * 0.5, 1).add('cone4', c, -k * 0.15, y + 0.25, 0, 0.24, 0.3, 0.24, 0, 0, k * 0.5, 1); }
  else if (id === 'kin') b.add('box', c, 0, y - 0.1, 0, 0.3, 0.4, 0.2, 0, 0, 0, 1).add('ico', c, 0, y + 0.27, 0, 0.3, 0.3, 0.3, 0, 0, 0, 1);
  else for (let i = 0; i < 7; i++) { const a = 1.0 + i * 0.72, t = Math.sin((i / 6) * Math.PI); b.add('ico', c, Math.cos(a) * 0.28, y + Math.sin(a) * 0.28, 0, 0.08 + t * 0.17, 0.08 + t * 0.17, 0.12, 0, 0, 0, 1); }
});

export const pickupGeo = {
  ember: () => make((b) => { b.add('octa', PAL.ember, 0, 0, 0, 0.3, 0.3, 0.3, 0, 0, 0, 1).add('cone4', 0xffe29a, 0, 0.22, 0, 0.22, 0.3, 0.22, 0, 0, 0, 1); }),
  ore: () => make((b) => { b.add('octa', PAL.ore, 0, 0, 0, 0.34, 0.55, 0.34, 0, 0, 0.3, 0.85); }),
  berry: () => make((b) => { b.add('ico', PAL.berry, 0, 0, 0, 0.32, 0.32, 0.32, 0, 0, 0, 0.8).add('ico', PAL.berry, 0.18, 0.1, 0, 0.22, 0.22, 0.22, 0, 0, 0, 0.8).add('box', 0x3f7a4a, 0, 0.22, 0, 0.08, 0.2, 0.08); }),
  shiny: () => make((b) => { b.add('octa', PAL.shiny, 0, 0, 0, 0.3, 1.0, 0.3, 0, 0, 0, 1).add('octa', PAL.shiny, 0, 0, 0, 1.0, 0.3, 0.3, 0, 0, 0, 1).add('octa', 0xfffbe0, 0, 0, 0, 0.42, 0.42, 0.42, 0, 0, 0, 1); }),
  void: () => make((b) => { b.add('ball', 0x07040f, 0, 0, 0, 0.6, 0.6, 0.6, 0, 0, 0, 1).add('torus', PAL.void, 0, 0, 0, 1.05, 1.05, 0.6, 1.2, 0, 0, 1).add('torus', 0xb99aff, 0, 0, 0, 0.82, 0.82, 0.35, 0.3, 0.6, 0, 1); }),
};

export const beaconPost = (b, x, z) => {
  b.add('cyl', 0x7b7466, x, 0.1, z, 0.9, 0.2, 0.9).add('cyl', 0x4d3f37, x, 0.8, z, 0.18, 1.4, 0.18).add('box', 0x39302c, x, 1.52, z, 0.56, 0.08, 0.56);
  for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add('box', 0x39302c, x + a * 0.22, 1.78, z + c * 0.22, 0.06, 0.48, 0.06);
  b.add('cone4', 0x39302c, x, 2.18, z, 0.8, 0.34, 0.8, 0, HP / 2, 0);
};
export { Builder };
