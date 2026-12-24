// Építőkocka-segédek: anyagonként összevont geometriák
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, canvas, tex, std } from './materials.js';
import { rng, noise, TAU, clamp } from './util.js';
import { place } from './creature.js';
export { place };

export class Kit {
  constructor() { this.b = {}; this.m = new THREE.Matrix4(); this.lamps = []; this.smoke = []; }
  at(x, y, z, ry = 0) { this.m.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(mat, g, color = 0xffffff) {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(this.m); const n = g.attributes.position.count, c = new THREE.Color(color), C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3);
    const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); (this.b[mat] ||= []).push(o); return this;
  }
  pt(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
  lamp(x, y, z) { this.lamps.push(this.pt(x, y, z)); }
  group() { const g = new THREE.Group(); for (const k in this.b) { const m = new THREE.Mesh(mergeGeometries(this.b[k]), M[k]); m.castShadow = !['window', 'bulb', 'lamp', 'ice'].includes(k); m.receiveShadow = true; g.add(m); } return g; }
}
// doboz méterben mért UV-val; dir='y' → függőleges erezet
export function box(w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, dir) {
  const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const [a, b] = S[i >> 2]; const U = u.getX(i) * a / 1.7 + x * .13, V = u.getY(i) * b / 1.7 + z * .13; u.setXY(i, dir === 'y' ? V : U, dir === 'y' ? U : V); } return place(g, x, y, z, rx, ry, rz);
}
export const cyl = (r1, r2, h, x, y, z, rx = 0, rz = 0, s = 10) => place(new THREE.CylinderGeometry(r1, r2, h, s), x, y, z, rx, 0, rz);
export const ball = (r, x, y, z, s = 10) => new THREE.SphereGeometry(r, s, Math.ceil(s * .7)).translate(x, y, z);
const scaleUV = (g, a, b) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); return g; };

