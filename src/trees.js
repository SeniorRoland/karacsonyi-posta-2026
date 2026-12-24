import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, tex, patch, std, U, M } from './materials.js';
import { rng, TAU, clamp, lerp } from './util.js';

const VAR = 4, MAXN = 420;
function branchTexture() {
  const r = rng(3);
  return canvas(1024, 1024, (g) => {
    g.lineCap = 'round';
    const prof = t => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * .92 + .06), .62)), .8);
    const twigs = [];
    for (let i = 0; i < 46; i++) { const t = i / 46, y = 890 - t * 850; for (const s of [-1, 1]) { const len = prof(t) * 430 * r.range(.72, 1.05), a = r.range(.62, .86); twigs.push({ x: 512, y, s, len, a, t }); } }
    twigs.push({ x: 512, y: 890, s: 0, len: 865, a: 0, t: 0 });
    const line = (tw, fn, step) => { for (let d = 0; d < tw.len; d += step) { const k = d / tw.len, a = tw.a - k * .25; fn(tw.x + tw.s * Math.sin(a) * d, tw.y - Math.cos(a) * d, tw.s * a, k); } };
    for (const pass of [0, 1]) for (const tw of twigs) {
      g.strokeStyle = '#3a2a1c'; g.lineWidth = tw.s ? 3 : 9; g.beginPath(); line(tw, (x, y) => g.lineTo(x, y), 12); g.stroke();
      line(tw, (x, y, a, k) => { for (const q of [-1, 1]) { const L = r.range(17, 31) * (1 - k * .35), an = a + q * r.range(.45, .95), v = r.range(.65, 1.25) * (pass ? 1.12 : .7); g.strokeStyle = `rgb(${30 * v | 0},${62 * v | 0},${38 * v | 0})`; g.lineWidth = r.range(2.2, 3.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(an) * L, y - Math.cos(an) * L); g.stroke(); } }, pass ? 5 : 4);
    }
    // hó az ágakon
    for (const tw of twigs) { const dens = r.range(.35, 1); line(tw, (x, y, a, k) => { if (r() > dens * .86) return; const R = r.range(5, 14) * (1 - k * .3); g.fillStyle = `rgba(${r.range(222, 246) | 0},${r.range(234, 250) | 0},255,${r.range(.55, .95)})`; g.beginPath(); g.ellipse(x + r.range(-7, 7), y + r.range(-7, 7), R * .75, R, a, 0, TAU); g.fill(); }, 8); }
    g.clearRect(0, 905, 1024, 119);
    // kéreg
    g.fillStyle = '#3b2c22'; g.fillRect(0, 910, 1024, 114); for (let i = 0; i < 900; i++) { const v = r.range(.4, 1.5); g.fillStyle = `rgba(${70 * v | 0},${54 * v | 0},${44 * v | 0},.7)`; g.fillRect(r() * 1024, 910 + r() * 114, r.range(3, 9), r.range(10, 50)); }
  });
}

