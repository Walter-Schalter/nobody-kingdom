// Shared colours. WARN is reserved: enemy attacks only (telegraphs, enemy projectiles, boss hazards). Never anywhere else.
export const PAL = {
  WARN: 0xff1f5a,
  night: 0x0b1020, fog: 0x10182c,
  hero: 0xfff3d6, heroGlow: 0xffd98a, blade: 0xfffbe8,
  enemy: 0xb9b4d6, enemyDark: 0x4a4668, enemyEye: 0xffffff, elite: 0xe9e2ff,
  ember: 0xffc24a, ore: 0x7fe0d0, berry: 0x9be36b, fire: 0xff9a2e,
  shiny: 0xffe45c, void: 0x7a3cff, heal: 0x8dffa8, frost: 0xa6e6ff, storm: 0x9fd0ff,
  hearth: 0x6f8f5a, quarry: 0x8a8f98, briar: 0x3f7a4a, gale: 0xa9c76a, frostLand: 0x9fd3e6,
  spore: 0x7b6aa8, forge: 0x6b5148, spire: 0x5c6f94, barrow: 0x71806f, moon: 0x4f6fa8, throne: 0xb8a98a,
};
export const css = (n) => '#' + n.toString(16).padStart(6, '0');
