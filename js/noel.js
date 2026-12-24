// Christmas edition: snow drifting over the garden and settling on everything that faces the sky, a great tree where the big stone stands,
// and a yukidaruma one rolls from the snow and dresses oneself. Turned on and off with the tree button; the snowman is kept.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, damp, smooth, rng, store, canvas, canvasTex } from './util.js';
import { xmas } from './props.js';
import { groundY, ISLAND_RINGS } from './garden.js';
import { isInterior } from './mats.js';

export const MAN_AT = { x: 1.75, z: 3.75 }; // the open snow in front of the island, where snowmen are rolled
const AREA = 1.25, BODY = .42, HEAD = .27;
export const LOOKS = {
  hat: ['帽子', [['knit', '毛线帽'], ['kasa', '斗笠'], ['bucket', '小水桶'], ['top', '礼帽'], ['none', '不戴']]],
  scarf: ['围巾', [['red', '红'], ['green', '松绿'], ['indigo', '靛蓝'], ['cream', '米白'], ['none', '不围']]],
  nose: ['鼻子', [['carrot', '胡萝卜'], ['berry', '南天红果'], ['coal', '小木炭']]],
  eyes: ['眼睛', [['coal', '煤球'], ['smile', '笑眼'], ['sleepy', '眯眼']]],
  arms: ['手臂', [['twig', '树枝'], ['mitten', '戴手套'], ['none', '不要']]],
  cheek: ['腮红', [['on', '要'], ['none', '不要']]],
  buttons: ['纽扣', [['coal', '煤球'], ['none', '不要']]],
};
const KNIT = { red: '#b8322c', green: '#3e6a4b', indigo: '#2e3d68', cream: '#efe8d8' };
const DEF = { hat: 'knit', scarf: 'red', nose: 'carrot', eyes: 'coal', arms: 'twig', cheek: 'on', buttons: 'coal' };
const SNOW_GLSL = `
  vec3 snN = inverseTransformDirection( normal, viewMatrix );
  float snK = uSnow * smoothstep( .45, .9, snN.y );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .86, .89, .94 ), snK );
  roughnessFactor = mix( roughnessFactor, .8, snK ); metalnessFactor = mix( metalnessFactor, 0., snK );`;

const once = new Map(), mat = (k, f) => once.get(k) || once.set(k, f()).get(k);
const snowMat = () => mat('snow', () => { const bump = canvasTex(canvas(256, 256, c => { const r = rng(5); c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 90 + r() * 90 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.beginPath(); c.arc(r() * 256, r() * 256, r() * 3 + .5, 0, TAU); c.fill(); } }), { repeat: true, srgb: false });
  bump.repeat.set(3, 2); const m = new THREE.MeshStandardMaterial({ color: '#f5f7fb', roughness: .86, bumpMap: bump, bumpScale: .6 }); m.userData.noSnow = true; return m; });
const std = (k, o) => mat(k, () => { const m = new THREE.MeshStandardMaterial(o); m.userData.noSnow = true; return m; });

