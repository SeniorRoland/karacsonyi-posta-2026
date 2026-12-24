import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { U, initMaterials, M } from './materials.js';
import { Sky } from './sky.js';
import { Terrain } from './terrain.js';
import { Forest } from './trees.js';
import { initFur, Rig, horseDef, wolfDef, deerDef, humanDef, gait, pose } from './creature.js';
import { sleigh } from './build.js';
import { World, envelope } from './world.js';
import { Snowfall, Particles, Trail } from './fx.js';
import { Audio } from './audio.js';
import * as T from './track.js';
import { clamp, lerp, damp, smooth, TAU } from './util.js';

const $ = q => document.querySelector(q), show = (q, v) => $(q).classList.toggle('hide', !v);
// Telepítés: csak a webes változatban (ahol van manifest); Androidon a böngésző ablaka jön, iPhone-on útmutató
let askInstall = null; const hasApp = !!document.querySelector('link[rel=manifest]');
if (hasApp) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; const b = document.querySelector('#inst'); if (b) b.hidden = false; });
  addEventListener('appinstalled', () => { askInstall = null; document.querySelector('#inst').hidden = true; });
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mód nem elérhető:', e.message));
}
function installable() {
  const b = document.querySelector('#inst'), ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || matchMedia('(display-mode:fullscreen),(display-mode:standalone)').matches;
  if (hasApp && !installed && (ios || askInstall)) b.hidden = false;
  b.onclick = async () => {
    if (askInstall) { const p = askInstall; askInstall = null; b.hidden = true; await p.prompt(); return; }
    document.querySelector('#menu .lead').textContent = 'Koppints a böngésző Megosztás gombjára, majd válaszd a „Főképernyőhöz adás” lehetőséget. A játék ezután saját ikonról, teljes képernyőn indul.';
  };
}
// megvárja, míg a képernyő tényleg frissül (háttérben lévő fülön sem akad el)
const paint = () => new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search);

const REST_TEXT = [
  'Gyere, melegedj meg a tűznél! A forralt bor fahéjas, a mézest ma reggel sütöttük. A lovaknak is jut zab.',
  'Idefönt csak a szél jár, meg te. Ülj le egy percre, a hágó túloldalán farkasnyomokat láttunk.',
  'Mézeskútról senki nem megy el üres hassal! A tavon óvatosan, csúszik a jég, akár az üveg.',
];