function spruce(seed, slim) {
  const r = rng(seed), P = [], N = [], UV = [], Cc = [], I = [];
  const L = 25, v = new THREE.Vector3(), n = new THREE.Vector3();
  const push = (x, y, z, u, w, ao, nn) => { P.push(x, y, z); N.push(nn.x, nn.y, nn.z); UV.push(u, w); Cc.push(ao, ao, ao); return P.length / 3 - 1; };
  for (let l = 0; l < L; l++) {
    const t = l / (L - 1), y0 = .07 + .86 * Math.pow(t, .92), rad = (slim * Math.pow(1 - t, .82) + .022) * r.range(.9, 1.08), cnt = Math.round(lerp(9, 5, t)), off = r() * TAU;
    for (let i = 0; i < cnt; i++) {
      const a = off + i / cnt * TAU + r.range(-.22, .22), R = rad * r.range(.72, 1.2), yj = r.range(-.022, .022) * (1 - t * .6), w = R * r.range(.46, .62) + .016, up = lerp(-.05, .5, t * t) + r.range(-.12, .1), droop = lerp(.62, .3, t), roll = r.range(-.3, .3);
      const ca = Math.cos(a), sa = Math.sin(a); let prev = null;
      for (let q = 0; q <= 3; q++) {
        const k = q / 3, dr = R * k, y = y0 + yj + dr * up - droop * R * k * k + (k > .8 ? R * .06 : 0), ao = .32 + .68 * Math.pow(k, .8) * (.75 + .25 * t), row = [];
        for (const sd of [-1, 0, 1]) {
          const ww = sd * w, dip = Math.abs(sd) * w * .72 + ww * roll; v.set(ca * dr - sa * ww, y - dip, sa * dr + ca * ww);
          n.set(v.x, 0, v.z).normalize().multiplyScalar(.8); n.y = .55 + .3 * (1 - k); n.normalize(); row.push(push(v.x, v.y, v.z, .5 + sd * .5, .12 + k * .87, ao, n));
        }
        if (prev) for (let m = 0; m < 2; m++) I.push(prev[m], prev[m + 1], row[m], row[m], prev[m + 1], row[m + 1]);
        prev = row;
      }
    }
  }
  // csúcs
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, c = Math.cos(a) * .016, s = Math.sin(a) * .016; n.set(0, 1, 0); const b = [push(-c, .9, -s, .2, .4, .8, n), push(c, .9, s, .8, .4, .8, n), push(-c * .2, 1.0, -s * .2, .4, .98, 1, n), push(c * .2, 1.0, s * .2, .6, .98, 1, n)]; I.push(b[0], b[1], b[2], b[2], b[1], b[3]); }
  // törzs
  const S = 7; for (let j = 0; j <= 1; j++) for (let i = 0; i <= S; i++) { const a = i / S * TAU, rr = j ? .003 : .019; n.set(Math.cos(a), 0, Math.sin(a)); push(n.x * rr, j ? .95 : -.03, n.z * rr, i / S * .5, .01 + j * .085, .55, n); }
  const b0 = P.length / 3 - (S + 1) * 2; for (let i = 0; i < S; i++) I.push(b0 + i, b0 + i + S + 1, b0 + i + 1, b0 + i + 1, b0 + i + S + 1, b0 + i + S + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); return g;
}
const snowBack = 'float sn_ = smoothstep(.18,.5,min(diffuseColor.r,diffuseColor.b)); if(!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb*.7, vec3(.012,.028,.02), sn_);';

