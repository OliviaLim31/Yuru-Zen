// The stone basin (tsukubai): take the bamboo ladle, catch water from the spout, wash the left hand and the right,
// stand the ladle up so the last of the water runs down its handle. Water poured onto the pebbles in front
// falls into a buried jar and rings back up through the stones (suikinkutsu).
import * as THREE from 'three';
import { V, TAU, rng, lathe, clamp, lerp, smooth, damp, canvas, canvasTex } from './util.js';
import { M } from './mats.js';
import { pebbleGeo } from './plants.js';
import { groundY } from './garden.js';

export const STEPS = [['取勺', ['take']], ['接水', ['fill']], ['左手', ['left']], ['右手', ['right']], ['立勺', ['stand']]];
const HANDLE = .44, LIP = V(HANDLE, .03, .042), CUP = V(HANDLE, 0, 0), BOWL_Y = .565, SHARE = .3;
const DRY = new THREE.Color('#bcbab2'), WET = new THREE.Color('#50545a'), up = V(0, 1, 0), e = new THREE.Euler(), tq = new THREE.Quaternion(), tv = V(), tw = V();

export class Chozu {
  constructor(scene, tk, ctx) {
    this.ctx = ctx; this.stage = 'take'; this.fill = 0; this.roll = 0; this.upright = 0; this.wet = 0; this.held = false; this.wait = false; this.aimX = 0; this.poured = 0; this.t = 0; this.nk = 0; this.ns = 0; this.nr = 0; this.ga = 0; this.nudge = 0; this.on = false;
    const g = this.g = new THREE.Group(); scene.add(g); tk.updateMatrixWorld(true);
    // where things are: the basin, the way a visitor faces it, the pebble bed in front
    const B = this.B = tk.position.clone(), D = this.D = V(.42, 0, .91).normalize(), R = this.R = V(D.z, 0, -D.x), at = (d, r, y = 0) => B.clone().addScaledVector(D, d).addScaledVector(R, r).setY(B.y + y);
    this.spout = tk.localToWorld(V(.035, .94, 0)); this.pool = tk.localToWorld(V(.1, BOWL_Y, 0)); this.rim = B.y + .6;
    const bed = this.bed = at(.8, .02); bed.y = groundY(bed.x, bed.z) + .008; this.at = at;
    this.spot = { z: 'garden', p: at(1.9, -.42, 0).setY(bed.y + 1.62).toArray(), l: at(.48, -.08, 0).setY(B.y + .36).toArray(), f: 50, yaw: .3, pit: [-.12, .16], zoom: [1, 1] };
    this.box = new THREE.Box3().setFromCenterAndSize(at(.25, 0, .45), V(1.3, 1, 1.3));

    // the sea of pebbles, and the slab one crouches on
    { const r = rng(31), n = 170, geo = pebbleGeo(), lift = .022, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), c = new THREE.Color(); this.peb = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7 }); const im = new THREE.InstancedMesh(geo, this.peb, n + 18); let i = 0;
      const put = (u, w, z, flat, tone) => { const p = bed.clone().addScaledVector(R, u).addScaledVector(D, w); p.y = bed.y + lift + z * .2; q.setFromEuler(new THREE.Euler(r() * .25, r() * TAU, r() * .25)); s.set(z, z * flat, z * r.range(.7, 1)); im.setMatrixAt(i, m.compose(p, q, s)); im.setColorAt(i++, c.setHSL(.09, .04, tone)); };
      while (i < n) { const a = r() * TAU, k = Math.sqrt(r()) * .93; put(Math.cos(a) * k * .36, Math.sin(a) * k * .23, r.range(.02, .036), .55, r.range(.36, .62)); } // small river pebbles, grey to pale
      for (let j = 0; j < 18; j++) { const a = j / 18 * TAU + r() * .1; put(Math.cos(a) * .4, Math.sin(a) * .26, r.range(.05, .065), .42, r.range(.3, .44)); } // a ring of larger stones keeps them in
      im.receiveShadow = im.castShadow = true; g.add(im);
      const sea = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a574f', roughness: 1 })); sea.scale.set(.4, 1, .26); sea.position.copy(bed).setY(bed.y + lift - .004); sea.rotation.y = Math.atan2(R.x, R.z) - Math.PI / 2; sea.receiveShadow = true; g.add(sea);
      const slab = new THREE.Mesh(pebbleGeo(), M.slab), sp = at(1.32, .05); slab.position.copy(sp).setY(groundY(sp.x, sp.z) + .02); slab.scale.set(.3, .07, .22); slab.rotation.y = Math.atan2(D.x, D.z); slab.receiveShadow = slab.castShadow = true; g.add(slab); }

    // the ladle: a long handle and a small cup at its end, open on top
    { const L = this.ladle = new THREE.Group(), mat = M.bambooDry, h = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0075, HANDLE - .035, 10).rotateZ(-Math.PI / 2).translate((HANDLE - .035) / 2, 0, 0), mat);
      const c = new THREE.Mesh(lathe([[0, -.032], [.039, -.032], [.041, -.028], [.042, .033], [.037, .034], [.035, -.026], [0, -.026]], 32), mat); c.position.copy(CUP); const band = new THREE.Mesh(new THREE.TorusGeometry(.0415, .0028, 6, 32).rotateX(Math.PI / 2), M.bamboo); band.position.copy(CUP).setY(.004);
      const w = this.cupWater = new THREE.Mesh(new THREE.CircleGeometry(.035, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#9fbfc4', roughness: .04, metalness: .1, transparent: true, opacity: .8 })); w.position.copy(CUP); w.visible = false;
      for (const m of [h, c, band]) { m.castShadow = true; m.receiveShadow = true; } L.add(h, c, band, w); g.add(L); }

    // flowing water: a thin tube whose stripes run downwards
    const flowTex = canvasTex(canvas(16, 64, x => { const gr = x.createLinearGradient(0, 0, 0, 64); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#fff' : '#7a7a7a'); x.fillStyle = gr; x.fillRect(0, 0, 16, 64); }), { repeat: true, srgb: false });
    this.flowTex = flowTex; flowTex.repeat.set(1, 3);
    const stream = r => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .8, 1, 10, 1, true).translate(0, -.5, 0), new THREE.MeshStandardMaterial({ color: '#e4f1f2', emissive: '#435c60', roughness: .05, transparent: true, opacity: .62, alphaMap: flowTex, depthWrite: false })); m.renderOrder = 3; g.add(m); return m; };
    this.kakei = stream(.0065); this.pour = stream(.006); this.run = stream(.0035); this.drip = stream(.0025);
    // rings on water and on wet stones
    this.rings = [...Array(10)].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2fbfb', transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 4; m.visible = false; m.userData = { a: 1, s: .1, v: .1 }; g.add(m); return m; }); this.ri = 0;
    // a soft light that shows where to press
    this.gc = canvas(128, 128); this.gt = canvasTex(this.gc); this.guide = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.gt, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); this.guide.renderOrder = 20; this.guide.scale.setScalar(.13); this.guide.visible = false; g.add(this.guide);

    // the ladle's resting place, across the basin
    this.pose = { G: V(), q: new THREE.Quaternion() }; this.set(this.rest()); this.ladle.position.copy(this.pose.G); this.ladle.quaternion.copy(this.pose.q);
  }

  // ---------- poses: the grip end G and the handle's turn ----------
  frame(G, C, roll = 0) { const h = tv.copy(C).sub(G), yaw = Math.atan2(-h.z, h.x), pitch = Math.asin(clamp(h.y / h.length(), -1, 1)); return { G: G.clone(), q: new THREE.Quaternion().setFromEuler(e.set(roll, yaw, pitch, 'YZX')) }; }
  byCup(C, dir, drop, roll) { const h = dir.clone().normalize(); const G = C.clone().addScaledVector(h, -HANDLE * Math.cos(drop)).add(V(0, HANDLE * Math.sin(drop), 0)); return this.frame(G, C, roll); }
  rest() { const C = this.B.clone().addScaledVector(this.R, -.07).addScaledVector(this.D, -.02).setY(this.rim + .045), G = this.B.clone().addScaledVector(this.R, .4).addScaledVector(this.D, .1).setY(this.rim - .01); return this.frame(G, C); }
  hand() { return this.byCup(this.bed.clone().addScaledVector(this.D, .04).setY(this.bed.y + .6), this.R.clone().multiplyScalar(-.85).addScaledVector(this.D, -.5), .16, 0); }
  under() { const C = this.spout.clone().add(V(0, -.2, 0)); return this.byCup(C, this.R.clone().multiplyScalar(-.7).addScaledVector(this.D, -.75), .2, 0); }
  over(x, roll) { const C = this.bed.clone().addScaledVector(this.R, x).setY(this.bed.y + .55); return this.byCup(C, this.R.clone().multiplyScalar(-.85).addScaledVector(this.D, -.5), .16, roll); }
  stood() { const G = this.bed.clone().addScaledVector(this.R, .05).addScaledVector(this.D, .12).setY(this.bed.y + .26); return { G, q: new THREE.Quaternion().setFromEuler(e.set(0, Math.atan2(this.D.z, -this.D.x), Math.PI / 2 - .32, 'YZX')) }; }
  set(p) { this.pose.G.copy(p.G); this.pose.q.copy(p.q); }

  // ---------- what the player does ----------
  hit(r) { return r.ray.intersectsBox(this.box); }
  enter() { this.on = true; this.stage = 'take'; this.fill = this.poured = this.roll = this.upright = 0; this.held = this.wait = false; }
  exit() { this.on = false; this.held = this.wait = false; this.stage = 'take'; this.fill = 0; this.roll = this.upright = 0; }
  go(s) { this.stage = s; this.poured = 0; this.t = 0; this.wait = this.held; this.ctx.refresh(); }
  take() { if (this.stage !== 'take') return; this.ctx.audio.sfx('wood'); this.go('fill'); }
  again() { this.stage = 'free'; this.ctx.audio.sfx('wood'); this.ctx.refresh(); }
  down(r, ndc) {
    if (!this.on) return false; this.aim(ndc.x);
    if (this.stage === 'take') { if (this.hit(r)) this.take(); else { this.nudge = 1; this.ctx.say('点一下石盆上的竹勺'); } return true; }
    if (this.stage === 'done') return false; this.held = true; return true;
  }
  up() { this.held = false; this.wait = false; }
  aim(x) { this.aimX = clamp(x * .55, -.26, .26); }

  // ---------- every frame ----------
  tick(t, dt) {
    const S = this.stage, hold = this.held && !this.wait, A = this.ctx.audio; this.t += dt; this.flowTex.offset.y = (this.flowTex.offset.y + dt * 2.6) % 1;
    let want, pouring = false, filling = false, standing = false;
    if (!this.on || S === 'take' || S === 'done' && this.t > 1.2) want = this.rest();
    else if (S === 'fill' || S === 'free' && hold && (this.fill < .04 || this.refill)) { want = hold ? this.under() : this.hand(); filling = hold; }
    else if (S === 'left' || S === 'right' || S === 'free') { this.roll = damp(this.roll, hold && this.fill > .01 ? 1.75 : 0, hold ? 2.6 : 5, dt); want = this.over(S === 'left' ? -.11 : S === 'right' ? .11 : this.aimX, this.roll); pouring = true; }
    else if (S === 'stand' || S === 'done') { this.upright = damp(this.upright, hold || S === 'done' ? 1 : 0, 3, dt); want = this.upright > .02 ? null : this.hand(); standing = true; }
    if (!pouring) this.roll = damp(this.roll, 0, 5, dt);
    if (standing && this.upright > .02) { const a = this.hand(), b = this.stood(); this.set({ G: a.G.lerp(b.G, smooth(0, 1, this.upright)), q: a.q.slerp(b.q, smooth(0, 1, this.upright)) }); }
    else if (want) { const k = 1 - Math.exp(-(this.on ? 5.5 : 9) * dt); this.pose.G.lerp(want.G, k); this.pose.q.slerp(want.q, k); }
    const L = this.ladle; L.position.copy(this.pose.G); L.quaternion.copy(this.pose.q); L.updateMatrixWorld(true);

    // the spout runs all day: into the basin, or into the ladle held under it
    const cup = L.localToWorld(tv.copy(CUP)), under = Math.hypot(cup.x - this.spout.x, cup.z - this.spout.z) < .06 && cup.y < this.spout.y;
    const end = under ? cup.clone().setY(cup.y - .026 + this.fill * .05) : this.pool; this.line(this.kakei, this.spout, end, 1);
    if (!under && t > this.nr) { this.ring(this.pool, .002, .16, .55); this.nr = t + .7; }
    if (filling && under) { this.fill = Math.min(1, this.fill + dt * .55); if (t > this.ns) { A.chozu?.('fill', this.fill); this.ns = t + .16; } if (this.fill >= 1) { A.sfx('dip'); if (S === 'fill') this.go('left'); else this.refill = false; } }
    if (S === 'free' && hold && this.fill < .04 && !this.refill) this.refill = true; if (S === 'free' && !hold) this.refill = false;

    // pouring from the lip onto the pebbles
    const lip = L.localToWorld(tw.copy(LIP)), flow = pouring ? smooth(.55, 1.35, this.roll) * clamp(this.fill * 6) : 0;
    if (flow > .02) { const g = V(lip.x, this.bed.y + .01, lip.z); this.line(this.pour, lip, g, flow); const d = flow * dt * .42; this.fill = Math.max(0, this.fill - d); this.poured += d; this.wet = Math.min(1, this.wet + d * 4);
      if (t > this.ns) { this.ring(g, .004, .09, .3); A.chozu?.('splash', flow); this.ns = t + .1; } if (t > this.nk) { A.chozu?.('kin', clamp((g.clone().sub(this.bed).dot(this.R) + .3) / .6), flow); this.nk = t + lerp(.5, .14, flow) * (.7 + Math.random() * .6); }
      if ((S === 'left' || S === 'right') && this.poured >= SHARE) this.go(S === 'left' ? 'right' : 'stand'); }
    else this.pour.visible = false;

    // standing the ladle: what is left runs down the handle and drips from its end
    if (standing && this.upright > .8 && this.fill > .003) { const a = L.localToWorld(V(HANDLE - .04, 0, 0)), b = L.localToWorld(V(.005, 0, 0)); this.line(this.run, a, b, 1); this.line(this.drip, b, V(b.x, this.bed.y + .01, b.z), .7); this.fill = Math.max(0, this.fill - dt * .3); this.wet = Math.min(1, this.wet + dt * .3);
      if (t > this.nk) { A.chozu?.('kin', .5 + Math.random() * .3, .4); this.ring(V(b.x, this.bed.y + .01, b.z), .004, .06, .25); this.nk = t + .35 + Math.random() * .3; } }
    else { this.run.visible = this.drip.visible = false; if (S === 'stand' && this.upright > .8 && this.fill <= .003 && this.t > .5) { this.go('done'); this.ctx.reward(); } }
    if (S === 'done' && this.t < 1.2) this.upright = 1;

    // the water in the cup stays level, the pebbles darken when wet and dry again slowly
    const cw = this.cupWater; cw.visible = this.fill > .02 && this.upright < .5 && this.roll < 1.2; if (cw.visible) { cw.position.set(HANDLE, -.026 + this.fill * .052, 0); cw.quaternion.copy(L.quaternion).invert(); const s = lerp(.86, 1.05, this.fill); cw.scale.set(s, 1, s); }
    this.wet = Math.max(0, this.wet - dt / 40); this.peb.color.copy(DRY).lerp(WET, smooth(0, .4, this.wet)); this.peb.roughness = lerp(.72, .22, smooth(0, .4, this.wet));
    for (const m of this.rings) if (m.visible) { const u = m.userData; u.a += dt / u.life; m.scale.setScalar(lerp(u.s, u.e, Math.sqrt(u.a))); m.material.opacity = .5 * (1 - u.a) ** 2; if (u.a >= 1) m.visible = false; }
    this.drawGuide(t, dt, cup); if (this.on && this.hint !== this.said) { this.said = this.hint; this.ctx.refresh(); }
  }
  line(m, a, b, k) { const d = tv.copy(a).sub(b), n = d.length(); if (n < .002) { m.visible = false; return; } m.visible = true; m.position.copy(a); m.quaternion.setFromUnitVectors(up, d.normalize()); m.scale.set(lerp(.5, 1, k), n, lerp(.5, 1, k)); }
  ring(p, y, r, life) { const m = this.rings[this.ri++ % this.rings.length]; m.position.copy(p).setY(p.y + y); m.visible = true; Object.assign(m.userData, { a: 0, s: r * .15, e: r, life }); }
  drawGuide(t, dt, cup) {
    const S = this.stage, at = !this.on || this.held || this.wait ? null : S === 'take' ? cup.clone().setY(cup.y + .05) : S === 'fill' ? this.spout.clone().add(V(0, -.2, 0)) : S === 'left' || S === 'right' ? this.bed.clone().addScaledVector(this.R, S === 'left' ? -.11 : .11).setY(this.bed.y + .05) : S === 'stand' ? this.pose.G.clone().add(V(0, .03, 0)) : null;
    this.ga = damp(this.ga, at ? 1 : 0, 6, dt); this.nudge = damp(this.nudge, 0, 4, dt); const G = this.guide; G.visible = this.ga > .02; if (!G.visible) return; if (at) G.position.copy(at); G.material.opacity = this.ga; G.scale.setScalar(.13 * (1 + Math.sin(this.nudge * 9) * .15 * this.nudge));
    const g = this.gc.getContext('2d'); g.clearRect(0, 0, 128, 128); for (const o of [0, .5]) { const q = (t * .7 + o) % 1; g.strokeStyle = `rgba(226,85,60,${(1 - q) * .95})`; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 14 + q * 44, 0, TAU); g.stroke(); } g.strokeStyle = 'rgba(255,244,222,.95)'; g.lineWidth = 3.5; g.beginPath(); g.arc(64, 64, 12, 0, TAU); g.stroke(); this.gt.needsUpdate = true;
  }
  get step() { const S = this.stage; return S === 'done' || S === 'free' ? STEPS.length : STEPS.findIndex(s => s[1].includes(S)); }
  get hint() { return { take: '点一下石盆上的竹勺，把它拿起来', fill: '按住，把竹勺伸到竹管下接满水', left: '按住，倾斜竹勺，往左手浇水', right: '换右手，按住再浇一次', stand: '按住，把竹勺竖起来，让剩下的水顺着勺柄流下', done: '手净了，心也静了', free: this.fill < .04 ? '按住，到竹管下再接一勺' : '按住往小石子上倒水，左右移动，听地下的水琴窟' }[this.stage]; }
}
