// Tea and sweets left on the tables: ask before drinking or eating, and fill the cup again when its empty bowl is tapped.
// Drinking and eating are seen through one's own eyes: the bowl is lifted to the lips and tipped, a sweet is brought up and bitten.
// Kept only for this visit, so everything is full again next time.
import * as THREE from 'three';
import { V, damp, lerp, smooth, clamp } from './util.js';

const box = new THREE.Box3(), at = V(), q = new THREE.Quaternion(), ax = V();
const LIFT = .75, HOLD = 1.5, BACK = .7;
export class Treats {
  constructor(audio, list) { this.audio = audio; this.list = list.filter(t => t.kind === 'food' ? t.items?.length : t.top).map(t => ({ ...t, left: t.kind === 'food' ? t.items.length : 1, a: 1, eat: t.kind === 'food' ? t.items.map(() => 1) : null, y0: t.top?.position.y })); this.busy = null; }
  hit(r, bd = 4.5) { // only what is really under the pointer: the cup itself, the plate or a sweet on it, never the things beside them
    let best = null; for (const t of this.list) { const objs = t.kind === 'food' ? [t.plate, ...t.items.filter(o => o.visible)] : [t.cup]; for (const h of r.intersectObjects(objs, true)) if (h.distance < bd) { bd = h.distance; best = t; } }
    return best; }
  label(t) { return t.left ? t.kind === 'food' ? '吃一个' : '喝一口' : t.kind === 'food' ? '再拿一些' : '再倒一碗'; }
  fill(t) { t.left = t.kind === 'food' ? t.items.length : 1; }

  // lift it from the table into one's own view, keeping where it came from so it can be put back exactly
  take(t, scene, camera, done) {
    if (this.busy) return; const food = t.kind === 'food', objs = food ? [t.items[t.left - 1]] : [t.cup, t.top], c = new THREE.Group(); objs[0].getWorldPosition(c.position); scene.add(c);
    const keep = objs.map(o => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() })); for (const o of objs) c.attach(o); if (t.steam) t.steam.visible = false;
    const level = food ? null : t.top.getWorldQuaternion(new THREE.Quaternion());
    this.busy = { t, c, keep, food, level, from: c.position.clone(), q0: c.quaternion.clone(), time: 0, done, bites: 0, cam: camera, scene };
  }
  tick(dt, camera) {
    const B = this.busy; if (B) this.carry(B, dt);
    for (const t of this.list) {
      if (B && B.t === t) continue;
      if (t.kind === 'food') { t.items.forEach((o, i) => { const want = i < t.left ? 1 : 0; t.eat[i] = damp(t.eat[i], want, want ? 5 : 3, dt); o.visible = t.eat[i] > .02; o.scale.setScalar(Math.max(.001, t.eat[i])); }); continue; }
      const want = t.left ? 1 : 0; t.a = damp(t.a, want, want ? 2.2 : 1.3, dt); t.top.visible = t.a > .03; t.top.scale.setScalar(lerp(.62, 1, t.a)); t.top.position.y = t.y0 - (1 - t.a) * t.depth; if (t.steam) t.steam.visible = t.a > .7;
    }
  }
  carry(B, dt) {
    const { t, c, food, cam } = B, A = this.audio; B.time += dt; const T = B.time, hold = food ? 1.6 : HOLD, end = LIFT + hold + (food ? 0 : BACK);
    // where the lips are: just below the middle of the view, close to the eyes
    const fwd = cam.getWorldDirection(V()), right = V().crossVectors(fwd, cam.up).normalize(), down = V().crossVectors(right, fwd).normalize().negate(), mouth = cam.position.clone().addScaledVector(fwd, food ? .16 : .2).addScaledVector(down, food ? .045 : .075);
    const up = smooth(0, LIFT, T) * (1 - (food ? 0 : smooth(LIFT + hold, end, T)));
    c.position.lerpVectors(B.from, mouth, up); c.position.y += Math.sin(up * Math.PI) * .05; // a little arc on the way
    const tip = food ? 0 : up * (.35 + .5 * smooth(LIFT, LIFT + hold * .6, T) * (1 - smooth(LIFT + hold * .8, LIFT + hold, T))); q.setFromAxisAngle(ax.copy(right), tip); c.quaternion.copy(B.q0).premultiply(q); // tipped towards oneself to drink
    if (!food) { t.top.quaternion.copy(c.quaternion).invert().multiply(B.level); const d = smooth(LIFT + .1, LIFT + hold * .85, T); t.top.scale.setScalar(lerp(1, .55, d)); t.top.visible = d < .98; if (T >= LIFT && !B.sipped) { B.sipped = 1; A.sfx('sip'); } if (T >= LIFT + .75 && B.sipped === 1) { B.sipped = 2; A.sfx('sip'); } }
    else { const n = Math.min(3, Math.floor((T - LIFT) / (hold / 3)) + 1); if (T > LIFT && n > B.bites) { B.bites = n; A.sfx('crunch'); } const o = B.keep[0].o; o.scale.setScalar(B.keep[0].s.x * (T < LIFT ? 1 : clamp(1 - B.bites / 3 + .02, 0, 1))); o.visible = T < LIFT + hold - .05; }
    if (T >= end) { // put it back where it was, as it was
      for (const k of B.keep) { k.parent.attach(k.o); k.o.position.copy(k.p); k.o.quaternion.copy(k.q); k.o.scale.copy(k.s); }
      B.scene.remove(c); t.left = Math.max(0, t.left - 1); if (food) { t.eat[t.left] = 0; t.items[t.left].visible = false; } else { t.a = 0; t.top.visible = false; t.top.position.y = t.y0 - t.depth; } this.busy = null; B.done?.();
    }
  }
}
