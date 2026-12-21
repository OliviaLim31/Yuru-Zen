// The writing desk under the round window: books, an hourglass, and a focus timer in the pomodoro manner.
import * as THREE from 'three';
import { Kit, V, TAU, lathe, rng, canvas, canvasTex, clamp, lerp, smooth, damp, ease, store } from './util.js';
import { M, interior, toInterior } from './mats.js';
import { rbox, zabuton } from './props.js';
import { FL, andon } from './house.js';
import { bowlMesh, wisp } from './tea.js';

const X = 6.66, Z = -10.55, Y = FL + .37; // middle of the desk top
export const DESK_AT = V(X, Y, Z);
export const KINDS = { focus: { n: '专注', min: 25 }, short: { n: '小憩', min: 5 }, long: { n: '长休', min: 15 } };
export const clockText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---------- the timer: runs on the wall clock, so it keeps time in any scene, in a hidden tab, or after a reload ----------
export class Timer {
  constructor(on) {
    this.on = on; const d = store.get('pomo', {}), today = new Date().toDateString();
    Object.assign(this, { phase: 'idle', kind: 'focus', min: 25, end: 0, left: 0, set: 0, ...d, count: d.day === today ? d.count || 0 : 0, day: today }); if (d.day !== today) this.set = 0; if (!KINDS[this.kind]) this.kind = 'focus'; this.min = clamp(Math.round(+this.min) || 25, 1, 120);
    setInterval(() => this.check(), 250); document.addEventListener('visibilitychange', () => this.check());
  }
  keep() { const { phase, kind, min, end, left, set, count, day } = this; store.set('pomo', { phase, kind, min, end, left, set, count, day }); }
  get live() { return this.phase === 'run' || this.phase === 'pause'; }
  get ms() { return this.phase === 'run' ? Math.max(0, this.end - Date.now()) : this.phase === 'pause' ? this.left : this.phase === 'done' ? 0 : this.min * 6e4; }
  get part() { return this.live ? clamp(1 - this.ms / (this.min * 6e4)) : 1; } // how much of the sand has run
  pick(kind, min) { this.kind = kind; this.min = clamp(Math.round(min), 1, 120); this.phase = 'idle'; this.keep(); }
  start() { this.end = Date.now() + this.min * 6e4; this.phase = 'run'; this.keep(); this.on('start'); }
  pause() { if (this.phase === 'run') { this.left = this.ms; this.phase = 'pause'; } else if (this.phase === 'pause') { this.end = Date.now() + this.left; this.phase = 'run'; } this.keep(); this.on('pause'); }
  stop() { this.phase = 'idle'; this.keep(); this.on('stop'); }
  check() {
    if (this.phase === 'run' && Date.now() >= this.end) { const t = new Date().toDateString(); if (t !== this.day) { this.day = t; this.count = this.set = 0; } this.phase = 'done'; if (this.kind === 'focus') { this.count++; this.set++; } this.keep(); this.on('done'); } else if (this.phase === 'run') this.on('tick');
  }
  // four rounds of work earn the long rest
  next() { const k = this.kind !== 'focus' ? 'focus' : this.set >= 4 ? 'long' : 'short'; if (k === 'long') this.set = 0; this.pick(k, KINDS[k].min); this.start(); }
  get then() { return KINDS[this.kind !== 'focus' ? 'focus' : this.set >= 4 ? 'long' : 'short']; }
}

// ---------- hourglass ----------
const BH = .1, wallR = y => { const t = Math.abs(y) / BH; return .0032 + .0395 * Math.pow(Math.sin(Math.min(1, t * 1.2) * Math.PI / 2), 1.6) * (t > .86 ? Math.sqrt(1 - Math.pow((t - .86) / .2, 2)) : 1); };
const N = 120, volUp = [0], volDn = [0]; for (let i = 1; i <= N; i++) { const a = (i - .5) / N * BH; volUp.push(volUp[i - 1] + wallR(a) ** 2); volDn.push(volDn[i - 1] + wallR(BH - a) ** 2); }
const FULL = volUp[Math.round(N * .74)], level = (tab, v) => { let i = 1; while (i < N && tab[i] < v) i++; return (i - 1 + (v - tab[i - 1]) / (tab[i] - tab[i - 1] || 1)) / N * BH; };
function heap(top, v) { // a lathe of sand: hollowed in the upper glass, piled in the lower
  v = Math.max(v, 1e-7); const L = level(top ? volUp : volDn, v), y = top ? L : L - BH, h = Math.min(wallR(y) * (top ? .42 : .5), L * .9), edge = y + (top ? h / 3 : -h / 3), mid = y + (top ? -h * 2 / 3 : h * 2 / 3), a = top ? 0 : -BH, p = [[0, a]]; for (let i = 0; i <= 22; i++) { const q = lerp(a, edge, i / 22); p.push([wallR(q) * .965, q]); } p.push([wallR(edge) * .5, lerp(edge, mid, .56)], [0, mid]); return { g: lathe(p, 36), mid };
}

