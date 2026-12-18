// Renderer and the post chain: AO + mist, bloom, depth of field, film finish.
import * as THREE from 'three';
import { damp } from './util.js';

const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const DEPTH = `
uniform sampler2D tDepth; uniform float near, far; uniform mat4 invProj;
float viewZ(vec2 uv){ float d=texture2D(tDepth,uv).x; return near*far/(far-d*(far-near)); }
vec3 viewPos(vec2 uv){ float d=texture2D(tDepth,uv).x; vec4 p=invProj*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }`;

export class Gfx {
  constructor(cv) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping; r.setPixelRatio(1);
    this.quality = 2; this.scale = Math.min(devicePixelRatio || 1, 1.5);
    this.aoRadius = .45; this.exposure = 1; this.mist = 0; this.mistCol = new THREE.Color(); this.fogD = .006; this.warm = 0; this.sat = 1; this.fade = 0;
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false });
    this.mAO = M(`varying vec2 vUv; uniform vec2 px; uniform float radius; uniform mat4 proj; ${DEPTH}
      void main(){
        if(texture2D(tDepth,vUv).x>.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=viewPos(vUv), dx=dFdx(p), dy=dFdy(p); 
        vec3 r1=viewPos(vUv+vec2(px.x,0.))-p, l1=p-viewPos(vUv-vec2(px.x,0.)), u1=viewPos(vUv+vec2(0.,px.y))-p, d1=p-viewPos(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(r1.z)<abs(l1.z)?r1:l1, abs(u1.z)<abs(d1.z)?u1:d1));
        vec2 ip=floor(mod(gl_FragCoord.xy,4.)); float ph=fract((ip.x*4.+ip.y)*.0625+fract(ip.y*.25+ip.x*.5))*6.2831;
        float R=radius*clamp(-p.z*.12,.12,2.), sr=R*proj[1][1]/-p.z*.5, occ=0.; 
        for(int i=0;i<14;i++){ float fi=float(i)+.5, a=ph+fi*2.399963, rr=sr*sqrt(fi/14.);
          vec2 s=vUv+vec2(cos(a)*proj[0][0]/proj[1][1],sin(a))*rr; vec3 v=viewPos(s)-p; float d=length(v);
          occ+=max(dot(n,v)/(d+1e-4)-.12,0.)*smoothstep(R*1.6,R*.2,d); }
        gl_FragColor=vec4(vec3(clamp(1.-occ/14.*2.3,0.,1.)),1.); }`, { tDepth: null, near: .1, far: 100, invProj: null, proj: null, px: new THREE.Vector2(), radius: .4 });
    this.mComp = M(`varying vec2 vUv; uniform sampler2D tColor,tAO; uniform vec2 pxA; uniform float ao,mist,fogD,time; uniform vec3 mistCol; uniform mat4 camW; ${DEPTH}
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec3 c=min(texture2D(tColor,vUv).rgb,vec3(24.)); float d=texture2D(tDepth,vUv).x;
        if(d<.99999){
          if(ao>0.){ float a=0.; for(int x=0;x<4;x++)for(int y=0;y<4;y++) a+=texture2D(tAO,vUv+(vec2(float(x),float(y))-1.5)*pxA).r; a/=16.; float l=dot(c,vec3(.3,.6,.1)); a=mix(a,1.,smoothstep(.9,2.5,l)); c*=mix(vec3(1.),mix(vec3(a),pow(vec3(a),vec3(.85,1.,1.05)),.6),ao); }
          vec3 vp=viewPos(vUv); vec3 wp=(camW*vec4(vp,1.)).xyz, cp=camW[3].xyz; float D=length(vp);
          float f=1.-exp(-D*fogD);
          float yy=max(wp.y,0.); float low=exp(-yy*1.15)*smoothstep(3.,16.,D)*(.45+.9*n2(wp.xz*.22+vec2(time*.05,time*.02))*n2(wp.xz*.09-time*.02));
          f=clamp(f+mist*low,0.,.9); c=mix(c,mistCol,f); }
        gl_FragColor=vec4(c,1.); }`, { tColor: null, tAO: null, tDepth: null, near: .1, far: 100, invProj: null, camW: null, pxA: new THREE.Vector2(), ao: 1, mist: 0, fogD: 0, time: 0, mistCol: this.mistCol });
    this.mDown = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.2,l)/(1.+l*.12);} return c; }
      void main(){ vec3 c=s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625; gl_FragColor=vec4(c,1.); }`, { t: null, px: new THREE.Vector2(), first: 0 });
    this.mUp = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*.25;
      c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*.125+(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)*.0625; gl_FragColor=vec4(c,1.); }`, { t: null, px: new THREE.Vector2() });
    this.mUp.blending = THREE.CustomBlending; this.mUp.blendSrc = THREE.OneFactor; this.mUp.blendDst = THREE.OneFactor; this.mUp.transparent = true;
    this.mFin = M(`varying vec2 vUv; uniform sampler2D t,tB; uniform vec2 res; uniform float expo,time,warm,sat,bloom,fade,aspect,wet; uniform sampler2D tG; uniform vec4 rip; ${DEPTH}
      vec3 tm(vec3 x){ // filmic curve with a soft shoulder, hue kept by mixing per-channel and luminance response
        x*=.74; vec3 a=(x*(2.35*x+.05))/(x*(2.2*x+.62)+.14); float l=dot(x,vec3(.2126,.7152,.0722)); float b=(l*(2.35*l+.05))/(l*(2.2*l+.62)+.14); vec3 k=x*(b/max(l,1e-4)); return clamp(mix(a,min(k,vec3(1.)),.35),0.,1.); }
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){ vec2 uv=vUv,q=vec2(0.); float x=0.,s=0.;
        // ripple: rings run out from rip.xy, rip.z is how far the first has come (in screen heights), rip.w how high they still stand
        if(wet>.5){ vec2 d=(uv-rip.xy)*vec2(aspect,1.); float l=length(d); q=d/max(l,1e-4); x=rip.z-l; s=sin(x*50.)*smoothstep(0.,.05,x)*exp(-max(x,0.)*1.25)*rip.w*smoothstep(0.,.03,l); uv=clamp(uv-q*s*.017/vec2(aspect,1.),.0005,.9995); }
        vec3 c=texture2D(t,uv).rgb;
        c+=texture2D(tB,uv).rgb*bloom; c*=expo;
        float v=length((uv-.5)*vec2(1.05,.95)); c*=1.-smoothstep(.35,.95,v)*.32;
        c=mix(c,c*vec3(1.08,1.,.86),warm); c=tm(c);
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=mix(c,c*c*(3.-2.*c),.42); c+=vec3(.006,.005,.009)*(1.-l);
        c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
        if(wet>.5){ c=mix(texture2D(tG,uv).rgb,c,smoothstep(.05,.24,x+.04*sin(x*50.))); float li=dot(q,vec2(-.5,.86))*s; c+=vec3(1.,.97,.9)*max(li,0.)*.34-max(-li,0.)*.2+s*.07; }
        c+=(h(gl_FragCoord.xy+fract(time)*61.)-.5)*.018; c=mix(c,vec3(.965,.962,.95),fade);
        gl_FragColor=vec4(c,1.); }`, { t: null, tB: null, tDepth: null, near: .1, far: 100, invProj: null, res: new THREE.Vector2(), expo: 1, time: 0, warm: 0, sat: 1, bloom: .5, fade: 0, aspect: 1, tG: null, wet: 0, rip: new THREE.Vector4() });
    this.resize();
  }
  resize(w = innerWidth, h = innerHeight) {
    this.cw = w; this.ch = h; const r = this.renderer; r.setPixelRatio(this.scale); r.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * this.scale)), H = Math.max(2, Math.floor(h * this.scale)); this.W = W; this.H = H;
    for (const t of this.targets || []) { t.depthTexture?.dispose(); t.dispose(); }
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples: this.quality > 0 ? 4 : 2 }); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.rtC = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false });
    this.rtA = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false });
    this.bl = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 6 && a > 8 && b > 8; i++) { this.bl.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); a >>= 1; b >>= 1; }
    this.targets = [this.rt, this.rtC, this.rtA, ...this.bl];
  }
  setQuality(q, scale) { this.quality = q; if (scale) this.scale = scale; this.resize(this.cw, this.ch); }
  pass(m, t) { this.q.material = m; this.renderer.setRenderTarget(t); this.renderer.render(this.q, this.cam); }
  render(scene, cam, time) {
    const r = this.renderer, u = (m, o) => { for (const k in o) m.uniforms[k].value = o[k]; };
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    const au = r.autoClear; r.autoClear = false; const sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    const D = { tDepth: this.rt.depthTexture, near: cam.near, far: cam.far, invProj: cam.projectionMatrixInverse };
    const ao = this.quality > 0;
    if (ao) { u(this.mAO, { ...D, proj: cam.projectionMatrix, radius: this.aoRadius }); this.mAO.uniforms.px.value.set(1 / this.W, 1 / this.H); this.pass(this.mAO, this.rtA); }
    u(this.mComp, { ...D, tColor: this.rt.texture, tAO: this.rtA.texture, camW: cam.matrixWorld, ao: ao ? .85 : 0, mist: this.mist, fogD: this.fogD, time }); this.mComp.uniforms.pxA.value.set(2 / this.W, 2 / this.H); this.pass(this.mComp, this.rtC);
    let src = this.rtC; this.bl.forEach((t, i) => { u(this.mDown, { t: src.texture, first: i ? 0 : 1 }); this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.pass(this.mDown, t); src = t; });
    for (let i = this.bl.length - 1; i > 0; i--) { u(this.mUp, { t: this.bl[i].texture }); this.mUp.uniforms.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pass(this.mUp, this.bl[i - 1]); }
    const w = this.ripple; if (w) this.mFin.uniforms.rip.value.set(w.x, w.y, w.r, w.a);
    u(this.mFin, { wet: w ? 1 : 0, tG: w ? w.tex : null, ...D, t: this.rtC.texture, tB: this.bl[0].texture, expo: this.exposure, time, warm: this.warm, sat: this.sat, bloom: .16, fade: this.fade, aspect: this.W / this.H });
    this.pass(this.mFin, null); r.autoClear = au;
  }
}
