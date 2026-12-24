import * as THREE from 'three';
import { noise, rng, clamp, TAU } from './util.js';

// Megosztott uniformok
export const U = {
  uTime: { value: 0 }, uSunDirV: { value: new THREE.Vector3(0, 0, -1) }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
  uSunFog: { value: new THREE.Color(0, 0, 0) }, uNoise: { value: null }, uSparkle: { value: 1 }, uTreeC: { value: new THREE.Vector3() },
  uNear: { value: 110 }, uGlow: { value: 1 },
};

// Napfény felé beszíneződő pára
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogV;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogDepth = length(mvPosition.xyz); vFogV = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV; uniform vec3 uSunDirV; uniform vec3 uSunFog;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear; uniform float fogFar;\n#endif\n#endif';
C.fog_fragment = `#ifdef USE_FOG
 #ifndef FOG_K
 #define FOG_K 1.0
 #endif
 #ifdef FOG_EXP2
 float fd = fogDensity * vFogDepth * FOG_K; float fogFactor = 1.0 - exp(-fd*fd - fd*.25);
 #else
 float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
 #endif
 float fs = max(dot(normalize(vFogV), uSunDirV), 0.0);
 vec3 fcol = fogColor + uSunFog * (pow(fs, 6.0) + .25*fs);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fcol, fogFactor);
#endif`;

