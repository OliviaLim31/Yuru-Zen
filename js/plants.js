// Trees, bamboo, shrubs, rocks: grown from seeds.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, fbm, V, TAU, lerp, clamp, Kit, smooth } from './util.js';
import { M, mossy } from './mats.js';

const cache = new Map();
const cached = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const dup = g => { const c = g.clone(true); return c; };

function limb(pts, radii, sides) {
  const pos = [], idx = [], n = pts.length; let up = V(.3, .1, 1).normalize();
  for (let i = 0; i < n; i++) { const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); const a = up.clone().cross(t).normalize(), b = t.clone().cross(a); up = b.clone();
    for (let k = 0; k < sides; k++) { const q = k / sides * TAU, r = radii[i] * (1 + .12 * noise(k * .9, i * .5, radii[0] * 40)); pos.push(pts[i].x + (a.x * Math.cos(q) + b.x * Math.sin(q)) * r, pts[i].y + (a.y * Math.cos(q) + b.y * Math.sin(q)) * r, pts[i].z + (a.z * Math.cos(q) + b.z * Math.sin(q)) * r); } }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const card = new THREE.PlaneGeometry(1, 1);
// leaves: [{p, n, s, c, up}]
export function leaves(mat, list, cast = true) {
  const g = new THREE.BufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position); g.setAttribute('normal', card.attributes.normal); g.setAttribute('uv', card.attributes.uv);
  const N = new Float32Array(list.length * 3), m = new THREE.InstancedMesh(g, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((l, i) => { o.position.copy(l.p); o.rotation.set(...l.r); o.scale.setScalar(l.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(l.c)); N.set([l.n.x, l.n.y, l.n.z], i * 3); });
  g.setAttribute('aN', new THREE.InstancedBufferAttribute(N, 3)); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; return m;
}
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t));

function grow(o) {
  const r = rng(o.seed), geos = [], tips = [];
  const go = (p, d, rad, len, lvl) => {
    const n = lvl === 0 ? 7 : 5, pts = [p.clone()], rs = [rad * (lvl === 0 ? 1.35 : 1)];
    for (let i = 1; i <= n; i++) { d.x += r.range(-1, 1) * o.twist; d.z += r.range(-1, 1) * o.twist; d.y += r.range(-.6, .6) * o.twist + o.trop[Math.min(lvl, o.trop.length - 1)]; d.normalize(); p = p.clone().addScaledVector(d, len / n); pts.push(p); rs.push(rad * lerp(1, o.taper, i / n)); if (lvl >= o.levels - 1 && i > 1) tips.push({ p: p.clone(), lvl }); }
    geos.push(limb(pts, rs, lvl === 0 ? 12 : lvl === 1 ? 8 : 5)); if (lvl >= o.levels) return;
    const k = o.split[Math.min(lvl, o.split.length - 1)], a0 = r() * TAU;
    for (let i = 0; i < k; i++) { const az = a0 + i / k * TAU + r.range(-.4, .4), an = r.range(...o.angle[Math.min(lvl, o.angle.length - 1)]); const s = V(Math.cos(az), 0, Math.sin(az)); const side = s.addScaledVector(d, -s.dot(d)).normalize(); const nd = d.clone().multiplyScalar(Math.cos(an)).addScaledVector(side, Math.sin(an)).normalize(); const at = lvl === 0 || i < 2 ? pts[n] : pts[n - 1 - (i % 2)]; go(at.clone(), nd, rs[n] * r.range(.62, .84), len * r.range(...o.len), lvl + 1); }
  };
  for (const s of o.stems) go(V(...(s.p || [0, 0, 0])), V(...s.d).normalize(), s.r, s.l, 0);
  const wood = mergeGeometries(geos); wood.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(wood.attributes.position.count * 2), 2));
  return { wood, tips, r };
}
function crown(tips, r, { per, size, spread, color, up = .35, cut = 0 }) {
  const c = V(); let top = -9, bot = 99; for (const t of tips) { c.add(t.p); top = Math.max(top, t.p.y); bot = Math.min(bot, t.p.y); } c.divideScalar(tips.length); c.y = lerp(bot, c.y, .4); const L = [];
  for (const t of tips) for (let i = 0; i < per; i++) { const p = t.p.clone().add(V((r() + r() - 1) * spread[0], (r() + r() - 1) * spread[1] + spread[1] * .25, (r() + r() - 1) * spread[0])); const n = p.clone().sub(c).normalize(); n.y += up; n.normalize(); L.push({ p, n, s: r.range(...size), r: [r.range(-1.1, 1.1), r() * TAU, r.range(-1.1, 1.1)], c: color(p, (p.y - bot) / (top - bot + .01), r) }); }
  return L;
}
const asm = (wood, mat, lv, lm) => { const g = new THREE.Group(), w = new THREE.Mesh(wood, mat); w.castShadow = w.receiveShadow = true; g.add(w, leaves(lm, lv)); return g; };

