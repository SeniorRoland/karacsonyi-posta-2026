// Az útvonal: s = megtett út (a világban z = -s), u = oldalirányú eltérés az út közepétől.
import { smooth, fbm, ridged, clamp } from './util.js';

export const LENGTH = 7090;
export const ROAD = 5.2;      // a letaposott út félszélessége
export const LIMIT = 8.4;     // ennél messzebb nem lehet letérni

export const VILLAGES = [
  { name: 'Fenyőfalva', s: 900, letters: 4 },
  { name: 'Havasd', s: 2250, letters: 4, rest: true },
  { name: 'Mézeskút', s: 4700, letters: 4, rest: true },
  { name: 'Csillagvölgy', s: 5950, letters: 4 },
  { name: 'Karácsonyfalva', s: 7050, letters: 4, final: true },
];
export const HUT = { name: 'Kőhágó menedékház', s: 3470 };
// magányos házak: [s, oldal]
export const CABINS = [[1290, 1], [2690, -1], [6290, 1]];
export const RESTS = [
  { s: 2335, name: 'Havasd', side: 1 },
  { s: 3480, name: 'Kőhágó menedékház', side: 1 },
  { s: 4790, name: 'Mézeskút', side: -1 },
];
export const WOLVES = [
  { s: 1480, n: 3 }, { s: 2820, n: 4 }, { s: 4130, n: 5 }, { s: 5270, n: 5 }, { s: 6420, n: 6, alpha: true },
];
export const LAKE = [5080, 5620];

const KEYS = [[-400, 16], [120, 20], [560, 36], [880, 24], [980, 24], [1640, 86], [1900, 76], [2200, 64], [2380, 64], [3380, 186], [3560, 188], [4560, 96], [4830, 94], [5060, 62], [5650, 62], [5900, 70], [6020, 70], [6500, 112], [6960, 84], [7600, 84]];
function profile(s) {
  if (s <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 1; i < KEYS.length; i++) if (s < KEYS[i][0]) { const a = KEYS[i - 1], b = KEYS[i]; return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], s); }
  return KEYS[KEYS.length - 1][1];
}
export const villageMask = s => { let m = 0; for (const v of VILLAGES) m = Math.max(m, 1 - smooth(105, 210, Math.abs(s - v.s))); for (const c of CABINS) m = Math.max(m, .8 * (1 - smooth(18, 60, Math.abs(s - c[0])))); return m; };
export const hutMask = s => 1 - smooth(35, 90, Math.abs(s - HUT.s));
export const lakeMask = s => smooth(LAKE[0], LAKE[0] + 60, s) * (1 - smooth(LAKE[1] - 60, LAKE[1], s));
export const mountainMask = s => smooth(2550, 3000, s) * (1 - smooth(4050, 4450, s));

export const roadX = s => 95 * Math.sin(s / 430) + 42 * Math.sin(s / 171 + 1.3) + 9 * Math.sin(s / 69 + .5);
export const roadSlope = s => 95 / 430 * Math.cos(s / 430) + 42 / 171 * Math.cos(s / 171 + 1.3) + 9 / 69 * Math.cos(s / 69 + .5);
export function roadY(s) {
  const calm = 1 - Math.max(villageMask(s), hutMask(s), smooth(LAKE[0] - 60, LAKE[0], s) * (1 - smooth(LAKE[1], LAKE[1] + 60, s)));
  return profile(s) + calm * (2.3 * Math.sin(s / 37) + 1.4 * Math.sin(s / 21 + 2));
}

// s-enként gyorsítótárazott értékek a magassághoz
const cache = new Map();
function row(s) {
  const k = Math.round(s * 8);
  let r = cache.get(k);
  if (!r) {
    if (cache.size > 6000) cache.clear();
    s = k / 8;
    const v = Math.max(villageMask(s), hutMask(s) * .75);
    r = { x: roadX(s), y: roadY(s), v, l: lakeMask(s), m: mountainMask(s) };
    cache.set(k, r);
  }
  return r;
}
export function heightU(u, s) {
  const r = row(s), d = Math.abs(u), x = r.x + u;
  if (d < 5.4) return r.y;
  const flat = Math.max(r.v, r.l);
  const ramp = smooth(7 + flat * 38 + r.l * 55, 60 + flat * 110 + r.l * 70, d);
  let h = r.y;
  h += ramp * ((fbm(x / 210 + 4, s / 210, 4) + .22) * 62);
  if (r.m > 0) {
    const up = u > 0 ? smooth(9, 190, u) : 0, down = u < 0 ? smooth(12, 200, -u) : 0;
    const rg = ridged(x / 170, s / 170, 4);
    h += r.m * (up * (60 + 130 * rg) - down * (95 + 20 * rg)) * (1 - hutMask(s) * .5 * (1 - smooth(20, 70, d)));
  }
  const far = smooth(170, 900, d);
  if (far > 0) h += far * ridged(x / 620 + 3, s / 620, 5) * (190 + 170 * r.m) * (u < 0 && r.m > 0 ? 1 - .3 * r.m : 1);
  const open = smooth(5.4, 11, d) * (1 - r.l * .9);
  h += open * fbm(x / 13, s / 13, 3) * 1.5 * (1 - r.v * .6);
  const b = (d - 7.6) / 1.25;
  if (b > -3 && b < 3) h += (1 - r.v * .8) * (1 - r.l * .7) * .75 * Math.exp(-b * b) * (.75 + .8 * fbm(x / 5, s / 5, 2));
  return h;
}
export const height = (x, z) => heightU(x - roadX(-z), -z);
export const ground = (u, s) => heightU(u, s) - row(s).y + roadY(s);
export function pos(s, u, out) { out.set(roadX(s) + u, ground(u, s), -s); return out; }
// az út iránya (Y körüli elfordulás; előre = -Z)
export const roadYaw = s => -Math.atan(roadSlope(s));
export const roadLen = s => Math.sqrt(1 + roadSlope(s) ** 2);
export const nearVillage = s => VILLAGES.find(v => Math.abs(s - v.s) < 160);
export const progress = s => clamp(s / LENGTH);