// one snowman, from its look
export function snowman(d) {
  const g = new THREE.Group(), s = snowMat(), rb = d.rb ?? BODY, rh = d.rh ?? HEAD, yb = rb * .9, yh = yb + rb * .84 + rh * .86, coal = std('coal', { color: '#1d1a18', roughness: .9 }), wood = std('twig', { color: '#5a3b26', roughness: .9 });
  const ball = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), s); m.position.y = y; m.scale.y = .94; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  g.userData.body = ball(rb, yb); g.userData.head = ball(rh, yh); g.userData.h = yh + rh;
  const on = (r, y0, a, e, out = 0) => V(Math.sin(a) * Math.cos(e) * (r + out), y0 + Math.sin(e) * (r + out), Math.cos(a) * Math.cos(e) * (r + out)); // a point on a ball: a round from the front, e up
  const add = (geo, m, p, look) => { const o = new THREE.Mesh(geo, m); o.position.copy(p); if (look) o.lookAt(look); o.castShadow = true; g.add(o); return o; };
  // eyes
  for (const x of [-1, 1]) { const p = on(rh, yh, x * .36, .2, -.004);
    if (d.eyes === 'coal') add(new THREE.SphereGeometry(.03, 14, 10), coal, p);
    else { const t = add(new THREE.TorusGeometry(.03, .008, 6, 16, Math.PI), coal, p, V(p.x * 3, p.y, p.z * 3)); if (d.eyes === 'sleepy') t.rotation.z += Math.PI; } }
  // mouth: a smile of little coals
  for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(.014, 8, 6), coal, on(rh, yh, (i - 2) * .17, -.28 - Math.cos((i - 2) * .55) * .07, -.002));
  // cheeks
  if (d.cheek === 'on') for (const x of [-1, 1]) { const p = on(rh, yh, x * .62, -.08, .002), c = add(new THREE.CircleGeometry(.045, 20), std('cheek', { color: '#f2a3a8', roughness: .9, transparent: true, opacity: .55, depthWrite: false }), p, V(p.x * 3, p.y, p.z * 3)); c.castShadow = false; }
  // nose
  { const p = on(rh, yh, 0, -.06, -.01), f = V(0, -.08, 1).normalize();
    if (d.nose === 'carrot') { const n = add(new THREE.ConeGeometry(.032, .17, 14).translate(0, .085, 0).rotateX(Math.PI / 2), std('carrot', { color: '#e0701f', roughness: .7 }), p); n.lookAt(p.clone().add(f)); n.rotation.z = 0; n.quaternion.setFromUnitVectors(V(0, 0, 1), f); }
    else add(new THREE.SphereGeometry(d.nose === 'berry' ? .03 : .026, 14, 10), d.nose === 'berry' ? std('berry', { color: '#c4231f', roughness: .3 }) : coal, p); }
  // buttons
  if (d.buttons === 'coal') for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(.026, 12, 8), coal, on(rb, yb, 0, .55 - i * .32, -.006));
  // scarf: a knitted ring at the neck and one end hanging down the front
  if (d.scarf !== 'none') { const m = std('knit-' + d.scarf, { color: KNIT[d.scarf], roughness: .95 }), y = yb + rb * .84 - rh * .04, R = rh * .86;
    const ring = add(new THREE.TorusGeometry(R, .045, 10, 40), m, V(0, y, 0)); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 1, .9);
    const tp = on(rb, yb, .36, Math.asin(clamp((y - .17 - yb) / rb, -1, 1)), .022), tail = add(new THREE.BoxGeometry(.1, .3, .03), m, tp, tp.clone().add(V(tp.x, tp.y - yb, tp.z))); tail.rotateZ(-.15); // lies on the body's front, not inside it
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.012, .05, .012), m); f.position.set((i - 1.5) * .024, -.17, 0); f.castShadow = true; tail.add(f); } }
  // arms
  if (d.arms !== 'none') for (const x of [-1, 1]) { const a = new THREE.Group(); a.position.set(x * rb * .86, yb + rb * .2, 0); a.rotation.z = x * -1.05; a.rotation.y = x * -.3; g.add(a);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(.012, .018, .48, 6).translate(0, .24, 0), wood); stick.castShadow = true; a.add(stick);
    for (const [y, b, l] of [[.3, .7, .13], [.38, -.6, .1]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.007, .01, l, 5).translate(0, l / 2, 0), wood); t.position.y = y; t.rotation.z = b; a.add(t); }
    if (d.arms === 'mitten') { const mm = std('knit-' + (d.scarf === 'none' || d.scarf === 'cream' ? 'red' : d.scarf), { color: KNIT[d.scarf === 'none' || d.scarf === 'cream' ? 'red' : d.scarf], roughness: .95 }); const h = new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), mm); h.scale.set(1, 1.2, .7); h.position.y = .5; a.add(h); const th = new THREE.Mesh(new THREE.SphereGeometry(.024, 10, 8), mm); th.position.set(-.04 * x, .48, 0); a.add(th); } }
  // hat
  const top = yh + rh * .8;
  if (d.hat === 'knit') { const m = std('knit-' + (d.scarf === 'none' ? 'red' : d.scarf) + '-hat', { map: canvasTex(canvas(64, 64, c => { c.fillStyle = KNIT[d.scarf === 'none' ? 'red' : d.scarf]; c.fillRect(0, 0, 64, 64); c.fillStyle = 'rgba(255,255,255,.85)'; for (let y = 0; y < 64; y += 16) c.fillRect(0, y, 64, 5); }), { repeat: true }), roughness: .95 });
    const cap = add(new THREE.SphereGeometry(rh * .82, 28, 14, 0, TAU, 0, Math.PI / 2), m, V(0, yh + rh * .42, 0)); cap.scale.y = 1.05; add(new THREE.TorusGeometry(rh * .8, .03, 8, 36), std('knit-cream', { color: KNIT.cream, roughness: .95 }), V(0, yh + rh * .44, 0)).rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(.06, 14, 10), std('knit-cream', { color: KNIT.cream, roughness: .95 }), V(0, yh + rh * 1.28, 0)); }
  else if (d.hat === 'kasa') { const m = std('straw', { map: canvasTex(canvas(128, 16, c => { c.fillStyle = '#c9a565'; c.fillRect(0, 0, 128, 16); for (let x = 0; x < 128; x += 3) { c.fillStyle = `rgba(110,80,40,${.2 + Math.random() * .3})`; c.fillRect(x, 0, 1, 16); } }), { repeat: true }), roughness: .9, side: THREE.DoubleSide });
    const k = add(new THREE.ConeGeometry(rh * 1.55, rh * .62, 40, 1, true), m, V(0, top + rh * .02, 0)); k.rotation.z = .12; add(new THREE.SphereGeometry(.03, 10, 8), std('twig', {}), V(0, top + rh * .32, 0)); }
  else if (d.hat === 'bucket') { const m = std('tin', { color: '#7f97ad', metalness: .6, roughness: .45 }), b = add(new THREE.CylinderGeometry(rh * .62, rh * .8, rh * .78, 28, 1, true), m, V(0, top + rh * .2, 0)); b.material.side = THREE.DoubleSide; b.rotation.z = -.16; const lid = add(new THREE.CircleGeometry(rh * .62, 28), m, V(-.018, top + rh * .58, 0)); lid.rotation.set(-Math.PI / 2, 0, -.16); add(new THREE.TorusGeometry(rh * .8, .008, 6, 28, Math.PI), m, V(0, top - rh * .16, 0)).rotation.set(0, Math.PI / 2, -.16); }
  else if (d.hat === 'top') { const m = std('felt', { color: '#1c1a1d', roughness: .7 }); add(new THREE.CylinderGeometry(rh * 1.0, rh * 1.0, .02, 32), m, V(0, top - rh * .1, 0)); add(new THREE.CylinderGeometry(rh * .6, rh * .62, rh * .82, 32), m, V(0, top + rh * .32, 0)); add(new THREE.CylinderGeometry(rh * .63, rh * .63, .05, 32), std('xred-band', { color: '#a9221d', roughness: .5 }), V(0, top - rh * .04, 0)); const h = add(new THREE.SphereGeometry(.026, 10, 8), std('holly', { color: '#2f5e33', roughness: .5 }), V(rh * .5, top + .01, rh * .32)); h.scale.set(1.6, .5, 1); }
  return g;
}