export const sakura = (seed = 1) => dup(cached('sak' + seed, () => {
  const t = grow({ seed: seed * 13 + 5, levels: 3, twist: .16, taper: .72, trop: [.02, .0, -.02, -.05], split: [4, 3, 3], angle: [[.55, .95], [.4, .85], [.4, .9]], len: [.74, .98], stems: [{ d: [.16, 1, .1], r: .17, l: 1.35 }] });
  return asm(t.wood, M.barkDark, crown(t.tips, t.r, { per: 14, size: [.28, .5], spread: [.52, .36], color: (p, h, r) => mix('#f6c3c9', '#fffaf6', h * .55 + r() * .55) }), M.blossom);
}));
export const maple = (seed = 1, pal = 'red') => dup(cached('map' + seed + pal, () => {
  const t = grow({ seed: seed * 7 + 2, levels: 3, twist: .15, taper: .74, trop: [.04, .02, -.02, -.04], split: [3, 3, 3], angle: [[.45, .8], [.5, .9], [.5, 1]], len: [.72, .95], stems: [{ d: [.28, 1, .1], r: .12, l: 1.5 }, { p: [-.1, 0, .05], d: [-.42, 1, -.1], r: .1, l: 1.35 }] });
  const C = { red: ['#c01d10', '#e8481a', '#f38a2a'], orange: ['#e0661a', '#f2a02c', '#f7cf4a'], green: ['#7f9e2c', '#a8bb3a', '#dcc84a'] }[pal];
  return asm(t.wood, M.bark, crown(t.tips, t.r, { per: 17, size: [.28, .5], spread: [.62, .22], up: .6, color: (p, h, r) => { const q = clamp(.5 + fbm(p.x * .5, p.y * .6, p.z * .5 + seed) * 1.5 + r.range(-.22, .22) + (.5 - h) * .5); return q < .5 ? mix(C[0], C[1], q * 2) : mix(C[1], C[2], q * 2 - 1); } }), M.maple);
}));
export const pine = (seed = 1) => dup(cached('pin' + seed, () => {
  const r = rng(seed * 11 + 3), geos = [], L = []; let p = V(), d = V(.5, 1, .1).normalize(); const pts = [p.clone()], rs = [.17]; const H = 11;
  for (let i = 1; i <= H; i++) { d.set(Math.sin(i * .95 + seed) * .62, 1, Math.cos(i * .8 + seed * 2) * .36).normalize(); p = p.clone().addScaledVector(d, .25); pts.push(p); rs.push(lerp(.14, .035, i / H)); }
  geos.push(limb(pts, rs, 10));
  const pad = (c, R) => { const n = Math.round(95 * R * R + 24); for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt(i / n), up = Math.sqrt(1 - q * q * .92); const o = V(Math.cos(a) * q * R, up * R * .38 - .05, Math.sin(a) * q * R); const nn = V(o.x, o.y * 2.2 + .12, o.z).normalize(); L.push({ p: c.clone().add(o), n: nn, s: r.range(.22, .32), r: [nn.z * .9 + r.range(-.35, .35), r() * TAU, -nn.x * .9 + r.range(-.35, .35)], c: mix('#5d8146', '#c2d98c', up * .65 + r() * .4) }); } };
  for (let i = 3; i < H; i++) { const a = i * 2.35 + seed, l = lerp(1.15, .4, (i - 3) / (H - 3)) * r.range(.85, 1.1), s = pts[i], e = s.clone().add(V(Math.cos(a) * l, r.range(-.05, .12), Math.sin(a) * l)), m = s.clone().lerp(e, .5).add(V(0, .1, 0)); geos.push(limb([s, m, e], [rs[i] * .6, rs[i] * .45, .015], 6)); pad(e, lerp(.56, .34, (i - 3) / (H - 3)) * r.range(.9, 1.15)); if (l > .8) pad(m.clone().add(V(0, .06, 0)), .3); }
  pad(pts[H], .4); const w = mergeGeometries(geos); w.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(w.attributes.position.count * 2), 2)); return asm(w, M.barkPine, L, M.pine);
}));

