// Instruments in the study: a koto (13 strings, hira-joshi tuning) and a shinobue (transverse bamboo flute) in the same key.
// Keyboard: the top letter row plucks the strings, the middle row blows the flute for as long as a key is held.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, damp, smooth, canvas, canvasTex, rng } from './util.js';
import { M, interior } from './mats.js';
import { FL } from './house.js';

const D3 = 146.83, semi = n => D3 * 2 ** (n / 12);
// hira-joshi: string 1 is the same as 5, then G A Bb D Eb rising
export const KOTO = [12, 5, 7, 8, 12, 13, 17, 19, 20, 24, 25, 29, 31].map(semi), KOTO_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'];
export const FUE = [24, 25, 29, 31, 32, 36, 37, 41, 43, 44].map(n => semi(n + 12)), FUE_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];
export const KOTO_LABEL = 'QWERTYUIOP[]\\'.split(''), FUE_LABEL = 'ASDFGHJKL;'.split('');
export const AT = { x: 1.15, z: -12.25 }; // the koto's middle, in the study's back left corner
// it is set square to the round window, the way the tray desk is set square to the garden: the player looks straight at the window over the strings
const WIN = { x: 7.2, z: -10.55 }, AIM = Math.atan2(WIN.z - AT.z, WIN.x - AT.x), FW = [Math.cos(AIM), Math.sin(AIM)], RT = [-Math.sin(AIM), Math.cos(AIM)]; // facing, and the player's right (towards the head)
const wp = (lx, lz) => [AT.x + RT[0] * lx - FW[0] * lz, AT.z + RT[1] * lx - FW[1] * lz]; // koto-local x, z to the floor of the room

const L = 1.82, W = .25, TOP = .1, SY = TOP + .019, std = o => interior(new THREE.MeshStandardMaterial(o));
const SZ = i => -.106 + i * (.212 / 12); // string i across the body: 1 farthest from the player, 13 nearest

