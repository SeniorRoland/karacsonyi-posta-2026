import * as THREE from 'three';
import { std } from './materials.js';
import { roadX, heightU, villageMask, lakeMask, hutMask, VILLAGES, LENGTH } from './track.js';
import { fbm, rng, smooth } from './util.js';

export const CH = 100; // egy darab hossza (m)
const AHEAD = 11, STEP = 2.5;

export const terrainFragment = far => ({
  key: far ? 'terrF' : 'terr',
  vpars: 'attribute vec4 aData; varying vec4 vData; varying vec3 vW; varying vec3 vWN;',
  vmain: 'vData = aData; vW = (modelMatrix*vec4(position,1.)).xyz; vWN = normalize(mat3(modelMatrix)*normal);',
  fpars: `varying vec4 vData; varying vec3 vW; varying vec3 vWN; uniform sampler2D uNoise; uniform float uSparkle; uniform vec3 uSunDirW;
    float gIce, gRock, gRoad, gRut; vec2 gN;
    float rutf(float u, float c, float w){ float d=(u-c)/w; return exp(-d*d); }`,
  fcolor: `
    float dist = length(vViewPosition); vec2 wp = vW.xz;
    vec4 n2 = texture2D(uNoise, wp*.021), n4 = texture2D(uNoise, wp*.0037);
    vec3 snow = mix(vec3(.80,.87,.97), vec3(.93,.95,.99), n2.b);
    ${far ? `
    vec4 nb = texture2D(uNoise, wp*.0011);
    gRock = smoothstep(.80,.60, vWN.y + (nb.b-.5)*.5); gIce=0.; gRoad=0.; gRut=0.;
    vec3 rock = mix(vec3(.10,.11,.14), vec3(.24,.23,.25), texture2D(uNoise, vec2(wp.x+wp.y, vW.y*2.)*.002).b);
    vec3 col = mix(snow, rock, gRock);
    float fo = smoothstep(150.,20., vW.y - 60. + (nb.b-.5)*260.) * smoothstep(.42,.55,n4.b); col = mix(col, vec3(.05,.085,.09), fo*.85);
    gN = (nb.xy-.5)*.9;
    ` : `
    float u = vData.x, au = abs(u); 
    vec4 n1 = texture2D(uNoise, wp*.13), n3 = texture2D(uNoise, wp*.9);
    gRock = smoothstep(.80,.62, vWN.y + (n2.b-.5)*.45) * smoothstep(9.,16.,au);
    vec3 rock = mix(vec3(.09,.09,.10), vec3(.26,.24,.23), texture2D(uNoise, vec2((wp.x+wp.y)*.05, vW.y*.16)).b) * (.6+.8*n1.b);
    gRoad = 1.-smoothstep(4.2,6.0, au + (n1.b-.5)*2.4);
    float wob = (texture2D(uNoise, vec2(.5, wp.y*.004)).b-.5)*3.2, wob2 = (texture2D(uNoise, vec2(.2, wp.y*.005)).b-.5)*4.4;
    gRut = max(max(rutf(u,wob-.72,.10),rutf(u,wob+.72,.10)), .75*max(rutf(u,wob2-.72+.6,.12),rutf(u,wob2+.72+.6,.12)));
    float hoof = smoothstep(.56,.70,n3.b) * (rutf(u,wob,.55)+.6*rutf(u,wob2+.6,.6));
    gRut *= gRoad * (.55+.6*n1.b);
    vec3 col = mix(snow, snow*vec3(.70,.75,.84), gRoad*(.55+.6*n3.b));
    col *= 1. - vec3(.46,.38,.26)*gRut - vec3(.25,.2,.14)*hoof*gRoad;
    col = mix(col, rock, gRock);
    float fo = smoothstep(230.,330.,au) * smoothstep(.40,.52,n4.b+ (n2.b-.5)*.25) * (1.-gRock); col = mix(col, mix(vec3(.05,.085,.08), snow, smoothstep(.5,.75,n1.b)*.55), fo*.8);
    gIce = smoothstep(.35,.75, vData.z*1.1 - (texture2D(uNoise, wp*.011).b-.42)*1.6*(1.-gRoad*.6) ) ;
    float cr = 1.-smoothstep(.0,.012, abs(texture2D(uNoise, wp*.03).b-.5)); cr = max(cr, .6*(1.-smoothstep(0.,.016,abs(texture2D(uNoise, wp*.071+.37).b-.47))));
    vec3 ice = mix(vec3(.045,.13,.19), vec3(.10,.24,.32), n1.b); ice = mix(ice, vec3(.62,.78,.88), cr*.65); ice = mix(ice, vec3(.5,.63,.73), gRut*.5);
    col = mix(col, ice, gIce);
    float nearK = smoothstep(90.,10.,dist);
    gN = (n1.xy-.5)*.34 + (n3.xy-.5)*(.5+gRoad*.6)*nearK + (n2.xy-.5)*.5; 
    gN.x += gRoad*( (rutf(u,wob-.72,.14)*(u-wob+.72) + rutf(u,wob+.72,.14)*(u-wob-.72))*3. )*nearK;
    gN *= 1.-gIce*.97;`}
    diffuseColor.rgb = col;`,
  frough: 'roughnessFactor = mix(mix(.86,.72,gRoad), .14+.6*gRut, gIce);',
  fnormal: `normal = normalize(normal + (viewMatrix*vec4(gN.x*(1.+gRock), 0., gN.y*(1.+gRock), 0.)).xyz);
    ${far ? '' : `{ vec3 vd=(vec4(normalize(vViewPosition),0.)*viewMatrix).xyz; float gl=texture2D(uNoise, wp*1.9+vd.xz*.35).a*texture2D(uNoise, wp*1.63-vd.zx*.3).a;
      float g2=texture2D(uNoise, wp*.62+vd.zx*.2).a*texture2D(uNoise, wp*.53-vd.xz*.2).a;
      totalEmissiveRadiance += vec3(.85,.93,1.)*(smoothstep(.93,.985,gl)*smoothstep(26.,6.,dist)+smoothstep(.95,.99,g2)*smoothstep(80.,20.,dist)*.8)*uSparkle*(1.-gRock)*(1.-gIce)*(1.-gRoad*.5); }`}`,
  // a hó áttetszősége: ellenfényben kékes-meleg derengés
  fend: far ? '' : '{ float bl = pow(max(dot(-normalize(vViewPosition), (viewMatrix*vec4(uSunDirW,0.)).xyz),0.),3.); outgoingLight += diffuseColor.rgb*directLight.color*bl*.018*(1.-gRock)*(1.-gIce); }',
});