const culm = () => cached('culm', () => { const geos = []; for (let i = 0; i < 17; i++) { const y = i * .34, b = .00022 * i * i * i * .5; const r = .042 * (1 - i / 24); geos.push(new THREE.CylinderGeometry(r * .96, r, .33, 8, 1, true).translate(b * 1.5, y + .17, 0), new THREE.CylinderGeometry(r * 1.0, r * 1.13, .022, 8, 1).translate(b * 1.5, y + .005, 0)); } return mergeGeometries(geos); });
export function bamboo(spots, seed = 1, { cast = true } = {}) { // spots: [x,z,scale]
  const r = rng(seed * 5 + 1), g = new THREE.Group(), m = new THREE.InstancedMesh(culm(), M.bamboo, spots.length), o = new THREE.Object3D(), L = [];
  spots.forEach(([x, z, s], i) => { o.position.set(x, 0, z); o.rotation.set(r.range(-.05, .05), r() * TAU, r.range(-.05, .05)); o.scale.set(s, s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, mix('#ffffff', '#e8e08a', r() * .8)); const k = 22; for (let j = 0; j < k; j++) { const t = r.range(.34, 1), p = V(.0011 * Math.pow(t * 17, 3) * .25, t * 5.7, 0).applyMatrix4(o.matrix), a = r() * TAU, R = r.range(.15, .75) * (1.25 - t * .6) * s; p.x += Math.cos(a) * R; p.z += Math.sin(a) * R; L.push({ p, n: V(Math.cos(a), .75, Math.sin(a)).normalize(), s: r.range(.5, .85) * s, r: [r.range(-.5, .5), a, r.range(-.4, .4)], c: mix('#a8c468', '#eef3a4', r()) }); } });
  m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; g.add(m, leaves(M.bambooLeaf, L, cast)); return g;
}
export const bambooClump = (seed = 1) => dup(cached('bc' + seed, () => { const r = rng(seed + 60); return bamboo([...Array(6)].map(() => [r.range(-.35, .35), r.range(-.3, .3), r.range(.5, .72)]), seed); }));