export class Noel {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; const st = store.get('noel') || {}; this.on = !!st.on; this.man = st.man || null; this.k = this.on ? 1 : 0; this.SN = { value: this.k * .9 }; this.done = new WeakSet(); this.stage = null; this.look = { ...DEF, ...(this.man || {}) }; this.cat = 'hat';
    // falling snow, all in the shader: each flake drifts down a column and wraps round
    const N = ctx.quality ? 9000 : 4000, r = rng(31), P = new Float32Array(N * 3), S = new Float32Array(N);
    for (let i = 0; i < N; i++) { P[i * 3] = r.range(-15, 15); P[i * 3 + 1] = r() * 10; P[i * 3 + 2] = r.range(-7.4, 16); S[i] = r(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    this.U = { uT: { value: 0 }, uA: { value: this.k }, uPx: { value: 600 }, uC: { value: new THREE.Color(1, 1, 1) } };
    this.flakes = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false,
      vertexShader: `uniform float uT, uPx; attribute float aS; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uT * (.45 + aS * .5), 10.); p.x += sin(uT * (.3 + aS * .5) + aS * 40.) * .4; p.z += cos(uT * (.25 + aS * .4) + aS * 17.) * .3;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float z = -mv.z; gl_PointSize = clamp(uPx * (.03 + aS * .032) / z, 1.5, 30.); vA = smoothstep(.25, 1.4, z) * (1. - smoothstep(26., 40., z)) * smoothstep(0., .6, p.y) * smoothstep(10., 9., p.y); }`,
      fragmentShader: `uniform float uA; uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .12, d) * vA * uA * .9; if (a < .01) discard; gl_FragColor = vec4(uC, a); }` }));
    this.flakes.frustumCulled = false; this.flakes.renderOrder = 8; this.flakes.visible = this.on; scene.add(this.flakes);
    // the big tree, standing where the big stone was
    this.tree = xmas(); this.tree.scale.setScalar(1.55); this.tree.visible = this.on; const keep = new Map(); this.tree.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.material?.isMeshStandardMaterial && !keep.has(o.material)) { const c = o.material.clone(); c.onBeforeCompile = o.material.onBeforeCompile; c.customProgramCacheKey = o.material.customProgramCacheKey; c.userData.noSnow = true; keep.set(o.material, c); } if (keep.has(o.material)) o.material = keep.get(o.material); }); /* the tree stays green */ scene.add(this.tree);
    this.manG = null; this.ball = null; this.show();
  }
  save() { store.set('noel', { on: this.on, man: this.man }); }
  toggle() { this.on = !this.on; this.save(); if (this.on) { this.flakes.visible = this.tree.visible = true; this.snowCover(); this.place(); } this.show(); return this.on; }
  // the rock nearest the middle of the big island makes way for the tree
  place() { const [cx, cz] = ISLAND_RINGS[0], E = this.ctx.gEdit; let best = null, bd = 1.3; for (const it of E.items) if (it.id.startsWith('rock')) { const d = Math.hypot(it.x - cx, it.z - cz); if (d < bd) { bd = d; best = it; } }
    if (this.rock && this.rock !== best) this.rock.o.visible = true; this.rock = best; const x = best ? best.x : cx, z = best ? best.z : cz; this.tree.position.set(x, groundY(x, z) - .03, z); this.tree.rotation.y = .4; }
  // snow settles on whatever faces up out of doors; the house's rooms are left as they are
  snowCover() { const inside = new Set(), box = new THREE.Box3(), c = V(), indoor = o => { box.setFromObject(o); box.getCenter(c); return Math.abs(c.x) < 13.5 && c.z < -7.55 && c.z > -14.5 && c.y < 3.1; };
    this.scene.traverse(o => { if (o.isMesh && indoor(o)) for (const m of [o.material].flat()) inside.add(m); });
    this.scene.traverse(o => { if (!o.isMesh || o === this.flakes) return; for (const m of [o.material].flat()) { if (!m || this.done.has(m) || !m.isMeshStandardMaterial || m.transparent || m.userData.noSnow || isInterior(m) || inside.has(m)) continue; this.done.add(m);
      const pb = m.onBeforeCompile, pk = m.customProgramCacheKey, SN = this.SN; m.onBeforeCompile = function (s, r) { pb?.call(this, s, r); if (!s.fragmentShader.includes('#include <normal_fragment_maps>')) return; s.uniforms.uSnow = SN; s.fragmentShader = 'uniform float uSnow;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SNOW_GLSL); };
      m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|snow'; }; m.needsUpdate = true; } }); }
  show() { if (this.manG) { this.scene.remove(this.manG); this.manG = null; } if (this.man && this.on && this.stage !== 'roll1' && this.stage !== 'roll2') { const g = this.manG = snowman(this.stage === 'dress' ? { ...this.man, ...this.look } : this.man); g.position.set(this.man.x, groundY(this.man.x, this.man.z) - .02, this.man.z); g.rotation.y = this.man.r; this.scene.add(g); } }
  hitMan(ray) { if (!this.manG || !this.on) return false; const b = new THREE.Box3().setFromObject(this.manG); return ray.ray.intersectsBox(b); }
  // making one
  get spot() { const { x, z } = MAN_AT; return { n: '雪地', z: 'garden', p: [x + .55, 1.7, z + 3.05], l: [x - .05, .25, z - .25], f: 46, yaw: .5, pit: [-.15, .3], zoom: [.7, 1.2], small: 1 }; }
  get close() { const m = this.man || MAN_AT, h = (this.man?.rb ?? BODY) * 1.8 + (this.man?.rh ?? HEAD) * 2.2; return { n: '雪人', z: 'garden', p: [m.x + .55, h * .78 + .2, m.z + 1.95], l: [m.x, h * .55, m.z], f: 44, yaw: .6, pit: [-.15, .3], zoom: [.6, 1.25], small: 1 }; }
  start(edit) { if (edit && this.man) { this.stage = 'dress'; this.look = { ...DEF, ...this.man }; this.show(); return; } this.stage = 'roll1'; this.show(); this.balls = []; this.ball = null; this.rolled = 0; }
  exit() { if (this.ball) { this.scene.remove(this.ball); this.ball = null; } for (const b of this.balls || []) this.scene.remove(b); this.balls = []; if (this.stage === 'dress' && this.man) { Object.assign(this.man, this.look); this.save(); } this.stage = null; this.drag = false; this.show(); }
  ground(ray) { const p = V(); if (!ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), 0), p)) return null; const dx = p.x - MAN_AT.x, dz = p.z - MAN_AT.z, d = Math.hypot(dx, dz); if (d > AREA) { p.x = MAN_AT.x + dx / d * AREA; p.z = MAN_AT.z + dz / d * AREA; } return p; }
  down(ray) { if (this.stage !== 'roll1' && this.stage !== 'roll2') return false; const p = this.ground(ray); if (!p) return false;
    if (!this.ball) { this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), snowMat()); this.ball.castShadow = this.ball.receiveShadow = true; this.ball.r = .07; this.ball.scale.setScalar(.07); this.ball.position.set(p.x, .07, p.z); this.scene.add(this.ball); }
    this.drag = true; this.aim = p; return true; }
  move(ray) { if (this.drag) { const p = this.ground(ray); if (p) this.aim = p; } }
  up() { this.drag = false; }
  get target() { return this.stage === 'roll1' ? BODY : HEAD; }
  get grown() { return this.ball ? clamp((this.ball.r - .07) / (this.target - .07)) : 0; }
  tick(t, dt, camera, sizePx) {
    const want = this.on ? 1 : 0; this.k = damp(this.k, want, want ? 1.2 : 2.4, dt); if (!this.on && this.k < .01 && this.flakes.visible) { this.flakes.visible = this.tree.visible = false; if (this.rock) this.rock.o.visible = true; }
    this.SN.value = this.k * .9; this.U.uA.value = this.k; this.U.uT.value = t; this.U.uPx.value = sizePx; this.U.uC.value.setScalar(lerp(1, .62, this.ctx.night?.() || 0));
    if (this.on && this.rock) this.rock.o.visible = false; if (this.on && this.rock && !this.ctx.gEdit.items.includes(this.rock)) this.place(); // the garden was rebuilt: find the stone again
    // a snowball follows the hand over the snow, rolling and gathering snow as it goes
    const b = this.ball; if (b && this.aim && (this.stage === 'roll1' || this.stage === 'roll2')) { const d = V(this.aim.x - b.position.x, 0, this.aim.z - b.position.z), L = d.length(), step = Math.min(L, dt * 2.4);
      if (this.drag && step > 1e-4) { d.normalize(); b.position.addScaledVector(d, step); const ax = V(d.z, 0, -d.x); b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, step / b.r)); b.r = Math.min(this.target, b.r + step * .085 * (1 - .5 * (b.r / this.target))); b.scale.setScalar(b.r); this.rolled += step; if (this.rolled > .25) { this.rolled = 0; this.ctx.crunch?.(); } }
      b.position.y = b.r * .92;
      if (b.r >= this.target - .001) { this.drag = false; this.aim = null; if (this.stage === 'roll1') { this.balls = [b]; this.ball = null; this.stage = 'roll2'; this.ctx.next?.(); } else this.stack(b); } }
    if (this.lift) { const L = this.lift; L.t += dt / .9; const e = smooth(0, 1, L.t), hb = L.body.r * .9 + L.body.r * .84 + L.head.r * .86; L.head.position.lerpVectors(L.from, V(L.body.position.x, hb, L.body.position.z), e); L.head.position.y += Math.sin(e * Math.PI) * .35;
      if (L.t >= 1) { const B = L.body; this.man = { ...this.look, x: B.position.x, z: B.position.z, r: Math.atan2(camera.position.x - B.position.x, camera.position.z - B.position.z), rb: B.r, rh: L.head.r }; for (const o of [B, L.head]) this.scene.remove(o); this.balls = []; this.lift = null; this.stage = 'dress'; this.save(); this.show(); this.ctx.next?.(); } }
  }
  stack(head) { const body = this.balls[0]; this.ball = null; this.lift = { t: 0, head, body, from: head.position.clone() }; this.stage = 'stack'; this.ctx.next?.(); }
  set(k, v) { this.look[k] = v; if (this.man) Object.assign(this.man, this.look); this.save(); this.show(); }
}