const COLS = (() => { const a = [0]; let x = 0; while (x < 1150) { x += x < 9.5 ? .72 : x < 30 ? 1.7 : x < 90 ? 4.5 : x < 260 ? 11 : x < 600 ? 24 : 48; a.push(x); } return [...a.slice(1).reverse().map(v => -v), ...a]; })();
const NC = COLS.length, NR = CH / STEP;

function chunkGeometry(k) {
  const s0 = k * CH, W = NC, H = NR + 3, hs = new Float32Array(W * H), xs = new Float32Array(H);
  for (let j = 0; j < H; j++) { const s = s0 + (j - 1) * STEP; xs[j] = roadX(s); for (let i = 0; i < W; i++) hs[j * W + i] = heightU(COLS[i], s); }
  const n = W * (NR + 1), p = new Float32Array(n * 3), nr = new Float32Array(n * 3), d = new Float32Array(n * 4), idx = new Uint32Array((W - 1) * NR * 6);
  let q = 0;
  for (let j = 0; j <= NR; j++) {
    const s = s0 + j * STEP, J = j + 1, vm = villageMask(s), lm = lakeMask(s), shear = (xs[J + 1] - xs[J - 1]) / (2 * STEP);
    for (let i = 0; i < W; i++) {
      const v = j * W + i, h = hs[J * W + i]; p[v * 3] = xs[J] + COLS[i]; p[v * 3 + 1] = h; p[v * 3 + 2] = -s;
      const i0 = Math.max(0, i - 1), i1 = Math.min(W - 1, i + 1), hx = (hs[J * W + i1] - hs[J * W + i0]) / (COLS[i1] - COLS[i0]);
      const hsd = (hs[(J + 1) * W + i] - hs[(J - 1) * W + i]) / (2 * STEP) - hx * shear, l = 1 / Math.hypot(hx, 1, hsd);
      nr[v * 3] = -hx * l; nr[v * 3 + 1] = l; nr[v * 3 + 2] = hsd * l;
      d[v * 4] = COLS[i]; d[v * 4 + 1] = vm; d[v * 4 + 2] = lm * (1 - smooth(110, 175, Math.abs(COLS[i])));
      if (i < W - 1 && j < NR) { const a = v, b = v + 1, c = v + W, e = c + 1; idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = c; idx[q++] = b; idx[q++] = e; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('aData', new THREE.BufferAttribute(d, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return g;
}

// Fák elhelyezése egy darabon
function chunkTrees(k) {
  const r = rng(k * 131 + 7), out = [], add = (n, span, inner) => {
    for (let i = 0; i < n; i++) {
      const s = (k + r()) * CH, side = r() < .5 ? -1 : 1, u = side * (inner + (span - inner) * Math.pow(r(), 1.25)), a = Math.abs(u), q = r(), sc = r(), v = r(), t = r();
      const vm = Math.max(villageMask(s), hutMask(s)), lm = lakeMask(s), x = roadX(s) + u;
      if (vm > .1 && a < 46 + vm * 34) continue; if (lm > .02 && a < 165) continue;
      const f = fbm(x / 95 + 20, s / 95, 3) + (a < 26 ? .06 : .16) - vm * .12; if (q > smooth(-.12, .22, f) * .95 + .03) continue;
      const h = heightU(u, s), sl = Math.abs(heightU(u + 3, s) - h) / 3; if (sl > 1.05) continue;
      const big = a < 15 ? .55 : 1; out.push({ x, y: h - .25, z: -s, h: (5.5 + 12.5 * Math.pow(sc, 1.4)) * big, v: Math.floor(v * 4), t: .72 + t * .5, r: t * 6.28 });
    }
  };
  add(620, 250, 11.5); add(230, 620, 230);
  return out;
}

export class Terrain {
  constructor(scene, forest) {
    this.scene = scene; this.forest = forest; this.chunks = new Map(); this.mat = std({ roughness: .85 }, terrainFragment(false)); this.queue = [];
  }
  update(s, all) {
    const c = Math.floor(s / CH), a = c - 2, b = c + AHEAD; let made = 0;
    for (const [k, o] of this.chunks) if (k < a - 1 || k > b + 1) { this.scene.remove(o.mesh); o.mesh.geometry.dispose(); this.forest.remove(k); this.chunks.delete(k); }
    for (let k = a; k <= b; k++) if (!this.chunks.has(k)) {
      const mesh = new THREE.Mesh(chunkGeometry(k), this.mat); mesh.receiveShadow = true; mesh.castShadow = k >= 0; this.scene.add(mesh);
      this.chunks.set(k, { mesh }); this.forest.add(k, chunkTrees(k), mesh.geometry.boundingSphere); if (++made >= 1 && !all) return;
    }
  }
}
