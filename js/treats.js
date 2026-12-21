// Tea and sweets left on the tables: ask before drinking or eating, and fill the cup again when its empty bowl is tapped.
// Kept only for this visit, so everything is full again next time.
import * as THREE from 'three';
import { V, damp, lerp } from './util.js';

const box = new THREE.Box3(), at = V();
export class Treats {
  constructor(list) { this.list = list.filter(t => t.kind === 'food' ? t.items?.length : t.top).map(t => ({ ...t, left: t.kind === 'food' ? t.items.length : 1, a: 1, eat: t.kind === 'food' ? t.items.map(() => 1) : null, y0: t.top?.position.y })); }
  hit(r) { let best = null, bd = 4.5; for (const t of this.list) { box.setFromObject(t.kind === 'food' ? t.plate : t.cup).expandByScalar(.03); if (r.ray.intersectBox(box, at)) { const d = at.distanceTo(r.ray.origin); if (d < bd) { bd = d; best = t; } } } return best; }
  label(t) { return t.left ? t.kind === 'food' ? '吃一个' : '喝一口' : t.kind === 'food' ? '再拿一些' : '再倒一碗'; }
  take(t) { t.left = Math.max(0, t.left - 1); }
  fill(t) { t.left = t.kind === 'food' ? t.items.length : 1; }
  tick(dt) {
    for (const t of this.list) {
      if (t.kind === 'food') { t.items.forEach((o, i) => { const want = i < t.left ? 1 : 0; t.eat[i] = damp(t.eat[i], want, want ? 5 : 3, dt); o.visible = t.eat[i] > .02; o.scale.setScalar(Math.max(.001, t.eat[i])); }); continue; }
      const want = t.left ? 1 : 0; t.a = damp(t.a, want, want ? 2.2 : 1.3, dt); t.top.visible = t.a > .03; t.top.scale.setScalar(lerp(.62, 1, t.a)); t.top.position.y = t.y0 - (1 - t.a) * t.depth; if (t.steam) t.steam.visible = t.a > .7;
    }
  }
}
