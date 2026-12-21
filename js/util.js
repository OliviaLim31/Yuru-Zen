// Small shared helpers: random, noise, geometry kit, SDF sculpting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const TAU = Math.PI * 2;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + f() * (hi - lo);
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}

// Gradient noise
const P = new Uint8Array(512);
{ const r = rng(7), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const gr = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
const fd = t => t * t * t * (t * (t * 6 - 15) + 10);
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fd(x), v = fd(y), w = fd(z), A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(lerp(lerp(gr(P[AA], x, y, z), gr(P[BA], x - 1, y, z), u), lerp(gr(P[AB], x, y - 1, z), gr(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(gr(P[AA + 1], x, y, z - 1), gr(P[BA + 1], x - 1, y, z - 1), u), lerp(gr(P[AB + 1], x, y - 1, z - 1), gr(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
export const fbm = (x, y = 0, z = 0, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= .5; } return s; };

// Canvas helpers
// the light that shows where to press: a soft gold glow and two rings spreading like on still water
export function glow(g, S, t) { const c = S / 2, k = S / 256, r = g.createRadialGradient(c, c, 0, c, c, 40 * k); r.addColorStop(0, 'rgba(255,243,214,.9)'); r.addColorStop(.45, 'rgba(240,214,158,.45)'); r.addColorStop(1, 'rgba(240,214,158,0)'); g.fillStyle = r; g.beginPath(); g.arc(c, c, 40 * k, 0, TAU); g.fill();
  for (const o of [0, .5]) { const q = (t * .45 + o) % 1; g.strokeStyle = `rgba(236,208,150,${(1 - q) ** 1.5 * .9})`; g.lineWidth = (4 - q * 2.5) * k; g.beginPath(); g.arc(c, c, (30 + q * 70) * k, 0, TAU); g.stroke(); } }
export function canvas(w, h = w, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); draw?.(g, w, h); return c; }
export function canvasTex(c, { repeat = false, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
// Cut-out texture whose transparent texels keep the leaf colour, so no dark fringes
export function leafTex(size, draw) {
  const c = canvas(size, size, draw), d = c.getContext('2d').getImageData(0, 0, size, size), a = d.data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) { r += a[i]; g += a[i + 1]; b += a[i + 2]; n++; }
  r /= n; g /= n; b /= n;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 40) { a[i] = r; a[i + 1] = g; a[i + 2] = b; }
  const t = new THREE.DataTexture(new Uint8Array(a.buffer), size, size); t.flipY = true;
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// Collects many pieces and merges them into one mesh per material
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export class Kit {
  constructor() { this.parts = new Map(); }
  add(mat, geo, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    let g = geo.index ? geo.clone() : geo.clone();
    if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (typeof s === 'number') s = [s, s, s];
    _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s)); g.applyMatrix4(_m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g); return this;
  }
  box(mat, w, h, d, p, r, s) { return this.add(mat, woodBox(w, h, d), p, r, s); }
  build({ cast = true, receive = true } = {}) {
    const g = new THREE.Group();
    for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = cast && !mat.userData.noCast; m.receiveShadow = receive; g.add(m); }
    return g;
  }
}
let boxSeed = rng(99);
// Box whose UVs are in metres with the grain (v) along the longest side
export function woodBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, D = [w, h, d], L = D.indexOf(Math.max(w, h, d));
  const ou = boxSeed(), ov = boxSeed() * 4;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], N = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], ax = N.indexOf(1), o = [0, 1, 2].filter(a => a !== ax);
    const v = o.includes(L) ? L : o[1], u = o.find(a => a !== v);
    uv.setXY(i, q[u] + ou, q[v] * .5 + ov);
  }
  return g;
}

// ---- SDF sculpting (naive surface nets) ----
export const sd = {
  sph: (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  ell: (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]); return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; },
  cap: (p, a, b, r0, r1 = r0) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(r0, r1, h); },
  u: (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; },
  sub: (a, b, k) => { const h = Math.max(k - Math.abs(-b - a), 0) / k; return Math.max(a, -b) + h * h * k * .25; },
};
export function sculpt(f, min, max, n) {
  const sz = max.map((v, i) => v - min[i]), step = Math.max(...sz) / n, N = sz.map(s => Math.ceil(s / step) + 1);
  const [nx, ny, nz] = N, F = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) F[id(x, y, z)] = f([min[0] + x * step, min[1] + y * step, min[2] + z * step]);
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = C.map(c => F[id(x + c[0], y + c[1], z + c[2])]); let neg = 0; for (const q of v) if (q < 0) neg++;
    if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz2 = 0, k = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += lerp(C[a][0], C[b][0], t); sy += lerp(C[a][1], C[b][1], t); sz2 += lerp(C[a][2], C[b][2], t); k++; }
    vi[id(x, y, z)] = pos.length / 3; pos.push(min[0] + (x + sx / k) * step, min[1] + (y + sy / k) * step, min[2] + (z + sz2 / k) * step);
  }
  const quad = (a, b, c, d, fl) => fl ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = F[id(x, y, z)] < 0;
    if (a !== F[id(x + 1, y, z)] < 0) quad(vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y, z)], vi[id(x, y - 1, z)], a);
    if (a !== F[id(x, y + 1, z)] < 0) quad(vi[id(x - 1, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z)], vi[id(x, y, z - 1)], a);
    if (a !== F[id(x, y, z + 1)] < 0) quad(vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x, y, z)], vi[id(x - 1, y, z)], a);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}

export function lathe(pts, seg = 48) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); }
export function tube(pts, r, seg = 24, rs = 8) { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))); return new THREE.TubeGeometry(c, seg, r, rs, false); }
export const store = {
  get(k, d) { try { const v = localStorage.getItem('kantei.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('kantei.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('kantei.' + k); } catch { } },
};

export function latheS(pts, seg = 72, n = 70) { const c = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))); return new THREE.LatheGeometry(c.getPoints(n).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), seg); }
