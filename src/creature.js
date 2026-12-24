// Szerves testek: lekerekített kúpok sima uniója (SDF) → surface nets háló → csontvázas bőrözés.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { std, U } from './materials.js';
import { rng, clamp, lerp, TAU, noise } from './util.js';

const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// p(bone, a, b, ra, rb, color, {k: összeolvadás, fx: x irányú lapítás})
export const p = (bone, a, b, ra, rb, color, o = {}) => ({ bone, a, b, ra, rb, c: col(color), k: o.k ?? .05, fx: o.fx ?? 1, sharp: o.sharp });
function dist(q, x, y, z) {
  const [ax, ay, az] = q.a, bx = q.b[0] - ax, by = q.b[1] - ay, bz = q.b[2] - az;
  let px = x - ax, py = y - ay, pz = z - az; const l = bx * bx + by * by + bz * bz; let t = l > 1e-9 ? (px * bx + py * by + pz * bz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  px = (px - bx * t) / q.fx; py -= by * t; pz -= bz * t; return Math.sqrt(px * px + py * py + pz * pz) - (q.ra + (q.rb - q.ra) * t);
}
export function sdf(prims, x, y, z) { let d = 1e3; for (const q of prims) { const e = dist(q, x, y, z), h = q.k - Math.abs(d - e); d = Math.min(d, e) - (h > 0 ? h * h / (4 * q.k) : 0); } return d; }

export function skin(prims, bones, cell) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const q of prims) for (const e of [q.a, q.b]) for (let i = 0; i < 3; i++) { const r = Math.max(q.ra, q.rb) * (i ? 1 : Math.max(1, q.fx)) + cell * 2; mn[i] = Math.min(mn[i], e[i] - r); mx[i] = Math.max(mx[i], e[i] + r); }
  const n = mn.map((v, i) => Math.ceil((mx[i] - v) / cell) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => i + nx * (j + ny * k);
  // minden primitív csak a saját környezetében értékelődik ki
  F.fill(1e3);
  for (const q of prims) {
    const R = Math.max(q.ra, q.rb) + q.k + cell * 2.5, lo = [], hi = []; for (let i = 0; i < 3; i++) { const rr = i ? R : R * Math.max(1, q.fx); lo[i] = clamp(Math.floor((Math.min(q.a[i], q.b[i]) - rr - mn[i]) / cell), 0, n[i] - 1); hi[i] = clamp(Math.ceil((Math.max(q.a[i], q.b[i]) + rr - mn[i]) / cell), 0, n[i] - 1); }
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) { const id = at(i, j, k), d = F[id], e = dist(q, mn[0] + i * cell, mn[1] + j * cell, mn[2] + k * cell), h = q.k - Math.abs(d - e); F[id] = Math.min(d, e) - (h > 0 ? h * h / (4 * q.k) : 0); }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0; const e = (a, b, o, ax) => { const u = F[a], v = F[b]; if ((u < 0) !== (v < 0)) { const t = u / (u - v); sx += o[0] + (ax === 0 ? t : 0); sy += o[1] + (ax === 1 ? t : 0); sz += o[2] + (ax === 2 ? t : 0); c++; } };
    const q = at(i, j, k); let m = 0; for (let a = 0; a < 8; a++) if (F[q + (a & 1) + (a & 2 ? nx : 0) + (a & 4 ? nx * ny : 0)] < 0) m++; if (!m || m === 8) continue;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { e(at(i, j + a, k + b), at(i + 1, j + a, k + b), [0, a, b], 0); e(at(i + a, j, k + b), at(i + a, j + 1, k + b), [a, 0, b], 1); e(at(i + a, j + b, k), at(i + a, j + b, k + 1), [a, b, 0], 2); }
    vid[q] = P.length / 3; P.push(mn[0] + (i + sx / c) * cell, mn[1] + (j + sy / c) * cell, mn[2] + (k + sz / c) * cell);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = at(i, j, k), s = F[q] < 0;
    if (s !== F[q + 1] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[q], vid[at(i, j - 1, k)], s);
    if (s !== F[q + nx] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[q], vid[at(i, j, k - 1)], s);
    if (s !== F[q + nx * ny] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[q], vid[at(i - 1, j, k)], s);
  }
  const V = P.length / 3, N = new Float32Array(V * 3), Cc = new Float32Array(V * 3), SI = new Uint16Array(V * 4), SW = new Float32Array(V * 4), bi = {}; bones.forEach((b, i) => bi[b[0]] = i);
  const bd = new Float32Array(bones.length), e = cell * .6;
  for (let v = 0; v < V; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], gx, gy, gz;
    for (let it = 0; it < 2; it++) { const d = sdf(prims, x, y, z); gx = sdf(prims, x + e, y, z) - d; gy = sdf(prims, x, y + e, z) - d; gz = sdf(prims, x, y, z + e) - d; const l = 1 / (Math.hypot(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l; const m = clamp(d, -cell * .5, cell * .5); x -= gx * m; y -= gy * m; z -= gz * m; }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; N.set([gx, gy, gz], v * 3);
    bd.fill(1e3); let w = 0, r = 0, g = 0, b = 0, md = 1e3; const ds = prims.map(q => { const d = dist(q, x, y, z); md = Math.min(md, d); const i = bi[q.bone]; if (d < bd[i]) bd[i] = d; return d; });
    prims.forEach((q, i) => { const a = Math.exp(-(ds[i] - md) / (cell * .28)); w += a; r += q.c[0] * a; g += q.c[1] * a; b += q.c[2] * a; }); Cc.set([r / w, g / w, b / w], v * 3);
    const o = [...bd.keys()].sort((a, b) => bd[a] - bd[b]).slice(0, 4); let sw = 0; const ww = o.map(i => { const a = Math.exp(-(bd[i] - bd[o[0]]) / .035); sw += a; return a; }); o.forEach((i, j) => { SI[v * 4 + j] = i; SW[v * 4 + j] = ww[j] / sw; });
  }
  return geo(P, N, Cc, SI, SW, I);
}
function geo(P, N, C, SI, SW, I) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); return g; }

