// Click anything and be taken there: works out which place, object or patch of gravel a click landed on.
import * as THREE from 'three';
import { V, clamp } from './util.js';
import { FL, HZ } from './house.js';
import { groundY, sdPond } from './garden.js';
import { CAT } from './editor.js';

const B = (x0, x1, y0, y1, z0, z1) => new THREE.Box3(V(x0, y0, z0), V(x1, y1, z1)), w = HZ.w + .2;
// indoors: [box, label, where]
const ROOM = {
  tea: [[B(-4.4, -2.95, FL, FL + .5, -9.6, -8.8), '点一碗茶', 'tea!'], [B(-6, -3.4, FL, FL + 2.4, HZ.back, HZ.back + .95), '床之间', 'toko']],
  study: [[B(2.8, 4.4, FL, FL + .85, -8.95, -8.15), '做我的沙盘', 'tray!'], [B(6.2, 7.2, FL, FL + .95, -11.4, -9.7), '坐到书桌前', 'desk!'], [B(1.4, 6, FL, FL + 2.4, HZ.back, HZ.back + .95), '书斋', 'shelf']],
};
// outdoors
const YARD = [
  [B(-w - .7, 0, .62, 5.8, HZ.back - .6, HZ.front), '茶室', 'tea@'], [B(0, w + .7, .62, 5.8, HZ.back - .6, HZ.front), '我的房间', 'study@'], [B(-w - .3, w + .3, 0, FL + .25, HZ.front, HZ.deck), '缘侧', 'deck'],
  [B(-10.1, -4.6, 0, 1.75, .5, 1.9), '池畔', 'pond'], [B(6.35, 9.45, 1.9, 2.95, 5.35, 8.45), '樱下舞扇', 'fan@'], [B(5.9, 8.1, 0, .85, 6.3, 7.7), '樱下舞扇', 'fan@'],
  [B(-6.3, -4.9, 0, 1.2, -5.2, -4), '蹲踞', null, [-5.5, .7, -4.6], 2.3], [B(-10.5, -8.9, 0, 1.2, -2, -1.1), '添水', null, [-9.6, .5, -1.5], 2.4], [B(3.3, 6.3, 0, 3.3, 13.1, 13.8), '庭门', null, [4.8, 1.5, 13.4], 4.2],
];
const p = V(), s = new THREE.Sphere();

export function whatIs(ray, editor) {
  const o = ray.ray.origin, d = ray.ray.direction, r = ray.ray, best = { t: 1e9 };
  const box = ([b, label, go, at, R]) => { if (b.containsPoint(o) || !r.intersectBox(b, p)) return; const t = p.distanceTo(o); if (t < best.t) Object.assign(best, { t, label, go, at: at && V(...at), R, item: null }); };
  if (o.z > HZ.back && o.z < HZ.front && Math.abs(o.x) < HZ.w && o.y < FL + HZ.ceil) { // sitting in a room
    const me = o.x < 0 ? 'tea' : 'study'; ROOM[me].forEach(box); if (best.t < 1e9) return best;
    const x0 = me === 'tea' ? -HZ.w : 0, out = [[d.z > 0 ? (HZ.front - o.z) / d.z : 1e9, 'south'], [d.z < 0 ? (HZ.back - o.z) / d.z : 1e9, 'wall'], [d.x > 0 ? (x0 + HZ.w - o.x) / d.x : 1e9, me === 'tea' ? 'next' : 'wall'], [d.x < 0 ? (x0 - o.x) / d.x : 1e9, me === 'tea' ? 'wall' : 'next'], [d.y < 0 ? (FL - o.y) / d.y : (FL + HZ.ceil - o.y) / d.y, 'wall']].sort((a, b) => a[0] - b[0])[0];
    if (out[1] === 'next') return { label: me === 'tea' ? '我的房间' : '茶室', go: me === 'tea' ? 'study@' : 'tea@' }; if (out[1] === 'wall') return { label: '', go: me, quiet: true };
  }
  YARD.forEach(box); const room = best.go === 'tea@' || best.go === 'study@';
  for (const it of editor.items) { const c = CAT[it.id], y = groundY(it.x, it.z), tree = c.g === 'plant' && c.h > 2; const tries = tree ? [[y + c.h * .7 * it.s, (it.id === 'pine' ? 1 : 1.45) * it.s], [y + .8 * it.s, .45 * it.s]] : [[y + c.h * it.s * .5, Math.max(c.r, c.h * .42) * it.s]]; for (const [cy, R] of tries) { s.set(V(it.x, cy, it.z), R); if (s.containsPoint(o) || !r.intersectSphere(s, p)) continue; const t = p.distanceTo(o); if (tree && cy > y + it.s && room) continue; /* leaves never stand between a click and the house */ if (t < best.t) { const near = (x, z) => Math.hypot(it.x - x, it.z - z) < 1.2; Object.assign(best, { t, label: c.n, go: it.id === 'buddha' && near(10, -2.3) ? 'buddha' : it.id === 'sakura' && near(9.75, 3.75) ? 'fan@' : null, at: V(it.x, y + Math.min(1.9, c.h * it.s * .55), it.z), R: tree ? (it.id === 'pine' ? 5 : 7.8) : 2.5 + c.r * it.s * 1.5, item: it }); if (best.go === 'buddha') best.label = '佛前'; if (best.go === 'fan@') best.label = '樱下舞扇'; } } }
  if (d.y < 0) { const t = -o.y / d.y; if (t < best.t) { r.at(t, p); if (sdPond(p.x, p.z) < .1 && Math.abs(p.x) < 11.8) return { t, label: '池畔', go: 'pond', water: p.clone() }; if (Math.abs(p.x) < 11.7 && p.z > HZ.deck && p.z < 12.9) return { t, label: '', walk: true, at: V(p.x, groundY(p.x, p.z), p.z), R: 2.7 }; } }
  return best.t < 1e9 ? best : null;
}

// Somewhere clear to stand, on the visitor's side of the thing they clicked
export function standAt(at, R, from, editor, skip) {
  const a0 = Math.atan2(from.x - at.x, Math.max(from.z, HZ.deck) - at.z); let pick = null;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const a = a0 + k * .42, x = clamp(at.x + Math.sin(a) * R, -10.6, 10.6), z = clamp(at.z + Math.cos(a) * R, -5.2, 12.2); const far = Math.hypot(x - at.x, z - at.z); if (far < R * .6) continue; const hit = editor.items.some(i => i !== skip && CAT[i.id].h * i.s > .9 && Math.hypot(i.x - x, i.z - z) < CAT[i.id].r * i.s + (CAT[i.id].h > 2 && CAT[i.id].g === 'plant' ? .9 : .55)) || Math.hypot(x - 7.9, z - 6.9) < .9; pick ||= V(x, 1.6, z); if (!hit) { pick = V(x, 1.6, z); break; } }
  pick ||= V(clamp(from.x, -10, 10), 1.6, clamp(from.z, -5, 12)); pick.y += groundY(pick.x, pick.z) * .8; return pick;
}
