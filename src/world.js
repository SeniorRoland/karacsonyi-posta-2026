// Falvak, címzettek, pihenők, akadályok
import * as THREE from 'three';
import { Kit, house, church, lampPost, fence, sign, stall, campfire, bulbs, box, cyl, ball, bark, place, snowCap } from './build.js';
import { M, std, patch } from './materials.js';
import { Rig, pose, humanDef, PEOPLE } from './creature.js';
import { christmasTree } from './trees.js';
import { VILLAGES, HUT, CABINS, RESTS, WOLVES, LAKE, LENGTH, roadX, roadY, roadYaw, heightU, villageMask, hutMask, lakeMask, mountainMask, pos } from './track.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, TAU, noise, clamp } from './util.js';
const ico = d => { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = mergeVertices(g, 1e-4), p = m.attributes.position, u = []; for (let i = 0; i < p.count; i++) u.push(p.getX(i) + p.getY(i) * .6, p.getZ(i) + p.getY(i) * .6); m.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.computeVertexNormals(); return m; };

const LETTERS = [
  ['Piroska néni', 'Az unokám írt! Még a rajzát is beletette…'], ['Bálint, a kovács', 'Köszönöm! A patkókat ingyen megnézem tavasszal.'], ['Kis Zsófi', 'A Jézuska válaszolt nekem! Tényleg válaszolt!'], ['Márton bácsi', 'Harminc éve nem kaptam karácsonyi lapot.'],
  ['Vendel, a favágó', 'Ide, az erdő közepére is eljutottál? Isten áldjon!'],
  ['Erzsi mama', 'A fiam hazajön szentestére! Hallod? Hazajön!'], ['Gergő', 'Szánkót kapok! Pont olyat, mint a tiéd!'], ['A tanító úr', 'A régi tanítványaim… mind aláírták.'], ['Julis', 'Igent mondott. Azt írja, hogy igen!'],
  ['Ágoston, a vadász', 'Vigyázz odafönt, farkasok járnak a hágón.'], ['A hágó őre', 'Hetek óta te vagy az első vándor idefönt.'],
  ['Rozi néni', 'Várj, ezt a kalácsot tedd el az útra!'], ['Ambrus, a méhész', 'A húgom üzent a városból. Hála neked!'], ['Luca és Peti', 'Gyertek gyorsan, itt a levél! Itt a levél!'], ['Az özvegy molnárné', 'Az ő kézírása… Egy régi levél, végre megjött.'],
  ['A toronyőr', 'Ma este érted is megkondítom a harangot.'], ['Katica', 'A nővérem kisbabája megszületett!'], ['Benedek apó', 'Olvasd fel, fiam, gyenge már a szemem.'], ['Az asztalos', 'Megrendelés? Nem… jókívánság. Még szebb!'],
  ['Matild, a révész lánya', 'A befagyott tavon át jöttél? Te aztán bátor vagy!'],
  ['Anna', 'Itthon van! Az édesapám ma este itthon lesz!'], ['A pék', 'Friss cipó a postásnak, amíg csak él!'], ['Dorka és Marci', 'Boldog karácsonyt, postás bácsi!'], ['Öreg Mihály', 'Tudtam, hogy ideérsz. A szán csengőjét már messziről hallottam.'],
];