export class Focus {
  constructor(scene) {
    const g = this.g = new THREE.Group(); scene.add(g); const k = new Kit(), r = rng(31), mats = {}, dye = c => mats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: .78 }), page = dye('#f3ead6');
    // desk: a low writing table of pale cypress with one drawer
    k.add(M.hinoki, rbox(.6, .034, 1.62, .01), [X, Y - .017, Z]); for (const s of [-1, 1]) k.add(M.hinoki, rbox(.5, .31, .034, .008), [X, Y - .185, Z + s * .7]).add(M.hinoki, rbox(.56, .03, .05, .008), [X, FL + .015, Z + s * .7]);
    k.add(M.hinoki, rbox(.02, .085, 1.37, .004), [X - .235, Y - .078, Z]).add(M.hinoki, rbox(.016, .066, .5, .004), [X - .247, Y - .077, Z]).add(M.bronze, new THREE.SphereGeometry(.009, 14, 10), [X - .262, Y - .077, Z]).box(M.hinoki, .02, .09, 1.37, [X + .2, Y - .08, Z]);
    // a book: boards, spine, pages and a paper title slip; the spine looks at the sitter (-x), thickness runs along z
    const book = (c, t, h, d, pos, { lie, lean = 0, yaw = 0, slip } = {}) => { const put = (m, w, hh, dd, x, y, z) => { const q = rbox(w, hh, dd, .0022, 1).translate(x, y, z); if (lie) q.translate(0, -h / 2, 0).rotateX(Math.PI / 2); k.add(m, q, pos, [lean, yaw, 0]); }; const m = dye(c); for (const s of [-1, 1]) put(m, d, h, .0045, 0, h / 2, s * (t / 2 - .00225)); put(m, .005, h, t, -d / 2 + .0025, h / 2, 0); put(page, d - .012, h - .009, t - .009, .001, h / 2, 0); if (slip) put(dye('#e9dfc4'), .002, h * .46, t * .52, -d / 2 - .0005, h * .64, 0); else for (const y of [.16, .84]) put(M.bronze, .0015, .003, t * .96, -d / 2 - .0004, h * y, 0); };
    let z = Z - .735; const row = [['#2f4858', .034, .232], ['#8a3427', .027, .214, 1], ['#cdb98c', .04, .24], ['#4f6355', .024, .205, 1], ['#31302e', .036, .226], ['#b98a4a', .022, .198, 1], ['#6d7f8d', .03, .22], ['#7a4a52', .026, .208, 1]];
    k.add(M.cedar, rbox(.15, .13, .016, .004), [X + .165, Y + .065, z]); z += .01; for (const [c, t, h, s] of row) { book(c, t, h, .155, [X + .165, Y, z + t / 2], { slip: s }); z += t + .0012; } book('#94a394', .024, .212, .15, [X + .165, Y + .001, z + .058], { lean: -.24 }); 
    let y = Y; for (const [c, t, h, d, a] of [['#33475b', .034, .235, .165, .06], ['#a2553c', .026, .215, .155, -.1], ['#d9cba6', .03, .2, .145, .12], ['#5a6b52', .022, .185, .135, -.04]]) { book(c, t, h, d, [X + .14, y + t / 2, Z + .56], { lie: 1, yaw: a, slip: t < .03 }); y += t + .0008; } this.pile = y;
    g.add(toInterior(k.build()));
    // open notebook and a pencil
    const sheet = flip => canvasTex(canvas(384, 512, (c, w, h) => { c.fillStyle = '#f7f1e2'; c.fillRect(0, 0, w, h); const q = c.createLinearGradient(flip ? 0 : w, 0, flip ? 70 : w - 70, 0); q.addColorStop(0, 'rgba(90,70,40,.28)'); q.addColorStop(1, 'rgba(90,70,40,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(110,130,140,.35)'; c.lineWidth = 1.5; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(26, 40 + i * 37); c.lineTo(w - 26, 40 + i * 37); c.stroke(); } c.fillStyle = '#34322e'; c.textBaseline = 'alphabetic'; if (!flip) { c.font = '38px "Long Cang","Yuji Syuku",serif'; ['今天', '只做一件事', '慢慢来'].forEach((s, i) => c.fillText(s, 44, 108 + i * 74)); } }));
    this.note = new THREE.Group(); g.add(this.note); this.away = 0; this.put = 0;
    for (const s of [-1, 1]) { const p = new THREE.PlaneGeometry(.155, .21, 14, 1), a = p.attributes.position; for (let i = 0; i < a.count; i++) { const q = clamp(.5 + s * a.getX(i) / .155); a.setZ(i, .0035 + .0095 * Math.sin(Math.pow(q, .55) * Math.PI) + .004 * (1 - q)); } p.translate(s * .0775, 0, 0); p.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0))); p.computeVertexNormals(); const m = new THREE.Mesh(p, interior(new THREE.MeshStandardMaterial({ map: sheet(s > 0), roughness: .95, side: THREE.DoubleSide }))); m.position.set(X - .13, Y + .002, Z - .02); m.rotation.y = .05; m.receiveShadow = m.castShadow = true; this.note.add(m); }
    { const n = new Kit(); n.add(dye('#33475b'), rbox(.222, .004, .324, .002), [X - .13, Y + .002, Z - .02], [0, .05, 0]).add(dye('#b5432f'), new THREE.CylinderGeometry(.0038, .0038, .15, 6), [X - .13, Y + .0055, Z + .205], [Math.PI / 2, 0, 1.45]).add(dye('#e5cda0'), new THREE.CylinderGeometry(.0008, .0038, .016, 6).translate(0, .083, 0), [X - .13, Y + .0055, Z + .205], [Math.PI / 2, 0, 1.45]); this.note.add(toInterior(n.build())); }
    // paper lamp, cup of tea, cushion
    const an = andon(.62); an.scale.setScalar(.56); an.position.set(X + .17, Y, Z - .365); g.add(an); const cup = bowlMesh({ clay: '#3a322c', glaze: '#5f7a68', glaze2: '#9fb9a0', seed: 12, line: .25 }); cup.scale.setScalar(.62); cup.position.set(X - .065, Y, Z + .505); g.add(cup); const tea = new THREE.Mesh(new THREE.CircleGeometry(.035, 28).rotateX(-Math.PI / 2), interior(new THREE.MeshStandardMaterial({ map: canvasTex(canvas(128, 128, g => { g.fillStyle = '#6f8f34'; g.fillRect(0, 0, 128, 128); const r = rng(5); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < .5 ? '168,196,96' : '92,122,40'},${r.range(.25, .6)})`; g.beginPath(); g.arc(r() * 128, r() * 128, r.range(.6, 2.2), 0, 7); g.fill(); } })), roughness: .62 })) /* whisked matcha, a fine froth on top */); tea.position.set(X - .065, Y + .038, Z + .505); g.add(tea); const st = wisp({ w: .08, h: .17, k: .35 }); st.position.set(X - .065, Y + .045, Z + .505); g.add(st);
    const zb = zabuton(M.indigo, .58); zb.material = interior(M.indigo); zb.position.set(X - .78, FL, Z); g.add(zb);
    // one persimmon for every focus finished today, four to a dish
    const glaze = interior(new THREE.MeshPhysicalMaterial({ color: '#e7e2d6', roughness: .2, clearcoat: .8 })), dish = new THREE.Mesh(lathe([[0, .004], [.034, .004], [.036, 0], [.042, 0], [.044, .006], [.075, .017], [.077, .019], [.074, .021], [.04, .01], [0, .009]], 56), glaze); dish.position.set(X - .06, Y, Z + .6); dish.castShadow = dish.receiveShadow = true; dish.position.x = X - .16; g.add(dish);
    { const b = new THREE.SphereGeometry(.0265, 36, 24), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), e = p.getY(i) / .0265, q = 1 + .045 * Math.cos(a * 4) * (1 - e * e); p.setXYZ(i, p.getX(i) * q * 1.06, p.getY(i) * .74 - .004 * Math.exp(-Math.pow(1 - e, 2) * 30), p.getZ(i) * q * 1.06); } b.computeVertexNormals(); const skin = new THREE.MeshPhysicalMaterial({ color: '#e2661a', roughness: .34, clearcoat: .5, clearcoatRoughness: .3 }), leaf = dye('#6c7440'); this.kaki = [[-.024, -.022], [.026, -.02], [.002, .026], [.002, -.002, .034]].map(([x, zz, yy = 0], i) => { const n = new Kit(); n.add(skin, b, [0, .0195, 0]); for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + .4; n.add(leaf, new THREE.SphereGeometry(.0075, 10, 6), [Math.cos(a) * .0078, .0385, Math.sin(a) * .0078], [0, -a, -.2], [1.15, .16, .72]); } n.add(leaf, new THREE.CylinderGeometry(.0012, .0017, .008, 6), [0, .042, 0]); const m = toInterior(n.build()); m.position.set(dish.position.x + x, Y + .009 + yy, dish.position.z + zz); m.rotation.y = i * 1.3; m.visible = false; m.scale.setScalar(.001); g.add(m); return m; }); }
    // hourglass
    const h = this.glass = new THREE.Group(); h.position.set(X + .06, Y + .118 * 1.12, Z + .12); h.scale.setScalar(1.12); g.add(h); const w = new Kit(); for (const s of [-1, 1]) w.add(M.cedar, lathe([[0, -.007], [.053, -.007], [.058, -.004], [.058, .004], [.053, .007], [0, .007]], 44), [0, s * .111, 0]); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .52; w.add(M.cedar, lathe([[0, -.105], [.0042, -.105], [.0042, -.06], [.0058, -.052], [.0036, 0], [.0058, .052], [.0042, .06], [.0042, .105], [0, .105]], 12), [Math.cos(a) * .0505, 0, Math.sin(a) * .0505]); } h.add(toInterior(w.build()));
    const prof = []; for (let i = -48; i <= 48; i++) { const q = i / 48 * BH; prof.push([wallR(q) + .0016, q]); } const gl = new THREE.Mesh(lathe(prof, 56), interior(new THREE.MeshPhysicalMaterial({ color: '#eef6f4', transparent: true, opacity: .2, roughness: .04, clearcoat: 1, clearcoatRoughness: .03, side: THREE.DoubleSide, depthWrite: false }))); gl.renderOrder = 6; h.add(gl);
    const grain = interior(new THREE.MeshStandardMaterial({ color: '#ecc98a', roughness: 1, side: THREE.DoubleSide })); this.up = new THREE.Mesh(new THREE.BufferGeometry(), grain); this.dn = new THREE.Mesh(new THREE.BufferGeometry(), grain); this.fall = new THREE.Mesh(new THREE.CylinderGeometry(.0011, .0015, 1, 7).translate(0, -.5, 0), grain); for (const m of [this.up, this.dn]) m.castShadow = true; h.add(this.up, this.dn, this.fall);
    this.part = 1; this.turn = 0; this.drawn = -1; this.sand(1); this.box = new THREE.Box3(V(X - .02, Y, Z + .04), V(X + .14, Y + .28, Z + .2));
  }
  hit(r) { return !this.away && r.ray.intersectsBox(this.box); }
  sand(p) { if (Math.abs(p - this.drawn) < .0006) return; this.drawn = p; const a = heap(true, FULL * (1 - p)), b = heap(false, FULL * p); this.up.geometry.dispose(); this.dn.geometry.dispose(); this.up.geometry = a.g; this.dn.geometry = b.g; this.up.visible = p < .9985; this.dn.visible = p > .0008; this.fall.scale.y = Math.max(.001, -b.mid); }
  flip() { this.turn = 1; }
  tick(t, dt, timer) {
    const h = this.glass; if (Math.abs(this.put - this.away) > .001) { const p = this.put = damp(this.put, this.away, 7, dt), k = Math.max(.001, 1 - p); for (const o of [this.note, h]) { o.visible = p < .97; } this.note.scale.setScalar(k); this.note.position.set((X - .13) * (1 - k), Y * (1 - k), Z * (1 - k)); h.scale.setScalar(1.12 * k); } if (this.turn > 0) { this.turn = Math.max(0, this.turn - dt / 1.25); const q = ease(1 - this.turn); h.rotation.x = Math.PI * q; h.position.y = Y + .118 * 1.12 + Math.sin(q * Math.PI) * .075; this.part = damp(this.part, 1, 9, dt); this.sand(this.part); if (!this.turn) { h.rotation.x = 0; this.part = timer.part; this.sand(this.part); } }
    else { this.part = timer.live ? timer.part : damp(this.part, 1, 2.2, dt); this.sand(this.part); }
    this.fall.visible = !this.turn && (timer.phase === 'run' || !timer.live && this.part < .99) && this.part < .998; this.fall.scale.x = this.fall.scale.z = 1 + .25 * Math.sin(t * 31);
    const n = timer.count ? (timer.count - 1) % 4 + 1 : 0; this.kaki.forEach((m, i) => { const s = damp(m.scale.x, i < n ? 1 : .001, 5, dt); m.scale.setScalar(s); m.visible = s > .02; });
  }
}