// merev geometria egyetlen csonthoz
export function rigid(g, bone, color) {
  g = g.index ? g : g; const n = g.attributes.position.count, c = col(color), C = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { C.set(c, i * 3); SI[i * 4] = bone; SW[i * 4] = 1; } if (!g.index) g.setIndex([...Array(n).keys()]);
  const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); o.setIndex(g.index); return o;
}
// szőrszálak / sörény: vékony szalagok
export function hair(strands) { // [{pts:[[x,y,z]..], w, c, b:[[bone,weight]..] pontonként}]
  const P = [], N = [], C = [], SI = [], SW = [], I = [], a = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const h of strands) {
    const c = col(h.c), L = h.pts.length, base = P.length / 3;
    h.pts.forEach((q, i) => { const q0 = h.pts[Math.max(0, i - 1)], q1 = h.pts[Math.min(L - 1, i + 1)]; t.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize(); nn.set(...h.n).normalize(); s.crossVectors(t, nn).normalize(); nn.crossVectors(s, t); const w = h.w * (1 - .85 * Math.pow(i / (L - 1), 2)), l = h.l ?? 1;
      for (const e of [-1, 1]) { a.set(...q).addScaledVector(s, e * w); P.push(a.x, a.y, a.z); N.push(nn.x + s.x * e * .5, nn.y + s.y * e * .5, nn.z + s.z * e * .5); C.push(c[0] * l, c[1] * l, c[2] * l); const b = h.b(i / (L - 1)); SI.push(b[0], b[1], 0, 0); SW.push(b[2], 1 - b[2], 0, 0); }
      if (i) { const v = base + i * 2; I.push(v - 2, v - 1, v, v, v - 1, v + 1); } });
  }
  return geo(P, N, C, SI, SW, I);
}
// szíj: a test felszínére simuló pánt az adott síkban
export function strap(prims, bone, c, e1, e2, w, color, off = .012) {
  const P = [], N = [], I = [], S = 48, ax = new THREE.Vector3().crossVectors(new THREE.Vector3(...e1), new THREE.Vector3(...e2)).normalize();
  for (let i = 0; i <= S; i++) { const a = i / S * TAU, d = [0, 1, 2].map(j => e1[j] * Math.cos(a) + e2[j] * Math.sin(a)); let t = 0; for (let k = 0; k < 40; k++) { const q = sdf(prims, c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t); if (q > -.001) break; t += Math.max(-q * .8, .003); } t += off; for (const s of [-1, -.6, .6, 1]) { const o = Math.abs(s) === 1 ? -.012 : 0; P.push(c[0] + d[0] * (t + o) + ax.x * s * w, c[1] + d[1] * (t + o) + ax.y * s * w, c[2] + d[2] * (t + o) + ax.z * s * w); N.push(...d); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; I.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return rigid(g, bone, color);
}
export function place(g, x, y, z, rx = 0, ry = 0, rz = 0) { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; }

const furMat = (streak, amt, rough) => std({ vertexColors: true, roughness: rough, side: THREE.DoubleSide }, {
  key: 'fur' + streak + amt, vpars: 'varying vec3 vO;', vmain: 'vO = position;', fpars: 'varying vec3 vO; uniform sampler2D uNoise;',
  fcolor: `vec4 f1=texture2D(uNoise, vec2(vO.z*${(streak * .35).toFixed(2)}, vO.y*${streak.toFixed(2)}+vO.x)); vec4 f2=texture2D(uNoise, vO.zy*.7+vO.x); diffuseColor.rgb *= 1.+(f1.b-.45)*${(amt * 2.2).toFixed(2)}+(f2.b-.45)*${(amt * .7).toFixed(2)};`,
  fnormal: `normal = normalize(normal + vec3(f1.x-.5,f1.y-.5,0.)*${(amt * 1.5).toFixed(2)});`,
  fend: 'float rim = pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); outgoingLight += diffuseColor.rgb*ambientLightColor*rim*.5; outgoingLight += diffuseColor.rgb*directLight.color*rim*.12;',
});
export const FUR = {};
export function initFur() { FUR.horse = furMat(1.6, .42, .52); FUR.wolf = furMat(2.2, .22, .9); FUR.cloth = furMat(9, .28, .92); }

export class Rig {
  constructor(def) {
    this.bones = def.bones.map(b => { const o = new THREE.Bone(); o.name = b[0]; return o; }); this.b = {}; const pos = {};
    def.bones.forEach((b, i) => { pos[b[0]] = b[2]; this.b[b[0]] = this.bones[i]; const par = b[1]; const q = par ? b[2].map((v, j) => v - pos[par][j]) : b[2]; this.bones[i].position.set(...q); this.bones[i].userData.rest = this.bones[i].position.clone(); if (par) this.b[par].add(this.bones[i]); });
    this.obj = new THREE.Group(); this.mesh = new THREE.SkinnedMesh(def.geo, def.mat); this.mesh.add(this.bones[0]); this.obj.add(this.mesh); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.phase = Math.random() * 6; this.kind = def.kind;
  }
}

// ---------- négylábúak ----------
const mir = f => [f(1, 'L'), f(-1, 'R')].flat();
function quadBones(q) {
  const B = [['body', null, q.body], ['neck', 'body', q.neck], ['head', 'neck', q.head], ['tail', 'body', q.tail], ['tail2', 'tail', q.tail2]];
  for (const [s, S] of [[1, 'L'], [-1, 'R']]) { ['F', 'H'].forEach(e => q[e].forEach((j, i) => B.push([e + S + i, i ? e + S + (i - 1) : 'body', [j[0] * s, j[1], j[2]]]))); } return B;
}
let horseDefs = {};
export function horseDef(color, dark, blaze) {
  const q = { body: [0, 1.25, 0], neck: [0, 1.36, -.62], head: [0, 1.93, -1.08], tail: [0, 1.42, .86], tail2: [0, 1.05, 1.0], F: [[.17, 1.12, -.5], [.17, .88, -.44], [.16, .49, -.47], [.16, .2, -.46]], H: [[.17, 1.2, .56], [.18, .92, .4], [.16, .56, .73], [.16, .21, .66]] };
  const bones = quadBones(q), c = color, d = dark, o = { k: .16 }, pr = [
    p('body', [0, 1.2, -.36], [0, 1.2, .40], .315, .33, c, o), p('body', [0, 1.12, -.1], [0, 1.13, .28], .31, .30, c, o), p('body', [0, 1.14, -.56], [0, 1.2, -.42], .235, .28, c, o), p('body', [0, 1.42, -.42], [0, 1.44, -.1], .13, .10, c, o), p('body', [0, 1.32, .48], [0, 1.28, .62], .27, .24, c, o),
    ...mir(s => [p('body', [s * .12, 1.26, .55], [s * .13, 1.12, .66], .21, .19, c, o), p('body', [s * .09, 1.06, -.68], [s * .1, 1.12, -.55], .13, .16, c, { k: .1 })]),
    p('neck', [0, 1.25, -.58], [0, 1.62, -.86], .235, .165, c, { k: .16, fx: .72 }), p('neck', [0, 1.62, -.86], [0, 1.93, -1.07], .165, .12, c, { k: .1, fx: .72 }), p('neck', [0, 1.5, -.55], [0, 2.0, -.98], .09, .06, c, { k: .1, fx: .6 }),
    p('head', [0, 1.95, -1.1], [0, 1.78, -1.3], .105, .092, c, { k: .06, fx: .92 }), ...mir(s => [p('head', [s * .045, 1.83, -1.1], [s * .035, 1.74, -1.22], .085, .06, c, { k: .05 }), p('head', [s * .062, 1.93, -1.2], [s * .05, 1.86, -1.27], .034, .028, c, { k: .03 })]), p('head', [0, 1.78, -1.3], [0, 1.58, -1.5], .088, .062, c, { k: .06, fx: .85 }), p('head', [0, 1.6, -1.48], [0, 1.555, -1.52], .068, .06, blaze ? '#b9a196' : d, { k: .04 }), ...mir(s => p('head', [s * .035, 1.585, -1.555], [s * .038, 1.6, -1.55], .024, .02, d, { k: .02 })), p('head', [0, 1.5, -1.44], [0, 1.57, -1.36], .035, .04, d, { k: .04 }),
    ...(blaze ? [p('head', [0, 1.965, -1.215], [0, 1.72, -1.45], .024, .03, '#efe9e2', { k: .02 })] : []),
    ...mir(s => [p('head', [s * .055, 2.02, -1.07], [s * .075, 2.13, -1.09], .034, .026, c, { k: .02 }), p('head', [s * .075, 2.13, -1.09], [s * .07, 2.2, -1.10], .026, .007, d, { k: .015 })]),
    ...mir((s, S) => [p('body', [s * .15, 1.2, -.46], [s * .16, 1.1, -.5], .17, .16, c, { k: .12 }), p('F' + S + '0', [s * .17, 1.1, -.5], [s * .17, .9, -.44], .145, .1, c, { k: .1 }), p('F' + S + '1', [s * .17, .9, -.44], [s * .162, .53, -.465], .098, .056, c, { k: .05 }), p('F' + S + '2', [s * .161, .5, -.47], [s * .161, .47, -.468], .06, .055, d, { k: .04 }), p('F' + S + '2', [s * .16, .47, -.467], [s * .16, .22, -.458], .04, .042, d, { k: .03 }),
      p('F' + S + '3', [s * .16, .2, -.455], [s * .16, .1, -.49], .054, .05, blaze ? '#ddd5cc' : d, { k: .03 }), p('F' + S + '3', [s * .16, .085, -.495], [s * .16, .035, -.515], .054, .07, '#1c1714', { k: .008 }),
      p('H' + S + '0', [s * .16, 1.2, .56], [s * .18, .94, .42], .215, .15, c, { k: .12 }), p('H' + S + '1', [s * .18, .94, .42], [s * .162, .62, .68], .145, .066, c, { k: .07 }), p('H' + S + '2', [s * .16, .6, .735], [s * .16, .54, .715], .055, .058, d, { k: .04 }), p('H' + S + '2', [s * .16, .54, .71], [s * .16, .23, .662], .047, .044, d, { k: .03 }),
      p('H' + S + '3', [s * .16, .2, .66], [s * .16, .1, .625], .056, .052, blaze ? '#ddd5cc' : d, { k: .03 }), p('H' + S + '3', [s * .16, .085, .62], [s * .16, .035, .6], .054, .07, '#1c1714', { k: .008 })]),
  ];
  const bi = n => bones.findIndex(b => b[0] === n), parts = [skin(pr, bones, .0245)], r = rng(9), S = [];
  // sörény
  const crest = [[0, 1.55, -.42], [0, 1.73, -.62], [0, 1.9, -.8], [0, 2.06, -.97], [0, 2.09, -1.09]], cu = new THREE.CatmullRomCurve3(crest.map(v => new THREE.Vector3(...v)));
  for (let i = 0; i < 330; i++) { const t = r(), b = cu.getPoint(t), sd = r() < .82 ? 1 : -1, L = r.range(.26, .44) * (.75 + .3 * Math.sin(t * 3)), pts = []; const out = .085 + .05 * (1 - t) + r() * .03; for (let k = 0; k <= 6; k++) { const q = k / 6; pts.push([sd * (out * Math.sin(Math.min(1, q * 1.8) * 1.57) + q * .02), b.y - .015 + .02 * Math.sin(q * 3) - L * q * q * .55 - L * q * .4, b.z + .02 + q * .05 + r.range(-.01, .01) + Math.sin(q * 5 + i) * .012]); } const h = t > .9 ? bi('head') : bi('neck'); S.push({ pts, w: r.range(.007, .014), c: d, l: r.range(.7, 1.8), n: [sd, .4, 0], b: () => [h, bi('body'), t > .9 ? 1 : clamp(.4 + t)] }); }
  for (let i = 0; i < 46; i++) { const x = r.range(-.035, .035), pts = []; for (let k = 0; k <= 5; k++) { const q = k / 5; pts.push([x * (1 + q), 2.07 - .2 * q * (1 + q * .2), -1.12 - .15 * q]); } S.push({ pts, w: .009, c: d, l: r.range(.7, 1.7), n: [0, .5, -1], b: () => [bi('head'), 0, 1] }); }
  // farok
  for (let i = 0; i < 260; i++) { const a = r() * TAU, R = Math.sqrt(r()), x = Math.cos(a) * R, z = Math.sin(a) * R, L = r.range(.8, 1.08), pts = []; for (let k = 0; k <= 8; k++) { const q = k / 8, f = .03 + .085 * Math.sin(Math.min(q * 1.4, 1.57)) * (1 - .35 * q); pts.push([x * f, 1.45 + .05 * Math.sin(q * 6) * (1 - q) - L * Math.pow(q, 1.25), .82 + .2 * Math.sin(Math.min(1.57, q * 4)) - .03 * q + z * f]); } S.push({ pts, w: r.range(.008, .015), c: d, l: r.range(.7, 1.8), n: [x, .2, z + .3], b: q => [bi('tail2'), bi('tail'), clamp(q * 2.2 - .3)] }); }
  parts.push(hair(S));
  // szemek, szerszám
  for (const s of [1, -1]) parts.push(rigid(place(new THREE.SphereGeometry(.021, 12, 10), s * .083, 1.905, -1.215), bi('head'), '#0a0605'));
  const L = '#3a1a12', B = bi('body'), Hd = bi('head');
  const torso = pr.filter(q => q.bone === 'body' || q.bone === 'neck');
  parts.push(strap(torso, B, [0, 1.2, -.2], [0, 1, 0], [1, 0, 0], .035, L), strap(torso, B, [0, 1.2, .3], [0, 1, 0], [1, 0, 0], .025, L));
  const e = new THREE.Vector3(0, .86, .5).normalize(); for (const [k, w, cc] of [[0, .055, '#5a1512'], [.07, .03, L], [-.065, .012, '#c89a3c']]) parts.push(strap(torso, B, [0, 1.3 - k * .3, -.6 - k], [e.x, e.y, e.z], [1, 0, 0], w, cc, .03 - Math.abs(k) * .15));
  const hp = pr.filter(q => q.bone === 'head'); parts.push(strap(hp, Hd, [0, 1.66, -1.41], [0, .72, -.69], [1, 0, 0], .013, L, .008), strap(hp, Hd, [0, 1.87, -1.19], [0, .85, -.5], [1, 0, 0], .012, L, .008), strap(hp, Hd, [0, 1.88, -1.13], [0, 1, .15], [1, 0, 0], .012, L, .008));
  // hám szárak a szánhoz + csengők
  for (const s of [1, -1]) { const c3 = new THREE.CatmullRomCurve3([[.33, 1.12, -.52], [.36, 1.1, -.1], [.37, 1.06, .4], [.33, .9, 1.0], [.28, .63, 1.93]].map(v => new THREE.Vector3(v[0] * s, v[1], v[2]))); parts.push(rigid(new THREE.TubeGeometry(c3, 20, .016, 5), B, L)); }
  for (let i = 0; i < 11; i++) { const a = (i / 10 - .5) * 3.6, z = -.80 - .06 * Math.cos(a); parts.push(rigid(new THREE.SphereGeometry(.026, 8, 6).translate(Math.sin(a) * .27, 1.2 - Math.cos(a) * .2, z + .06 + .14 * Math.abs(Math.sin(a))), B, '#d9a63c')); }
  return { kind: 'horse', bones, geo: mergeGeometries(parts), mat: FUR.horse };
}

export function wolfDef(alpha) {
  const c = alpha ? '#3d3f45' : '#75736f', l = alpha ? '#6a6a70' : '#c9c1b4', d = alpha ? '#17181c' : '#3c3a3a', o = { k: .1 };
  const q = { body: [0, .66, 0], neck: [0, .74, -.38], head: [0, .88, -.62], tail: [0, .72, .48], tail2: [0, .56, .68], F: [[.09, .6, -.32], [.09, .47, -.27], [.085, .24, -.31], [.085, .09, -.31]], H: [[.09, .62, .34], [.1, .46, .24], [.085, .27, .43], [.085, .1, .38]] }, bones = quadBones(q);
  const pr = [p('body', [0, .64, -.26], [0, .66, .1], .165, .14, c, o), p('body', [0, .66, .1], [0, .67, .36], .125, .13, c, o), p('body', [0, .75, -.3], [0, .74, .3], .09, .07, d, { k: .08 }), p('body', [0, .55, -.3], [0, .57, .05], .12, .09, l, o),
    p('neck', [0, .7, -.34], [0, .84, -.56], .165, .125, c, { k: .1 }), p('neck', [0, .64, -.42], [0, .76, -.58], .115, .09, l, { k: .08 }), p('neck', [0, .82, -.36], [0, .93, -.54], .08, .06, d, { k: .08 }),
    p('head', [0, .9, -.62], [0, .89, -.7], .088, .066, c, { k: .05 }), ...mir(s => p('head', [s * .058, .86, -.61], [s * .04, .85, -.69], .05, .036, l, { k: .04 })), p('head', [0, .878, -.72], [0, .85, -.92], .046, .027, d, { k: .04 }), p('head', [0, .838, -.72], [0, .826, -.9], .034, .021, l, { k: .015 }), p('head', [0, .862, -.945], [0, .858, -.95], .019, .017, '#0c0b0c', { k: .01 }), ...mir(s => [p('head', [s * .05, .965, -.6], [s * .064, 1.075, -.61], .034, .007, d, { k: .02 })]),
    p('tail', [0, .72, .46], [0, .6, .64], .045, .07, c, { k: .05 }), p('tail2', [0, .6, .64], [0, .42, .8], .072, .03, d, { k: .05 }),
    ...mir((s, S) => [p('F' + S + '0', [s * .09, .62, -.32], [s * .09, .48, -.27], .085, .055, c, { k: .07 }), p('F' + S + '1', [s * .09, .47, -.27], [s * .085, .25, -.31], .046, .03, c, { k: .03 }), p('F' + S + '2', [s * .085, .24, -.31], [s * .085, .1, -.31], .028, .026, l, { k: .02 }), p('F' + S + '3', [s * .085, .07, -.31], [s * .085, .035, -.36], .032, .032, l, { k: .02 }),
      p('H' + S + '0', [s * .085, .64, .34], [s * .1, .48, .25], .11, .075, c, { k: .07 }), p('H' + S + '1', [s * .1, .47, .25], [s * .085, .3, .42], .062, .032, c, { k: .04 }), p('H' + S + '2', [s * .085, .28, .43], [s * .085, .11, .385], .028, .025, l, { k: .02 }), p('H' + S + '3', [s * .085, .075, .38], [s * .085, .035, .335], .032, .032, l, { k: .02 })])];
  const parts = [skin(pr, bones, .0165)], r = rng(4), S = [], bi = n => bones.findIndex(b => b[0] === n);
  // bunda: rövid szőrpamacsok a felszínen
  const src = parts[0], sp = src.attributes.position, sn = src.attributes.normal, sc = src.attributes.color, si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
  for (let i = 0; i < 5200; i++) { const v = Math.floor(r() * sp.count), y = sp.getY(v), z = sp.getZ(v); if (y < .42 && z < .45 || z < -.66) continue; const n = [sn.getX(v), sn.getY(v), sn.getZ(v)], L = r.range(.035, .075) * (z < -.3 || z > .5 ? 1.35 : 1), b = [sp.getX(v), y, z], pts = [0, .5, 1].map(k => [b[0] + n[0] * L * (.45 * k - .1), b[1] + n[1] * L * .45 * k - L * .35 * k * k, b[2] + n[2] * L * .45 * k + L * k * .85]); const cc = new THREE.Color(sc.getX(v), sc.getY(v), sc.getZ(v)); S.push({ pts, w: .0042, c: cc, l: r.range(.82, 1.25), n, b: () => [si.getX(v), si.getY(v), sw.getX(v) / (sw.getX(v) + sw.getY(v))] }); }
  parts.push(hair(S)); const eyes = []; for (const s of [1, -1]) parts.push(rigid(new THREE.SphereGeometry(.0125, 8, 6).translate(s * .043, .912, -.728), bi('head'), alpha ? '#ff6020' : '#e8b030'));
  return { kind: 'wolf', bones, geo: mergeGeometries(parts), mat: FUR.wolf };
}
export function deerDef() {
  const c = '#6d4d36', l = '#c8b49a', d = '#3a281c', o = { k: .12 };
  const q = { body: [0, 1.0, 0], neck: [0, 1.12, -.48], head: [0, 1.55, -.74], tail: [0, 1.12, .56], tail2: [0, 1.02, .62], F: [[.12, .92, -.4], [.12, .74, -.35], [.11, .42, -.38], [.11, .15, -.38]], H: [[.12, .98, .4], [.13, .76, .28], [.11, .48, .52], [.11, .16, .46]] }, bones = quadBones(q);
  const pr = [p('body', [0, .99, -.32], [0, 1.0, .1], .215, .2, c, o), p('body', [0, 1.0, .1], [0, 1.03, .4], .195, .19, c, o), p('body', [0, .9, -.2], [0, .92, .2], .16, .15, l, o), p('body', [0, 1.05, .52], [0, 1.0, .54], .11, .1, l, { k: .05 }), p('neck', [0, 1.05, -.42], [0, 1.5, -.7], .165, .085, c, { k: .12, fx: .8 }), p('neck', [0, .98, -.5], [0, 1.25, -.62], .11, .08, d, { k: .08 }),
    p('head', [0, 1.57, -.75], [0, 1.53, -.84], .083, .068, c, { k: .05 }), p('head', [0, 1.53, -.86], [0, 1.47, -1.0], .056, .036, c, { k: .04 }), p('head', [0, 1.47, -1.01], [0, 1.465, -1.02], .034, .03, '#15100d', { k: .01 }), ...mir(s => p('head', [s * .07, 1.6, -.7], [s * .19, 1.66, -.68], .03, .012, c, { k: .02 })), p('tail', [0, 1.12, .55], [0, 1.0, .62], .04, .02, l, { k: .03 }),
    ...mir((s, S) => [p('F' + S + '0', [s * .11, .96, -.38], [s * .12, .75, -.35], .1, .062, c, { k: .08 }), p('F' + S + '1', [s * .12, .74, -.35], [s * .11, .43, -.38], .052, .032, c, { k: .03 }), p('F' + S + '2', [s * .11, .42, -.38], [s * .11, .16, -.38], .026, .024, d, { k: .02 }), p('F' + S + '3', [s * .11, .14, -.38], [s * .11, .035, -.42], .026, .034, d, { k: .02 }), p('H' + S + '0', [s * .1, 1.0, .4], [s * .13, .78, .29], .145, .09, c, { k: .08 }), p('H' + S + '1', [s * .13, .76, .29], [s * .11, .5, .51], .075, .036, c, { k: .04 }), p('H' + S + '2', [s * .11, .48, .52], [s * .11, .17, .465], .03, .025, d, { k: .02 }), p('H' + S + '3', [s * .11, .15, .46], [s * .11, .035, .42], .026, .034, d, { k: .02 })]),
    ...mir(s => { const P = [[.045, 1.64, -.73], [.16, 1.84, -.62], [.3, 2.02, -.66], [.3, 2.22, -.78]], T = [[P[0], [.1, 1.74, -.9]], [P[1], [.17, 1.98, -.84]], [P[2], [.42, 2.16, -.64]]], f = v => [v[0] * s, v[1], v[2]], a = '#b39a78'; return [...[0, 1, 2].map(i => p('head', f(P[i]), f(P[i + 1]), .022 - i * .004, .018 - i * .005, a, { k: .012 })), ...T.map(t => p('head', f(t[0]), f(t[1]), .015, .006, a, { k: .012 }))]; })];
  const hi = 2, parts = [skin(pr, bones, .0185)]; for (const s of [1, -1]) parts.push(rigid(new THREE.SphereGeometry(.016, 8, 6).translate(s * .066, 1.58, -.8), hi, '#080505')); return { kind: 'deer', bones, geo: mergeGeometries(parts), mat: FUR.horse };
}

const GA = { horse: { f: [1.55, 2.15], a: [.42, .62], b: .05 }, wolf: { f: [2.3, 2.9], a: [.5, .8], b: .035 }, deer: { f: [2, 2.6], a: [.45, .75], b: .09 } };
// speed: m/s, g: 0 = ügetés, 1 = vágta
export function gait(rig, dt, move, g, t, look = 0) {
  const c = GA[rig.kind], b = rig.b; rig.phase = (rig.phase + dt * TAU * lerp(c.f[0], c.f[1], g) * clamp(move * 1.2 + .001, 0, 1)) % (TAU * 64); const f = rig.phase, A = lerp(c.a[0], c.a[1], g) * clamp(move * 1.3);
  const ph = { FL: [0, 2.7], HR: [0, .9], FR: [Math.PI, 3.6], HL: [Math.PI, 0] };
  for (const k in ph) { const a = f + lerp(ph[k][0], ph[k][1], g), s = Math.sin(a), l = Math.pow(Math.max(0, Math.cos(a)), 1.2) * clamp(move * 2), j = i => b[k + i].rotation;
    if (k[0] === 'F') { j(0).x = s * A * .9 + .05 * move; j(1).x = l * .55 * (1 + g * .4); j(2).x = -l * 1.35 * (1 + g * .25); j(3).x = -l * .8 + Math.max(0, -s) * -.25 * move; }
    else { j(0).x = s * A * .85 + .06 * g * move; j(1).x = -l * .5; j(2).x = l * 1.0; j(3).x = -l * .75; } }
  const by = Math.abs(Math.sin(f)) * c.b * move * (1 - g) + Math.sin(f + 1) * c.b * 1.7 * g * move, idle = 1 - clamp(move * 3);
  b.body.position.y = b.body.userData.rest.y + by; b.body.rotation.x = Math.sin(f + 2.2) * .055 * g * move; b.body.rotation.z = Math.sin(f) * .018 * move;
  b.neck.rotation.x = Math.sin(f + 3.6) * .09 * lerp(.4, 1, g) * move - (rig.kind === 'wolf' ? .12 : .16) * g * move + idle * (.03 * Math.sin(t * .7 + rig.obj.id) - .04); b.neck.rotation.y = look * .5 + idle * .1 * Math.sin(t * .43 + rig.obj.id * 2);
  b.head.rotation.x = Math.sin(f + 4) * -.06 * move + idle * .07 * Math.sin(t * .9 + rig.obj.id); b.head.rotation.y = look * .5; 
  b.tail.rotation.x = (rig.kind === 'horse' ? .28 + .25 * g : .55 * move) * move + .06 * Math.sin(f * .5); b.tail.rotation.z = .12 * Math.sin(t * 1.7 + rig.obj.id) + .06 * Math.sin(f); b.tail2.rotation.x = .2 * move + .1 * Math.sin(f + 1) * move; b.tail2.rotation.z = .16 * Math.sin(t * 1.7 - .8 + rig.obj.id);
}

// ---------- emberek ----------
// o: coat, trim, pants, hat ('usanka'|'sapka'|'kendo'|'mikulas'), hatc, skirt, beard, scarf, sit
export function humanDef(o) {
  const sk = '#d99c7c', sit = o.sit, y = sit ? -.45 : 0, coat = o.coat, bones = [['hips', null, [0, .95 + y, 0]], ['chest', 'hips', [0, 1.15 + y, 0]], ['head', 'chest', [0, 1.52 + y, 0]], ['LA', 'chest', [.2, 1.4 + y, 0]], ['LB', 'LA', [.27, 1.13 + y, -.02]], ['RA', 'chest', [-.2, 1.4 + y, 0]], ['RB', 'RA', [-.27, 1.13 + y, -.02]]];
  const v = (a, b, c) => [a, b + y, c], pr = [p('chest', v(0, 1.12, 0), v(0, 1.33, 0), .175, .17, coat, { k: .08 }), p('chest', v(-.1, 1.4, 0), v(.1, 1.4, 0), .105, .105, coat, { k: .08 }), p('hips', v(0, .98, 0), v(0, 1.1, 0), .185, .17, coat, { k: .08 })];
  if (!sit) pr.push(p('hips', v(0, o.skirt ? .32 : .6, 0), v(0, .98, 0), o.skirt ? .27 : .23, .18, o.skirt || coat, { k: .05 }), p('hips', v(0, o.skirt ? .2 : .56, 0), v(0, o.skirt ? .24 : .6, 0), o.skirt ? .285 : .24, o.skirt ? .28 : .235, o.trim, { k: .01 }), ...mir(s => [p('hips', [s * .1, .1, 0], [s * .1, .6, 0], .075, .09, o.pants, { k: .02 }), p('hips', [s * .1, .07, 0], [s * .11, .06, -.13], .07, .06, '#2a1a12', { k: .02 }), p('hips', [s * .1, .1, 0], [s * .1, .3, 0], .078, .082, '#2a1a12', { k: .01 })]));
  else pr.push(...mir(s => [p('hips', v(s * .1, .95, 0), v(s * .14, .93, -.45), .115, .09, o.pants, { k: .05 }), p('hips', v(s * .14, .93, -.45), v(s * .14, .55, -.52), .088, .07, '#2a1a12', { k: .03 }), p('hips', v(s * .14, .52, -.52), v(s * .14, .5, -.64), .07, .06, '#2a1a12', { k: .03 })]));
  pr.push(...mir((s, S) => [p(S + 'A', v(s * .19, 1.4, 0), v(s * .27, 1.14, -.02), .088, .072, coat, { k: .05 }), p(S + 'B', v(s * .27, 1.13, -.02), v(s * .28, .92, -.06), .07, .062, coat, { k: .02 }), p(S + 'B', v(s * .28, .91, -.06), v(s * .28, .89, -.065), .068, .066, o.trim, { k: .01 }), p(S + 'B', v(s * .28, .85, -.07), v(s * .28, .8, -.08), .05, .046, o.glove || '#3a2114', { k: .01 })]),
    p('chest', v(0, 1.47, -.01), v(0, 1.52, 0), .098, .075, o.scarf, { k: .02 }), p('chest', v(.05, 1.44, -.12), v(.07, 1.2, -.175), .04, .045, o.scarf, { k: .02 }),
    p('head', v(0, 1.66, 0), v(0, 1.62, -.02), .108, .098, sk, { k: .03 }), p('head', v(0, 1.57, -.04), v(0, 1.565, -.05), .062, .058, sk, { k: .04 }), p('head', v(0, 1.645, -.115), v(0, 1.62, -.135), .015, .02, '#d98a6c', { k: .02 }), ...mir(s => [p('head', v(s * .055, 1.61, -.085), v(s * .05, 1.612, -.09), .026, .024, '#d8755c', { k: .03 }), p('head', v(s * .105, 1.64, 0), v(s * .108, 1.65, 0), .022, .02, sk, { k: .01 })]));
  if (o.beard) pr.push(p('head', v(0, 1.57, -.07), v(0, 1.46, -.12), .066, .035, o.beard, { k: .03 }), ...mir(s => [p('head', v(s * .015, 1.6, -.122), v(s * .06, 1.585, -.095), .017, .012, o.beard, { k: .015 }), p('head', v(s * .08, 1.63, -.03), v(s * .06, 1.55, -.05), .032, .035, o.beard, { k: .02 })])); else pr.push(p('head', v(-.022, 1.578, -.106), v(.022, 1.578, -.106), .009, .009, '#a8403a', { k: .005 }));
  const h = o.hatc; if (o.hat === 'kendo') pr.push(p('head', v(0, 1.685, .03), v(0, 1.62, .04), .117, .117, h, { k: .03 }), ...mir(s => p('head', v(s * .1, 1.66, -.01), v(s * .04, 1.51, -.05), .038, .034, h, { k: .03 })), p('head', v(0, 1.5, -.07), v(0, 1.48, -.09), .034, .026, h, { k: .02 }), p('head', v(0, 1.56, .11), v(0, 1.42, .16), .07, .02, h, { k: .04 }));
  else if (o.hat === 'usanka') pr.push(p('head', v(0, 1.74, .0), v(0, 1.79, .01), .122, .1, h, { k: .03 }), p('head', v(-.07, 1.735, -.07), v(.07, 1.735, -.07), .05, .05, o.fur || '#5a4030', { k: .03 }), ...mir(s => p('head', v(s * .115, 1.71, .01), v(s * .11, 1.6, .01), .045, .035, o.fur || '#5a4030', { k: .03 })), p('head', v(-.07, 1.66, .09), v(.07, 1.66, .09), .06, .06, o.fur || '#5a4030', { k: .03 }));
  else pr.push(p('head', v(0, 1.72, .01), v(0, 1.8, .02), .118, .07, h, { k: .02 }), p('head', v(0, 1.8, .02), v(...(o.hat === 'mikulas' ? [.12, 1.84, .1] : [0, 1.84, .02])), .07, o.hat === 'mikulas' ? .02 : .05, h, { k: .03 }), p('head', v(...(o.hat === 'mikulas' ? [.15, 1.8, .13] : [0, 1.9, .02])), v(...(o.hat === 'mikulas' ? [.151, 1.8, .13] : [0, 1.901, .02])), .042, .042, '#efe9e0', { k: .01 }), ...[...Array(8)].map((_, i) => { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU; return p('head', v(Math.sin(a) * .095, 1.705, Math.cos(a) * .095), v(Math.sin(b) * .095, 1.705, Math.cos(b) * .095), .03, .03, o.hat === 'mikulas' ? '#efe9e0' : h, { k: .01 }); }));
  if (o.hat !== 'usanka' && !o.beard) pr.push(p('head', v(0, 1.7, .05), v(0, 1.6, .07), .1, .08, o.hair || '#4a2d1a', { k: .01 }));
  const parts = [skin(pr, bones, .0195)]; for (const s of [1, -1]) { parts.push(rigid(new THREE.SphereGeometry(.0125, 8, 6).translate(s * .037, 1.652 + y, -.107), 2, '#120c0a')); parts.push(rigid(place(new THREE.BoxGeometry(.036, .007, .012), s * .038, 1.678 + y, -.111, 0, 0, 0), 2, o.beard || o.hair || '#4a2d1a')); }
  if (!o.skirt) { const b = o.belt || '#2a1710', body = pr.filter(q => q.bone === 'hips' || q.bone === 'chest'); parts.push(strap(body, 0, [0, 1.05 + y, 0], [0, 0, 1], [1, 0, 0], .025, b)); for (let i = 0; i < 3; i++) parts.push(rigid(new THREE.SphereGeometry(.014, 8, 6).translate(0, 1.14 + i * .09 + y, -.176), 1, '#d2a24a')); }
  return { kind: 'human', bones, geo: mergeGeometries(parts), mat: FUR.cloth };
}
// mód: 'idle' | 'wave' | 'cheer' | 'hold'
export function pose(rig, mode, t) {
  const b = rig.b, i = rig.obj.id * 1.7, w = Math.sin(t * 1.3 + i); b.chest.rotation.z = w * .02; b.chest.rotation.x = Math.sin(t * 1.9 + i) * .012; b.head.rotation.y = Math.sin(t * .5 + i) * .22; b.head.rotation.x = Math.sin(t * .8 + i) * .05;
  let ra = [0, -.12 + w * .02], rb = [.2, 0], la = [0, .12 - w * .02], lb = [.2, 0], jump = 0;
  if (mode === 'wave') { ra = [.3, -2.45 + Math.sin(t * 7 + i) * .1]; rb = [0, Math.sin(t * 7 + i) * .4 - .2]; }
  if (mode === 'cheer') { const s = Math.sin(t * 9 + i) * .15; ra = [.4, -2.6 + s]; la = [.4, 2.6 - s]; rb = lb = [.2, 0]; jump = Math.abs(Math.sin(t * 6 + i)) * .14; }
  if (mode === 'hold') { ra = [.55, .12]; la = [.55, -.12]; rb = [1.05, .35]; lb = [1.05, -.35]; }
  if (mode === 'throw') { ra = [2.2, -.3]; rb = [.6, 0]; la = [.9, .1]; lb = [.5, 0]; }
  if (mode === 'drive') { ra = [.75, .1]; la = [.75, -.1]; rb = [.75, .25]; lb = [.75, -.25]; b.head.rotation.y *= .4; }
  const k = .25, m = (r, v) => { r.x += (v[0] - r.x) * k; r.z += (v[1] - r.z) * k; }; m(b.RA.rotation, ra); m(b.RB.rotation, rb); m(b.LA.rotation, la); m(b.LB.rotation, lb); b.hips.position.y = b.hips.userData.rest.y + jump;
}
export const PEOPLE = [
  { coat: '#5b2f22', trim: '#d8cbb5', pants: '#2c2b33', scarf: '#9c1f22', hat: 'usanka', hatc: '#4a3123', beard: '#8d8478' },
  { coat: '#1f3b57', trim: '#e6ded0', skirt: '#7a1c25', pants: '#333', scarf: '#d8cdb4', hat: 'kendo', hatc: '#a8232c' },
  { coat: '#2f4a33', trim: '#c9b896', pants: '#3a2c22', scarf: '#c99a34', hat: 'sapka', hatc: '#8c2424', beard: '#3b2417' },
  { coat: '#74222a', trim: '#efe7d9', skirt: '#2c3f33', pants: '#333', scarf: '#e4dccb', hat: 'sapka', hatc: '#e0d6c4', hair: '#8a4f22' },
  { coat: '#6d5a40', trim: '#e6ded0', skirt: '#3a3155', pants: '#333', scarf: '#6b2a48', hat: 'kendo', hatc: '#e2d8c6', hair: '#aaa' },
  { coat: '#a8201f', trim: '#f0ebe2', pants: '#7a1717', scarf: '#f0ebe2', hat: 'mikulas', hatc: '#a8201f', beard: '#f1eee8' },
];