export function snowCap(w, d, base, T = .34, seed = 1, NX = 26, NZ = 22) { // base(v,a) → magasság; v,a ∈ [-1,1]
  const P = [], U = [], I = []; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const e = q => Math.sign(q) * (1 - Math.pow(1 - Math.abs(q), 1.5)); const v = e(i / NX * 2 - 1), a = e(j / NZ * 2 - 1), n = noise(v * 3 + seed * 3.7, a * 3 + seed), f = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v), 7))) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(a), 7))), bulge = 1 + .035 * f + .015 * noise(a * 6 + seed, v * 6); P.push(v * w / 2 * bulge, base(v, a) + (f * (1 + n * .45) - .12) * T, a * d / 2 * bulge); U.push(v, a); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1; I.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function bulbs(k, a, b, sag, n, cols = [0xffb45a, 0xffb45a, 0xff5038, 0x58c86a, 0x5a9cff], r = .045) {
  const c = []; for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), z = a[2] + (b[2] - a[2]) * t; c.push(new THREE.Vector3(x, y, z)); k.add('bulb', new THREE.IcosahedronGeometry(r, 0).translate(x, y - .05, z), cols[i % cols.length]); }
  k.add('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), n * 2, .009, 3));
}
export function wreath(k, x, y, z, R) { k.add('green', place(new THREE.TorusGeometry(R, R * .26, 7, 20), x, y, z)); const r = rng(x * 9 + y); for (let i = 0; i < 26; i++) { const a = r() * TAU, q = R + r.range(-.2, .2) * R; k.add('green', place(new THREE.ConeGeometry(.02, .13, 4), x + Math.cos(a) * q, y + Math.sin(a) * q, z + .03, r.range(-.8, .8), 0, a + r.range(-1, 1))); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.add('red', ball(.032, x + Math.cos(a) * R, y + Math.sin(a) * R, z + R * .28, 7)); } for (const s of [-1, 1]) k.add('red', place(new THREE.SphereGeometry(.09, 8, 6).scale(1.2, .7, .4), x + s * .09, y - R, z + R * .3, 0, 0, s * .4)); }
export function window_(k, x, y, z, w, h, ry, shutter) {
  const s = Math.sin(ry), c = Math.cos(ry), L = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c]; let q = L(0, .05); k.add('window', place(new THREE.PlaneGeometry(w, h), q[0], y, q[1], 0, ry));
  const f = (dx, dy, bw, bh, bd, m = 'darkwood') => { const q = L(dx, .05); k.add(m, box(bw, bh, bd, q[0], y + dy, q[1], 0, ry)); }; f(0, h / 2 + .05, w + .2, .1, .14); f(0, -h / 2 - .05, w + .26, .1, .24); f(-w / 2 - .05, 0, .1, h, .14); f(w / 2 + .05, 0, .1, h, .14);
  const sn = place(new THREE.SphereGeometry(1, 10, 6).scale(w / 2 + .12, .09, .13), ...[L(0, .1)[0], y - h / 2 + .02, L(0, .1)[1]], 0, ry); k.add('snow', sn);
  if (shutter) for (const e of [-1, 1]) f(e * (w * .5 + .1 + w * .24), 0, w * .46, h + .08, .06, shutter);
}
const WALLS = [0xf3e7cf, 0xe9d3a4, 0xd9e2e6, 0xe8c9ab, 0xf4efe4, 0xcfdcc4];
export function house(k, r, o = {}) {
  const w = o.w || r.range(6, 7.6), d = o.d || r.range(7, 9.5), h = o.h || r.range(2.7, 3.2), log = o.log ?? r() < .35, wall = log ? 'logs' : 'plaster', wc = r.pick(WALLS), rh = w * .5 * (o.steep || r.range(1.0, 1.25)), ov = .55, sh = r() < .5 ? 'green' : 'red', B = .45;
  k.add('stone', box(w + .16, B + 1.6, d + .16, 0, B / 2 - .8, 0)); k.add(wall, box(w, h, d, 0, B + h / 2, 0), log ? 0xffffff : wc);
  const y0 = B + h, tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rh)]); k.add(log || r() < .6 ? 'darkwood' : wall, scaleUV(new THREE.ExtrudeGeometry(tri, { depth: d - .02, bevelEnabled: false }), .5, .5).translate(0, y0, -d / 2 + .01), wc);
  const an = Math.atan2(rh, w / 2), sl = Math.hypot(rh, w / 2) + ov; for (const s of [-1, 1]) k.add('darkwood', box(sl, .14, d + ov * 2, s * (Math.cos(an) * (sl / 2)), y0 + rh - Math.sin(an) * sl / 2 + .1, 0, 0, 0, -s * an));
  const hw = Math.cos(an) * sl, tn = Math.tan(an); k.add('snow', snowCap(hw * 2 + .1, d + ov * 2 + .14, v => y0 + rh + .24 - Math.sqrt(v * v + .004) * hw * tn, r.range(.36, .5), r() * 50));
  // gerendák, eresz
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) k.add('darkwood', box(.2, h, .2, x, B + h / 2, z, 0, 0, 0, 'y')); k.add('darkwood', box(w + .24, .2, .22, 0, y0, d / 2)); k.add('darkwood', box(w + .24, .2, .22, 0, y0, -d / 2));
  // jégcsapok
  for (const s of [-1, 1]) for (let z = -d / 2; z < d / 2; z += r.range(.16, .5)) { const L = r.range(.12, .55); k.add('ice', place(new THREE.ConeGeometry(.028, L, 5), s * (hw - .02), y0 + rh - Math.sin(an) * sl + .06 - L / 2, z, Math.PI)); }
  // homlokzat
  const F = d / 2; k.add('wood', box(1.05, 2.05, .1, 0, B + 1.02, F + .04, 0, 0, 0, 'y')); k.add('darkwood', box(1.35, .14, .2, 0, B + 2.12, F + .05)); for (const s of [-1, 1]) k.add('darkwood', box(.14, 2.1, .2, s * .6, B + 1.05, F + .05, 0, 0, 0, 'y')); k.add('gold', ball(.045, .38, B + 1, F + .13, 8)); wreath(k, 0, B + 1.55, F + .12, .24);
  k.add('stone', box(1.7, .3, .9, 0, .15, F + .5)); k.add('stone', box(2, .16, 1.4, 0, .02, F + .8)); const wx = w * .32; for (const s of [-1, 1]) window_(k, s * wx, B + 1.45, F, .95, 1.15, 0, w > 6.4 ? sh : null); window_(k, 0, y0 + rh * .38, F, .8, .9, 0); for (const s of [-1, 1]) for (const z of [-d * .24, d * .24]) window_(k, s * w / 2, B + 1.45, z, .9, 1.1, s * Math.PI / 2, sh);
  k.add('iron', box(.05, .05, .3, .95, B + 2.1, F + .15)); k.add('lamp', ball(.09, .95, B + 1.95, F + .28, 8)); k.lamp(.95, B + 1.9, F + .7);
  // fényfüzér az oromzaton
  const yb = y0 + rh - tn * hw + .1; for (const s of [-1, 1]) bulbs(k, [0, y0 + rh + .02, F + ov + .05], [s * hw, yb, F + ov + .05], .0, 14); bulbs(k, [-hw, yb, F + ov + .05], [hw, yb, F + ov + .05], .28, 18);
  // kémény
  const cx = w * .22 * (r() < .5 ? 1 : -1), cz = -d * .18, cy = y0 + rh * .55; k.add('stone', box(.7, rh * .9 + .7, .7, cx, cy + .35, cz)); k.add('stone', box(.86, .14, .86, cx, cy + rh * .45 + .7, cz)); k.add('snow', place(new THREE.SphereGeometry(.45, 10, 6).scale(1, .42, 1), cx, cy + rh * .45 + .76, cz)); k.smoke.push(k.pt(cx, cy + rh * .45 + 1, cz));
  // farakás
  if (r() < .7) { const s = r() < .5 ? 1 : -1; for (let i = 0; i < 6; i++) for (let j = 0; j < 4 - (i % 2); j++) k.add('logs', cyl(.13, .13, 1.1, s * (w / 2 + .62), .2 + j * .24, -d * .1 + i * .27 + (j % 2) * .13 - .6, 0, Math.PI / 2, 7)); k.add('snow', place(new THREE.SphereGeometry(1, 12, 6).scale(.62, .2, .95), s * (w / 2 + .62), 1.05, -d * .1 + .1)); }
  // hóbucka a falak tövében
  for (let i = 0; i < 9; i++) { const a = r() * TAU, x = Math.cos(a) * (w / 2 + .3), z = Math.sin(a) * (d / 2 + .3); if (z > d * .3 && Math.abs(x) < 1.6) continue; k.add('snow', new THREE.SphereGeometry(1, 10, 6).scale(r.range(.7, 1.5), r.range(.25, .55), r.range(.7, 1.4)).translate(x, 0, z)); }
  return { w, d };
}
export function church(k, r) {
  house(k, r, { w: 9, d: 15, h: 5, log: false, steep: 1.35 }); const z = 9, H = 13; k.add('plaster', box(4.6, H, 4.6, 0, H / 2, z), 0xf3ead8); k.add('stone', box(4.9, 1.6, 4.9, 0, .2, z)); k.add('darkwood', box(5, .3, 5, 0, H, z)); k.add('plaster', box(4.7, .22, 4.7, 0, H * .62, z), 0xd8c39a);
  const cone = (R, h, y, m) => k.add(m, place(new THREE.CylinderGeometry(.04, R, h, 4, 8), 0, y + h / 2, z, 0, Math.PI / 4)); cone(3.55, 9.5, H + .15, 'darkwood'); const sn = new THREE.CylinderGeometry(.08, 3.35, 9.2, 4, 10); const p = sn.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1.02 + .05 * noise(p.getX(i) * 2, p.getY(i) + p.getZ(i)); p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); } sn.computeVertexNormals(); k.add('snow', place(sn, 0, H + 5, z, 0, Math.PI / 4));
  k.add('gold', ball(.22, 0, H + 9.8, z, 12)); k.add('gold', box(.1, 1.5, .1, 0, H + 10.6, z)); k.add('gold', box(.8, .1, .1, 0, H + 10.9, z));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; window_(k, Math.sin(a) * 2.3, H - 2.6, z + Math.cos(a) * 2.3, 1.2, 2.2, a); if (i !== 2) window_(k, Math.sin(a) * 2.3, 5.4, z + Math.cos(a) * 2.3, .8, 1.6, a); } k.add('wood', box(1.7, 2.8, .14, 0, 1.6, z + 2.33, 0, 0, 0, 'y')); k.add('darkwood', box(2.1, .2, .24, 0, 3.1, z + 2.33)); wreath(k, 0, 2.3, z + 2.44, .4); k.lamp(0, 3.2, z + 4); k.add('stone', box(3, .3, 1.6, 0, .1, z + 3));
}
export function lampPost(k, x, y, z) { k.add('iron', cyl(.045, .07, 3.1, x, y + 1.5, z)); k.add('iron', cyl(.12, .16, .3, x, y + .12, z)); k.add('iron', place(new THREE.ConeGeometry(.24, .2, 6), x, y + 3.55, z)); k.add('iron', cyl(.15, .1, .05, x, y + 3.06, z)); k.add('lamp', ball(.13, x, y + 3.27, z, 10)); k.add('snow', place(new THREE.SphereGeometry(.23, 8, 5).scale(1, .45, 1), x, y + 3.63, z)); k.add('green', place(new THREE.TorusGeometry(.13, .055, 6, 12), x, y + 2.75, z, Math.PI / 2)); k.lamp(x, y + 3.1, z); }
export function fence(k, pts) { for (let i = 0; i < pts.length; i++) { const [x, y, z] = pts[i]; k.add('darkwood', box(.13, 1.3, .13, x, y + .45, z, 0, 0, 0, 'y')); k.add('snow', place(new THREE.SphereGeometry(.12, 7, 5).scale(1, .7, 1), x, y + 1.13, z)); if (i) { const q = pts[i - 1], dx = x - q[0], dy = y - q[1], dz = z - q[2], L = Math.hypot(dx, dy, dz); for (const h of [.45, .85]) { const b = box(L, .1, .05, 0, 0, 0); b.rotateZ(Math.asin(dy / L)); b.rotateY(Math.atan2(-dz, dx)); b.translate((x + q[0]) / 2, (y + q[1]) / 2 + h, (z + q[2]) / 2); k.add('wood', b); if (h > .5) { const s = new THREE.CylinderGeometry(.05, .05, L, 6).rotateZ(Math.PI / 2).scale(1, .7, 1); s.rotateZ(Math.asin(dy / L)); s.rotateY(Math.atan2(-dz, dx)); s.translate((x + q[0]) / 2, (y + q[1]) / 2 + h + .06, (z + q[2]) / 2); k.add('snow', s); } } } } }
export function sign(text, w = 3.6, h = .72, sub) {
  const t = tex(canvas(1024, 1024 * h / w | 0, (g, W, H) => { g.fillStyle = '#4d2f1a'; g.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${Math.random() < .5 ? '20,10,4' : '190,140,90'},.14)`; const y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * .3, y + 8, W * .6, y - 8, W, y); g.stroke(); } g.strokeStyle = '#d9b36a'; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28); g.fillStyle = '#ffe3a6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${H * (sub ? .42 : .58) | 0}px Georgia, serif`; g.fillText(text, W / 2, H * (sub ? .38 : .54), W - 70); if (sub) { g.font = `italic ${H * .24 | 0}px Georgia, serif`; g.fillText(sub, W / 2, H * .75, W - 70); } }), { repeat: false });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .08), [0, 0, 0, 0, 1, 1].map(i => i ? std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .35, roughness: .7 }) : M.darkwood)); m.castShadow = true; return m;
}
export function stall(k, r) { // pult előre (+z)
  k.add('wood', box(4.2, 1.05, .16, 0, .55, 1.1)); k.add('darkwood', box(4.5, .1, .75, 0, 1.1, 1.05)); for (const s of [-1, 1]) { k.add('wood', box(.14, 1.05, 2, s * 2.05, .55, .1)); for (const z of [-.95, 1.1]) k.add('darkwood', box(.16, 2.9, .16, s * 2.05, 1.45, z, 0, 0, 0, 'y')); } k.add('wood', box(4.2, 2.6, .12, 0, 1.3, -.95));
  const rf = v => 3.45 - Math.sqrt(v * v + .004) * .95; for (const s of [-1, 1]) k.add('darkwood', box(1.95, .1, 5, 0, 0, 0, 0, 0, 0).rotateY(Math.PI / 2).rotateX(s * .55).translate(0, 2.98, .1 + s * .78)); k.add('snow', snowCap(3.4, 5.1, v => rf(v) + .03, .3, 7).rotateY(Math.PI / 2).translate(0, 0, .1));
  for (let i = 0; i < 12; i++) k.add('cloth', box(.4, .42, .03, -2.2 + i * .4, 2.42, 1.72, -.15), i % 2 ? 0xf2ead8 : 0xa31d20); bulbs(k, [-2.4, 2.55, 1.8], [2.4, 2.55, 1.8], .12, 22);
  // üst, bögrék, mézeskalács
  k.add('iron', place(new THREE.SphereGeometry(.33, 16, 10, 0, TAU, 1.1).scale(1, .9, 1), -1.2, 1.42, 1.0)); k.add('iron', place(new THREE.TorusGeometry(.3, .03, 6, 20), -1.2, 1.55, 1.0, Math.PI / 2)); k.add('cloth', place(new THREE.CircleGeometry(.29, 18), -1.2, 1.53, 1.0, -Math.PI / 2), 0x4a0712); for (let i = 0; i < 5; i++) { k.add('red', cyl(.055, .048, .13, -.6 + i * .17, 1.22, 1.15 + (i % 2) * .12)); k.add('cloth', place(new THREE.CircleGeometry(.048, 10), -.6 + i * .17, 1.286, 1.15 + (i % 2) * .12, -Math.PI / 2), 0x3a0610); }
  const hs = new THREE.Shape(); hs.moveTo(0, -.12); hs.bezierCurveTo(-.2, .02, -.12, .15, 0, .06); hs.bezierCurveTo(.12, .15, .2, .02, 0, -.12); const heart = s => scaleUV(new THREE.ExtrudeGeometry(hs, { depth: .025, bevelEnabled: true, bevelSize: .008, bevelThickness: .006, bevelSegments: 1, curveSegments: 6 }).scale(s, s, 1), 1, 1); k.add('darkwood', box(1.1, .03, .5, 1.1, 1.17, 1.1)); for (let i = 0; i < 9; i++) k.add('cloth', heart(.75).rotateX(-1.4).rotateY(r() * 2).translate(.7 + (i % 5) * .2, 1.2 + (i > 4 ? .04 : 0), .98 + (i > 4 ? .16 : 0)), 0x9a5423); for (let i = 0; i < 6; i++) { const x = -1.6 + i * .64; k.add('cloth', heart(1.15).translate(x, 2.05, 1.62), 0xa85c26); k.add('cloth', heart(.75).translate(x, 2.055, 1.645), 0xb3181c); k.add('iron', cyl(.004, .004, .25, x, 2.24, 1.63, 0, 0, 3)); }
  k.lamp(0, 2.2, 1.6); k.add('lamp', ball(.09, 1.7, 2.3, 1.2, 8)); k.add('lamp', ball(.09, -1.7, 2.3, 1.2, 8));
}
export function campfire(k, x, y, z) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.add('stone', new THREE.IcosahedronGeometry(.16, 1).scale(1, .75, 1).translate(x + Math.cos(a) * .55, y + .06, z + Math.sin(a) * .55)); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.add('logs', cyl(.06, .07, .85, 0, 0, 0).rotateX(.95).rotateY(a).translate(x + Math.sin(a) * .2, y + .25, z + Math.cos(a) * .2)); } k.add('lamp', new THREE.SphereGeometry(.17, 8, 6).scale(1, .5, 1).translate(x, y + .1, z)); k.lamp(x, y + 1, z); for (const s of [-1, 1]) { k.add('logs', cyl(.2, .2, 1.7, x + s * 1.5, y + .22, z, Math.PI / 2, 0, 9)); k.add('snow', new THREE.SphereGeometry(1, 10, 6).scale(.17, .08, .85).translate(x + s * 1.5, y + .41, z)); } }
export function bark(R, L) { const g = new THREE.CylinderGeometry(R, R * 1.1, L, 14, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + .12 * noise(p.getX(i) * 6 + 3, p.getY(i) * 2 + p.getZ(i) * 5); p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); } g.computeVertexNormals(); return g; }