export class Forest {
  constructor(scene, renderer) {
    this.scene = scene; this.lists = new Map(); this.far = new Map(); this.last = new THREE.Vector3(1e9, 0, 0);
    const map = tex(branchTexture(), { repeat: false }); map.anisotropy = 4;
    this.geos = [spruce(1, .235), spruce(2, .20), spruce(3, .27), spruce(4, .175)];
    this.mat = std({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .9 }, {
      vpars: 'uniform float uTime;', vmain: '#ifdef USE_INSTANCING\n float ph=instanceMatrix[3].x+instanceMatrix[3].z; transformed.xz += vec2(sin(uTime*1.1+ph), cos(uTime*.9+ph))*.007*position.y*position.y; transformed.y += sin(uTime*1.7+position.x*30.+ph)*.0012;\n#endif',
      fcolor: snowBack, fnormal: 'normal = normalize(vNormal);',
    });
    this.mat.alphaToCoverage = true;
    this.near = this.geos.map(g => { const m = new THREE.InstancedMesh(g, this.mat, MAXN); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 3).fill(1), 3); scene.add(m); return m; });
    this.bake(renderer, map);
  }
  bake(renderer, map) {
    const W = 2048, H = 1024, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, VAR * .6, 1.02, -.02, -5, 5);
    const mat = patch(new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide }), { key: 'bake', fcolor: snowBack });
    this.geos.forEach((g, i) => { const m = new THREE.Mesh(g, mat); m.position.x = .3 + i * .6; m.rotation.y = i; sc.add(m); });
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.setClearColor(0x0b1a12, 0); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(null); renderer.setClearColor(old, oa);
    rt.texture.anisotropy = 4;
    const q = new THREE.PlaneGeometry(1, 1); q.translate(0, .5, 0); this.quad = q;
    this.farMat = std({ map: rt.texture, alphaTest: .38, roughness: .95 }, {
      vpars: 'attribute vec4 iPos; attribute vec2 iVar; uniform vec3 uTreeC; uniform float uNear; varying vec2 vQ; varying float vT; varying float vH;',
      vmain: `vQ = uv; vT = iVar.y; vH=iPos.w; float dd = distance(iPos.xz, uTreeC.xz); vec2 tc = normalize(cameraPosition.xz - iPos.xz); vec3 rt_ = vec3(tc.y,0.,-tc.x);
        transformed = iPos.xyz + rt_*position.x*iPos.w*.6 + vec3(0.,1.,0.)*(position.y*1.04-.02)*iPos.w; if(dd < uNear) transformed = vec3(0.,-9999.,0.);
        vMapUv = vec2((iVar.x+uv.x)/${VAR}.0, uv.y);`,
      fpars: 'varying vec2 vQ; varying float vT; varying float vH;', fcolor: 'diffuseColor.rgb *= vT*(.7+.3*vQ.y);', fnormal: 'normal = normalize(vec3((vQ.x-.5)*2.6, .62, .62));',
    });
    this.farMat.alphaToCoverage = true;
  }
  add(k, list, sphere) {
    this.lists.set(k, list); if (!list.length) return;
    const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.setAttribute('position', this.quad.attributes.position); g.setAttribute('uv', this.quad.attributes.uv); g.setAttribute('normal', this.quad.attributes.normal);
    const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 2); list.forEach((t, i) => { a.set([t.x, t.y, t.z, t.h], i * 4); b.set([t.v, t.t], i * 2); });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iVar', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = list.length;
    g.boundingSphere = new THREE.Sphere(sphere.center.clone(), 660);
    const m = new THREE.Mesh(g, this.farMat); this.scene.add(m); this.far.set(k, m); this.last.x = 1e9;
  }
  remove(k) { this.lists.delete(k); const m = this.far.get(k); if (m) { this.scene.remove(m); m.geometry.dispose(); this.far.delete(k); } }
  update(cam) {
    if (this.last.distanceTo(cam) < 6) return; this.last.copy(cam); U.uTreeC.value.copy(cam);
    const N = [0, 0, 0, 0], mt = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), R = U.uNear.value;
    for (const l of this.lists.values()) for (const t of l) { const dx = t.x - cam.x, dz = t.z - cam.z; if (dx * dx + dz * dz >= R * R) continue; const i = N[t.v]; if (i >= MAXN) continue; N[t.v]++; mt.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(Y, t.r), s.setScalar(t.h)); this.near[t.v].setMatrixAt(i, mt); this.near[t.v].setColorAt(i, c.setScalar(t.t)); }
    this.near.forEach((m, i) => { m.count = N[i]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  }
}

// Feldíszített karácsonyfa
export function christmasTree(forest, h, seed = 1) {
  const g = new THREE.Group(), r = rng(seed), t = new THREE.Mesh(forest.geos[2], forest.mat); t.scale.setScalar(h); t.castShadow = t.receiveShadow = true; g.add(t);
  const bulbs = [], balls = [], cols = [0xffc56a, 0xffc56a, 0xff4a30, 0x55d06a, 0x5aa0ff], bc = [0xb01020, 0xd9a030, 0xc8ccd8];
  const N = Math.round(h * 26); for (let i = 0; i < N; i++) { const k = i / N, y = (.1 + .84 * k) * h, R = (.27 * Math.pow(1 - k, .85) + .012) * h * .93, a = k * TAU * 9 + r.range(-.1, .1), x = Math.cos(a) * R, z = Math.sin(a) * R; const b = new THREE.IcosahedronGeometry(.05 + h * .0025, 0); b.translate(x, y - .1 * R, z); tint(b, r.pick(cols)); bulbs.push(b); if (i % 4 === 0) { const o = new THREE.SphereGeometry(.07 + h * .006, 12, 8); const a2 = a + .5; o.translate(Math.cos(a2) * R * .97, y - .22 * R, Math.sin(a2) * R * .97); tint(o, r.pick(bc)); balls.push(o); } }
  g.add(new THREE.Mesh(mergeGeometries(bulbs), M.bulb)); const bm = new THREE.Mesh(mergeGeometries(balls), Forest.ball ||= std({ vertexColors: true, metalness: .75, roughness: .18 })); bm.castShadow = true; g.add(bm);
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, R = (i % 2 ? .42 : 1) * h * .042; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } const st = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: h * .008, bevelEnabled: false }), M.lamp); st.position.y = h * 1.02; g.add(st);
  return g;
}
export function tint(g, col) { const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