export class Gaku {
  constructor(scene, audio) {
    this.audio = audio; this.on = false; const g = this.g = new THREE.Group(); g.position.set(AT.x, FL, AT.z); g.rotation.y = -(AIM + Math.PI / 2); scene.add(g); this.inst = null; // the koto's length runs along local x; turned, its head points into the room and its player side to the side wall
    this.sign(scene); this.petal(scene);
    // the body: dark paulownia top, rosewood sides, gently arched and a little wider at the head, its ends rounded
    const HW = t => lerp(.132, .15, t), ARCH = .02, topAt = (zn) => TOP - ARCH * (1 - Math.cos(zn * Math.PI / 2)); // t: 0 at the tail, 1 at the head; zn: -1..1 across
    const geo = new THREE.BoxGeometry(L, .06, 1, 72, 1, 14), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i); const zn = p.getZ(i) * 2, t = x / L + .5; if (Math.abs(x) > L / 2 - 1e-4) x += Math.sign(x) * .028 * (1 - zn * zn); p.setXYZ(i, x, y > 0 ? topAt(zn) - TOP + .03 : -.03, zn * HW(t) * (y > 0 ? .985 : 1)); }
    geo.computeVertexNormals();
    const grain = (w, h, base, lite, dark, n, ...more) => canvasTex(canvas(w, h, c => { const r = rng(n); c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < n * 6; i++) { c.strokeStyle = r() < .5 ? lite : dark; c.globalAlpha = .12 + r() * .3; c.lineWidth = .5 + r() * 1.6; c.beginPath(); const y = r() * h; c.moveTo(0, y); c.bezierCurveTo(w * .3, y + (r() - .5) * h * .05, w * .7, y + (r() - .5) * h * .05, w, y + (r() - .5) * h * .04); c.stroke(); } c.globalAlpha = 1; more.forEach(f => f(c, w, h)); }));
    const top = std({ map: grain(1024, 128, '#4a2b1c', '#7a4b2e', '#2a160e', 30), roughness: .42 }), rose = std({ map: grain(1024, 64, '#5e2a1a', '#8a4430', '#341409', 22, (c, w, h) => { c.fillStyle = '#c9a25e'; c.fillRect(0, 2, w, 2.2); c.fillStyle = 'rgba(214,196,160,.8)'; c.fillRect(w * .86, 9, w * .12, h - 18); c.strokeStyle = '#3b190e'; c.lineWidth = 2; c.strokeRect(w * .86 + 4, 13, w * .12 - 8, h - 26); }), roughness: .38 });
    const body = new THREE.Mesh(geo, [rose, rose, top, std({ color: '#2a1a12', roughness: .8 }), rose, rose]); body.position.y = TOP - .03; body.castShadow = body.receiveShadow = true; g.add(body);
    const dark = std({ color: '#2b140c', roughness: .35 }), ivory = std({ color: '#f1e9d6', roughness: .35 });
    for (const z of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .05), dark); leg.position.set(L / 2 - .2, .015, z * .09); leg.castShadow = true; g.add(leg); }
    // the painted head: a cream panel with blue ink lotus, the keys written beside each string, and the same lotus running round the curved end
    const XB = L / 2 - .125, panel = canvas(320, 640, (c, w, h) => { c.fillStyle = '#efe5cf'; c.fillRect(0, 0, w, h); const r = rng(8);
      for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(150,125,85,${r() * .05})`; c.fillRect(r() * w, r() * h, r() * 22, 1); }
      // lotus leaves in blue ink wash: soft rims, a darker heart and fine veins running out from it
      const leaf = (x, y, R, a, al) => { c.save(); c.translate(x, y); c.rotate(a); c.scale(1, .7); for (let k = 0; k < 9; k++) { const rr = R * (1 - k * .07); c.globalAlpha = al * (.18 + k * .05); c.fillStyle = k < 5 ? '#3b5a8c' : '#1d2f58'; c.beginPath(); for (let q = 0; q <= 40; q++) { const t = q / 40 * TAU, w2 = rr * (1 + .08 * Math.sin(t * 5 + k) + (r() - .5) * .04); q ? c.lineTo(Math.cos(t) * w2, Math.sin(t) * w2) : c.moveTo(Math.cos(t) * w2, Math.sin(t) * w2); } c.fill(); }
        c.globalAlpha = al * .5; c.strokeStyle = '#132143'; c.lineWidth = 1.3; for (let q = 0; q < 11; q++) { const t = q / 11 * TAU; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(t + .15) * R * .5, Math.sin(t + .15) * R * .5, Math.cos(t) * R * .9, Math.sin(t) * R * .9); c.stroke(); } c.restore(); };
      c.strokeStyle = '#2a4170'; c.lineCap = 'round'; for (const [x0, x1, y1, lw] of [[250, 215, 470, 4], [290, 175, 255, 3.2], [205, 120, 360, 2.6]]) { c.globalAlpha = .6; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, h); c.bezierCurveTo(x0 - 10, h - 120, x1 + 25, y1 + 90, x1, y1); c.stroke(); }
      leaf(220, 480, 92, .35, .85); leaf(268, 170, 62, -.45, .7);
      // one flower opening, pink petals with a gold heart, and a bud
      c.save(); c.translate(175, 255); for (let k = 0; k < 9; k++) { const a = -1.35 + k * .34; c.save(); c.rotate(a); c.globalAlpha = .75; const gr = c.createLinearGradient(0, 0, 0, -50); gr.addColorStop(0, '#f3d3d6'); gr.addColorStop(1, '#d9768a'); c.fillStyle = gr; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-16, -18, -12, -42, 0, -52); c.bezierCurveTo(12, -42, 16, -18, 0, 0); c.fill(); c.globalAlpha = .5; c.strokeStyle = '#b8566c'; c.lineWidth = .8; c.stroke(); c.restore(); } c.globalAlpha = .9; c.fillStyle = '#d8b24e'; c.beginPath(); c.ellipse(0, -6, 10, 6, 0, 0, TAU); c.fill(); c.restore();
      c.save(); c.translate(120, 360); c.rotate(-.5); c.globalAlpha = .75; c.fillStyle = '#e19aa8'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-12, -12, -8, -30, 0, -38); c.bezierCurveTo(8, -30, 12, -12, 0, 0); c.fill(); c.restore();
      c.globalAlpha = .55; c.fillStyle = '#1d2f58'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(140 + r() * 170, 60 + r() * 560, r() * 2.2 + .6, 0, TAU); c.fill(); }
      // the keys, one beside each string just past the bridge, and the maker's seal
      c.globalAlpha = 1; c.fillStyle = 'rgba(239,229,207,.75)'; c.fillRect(66, 0, 46, h); c.fillStyle = '#1b1612'; c.font = '600 30px "Noto Serif SC",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; KOTO_LABEL.forEach((t, i) => c.fillText(t, 89, (SZ(i) / (2 * HW(1) * .93) + .5) * h)); c.fillStyle = '#b3362b'; c.fillRect(262, 590, 28, 28); });
    const paintM = std({ map: canvasTex(panel), roughness: .55 }), pg = new THREE.PlaneGeometry(L / 2 - XB + .02, 1, 6, 14).rotateX(-Math.PI / 2), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) { const zn = pp.getZ(i) * 2, u = pp.getX(i) / (L / 2 - XB + .02) + .5; pp.setXYZ(i, XB - .006 + u * (L / 2 - XB + .002 + .025 * (1 - zn * zn)), topAt(zn) + .0012, zn * HW(1) * .93); } // the far edge follows the rounded end
    pg.computeVertexNormals(); const pm = new THREE.Mesh(pg, paintM); pm.receiveShadow = true; g.add(pm);
    // the two bridges the strings run between: rosewood with a bone top, following the arch underneath and flat on top
    const bar = (x, w) => { const b = new THREE.BoxGeometry(w, 1, 1, 1, 1, 14), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const zn = q.getZ(i) * 2; q.setXYZ(i, q.getX(i), q.getY(i) > 0 ? SY - .0016 : topAt(zn) - .001, zn * HW(x / L + .5) * .9); } b.computeVertexNormals(); const m = new THREE.Mesh(b, dark); m.position.x = x; m.castShadow = true; g.add(m); const bone = new THREE.Mesh(new THREE.BoxGeometry(w * .55, .003, HW(x / L + .5) * 1.75), ivory); bone.position.set(x, SY - .0012, 0); g.add(bone); };
    bar(XB, .03); bar(-L / 2 + .085, .026);
    for (let i = 0; i < 13; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.0028, .0028, .004, 8), ivory); d.position.set(-L / 2 + .045, topAt(SZ(i) / HW(0)) + .001, SZ(i)); g.add(d); } // the string pins at the tail
    // a long linen runner on the tatami, under the koto
    const run = new THREE.Mesh(new THREE.BoxGeometry(L + .24, .003, .5), std({ map: grain(512, 64, '#c9c4ba', '#e2ddd3', '#a9a397', 14), roughness: .95 })); run.position.y = .0015; run.receiveShadow = true; g.add(run);
    // the strings, each raised on its own bridge (ji); ivory bridges shaped like a little inverted Y, on a gentle diagonal
    const js = new THREE.Shape(); js.moveTo(-.011, 0); js.lineTo(-.0032, 1); js.lineTo(0, .93); js.lineTo(.0032, 1); js.lineTo(.011, 0); js.lineTo(.0062, 0); js.quadraticCurveTo(0, .55, -.0062, 0); js.closePath();
    const jgeo = new THREE.ExtrudeGeometry(js, { depth: .0042, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -.0021).rotateY(Math.PI / 2);
    this.strings = KOTO.map((f, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.001, .001, XB + L / 2 - .085, 5).rotateZ(Math.PI / 2), std({ color: '#f4eedf', emissive: '#000000', roughness: .3, metalness: .2 })); m.position.set((XB - L / 2 + .085) / 2, SY, SZ(i)); g.add(m);
      const jx = lerp(.42, -.38, i / 12) + (i % 2 ? .04 : -.04), base = topAt(SZ(i) / HW(jx / L + .5)), ji = new THREE.Mesh(jgeo, ivory); ji.scale.set(1, SY - base, 1); ji.position.set(jx, base, SZ(i)); ji.castShadow = true; g.add(ji); return { m, a: 0, t: 0 }; });
    // a red tassel hanging from the tail
    { const red = std({ color: '#9b2b2b', roughness: .8 }), t = new THREE.Group(), cord = new THREE.Mesh(new THREE.CylinderGeometry(.002, .002, .09, 5), red); cord.position.y = -.045; t.add(cord); const knot = new THREE.Mesh(new THREE.SphereGeometry(.007, 10, 8), red); knot.position.y = -.09; t.add(knot); const fr = new THREE.Mesh(new THREE.CylinderGeometry(.006, .012, .06, 10, 1, true), red); fr.material.side = THREE.DoubleSide; fr.position.y = -.12; t.add(fr); t.position.set(-L / 2 + .02, TOP - .01, -HW(0) - .004); t.rotation.x = -.5; t.rotation.z = .25; g.add(t); }

    // the flute, resting on a purple cloth beside the koto
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(.56, .004, .14), std({ color: '#4a3558', roughness: .95 })); cloth.position.set(-.7, .002, -.5); cloth.rotation.y = Math.PI / 2 - .15; cloth.receiveShadow = true; g.add(cloth);
    const fue = this.fue = new THREE.Group(), FL_ = .44, tube = new THREE.Mesh(new THREE.CylinderGeometry(.0105, .0105, FL_, 16).rotateZ(Math.PI / 2), M.bambooDry); tube.castShadow = true; fue.add(tube);
    const lac = std({ color: '#8c2a22', roughness: .4 }), blk = std({ color: '#1b1512', roughness: .5 }); for (const [x, w, m] of [[-.205, .03, lac], [-.15, .012, blk], [.04, .01, blk], [.2, .04, lac]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.0112, .0112, w, 16).rotateZ(Math.PI / 2), m); r.position.x = x; fue.add(r); }
    this.holes = [-.12, ...[0, 1, 2, 3, 4, 5, 6].map(i => -.02 + i * .03)].map((x, i) => { const h = new THREE.Mesh(new THREE.CircleGeometry(i ? .0036 : .0045, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#16100c' })); h.position.set(x, .0106, 0); fue.add(h); return h; });
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(.009, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f0d9a2', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); this.glow.position.y = .0112; fue.add(this.glow);
    this.restAt = { p: new THREE.Vector3(-.7, .013, -.5), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - .15, 0)) }; fue.position.copy(this.restAt.p); fue.quaternion.copy(this.restAt.q); g.add(fue);
    this.lift = 0; this.lastBlow = -9; this.held = []; this.voice = null; this.box = new THREE.Box3(V(.08, FL, -13.38), V(1.95, FL + 2.25, -11.2)); // the whole corner: koto, flute and the sign above
  }
  // the sign above the corner: a framed washi board with a big 楽 over a disc of gold leaf, "音を楽しむ" down the side, hung from a purple cord
  sign(scene) {
    const s = new THREE.Group(), W_ = .5, H_ = .7, face = canvas(500, 700, (c, w, h) => { const r = rng(12); c.fillStyle = '#f2e9d4'; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) { c.strokeStyle = `rgba(${r() < .5 ? '150,125,85' : '255,255,250'},${r() * .22})`; c.lineWidth = r() * 1.2 + .3; c.beginPath(); const x = r() * w, y = r() * h, a = r() * TAU; c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x + Math.cos(a + .5) * 20, y + Math.sin(a + .5) * 20); c.stroke(); }
        // the gold leaf: a disc set high and to the right, laid in little squares
        c.save(); c.beginPath(); c.arc(318, 236, 150, 0, TAU); c.clip(); for (let y = 70; y < 400; y += 26) for (let x = 150; x < 480; x += 26) { c.fillStyle = `hsl(${40 + r() * 6},${52 + r() * 14}%,${56 + r() * 12}%)`; c.fillRect(x + r() * 2, y + r() * 2, 27, 27); } c.globalAlpha = .25; c.strokeStyle = '#8a6a30'; c.lineWidth = 1; for (let y = 70; y < 400; y += 26) { c.beginPath(); c.moveTo(150, y); c.lineTo(480, y); c.stroke(); } c.restore();
        // 楽 in thick sumi, with a softer bleed behind it
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '360px "Yuji Syuku","Noto Serif JP",serif'; c.fillStyle = 'rgba(30,24,18,.18)'; for (const [dx, dy] of [[-3, 2], [3, -2], [2, 3]]) c.fillText('楽', 222 + dx, 318 + dy); c.fillStyle = '#16120e'; c.fillText('楽', 222, 318);
        c.font = '30px "Yuji Syuku","Noto Serif JP",serif'; c.fillStyle = '#3d362d'; [...'音を楽しむ'].forEach((ch, i) => c.fillText(ch, 430, 450 + i * 40));
        c.fillStyle = '#b3362b'; c.fillRect(415, 654 - 6, 30, 30); c.fillStyle = '#f2e9d4'; c.font = '600 18px "Noto Serif SC",serif'; c.fillText('禅', 430, 657);
        c.strokeStyle = 'rgba(176,135,74,.6)'; c.lineWidth = 2; c.strokeRect(14, 14, w - 28, h - 28); });
    // mount: slim black-lacquered frame, an indigo brocade margin, then the washi
    const lac = std({ color: '#17120f', roughness: .3 }), brocade = std({ map: canvasTex(canvas(128, 128, c => { c.fillStyle = '#273550'; c.fillRect(0, 0, 128, 128); c.strokeStyle = 'rgba(200,170,110,.28)'; c.lineWidth = 1.4; for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) { c.beginPath(); c.arc(x + 16, y + 16, 9, 0, TAU); c.stroke(); c.beginPath(); c.arc(x, y, 9, 0, TAU); c.stroke(); } }), { repeat: true }), roughness: .8 });
    brocade.map.repeat.set(3, 4);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(W_ + .14, H_ + .14, .03), lac); fr.castShadow = fr.receiveShadow = true; s.add(fr);
    const mg = new THREE.Mesh(new THREE.PlaneGeometry(W_ + .1, H_ + .1), brocade); mg.position.z = .0152; mg.receiveShadow = true; s.add(mg);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(W_, H_), std({ map: canvasTex(face), roughness: .85 })); paper.position.z = .016; paper.receiveShadow = true; s.add(paper);
    const gold = std({ color: '#b8924e', metalness: .7, roughness: .35 }); for (const x of [-1, 1]) for (const y of [-1, 1]) { const k = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, .034), gold); k.position.set(x * (W_ / 2 + .055), y * (H_ / 2 + .055), 0); s.add(k); } // corner fittings
    const pur = std({ color: '#5b3a6e', roughness: .75 }), top = H_ / 2 + .07; for (const x of [-1, 1]) { const len = Math.hypot(.17, .14), c = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, len, 6), pur); c.position.set(x * .085, top + .07, -.004); c.rotation.z = Math.atan2(.17, .14) * x; s.add(c); }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), pur); knot.position.set(0, top + .14, -.004); s.add(knot);
    for (const x of [-1, 1]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.004, .011, .09, 10, 1, true), pur); t.material.side = THREE.DoubleSide; t.position.set(x * .02, top + .085, .004); t.rotation.z = x * .12; s.add(t); } // two tassels from the knot
    s.position.set(1.05, FL + 1.74, -13.335); s.rotation.x = -.035; scene.add(s); this.plaque = s;
  }
  // where to stand and look. The corner, to choose; beside the strings for the koto; sitting with the flute raised; both facing the round window
  get spot() { return { n: '乐器', z: 'study', p: [2.75, FL + 1.22, -10.15], l: [1.6, FL + .84, -12.75], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; } // the corner sits to the left of the picker
  get spotTall() { return { ...this.spot, l: [1.05, FL + .82, -12.75], small: 1 }; }
  get koto() { const [x, z] = wp(.45, 0), cx = x - FW[0] * .8, cz = z - FW[1] * .8; return { n: '筝', z: 'study', p: [cx, FL + .84, cz], l: [cx + FW[0] * 1.6, FL + .19, cz + FW[1] * 1.6], f: 56, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; }
  get kotoTall() { const [px, pz] = wp(L / 2 + .3, -.02), [lx, lz] = wp(-.32, 0); return { n: '筝', z: 'study', p: [px, FL + .62, pz], l: [lx, FL + .06, lz], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; } // on a narrow phone: from the head end, so the strings run up the screen
  get flute() { return { n: '笛', z: 'study', p: [.7, FL + .92, -12.7], l: [7.2, FL + 1.3, -10.55], f: 50, yaw: 0, pit: [0, 0], zoom: [.85, 1.1], head: 1 }; }
  hit(r) { return r.ray.intersectsBox(this.box); }
  // cherry petals drifting down over the instrument while it is played, as when a page of calligraphy is finished
  petal(scene) {
    const sh = new THREE.Shape(); sh.moveTo(0, -.5); sh.bezierCurveTo(.5, -.2, .42, .34, .1, .5); sh.lineTo(0, .4); sh.lineTo(-.1, .5); sh.bezierCurveTo(-.42, .34, -.5, -.2, 0, -.5);
    const m = this.petals = new THREE.InstancedMesh(new THREE.ShapeGeometry(sh, 8).rotateX(-Math.PI / 2), std({ color: '#ffffff', roughness: .7, side: THREE.DoubleSide }), 80); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false;
    const r = rng(21), c = new THREE.Color(); this.fall = [...Array(80)].map((_, i) => { m.setColorAt(i, c.set(r() > .4 ? '#f7c9d3' : '#fdeef0')); return { x: r(), z: r(), t: r() * 7, s: r.range(.012, .02), a: r() * 6, w: r.range(.5, 1.3), v: r.range(.16, .24), rest: r.range(2.5, 4.5) }; }); scene.add(m);
  }
  bloom(k) { if (!k) { this.bl = null; this.petals.visible = false; return; } // petals keep drifting down for as long as an instrument is in hand
    let c, u, v; if (k === 'koto') { const [x, z] = wp(.15, -.05); c = V(x, 0, z); u = V(RT[0], 0, RT[1]).multiplyScalar(.85); v = V(FW[0], 0, FW[1]).multiplyScalar(.4); } else { const S = this.flute, d = V(S.l[0] - S.p[0], 0, S.l[2] - S.p[2]).normalize(); c = V(S.p[0], 0, S.p[2]).addScaledVector(d, .85); u = V(-d.z, 0, d.x).multiplyScalar(.55); v = d.multiplyScalar(.3); }
    this.bl = { c, u, v, t: 0, k: k === 'fue' ? 1.6 : 1, h: 1.05, follow: k === 'fue' }; this.petals.visible = true; }
  enter() { this.on = true; this.inst = null; this.petals.visible = false; this.audio.mood?.(0); } // the background music goes quiet until one leaves
  choose(k) { this.held = []; this.blow(); this.cur = -1; this.inst = k; this.bloom(k); } // one instrument at a time
  exit() { this.on = false; this.inst = null; this.petals.visible = false; this.bl = null; this.held = []; this.blow(); this.audio.mood?.(1); }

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
    const B = this.bl; if (B && this.petals.visible) { B.t += dt;
      if (B.follow && B.t < 3.6) { const d = camera.getWorldDirection(V()).setY(0).normalize(); B.c.copy(camera.position).addScaledVector(d, 1.5).setY(0); B.u.set(-d.z, 0, d.x).multiplyScalar(1); B.v.copy(d).multiplyScalar(.6); B.h = camera.position.y - FL + .75; } /* in front of whoever holds the flute, once the camera has arrived */
      const o = this._o ||= new THREE.Object3D(), p = V(); this.fall.forEach((f, i) => { const e = B.t - f.t; if (e < 0) { o.scale.setScalar(.0001); o.updateMatrix(); this.petals.setMatrixAt(i, o.matrix); return; }
      const P = B.h / f.v + f.rest, n = Math.floor(e / P), q = e - n * P, hx = (f.x + n * .618) % 1 * 2 - 1, hz = (f.z + n * .382) % 1 * 2 - 1; p.copy(B.c).addScaledVector(B.u, hx).addScaledVector(B.v, hz); // each fall lands somewhere new
      const dx = p.x - AT.x, dz = p.z - AT.z, on = Math.abs(dx * RT[0] + dz * RT[1]) < .9 && Math.abs(dx * FW[0] + dz * FW[1]) < .14, floor = FL + (on ? TOP + .004 : .006), y = Math.max(floor, FL + B.h - q * f.v);
      if (y > floor + .001) { o.position.set(p.x + Math.sin(q * f.w * 1.4 + f.a) * .05, y, p.z + Math.cos(q * f.w + f.a) * .03); o.rotation.set(Math.sin(q * 2.1 + f.a) * .9, f.a + q * .6, Math.cos(q * 1.7) * .9); } else { const t = B.h / f.v; o.position.set(p.x + Math.sin(t * f.w * 1.4 + f.a) * .05, floor, p.z + Math.cos(t * f.w + f.a) * .03); o.rotation.set(0, f.a, 0); }
      o.scale.setScalar(f.s * B.k * clamp((P - q) / 1.2) * clamp(q / .3)); o.updateMatrix(); this.petals.setMatrixAt(i, o.matrix); }); this.petals.instanceMatrix.needsUpdate = true; }
    for (const s of this.strings) if (s.a > .002) { s.t += dt; s.a *= Math.exp(-dt * 2.4); const w = Math.sin(s.t * 90) * s.a; s.m.position.y = SY + w * .0016; s.m.material.emissive.setRGB(.55 * s.a, .4 * s.a, .16 * s.a); } else if (s.a) { s.a = 0; s.m.position.y = SY; s.m.material.emissive.setRGB(0, 0, 0); }
    // the flute comes up to the lips once it is chosen, and goes back down to its cloth after
    const want = this.on && this.inst === 'fue' ? 1 : 0; /* with the flute chosen it stays at the lips */ this.lift = damp(this.lift, want, want ? 7 : 3, dt); const F = this.fue;
    if (this.lift > .002) { const fwd = camera.getWorldDirection(V()), right = V().crossVectors(fwd, camera.up).normalize(), dn = V().crossVectors(right, fwd).normalize().negate(), wp = camera.position.clone().addScaledVector(fwd, .42).addScaledVector(dn, .03).addScaledVector(right, .03), lp = this.g.worldToLocal(wp.clone());
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, dn.clone().negate().lerp(fwd.clone().negate(), .35).normalize(), V().crossVectors(right, dn.clone().negate().lerp(fwd.clone().negate(), .35).normalize()))), gq = this.g.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q), e = smooth(0, 1, this.lift);
      F.position.lerpVectors(this.restAt.p, lp, e); F.quaternion.slerpQuaternions(this.restAt.q, gq, e); } else { F.position.copy(this.restAt.p); F.quaternion.copy(this.restAt.q); }
    const gl = this.glow.material; if (this.note != null) { const h = this.holes[1 + this.note % 7]; this.glow.position.x = h.position.x; gl.opacity = damp(gl.opacity, .85 + Math.sin(t * 9) * .1, 12, dt); } else gl.opacity = damp(gl.opacity, 0, 8, dt);
  }
}
