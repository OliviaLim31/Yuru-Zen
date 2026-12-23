// Instruments in the study: a koto (13 strings, hira-joshi tuning) and a shinobue (transverse bamboo flute) in the same key.
// Keyboard: the top letter row plucks the strings, the middle row blows the flute for as long as a key is held.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, damp, smooth, canvas, canvasTex } from './util.js';
import { M, interior } from './mats.js';
import { FL } from './house.js';

const D3 = 146.83, semi = n => D3 * 2 ** (n / 12);
// hira-joshi: string 1 is the same as 5, then G A Bb D Eb rising
export const KOTO = [12, 5, 7, 8, 12, 13, 17, 19, 20, 24, 25, 29, 31].map(semi), KOTO_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'];
export const FUE = [24, 25, 29, 31, 32, 36, 37, 41, 43, 44].map(n => semi(n + 12)), FUE_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];
export const KOTO_LABEL = 'QWERTYUIOP[]\\'.split(''), FUE_LABEL = 'ASDFGHJKL;'.split('');
export const AT = { x: .5, z: -12.35 }; // the koto's middle: in the study's back left corner, lying along the side wall with its head to the back wall

const L = 1.82, W = .25, TOP = .095, SY = TOP + .028, std = o => interior(new THREE.MeshStandardMaterial(o));
const SZ = i => -.106 + i * (.212 / 12); // string i across the body: 1 farthest from the player, 13 nearest