export class World {
  constructor(scene, forest) {
    this.scene = scene; this.forest = forest; this.groups = []; this.lamps = []; this.smoke = []; this.people = []; this.recipients = []; this.fires = []; this.obstacles = []; this.trees = [];
  }
  // lépésenként épít, hogy közben a töltőképernyő frissülhessen
  *build() {
    this.defs = []; for (const p of PEOPLE) { this.defs.push(humanDef(p)); yield this.defs.length * .05; } let n = 0; const next = () => LETTERS[n++];
    for (const [i, v] of VILLAGES.entries()) { if (i === 1) this.cabin(CABINS[0], next()); if (i === 2) { this.cabin(CABINS[1], next(), true); } if (i === 2) this.hut(next(), n); if (i === 4) this.cabin(CABINS[2], next()); this.village(v, i, next); yield .3 + (i + 1) * .12; }
    this.recipients.sort((a, b) => a.s - b.s); this.makeObstacles();
  }
  begin(s) { const k = new Kit(), O = new THREE.Vector3(roadX(s), roadY(s), -s); k.O = O; return k; }
  set(k, s, u, ry = 0) { const x = roadX(s) + u; let y = heightU(u, s); k.at(x - k.O.x, y - k.O.y, -s - k.O.z, ry); return y; }
  end(k, s, extra = [], range = 1150) {
    const g = k.group(); g.position.copy(k.O); extra.forEach(e => { e.position.sub(k.O); g.add(e); });
    const lamps = k.lamps.map(l => l.add(k.O)); this.lamps.push(...lamps); this.smoke.push(...k.smoke.map(q => q.add(k.O)));
    // fényfoltok a havon
    const P = [], U = [], I = []; for (const l of lamps) { const b = P.length / 3, R = 5.2, N = 6; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = l.x + (i / N - .5) * 2 * R, z = l.z + (j / N - .5) * 2 * R; P.push(x - k.O.x, heightU(x - roadX(-z), -z) + .05 - k.O.y, z - k.O.z); U.push(i / N, j / N); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = b + j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); dg.setIndex(I); this.poolMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: this.pool = { k: { value: 1 } }, vertexShader: 'varying vec2 v; varying float d; void main(){ v=uv-.5; vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec2 v; varying float d; uniform float k; void main(){ float r=length(v)*2.; float a=pow(max(0.,1.-r),2.); gl_FragColor=vec4(vec3(1.,.5,.17)*a*k*exp(-d*.004),1.); }' });
    const dm = new THREE.Mesh(dg, this.poolMat); dm.renderOrder = 1; g.add(dm); this.scene.add(g); this.groups.push({ g, s, range });
  }
  person(i, s, u, face, scale = 1, mode = 'idle') { const r = new Rig(this.defs[i % this.defs.length]); pos(s, u, r.obj.position); r.obj.rotation.y = face; r.obj.scale.setScalar(scale); this.scene.add(r.obj); const p = { rig: r, s, u, mode, face }; this.people.push(p); return p; }
  recipient(s, side, info) {
    const kid = /Zsófi|Gergő|Luca|Dorka|Katica/.test(info[0]), i = this.recipients.length, man = /bácsi|kovács|favágó|úr|vadász|őre|méhész|toronyőr|apó|asztalos|pék|Mihály/.test(info[0]); const d = kid ? (i % 2 ? 3 : 1) : man ? [0, 2][i % 2] : [1, 3, 4][i % 3];
    const u = side * 7.7, p = this.person(d, s, u, roadYaw(s) + side * Math.PI / 2 * .8, kid ? .72 : 1, 'wave');
    if (/Luca|Dorka/.test(info[0])) this.person(1 + i % 2, s + 1, u + side * .3, roadYaw(s) + side * 1.2, .64, 'wave');
    const g = new THREE.Group(); pos(s, u, g.position); const beam = new THREE.Mesh(new THREE.CylinderGeometry(.55, .75, 7, 20, 1, true).translate(0, 3.5, 0), World.beam ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float h; varying float f; void main(){ h=position.y/7.; vec3 n=normalize(normalMatrix*normal); f=abs(n.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; varying float f; void main(){ float a=pow(1.-h,1.6)*f*f*.42; gl_FragColor=vec4(vec3(1.,.68,.28)*a,1.); }' }));
    const env = envelope(1.25); env.position.y = 3.0 * (kid ? .85 : 1); g.add(beam, env); this.scene.add(g); this.recipients.push({ s, side, u, p, g, env, name: info[0], text: info[1], done: false, passed: false });
  }
  cabin([s, side], info) { const r = rng(s), k = this.begin(s); this.set(k, s, side * 19, roadYaw(s) - side * Math.PI / 2); house(k, r, { log: true, w: 6.2, d: 7 }); this.set(k, s - 7, side * 7.6); lampPost(k, 0, 0, 0); const f = []; for (let i = 0; i < 9; i++) { const q = s + 5 + i * 2.2, u = side * 9.4; f.push([roadX(q) + u - k.O.x, heightU(u, q) - k.O.y, -q - k.O.z]); } k.at(0, 0, 0); fence(k, f); this.end(k, s, [], 600); this.recipient(s, side, info); }
  hut(info) { const s = HUT.s, r = rng(5), k = this.begin(s); this.set(k, s + 3, 25, roadYaw(s) - Math.PI / 2); house(k, r, { w: 10, d: 11, h: 3.4, log: true }); this.set(k, s - 14, 8); lampPost(k, 0, 0, 0); this.set(k, s + 26, 8); lampPost(k, 0, 0, 0); this.restStop(k, RESTS[1]); this.end(k, s, [], 900); this.recipient(s - 24, 1, info); }
  restStop(k, q) {
    const f = roadYaw(q.s) - q.side * Math.PI / 2; this.set(k, q.s, q.side * 10.6, f); stall(k, rng(q.s)); this.set(k, q.s + 7, q.side * 9.8); campfire(k, 0, 0, 0); const fp = pos(q.s + 7, q.side * 9.8, new THREE.Vector3()); this.fires.push(fp);
    const sg = sign('FORRALT BOR', 3.8, .8, 'és mézes sütemény'); pos(q.s, q.side * 9.2, sg.position); sg.position.y += 3.55; sg.rotation.y = f; this.scene.add(sg);
    q.people = [this.person(1, q.s - .7, q.side * 10.9, f + Math.PI, 1, 'hold'), this.person(2, q.s + .9, q.side * 10.8, f + Math.PI, 1, 'idle'), this.person(3, q.s + 5.2, q.side * 9.3, f + Math.PI, .7), this.person(0, q.s + 8.7, q.side * 10.4, f + 1.7)];
  }
  village(v, idx, next) {
    const r = rng(idx * 17 + 3), k = this.begin(v.s), ex = [], E = v.final ? 60 : 95;
    for (const side of [-1, 1]) for (let q = -92; q <= E; q += r.range(15.5, 19)) {
      const s = v.s + q, u = side * r.range(18.5, 21); if (q > -12 && q < 12 && side === -1) continue; if (RESTS.some(R => R.side === side && Math.abs(R.s - s) < 15)) continue;
      this.set(k, s, u, roadYaw(s) - side * Math.PI / 2 + r.range(-.12, .12)); house(k, r);
      if (r() < .75) { const s2 = s + r.range(5, 11), u2 = side * r.range(37, 47); this.set(k, s2, u2, roadYaw(s) - side * Math.PI / 2 + r.range(-.7, .7)); house(k, r); }
      const f = []; for (let i = 0; i < 5; i++) { const a = s + 5 + i * 1.7, w = side * 11.5; f.push([roadX(a) + w - k.O.x, heightU(w, a) - k.O.y, -a - k.O.z]); } k.at(0, 0, 0); if (r() < .7) fence(k, f);
      if (r() < .4) this.snowman(k, s - 5, side * 11, r, roadYaw(s) - side * Math.PI / 2);
    }
    // főtér: templom + fenyő
    if (!v.final) { this.set(k, v.s + 3, -32, roadYaw(v.s) + Math.PI / 2); if (idx !== 1) church(k, r); else house(k, r, { w: 9, d: 10, h: 4 }); const t = christmasTree(this.forest, 8.5, idx); pos(v.s - 4, -12.5, t.position); ex.push(t); const l = t.position.clone(); l.y += 2; l.x += 1.5; k.lamps.push(l.sub(k.O)); }
    else { const s = LENGTH + 36; const t = christmasTree(this.forest, 21, 9); pos(s, 0, t.position); this.finalTree = t.position.clone(); ex.push(t); this.set(k, s + 8, 31, roadYaw(s) - Math.PI / 2); church(k, r); for (const a of [-1, 1]) for (const q of [-13, 0, 13]) { this.set(k, s + q, a * 12); lampPost(k, 0, 0, 0); } for (let i = 0; i < 5; i++) { this.set(k, s + 34, -34 + i * 15, roadYaw(s) + r.range(-.2, .2)); house(k, r); } for (let q = 0; q < 3; q++) { this.set(k, s - 12 + q * 16, -24, roadYaw(s) + Math.PI / 2); house(k, r); }
      this.crowd = []; for (let i = 0; i < 16; i++) { const a = -.95 + i / 15 * 1.9, R = 10.5 + (i % 2) * 1.2, ps = s - Math.cos(a) * R, u = Math.sin(a) * R + roadX(s) - roadX(ps); this.crowd.push(this.person(i % 6, ps, u, roadYaw(s) + Math.PI - a * .3 , i % 4 === 1 ? .68 : 1, 'wave')); } }
    // lámpák, füzérek
    k.at(0, 0, 0); for (let q = -88; q <= E; q += 22) for (const side of [-1, 1]) { const s = v.s + q + side * 4, u = side * 7.4; if (RESTS.some(R => R.side === side && Math.abs(R.s - s) < 8)) continue; lampPost(k, roadX(s) + u - k.O.x, heightU(u, s) - k.O.y, -s - k.O.z); }
    for (let q = -66; q <= E; q += 44) { const s = v.s + q + 9, P = [-1, 1].map(a => [roadX(s) + a * 7.9 - k.O.x, heightU(a * 7.9, s) - k.O.y + 6.6, -s - k.O.z]); for (const c of P) { k.add('darkwood', cyl(.07, .1, 6.8, c[0], c[1] - 3.4, c[2])); k.add('snow', ball(.12, c[0], c[1] + .02, c[2], 7)); } bulbs(k, P[0], P[1], 1.0, 26, undefined, .065); }
    // kapu a falu nevével
    const gs = v.s - 112, P = [-1, 1].map(a => [roadX(gs) + a * 6.9 - k.O.x, heightU(a * 6.9, gs) - k.O.y, -gs - k.O.z]); for (const c of P) { k.add('logs', cyl(.17, .21, 7, c[0], c[1] + 3, c[2])); k.add('snow', place(new THREE.SphereGeometry(.26, 8, 6).scale(1, .6, 1), c[0], c[1] + 6.55, c[2])); } k.add('logs', cyl(.13, .13, 14, 0 + (P[0][0] + P[1][0]) / 2, P[0][1] / 2 + P[1][1] / 2 + 6.1, P[0][2], 0, Math.PI / 2)); k.add('snow', place(new THREE.CylinderGeometry(.13, .13, 13.6, 7), (P[0][0] + P[1][0]) / 2, P[0][1] / 2 + P[1][1] / 2 + 6.22, P[0][2], 0, 0, Math.PI / 2)); bulbs(k, [P[0][0], P[0][1] + 5.9, P[0][2] + .2], [P[1][0], P[1][1] + 5.9, P[1][2] + .2], .35, 40);
    const sg = sign(v.name, 5.4, 1.05); sg.position.set(roadX(gs), roadY(gs) + 6.75, -gs + .05); ex.push(sg);
    if (v.rest) this.restStop(k, RESTS.find(R => R.name === v.name)); this.end(k, v.s, ex);
    const Q = v.final ? [-70, -38, -8, 22] : [-72, -30, 14, 52]; Q.forEach((q, i) => this.recipient(v.s + q, (i + idx) % 2 ? 1 : -1, next()));
    for (let i = 0; i < 5; i++) { const side = r() < .5 ? -1 : 1, s = v.s + r.range(-80, 50), kid = r() < .4; this.person(Math.floor(r() * 5), s, side * r.range(9, 10.5), roadYaw(s) + side * 1.5 + r.range(-1, 1), kid ? .68 : 1, r() < .4 ? 'wave' : 'idle'); }
  }
  snowman(k, s, u, r, ry) { this.set(k, s, u, ry); for (const [y, R] of [[.45, .55], [1.18, .4], [1.72, .27]]) k.add('snow', ball(R, 0, y, 0, 16)); k.add('cloth', place(new THREE.ConeGeometry(.045, .32, 7), 0, 1.72, .38, Math.PI / 2), 0xd9641a); for (const [x, y] of [[-.09, 1.8], [.09, 1.8], [0, 1.35], [0, 1.18], [0, 1.0]]) k.add('iron', ball(.03, x, y, y > 1.5 ? .25 : .39, 6)); k.add('iron', cyl(.26, .26, .03, 0, 1.94, 0)); k.add('iron', cyl(.17, .18, .28, 0, 2.08, 0)); k.add('red', place(new THREE.TorusGeometry(.25, .06, 6, 16), 0, 1.5, 0, Math.PI / 2)); for (const a of [-1, 1]) k.add('darkwood', cyl(.015, .025, .9, a * .7, 1.35, 0, 0, a * -1.0, 5)); }

  // ---------- akadályok ----------
  makeObstacles() {
    const r = rng(2024), rockMat = std({ vertexColors: true, roughness: .9, map: M.plasterTex });
    const rock = seed => { const g = ico(9), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + .3 * noise(x * 1.3 + seed, y * 1.3 + z) + .13 * noise(x * 3 + z * 2, y * 3 + seed) + .05 * noise(x * 8, z * 8 + y * 5); p.setXYZ(i, x * n, y * n * .78, z * n); } g.computeVertexNormals(); const q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = clamp((q.getY(i) - .35 + .35 * noise(p.getX(i) * 3, p.getZ(i) * 3)) * 5); c.push(.16 + .74 * s, .155 + .79 * s, .15 + .86 * s); if (s > .5) p.setY(i, p.getY(i) + .06 * s); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return new THREE.Mesh(g, rockMat); };
    const kit = f => { const k = new Kit(); k.at(0, 0, 0); f(k); return k.group(); };
    const T = this.tmpl = {
      rock: [1, 2, 3].map(rock),
      log: [0, 1].map(v => kit(k => { const L = 4.6; k.add('logs', bark(.3, L).rotateZ(Math.PI / 2).translate(0, .3, 0)); for (const s of [-1, 1]) k.add('wood', place(new THREE.CircleGeometry(.29, 14), s * L / 2 * 1.002, .3, 0, 0, s * Math.PI / 2)); for (let i = 0; i < 5; i++) k.add('logs', cyl(.03, .06, .9, -1.8 + i * .85, .62, (i % 2 - .5) * .5, (i % 2 - .5) * 1.6, .5 - i * .2, 6)); k.add('snow', snowCap(L, .5, () => .56, .16, v + 3, 20, 8)); k.add('snow', new THREE.SphereGeometry(1, 12, 6).scale(2.3, .16, .55)); })),
      stump: [kit(k => { k.add('logs', bark(.42, .8).translate(0, .3, 0)); for (let i = 0; i < 5; i++) k.add('logs', cyl(.05, .15, .8, Math.cos(i * 1.26) * .48, .08, Math.sin(i * 1.26) * .48, Math.sin(i * 1.26) * 1.2, -Math.cos(i * 1.26) * 1.2, 6)); k.add('snow', new THREE.SphereGeometry(1, 14, 8).scale(.46, .2, .46).translate(0, .7, 0)); })],
      cart: [kit(k => { k.add('wood', box(2.3, .1, 1.3, 0, .62, 0, .0, 0, .16)); for (const z of [-.66, .66]) k.add('wood', box(2.3, .4, .06, 0, .85, z, 0, 0, .16)); for (const [x, z, a] of [[-.7, .78, 0], [-.7, -.78, 0], [.9, -.78, 0], [1.3, 1.2, 1.35]]) { const w = new THREE.TorusGeometry(.42, .05, 7, 24); w.rotateX(a); k.add('darkwood', w.translate(x, a ? .12 : .44, z)); for (let i = 0; i < 4; i++) { const q = box(.04, .8, .04); q.rotateZ(i * Math.PI / 4); q.rotateX(a); k.add('darkwood', q.translate(x, a ? .12 : .44, z)); } } k.add('snow', new THREE.SphereGeometry(1, 14, 8).scale(1.05, .34, .58).translate(0, .8, 0)); })],
      drift: [kit(k => { const g = new THREE.SphereGeometry(1, 26, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + .22 * noise(p.getX(i) * 2, p.getZ(i) * 2 + p.getY(i)); p.setXYZ(i, p.getX(i) * 1.7 * n, p.getY(i) * .75 * n, p.getZ(i) * 1.1 * n); } g.computeVertexNormals(); k.add('snow', g); })],
      ball: [kit(k => { const g = ico(8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + .1 * noise(p.getX(i) * 3, p.getY(i) * 3 + p.getZ(i) * 2); p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n); } g.computeVertexNormals(); k.add('snow', g); })],
    };
    for (const a of Object.values(T)) a.forEach(m => m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }));
    const W = { rock: 1.0, log: 2.3, stump: .65, cart: 1.4, drift: 1.6, ball: 1.4 };
    let s = 150; while (s < 6880) {
      const dif = s / 7000; s += r.range(30, 62) * (1.15 - dif * .45); if (villageMask(s) > .05 || hutMask(s) > .1 || RESTS.some(q => Math.abs(q.s - s) < 60) || WOLVES.some(w => s > w.s - 10 && s < w.s + 60)) continue;
      const lake = lakeMask(s) > .3, kinds = lake ? ['drift', 'rock'] : mountainMask(s) > .5 ? ['rock', 'rock', 'drift', 'log'] : ['log', 'stump', 'rock', 'cart', 'drift'], n = r() < .25 + dif * .4 ? 2 : 1, used = [];
      for (let i = 0; i < n; i++) { const kind = r.pick(kinds), w = W[kind]; let u = r.range(-4.4, 4.4); if (kind === 'log') u = (r() < .5 ? -1 : 1) * r.range(2.2, 3.6); if (used.some(q => Math.abs(q.u - u) < q.w + w + 3.2)) continue; used.push({ u, w }); this.addObstacle(kind, s + i * 3, u, w, r); }
    }
    for (const q of [2930, 3080, 3230, 3330, 3690, 3830, 3990, 4080]) { const o = this.addObstacle('ball', q, 30, 1.45, r); o.roll = true; o.m.visible = false; o.m.scale.setScalar(1.45); }
    this.deerAt = [610, 1880, 3150, 4480, 5760, 6660].map(q => ({ s: q, done: false }));
  }
  addObstacle(kind, s, u, w, r) { const m = r.pick(this.tmpl[kind]).clone(), sc = kind === 'rock' ? r.range(.8, 1.2) : 1; pos(s, u, m.position); m.scale.setScalar(sc); m.rotation.y = roadYaw(s) + (kind === 'log' ? r.range(-.25, .25) : r() * 6); this.scene.add(m); const o = { kind, s, u, w: w * sc, m, hit: false, home: [s, u, m.rotation.y] }; this.obstacles.push(o); return o; }
  resetFrom(s) { for (const o of this.obstacles) if (o.home[0] >= s) { [o.s, o.u] = o.home; o.hit = false; o.v = null; o.active = false; pos(o.s, o.u, o.m.position); o.m.rotation.set(0, o.home[2], 0); } for (const d of this.deerAt) if (d.s >= s) d.done = false; for (const q of this.recipients) if (q.s >= s && !q.done) q.passed = false; }

  update(s, t, dt, fx, glow) {
    if (this.pool) this.pool.k.value = .16 * glow * glow;
    for (const g of this.groups) g.g.visible = Math.abs(g.s - s) < g.range && s - g.s < 330;
    for (const o of this.obstacles) if (!o.roll) o.m.visible = o.s - s < 620 && s - o.s < 40;
    for (const p of this.people) { const d = p.s - s, v = d < 130 && d > -25; p.rig.obj.visible = v; if (v && d < 100) pose(p.rig, p.mode, t); }
    for (const q of this.recipients) { const v = !q.done && !q.passed && q.s - s < 420; q.g.visible = v; if (v) { q.env.rotation.y = t * 1.6; q.env.position.y = 3 + Math.sin(t * 2.2) * .13; } }
    this.st = (this.st || 0) + dt; if (this.st > .22) { this.st = 0; for (const c of this.smoke) { const d = -c.z - s; if (d < 230 && d > -30) fx.puff.emit(c.x, c.y, c.z, .35 + Math.random() * .3, .9 + Math.random() * .4, .1, 6.5, .5, 4.4, fx.smokeC.r, fx.smokeC.g, fx.smokeC.b, .34, 0, .12); } }
    for (const f of this.fires) { const d = -f.z - s; if (d < 130 && d > -30) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) fx.glow.emit(f.x + (Math.random() - .5) * .35, f.y + .2, f.z + (Math.random() - .5) * .35, (Math.random() - .5) * .3, 1.3 + Math.random(), 0, .65, .55, .08, 2.6, .85, .16, .8); if (Math.random() < dt * 6) fx.glow.emit(f.x, f.y + .6, f.z, (Math.random() - .5) * .8, 1.8, (Math.random() - .5) * .8, 1.6, .045, .02, 5, 2, .4, 1, -.3); } }
  }
}
export function envelope(sc = 1) {
  const k = new Kit(); k.at(0, 0, 0); k.add('cloth', new THREE.BoxGeometry(.46, .3, .025), 0xfff4dc); for (const z of [1, -1]) { const t = new THREE.Shape([new THREE.Vector2(-.22, .145), new THREE.Vector2(0, -.02), new THREE.Vector2(.22, .145)]); k.add('cloth', new THREE.ExtrudeGeometry(t, { depth: .006, bevelEnabled: false }).translate(0, 0, z > 0 ? .013 : -.02), 0xe2cda2); k.add('red', cyl(.036, .036, .012, 0, -.02, z * .022, Math.PI / 2, 0, 14)); }
  const g = k.group(); g.scale.setScalar(sc); return g;
}
