// Pointy-top hex grid, axial coords. Owned by the lead.
export const HEX_R = 7;
export const LANDS = [
  { id: 'hearth',  name: 'The Hearth',      q: 0,  r: 0,  unlockAt: 0, blurb: 'The last light' },
  { id: 'quarry',  name: 'Quarry',          q: 1,  r: 0,  unlockAt: 0, blurb: 'Rocks worth breaking' },
  { id: 'briar',   name: 'Briarwood',       q: 0,  r: -1, unlockAt: 1, blurb: 'Thorns hold them. Berries heal you' },
  { id: 'gale',    name: 'Gale Field',      q: -1, r: 1,  unlockAt: 1, blurb: 'Vents that throw you across the land' },
  { id: 'frost',   name: 'Frostmere',       q: -1, r: 0,  unlockAt: 2, blurb: 'Ice. You slide, they freeze' },
  { id: 'spore',   name: 'Sporecap Hollow', q: 0,  r: 1,  unlockAt: 3, blurb: 'Hit a mushroom. Step back' },
  { id: 'forge',   name: 'Ember Forge',     q: 1,  r: -1, unlockAt: 3, blurb: 'Pass the fire to heat your blade' },
  { id: 'spire',   name: 'Storm Spire',     q: 1,  r: -2, unlockAt: 4, blurb: 'Lightning walks where you walk' },
  { id: 'barrow',  name: 'Old Barrow',      q: -1, r: 2,  unlockAt: 5, blurb: 'The fallen get up. For you' },
  { id: 'moon',    name: 'Moonwell',        q: -2, r: 1,  unlockAt: 6, blurb: 'Under a full moon, more of everything' },
  { id: 'throne',  name: 'Empty Throne',    q: 2,  r: -1, unlockAt: 8, blurb: 'Someone will want it back' },
];
export const LAND = Object.fromEntries(LANDS.map((l) => [l.id, l]));
const S3 = Math.sqrt(3);
for (const l of LANDS) { l.x = HEX_R * S3 * (l.q + l.r / 2); l.z = HEX_R * 1.5 * l.r; }
const byKey = new Map(LANDS.map((l) => [l.q + ',' + l.r, l]));

/** Land definition whose hex contains the point, or null. Ownership is not checked. */
export function landAt(x, z) {
  const q = ((S3 / 3) * x - z / 3) / HEX_R, r = ((2 / 3) * z) / HEX_R, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return byKey.get((rq + 0) + ',' + (rr + 0)) || null;
}
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const neighbors = (id) => DIRS.map(([q, r]) => byKey.get(LAND[id].q + q + ',' + (LAND[id].r + r))).filter(Boolean);
