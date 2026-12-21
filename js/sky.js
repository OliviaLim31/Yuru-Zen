// Sky, sun, moon and how the light of one day falls on the garden.
import * as THREE from 'three';
import { lerp, smooth, clamp, V } from './util.js';
import { U, NOISE, glowers, setInteriorEnv } from './mats.js';

// hour, zenith, middle, horizon, light colour, light power, sky power, exposure, mist, mist colour, warmth
const K = [
  [0, '#060b1c', '#0c1530', '#1d2a4a', '#a9c0ff', 1.7, .62, 1.22, .22, '#1c2740', .10],
  [4.6, '#101a3a', '#2c355f', '#7d6a80', '#8fa6e8', .5, .45, 1.15, .55, '#4d5068', .10],
  [6, '#5f86b8', '#b7c4d2', '#ffd9b0', '#ffc894', 3.4, .6, 1.08, .42, '#e9dccb', .18],
  [8.5, '#4d8fd0', '#a5cbe8', '#f1efe2', '#fff0d6', 5.4, .66, 1.0, .05, '#dfe6e6', .06],
  [12.5, '#3d86d0', '#93c2ea', '#e4eef2', '#fffaf0', 5.9, .7, .96, .02, '#dde7ea', .02],
  [15.5, '#4a88c8', '#a9c6dc', '#f7e8cc', '#ffe8c2', 5.6, .64, 1.0, .03, '#ece4d4', .12],
  [17.6, '#4d6fa8', '#d3a994', '#ffb169', '#ffb066', 5.0, .55, 1.04, .10, '#f0c9a0', .26],
  [18.7, '#26315f', '#7a5a7e', '#f08a5a', '#ff9a66', 1.0, .52, 1.14, .24, '#80647c', .22],
  [19.6, '#0c1430', '#1d2850', '#4f4a70', '#a8bcf5', .9, .6, 1.2, .2, '#2b3050', .16],
  [24, '#060b1c', '#0c1530', '#1d2a4a', '#a9c0ff', 1.7, .62, 1.22, .22, '#1c2740', .10],
].map(k => k.map((v, i) => typeof v === 'string' ? new THREE.Color(v) : v));