let pid = 0;
export function patch(mat, o = {}) {
  const id = 'p' + (o.key || (o.vpars || o.vmain || o.fpars || o.fcolor || o.fnormal || o.frough || o.fend ? pid++ : 'base'));
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    const rep = (f, a, b) => { sh[f] = sh[f].replace(a, b); };
    if (o.vpars) rep('vertexShader', '#include <common>', '#include <common>\n' + o.vpars);
    if (o.vmain) rep('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n' + o.vmain);
    if (o.fpars) rep('fragmentShader', '#include <common>', '#include <common>\n' + o.fpars);
    if (o.fcolor) rep('fragmentShader', '#include <color_fragment>', '#include <color_fragment>\n' + o.fcolor);
    if (o.frough) rep('fragmentShader', '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.frough);
    if (o.fnormal) rep('fragmentShader', '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fnormal);
    if (o.fend) rep('fragmentShader', '#include <opaque_fragment>', o.fend + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => id;
  return mat;
}
export const std = (p, o) => patch(new THREE.MeshStandardMaterial(p), o);
export const basic = (p, o) => patch(new THREE.MeshBasicMaterial(p), o);

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
// Magasságtérképből normáltérkép
function normalFrom(c, k) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data;
  return tex(canvas(w, h, g => {
    const im = g.createImageData(w, h), at = (x, y) => s[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      im.data[i] = (dx * l * .5 + .5) * 255; im.data[i + 1] = (dy * l * .5 + .5) * 255; im.data[i + 2] = (l * .5 + .5) * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }), { srgb: false });
}

function noiseTexture() {
  const N = 512, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), r = rng(5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0, a = .5, p = 8; for (let o = 0; o < 6; o++) { s += a * noise(x / N * p + o * 7, y / N * p + o * 3, p); a *= .52; p *= 2; }
    h[y * N + x] = s;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (i, j) => h[((j + N) % N) * N + (i + N) % N], i = (y * N + x) * 4;
    d[i] = clamp((at(x - 1, y) - at(x + 1, y)) * 4 + .5) * 255; d[i + 1] = clamp((at(x, y - 1) - at(x, y + 1)) * 4 + .5) * 255;
    d[i + 2] = clamp(h[y * N + x] * .9 + .5) * 255; d[i + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const M = {};
export function initMaterials() {
  U.uNoise.value = noiseTexture();
  const r = rng(11);
  // --- fa deszka
  const plank = (base, gap, rows) => {
    const hC = canvas(512, 512, (g, W, H) => { g.fillStyle = '#999'; g.fillRect(0, 0, W, H); });
    const col = canvas(512, 512, (g, W, H) => {
      const hg = hC.getContext('2d'), rh = H / rows;
      for (let i = 0; i < rows; i++) {
        const l = 1 + r.range(-.18, .18); g.fillStyle = `rgb(${base.map(v => v * l | 0)})`; g.fillRect(0, i * rh, W, rh);
        for (let k = 0; k < 90; k++) {
          const y = i * rh + r() * rh, a = r.range(.04, .2), dark = r() < .6, wob = r.range(1, 5), ph = r() * 6;
          for (const [c, m] of [[g, 1], [hg, .8]]) {
            c.strokeStyle = dark ? `rgba(20,10,5,${a * m})` : `rgba(255,225,190,${a * .5 * m})`; c.lineWidth = r.range(.5, 1.6); c.beginPath();
            for (let x = 0; x <= W; x += 32) c.lineTo(x, y + Math.sin(x / W * TAU + ph) * wob); c.stroke();
          }
        }
        if (r() < .7) { const x = r() * W, y = (i + .5) * rh; for (let q = 6; q > 0; q--) { g.strokeStyle = 'rgba(30,14,6,.35)'; g.beginPath(); g.ellipse(x, y, q * 2.2, q * 1.3, 0, 0, TAU); g.stroke(); } }
        for (const c of [g, hg]) { c.fillStyle = `rgba(0,0,0,${gap})`; c.fillRect(0, i * rh, W, 4); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, i * rh + 4, W, 3); }
      }
    });
    return { map: tex(col), normalMap: normalFrom(hC, 3) };
  };
  M.wood = std({ ...plank([122, 82, 50], .7, 6), roughness: .8 });
  M.darkwood = std({ ...plank([66, 42, 27], .8, 6), roughness: .85 });
  M.logs = std({ ...plank([104, 70, 44], .85, 4), roughness: .85, normalScale: new THREE.Vector2(1.6, 1.6) });
  // --- vakolat
  const pl = canvas(256, 256, (g, W, H) => { const im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, a = .5, p = 6; for (let o = 0; o < 5; o++) { s += a * noise(x / W * p, y / H * p, p); a *= .6; p *= 2; } const v = clamp(.86 + s * .22) * 255, i = (y * W + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); });
  const plT = tex(pl), plN = normalFrom(pl, 4);
  M.plaster = std({ map: plT, normalMap: plN, vertexColors: true, roughness: .95 });
  // --- terméskő
  const stoneH = canvas(512, 512, (g, W, H) => { g.fillStyle = '#222'; g.fillRect(0, 0, W, H); const rows = 8, rh = H / rows; for (let i = 0; i < rows; i++) { let x = -r() * 40; while (x < W) { const w = r.range(50, 110), v = r.range(120, 210) | 0; for (const dx of [0, W]) { g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x + 4 - dx + (dx ? W * 1 : 0) * 0, i * rh + 4, w - 7, rh - 7, 14); g.fill(); } x += w; } } });
  const stoneC = canvas(512, 512, (g, W, H) => { g.drawImage(stoneH, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b0a698'; g.fillRect(0, 0, W, H); g.globalAlpha = .6; g.drawImage(pl, 0, 0, W, H); });
  M.stone = std({ map: tex(stoneC), normalMap: normalFrom(stoneH, 2), roughness: .92 });
  // --- hó tárgyakon
  M.snow = std({ color: 0xe9f0fa, roughness: .82 }, {
    vpars: 'varying vec3 vP; varying vec3 vWN;', vmain: 'vP = (modelMatrix * vec4(position,1.)).xyz;',
    fpars: 'varying vec3 vP; uniform sampler2D uNoise; uniform float uSparkle;',
    fnormal: `vec4 sn = texture2D(uNoise, vP.xz*.45) + texture2D(uNoise, vP.zy*.45) - 1.; normal = normalize(normal + (viewMatrix*vec4(sn.x, 0., sn.y, 0.)).xyz*.35);
      vec3 vd = normalize(vViewPosition); float gl = texture2D(uNoise, vP.xz*3.1 + vd.xy*.2).a * texture2D(uNoise, vP.xy*2.7 - vd.xz*.15).a; totalEmissiveRadiance += vec3(.8,.9,1.) * smoothstep(.93,.99,gl) * uSparkle * smoothstep(40.,8.,length(vViewPosition));`,
  });
  // --- ablak
  const win = canvas(256, 256, (g, W, H) => {
    const gr = g.createRadialGradient(128, 150, 10, 128, 140, 190); gr.addColorStop(0, '#ffe2a0'); gr.addColorStop(.5, '#ffb350'); gr.addColorStop(1, '#b75a18'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,240,215,.55)'; for (const s of [0, 1]) { g.beginPath(); const X = x => s ? W - x : x; g.moveTo(X(0), 0); g.lineTo(X(128), 0); g.quadraticCurveTo(X(90), 110, X(18), 175); g.lineTo(X(24), 256); g.lineTo(X(0), 256); g.fill(); for (let k = 0; k < 7; k++) { g.strokeStyle = 'rgba(150,80,30,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(k * 18), 0); g.quadraticCurveTo(X(k * 12), 100, X(k * 4), 200); g.stroke(); } }
    g.fillStyle = 'rgba(70,25,8,.85)'; g.fillRect(120, 200, 14, 40); g.fillStyle = '#fff6d0'; g.beginPath(); g.ellipse(127, 188, 6, 13, 0, 0, TAU); g.fill();
    g.fillStyle = '#4a2c18'; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.fillRect(0, 0, 12, H); g.fillRect(W - 12, 0, 12, H); g.fillRect(122, 0, 11, H); g.fillRect(0, 112, W, 10);
    g.globalAlpha = .75; g.fillStyle = '#eef5ff'; for (const [x, y] of [[12, 112], [133, 112], [12, 244], [133, 244]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40, y); g.quadraticCurveTo(x + 6, y - 6, x, y - 34); g.fill(); g.beginPath(); g.moveTo(x + 110, y); g.lineTo(x + 70, y); g.quadraticCurveTo(x + 104, y - 6, x + 110, y - 34); g.fill(); }
  });
  const wt = tex(win);
  M.window = patch(new THREE.MeshStandardMaterial({ map: wt, emissiveMap: wt, emissive: 0xffc27a, emissiveIntensity: 1, roughness: .3 }), { key: 'win', fpars: 'uniform float uGlow;', fend: 'outgoingLight += totalEmissiveRadiance * (uGlow - .55);' });
  M.bulb = basic({ vertexColors: true }, { key: 'bulb', vpars: 'varying float vTw; uniform float uTime;', vmain: 'vTw = .72 + .28*sin(uTime*2.2 + position.x*7.3 + position.z*5.1 + position.y*3.);', fpars: 'varying float vTw;', fcolor: 'diffuseColor.rgb *= 4.2*vTw;' });
  M.gold = std({ color: 0xd9a441, metalness: .9, roughness: .28 });
  M.iron = std({ color: 0x25262a, metalness: .75, roughness: .45 });
  M.red = std({ color: 0x8f1418, roughness: .38 });
  M.green = std({ color: 0x16331d, roughness: .9, map: plT, normalMap: plN });
  M.cloth = std({ vertexColors: true, roughness: .95, map: plT });
  M.ice = std({ color: 0xcfe6f5, roughness: .08, metalness: .1, transparent: true, opacity: .75 });
  M.lamp = basic({ color: new THREE.Color(5, 2.9, 1.1) });
  M.flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.4, .5) });
  M.plasterTex = plT;
}