export class Gaku {
  constructor(scene, audio) {
    this.audio = audio; this.on = false; const g = this.g = new THREE.Group(); g.position.set(AT.x, FL, AT.z); g.rotation.y = Math.PI / 2; scene.add(g); this.inst = null; // the koto's length runs along local x; turned, its head points to the back wall
    this.sign(scene);
    // the body: paulownia, gently arched, on two low legs at the head
    const geo = new THREE.BoxGeometry(L, .05, W, 60, 1, 10), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if (y > 0) p.setY(i, y + .016 * Math.cos(z / W * Math.PI)); } geo.computeVertexNormals();
    const wood = std({ map: canvasTex(canvas(512, 64, c => { c.fillStyle = '#b48653'; c.fillRect(0, 0, 512, 64); for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(${Math.random() < .5 ? '120,80,44' : '205,160,110'},${.15 + Math.random() * .25})`; c.lineWidth = .6 + Math.random() * 1.4; c.beginPath(); const y = Math.random() * 64; c.moveTo(0, y); c.bezierCurveTo(170, y + (Math.random() - .5) * 8, 340, y + (Math.random() - .5) * 8, 512, y + (Math.random() - .5) * 6); c.stroke(); } })), roughness: .55 });
    const body = new THREE.Mesh(geo, wood); body.position.y = TOP - .041; body.castShadow = body.receiveShadow = true; g.add(body);
    const dark = std({ color: '#2a1d16', roughness: .45 }), ivory = std({ color: '#efe6d2', roughness: .4 });
    for (const [x, w] of [[L / 2 - .045, .09], [-L / 2 + .04, .08]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, .012, W * .96), dark); e.position.set(x, TOP + .007, 0); e.receiveShadow = true; g.add(e); }
    for (const z of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.05, .045, .05), dark); leg.position.set(L / 2 - .16, .022, z * .08); leg.castShadow = true; g.add(leg); }
    // the strings, each raised on its own bridge (ji); the bridges make a gentle diagonal
    this.strings = KOTO.map((f, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0011, .0011, L - .16, 5).rotateZ(Math.PI / 2), std({ color: '#f4eedf', emissive: '#000000', roughness: .35 })); m.position.set(-.02, SY, SZ(i)); g.add(m);
      const jx = lerp(.42, -.38, i / 12) + (i % 2 ? .04 : -.04), ji = new THREE.Mesh(new THREE.CylinderGeometry(.004, .011, .03, 4, 1).rotateY(Math.PI / 4), ivory); ji.scale.set(1, 1, .45); ji.position.set(jx, TOP + .016, SZ(i)); ji.castShadow = true; g.add(ji); return { m, a: 0, t: 0 }; });
    // the letters to press, written on the head end under each string
    const lab = canvas(96, 512, c => { c.font = '600 34px "Noto Serif SC",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; KOTO_LABEL.forEach((t, i) => { const y = (SZ(i) + W / 2) / W * 512; c.fillStyle = 'rgba(250,240,215,.92)'; c.fillText(t, 48, y); }); });
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(.075, W).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(lab), transparent: true, depthWrite: false, toneMapped: false })); lm.position.set(L / 2 - .045, TOP + .0145, 0); lm.material.userData.noInterior = true; g.add(lm);

    // the flute, resting on a purple cloth beside the koto
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(.56, .004, .14), std({ color: '#4a3558', roughness: .95 })); cloth.position.set(L / 2 - .2, .002, .52); cloth.rotation.y = Math.PI / 2 + .18; cloth.receiveShadow = true; g.add(cloth);
    const fue = this.fue = new THREE.Group(), FL_ = .44, tube = new THREE.Mesh(new THREE.CylinderGeometry(.0105, .0105, FL_, 16).rotateZ(Math.PI / 2), M.bambooDry); tube.castShadow = true; fue.add(tube);
    const lac = std({ color: '#8c2a22', roughness: .4 }), blk = std({ color: '#1b1512', roughness: .5 }); for (const [x, w, m] of [[-.205, .03, lac], [-.15, .012, blk], [.04, .01, blk], [.2, .04, lac]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.0112, .0112, w, 16).rotateZ(Math.PI / 2), m); r.position.x = x; fue.add(r); }
    this.holes = [-.12, ...[0, 1, 2, 3, 4, 5, 6].map(i => -.02 + i * .03)].map((x, i) => { const h = new THREE.Mesh(new THREE.CircleGeometry(i ? .0036 : .0045, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#16100c' })); h.position.set(x, .0106, 0); fue.add(h); return h; });
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(.009, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f0d9a2', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); this.glow.position.y = .0112; fue.add(this.glow);
    this.restAt = { p: new THREE.Vector3(L / 2 - .2, .013, .52), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 + .18, 0)) }; fue.position.copy(this.restAt.p); fue.quaternion.copy(this.restAt.q); g.add(fue);
    this.lift = 0; this.lastBlow = -9; this.held = []; this.voice = null; this.box = new THREE.Box3(V(.08, FL, -13.38), V(1.45, FL + 2.05, -11.3)); // the whole corner: koto, flute and the sign above
  }
  // the sign above the corner: a small wooden plaque with 楽 written on it, hung from a red cord
  sign(scene) {
    const s = new THREE.Group(), W_ = .44, H_ = .34, face = canvas(440, 340, c => { c.fillStyle = '#efe4cb'; c.fillRect(0, 0, 440, 340); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(140,110,70,${Math.random() * .07})`; c.fillRect(Math.random() * 440, Math.random() * 340, Math.random() * 30, 1); }
      c.fillStyle = '#1a1612'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '250px "Yuji Syuku","Noto Serif JP",serif'; c.fillText('楽', 205, 182); c.fillStyle = '#b3362b'; c.fillRect(352, 236, 34, 34); c.fillStyle = '#efe4cb'; c.font = '600 22px "Noto Serif SC",serif'; c.fillText('音', 369, 254); });
    const frame = std({ color: '#3a2a1f', roughness: .55 }), board = new THREE.Mesh(new THREE.BoxGeometry(W_ + .05, H_ + .05, .03), frame); board.castShadow = board.receiveShadow = true; s.add(board);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(W_, H_), std({ map: canvasTex(face), roughness: .85 })); paper.position.z = .0155; paper.receiveShadow = true; s.add(paper);
    const red = std({ color: '#a8342a', roughness: .7 }); for (const x of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, .2, 6), red), a = Math.atan2(.13, .14) * x; c.position.set(x * .07, H_ / 2 + .095, .002); c.rotation.z = a; s.add(c); }
    const nail = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), std({ color: '#8a7a5a', metalness: .6, roughness: .4 })); nail.position.set(0, H_ / 2 + .19, -.005); s.add(nail);
    s.position.set(.78, FL + 1.66, -13.34); s.rotation.x = -.04; scene.add(s); this.plaque = s;
  }
  // where to stand and look. The corner, to choose; behind the strings for the koto; sitting with the flute raised, facing the sign
  get spot() { return { n: '乐器', z: 'study', p: [2.75, FL + 1.22, -10.15], l: [1.6, FL + .84, -12.75], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; } // the corner sits to the left of the picker
  get spotTall() { return { ...this.spot, l: [1.05, FL + .82, -12.75], small: 1 }; }
  get koto() { return { n: '筝', z: 'study', p: [AT.x + .5, FL + .88, AT.z - .3], l: [AT.x - .04, FL + .1, AT.z - .26], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; }
  get kotoTall() { return { n: '筝', z: 'study', p: [AT.x - .02, FL + .64, AT.z + L / 2 + .32], l: [AT.x, FL + .06, AT.z + .3], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; } // on a narrow phone: from the tail end, so the strings run up the screen
  get flute() { return { n: '笛', z: 'study', p: [1.4, FL + .95, -11.85], l: [.66, FL + 1.12, -13.3], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; }
  hit(r) { return r.ray.intersectsBox(this.box); }
  enter() { this.on = true; this.inst = null; this.audio.mood?.(0); } // the background music goes quiet until one leaves
  choose(k) { this.held = []; this.blow(); this.cur = -1; this.inst = k; } // one instrument at a time
  exit() { this.on = false; this.inst = null; this.held = []; this.blow(); this.audio.mood?.(1); }

  // ---------- the koto ----------
  pluck(i, v = .8) { const s = this.strings[i]; if (!s) return; s.a = 1; s.t = 0; this.audio.strum?.(KOTO[i], v, (SZ(i) / W) * .6); }
  at(r) { // which string is under the pointer, if any
    const inv = this.g.matrixWorld.clone().invert(), o = r.ray.origin.clone().applyMatrix4(inv), d = r.ray.direction.clone().transformDirection(inv); if (Math.abs(d.y) < 1e-4) return -1; const k = (SY - o.y) / d.y, x = o.x + d.x * k, z = o.z + d.z * k;
    if (k < 0 || Math.abs(x) > L / 2 || Math.abs(z) > W / 2 + .01) return -1; return clamp(Math.round((z + .106) / (.212 / 12)), 0, 12);
  }
  down(r) { if (this.inst !== 'koto') return false; const i = this.at(r); if (i < 0) return false; this.cur = i; this.pluck(i); return true; }
  move(r) { const i = this.at(r); if (i < 0 || this.cur == null || this.cur < 0 || i === this.cur) return; const step = Math.sign(i - this.cur); for (let j = this.cur + step; j !== i + step; j += step) this.pluck(j, .6); this.cur = i; } // sweeping across the strings
  up() { this.cur = -1; }

  // ---------- the flute: one breath, the last key held sounds ----------
  press(n) { if (this.inst !== 'fue') return; if (!this.held.includes(n)) this.held.push(n); this.blow(); }
  release(n) { this.held = this.held.filter(x => x !== n); this.blow(); }
  blow() { const n = this.held.at(-1); this.note = n ?? null; this.audio.fue?.(n == null ? 0 : FUE[n]); if (n != null) this.lastBlow = performance.now() / 1000; }
  key(e, down) {
    if (e.metaKey || e.ctrlKey || e.altKey) return false; const k = this.inst === 'koto' ? KOTO_KEYS.indexOf(e.code) : -1, f = this.inst === 'fue' ? FUE_KEYS.indexOf(e.code) : -1; if (k < 0 && f < 0) return false; e.preventDefault();
    if (k >= 0) { if (down && !e.repeat) this.pluck(k); return true; } if (down) { if (!e.repeat) this.press(f); } else this.release(f); return true;
  }

  // ---------- every frame ----------
  tick(t, dt, camera) {
    for (const s of this.strings) if (s.a > .002) { s.t += dt; s.a *= Math.exp(-dt * 2.4); const w = Math.sin(s.t * 90) * s.a; s.m.position.y = SY + w * .0016; s.m.material.emissive.setRGB(.55 * s.a, .4 * s.a, .16 * s.a); } else if (s.a) { s.a = 0; s.m.position.y = SY; s.m.material.emissive.setRGB(0, 0, 0); }
    // the flute comes up to the lips once it is chosen, and goes back down to its cloth after
    const want = this.on && this.inst === 'fue' ? 1 : 0; /* with the flute chosen it stays at the lips */ this.lift = damp(this.lift, want, want ? 7 : 3, dt); const F = this.fue;
    if (this.lift > .002) { const fwd = camera.getWorldDirection(V()), right = V().crossVectors(fwd, camera.up).normalize(), dn = V().crossVectors(right, fwd).normalize().negate(), wp = camera.position.clone().addScaledVector(fwd, .42).addScaledVector(dn, .03).addScaledVector(right, .03), lp = this.g.worldToLocal(wp.clone());
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, dn.clone().negate().lerp(fwd.clone().negate(), .35).normalize(), V().crossVectors(right, dn.clone().negate().lerp(fwd.clone().negate(), .35).normalize()))), gq = this.g.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q), e = smooth(0, 1, this.lift);
      F.position.lerpVectors(this.restAt.p, lp, e); F.quaternion.slerpQuaternions(this.restAt.q, gq, e); } else { F.position.copy(this.restAt.p); F.quaternion.copy(this.restAt.q); }
    const gl = this.glow.material; if (this.note != null) { const h = this.holes[1 + this.note % 7]; this.glow.position.x = h.position.x; gl.opacity = damp(gl.opacity, .85 + Math.sin(t * 9) * .1, 12, dt); } else gl.opacity = damp(gl.opacity, 0, 8, dt);
  }
}
