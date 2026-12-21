// Placing stones, trees and charms: used for the big garden and for the desk tray.
import * as THREE from 'three';
import { V, store, damp, clamp } from './util.js';
import { M, toInterior } from './mats.js';
import * as PL from './plants.js';
import * as PR from './props.js';
import { TOOL } from './sand.js';

const R = (seed, s, mat, sink) => () => PL.rock(seed, s, mat && M[mat], sink);
// n: name, r: footprint, h: height, ring: rows of raked rings around it
export const canRing = id => !!CAT[id].ring || CAT[id].g === 'stone', rippled = i => CAT[i.id].ring ? !!i.w : i.w === 2; // flat stones have no ripples unless asked (w 2)
export const CAT = {
  rock1: { n: '立石', make: R(1, [.62, 1.0, .55]), r: .62, h: 1.3, ring: 1, g: 'stone' }, rock2: { n: '卧石', make: R(2, [1.0, .5, .66], 'stoneB'), r: .85, h: .7, ring: 1, g: 'stone' }, rock3: { n: '圆石', make: R(5, [.62, .42, .55], 'stoneW'), r: .58, h: .6, ring: 1, g: 'stone' }, rock4: { n: '景石', make: R(3, [.8, .72, .62]), r: .72, h: 1, ring: 1, g: 'stone' },
  stack: { n: '叠石', make: PR.stack, r: .72, h: .95, ring: 1, g: 'stone' }, path: { n: '飞石', make: PR.path, r: .3, h: .25, ring: 0, g: 'stone' }, gems: { n: '彩石', make: PR.gems, r: .3, h: .3, ring: 0, g: 'stone' }, slab: { n: '踏石', make: () => { const m = new THREE.Mesh(PL.rockGeo(4, 1), M.slab); m.scale.set(.5, .09, .42); m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g; }, r: .45, h: .15, ring: 0, g: 'stone' },
  xmas: { n: '圣诞树', make: PR.xmas, r: .66, h: 3.2, ring: 1, g: 'plant' },
  sakura: { n: '樱', make: v => PL.sakura(1 + (v || 0) % 2), r: .3, h: 3.4, ring: 1, g: 'plant' }, maple: { n: '红枫', make: v => PL.maple(1 + (v || 0) % 2, 'red'), r: .35, h: 3.2, ring: 1, g: 'plant' }, maple2: { n: '金枫', make: () => PL.maple(3, 'orange'), r: .35, h: 3.2, ring: 1, g: 'plant' }, pine: { n: '黑松', make: v => PL.pine(1 + (v || 0) % 2), r: .3, h: 2.9, ring: 1, g: 'plant' }, bamboo: { n: '竹', make: () => PL.bambooClump(1), r: .5, h: 3.4, ring: 1, g: 'plant' },
  moss: { n: '苔山', make: v => PL.mossMound(1 + (v || 0) % 3, 1.15, .5), r: 1.1, h: .55, ring: 1, g: 'plant' }, bush: { n: '刈込', make: () => PL.bush(1), r: .5, h: .45, ring: 1, g: 'plant' }, azalea: { n: '杜鹃', make: () => PL.bush(2, 1), r: .5, h: .45, ring: 1, g: 'plant' }, fern: { n: '蕨', make: () => PL.fern(1), r: .25, h: .45, ring: 0, g: 'plant' },
  lantern: { n: '春日灯笼', make: PR.lanternTall, r: .36, h: 2.1, ring: 1, g: 'charm', light: 1.33 }, lantern2: { n: '雪见灯笼', make: PR.lanternSnow, r: .5, h: 1.2, ring: 1, g: 'charm', light: .57 }, buddha: { n: '佛', make: PR.buddha, r: .68, h: 2, ring: 1, g: 'charm' }, incense: { n: '莲香', make: PR.incense, r: .42, h: 1.7, ring: 1, g: 'charm' },
  torii: { n: '鸟居', make: PR.torii, r: .25, h: 2.3, ring: 0, g: 'charm' }, pagoda: { n: '五重塔', make: PR.pagoda, r: .58, h: 2.9, ring: 1, g: 'charm' }, bridge: { n: '石桥', make: () => { const b = PR.bridge(2.6, .85, .42, M.stoneW); return b; }, r: .5, h: .9, ring: 0, g: 'charm' }, house: { n: '小庵', make: PR.miniHouse, r: 1, h: 1.6, ring: 1, g: 'charm' },
  lotus: { n: '莲', make: PR.lotus, lift: .14, float: 1, r: .62, h: .35, ring: 1, g: 'charm' }, koi: { n: '锦鲤', make: PR.koi, r: .4, h: .3, ring: 0, g: 'charm' }, frog: { n: '蛙', make: PR.frog, r: .32, h: .45, ring: 1, g: 'charm' }, cat: { n: '猫', make: PR.cat, r: .4, h: .35, ring: 0, g: 'charm' },
};