export class Sky {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.hour = -1; this.s = {}; this.dir = V(0, 1, 0);
    const u = this.u = { zen: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: V(0, 1, 0) }, moonD: { value: V(-.45, .48, -.75).normalize() }, night: U.uNight, time: U.uTime, env: { value: 0 }, pw: { value: 1 } };
    const mk = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 d; uniform vec3 zen,mid,hor,sunC,sunD,moonD; uniform float night,time,env,pw; ${NOISE}
        float ridge(float a,float s,float o){ return (vn(vec3(a*s+o,0.,o))*.6+vn(vec3(a*s*2.7+o,3.,o))*.28+vn(vec3(a*s*7.+o,5.,o))*.12); }
        void main(){ vec3 r=normalize(d); float y=r.y; vec3 c=mix(hor,mid,smoothstep(0.,.22,y)); c=mix(c,zen,smoothstep(.15,.75,y));
          float sd=max(dot(r,sunD),0.), day=1.-night; c+=sunC*(pow(sd,6.)*.10+pow(sd,48.)*.22)*day*smoothstep(-.12,.1,sunD.y); if(env<.5) c+=sunC*smoothstep(.9993,.9997,sd)*14.*day;
          if(y>0.){ vec2 q=r.xz/(y+.16); float n=fb(vec3(q*vec2(.55,1.1)+time*.004,1.)), n2=fb(vec3(q*1.9+n*1.4,4.)); float cl=smoothstep(.46,.86,n*.72+n2*.36)*smoothstep(.02,.22,y); vec3 cc=mix(hor*1.12+sunC*.12*day,vec3(1.04),.4*day); c=mix(c,mix(cc,hor*.55,night),cl*.72);
            vec3 sc=r*120., si=floor(sc); float st=step(.9935,h31(si))*smoothstep(.30,.0,length(fract(sc)-.5-.2*(vec3(h31(si+3.),h31(si+5.),h31(si+7.))-.5)))*(.3+1.6*pow(h31(si+9.),3.)); c+=vec3(.8,.9,1.)*st*night*1.5*smoothstep(.05,.3,y)*(1.-cl)*(.6+.4*sin(time*2.+r.x*300.)); 
            float m=dot(r,moonD); vec3 mc=vec3(1.,.95,.82); float md=smoothstep(.99935,.99955,m); c=mix(c,mc*(1.7-.5*vn(r*90.)-.3*vn(r*40.)),md*night*(1.-env)); c+=mc*(pow(max(m,0.),700.)*.35+pow(max(m,0.),40.)*.07)*night; }
          float a=atan(r.x,-r.z); // 0 = north
          float fx=(a-.62)*2.1, fu=.235*(1.-smoothstep(0.,1.,abs(fx)*1.02))*1.0; float fuji=max(0.,.262-abs(fx)*.30-.09*smoothstep(0.,.5,abs(fx))+ .02*abs(fx)); fuji=min(fuji,.212+ .004*sin(a*260.)); 
          vec3 far=mix(mid,hor,.35)*mix(vec3(.80,.86,.96),vec3(.62,.66,.8),night);
          if(y<fuji){ float sn=smoothstep(.125,.165,y+.03*(ridge(a,38.,2.)-.5)*2.); vec3 fc=mix(far,mix(vec3(.97),sunC,.25)*(1.-night*.8)*.98,sn*.8); c=mix(hor,fc,smoothstep(.0,.13,y)*.85); }
          float h1=.055+.10*ridge(a,3.2,7.), h2=.02+.085*ridge(a,5.,19.), h3=-.005+.06*ridge(a,8.5,31.);
          vec3 g1=mix(hor,far*.92,.65), g2=mix(hor,mix(vec3(.28,.40,.36),vec3(.035,.06,.10),night)*(.35+dot(hor,vec3(.33))),.62), g3=mix(hor,mix(vec3(.17,.27,.18),vec3(.02,.035,.05),night)*(.35+dot(hor,vec3(.33))),.8);
          if(y<h1) c=mix(hor,g1,smoothstep(h1-.16,h1,y)*.9+.1); if(y<h2) c=mix(hor,g2,smoothstep(h2-.11,h2,y)*.85+.15); if(y<h3) c=mix(hor,g3,smoothstep(h3-.09,h3,y)*.8+.2);
          if(env>.5&&y<.02) c=mix(hor*.75,(hor*.5+sunC*.28*day)*vec3(1.,.95,.86)*.62,smoothstep(.02,-.3,y));
          gl_FragColor=vec4(c*pw,1.); }` });
    this.mat = mk(); this.dome = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), this.mat));
    this.pm = new THREE.PMREMGenerator(renderer);
    const L = this.sun = new THREE.DirectionalLight('#fff', 3); L.castShadow = true; L.shadow.mapSize.set(4096, 4096); L.shadow.bias = -.0004; L.shadow.normalBias = .03; L.shadow.radius = 3.2; scene.add(L, L.target); this.box = { c: V(0, 0, 0), r: 17 };
  }
  setShadowBox(c, r) { this.box.c.copy(c); this.box.r = r; const s = this.sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 80; s.updateProjectionMatrix(); this.sun.shadow.normalBias = r > 6 ? .03 : .0016; this.sun.shadow.bias = r > 6 ? -.0004 : -.00002; /* on the tray a hair's breadth already parts a pebble from its shadow */ this.place(); }
  place() { // keep the shadow map on whole texels so its edges don't crawl as the sun moves
    const c = this.box.c, d = this.dir, t = 2 * this.box.r / (this.sun.shadow.mapSize.x || 2048), X = V().crossVectors(Math.abs(d.y) > .99 ? V(1, 0, 0) : V(0, 1, 0), d).normalize(), Y = V().crossVectors(d, X), s = X.clone().multiplyScalar(Math.round(c.dot(X) / t) * t).addScaledVector(Y, Math.round(c.dot(Y) / t) * t).addScaledVector(d, c.dot(d));
    this.sun.position.copy(s).addScaledVector(d, 40); this.sun.target.position.copy(s); this.sun.target.updateMatrixWorld(); }
  set(h, force) {
    h = ((h % 24) + 24) % 24; if (!force && Math.abs(h - this.hour) < .004) return false; this.hour = h; let i = 0; while (i < K.length - 2 && K[i + 1][0] <= h) i++; const a = K[i], b = K[i + 1], t = clamp((h - a[0]) / (b[0] - a[0])), c = j => a[j].clone().lerp(b[j], t), n = j => lerp(a[j], b[j], t);
    const u = this.u, day = h > 5 && h < 19.15, night = this.night = U.uNight.value = 1 - smooth(4.4, 6, h) + smooth(17.9, 19.5, h);
    u.zen.value.copy(c(1)); u.mid.value.copy(c(2)); u.hor.value.copy(c(3)); u.sunC.value.copy(c(4));
    const p = (h - 12) / 7.2, el = Math.max(.05, Math.cos(p * 1.45) * .74), az = -p * 1.32; const sunD = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize(); u.sunD.value.copy(day ? sunD : V(sunD.x, -.3, sunD.z).normalize());
    this.dir = day ? sunD : V(.42, .72, .5).normalize();
    const edge = Math.min(1, Math.abs(h - 19.15) / .35, Math.abs(h - 5) / .35); this.sun.color.copy(c(4)); this.sun.intensity = n(5) * edge;
    U.uSunW.value.copy(this.dir); U.uSunC.value.copy(c(4)).multiplyScalar(this.sun.intensity * .3);
    Object.assign(this.s, { env: n(6), exposure: n(7), mist: n(8), mistCol: c(9), warm: n(10), night, edge }); for (const [m, f] of glowers) m.emissiveIntensity = f(night);
    this.place(); this.updateEnv(); return true;
  }
  updateEnv() { const now = performance.now(); if (this._t && now - this._t < 90) { this._dirty = true; return; } this._t = now; this._dirty = false; const old = this.rt; this.u.env.value = 1; const r = this.renderer, t = r.getRenderTarget(), sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; this.rt = this.pm.fromScene(this.envScene, .02, 1, 60); r.setRenderTarget(t); r.shadowMap.needsUpdate = sh; this.u.env.value = 0; this.scene.environment = this.rt.texture; this.scene.environmentIntensity = this.s.env; setInteriorEnv(this.rt.texture, this.s.env * lerp(.95, .30, this.s.night)); old?.dispose(); }
  tick(cam) { if (this._dirty) this.updateEnv(); this.dome.position.copy(cam.position); U.uSunV.value.copy(this.dir).transformDirection(cam.matrixWorldInverse); }
}