export function sleigh() {
  const k = new Kit(), side = new THREE.Shape(); side.moveTo(-1.12, .46); side.lineTo(.7, .44); side.bezierCurveTo(1.02, .44, 1.2, .62, 1.26, .92); side.bezierCurveTo(1.3, 1.16, 1.1, 1.2, 1.06, 1.05); side.bezierCurveTo(1.0, .84, .72, .78, .42, .74); side.bezierCurveTo(.05, .7, -.2, .82, -.5, 1.02); side.bezierCurveTo(-.72, 1.18, -.86, 1.5, -1.08, 1.56); side.bezierCurveTo(-1.34, 1.6, -1.42, 1.36, -1.26, 1.3); side.bezierCurveTo(-1.24, .95, -1.2, .7, -1.12, .46);
  for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(side, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 2, curveSegments: 18 }); k.add('red', g.rotateY(Math.PI / 2).translate(s * .62 - .025, 0, 0)); const pts = side.getSpacedPoints(90).map(q => new THREE.Vector3(s * .66, q.y, -q.x)); k.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 180, .012, 6));
    const sc = []; for (let i = 0; i < 30; i++) { const a = i / 29 * 9, R = .02 + .012 * a; sc.push(new THREE.Vector3(s * .668, .68 + Math.sin(a) * R, .15 - Math.cos(a) * R)); } k.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sc), 60, .008, 5)); const sc2 = sc.map(q => new THREE.Vector3(q.x, q.y + .22, q.z + .66)); k.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sc2), 60, .009, 5));
    // talpak
    const c = new THREE.CatmullRomCurve3([[-2.0, .1], [-1.6, .055], [-.6, .05], [.5, .05], [1.1, .09], [1.55, .3], [1.78, .68], [1.66, .98], [1.42, .98], [1.42, .82]].map(q => new THREE.Vector3(s * .56, q[1], -q[0]))); k.add('iron', new THREE.TubeGeometry(c, 70, .03, 7)); k.add('darkwood', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.getPoints(20).slice(0, 14).map(q => q.clone().setY(q.y + .055))), 40, .04, 6)); for (const z of [-.75, -.05, .75, 1.55]) { k.add('darkwood', cyl(.028, .034, .42, s * .56, .27, z, z < 0 ? .15 : -.12, s * .1, 7)); }
    // lámpás
    k.add('iron', cyl(.014, .014, .5, s * .74, 1.18, -.98, 0, 0, 5)); k.add('iron', box(.12, .02, .02, s * .7, .98, -.98)); k.add('iron', cyl(.075, .075, .03, s * .74, 1.42, -.98)); k.add('iron', place(new THREE.ConeGeometry(.095, .09, 8), s * .74, 1.67, -.98)); for (let i = 0; i < 4; i++) k.add('iron', cyl(.006, .006, .2, s * .74 + Math.cos(i * TAU / 4) * .068, 1.52, -.98 + Math.sin(i * TAU / 4) * .068, 0, 0, 4)); k.add('lamp', new THREE.SphereGeometry(.045, 8, 8).scale(1, 1.5, 1).translate(s * .74, 1.52, -.98)); }
  for (const z of [-.75, -.05, .75, 1.55]) k.add('darkwood', box(1.16, .05, .08, 0, .44, z)); k.add('darkwood', box(1.24, .06, 2.0, 0, .48, .1)); k.add('red', box(1.2, .78, .06, 0, 1.05, 1.18, .12)); { const g = new THREE.CylinderGeometry(.62, .62, 1.2, 18, 1, true, 0, 1.45).rotateZ(Math.PI / 2); g.rotateX(2.2); k.add('red', box(1.2, .5, .05, 0, .8, -1.12, -.28)); k.add('gold', cyl(.02, .02, 1.24, 0, 1.06, -1.22, 0, Math.PI / 2, 8)); }
  { const c = new THREE.CubicBezierCurve(new THREE.Vector2(.7, .45), new THREE.Vector2(1.0, .45), new THREE.Vector2(1.17, .62), new THREE.Vector2(1.23, 1.1)), g = new THREE.PlaneGeometry(1.24, 1, 1, 14), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const e = c.getPoint(q.getY(i) + .5); q.setXYZ(i, q.getX(i), e.y, -e.x); } g.computeVertexNormals(); k.add('red', g); const h = g.clone(); h.index.array.reverse(); h.computeVertexNormals(); h.translate(0, .01, .03); k.add('red', h); k.add('gold', cyl(.022, .022, 1.26, 0, 1.1, -1.22, 0, Math.PI / 2, 8)); }
  // ülés
  k.add('darkwood', box(1.18, .32, .62, 0, .66, .55)); k.add('cloth', new THREE.SphereGeometry(1, 20, 12).scale(.58, .1, .34).translate(0, .86, .52), 0x5a1420); k.add('cloth', new THREE.SphereGeometry(1, 20, 12).scale(.58, .33, .1).translate(0, 1.2, 1.02), 0x5a1420);
  // takaró az ölben
  { const g = new THREE.SphereGeometry(1, 24, 14, 0, TAU, 0, 1.75).scale(.5, .24, .5), q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + .03 * noise(q.getX(i) * 7, q.getZ(i) * 7)); g.computeVertexNormals(); k.add('cloth', g.translate(0, .86, .02), 0x7a1f1c); }
  // rakomány: levelek zsákja, ajándékok
  k.add('darkwood', box(1.2, .07, .95, 0, .5, 1.62)); for (const s of [-1, 1]) k.add('darkwood', cyl(.02, .02, .95, s * .58, .78, 1.62, Math.PI / 2, 0, 6)); k.add('darkwood', cyl(.02, .02, 1.16, 0, .78, 2.08, 0, Math.PI / 2, 6));
  { const g = new THREE.SphereGeometry(.4, 24, 18), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), t = clamp((y - .16) / .24), n = 1 + .09 * noise(q.getX(i) * 7 + 4, q.getY(i) * 5 + q.getZ(i) * 7) - t * .55; q.setXYZ(i, q.getX(i) * n, y * 1.15 + t * .16, q.getZ(i) * n); } g.computeVertexNormals(); k.add('cloth', g.translate(-.18, .93, 1.6), 0xa88a5c); k.add('red', place(new THREE.TorusGeometry(.2, .022, 6, 18), -.18, 1.3, 1.6, Math.PI / 2)); }
  const r = rng(8); for (let i = 0; i < 9; i++) k.add('cloth', box(.26, .012, .17, -.18 + r.range(-.12, .12), 1.42 + i * .012, 1.6 + r.range(-.1, .1), r.range(-.7, .7), r() * 3, r.range(-.7, .7)), i % 3 ? 0xf6eedc : 0xead6b0);
  for (const [x, y, z, s, c, m] of [[.34, .72, 1.45, .36, 0x1f5a34, 'gold'], [.36, .7, 1.86, .32, 0xb3222a, 'gold'], [.33, 1.03, 1.52, .27, 0xd7c08a, 'red'], [-.42, .64, 1.98, .2, 0x274a86, 'gold']]) { k.add('cloth', box(s, s, s, x, y, z, 0, s), c); for (const a of [0, 1]) k.add(m, box(a ? s + .01 : s * .16, s + .012, a ? s * .16 : s + .01, x, y, z, 0, s)); k.add(m, new THREE.TorusGeometry(s * .13, s * .04, 5, 10).rotateY(s).translate(x - s * .08, y + s * .58, z)); k.add(m, new THREE.TorusGeometry(s * .13, s * .04, 5, 10).rotateY(1.5).translate(x + s * .08, y + s * .58, z)); }
  // girland
  for (let i = 0; i < 60; i++) { const t = i / 59, x = -.6 + 1.2 * t, y = 1.45 - .16 * Math.sin(t * Math.PI); k.add('green', place(new THREE.ConeGeometry(.03, .16, 4), x, y, 1.27, r.range(-1, 1), r() * 3, r.range(-1.4, 1.4))); if (i % 6 === 3) k.add('bulb', new THREE.IcosahedronGeometry(.02, 0).translate(x, y, 1.32), 0xffb45a); }
  const g = k.group(); g.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); return g;
}