export class Placer {
  constructor({ key, root, sand, bounds, groundY = () => 0, staticRings = [], indoor = false, defaults = [], avoid, wet = true }) {
    Object.assign(this, { key, root, sand, bounds, groundY, staticRings, indoor, defaults, avoid, items: [], sel: null, hist: [], wet, onChange: null }); // wet: does something newly set down get ripples raked round it
    this.mark = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .42, .3), transparent: true, opacity: .9, depthTest: false })); this.mark.visible = false; this.mark.renderOrder = 20; root.add(this.mark);
    this.proxy = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12)); this._c = V();
  }
  load(list) { for (const i of this.items) this.root.remove(i.o); this.items = []; this.sel = null; this.mark.visible = false; for (const d of list) this._make(d); this.ring(); }
  _make(d) { const c = CAT[d.id]; if (!c) return; let o = c.make(d.v); if (this.indoor) toInterior(o); const it = { ...d, w: d.w ?? 1, o, dy: 0, vy: 0 }; o.position.set(d.x, 0, d.z); this.items.push(it); this.root.add(o); this._fit(it); return it; }
  base(it) { const c = CAT[it.id], y = this.groundY(it.x, it.z); return c.float && y < -.2 ? -.1 : y + (c.lift || 0) * (this.indoor ? 1 : .35); }
  _fit(it) { it.o.position.set(it.x, this.base(it) + it.dy, it.z); it.o.rotation.y = it.r; it.o.scale.setScalar(it.s); if (this.sel === it) { const c = CAT[it.id]; this.mark.position.set(it.x, this.groundY(it.x, it.z) + .05, it.z); this.mark.scale.setScalar(Math.max(.35, c.r * it.s * 1.25)); } }
  data() { return this.items.map(({ id, x, z, r, s, v, w }) => ({ id, x: +x.toFixed(3), z: +z.toFixed(3), r: +r.toFixed(3), s: +s.toFixed(3), v, w })); }
  snap() { this.hist.push({ i: this.data(), k: this.sand.strokes.slice() }); if (this.hist.length > 60) this.hist.shift(); }
  undo() { const h = this.hist.pop(); if (!h) return false; this.sand.strokes = h.k; if (JSON.stringify(h.i) !== JSON.stringify(this.data())) this.load(h.i); else this.sand.redraw(); this.save(); return true; }
  all() { return { items: this.data(), strokes: this.sand.strokes, pat: this.sand.pattern, wet: this.wet }; }
  save() { this.ok = store.set(this.key, this.all()); this.onChange?.(); }
  put(d) { this.sand.strokes = (d.strokes || []).map(s => ({ ...s, p: s.p.slice() })); this.sand.pattern = d.pat ?? this.sand.pattern; this.wet = d.wet ?? this.wet; this.load(d.rings === false ? d.items.map(i => ({ ...i, w: i.w ?? 0 })) : d.items); } // trays from before ripples were per stone: one switch for all
  restore() { const d = store.get(this.key); if (d?.items) { this.put(d); return true; } this.load(this.defaults); return false; }
  // Put something in the roomiest spot near (x, z) without touching what is already there
  tuck(id, x, z) { const c = CAT[id]; let best = null, top = 0; for (let a = -7; a <= 7; a += .35) for (let b = -4.4; b <= 4.4; b += .35) { const [p, q] = this.inside(a, b); if (Math.hypot(p - a, q - b) > .01) continue; let f = 1.3, hid = 0; for (const i of this.items) { const k = CAT[i.id], R = (k.g === 'plant' && k.h > 2 ? 1.75 : k.r) * i.s; f = Math.min(f, Math.hypot(i.x - p, i.z - q) - R - c.r); if (k.h * i.s > 1 && i.z > q && Math.abs(i.x - p) < R + c.r) hid = 1; } const s = f - hid - .13 * Math.abs(p - x) - .13 * Math.abs(q - z) + 2; if (f > .05 && s > top) { top = s; best = [p, q]; } } if (!best) return; const it = this._make({ id, x: best[0], z: best[1], r: 0, s: 1.22, v: 0 }); this.ring(); this.save(); return it; }
  reset() { this.snap(); this.sand.strokes = []; this.load(this.defaults); this.save(); }
  ring() { const sp = this.sand.spacing, C = this.items.filter(rippled).sort((a, b) => b.s - a.s).map(i => { const r = CAT[i.id].r * i.s; return [i.x, i.z, r, clamp(Math.round(r * 1.1 / sp + 2), 2, 5) * sp]; }); this.sand.setCircles([...this.staticRings, ...C]); }
  inside(x, z) { const b = this.bounds; if (b.round) { const d = Math.hypot(x, z), R = b.round; return d > R ? [x * R / d, z * R / d] : [x, z]; } return [clamp(x, b.x0, b.x1), clamp(z, b.z0, b.z1)]; }
  add(id, x, z, drop = true) { this.snap(); const n = this.items.filter(i => i.id === id).length; [x, z] = this.inside(x, z); let t = 0; while (this.items.some(i => Math.hypot(i.x - x, i.z - z) < (CAT[i.id].r * i.s + CAT[id].r) * .8) && t < 60) { t++; const a = t * 2.4, q = Math.sqrt(t) * .55; const p = this.inside(x + Math.cos(a) * q, z + Math.sin(a) * q); if (!this.items.some(i => Math.hypot(i.x - p[0], i.z - p[1]) < (CAT[i.id].r * i.s + CAT[id].r) * .8)) { [x, z] = p; break; } } const it = this._make({ id, x, z, r: n * .9, s: 1, v: n, w: this.wet && CAT[id].ring ? 1 : 0 }); if (drop) { it.dy = 1.1; it.vy = 0; } this.select(it); this.ring(); this.save(); return it; }
  select(it) { this.sel = it; this.mark.visible = !!it; if (it) this._fit(it); this.onSelect?.(it); }
  pick(ray) { let best = null, bd = 1e9; for (const it of this.items) { const c = CAT[it.id]; this.proxy.position.set(it.x, this.groundY(it.x, it.z) + c.h * it.s / 2, it.z); const pr = Math.max(.28, c.g === 'plant' && c.h > 2 ? .55 : c.r) * it.s; this.proxy.scale.set(pr, c.h * it.s, pr); this.proxy.updateMatrix(); this.proxy.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.proxy.matrix); const h = ray.intersectObject(this.proxy); if (h[0] && h[0].distance < bd) { bd = h[0].distance; best = it; } } return best; }
  drag(it, x, z) { [x, z] = this.inside(x, z); it.x = x; it.z = z; this._fit(it); const n = performance.now(); if (!this._rt || n - this._rt > 50) { this._rt = n; this.ring(); } }
  turn(a) { const i = this.sel; if (i) { i.r += a; this._fit(i); } } size(k) { const i = this.sel; if (i) { i.s = clamp(i.s * k, .35, 2.4); this._fit(i); this.ring(); } }
  get rings() { const L = this.items.filter(i => CAT[i.id].ring); return L.length ? L.some(i => i.w) : this.wet; }
  set rings(on) { this.snap(); this.wet = on; for (const i of this.items) i.w = on && CAT[i.id].ring ? 1 : 0; this.ring(); this.save(); }
  ripple() { const i = this.sel; if (!i) return; this.snap(); i.w = rippled(i) ? 0 : CAT[i.id].ring ? 1 : 2; this.ring(); this.save(); }
  remove() { const i = this.sel; if (!i) return; this.snap(); this.root.remove(i.o); this.items.splice(this.items.indexOf(i), 1); this.select(null); this.ring(); this.save(); }
  tick(dt) { let mv = false; for (const i of this.items) if (i.dy > 0 || i.vy) { i.vy -= 16 * dt; i.dy += i.vy * dt; if (i.dy <= 0) { i.dy = 0; if (i.vy < -2.4) { i.vy *= -.16; this.onLand?.(i); } else i.vy = 0; } this._fit(i); mv = true; } return mv; }
}

