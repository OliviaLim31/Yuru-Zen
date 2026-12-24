// Every surface in the garden is drawn in code: wood, stone, plaster, paper, moss, leaves.
import * as THREE from 'three';
import { rng, fbm, noise, canvas, canvasTex, leafTex, TAU, clamp, lerp } from './util.js';

export const U = { uTime: { value: 0 }, uSunV: { value: new THREE.Vector3() }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uNight: { value: 0 }, uWind: { value: 1 } };
export const NOISE = `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 bump(vec3 vp, vec3 N, float h, float k){ vec3 dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-k*g); }`;

const interiorSet = new Set();
export function setInteriorEnv(env, k) { for (const m of interiorSet) { m.envMap = env; m.envMapIntensity = k * (m.userData.ik ?? 1); } }
// Same look, but lit for indoors (softer sky light)
const inCache = new Map();
export function interior(m) {
  if (m.userData.noInterior) return m; if (interiorSet.has(m)) return m; if (inCache.has(m)) return inCache.get(m);
  const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.envMapIntensity = .5;
  if (m.userData.glow) glowers.push([c, m.userData.glow]);
  interiorSet.add(c); inCache.set(m, c); return c;
}
export const isInterior = m => interiorSet.has(m);
export function toInterior(o) { o.traverse(c => { if (c.isMesh && c.material) c.material = interior(c.material); }); return o; }
export const glowers = []; // [material, fn(night)->intensity]

function patch(m, key, fn) { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); fn(s); }; m.customProgramCacheKey = () => key; return m; }
const std = (o) => new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, ...o });

function stone(key, c1, c2, { scale = 3, moss = 0, rough = .9, k = .012, speck = .25 } = {}) {
  const m = std({ roughness: rough });
  const a = new THREE.Color(c1), b = new THREE.Color(c2);
  return patch(m, 'stone' + key, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vWN; varying float vSc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSc=length(modelMatrix[0].xyz)/max(1.,1.); vOP=position; vWN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vWN; varying float vSc;' + NOISE)
      .replace('#include <color_fragment>', `float q=fb(vOP*${scale.toFixed(2)}), q2=fb(vOP*${(scale * 5).toFixed(2)}+3.); vec3 ca=vec3(${a.r},${a.g},${a.b}), cb=vec3(${b.r},${b.g},${b.b});
        diffuseColor.rgb=mix(ca,cb,smoothstep(.28,.72,q*.7+q2*.3)); diffuseColor.rgb*=1.+(vn(vOP*${(scale * 60).toFixed(1)})-.5)*${speck.toFixed(2)};
        float mo=smoothstep(.25,.85,vWN.y)*smoothstep(.42,.62,fb(vOP*${(scale * 1.6).toFixed(2)}+11.))*${moss.toFixed(2)}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.17,.035)*(.7+q2),mo);`)
      .replace('#include <normal_fragment_maps>', `normal=bump(-vViewPosition,normal,q2*.7+q*.6+vn(vOP*${(scale * 22).toFixed(1)})*.12,${k.toFixed(4)}*vSc);`);
  });
}

