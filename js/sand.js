// Raked sand: a height map on the GPU that rakes, sticks and stones really press into.
import * as THREE from 'three';
import { U, NOISE, interior } from './mats.js';
import { rng, TAU } from './util.js';

const MAXC = 48, MAXS = 4096;
let grainTex;
function grain() {
  if (grainTex) return grainTex;
  const n = 512, H = new Float32Array(n * n), r = rng(17);
  for (let i = 0; i < 5200; i++) { const cx = r() * n, cy = r() * n, a = r.range(3.2, 7), b = a * r.range(.6, 1), t = r() * TAU, z = r.range(.3, 1), c = Math.cos(t), s = Math.sin(t), R = Math.ceil(a);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = (x * c + y * s) / a, v = (-x * s + y * c) / b, d = u * u + v * v; if (d < 1) { const i2 = ((cy + y | 0) + n) % n * n + ((cx + x | 0) + n) % n; H[i2] = Math.max(H[i2], z + Math.sqrt(1 - d) * .5); } } }
  const a = new Uint8Array(n * n * 4), at = (x, y) => H[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1), i = (y * n + x) * 4; a[i] = 128 + Math.max(-1, Math.min(1, dx)) * 120; a[i + 1] = 128 + Math.max(-1, Math.min(1, dy)) * 120; a[i + 2] = Math.min(255, at(x, y) * 170); a[i + 3] = 255; }
  const t = grainTex = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const TOOL = { rake: 0, stick: 1, smooth: 2, ripple: 3 };