export const GARDEN = [
  { id: 'rock1', x: 1.45, z: .05, r: .3, s: 1.22, v: 0 }, { id: 'rock2', x: 2.5, z: .75, r: .5, s: .9, v: 0 }, { id: 'rock3', x: .62, z: .78, r: 1, s: .8, v: 0 },
  { id: 'rock2', x: -.6, z: -2.6, r: 2.2, s: .78, v: 1 }, { id: 'rock4', x: .35, z: -2.95, r: 1, s: .55, v: 1 }, { id: 'rock4', x: 4.9, z: 4.2, r: .4, s: .95, v: 0 }, { id: 'rock3', x: 5.75, z: 4.75, r: 2, s: .72, v: 1 }, { id: 'rock2', x: 5.3, z: .6, r: .8, s: .62, v: 1 },
  { id: 'sakura', x: 9.75, z: 3.75, r: 2.3, s: 1.15, v: 0 }, { id: 'sakura', x: -10.6, z: 7.6, r: .5, s: 1.12, v: 1 }, { id: 'sakura', x: 9.2, z: 10.9, r: 4, s: 1.1, v: 1 },
  { id: 'maple', x: -10.3, z: -4.6, r: .6, s: 1.28, v: 0 }, { id: 'maple', x: -3.7, z: 10.6, r: 2.6, s: 1.08, v: 1 }, { id: 'maple2', x: 8.3, z: -5.7, r: 1.2, s: 1.18, v: 0 },
  { id: 'pine', x: 4.9, z: -3.4, r: .4, s: 1.0, v: 0 }, { id: 'pine', x: -5.2, z: 7.1, r: 2, s: .85, v: 1 }, { id: 'moss', x: -5.2, z: 7.1, r: 0, s: 1.05, v: 1 },
  { id: 'lantern', x: -4.35, z: -3.7, r: .4, s: .92, v: 0 }, { id: 'lantern2', x: -4.75, z: -.75, r: .3, s: 1, v: 0 }, { id: 'lantern', x: 7.7, z: -3.6, r: 0, s: .95, v: 1 }, { id: 'lantern2', x: 4.3, z: 8.3, r: .7, s: .9, v: 1 },
  { id: 'buddha', x: 10.0, z: -2.3, r: -.95, s: 1.1, v: 0 }, { id: 'azalea', x: 11.4, z: -.9, r: 0, s: 1.2, v: 0 }, { id: 'azalea', x: 10.9, z: -4.1, r: 1, s: 1.5, v: 0 }, { id: 'azalea', x: -11.3, z: 3.4, r: 1, s: 1.5, v: 0 }, { id: 'bush', x: 3.75, z: -2.75, r: 1, s: .8, v: 0 },
];
export const TRAY = [
  { id: 'moss', x: -5.6, z: -2.6, r: .3, s: 1.25, v: 0 }, { id: 'sakura', x: -5.7, z: -2.7, r: 1.2, s: 1, v: 0 }, { id: 'stack', x: 4.5, z: 1.3, r: .4, s: 1.15, v: 0 }, { id: 'torii', x: -.6, z: -3.1, r: .05, s: .95, v: 0 }, { id: 'path', x: -.5, z: -1.2, r: 1.5, s: 1, v: 0 }, { id: 'moss', x: 5.9, z: -3.2, r: .4, s: .9, v: 2 }, { id: 'pagoda', x: 4.2, z: -3.2, r: .5, s: .85, v: 0 }, { id: 'xmas', x: 1.8, z: -2.7, r: 0, s: 1.22, v: 0 }, { id: 'lotus', x: -3.4, z: 2.4, r: .4, s: 1, v: 0 },
];