function foliage(tex, { trans = .5, wind = .03, alphaTest = .38, rough = .75 } = {}) {
  const m = std({ map: tex, alphaTest, side: THREE.DoubleSide, roughness: rough }); m.alphaToCoverage = true;
  m.userData.noInterior = false;
  return patch(m, 'fol' + trans + wind, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aN; uniform float uTime,uWind;')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalMatrix*aN;')
      .replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.); vec3 o=instanceMatrix[3].xyz; float ws=length(instanceMatrix[0].xyz);
        mvPosition.xyz+=vec3(sin(uTime*1.1+o.x*1.3+o.y),sin(uTime*1.7+o.z*2.1+o.x)*.5,cos(uTime*.9+o.z*1.2+o.y*.7))*${wind.toFixed(3)}*uWind*(.4+ws)*(.6+.6*sin(uTime*.31+o.x*.4)); mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV,uSunC;')
      .replace('#include <alphatest_fragment>', `vec2 lq=fwidth(vMapUv)*256.; diffuseColor.a*=1.+max(0.,log2(max(lq.x,lq.y)))*.42;\n#include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', `float bk=max(dot(-normalize(vViewPosition),uSunV),0.); totalEmissiveRadiance+=diffuseColor.rgb*uSunC*(${(trans * .16).toFixed(3)}+${(trans * .75).toFixed(3)}*pow(bk,4.));`);
  });
}

function woodTexture() {
  const W = 512, H = 1024, c = canvas(W, H), g = c.getContext('2d'), d = g.createImageData(W, H), a = d.data, r = rng(4);
  const off = [...Array(5)].map(() => r() * 50);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, i = (y * W + x) * 4; const wob = noise(u * 3, v * 2 + off[0]) * .35 + noise(u * 9, v * 3 + off[1]) * .08;
    let ring = Math.sin((u * 9 + wob * 2.2) * TAU); ring = Math.pow(.5 + .5 * ring, 2.2);
    const fine = noise(u * 170, v * 5 + off[2]) * .5 + noise(u * 80, v * 3 + off[3]) * .5, pore = noise(u * 260, v * 18 + off[4]) > .42 ? -.07 : 0;
    const l = clamp(.80 + ring * -.13 + fine * .12 + pore, 0, 1); a[i] = 255 * l; a[i + 1] = 255 * l * lerp(1, .93, ring * .6 + .2); a[i + 2] = 255 * l * lerp(1, .84, ring * .6 + .3); a[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  // make it tile
  g.globalCompositeOperation = 'source-over'; return c;
}
function tatamiTexture() {
  return canvas(512, 512, (g, w) => { g.fillStyle = '#c9c48e'; g.fillRect(0, 0, w, w); const r = rng(12);
    for (let y = 0; y < w; y += 4) for (let x = 0; x < w; x += 8) { const o = (y / 4 % 2) * 4, l = r.range(-14, 14); g.fillStyle = `rgb(${200 + l},${195 + l},${140 + l})`; g.fillRect(x + o, y, 7, 3); g.fillStyle = 'rgba(70,64,24,.28)'; g.fillRect(x + o, y + 3, 8, 1); g.fillRect(x + o + 7, y, 1, 3); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() > .5 ? '230,220,160' : '120,118,60'},.10)`; g.fillRect(0, r() * w, w, r() * 5 + 1); } });
}

// ---- Leaves and flowers ----
const texSakura = () => leafTex(256, (g, w) => { const r = rng(21);
  const petal = (s, c1, c2) => { const gr = g.createLinearGradient(0, 0, 0, -s); gr.addColorStop(0, c1); gr.addColorStop(.45, c2); gr.addColorStop(1, '#fff4f7'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * .62, -s * .35, -s * .42, -s * 1.02, -s * .1, -s * .98); g.lineTo(0, -s * .86); g.lineTo(s * .1, -s * .98); g.bezierCurveTo(s * .42, -s * 1.02, s * .62, -s * .35, 0, 0); g.fill(); };
  for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.sqrt(i / 15) * w * .37, s = r.range(26, 38); g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(r() * TAU); g.scale(1, r.range(.62, 1)); const deep = r() > .6;
    for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); petal(s, deep ? '#f3aebb' : '#f8c4cd', deep ? '#fcd9de' : '#feecee'); }
    g.fillStyle = '#e58a9c'; for (let k = 0; k < 7; k++) { const q = k / 9 * TAU; g.beginPath(); g.arc(Math.cos(q) * s * .24, Math.sin(q) * s * .24, 1.1, 0, TAU); g.fill(); } g.fillStyle = '#e9c66b'; g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fill(); g.restore(); } });
export const mapleLeaf = (g, s) => { g.beginPath(); const L = [[0, 1], [.72, .86], [1.32, .62], [1.95, .36]]; const pts = []; for (const sgn of [1, -1]) { const seq = []; for (const [a, l] of L) { seq.push([sgn * (a - .12), l * .62], [sgn * a, l], [sgn * (a + .13), l * .55], [sgn * (a + .33), .22]); } pts.push(seq); }
  const P = (a, l) => [Math.sin(a) * l * s, -Math.cos(a) * l * s]; g.moveTo(...P(0, 1)); for (const [a, l] of pts[0].slice(2)) g.lineTo(...P(a, l)); g.lineTo(0, s * .1); for (const [a, l] of pts[1].slice(0).reverse()) g.lineTo(...P(a, l)); g.closePath(); g.fill(); };
const texMaple = () => leafTex(256, (g, w) => { const r = rng(5);
  for (let i = 0; i < 13; i++) { const a = i * 2.4, d = Math.sqrt(i / 13) * w * .36, s = r.range(36, 52); g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(r() * TAU); g.scale(1, r.range(.6, 1)); const l = r.range(190, 255) | 0; g.fillStyle = `rgb(${l},${l - 6},${l - 16})`; mapleLeaf(g, s); g.strokeStyle = 'rgba(120,90,70,.4)'; g.lineWidth = 1; for (const q of [0, .72, 1.32, -.72, -1.32]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(q) * s * .6, -Math.cos(q) * s * .6); g.stroke(); } g.restore(); } });
