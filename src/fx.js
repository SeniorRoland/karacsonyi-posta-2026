import * as THREE from 'three';
import { U, canvas, tex } from './materials.js';
import { TAU, rng } from './util.js';

export class Snowfall {
  constructor(scene, n = 14000) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), q = new Float32Array(n * 2), r = rng(2); for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); q.set([r(), r()], i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 2));
    this.u = { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uH: { value: 800 }, uW: { value: new THREE.Vector3() }, uSnow: { value: 1 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute vec2 q; uniform float uTime,uH,uSnow; uniform vec3 uC,uW; varying float vA; void main(){ vec3 B=vec3(56.,30.,56.); vec3 p=position*B; p.y-=uTime*(1.1+q.x*1.3); p.x+=sin(uTime*(.5+q.y)+q.x*40.)*.7+uW.x; p.z+=cos(uTime*(.4+q.x)+q.y*40.)*.7+uW.z; p=mod(p-uC,B)-B*.5+uC; vec4 mv=viewMatrix*vec4(p,1.); float d=-mv.z; float s=(.035+.05*q.y*q.y); gl_PointSize=clamp(s*uH/max(d,.4),1.,26.); vA=(1.-smoothstep(17.,28.,length(p-uC)))*smoothstep(.5,2.2,d)*(d<4.?.45:.9); if(q.x>uSnow) vA=0.; gl_Position=projectionMatrix*mv; }`, fragmentShader: 'varying float vA; uniform vec3 uCol; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.1,d)*vA; if(a<.01) discard; gl_FragColor=vec4(uCol,a); }' });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
}
// CPU-s részecskekészlet (hófröccs, füst, pára, szikra)
export class Particles {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.d = Array.from({ length: n }, () => ({ life: 0 }));
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.s, 1)); this.u = { uH: { value: 800 } };
    const t = tex(canvas(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }), { repeat: false, srgb: false });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...this.u, t: { value: t } }, vertexShader: 'attribute vec4 col; attribute float sz; uniform float uH; varying vec4 vC; void main(){ vC=col; vec4 mv=viewMatrix*vec4(position,1.); gl_PointSize=sz>0.?min(sz*uH/max(-mv.z,.3),420.):0.; vC.a*=smoothstep(.4,2.5,-mv.z); gl_Position=projectionMatrix*mv; }', fragmentShader: 'uniform sampler2D t; varying vec4 vC; void main(){ float a=texture2D(t,gl_PointCoord).a*vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb,a); }' });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) { const q = this.d[this.i]; Object.assign(q, { x, y, z, vx, vy, vz, life, max: life, s0, s1, r, g, b, a, grav, drag }); this.i = (this.i + 1) % this.n; }
  update(dt) {
    for (let i = 0; i < this.n; i++) { const q = this.d[i]; if (q.life <= 0) { this.s[i] = 0; continue; } q.life -= dt; const k = 1 - Math.max(0, q.life) / q.max, f = Math.exp(-q.drag * dt); q.vy -= q.grav * dt; q.vx *= f; q.vy *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; this.p.set([q.x, q.y, q.z], i * 3); this.s[i] = q.s0 + (q.s1 - q.s0) * k; this.c.set([q.r, q.g, q.b, q.a * Math.min(1, k * 10) * (1 - k)], i * 4); }
    for (const a of ['position', 'col', 'sz']) this.g.attributes[a].needsUpdate = true;
  }
  clear() { for (const q of this.d) q.life = 0; }
}
// friss nyom a szán talpai mögött
export class Trail {
  constructor(scene, off, w, n = 150) { this.n = n; this.off = off; this.w = w; this.pts = []; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 6); this.a = new Float32Array(n * 2); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.a, 1)); const I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(I); this.col = { value: new THREE.Color() };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, uniforms: { c: this.col }, vertexShader: 'attribute float al; varying float a; void main(){ a=al; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying float a; uniform vec3 c; void main(){ gl_FragColor=vec4(c,a*.3); }' })); this.m.frustumCulled = false; this.m.renderOrder = 2; scene.add(this.m); }
  push(x, y, z, rx, rz) { const l = this.pts[0]; if (l && Math.hypot(l[0] - x, l[2] - z) < .5) return; if (l && Math.hypot(l[0] - x, l[2] - z) > 8) this.pts.length = 0; this.pts.unshift([x, y, z, rx, rz]); if (this.pts.length > this.n) this.pts.pop(); for (let i = 0; i < this.n; i++) { const q = this.pts[Math.min(i, this.pts.length - 1)], o = this.off; for (const [j, e] of [[0, -this.w], [1, this.w]]) this.p.set([q[0] + q[3] * (o + e), q[1] + .025, q[2] + q[4] * (o + e)], (i * 2 + j) * 3); this.a[i * 2] = this.a[i * 2 + 1] = i < this.pts.length ? 1 - i / this.n : 0; } this.g.attributes.position.needsUpdate = this.g.attributes.al.needsUpdate = true; }
}