export class Sand {
  constructor(renderer, { w, h, res, spacing, amp, color = '#e9e6de', grainSize = .3, grainK = .5, seg = null, pattern = 0, round = 0, indoor = false, cut = null }) {
    Object.assign(this, { renderer, w, h, spacing, strokes: [], circles: [], cur: null });
    const rt = this.rt = new THREE.WebGLRenderTarget(Math.min(2048, Math.round(w * res)), Math.min(2048, Math.round(h * res)), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.anisotropy = 8;
    this.cam = new THREE.Camera(); this.sc = new THREE.Scene();
    const size = { value: new THREE.Vector2(w, h) };
    this.base = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { size, sp: { value: spacing }, pat: { value: pattern }, C: { value: [...Array(MAXC)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, nC: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 p; uniform vec2 size; void main(){ p=position.xy*size*.5; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 p; uniform vec2 size; uniform float sp; uniform int pat,nC; uniform vec4 C[${MAXC}]; ${NOISE}
        float gv(float t){ return .5+.5*cos(t*6.28318); }
        void main(){ float j=(vn(vec3(p*1.3/sp*.12,2.))-.5)*.35, h=.5;
          if(pat==0) h=gv(p.y/sp+j);
          else if(pat==1){ float y=p.y+sin(p.x/sp*.16+sin(p.y/sp*.06)*1.4)*sp*2.6+sin(p.x/sp*.055+1.)*sp*3.; h=gv(y/sp); }
          else if(pat==2){ float R=sp*6.; vec2 g=vec2(R*2.,R*.5); float best=1e3; float row0=floor(p.y/g.y); for(int k=2;k>=-2;k--){ float row=row0+float(k); float ox=mod(row,2.)*R; float cx=floor((p.x-ox)/g.x+.5)*g.x+ox; float d=length(p-vec2(cx,row*g.y+g.y*.5)); if(d<R) best=d; } h=best<999.?gv(best/sp):.5; }
          else h=.5+(fb(vec3(p/sp*.5,1.))-.5)*.35;
          float d=1e3, W=0.; for(int i=0;i<${MAXC};i++){ if(i>=nC) break; float q=length(p-C[i].xy)-C[i].z; if(q-C[i].w<d-W){ } float k=sp*2.5; float hh=max(k-abs(d-q),0.)/k; W=q<d?C[i].w:W; d=min(d,q)-hh*hh*k*.25; }
          W=floor(W/sp+.5)*sp; if(d<W) h=gv(d/sp+.5);
          gl_FragColor=vec4(h,0.,0.,1.); }` }));
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    for (const [k, n] of [['a', 4], ['n', 4], ['c', 4]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * n), n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    this.ink = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { size }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a,n,c; uniform vec2 size; varying vec2 uvw; varying vec4 vc; varying float vt;
        void main(){ vc=c; float s=position.x,t=position.y; vec2 p; if(c.y>2.5){ uvw=vec2(s,t*2.-1.)*c.x; p=a.xy+uvw; } else { p=mix(a.xy,a.zw,t)+mix(n.xy,n.zw,t)*s*c.x; uvw=vec2(s,t); } gl_Position=vec4(p/size*2.,0.,1.); }`,
      fragmentShader: `varying vec2 uvw; varying vec4 vc; void main(){ float h=.5,m=0.,u=abs(uvw.x);
        if(vc.y<.5){ h=.5-.5*cos(uvw.x*vc.x/vc.z*6.28318+3.14159*vc.w); m=1.-smoothstep(1.-.35*vc.z/vc.x,1.,u); }
        else if(vc.y<1.5){ h=mix(-.1,1.25,smoothstep(.12,.58,u)); m=1.-smoothstep(.62,1.,u); }
        else if(vc.y<2.5){ h=.5; m=(1.-u*u*u*u)*.55; }
        else { float d=length(uvw); h=.5+.5*cos(d/vc.z*6.28318+3.14159); m=1.-smoothstep(vc.x-vc.z*.5,vc.x,d); }
        gl_FragColor=vec4(h,0.,0.,m); }` }));
    this.ink.frustumCulled = this.base.frustumCulled = false; this.sc.add(this.base, this.ink);

    let geo = new THREE.PlaneGeometry(w, h, ...(seg || [1, 1])); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ roughness: .96, color });
    this.u = { tH: { value: rt.texture }, tG: { value: grain() }, size, amp: { value: amp }, gs: { value: grainSize }, gk: { value: grainK }, fill: { value: 1 }, round: { value: round }, flip: { value: 1 }, org: { value: new THREE.Vector2() } };
    const cutG = cut || '';
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform sampler2D tH; uniform vec2 size; uniform float amp,fill,round;')
        .replace('#include <begin_vertex>', `vP=position.xz; vec3 transformed=position; ${seg ? `transformed.y+=(textureLod(tH,vP/size+.5,0.).r-.5)*amp; float rr=length(vP/size*2.); transformed.y-=(1.-smoothstep(0.,1.,fill*2.6-rr*1.1))*amp*5.;` : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; uniform sampler2D tH,tG; uniform vec2 size; uniform float amp,gs,gk,round,flip; uniform vec2 org; uniform vec3 uSunW; ${NOISE} ${cutG}`)
        .replace('#include <color_fragment>', `${cut ? 'if(sdCut(vP+org)<0.) discard;' : ''} if(round>0.&&length(vP)>round) discard;
          vec2 uvh=vP/size+.5; vec2 e=max(1./vec2(textureSize(tH,0)),fwidth(uvh)*.75); float H=texture2D(tH,uvh).r;
          vec3 gn=texture2D(tG,vP/gs).rgb; vec3 gn2=texture2D(tG,vP.yx/gs*.37+.3).rgb;
          float big=fb(vec3(vP*.45/max(gs,.03)*.3,0.)); 
          diffuseColor.rgb*=mix(.80,1.10,gn.b)*mix(.93,1.05,gn2.b)*(.94+.12*big); diffuseColor.rgb*=.80+.24*H;
          vec2 L=flip*uSunW.xz/max(uSunW.y,.12); float sh=0.; for(int i=1;i<5;i++){ float st=float(i)*.25*amp*1.5; float h2=texture2D(tH,uvh+L*st/size).r; sh=max(sh,(h2-H)*amp-st); } diffuseColor.rgb*=1.-smoothstep(0.,amp*.35,sh)*.38;`)
        .replace('#include <normal_fragment_maps>', `vec2 gH=vec2(texture2D(tH,uvh+vec2(e.x,0.)).r-texture2D(tH,uvh-vec2(e.x,0.)).r, texture2D(tH,uvh+vec2(0.,e.y)).r-texture2D(tH,uvh-vec2(0.,e.y)).r)/(2.*e*size)*amp;
          vec2 gg=(gn.rg-.5)*gk+(gn2.rg-.5)*gk*.5; normal=normalize(normalMatrix0*vec3(-gH.x+gg.x,1.,-gH.y+gg.y));`)
        .replace('void main() {', 'uniform mat3 normalMatrix; void main() { mat3 normalMatrix0=normalMatrix;');
    };
    mat.customProgramCacheKey = () => 'sand' + !!seg + cutG.length;
    this.mat = indoor ? interior(mat) : mat;
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; if (seg) this.mesh.castShadow = false;
    this.redraw();
  }
  get pattern() { return this.base.material.uniforms.pat.value; } set pattern(v) { this.base.material.uniforms.pat.value = v; }
  setCircles(list) { const u = this.base.material.uniforms; list = list.slice(0, MAXC); list.forEach((c, i) => u.C.value[i].set(...c)); u.nC.value = list.length; this.redraw(); }
  _draw(baseOn, segs) {
    const r = this.renderer, t = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false; r.setRenderTarget(this.rt);
    const g = this.ink.geometry, A = g.attributes; let off = 0, first = baseOn;
    do { const n = Math.min(MAXS, segs.length - off); for (let i = 0; i < n; i++) { const s = segs[off + i]; A.a.array.set(s[0], i * 4); A.n.array.set(s[1], i * 4); A.c.array.set(s[2], i * 4); } A.a.needsUpdate = A.n.needsUpdate = A.c.needsUpdate = true; g.instanceCount = n; this.ink.visible = n > 0; this.base.visible = first; first = false; if (n || baseOn) r.render(this.sc, this.cam); off += n; } while (off < segs.length);
    r.setRenderTarget(t); r.autoClear = ac; r.shadowMap.needsUpdate = sh;
  }
  _seg(s, i) { // segment from point i to i+1 with shared joint normals, so grooves stay continuous
    const p = s.p, n = p.length / 2, P = k => [p[k * 2], p[k * 2 + 1]], N = k => { const a = P(Math.max(0, k - 1)), b = P(Math.min(n - 1, k + 1)), x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
    const tines = Math.round(s.w * 2 / s.s); return [[...P(i), ...P(i + 1)], [...N(i), ...N(i + 1)], [s.w, s.t, s.s, tines % 2]];
  }
  segs(s) { if (s.t === TOOL.ripple) return [[[s.p[0], s.p[1], 0, 0], [0, 0, 0, 0], [s.w, 3, s.s, 0]]]; const out = []; for (let i = 0; i < s.p.length / 2 - 1; i++) out.push(this._seg(s, i)); return out; }
  redraw() { this._draw(true, this.strokes.flatMap(s => this.segs(s))); }
  begin(type, w, x, z, spacing = this.spacing) { const s = this.cur = { t: type, w, s: spacing, p: [x, z] }; this.strokes.push(s); this._k = 0; if (type === TOOL.ripple) this._draw(false, this.segs(s)); }
  move(x, z) {
    const s = this.cur; if (!s || s.t === TOOL.ripple) return 0; const p = s.p, n = p.length, lx = p[n - 2], lz = p[n - 1]; x = lx + (x - lx) * .6; z = lz + (z - lz) * .6; const d = Math.hypot(x - lx, z - lz);
    if (d < s.w * .16) return 0; const st = Math.ceil(d / (s.w * .4)); for (let i = 1; i <= st; i++) p.push(+(lx + (x - lx) * i / st).toFixed(4), +(lz + (z - lz) * i / st).toFixed(4));
    const last = p.length / 2 - 2, out = []; for (let i = this._k; i < last; i++) out.push(this._seg(s, i)); this._k = last; if (out.length) this._draw(false, out); return d;
  }
  end() { const s = this.cur; this.cur = null; if (!s) return; if (s.t !== TOOL.ripple) { if (s.p.length < 6) { this.strokes.pop(); return; } const out = []; for (let i = this._k; i < s.p.length / 2 - 1; i++) out.push(this._seg(s, i)); if (out.length) this._draw(false, out); } if (this.strokes.length > 400) this.strokes.shift(); }
  undo() { this.strokes.pop(); this.redraw(); }
  clear() { this.strokes = []; this.redraw(); }
}