const texBamboo = () => leafTex(256, (g, w) => { const r = rng(8); for (let i = 0; i < 15; i++) { g.save(); g.translate(w / 2 + r.range(-40, 40), r.range(30, 120)); g.rotate(r.range(-1.25, 1.25)); const L = r.range(80, 125), b = r.range(6, 10), l = r.range(.72, 1); g.fillStyle = `rgb(${130 * l | 0},${176 * l | 0},${66 * l | 0})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(b, L * .3, 0, L); g.quadraticCurveTo(-b, L * .3, 0, 0); g.fill(); g.strokeStyle = 'rgba(210,225,150,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, L * .8); g.stroke(); g.restore(); } });
const texPine = () => leafTex(256, (g, w) => { const r = rng(3); g.lineCap = 'round'; for (let k = 0; k < 5; k++) { const cx = w / 2 + r.range(-46, 46), cy = w / 2 + r.range(-30, 60); for (let i = 0; i < 80; i++) { const a = -Math.PI / 2 + r.range(-1.5, 1.5), L = r.range(50, 84), l = r.range(.55, 1.05); g.strokeStyle = `rgb(${82 * l | 0},${128 * l | 0},${66 * l | 0})`; g.lineWidth = r.range(2, 3.2); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke(); } } });
const texBush = () => leafTex(256, (g, w) => { const r = rng(31); for (let i = 0; i < 70; i++) { const a = i * 2.4, d = Math.sqrt(i / 70) * w * .42; g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(r() * TAU); const l = r.range(.55, 1.1), L = r.range(15, 22); g.fillStyle = `rgb(${96 * l | 0},${142 * l | 0},${58 * l | 0})`; g.beginPath(); g.ellipse(0, 0, L * .45, L, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(200,220,150,.35)'; g.beginPath(); g.moveTo(0, -L * .8); g.lineTo(0, L * .8); g.stroke(); g.restore(); } });
const texFern = () => leafTex(256, (g, w) => { const r = rng(2); for (let k = 0; k < 7; k++) { g.save(); g.translate(w / 2, w * .96); g.rotate((k - 3) * .27); const L = r.range(170, 225); for (let t = 0; t < 1; t += .045) { const y = -L * t - 14, s = (1 - t) * 34 + 4; g.fillStyle = `rgb(${84 + t * 40 | 0},${132 + t * 44 | 0},${52 + t * 10 | 0})`; for (const q of [1, -1]) { g.beginPath(); g.ellipse(q * s * .5, y - s * .16, s * .55, 4.6, -q * .35, 0, TAU); g.fill(); } } g.strokeStyle = '#6d8a3c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke(); g.restore(); } });

export const M = {}, T = {};
export function initMats() {
  T.wood = canvasTex(woodTexture(), { repeat: true }); T.wood.wrapS = T.wood.wrapT = THREE.MirroredRepeatWrapping;
  T.tatami = canvasTex(tatamiTexture(), { repeat: true });
  const wood = (key, color, rough = .62, o = {}) => std({ map: T.wood, bumpMap: T.wood, bumpScale: .6, color, roughness: rough, ...o });
  Object.assign(M, {
    hinoki: wood('hinoki', '#e2bd8a', .6), cedar: wood('cedar', '#8d5b35', .68), dark: wood('dark', '#4b3325', .55), black: wood('black', '#1d1a18', .42), deck: wood('deck', '#b88a58', .5),
    red: wood('red', '#c2281c', .42), white: wood('white', '#f3efe6', .5), bamboo: std({ color: '#7f9a48', roughness: .42 }), bambooDry: std({ color: '#cdaa66', roughness: .5 }),
    tatami: std({ map: T.tatami, bumpMap: T.tatami, bumpScale: .5, roughness: .78 }), heri: std({ color: '#2d3a2c', roughness: .85 }),
    paper: std({ color: '#f6f1e6', roughness: .95, side: THREE.DoubleSide }), lamp: std({ color: '#f7e7c8', roughness: .9, emissive: '#ffa648' }), lampIn: std({ color: '#f7e7c8', roughness: .9, emissive: '#ffb25e' }), flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.2) }),
    tile: std({ color: '#46566a', roughness: .36, metalness: .08 }), tileDark: std({ color: '#333d49', roughness: .42 }),
    stone: stone('a', '#6d6a64', '#a8a398', { moss: .85, scale: 2.4 }), stoneB: stone('b', '#4b5054', '#83888a', { moss: .6, scale: 3 }), stoneW: stone('w', '#9c9488', '#cdc5b6', { moss: .45, scale: 2.6 }),
    granite: stone('g', '#8f8f8b', '#bcbab2', { moss: .5, scale: 4, speck: .5, k: .006 }), buddha: stone('bd', '#8d8b84', '#b7b3a8', { moss: .28, scale: 3.2, speck: .34, k: .0035 }), slab: stone('s', '#54585b', '#7f8382', { moss: .25, scale: 3, k: .008 }),
    basalt: std({ color: '#17181a', roughness: .28 }), plaster: stone('p', '#d8c3a0', '#e9d9bb', { scale: 1.1, speck: .12, k: .002, rough: .95 }), plasterIn: stone('pi', '#cdbb98', '#dccdad', { scale: 1.4, speck: .1, k: .0015, rough: .97 }),
    bark: stone('bk', '#3a2c24', '#6b5646', { scale: 7, k: .02, moss: .35 }), barkDark: stone('bd2', '#2a201b', '#4e3f34', { scale: 8, k: .02, moss: .4 }), barkPine: stone('bp', '#4a3226', '#80604a', { scale: 9, k: .03, moss: .2 }),
    iron: std({ color: '#2a2a2b', roughness: .55, metalness: .6 }), gold: std({ color: '#d9a441', roughness: .32, metalness: .9 }), bronze: std({ color: '#6f5532', roughness: .42, metalness: .75 }),
    cloth: std({ color: '#b3201f', roughness: .95 }), indigo: std({ color: '#27405f', roughness: .95 }), cushion: std({ color: '#8d9a6a', roughness: .98 }),
    blossom: foliage(texSakura(), { trans: .5, wind: .045, alphaTest: .4 }), maple: foliage(texMaple(), { trans: .95, wind: .05 }), bambooLeaf: foliage(texBamboo(), { trans: .75, wind: .09 }), pine: foliage(texPine(), { trans: .3, wind: .012 }), bush: foliage(texBush(), { trans: .4, wind: .008 }), fern: foliage(texFern(), { trans: .6, wind: .04 }),
  });
  const glow = (m, f) => { m.userData.glow = f; glowers.push([m, f]); };
  glow(M.paper, n => .10 + n * .62); M.paper.emissive = new THREE.Color('#ffc98a');
  glow(M.lamp, n => .12 + n * 3.4); glow(M.lampIn, n => .35 + n * 2.6);
  for (const [m, f] of glowers) m.emissiveIntensity = f(0);
  M.moss = mossMat('#3f5d1c', '#86a437'); M.mossDark = mossMat('#2d4717', '#648530');
}

function mossMat(c1, c2) {
  const m = std({ roughness: 1 }), a = new THREE.Color(c1), b = new THREE.Color(c2);
  m.userData.moss = true;
  return patch(m, 'moss' + c1, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSh; uniform float uTime; varying float vSh; varying vec3 vOP; varying float vD;')
      .replace('#include <begin_vertex>', 'vSh=aSh; vOP=position; vD=1.; vec3 transformed=position+objectNormal*aSh*.034;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSh,vD; varying vec3 vOP;' + NOISE)
      .replace('#include <color_fragment>', `vec3 q=vOP*130./vD*vec3(1.,.8,1.); vec3 ce=floor(q); float r=h31(ce); vec2 fq=fract(q.xz)-.5; float fw=length(fwidth(q.xz)); float keep=r*1.05-vSh-length(fq)*vSh*.7; if(vSh>.001&&keep<0.&&fw<1.6) discard; if(vSh>.35&&fw>=1.6) discard;
       float big=fb(vOP*2.2/vD), md=vn(vOP*14./vD); diffuseColor.rgb=mix(vec3(${a.r},${a.g},${a.b}),vec3(${b.r},${b.g},${b.b}),smoothstep(.25,.75,big*.75+md*.3+(r-.5)*.35))*mix(.42,1.12,fw<1.6?vSh:.62);`);
  });
}
// Wrap any geometry in fuzzy moss shells
export function mossy(geo, mat = M.moss, layers = 8) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes = { ...geo.attributes }; g.instanceCount = layers;
  g.setAttribute('aSh', new THREE.InstancedBufferAttribute(new Float32Array([...Array(layers)].map((_, i) => i / (layers - 1))), 1));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; return m;
}
