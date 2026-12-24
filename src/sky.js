import * as THREE from 'three';
import { U } from './materials.js';
import { clamp, lerp, ridged, fbm, smooth } from './util.js';
import { std } from './materials.js';
import { terrainFragment } from './terrain.js';

const c = h => new THREE.Color(h);
// Napszakok az út mentén: aranyló délután → naplemente → kék óra → holdfény → sarki fény
const T = [
  { t: 0, elev: .27, sun: c(0xffd9a0), si: 4.2, moon: 0, zen: c(0x2f69b0), hor: c(0xc6d7e6), glow: c(0xffc98a), gi: .55, fog: c(0xaec4da), sf: c(0x8a5a2c), fd: .00085, hs: c(0x86aee0), hg: c(0xb9c4d6), hi: 1.25, stars: 0, aur: 0, exp: .72, win: .75, cloud: .75 },
  { t: .17, elev: .17, sun: c(0xffb868), si: 4.0, moon: 0, zen: c(0x2c559c), hor: c(0xe6c9ae), glow: c(0xffa552), gi: .9, fog: c(0xb4b4c8), sf: c(0xa85a22), fd: .00095, hs: c(0x7c9cd6), hg: c(0xb0aebf), hi: 1.15, stars: 0, aur: 0, exp: .76, win: 1.1, cloud: .9 },
  { t: .33, elev: .075, sun: c(0xff8344), si: 3.2, moon: 0, zen: c(0x22376f), hor: c(0xe89a78), glow: c(0xff6a30), gi: 1.2, fog: c(0x8f7d9c), sf: c(0xa84420), fd: .0011, hs: c(0x6276b8), hg: c(0x8d7f9c), hi: 1.1, stars: .12, aur: 0, exp: .86, win: 1.5, cloud: 1 },
  { t: .47, elev: .0, sun: c(0xd0604a), si: .5, moon: 0, zen: c(0x101f4c), hor: c(0x8a5f8c), glow: c(0xd2486a), gi: .8, fog: c(0x4b4c7c), sf: c(0x5a2440), fd: .0013, hs: c(0x4a62ae), hg: c(0x4c507c), hi: 1.15, stars: .5, aur: 0, exp: 1.02, win: 1.8, cloud: .8 },
  { t: .56, elev: -.1, sun: c(0x000000), si: 0, moon: 1.1, zen: c(0x081433), hor: c(0x33477c), glow: c(0x40406a), gi: .2, fog: c(0x26375f), sf: c(0x182544), fd: .00125, hs: c(0x3a56a0), hg: c(0x323f66), hi: 1.0, stars: .9, aur: .1, exp: 1.12, win: 2, cloud: .5 },
  { t: .72, elev: -.2, sun: c(0x000000), si: 0, moon: 1.9, zen: c(0x050e28), hor: c(0x213a68), glow: c(0x20304c), gi: .1, fog: c(0x1c3157), sf: c(0x1b2c4c), fd: .0011, hs: c(0x33539a), hg: c(0x28365a), hi: .95, stars: 1, aur: 1, exp: 1.2, win: 2, cloud: .3 },
  { t: 1, elev: -.3, sun: c(0x000000), si: 0, moon: 2.0, zen: c(0x050d27), hor: c(0x24396a), glow: c(0x20304c), gi: .1, fog: c(0x1f3158), sf: c(0x1b2c4c), fd: .0012, hs: c(0x3550a0), hg: c(0x2b385e), hi: 1, stars: 1, aur: .75, exp: 1.2, win: 2, cloud: .35 },
];

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.cur = {}; for (const k in T[0]) this.cur[k] = T[0][k].isColor ? T[0][k].clone() : T[0][k];
    this.uniforms = { ...U, zen: { value: this.cur.zen }, hor: { value: this.cur.hor }, glow: { value: this.cur.glow }, gi: { value: 1 }, stars: { value: 0 }, aur: { value: 0 }, sunD: { value: new THREE.Vector3() }, moonD: { value: new THREE.Vector3(.42, .40, -.85).normalize() }, moonI: { value: 0 }, cloud: { value: 1 }, sunC: { value: this.cur.sun }, uEnv: { value: 0 } };
    const mat = this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix)*position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 zen,hor,glow,sunD,moonD,sunC; uniform float gi,stars,aur,moonI,cloud,uTime,uEnv; uniform sampler2D uNoise;
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float fb(vec2 p){ return texture2D(uNoise,p).b*.6+texture2D(uNoise,p*2.7+.3).b*.28+texture2D(uNoise,p*6.1+.7).b*.12; }
      void main(){
        vec3 d=normalize(vD); float y=max(d.y,0.); 
        vec3 col=mix(hor,zen,1.-exp(-y*3.6)); 
        float s=max(dot(d,sunD),0.);
        float hz=exp(-y*5.);
        col+=glow*gi*(pow(s,5.)*.55*hz+pow(s,28.)*.5+pow(s,220.)*1.2);
        // csillagok
        if(stars>0.01&&uEnv<.5){ vec3 q=d*170.; vec3 c=floor(q); float r=h31(c); if(r>.985){ vec3 o=vec3(h31(c+1.),h31(c+2.),h31(c+3.))*.6+.2; float dd=length(fract(q)-o); float m=pow(h31(c+5.),6.)*5.+.45; float tw=.75+.25*sin(uTime*(2.+r*40.)+r*900.); col+=mix(vec3(.7,.82,1.),vec3(1.,.85,.65),h31(c+7.))*smoothstep(.17,.0,dd)*m*tw*stars*smoothstep(.02,.3,d.y);} 
          float mw=exp(-pow(dot(d,normalize(vec3(.75,.35,.45))),2.)*18.); col+=vec3(.10,.12,.2)*mw*fb(d.xz*.6+d.y*.4)*stars*smoothstep(.05,.4,d.y)*1.1; }
        // sarki fény
        if(aur>0.01&&d.y>.03){ vec3 a=vec3(0.); for(int i=0;i<14;i++){ float f=float(i)/14.; vec2 p=d.xz/(d.y+.12)*(1.+f*.55); float n=texture2D(uNoise,p*vec2(.022,.05)+vec2(uTime*.0016,uTime*.0007)).b; float n2=texture2D(uNoise,p*vec2(.16,.03)+vec2(-uTime*.004,.3)).b; float r=smoothstep(.09,.0,abs(n-.52))*(.35+1.3*smoothstep(.35,.75,n2)); a+=r*mix(vec3(.10,.95,.45),vec3(.45,.2,.85),f*1.1)*exp(-f*2.); }
          col+=a*.12*aur*smoothstep(.03,.28,d.y)*(1.-smoothstep(.75,1.,d.y)); }
        // hold
        float m=dot(d,moonD); if(moonI>.01){ float disc=smoothstep(.99945,.99955,m); vec2 mp=(d-moonD*m).xy*26.; col=mix(col,vec3(2.6,2.55,2.3)*(.72+.5*texture2D(uNoise,mp*.35).b),disc*min(moonI,1.)); col+=vec3(.42,.52,.75)*(pow(max(m,0.),900.)*.7+pow(max(m,0.),60.)*.16+pow(max(m,0.),8.)*.07)*min(moonI,1.); }
        // nap
        if(sunD.y>-.02&&uEnv<.5) col+=sunC*smoothstep(.99965,.9999,s)*14.;
        // felhők
        vec2 cp=d.xz/(y+.18); float n=fb(cp*.055+uTime*.00025); float cov=smoothstep(.5,.72,n)*cloud*smoothstep(.0,.12,d.y);
        float thick=smoothstep(.5,.85,fb(cp*.055+uTime*.00025+sunD.xz*.012));
        vec3 lit=mix(hor*1.05,glow*1.1*gi+hor*.75,clamp(.25+pow(s,2.5),0.,1.)); vec3 cc=mix(lit,mix(zen,hor,.45),thick*.75);
        col=mix(col,cc,cov*.8);
        gl_FragColor=vec4(col,1.);
      }`,
    });
    const g = new THREE.SphereGeometry(1, 48, 32);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);
    this.envScene = new THREE.Scene(); const em = new THREE.Mesh(g, mat); em.scale.setScalar(50); em.frustumCulled = false; this.envScene.add(em);
    const gnd = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12, 0, Math.PI * 2, Math.PI * .52, Math.PI * .48), this.gndMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide })); this.envScene.add(gnd);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    const sh = this.sun.shadow; sh.mapSize.set(3072, 3072); sh.camera.left = sh.camera.bottom = -62; sh.camera.right = sh.camera.top = 62; sh.camera.near = 1; sh.camera.far = 420; sh.bias = -.0006; sh.normalBias = .06; sh.radius = 2.2;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, .001);
    this.lastEnv = -9; this.dir = new THREE.Vector3(); this.renderer = renderer;
    this.makeBackdrop(scene);
  }
  makeBackdrop(scene) {
    const A = 560, R = 46, p = [], idx = [], dat = [];
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
      const a = i / A * Math.PI * 2, rr = 1050 + 3600 * Math.pow(j / R, 1.25), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const e = smooth(1050, 2900, rr), n = Math.pow(ridged(x / 1500 + 8, z / 1500 + 2, 7), .8), big = fbm(x / 1900, z / 1900, 2);
      p.push(x, -150 + e * (n * 800 + big * 420 + 40) + smooth(1050, 1500, rr) * 60, z); dat.push(999, 0, 0, 1);
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aData', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); g.computeVertexNormals();
    const m = std({ roughness: .95, side: THREE.DoubleSide }, terrainFragment(true)); m.defines.FOG_K = '.36';
    this.back = new THREE.Mesh(g, m); this.back.frustumCulled = false; scene.add(this.back);
  }
  update(p, camera, focus, baseY) {
    let i = 0; while (i < T.length - 2 && p > T[i + 1].t) i++;
    const a = T[i], b = T[i + 1], k = clamp((p - a.t) / (b.t - a.t)), q = this.cur;
    for (const n in a) if (a[n].isColor) q[n].lerpColors(a[n], b[n], k); else q[n] = lerp(a[n], b[n], k);
    const u = this.uniforms; u.gi.value = q.gi; u.stars.value = q.stars; u.aur.value = q.aur; u.moonI.value = q.moon; u.cloud.value = q.cloud;
    u.sunD.value.set(-.5, q.elev, -.86).normalize();
    const moon = q.moon > q.si * .5; this.dir.copy(moon ? u.moonD.value : u.sunD.value); if (!moon) { this.dir.y = Math.max(this.dir.y, .07); this.dir.normalize(); }
    this.sun.color.copy(moon ? new THREE.Color(0xa9c4ff) : q.sun); this.sun.intensity = moon ? q.moon : q.si;
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.dir, 230);
    // texelre igazítás, hogy ne remegjen az árnyék
    this.sun.position.x = Math.round(this.sun.position.x * 8) / 8; this.sun.position.z = Math.round(this.sun.position.z * 8) / 8;
    this.hemi.color.copy(q.hs); this.hemi.groundColor.copy(q.hg); this.hemi.intensity = q.hi;
    this.scene.fog.color.copy(q.fog); this.scene.fog.density = q.fd;
    U.uSunFog.value.copy(q.sf); U.uSunDirW.value.copy(this.dir); U.uSunDirV.value.copy(this.dir).transformDirection(camera.matrixWorldInverse);
    U.uGlow.value = q.win; U.uSparkle.value = moon ? .9 : 1.6;
    this.renderer.toneMappingExposure = q.exp;
    this.back.position.set(camera.position.x, baseY, camera.position.z);
    if (Math.abs(p - this.lastEnv) > .03) {
      this.lastEnv = p; u.uEnv.value = 1; this.gndMat.color.copy(q.hg).multiplyScalar(.5);
      const rt = this.pmrem.fromScene(this.envScene, .02, .1, 100); u.uEnv.value = 0;
      this.scene.environment = rt.texture; this.scene.environmentIntensity = .55; if (this.rt) this.rt.dispose(); this.rt = rt;
    }
  }
}