class Game {
  async init() {
    const bar = (v, txt) => { const n = Math.round(v * 100), w = innerWidth * .82; $('#load .way b').style.transform = `scaleX(${v})`; $('#sl').style.transform = `translateX(${v * w}px)`; $('#pc').textContent = n + '%'; $('#load').setAttribute('aria-valuenow', n); if (txt) $('#sg').textContent = txt; performance.mark('load-' + n); return paint(); };
    await bar(.012, 'Gyertyát gyújtunk…');
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.setClearColor(0x0a1124);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, .15, 6500); await bar(.031);
    initMaterials(); initFur(); await bar(.074, 'Kiültetjük a fenyőket…'); this.forest = new Forest(this.scene, r); await bar(.124, 'Felhúzzuk a hegyeket…'); this.sky = new Sky(this.scene, r); await bar(.167, 'Befogjuk a lovakat…');
    for (const v of this.buildTeam()) await bar(.167 + v * .174, v > .55 ? 'Nyomokat látunk az erdőben…' : ''); await bar(.341, 'Fölébred a falu…');
    this.world = new World(this.scene, this.forest); for (const v of this.world.build()) await bar(.341 + v * .155, v > .5 ? 'Meggyújtjuk az ablakokban a fényt…' : ''); await bar(.496, 'Hull a hó…');
    this.terrain = new Terrain(this.scene, this.forest);
    this.snow = new Snowfall(this.scene); this.puff = new Particles(this.scene, 1500, false); this.glow = new Particles(this.scene, 500, true); this.smokeC = new THREE.Color();
    this.trails = [-.56, .56].map(o => new Trail(this.scene, o, .075));
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffa552, 0, 24, 1.7); this.scene.add(l); return l; });
    this.audio = new Audio(); this.keys = {}; this.time = 0; this.state = 'menu'; this.camMode = 0; this.camP = V(); this.camT = V(); this.shake = 0; this.q = 2;
    this.composer(); this.input(); this.ui(); this.reset(0); await bar(.55, 'Megrakjuk a zsákot levelekkel…'); this.menuScene(); await bar(.6, 'Megcsillan a hó…');
    addEventListener('resize', () => this.resize()); this.resize(); this.step(.016); this.render(); await bar(.76, 'Indulásra készen…'); await this.benchmark(v => bar(.76 + v * .22)); await bar(1); await new Promise(q => setTimeout(q, 420)); $('#load').classList.add('out'); setTimeout(() => show('#load', false), 950); show('#menu', true); $('#fade').style.opacity = 0;
    let last = performance.now(), acc = 0, n = 0; r.setAnimationLoop(t => { const dt = clamp((t - last) / 1000, 0, .05); acc += t - last; last = t; if (++n === 45) { this.fps = 45000 / acc; if (acc < 5600 && this.auto !== false && document.visibilityState === 'visible') { if (this.fps < 38 && this.pr > .6) { this.pr = Math.max(.6, this.pr - .15); this.resize(); } else if (this.fps > 57 && this.pr < this.prMax) { this.pr = Math.min(this.prMax, this.pr + .05); this.resize(); } } n = acc = 0; } if (this.manual) return; if (this.state !== 'pause') this.step(dt); this.render(); });
  }
  composer() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(this.r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .7, 1.0); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, w: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D tDiffuse; uniform float t,w; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2))+t)*43758.5); } void main(){ vec3 c=texture2D(tDiffuse,v).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.1); c=mix(c,c*c*(3.-2.*c),.22); c+=mix(vec3(-.008,.0,.018),vec3(.016,.006,-.014),l); c+=vec3(.05,.022,-.01)*w; vec2 d=v-.5; c*=1.-dot(d,d)*.62; c+=(h(v*913.)-.5)*.016; gl_FragColor=vec4(c,1.); }' }); this.comp.addPass(this.grade); this.prMax = Math.min(devicePixelRatio || 1, 1.5); this.pr = this.prMax;
  }
  resize() { const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight); this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.comp.setPixelRatio(this.pr); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const H = h * this.pr * .9; this.snow.u.uH.value = this.puff.u.uH.value = this.glow.u.uH.value = H; }

  *buildTeam() {
    const s = this.scene; this.sled = new THREE.Group(); this.sled.add(sleigh()); s.add(this.sled); this.sled.rotation.order = 'YXZ';
    this.driver = new Rig(humanDef({ coat: '#4a2a1c', trim: '#d9cbb2', pants: '#2b2722', scarf: '#a3201f', hat: 'usanka', hatc: '#3a2417', fur: '#6e5138', beard: '#c9c2b6', sit: true })); this.driver.obj.position.set(0, .39, .42); this.sled.add(this.driver.obj);
    this.team = new THREE.Group(); this.team.rotation.order = 'YXZ'; s.add(this.team); yield .15; const hd = [horseDef('#5a2f1a', '#120c0a', false)]; yield .35; hd.push(horseDef('#8d8a86', '#3a3838', true)); yield .56; this.horses = hd.map((d, i) => { const g = new Rig(d); g.obj.position.x = i ? .62 : -.62; g.phase = i * .5; this.team.add(g.obj); return g; });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, 3.5, 8).rotateX(Math.PI / 2 + .1).translate(0, .82, .75), M.darkwood); pole.castShadow = true; this.team.add(pole); const yoke = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.95, 7).rotateZ(Math.PI / 2).translate(0, .62, 1.95), M.darkwood); this.team.add(yoke);
    this.reins = [0, 1, 2, 3].map(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3)); const I = []; for (let i = 0; i < 15; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(I); const l = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1a0d08, side: THREE.DoubleSide })); l.frustumCulled = false; s.add(l); return l; });
    const wd = wolfDef(false); yield .72; const wa = wolfDef(true); yield .88; this.wolfRigs = [...Array(6)].map(() => new Rig(wd)); this.wolfRigs.push(new Rig(wa)); this.wolfRigs[6].obj.scale.setScalar(1.25); this.wolfRigs.forEach(w => { w.obj.visible = false; w.obj.rotation.order = 'YXZ'; s.add(w.obj); });
    this.deer = new Rig(deerDef()); this.deer.obj.visible = false; s.add(this.deer.obj);
    this.balls = [...Array(8)].map(() => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.1, 2), M.snow); m.visible = false; m.castShadow = true; s.add(m); return { m, t: 1 }; }); this.mail = [...Array(4)].map(() => { const m = envelope(.95); m.visible = false; s.add(m); return { m, t: 1 }; });
  }
  input() {
    const G = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    addEventListener('keydown', e => { if (G.includes(e.code) && this.state !== 'menu') e.preventDefault(); if (e.repeat) return; this.keys[e.code] = true; this.press(e.code); }); addEventListener('keyup', e => { this.keys[e.code] = false; }); addEventListener('blur', () => { this.keys = {}; if (this.state === 'play') this.pause(true); });
    $('#c').addEventListener('pointerdown', e => { if (this.state === 'play' && e.pointerType === 'mouse') this.throwBall(); });
    const root = document.documentElement, touchOn = () => { this.touch = true; root.classList.add('touch'); }; if (matchMedia('(pointer:coarse)').matches) touchOn(); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchOn(); }, true); if (document.fullscreenEnabled) root.classList.add('canfs'); addEventListener('contextmenu', e => { if (this.touch) e.preventDefault(); });
    document.querySelectorAll('#acts button,#top button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); this.press(b.dataset.k); }));
    // egyujjas kormány: a hüvelykujj alatt jelenik meg; oldalra kormány, fel gyorsítás és vágta, le fék
    const Z = $('#stick'), O = $('#ring'), K = $('#knob'); let id = null, ox = 0, oy = 0; this.stick = { x: 0, y: 0, on: false };
    const move = e => { const R = 54; let x = (e.clientX - ox) / R, y = (oy - e.clientY) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } K.style.transform = `translate(${x * R}px,${-y * R}px)`; const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; this.stick.x = dz(x); this.stick.y = y; };
    Z.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { Z.setPointerCapture(id); } catch { } ox = clamp(e.clientX, 70, innerWidth - 70); oy = clamp(e.clientY, 90, innerHeight - 90); O.style.left = ox + 'px'; O.style.bottom = 'auto'; O.style.top = oy + 'px'; O.classList.add('held'); this.stick.on = true; move(e); });
    Z.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    this.dropStick = () => { id = null; Object.assign(this.stick, { x: 0, y: 0, on: false }); O.style.left = O.style.top = O.style.bottom = K.style.transform = ''; O.classList.remove('held'); }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) Z.addEventListener(n, e => { if (e.pointerId === id) this.dropStick(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(true); });
  }
  press(k) {
    if (k === 'KeyM') { this.toast(this.audio.toggle() ? 'Szól a zene' : 'Elhallgatott a zene'); return; }
    if (this.state === 'pause' && (k === 'KeyP' || k === 'Escape')) return this.pause(false);
    if (this.state === 'rest') { if (k === 'Digit1') $('#wine').click(); if (k === 'Digit2') $('#cake').click(); return; }
    if (this.state !== 'play') return;
    if (k === 'KeyP' || k === 'Escape') this.pause(true); if (k === 'Space') this.throwBall(); if (k === 'KeyF') this.whip(); if (k === 'KeyE') this.deliver(); if (k === 'KeyC') this.camMode = (this.camMode + 1) % 3;
  }
  ui() {
    $('#go').onclick = () => this.begin(); installable(); $('#fs').onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }; $('#resume').onclick = () => this.pause(false); $('#restart').onclick = $('#again').onclick = () => { show('#pause', false); show('#end', false); this.begin(); }; $('#retry').onclick = () => { show('#dead', false); this.reset(this.check); this.state = 'play'; this.hudOn(true); };
    $('#q').onclick = () => { this.quality((this.q + 2) % 3); };
    $('#wine').onclick = () => { if ($('#wine').disabled) return; $('#wine').disabled = true; this.p.wa = 100; this.warmGlow = 1; this.stat.wine++; this.audio.sip(); $('#rest p').textContent = 'A forró bor átjárja a kezed-lábad. Fahéj, szegfűszeg, narancshéj…'; }; $('#cake').onclick = () => { if ($('#cake').disabled) return; $('#cake').disabled = true; this.p.hp = Math.min(100, this.p.hp + 60); this.p.st = 100; this.stat.cake++; this.audio.chime(); $('#rest p').textContent = 'Mézes, diós, még langyos. Az egyik fele a lovaké. Közben megfoltozták a szánt is.'; };
    $('#on').onclick = () => { show('#rest', false); this.state = 'play'; this.hudOn(true); this.p.v = 3; this.toast('Jó utat!', 'Isten vezéreljen, postás!'); };
    const R = $('#route'); for (const v of T.VILLAGES) R.insertAdjacentHTML('beforeend', `<div class="v" data-s="${v.s}" style="left:${v.s / T.LENGTH * 100}%"></div>`); R.insertAdjacentHTML('beforeend', `<div class="v r" data-s="${T.HUT.s}" style="left:${T.HUT.s / T.LENGTH * 100}%"></div>`); R.append($('.me'));
  }
  quality(q) {
    this.q = q; $('#q').textContent = 'Minőség: ' + ['alacsony', 'közepes', 'magas'][q]; const d = devicePixelRatio || 1; this.prMax = [Math.min(d, .8), Math.min(d, 1), Math.min(d, 1.5)][q]; this.pr = this.prMax; U.uNear.value = [46, 75, 110][q]; const s = this.sky.sun.shadow; s.mapSize.setScalar([1024, 2048, 3072][q]); if (s.map) { s.map.dispose(); s.map = null; } s.autoUpdate = q === 2; s.needsUpdate = true;
    for (const t of [this.comp.renderTarget1, this.comp.renderTarget2]) { t.samples = [0, 2, 4][q]; t.dispose(); } this.snow.u.uSnow.value = [.4, .7, 1][q]; this.forest.last.x = 1e9; this.resize();
  }
  async benchmark(tick) { // a géphez illő minőség kiválasztása
    const gl = this.r.getContext(), b = new Uint8Array(4), ms = () => { for (let i = 0; i < 2; i++) this.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); const a = performance.now(); for (let i = 0; i < 4; i++) this.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return (performance.now() - a) / 4; };
    for (const q of [2, 1, 0]) { this.quality(q); const t = ms(); await tick((3 - q) / 3); if (t < [0, 40, 19][q] || !q) break; }
  }
  hudOn(v) { $('#touch').classList.toggle('on', v); $('#top').classList.toggle('on', v); if (!v) this.dropStick(); }
  pause(on) { this.state = on ? 'pause' : 'play'; this.hudOn(!on); show('#pause', on); if (this.audio.on) on ? this.audio.c.suspend() : this.audio.c.resume(); }
  menuScene() { this.p.v = 0; this.p.s = 852; this.p.u = 0; this.terrain.update(852, true); this.skyP = .355; }
  begin() {
    this.audio.start(); this.audio.setMode('calm'); $('#fade').style.opacity = 1; show('#menu', false);
    setTimeout(() => { for (const q of this.world.recipients) q.done = q.passed = false; this.check = +params.get('s') || 24; this.stat = { letters: 0, perfect: 0, wolves: 0, hits: 0, wine: 0, cake: 0, t: 0 }; this.reset(this.check); this.skyP = null; this.state = 'play'; show('#hud', true); this.hudOn(true); $('#fade').style.opacity = 0; $('#lt').textContent = this.world.recipients.length; this.toast('Szenteste, délután', this.touch ? 'Bal hüvelykujjal kormányozz: felfelé gyorsítasz, lefelé fékezel.' : 'Fenyőfalván már várják a leveleket.', 5); document.activeElement?.blur(); }, 750);
  }
  reset(s) {
    this.stat ||= { letters: 0 }; this.p = { s, u: 0, psi: 0, v: 5, lat: 0, hp: 100, st: 100, wa: 100, inv: 2, yaw: T.roadYaw(s), rear: 0 }; this.wolves = []; this.pack = null; this.packsDone = T.WOLVES.map(w => w.s < s - 40); this.restsDone = T.RESTS.map(q => q.s < s + 5); this.wolfRigs.forEach(w => { w.obj.visible = false; }); this.audio.setMode('calm'); this.world.resetFrom(s); this.world.crowd.forEach(c => c.mode = 'wave');
    for (const [, o] of this.terrain.chunks) void o; this.terrain.update(s, true); this.puff.clear(); this.trails.forEach(t => { t.pts.length = 0; }); this.cool = 0; this.whipT = 0; this.snapCam = true; this.deerRun = null; this.warmGlow = 0; this.hurt = 0; this.stuck = 0; if (this.fresh !== s) this.bellRung = {};
  }
  toast(h, t = '', d = 3.4) { $('#toast h3').textContent = h; $('#toast p').textContent = t; $('#toast').classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => $('#toast').classList.remove('on'), d * 1000); }

  // ---------- cselekvések ----------
  target() { let b = null, bd = 34; for (const w of this.wolves) { if (w.out) continue; const d = Math.hypot(w.s - this.p.s - 2, w.u - this.p.u) - (w.lunge > 0 ? 6 : 0); if (d < bd) { bd = d; b = w; } } return b; }
  throwBall() { if (this.cool > 0) return; const w = this.target(), b = this.balls.find(b => b.t >= 1); if (!b) return; this.cool = .55; this.throwA = .3; b.from = this.sled.localToWorld(V(-.35, 2.1, .1)); b.w = w; b.t = 0; b.to = w ? w.rig.obj.position.clone().add(V(0, .6, 0)) : T.pos(this.p.s + 22, this.p.u, V()); b.d = clamp(b.from.distanceTo(b.to) / 24, .16, .8); b.m.visible = true; this.audio.toss(); }
  whip() { if (this.whipT > 0) return; this.whipT = 6; this.throwA = .4; this.audio.whip(); this.shake = Math.max(this.shake, .15); for (const w of this.wolves) if (!w.out && Math.hypot(w.s - this.p.s - 1.5, w.u - this.p.u) < 9.5) this.hitWolf(w, 1); }
  hitWolf(w, n) { w.hp -= n; w.stag = .9; w.lunge = 0; w.cd = 2.2 + Math.random() * 2; const q = w.rig.obj.position; for (let i = 0; i < 16; i++) this.puff.emit(q.x, q.y + .7, q.z, (Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4, .7, .1, .3, ...this.snowRGB, .9, 7); this.audio.splat(); this.audio.yelp(); if (w.hp <= 0) { w.out = true; w.stag = 1.1; w.dir = w.u > this.p.u ? 1 : -1; this.stat.wolves++; } }
  nextRec() { return this.world.recipients.find(q => !q.done && Math.abs(q.s - this.p.s - 2) < 15); }
  deliver() { const q = this.nextRec(); if (!q) return; q.done = true; const perf = Math.abs(q.s - this.p.s - 1) < 6; const m = this.mail.find(m => m.t >= 1) || this.mail[0]; m.from = this.sled.localToWorld(V(q.side * .4, 1.7, .2)); m.to = q.p.rig.obj.position.clone().add(V(0, 1.15 * q.p.rig.obj.scale.y, 0)); m.t = 0; m.q = q; m.perf = perf; m.m.visible = true; this.throwA = .35; this.audio.toss(); }
  damage(n, why) { const p = this.p; if (p.inv > 0) return; p.hp -= n; p.inv = 1.3; this.hurt = 1; if (this.touch) navigator.vibrate?.(60); this.shake = Math.max(this.shake, .5); this.stat.hits++; if (p.hp <= 0) { p.hp = 0; this.state = 'dead'; p.v = 0; $('#dead p').textContent = why + ' A falusiak segítettek talpra állítani, és a zsákod is megvan. A legutóbbi megállótól folytathatod.'; show('#dead', true); this.hudOn(false); this.audio.setMode('calm'); } }

  step(dt) {
    this.time += dt; U.uTime.value = this.time; const p = this.p, t = this.time, st = this.state; this.cool -= dt; this.whipT -= dt; this.throwA = (this.throwA || 0) - dt; this.hurt = Math.max(0, this.hurt - dt * 1.6); this.shake = Math.max(0, this.shake - dt * 1.3); this.warmGlow = Math.max(0, this.warmGlow - dt * .06);
    this.snowRGB = this.sky.cur.hs.clone().multiplyScalar(this.sky.cur.hi * .55).lerp(this.sky.cur.fog, .4).addScalar(.06).toArray();
    if (st === 'play') this.drive(dt); else if (st !== 'menu') p.v = damp(p.v, 0, 3, dt); if (st === 'end') p.s = Math.min(p.s + p.v * dt, T.LENGTH + 6);
    if (this.pack || this.wolves.length) this.updateWolves(dt); this.updateEvents(dt); this.projectiles(dt); this.place(dt);
    this.terrain.update(p.s); this.world.update(p.s, t, dt, this, this.sky.cur.win);
    this.camera(dt); this.sky.update(this.skyP ?? T.progress(p.s), this.cam, V(this.sled.position.x, this.sled.position.y, this.sled.position.z - 30), T.roadY(p.s) - 40); this.smokeC.copy(this.sky.cur.fog).lerp(this.sky.cur.hor, .4).multiplyScalar(1.05);
    this.forest.update(this.cam.position); this.snow.u.uC.value.copy(this.cam.position).addScaledVector(this.cam.getWorldDirection(V()), 13); this.snow.u.uCol.value.setRGB(...this.snowRGB).multiplyScalar(1.25).addScalar(.05); this.snow.u.uW.value.set(t * .6, 0, t * .3); this.trails.forEach(q => q.col.value.copy(this.sky.cur.hs).multiplyScalar(.32));
    this.puff.update(dt); this.glow.update(dt); this.lamps(); this.sounds(dt); if (st === 'play' || st === 'rest') this.hud();
    $('#frost').style.opacity = st === 'play' ? clamp((38 - p.wa) / 38) : 0; $('#hurt').style.opacity = this.hurt * .8; this.grade.uniforms.t.value = t % 10; this.grade.uniforms.w.value = this.warmGlow;
  }
  drive(dt) {
    const p = this.p, k = this.keys, L = k.KeyA || k.ArrowLeft, R = k.KeyD || k.ArrowRight; let up = k.KeyW || k.ArrowUp, dn = k.KeyS || k.ArrowDown, gal = (k.ShiftLeft || k.ShiftRight) && p.st > 2 && !dn, st = (R ? 1 : 0) - (L ? 1 : 0); const J = this.stick; if (J.on) { st = clamp(st + J.x, -1, 1); up ||= J.y > .3; dn ||= J.y < -.45; gal = (gal || J.y > .82) && p.st > 2 && !dn && !this.tired; if (p.st < 3) this.tired = true; } if (this.tired && p.st > 25) this.tired = false;
    if (this.auto2) [st, up, dn, gal] = this.pilot(); this.stat.t += dt; p.inv -= dt;
    const gr = (T.roadY(p.s + 4) - T.roadY(p.s - 2)) / 6, lake = T.lakeMask(p.s), deep = smooth(T.ROAD, T.LIMIT, Math.abs(p.u)); let tv = gal ? 17.5 : up ? 12.5 : p.v > 2.5 ? 9 : 0; if (dn) tv = 0; tv *= (1 - clamp(gr, -.1, .3) * 1.1) * (1 - deep * .5); if (p.wa < 1) tv *= .8;
    p.v = damp(p.v, tv, dn ? 1.5 - lake * .8 : tv > p.v ? .55 : .5, dt); if (dn && p.v < .4) p.v = 0; p.gal = damp(p.gal || 0, smooth(11.5, 14.5, p.v), 3, dt); p.st = clamp(p.st + (gal && p.v > 6 ? -9 : 5.5) * dt, 0, 100); if (p.st < 3 && gal) this.keys.ShiftLeft = false;
    const cold = lerp(.42, .72, T.mountainMask(p.s)); p.wa = clamp(p.wa - cold * dt, 0, 100); if (p.wa <= 0) { p.hp = Math.max(1, p.hp - 1.2 * dt); }
    p.st0 = damp(p.st0 || 0, st, 7, dt); const psiT = p.st0 * lerp(.62, .30, clamp(p.v / 17)); p.psi = damp(p.psi, psiT, lerp(5.5, 2.4, lake), dt);
    const curv = (T.roadSlope(p.s + 5) - T.roadSlope(p.s - 5)) / 10, grip = lerp(7, .95, lake); p.lat = damp(p.lat, p.v * Math.sin(p.psi) * 1.12, grip, dt); p.u += (p.lat - curv * p.v * p.v * .22) * dt; const lim = T.LIMIT - T.villageMask(p.s) * 2.2; if (Math.abs(p.u) > lim) { p.u = Math.sign(p.u) * lim; p.lat = 0; p.psi *= .9; }
    const c = T.roadLen(p.s); p.s += p.v * Math.cos(p.psi) / lerp(1, c, .8) * dt;
    // ütközések
    for (const o of this.world.obstacles) { if (o.hit || Math.abs(o.s - p.s) > 9 || (o.roll && !o.active)) continue; for (const [ds, w] of [[4.4, 1.05], [3.1, 1.05], [0, .72], [-1.2, .6]]) { const du = o.u - p.u - Math.sin(p.psi) * ds; if (Math.abs(o.s - p.s - ds) < Math.min(o.w, .9) + .35 && Math.abs(du) < o.w + w - .25) { this.crash(o, du); break; } } }
    // címzettek
    for (const q of this.world.recipients) if (!q.done && !q.passed && p.s - q.s > 14) { q.passed = true; q.p.mode = 'idle'; this.toast('Lemaradt egy levél', q.name + ' hiába várt.'); }
    // pihenő
    T.RESTS.forEach((q, i) => { if (this.restsDone[i]) return; const d = q.s - p.s; if (d < -24) { this.restsDone[i] = true; return; } if (Math.abs(d) < 23 && p.v < 1.3) this.rest(i); });
    // falvak
    for (const v of T.VILLAGES) if (!this.bellRung[v.s] && p.s > v.s - 125 && p.s < v.s) { this.bellRung[v.s] = 1; this.audio.church(); this.toast(v.name, v.final ? 'Megérkeztél. Az utolsó négy levél következik.' : v.rest ? 'Forralt bor és mézes sütemény vár a tűznél.' : 'Itt négyen várnak levelet.'); this.check = Math.max(this.check, v.s - 125); }
    T.WOLVES.forEach((w, i) => { if (!this.packsDone[i] && p.s > w.s) { this.packsDone[i] = true; this.spawnPack(w); } });
    if (p.s >= T.LENGTH) this.finish();
  }
  crash(o, du) { if (this.p.inv > 0) return; const p = this.p, soft = o.kind === 'drift' || o.kind === 'ball'; o.hit = true; o.v = V(Math.sign(du || 1) * (2 + p.v * .22), 2.5 + p.v * .16, -p.v * .75); o.vr = V(Math.random() * 4, Math.random() * 3, Math.random() * 4); const q = o.m.position; for (let i = 0; i < 60; i++) this.puff.emit(q.x + (Math.random() - .5) * 2, q.y + .5, q.z + (Math.random() - .5) * 2, (Math.random() - .5) * 7, Math.random() * 5.5, -p.v * .4 + (Math.random() - .5) * 6, 1.1, .2, .9, ...this.snowRGB, .8, 6, .6); if (soft) o.m.visible = false; const n = (o.kind === 'drift' ? 7 : o.kind === 'ball' ? 18 : 15) * (.6 + p.v / 22); p.v *= soft ? .55 : .3; p.rear = 1; this.audio.crash(); this.damage(n, 'Túl nagyot ütköztetek.'); }
  rest(i) {
    this.restsDone[i] = true; this.state = 'rest'; this.restI = i; this.p.st = 100; this.check = T.RESTS[i].s; this.keys = {}; this.hudOn(false); $('#rest h2').textContent = T.RESTS[i].name; $('#rest p').textContent = REST_TEXT[i]; $('#wine').disabled = $('#cake').disabled = false; show('#rest', true); $('#toast').classList.remove('on'); $('#prompt').classList.remove('on'); T.RESTS[i].people.forEach((q, j) => { q.mode = j === 0 ? 'hold' : j === 2 ? 'cheer' : 'wave'; });
  }
  finish() {
    this.state = 'end'; this.endT = 0; show('#hud', false); this.hudOn(false); this.world.crowd.forEach(c => { c.mode = 'cheer'; }); this.audio.church(); this.audio.chime(true); const s = this.stat, n = this.world.recipients.length, pts = s.letters * 100 + s.perfect * 50 + s.wolves * 30 + Math.max(0, 300 - s.hits * 30); let best = 0; try { best = +localStorage.getItem('szanko-best') || 0; if (pts > best) localStorage.setItem('szanko-best', pts); } catch { }
    const [h, d] = s.letters === n ? ['Minden levél célba ért', 'Ma este nincs ház a völgyben, ahol ne olvasnának fel egy levelet a gyertyafénynél. Boldog karácsonyt, postás!'] : s.letters >= n * .7 ? ['Megjött a karácsonyi posta', 'Szinte mindenki megkapta a levelét. A többit holnap, a harangszó után viszed ki.'] : ['Megérkeztél Karácsonyfalvára', 'Hosszú út volt. Több levél a zsákban maradt, de az ünnep még csak most kezdődik.'];
    setTimeout(() => { if (this.state !== 'end') return; $('#end h2').textContent = h; $('#end p').textContent = d; $('#end table').innerHTML = [['Kézbesített levél', `${s.letters} / ${n}`], ['Pontos dobás', s.perfect], ['Elűzött farkas', s.wolves], ['Ütközés, harapás', s.hits], ['Menetidő', `${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`], ['Pontszám', pts + (pts > best && best ? ' (új rekord)' : '')]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join(''); show('#end', true); }, 6500);
  }

  // ---------- farkasok ----------
  spawnPack(w) { this.pack = w; this.wolves = []; for (let i = 0; i < w.n; i++) { const al = w.alpha && i === 0, rig = al ? this.wolfRigs[6] : this.wolfRigs[i % 6], side = i % 2 ? 1 : -1; rig.obj.visible = true; this.wolves.push({ rig, al, s: this.p.s - 16 - i * 4, u: side * (14 + i * 2), side, hp: al ? 7 : 3, cd: 3 + i * 1.5, lunge: 0, stag: 0, off: [2.6 - (i >> 1) * 2.4, 4.2 + (i % 3) * .7], v: 14, yaw: 0, out: false }); } this.audio.setMode('wolf'); this.audio.howl(1); setTimeout(() => this.audio.howl(.7), 1300); this.toast(w.alpha ? 'A nagy farkas és falkája!' : 'Farkasok!', this.touch ? 'Dobd meg őket hógolyóval, a közelieket ostorral űzd el!' : 'Szóköz: hógolyó. F: ostorcsattintás a közeliekre.', 4.5); }
  updateWolves(dt) {
    const p = this.p; let alive = 0; const at = this.wolves.filter(w => w.lunge > 0).length;
    for (const w of this.wolves) {
      if (w.gone) continue; let ts, tu; const os = w.s, ou = w.u; w.stag -= dt;
      if (w.out) { w.side = w.dir; ts = w.s + 4; tu = w.u + w.dir * 10; w.s += (w.stag > .4 ? 3 : 5) * dt; w.u += w.dir * (w.stag > .4 ? 1.5 : 9) * dt; if (Math.abs(w.u - p.u) > 42 || Math.abs(w.s - p.s) > 60) { w.gone = true; w.rig.obj.visible = false; } }
      else {
        alive++; w.cd -= dt; ts = p.s + w.off[0]; tu = p.u + w.side * w.off[1];
        if (w.lunge > 0) { w.lunge -= dt; ts = p.s + 2.6; tu = p.u + w.side * 1.7; if (w.lunge <= 0) { if (Math.abs(w.u - p.u) < 2.6 && Math.abs(w.s - p.s - 2.6) < 2.6 && this.state === 'play') { this.damage(w.al ? 12 : 8, 'A farkasok túl erősek voltak.'); p.rear = .7; this.audio.neigh(); } w.cd = 3.2 + Math.random() * 3; } }
        else if (w.cd < 0 && at < 2 && w.stag < 0 && Math.abs(w.s - ts) < 4 && this.state === 'play') { w.lunge = 1.15; this.audio.growl(); }
        if (w.stag > 0) ts -= 9; const vm = p.v + 6.5; w.s += clamp((ts - w.s) * 1.8 + p.v * .9, w.stag > 0 ? 2 : 0, vm) * dt; w.u += clamp((tu - w.u) * (w.lunge > 0 ? 4 : 1.8), -8, 8) * dt; w.u = clamp(w.u, -24, 24);
        for (const o of this.wolves) if (o !== w && !o.gone) { const a = w.s - o.s, b = w.u - o.u, d = Math.hypot(a, b); if (d < 1.3 && d > .01) { w.s += a / d * dt * 2; w.u += b / d * dt * 2; } }
      }
      const x = T.roadX(w.s) + w.u, ox = T.roadX(os) + ou, dz = -(w.s - os), dx = x - ox, v = Math.hypot(dx, dz) / dt; if (v > .6) w.yaw = lerpA(w.yaw, Math.atan2(-dx, -dz), 1 - Math.exp(-8 * dt)); else w.yaw = lerpA(w.yaw, Math.atan2(-(this.team.position.x - x), -(this.team.position.z + w.s)), 1 - Math.exp(-4 * dt)); const o = w.rig.obj; T.pos(w.s, w.u, o.position); const jump = w.lunge > 0 ? Math.sin(clamp(1 - w.lunge / .5) * Math.PI) * .75 : 0; o.position.y += jump; const f = V(-Math.sin(w.yaw), 0, -Math.cos(w.yaw)), h1 = T.ground(o.position.x + f.x - T.roadX(-o.position.z - f.z), -o.position.z - f.z); o.rotation.set(clamp((h1 - o.position.y + jump) * .8, -.5, .5) + jump * .35, w.yaw, w.stag > .5 && w.out ? Math.sin((1.1 - w.stag) * 5) * 1.3 : 0); gait(w.rig, dt, clamp(v / 6), clamp((v - 5) / 4), this.time, w.lunge > 0 ? 0 : clamp(-w.side * .5)); if (v > 5 && Math.random() < dt * 12) this.puff.emit(o.position.x, o.position.y + .1, o.position.z, (Math.random() - .5) * 2, 1 + Math.random(), (Math.random() - .5) * 2, .6, .12, .45, ...this.snowRGB, .5, 4);
    }
    if (this.pack && !alive) { this.pack = null; this.audio.setMode('calm'); this.audio.chime(true); this.toast('Elűztétek a farkasokat!', 'A falka visszahúzódik az erdőbe.'); this.check = Math.max(this.check, this.p.s - 5); this.p.st = Math.min(100, this.p.st + 30); }
    if (this.wolves.every(w => w.gone)) this.wolves = [];
  }
  updateEvents(dt) {
    const p = this.p;
    for (const o of this.world.obstacles) {
      if (o.hit && o.v) { o.v.y -= 12 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += o.vr.x * dt; o.m.rotation.y += o.vr.y * dt; const z = o.m.position.z, g = T.height(o.m.position.x, z) - .1; if (o.m.position.y < g) { o.m.position.y = g; o.v.multiplyScalar(.5); o.v.y = Math.abs(o.v.y) * .4; o.vr.multiplyScalar(.6); if (o.v.length() < .5) o.v = null; } }
      if (o.roll && !o.hit && this.state === 'play') { const d = o.s - p.s; if (!o.active && d < 78 && d > 20) { o.active = true; o.m.visible = true; o.vu = -30 / (d / Math.max(9, p.v)) * (.85 + Math.random() * .35); } if (o.active) { o.u += o.vu * dt; T.pos(o.s, o.u, o.m.position); o.m.position.y += 1.2; o.m.rotation.z -= o.vu * dt / 1.4; if (Math.random() < dt * 30) this.puff.emit(o.m.position.x, o.m.position.y - 1, o.m.position.z, (Math.random() - .5) * 2, 1.5, (Math.random() - .5) * 2, .8, .3, .9, ...this.snowRGB, .6, 4); if (o.u < -26) { o.active = false; o.hit = true; o.m.visible = false; } } }
    }
    if (this.state !== 'play') return;
    for (const d of this.world.deerAt) if (!d.done && d.s - p.s < 62 && d.s - p.s > 25) { d.done = true; const side = Math.random() < .5 ? 1 : -1; this.deerRun = { s: d.s, u: side * 32, vu: -side * 32 / (62 / Math.max(8, p.v)) * (.95 + Math.random() * .3) }; }
    const q = this.deerRun, o = this.deer.obj; o.visible = !!q; if (q) { q.u += q.vu * dt; T.pos(q.s, q.u, o.position); o.rotation.y = q.vu > 0 ? -Math.PI / 2 : Math.PI / 2; gait(this.deer, dt, 1, 1, this.time); o.position.y += Math.max(0, Math.sin(this.deer.phase)) * .3; if (Math.abs(q.s - p.s - 2.5) < 2.8 && Math.abs(q.u - p.u) < 1.7 && p.inv <= 0) { p.v *= .4; p.rear = 1; this.audio.neigh(); this.damage(12, 'Egy szarvas ugrott elétek.'); } if (Math.abs(q.u) > 45 || q.s < p.s - 30) this.deerRun = null; }
  }
  projectiles(dt) {
    for (const b of this.balls) { if (b.t >= 1) continue; b.t += dt / b.d; if (b.w && !b.w.gone) b.to.copy(b.w.rig.obj.position).add(V(0, .6, 0)); const k = clamp(b.t); b.m.position.lerpVectors(b.from, b.to, k); b.m.position.y += Math.sin(k * Math.PI) * b.d * 1.6; if (b.t >= 1) { b.m.visible = false; if (b.w && !b.w.out) this.hitWolf(b.w, b.w.lunge > 0 ? 2 : 1); else for (let i = 0; i < 12; i++) this.puff.emit(b.to.x, b.to.y + .1, b.to.z, (Math.random() - .5) * 3, Math.random() * 2.5, (Math.random() - .5) * 3, .6, .1, .3, ...this.snowRGB, .8, 7); } }
    for (const m of this.mail) { if (m.t >= 1) continue; m.t += dt / .62; const k = clamp(m.t); m.m.position.lerpVectors(m.from, m.to, k); m.m.position.y += Math.sin(k * Math.PI) * 1.5; m.m.rotation.set(k * 5, k * 9, 0); if (Math.random() < .8) this.glow.emit(m.m.position.x, m.m.position.y, m.m.position.z, 0, .2, 0, .8, .14, .02, 2.6, 1.5, .4, .9); if (m.t >= 1) { m.m.visible = false; const q = m.q; q.p.mode = 'cheer'; setTimeout(() => { q.p.mode = 'wave'; }, 5000); this.stat.letters++; if (m.perf) this.stat.perfect++; this.p.wa = Math.min(100, this.p.wa + 4); this.audio.chime(); this.toast(q.name + (m.perf ? ' (telitalálat!)' : ''), '„' + q.text + '”', 4); for (let i = 0; i < 40; i++) this.glow.emit(m.to.x, m.to.y + .3, m.to.z, (Math.random() - .5) * 3.5, Math.random() * 3.5, (Math.random() - .5) * 3.5, 1.3, .11, .02, 3, 1.7, .5, 1, 3, .8); } }
  }

  place(dt) {
    const p = this.p, S = this.sled, H = this.team, t = this.time; T.pos(p.s, p.u, S.position); const ty = T.roadYaw(p.s) - p.psi; p.yaw = dt ? lerpA(p.yaw, ty, 1 - Math.exp(-7 * dt)) : ty; if (this.snapCam) p.yaw = ty; const hy = T.roadYaw(p.s + 4) - p.psi * 1.25;
    const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), g = (x, z) => T.ground(x - T.roadX(-z), -z), h1 = g(S.position.x + f.x * 1.3, S.position.z + f.z * 1.3), h0 = g(S.position.x - f.x * 1.5, S.position.z - f.z * 1.5), rx = -f.z, rz = f.x, hr = g(S.position.x + rx * .6, S.position.z + rz * .6), hl = g(S.position.x - rx * .6, S.position.z - rz * .6);
    S.position.y = (h1 + h0) / 2 + .0 + Math.sin(t * 23) * .006 * Math.min(1, p.v / 8); S.rotation.set(Math.atan2(h1 - h0, 2.8), p.yaw, Math.atan2(hr - hl, 1.2) - p.psi * .12 - (p.lat || 0) * .006);
    const D = 3.75; H.position.set(S.position.x + f.x * D, 0, S.position.z + f.z * D); H.position.y = g(H.position.x, H.position.z); const F = V(-Math.sin(hy), 0, -Math.cos(hy)), a = g(H.position.x + F.x, H.position.z + F.z), b = g(H.position.x - F.x, H.position.z - F.z); p.rear = Math.max(0, p.rear - dt * 1.1); const re = Math.sin(clamp(p.rear) * Math.PI) * .32; H.rotation.set(Math.atan2(a - b, 2) + re, hy, 0); H.position.y += re * .5;
    const gl = p.gal || 0; let i = 0; for (const h of this.horses) { const o = h.phase; gait(h, dt, clamp(p.v / 4), gl, t + i * 3, (p.st0 || 0) * -.3); if (Math.floor(o / Math.PI) !== Math.floor(h.phase / Math.PI) && p.v > .5) { this.audio.hoof(i ? .7 : 1); const q = h.obj.localToWorld(V(0, 0, .2)); for (let k = 0; k < 2 + gl * 5; k++) this.puff.emit(q.x + (Math.random() - .5) * .5, q.y + .06, q.z + (Math.random() - .5), (Math.random() - .5) * 2, 1 + Math.random() * 1.6, f.z * -1 * Math.random() * 2, .7, .07, .3, ...this.snowRGB, .65, 5); } if (Math.random() < dt * (3 + p.v * .4)) { const q = h.b.head.localToWorld(V(0, -.36, -.5)); this.puff.emit(q.x, q.y, q.z, f.x * p.v * .7, .25, f.z * p.v * .7, 1.1, .1, .75, ...this.snowRGB, .3, 0, 1.4); } i++; }
    pose(this.driver, this.throwA > 0 ? 'throw' : 'drive', t); if (p.v > 2) { const n = p.v * dt * 5; for (const s of [-.56, .56]) for (let k = 0; k < n; k++) if (Math.random() < .8) this.puff.emit(S.position.x + rx * s - f.x * 1.4 * (Math.random()), S.position.y + .07, S.position.z + rz * s - f.z * 1.4 * Math.random(), rx * s * 2 + (Math.random() - .5), .6 + Math.random() * .1 * p.v, rz * s * 2 + (Math.random() - .5), .75, .08, .5, ...this.snowRGB, .5, 3.2); this.trails.forEach(q => q.push(S.position.x - f.x * 1.9, S.position.y - S.rotation.x * 1.9, S.position.z - f.z * 1.9, rx, rz)); }
    S.updateMatrixWorld(true); H.updateMatrixWorld(true); this.reins.forEach((l, i) => { const h = this.horses[i >> 1], s = i % 2 ? 1 : -1, A = S.localToWorld(V(s * .12, 1.28, -.18)), B = h.b.head.localToWorld(V(s * .075, -.34, -.38)), P = l.geometry.attributes.position; for (let k = 0; k < 16; k++) { const q = k / 15, x = lerp(A.x, B.x, q), y = lerp(A.y, B.y, q) - Math.sin(q * Math.PI) * .13, z = lerp(A.z, B.z, q); P.setXYZ(k * 2, x, y + .013, z); P.setXYZ(k * 2 + 1, x, y - .013, z); } P.needsUpdate = true; });
  }
  camera(dt) {
    const p = this.p, c = this.cam, S = this.sled.position, t = this.time; let P, L, fov = 58, k = 5;
    if (this.state === 'menu') { const a = Math.sin(t * .07) * .32 - .62; P = V(S.x + Math.sin(a) * 10.5, S.y + 2.0 + Math.sin(t * .11) * .25, S.z - 5.5 - Math.cos(a) * 9.0); P.y = Math.max(P.y, T.height(P.x, P.z) + 1.2); L = V(S.x + .6, S.y + 1.9, S.z - 1); fov = 46; const asp = innerWidth / innerHeight > 1.2; const W = innerWidth, H = innerHeight; c.setViewOffset(W, H, asp ? -W * .17 : 0, H * .13, W, H); }
    else if (this.state === 'rest') { const q = T.RESTS[this.restI], O = T.pos(q.s + 3, q.side * 9.8, V()), a = T.roadYaw(q.s) + q.side * (Math.PI / 2) + Math.sin(t * .16) * .4 + .25 * q.side; P = V(O.x + Math.sin(a) * 9.5, O.y + 2.5, O.z + Math.cos(a) * 9.5); if (q.side > 0) P.set(O.x - 9.2 + Math.sin(t * .15) * 1.2, O.y + 2.6, O.z - 3 + Math.sin(t * .11) * 2); else P.set(O.x + 9.2 + Math.sin(t * .15) * 1.2, O.y + 2.6, O.z - 3 + Math.sin(t * .11) * 2); L = O.add(V(0, 1.0, 1)); fov = 50; k = 1.8; }
    else if (this.state === 'end') { this.endT += dt; const F = this.world.finalTree, a = .15 + Math.sin(this.endT * .09) * .6; P = V(F.x + Math.sin(a) * 27, F.y + 3.6 + this.endT * .05, F.z + Math.cos(a) * 27); L = V(F.x, F.y + 7.5, F.z); fov = 56; k = .9; }
    else { const y = lerpA(p.yaw, T.roadYaw(p.s + 9), .55), f = V(-Math.sin(y), 0, -Math.cos(y)), m = this.camMode, D = [9.2, 5.6, -.0][m], h = [4.0, 2.9, 2.35][m]; P = V(S.x - f.x * D, S.y + h, S.z - f.z * D); if (m < 2) { const q = T.height(P.x, P.z) + 1.5; if (P.y < q) P.y = q; const gr = T.roadY(p.s + 14) - S.y; P.y -= clamp(gr * .22, -1.6, 1); } const s2 = p.s + 13, A = V(S.x + f.x * 12, T.roadY(s2) * .6 + S.y * .4 + 1.55, S.z + f.z * 12); L = A; fov = 58 + clamp((p.v - 9) / 9) * 11 + clamp(1.1 - c.aspect) * 18; k = 7; if (m === 2) k = 40; }
    if (this.state !== 'menu' && c.view) { c.clearViewOffset(); c.aspect = innerWidth / innerHeight; } if (this.snapCam || this.state !== this.camS && this.state === 'menu') { this.camP.copy(P); this.camT.copy(L); this.snapCam = false; c.fov = fov; } this.camS = this.state; const e = 1 - Math.exp(-k * dt); this.state === 'play' && this.camMode < 2 ? (this.camP.x += (P.x - this.camP.x) * e, this.camP.z = P.z + (this.camP.z - P.z) * (1 - e) * .9, this.camP.y += (P.y - this.camP.y) * e) : this.camP.lerp(P, e); this.camT.lerp(L, 1 - Math.exp(-(k + 3) * dt)); c.position.copy(this.camP); const sh = this.shake * this.shake; c.position.x += Math.sin(t * 51) * sh * .4; c.position.y += Math.sin(t * 43) * sh * .4; c.lookAt(this.camT); c.rotation.z += -(p.st0 || 0) * .012 * (this.state === 'play'); c.fov = damp(c.fov, fov, 2.5, dt); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  lamps() { const G = this.sky.cur.win, S = this.sled, l = this.lights, n = clamp((G - .7) / 1.2); l[0].position.copy(S.localToWorld(V(0, 2.0, -2.2))); l[0].intensity = (3 + 13 * n) * (1 + .05 * Math.sin(this.time * 13)); l[0].distance = 26; const c = this.state === 'rest' || this.state === 'end' ? S.position : S.localToWorld(V(0, 0, -7)), a = this.world.lamps.map(q => [q, q.distanceToSquared(c)]).filter(q => q[1] < 1600).sort((x, y) => x[1] - y[1]); for (let i = 1; i < 4; i++) { const q = a[i - 1]; if (q) { l[i].position.copy(q[0]); l[i].position.y += .2; l[i].intensity = (8 + 34 * n) * smooth(1600, 700, q[1]); } else l[i].intensity = 0; } }
  sounds(dt) { const p = this.p, f = Math.min(...this.world.fires.map(q => q.distanceTo(this.sled.position))); this.audio.env(p.v, clamp(.35 + T.mountainMask(p.s) * .65 - T.villageMask(p.s) * .2), clamp(1 - f / 22)); if (this.pack && Math.random() < dt * .14) this.audio.howl(.5); else if (!this.pack && this.state === 'play') { const w = T.WOLVES.find(w => w.s > p.s && w.s - p.s < 190); if (w && Math.random() < dt * .12) this.audio.howl(.35); } }
  hud() {
    const p = this.p, B = (q, v) => { const e = $(q); e.querySelector('b').style.width = v + '%'; e.classList.toggle('low', v < 25); }; B('#b-hp', p.hp); B('#b-st', p.st); B('#b-wa', p.wa); $('#speed span').textContent = Math.round(p.v * 3.6); $('#lc').textContent = this.stat.letters; const k = T.progress(p.s) * 100; $('#route .fill').style.width = k + '%'; $('.me').style.left = k + '%'; document.querySelectorAll('#route .v').forEach(e => e.classList.toggle('on', p.s > +e.dataset.s - 100)); const nx = T.VILLAGES.find(v => v.s > p.s - 90) || T.VILLAGES[4], d = nx.s - 100 - p.s, near = Math.abs(nx.s - p.s) < 110; $('#where').textContent = near ? nx.name : `${nx.name}, ${d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.max(10, Math.round(d / 10) * 10) + ' m'}`;
    let m = ''; const q = this.state === 'play' && this.nextRec(), R = T.RESTS.findIndex((r, i) => !this.restsDone[i] && r.s - p.s < 75 && r.s - p.s > -22); $('#a-mail').classList.toggle('ready', !!q); $('#a-whip').classList.toggle('off', this.whipT > 0); if (q) m = this.touch ? `Levél: ${q.name}` : `<kbd>E</kbd>${q.name}`; else if (R >= 0 && this.state === 'play') m = this.touch ? 'Húzd lefelé: állj meg a tűznél' : '<kbd>S</kbd>Lassíts, és állj meg a tűznél'; if (m !== this.lastM) { this.lastM = m; if (m) $('#prompt').innerHTML = m; $('#prompt').classList.toggle('on', !!m); }
    const n = this.wolves.filter(w => !w.out).length; show('#wolf', !!this.pack); if (this.pack) $('#wolf').innerHTML = `<b>${n} farkas</b><br>${this.whipT > 0 ? 'Ostor: ' + Math.ceil(this.whipT) + ' mp' : this.touch ? 'Ostor kész' : 'Ostor kész (F)'}`; const w = this.target(), e = $('#mark'); if (w) { const v = w.rig.obj.position.clone().add(V(0, .6, 0)).project(this.cam); const on = v.z < 1 && Math.abs(v.x) < 1; e.style.opacity = on ? 1 : 0; e.style.left = (v.x * .5 + .5) * innerWidth + 'px'; e.style.top = (-v.y * .5 + .5) * innerHeight + 'px'; e.classList.toggle('hot', w.lunge > 0); } else e.style.opacity = 0;
  }
  pilot() { // önvezetés teszteléshez (?auto)
    const p = this.p; let best = 0, bs = -1e9; for (let u = -4.8; u <= 4.8; u += .6) { let s = -Math.abs(u) * .15 - Math.abs(u - p.u) * .3; for (const o of this.world.obstacles) if (!o.hit && o.s - p.s > -3 && o.s - p.s < 38) { const uu = o.roll ? (o.active ? o.u + o.vu * (o.s - p.s) / Math.max(p.v, 5) : 99) : o.u; const g = Math.abs(uu - u) - o.w - 1.3; if (g < 0) s -= 10 + (38 - (o.s - p.s)) * .3; } if (s > bs) { bs = s; best = u; } }
    if (this.pack) { this.throwBall(); if (this.whipT < 0) this.whip(); } const q = this.nextRec(); if (q && Math.abs(q.s - p.s - 1) < 5) this.deliver(); const R = T.RESTS.findIndex((r, i) => !this.restsDone[i] && r.s - p.s < 26 && r.s - p.s > -14), e = best - p.u; return [clamp(e * .9, -1, 1), true, R >= 0, false];
  }
  render() { const s = this.sky.sun.shadow; this.fr = (this.fr || 0) + 1; if (!s.autoUpdate && this.fr % 2) s.needsUpdate = true; this.comp.render(); }
}
function lerpA(a, b, t) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; }

const G = new Game(); if (params.has('dev')) window.G = G, window.THREE = THREE, window.T = T; if (params.has('auto')) G.auto2 = true;
G.init().catch(e => { console.error(e); $('#load').className = 'err'; $('#load').innerHTML = '<span>A játék nem tudott elindulni. WebGL2-t támogató böngésző szükséges hozzá.</span><small>' + String(e.message || e).replace(/</g, '&lt;') + '</small>'; });