export const bush = (seed = 1, tint = 0) => dup(cached('bu' + seed + tint, () => {
  const r = rng(seed * 3 + 9), g = new THREE.Group(), s = new THREE.SphereGeometry(.5, 24, 14, 0, TAU, 0, 1.75), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 1 + noise(v.x * 3 + seed, v.y * 3, v.z * 3) * .12; p.setXYZ(i, v.x * k * .95, v.y * k * .72, v.z * k * .95); } s.computeVertexNormals();
  const b = new THREE.Mesh(s, M.mossCore ||= new THREE.MeshStandardMaterial({ color: '#2c4216', roughness: 1 })); b.castShadow = b.receiveShadow = true; const L = [], n = 260; for (let i = 0; i < n; i++) { const y = 1 - i / n * 1.12, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = V(Math.cos(a) * q, y, Math.sin(a) * q), k = .5 * (1 + noise(d.x * 1.5 + seed, d.y * 1.5, d.z * 1.5) * .12); L.push({ p: V(d.x * k, d.y * k * .76, d.z * k), n: d.clone().setY(d.y + .3).normalize(), s: r.range(.17, .25), r: [r.range(-1, 1), r() * TAU, r.range(-1, 1)], c: tint ? mix('#d56a8a', '#f5d6df', r()) : mix('#7d9c50', '#dbe88f', d.y * .5 + r() * .5) }); }
  g.add(b, leaves(M.bush, L)); return g;
}));
export const fern = (seed = 1) => dup(cached('fe' + seed, () => { const r = rng(seed + 40), L = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r(); L.push({ p: V(Math.cos(a) * .12, .17, Math.sin(a) * .12), n: V(Math.cos(a) * .4, 1, Math.sin(a) * .4).normalize(), s: r.range(.36, .5), r: [r.range(-.5, -.15), a, 0], c: mix('#9fb860', '#e6efa2', r()) }); } const g = new THREE.Group(); g.add(leaves(M.fern, L)); return g; }));

// Chiselled rock: a sphere cut by random planes, then weathered
export const rockGeo = (seed = 1, flat = 0) => cached('rk' + seed + flat, () => {
  const r = rng(seed * 17 + 3), pl = [...Array(13)].map(() => [V(r.range(-1, 1), r.range(-.8, 1), r.range(-1, 1)).normalize(), r.range(.62, .98)]); let g = new THREE.IcosahedronGeometry(1, 13); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let k = 0; for (const [n, q] of pl) { const t = d.dot(n); if (t > .05) k += Math.pow(t / q, 14); } let R = Math.pow(k + .35, -1 / 14); R *= 1 + fbm(d.x * 1.6 + seed, d.y * 1.6, d.z * 1.6, 5) * .26; let y = d.y * R; if (flat) y = y > 0 ? Math.min(y, .9 + noise(d.x * 3, d.z * 3) * .05) : y; p.setXYZ(i, d.x * R, y, d.z * R); }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2)); return g;
});
export function rock(seed = 1, s = [1, 1, 1], mat = M.stone, sink = .3) { mat.shadowSide = THREE.DoubleSide; /* the far side of a rock is under the sand, so its near side has to throw the shadow too */ const m = new THREE.Mesh(rockGeo(seed % 7), mat); m.scale.set(...s); m.position.y = s[1] * (1 - sink) * .72; m.rotation.y = seed * 1.7; m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g; }
export const pebbleGeo = () => cached('peb', () => { const g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 1 + noise(v.x * 1.3 + 4, v.y * 1.3, v.z * 1.3) * .16; p.setXYZ(i, v.x * k, v.y * k, v.z * k); } g.computeVertexNormals(); return g; });
export function moundGeo(seed = 1, R = 1, H = .4) { const g = new THREE.CircleGeometry(1, 64, 0, TAU); const pg = new THREE.RingGeometry(.001, 1, 72, 22); pg.rotateX(-Math.PI / 2); const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.hypot(x, z), a = Math.atan2(z, x), k = 1 + noise(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4) * .34; const h = Math.pow(Math.max(0, 1 - q * q), .62); p.setXYZ(i, x * R * k, h * H * (1 + noise(x * 2 + seed, z * 2) * .35) - .015, z * R * k); } pg.computeVertexNormals(); g.dispose(); return pg; }
export function mossMound(seed = 1, R = 1, H = .4) { const g = new THREE.Group(), geo = cached('mm' + seed + R + H, () => moundGeo(seed, R, H)); g.add(mossy(geo)); const b = new THREE.Mesh(geo, M.mossCore ||= new THREE.MeshStandardMaterial({ color: '#2c4216', roughness: 1 })); b.castShadow = true; b.scale.y = .98; g.add(b); return g; }
