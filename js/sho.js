// Copying a sutra: the book opens, water and ink stick meet on the stone, the brush drinks, and each character is written stroke by stroke in its true order.
import * as THREE from 'three';
import { glow, Kit, V, TAU, lathe, canvas, canvasTex, clamp, lerp, smooth, damp, ease, store, sculpt, rng, noise } from './util.js';
import { M, interior, toInterior } from './mats.js';
import { rbox } from './props.js';
import { DESK_AT } from './focus.js';

// [title, text, columns, rows]
export const SUTRAS = {
  tongjie: ['七佛通戒偈', '诸恶莫作众善奉行自净其意是诸佛教', 4, 4], puti: ['菩提偈', '菩提本无树明镜亦非台本来无一物何处惹尘埃', 4, 5], jingang: ['金刚经偈', '一切有为法如梦幻泡影如露亦如电应作如是观', 4, 5],
  kaijing: ['开经偈', '无上甚深微妙法百千万劫难遭遇我今见闻得受持愿解如来真实义', 4, 7], guanyin: ['十句观音经', '观世音南无佛与佛有因与佛有缘佛法僧缘常乐我净朝念观世音暮念观世音念念从心起念念不离心', 6, 7],
  xin: ['般若心经', '观自在菩萨行深般若波罗蜜多时照见五蕴皆空度一切苦厄舍利子色不异空空不异色色即是空空即是色受想行识亦复如是舍利子是诸法空相不生不灭不垢不净不增不减是故空中无色无受想行识无眼耳鼻舌身意无色声香味触法无眼界乃至无意识界无无明亦无无明尽乃至无老死亦无老死尽无苦集灭道无智亦无得以无所得故菩提萨埵依般若波罗蜜多故心无挂碍无挂碍故无有恐怖远离颠倒梦想究竟涅槃三世诸佛依般若波罗蜜多故得阿耨多罗三藐三菩提故知般若波罗蜜多是大神咒是大明咒是无上咒是无等等咒能除一切苦真实不虚故说般若波罗蜜多咒即说咒曰揭谛揭谛波罗揭谛波罗僧揭谛菩提萨婆诃', 5, 7],
};
const INK = '#15120f', RED = '#b3321f', GOLD = '#b0874a', GLOW = '#f0d9a2', PW = .118, PH = .158, STONE = [.325, 0, 0], WELL = [.325, .0165, -.028], WRITE = .014, ML = .055, MR = .03, MT = .03, LIVE = 420, TURNS = 5;
// the way through, shown along the bottom like the steps of making tea
export const STEPS = [['选经', ['pick', 'open']], ['滴水', ['water']], ['磨墨', ['grind']], ['取笔', ['take']], ['蘸墨', ['dip']], ['书写', ['write']], ['落印', ['seal', 'done']]];

// ---------- characters ----------
let DATA = null; const glyphs = new Map();
const glyph = c => { if (!glyphs.has(c)) { const [s, m] = DATA[c]; glyphs.set(c, { s: s.map(d => new Path2D(d)), m: m.map(a => { const p = []; for (let i = 0; i + 3 < a.length; i += 2) { const n = Math.max(1, Math.round(Math.hypot(a[i + 2] - a[i], a[i + 3] - a[i + 1]) / 11)); for (let j = 0; j < n; j++) p.push([lerp(a[i], a[i + 2], j / n), lerp(a[i + 1], a[i + 3], j / n)]); } p.push(a.slice(-2)); return p; }) }); } return glyphs.get(c); };
const K = S => S * .86 / 1024, space = (g, x, y, S) => { const k = K(S), a = g.getTransform(); g.transform(k, 0, 0, -k, x + S * .07, y + S * .07 + 900 * k); return () => g.setTransform(a); };
function draw(g, c, x, y, S, col = INK, alpha = 1) { const back = space(g, x, y, S); g.fillStyle = col; g.globalAlpha = alpha; for (const p of glyph(c).s) g.fill(p); g.globalAlpha = 1; back(); }
function part(g, path, pts, n, col, alpha) { g.save(); g.clip(path); g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = 215; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i <= n; i++) g.lineTo(...pts[i]); if (!n) g.lineTo(pts[0][0] + .1, pts[0][1]); g.stroke(); g.restore(); }

const fibre = (g, w, h, base, n = 260) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(17); for (let i = 0; i < n; i++) { g.strokeStyle = `rgba(${r() > .5 ? '150,125,80' : '255,255,255'},${r() * .16})`; g.lineWidth = .5 + r(); const x = r() * w, y = r() * h, a = r() * 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 16 + r() * 9, y + Math.sin(a) * 16, x + Math.cos(a + .5) * 34, y + Math.sin(a + .5) * 34); g.stroke(); } };
const std = o => interior(new THREE.MeshStandardMaterial({ roughness: .9, ...o }));
const tex = c => { const t = canvasTex(c); t.generateMipmaps = true; return t; };

export class Sho {
  constructor(scene, ctx) {
    this.ctx = ctx; this.on = false; this.stage = 'pick'; this.show = 0; this.done = store.get('sho', {});
    const g = this.g = new THREE.Group(); g.position.copy(DESK_AT); g.rotation.y = -Math.PI / 2; scene.add(g); // right is +x, towards the sitter is +z
    // ink stone, its stick, the water dropper and the brush rest live on the desk all the time
    const sd = (p, b, r) => { const q = p.map((v, i) => Math.abs(v) - b[i] + r); return Math.hypot(...q.map(v => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; }, el = (p, c, r) => { const q = p.map((v, i) => (v - c[i]) / r[i]), k = Math.hypot(...q); return (k - 1) * Math.min(...r) * .8; };
    const sg = sculpt(p => Math.max(sd([p[0], p[1] - 1.1, p[2]], [5.2, 1.1, 7.8], .5), -Math.min(el(p, [0, 2.35, -2.9], [3.9, 1.45, 3.2]), el(p, [0, 2.4, 1.1], [4.1, .62, 5.6]))), [-5.6, -.2, -8.2], [5.6, 2.5, 8.2], 92); sg.scale(.01, .01, .01);
    const stone = new THREE.Mesh(sg, std({ color: '#34383b', roughness: .62 })); stone.position.set(...STONE); stone.castShadow = stone.receiveShadow = true; g.add(stone);
    this.pool = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), interior(new THREE.MeshPhysicalMaterial({ color: '#0b0a0a', roughness: .05, transparent: true, clearcoat: 1 }))); this.pool.position.set(STONE[0], .0132, STONE[2] - .012); this.pool.scale.set(.042, 1, .062); this.pool.visible = false; g.add(this.pool);
    const lab = canvasTex(canvas(64, 256, (c, w, h) => { c.fillStyle = '#1a1817'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c99a3e'; c.lineWidth = 2; c.strokeRect(9, 14, w - 18, h - 28); c.fillStyle = '#dcae4e'; c.font = '36px "Yuji Syuku","Noto Serif SC",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; ['静', '心', '墨'].forEach((s, i) => c.fillText(s, w / 2, 62 + i * 64)); }));
    const st = this.stick = new THREE.Group(), sk = new Kit(); sk.add(std({ color: '#1c1a19', roughness: .42 }), rbox(.019, .076, .0095, .0015), [0, .038, 0]); st.add(sk.build()); const sl = new THREE.Mesh(new THREE.PlaneGeometry(.016, .062), std({ map: lab, roughness: .45 })); sl.position.set(0, .04, .0049); st.add(sl); g.add(st);
    const jar = this.jar = new THREE.Group(), jk = new Kit(), glaze = new THREE.MeshPhysicalMaterial({ color: '#cfdcdc', roughness: .15, clearcoat: 1 }); jk.add(glaze, lathe([[0, 0], [.013, 0], [.019, .008], [.02, .015], [.015, .023], [.006, .027], [.0055, .031], [.008, .033], [0, .033]], 36), [0, 0, 0]).add(glaze, new THREE.CylinderGeometry(.0018, .0034, .018, 10), [-.022, .021, 0], [0, 0, .95]); jar.add(toInterior(jk.build())); g.add(jar);
    const hill = sculpt(p => { const [x, y, z] = p; const top = Math.max(1.5 * Math.exp(-((x + 1.5) ** 2) * 1.6), 2.1 * Math.exp(-(x ** 2) * 1.6), 1.5 * Math.exp(-((x - 1.5) ** 2) * 1.6)) + .25; return Math.max(y - top, -y, Math.abs(z) - .5 + y * .1, Math.abs(x) - 2.3) * .5; }, [-2.5, -.2, -.8], [2.5, 2.6, .8], 52); hill.scale(.0085, .0085, .012); const rest = new THREE.Mesh(hill, std({ color: '#e9e6dc', roughness: .25 })); rest.position.set(.318, 0, .152); rest.rotation.y = Math.PI / 2; rest.castShadow = rest.receiveShadow = true; g.add(rest);
    // brush: the origin is the tip
    const b = this.brush = new THREE.Group(), bk = new Kit(); bk.add(M.bambooDry, new THREE.CylinderGeometry(.0034, .0042, .165, 14), [0, .123, 0]).add(M.barkDark, new THREE.CylinderGeometry(.0044, .0046, .011, 14), [0, .042, 0]).add(M.bronze, new THREE.TorusGeometry(.0034, .0008, 6, 14), [0, .206, 0], [Math.PI / 2, 0, 0]); b.add(toInterior(bk.build())); this.hairs = new THREE.Mesh(lathe([[0, 0], [.0009, .0025], [.0027, .009], [.0046, .019], [.0049, .028], [.0041, .038], [0, .038]], 22), std({ color: '#e8dcc0', vertexColors: true })); this.hairs.castShadow = this.hairs.receiveShadow = true; b.add(this.hairs); this.wet = 0; this.paintHairs(0); g.add(b);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(.05, .05).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(canvas(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); })) })); this.blob.material.userData.noInterior = true; this.blob.renderOrder = 4; this.blob.visible = false; g.add(this.blob);
    this.gc = canvas(256, 256); this.gt = canvasTex(this.gc); this.guide = new THREE.Mesh(new THREE.PlaneGeometry(.12, .12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.gt, transparent: true, depthWrite: false, toneMapped: false })); this.guide.material.userData.noInterior = true; this.guide.renderOrder = 12; this.guide.visible = false; g.add(this.guide);
    this.pose = { p: V(), q: new THREE.Quaternion() }; this.restPose(); b.position.copy(this.pose.p); b.quaternion.copy(this.pose.q); this.homes();
    // felt, sheet and the cell being written
    this.felt = new THREE.Mesh(rbox(.56, .0024, .5, .001), std({ color: '#4a4f4c', roughness: 1 })); this.felt.position.set(0, .0012, .03); this.felt.receiveShadow = true; g.add(this.felt);
    this.sheet = new THREE.Group(); g.add(this.sheet); this.sheetMat = std({ roughness: .96 }); this.paper = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.sheetMat); this.paper.receiveShadow = true; this.paper.position.y = .0034; this.sheet.add(this.paper);
    this.lc = canvas(LIVE, LIVE); this.lt = canvasTex(this.lc); this.live = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), std({ map: this.lt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.live.receiveShadow = true; this.live.position.y = .0037; this.live.renderOrder = 2; this.sheet.add(this.live);
    this.buildBook(); this.buildSeal(); this.props = [this.felt, this.sheet, this.book]; for (const p of this.props) p.visible = false;
  }
  paintHairs(k) { if (this.wetDrawn === k) return; this.wetDrawn = k; const p = this.hairs.geometry.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = lerp(1, lerp(1, .06, k), smooth(.036, .02, p.getY(i))); a.fill(v, i * 3, i * 3 + 3); } this.hairs.geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  restPose() { this.pose.p.set(.226, .0125, .152); this.pose.q.setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 + .02)); }
  homes() { this.stick.position.set(.413, .0052, .034); this.stick.rotation.set(-Math.PI / 2, 0, 0); this.jar.position.set(.415, 0, -.085); this.jar.rotation.set(0, 0, 0); }

  // ---------- book ----------
  buildBook() {
    const b = this.book = new THREE.Group(), cloth = std({ color: '#2c4257', roughness: .85 }), page = std({ color: '#f2e8d2' }); b.position.set(0, .0026, -.172); this.g.add(b); const add = (m, x, y, z = 0, par = b) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
    add(new THREE.Mesh(rbox(PW + .003, .0032, PH + .008, .001), cloth), -PW / 2, .0016); this.blockL = add(new THREE.Mesh(rbox(PW - .002, .009, PH, .001), page), -PW / 2, .0077); this.blockR = add(new THREE.Mesh(rbox(PW - .002, .0022, PH, .0008), page), PW / 2, .0044);
    this.cover = new THREE.Group(); b.add(this.cover); add(new THREE.Mesh(rbox(PW + .003, .0032, PH + .008, .001), cloth), -PW / 2, 0, 0, this.cover); this.slipC = canvas(96, 400); this.slipT = canvasTex(this.slipC); const sl = add(new THREE.Mesh(new THREE.PlaneGeometry(.0255, .106).rotateX(-Math.PI / 2), std({ map: this.slipT })), -PW + .021, .0018, -.02, this.cover); sl.castShadow = false;
    const mk = () => { const c = canvas(472, 632), t = tex(c); return { c, t, m: std({ map: t }) }; }; this.pL = mk(); this.pR = mk(); this.lF = mk(); this.lB = mk(); this.lF.m.side = THREE.FrontSide; this.lB.m.side = THREE.BackSide;
    const pg = () => new THREE.PlaneGeometry(PW, PH).rotateX(-Math.PI / 2); this.faceL = add(new THREE.Mesh(pg(), this.pL.m), -PW / 2, .0123); this.faceR = add(new THREE.Mesh(pg(), this.pR.m), PW / 2, .0056); this.faceL.castShadow = this.faceR.castShadow = false;
    const n = 14, pos = new Float32Array((n + 1) * 6), ua = [], ub = [], ix = []; for (let i = 0; i <= n; i++) { ua.push(1 - i / n, 1, 1 - i / n, 0); ub.push(i / n, 1, i / n, 0); if (i < n) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const mkL = (uv, m) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; b.add(o); return o; }; this.leaf = [mkL(ua, this.lF.m), mkL(ub, this.lB.m)]; this.flips = []; this.setCover(0); this.bend(0);
  }
  setCover(t) { const q = ease(t); this.coverT = t; this.cover.rotation.z = -Math.PI * q; this.cover.position.y = lerp(.0138, .0016, q); this.faceR.visible = this.blockR.visible = t > .97; }
  bend(t) { // a leaf on its way over, its free edge trailing
    const on = t > 0 && t < 1; for (const l of this.leaf) l.visible = on; if (!on) return; const f = Math.PI * ease(t), p = this.leaf[0].geometry.attributes.position, n = 14; let x = 0, y = lerp(.0126, .006, t); for (let i = 0; i <= n; i++) { p.setXYZ(i * 2, x, y, -PH / 2); p.setXYZ(i * 2 + 1, x, y, PH / 2); const a = clamp(Math.PI - f + 1.25 * Math.sin(f) * (i / n - .42), 0, Math.PI); x += Math.cos(a) * PW / n; y += Math.sin(a) * PW / n; } for (const l of this.leaf) { l.geometry.attributes.position.needsUpdate = true; l.geometry.computeVertexNormals(); }
  }
  drawPage(P, side, blank) { // side 0: right-hand page, read first
    const g = P.c.getContext('2d'), W = P.c.width, H = P.c.height; g.setTransform(1, 0, 0, 1, 0, 0); fibre(g, W, H, '#f6eedb', 150); const sh = g.createLinearGradient(side ? W : 0, 0, side ? W - 80 : 80, 0); sh.addColorStop(0, 'rgba(80,60,30,.34)'); sh.addColorStop(1, 'rgba(80,60,30,0)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); P.t.needsUpdate = true; if (blank) return;
    const { C, R, n0, text } = this, cr = Math.ceil(C / 2), cols = side ? C - cr : cr, max = cr + 1, cw = (W - 64) / max, S = Math.min(cw, (H - 84) / R), y0 = (H - S * R) / 2; g.strokeStyle = 'rgba(176,60,40,.5)'; g.lineWidth = 2; g.strokeRect(22, y0 - 16, W - 44, S * R + 32); g.lineWidth = 1; const x0 = side ? W - 32 - (max - cols) * cw * .5 : W - 32; // columns start from the right edge
    for (let c = 0; c < (side ? cols : max); c++) { g.beginPath(); g.moveTo(x0 - (c + 1) * cw, y0 - 16); g.lineTo(x0 - (c + 1) * cw, y0 + S * R + 16); g.stroke(); }
    if (!side) { const t = this.title, z = Math.min(S * .62, 40); [...t].forEach((ch, i) => draw(g, ch, x0 - cw / 2 - z / 2, y0 + 10 + i * z * 1.12, z, '#6a5a44')); }
    for (let c = 0; c < cols; c++) for (let r = 0; r < R; r++) { const i = (side ? cr + c : c) * R + r, ch = text[n0 + i]; if (!ch) continue; const cx = x0 - (c + (side ? .5 : 1.5)) * cw, y = y0 + r * S, now = n0 + i === this.n && this.stage === 'write'; if (now) { g.fillStyle = 'rgba(200,60,35,.15)'; g.fillRect(cx - S * .5, y, S, S); } draw(g, ch, cx - S / 2, y, S, now ? '#a82a18' : n0 + i < this.n ? '#8d8270' : INK); }
  }
  flip(land) { this.flips.push({ t: 0, land }); }

  // ---------- sheet ----------
  lay(C, R, cell, q, from) { // a fresh sheet ruled for C columns of R, the first column on the right
    Object.assign(this, { SC: C, SR: R, cell, q, n0: from }); const k = q / cell, w = C * cell + ML + MR, h = R * cell + MT * 2, c = this.sc = canvas(Math.round(w * k), Math.round(h * k)), g = c.getContext('2d'); this.sw = w; this.sh = h; fibre(g, c.width, c.height, '#fbf6ea', 420); g.strokeStyle = 'rgba(178,70,45,.34)'; g.lineWidth = Math.max(1, q * .009); const X0 = ML * k, Y0 = MT * k; for (let i = 0; i <= C; i++) { g.beginPath(); g.moveTo(X0 + i * q, Y0); g.lineTo(X0 + i * q, Y0 + R * q); g.stroke(); } g.lineWidth *= 2; g.strokeRect(X0 - q * .05, Y0 - q * .05, C * q + q * .1, R * q + q * .1);
    this.sheetMat.map?.dispose(); this.sheetMat.map = this.st = tex(c); this.sheetMat.needsUpdate = true; this.paper.scale.set(w, 1, h); this.paper.position.x = this.cx = -(w / 2 - MR - C * cell / 2); this.live.scale.set(cell, 1, cell); }
  at(i) { const c = Math.floor(i / this.SR), r = i % this.SR; return [this.SC * this.cell / 2 - (c + .5) * this.cell, -this.sh / 2 + MT + (r + .5) * this.cell]; } // centre of a cell, sheet space
  bake(i, a = .94) { const ch = this.text[this.n0 + i]; if (!ch) return; const k = this.q / this.cell, c = Math.floor(i / this.SR), r = i % this.SR; draw(this.sc.getContext('2d'), ch, ML * k + (this.SC - 1 - c) * this.q, MT * k + r * this.q, this.q, INK, a); this.st.needsUpdate = true; }
  page(n) { // the sheet and book pages that hold character n
    const per = this.C * this.R; this.lay(this.C, this.R, this.size, 200, Math.floor(n / per) * per); for (let i = 0; this.n0 + i < n; i++) this.bake(i); }

  // ---------- steps ----------
  set(s) { this.stage = s; this.t = 0; if (s === 'seal') this.hung = false; if (s === 'water') this.pour = false; const key = { pick: 'focus', open: 'shoBook', water: 'shoStone', grind: 'shoStone', take: 'shoStone', dip: 'shoStone', write: 'shoWrite', seal: 'shoSheet', done: 'shoSheet' }[s]; if (key !== this.key) { this.key = key; this.ctx.go(key); } this.ctx.refresh(); }
  enter() { this.on = true; this.key = 'focus'; this.auto = false; this.act = null; this.want = 0; this.stage = 'pick'; this.ink = 0; this.grind = 0; this.petals.visible = false; if (!DATA) import('./strokes.js').then(m => { DATA = m.default; }, () => this.ctx.say('笔画资料没有载入，请检查网络后再试')).then(() => this.ctx.refresh()); }
  get ready() { return !!DATA; }
  exit() { this.keep(); this.on = false; this.want = 0; this.act = null; this.press = false; this.ctx.audio.rake(0); this.ctx.audio.brush?.(0); this.restPose(); this.homes(); this.pool.visible = false; this.seal.visible = this.petals.visible = false; this.wet = 0; }
  keep() { if (!this.id || !this.text) return; const at = this.stage === 'write' && this.n < this.text.length ? this.n : this.stage === 'seal' || this.stage === 'done' ? 0 : null; if (at !== null) { this.done[this.id] = at; store.set('sho', this.done); } }
  left(id) { return this.done[id] || 0; }
  choose(id) {
    if (!DATA) return; const [title, text, C, R] = SUTRAS[id]; Object.assign(this, { id, title, text, C, R, size: Math.min(.085, .49 / R), n: this.left(id), k: 0, i: 0, ink: 0, grind: 0, want: 1, stamped: false }); if (this.n >= text.length) this.n = 0;
    const g = this.slipC.getContext('2d'); fibre(g, 96, 400, '#f3ead3', 40); g.strokeStyle = '#8a7a58'; g.strokeRect(5, 5, 86, 390); const S = Math.min(70, 360 / title.length); [...title].forEach((c, i) => draw(g, c, 48 - S / 2, 200 - S * title.length / 2 + i * S, S)); this.slipT.needsUpdate = true;
    this.page(this.n); this.setCover(0); this.flips = []; this.bend(0); this.drawPage(this.pL, 1, true); this.drawPage(this.pR, 0, true); this.drawPage(this.lF, 1, true); this.drawPage(this.lB, 0, true); this.restPose(); this.homes(); this.pool.visible = false; this.wet = 0; this.sheetZ = null; this.petals.visible = this.seal.visible = false; this.set('open');
  }
  startWrite() { this.k = this.i = 0; this.gap = .5; this.set('write'); this.marks(); }
  marks() { this.drawPage(this.pL, 1); this.drawPage(this.pR, 0); }
  turn() { const c = (a, b) => { a.c.getContext('2d').drawImage(b.c, 0, 0); a.t.needsUpdate = true; }; c(this.lF, this.pL); this.drawPage(this.lB, 0); this.drawPage(this.pL, 1); this.flip(() => c(this.pR, this.lB)); this.ctx.audio.sfx('paper'); }
  drip() { if (this.stage !== 'water' || this.pour) return; this.pour = true; this.t = 0; this.ctx.audio.sfx('wood'); this.ctx.refresh(); }
  take() { if (this.stage !== 'take') return; this.ctx.audio.sfx('wood'); this.set('dip'); }
  dip() { if (this.act || !['dip', 'write'].includes(this.stage)) return; this.act = { t: 0 }; this.press = false; }
  mill(v) { if (this.stage !== 'grind') return; const n = Math.floor(this.grind * TURNS + .02); this.grind = Math.min(1, this.grind + v); if (this.grind < 1 && Math.floor(this.grind * TURNS + .02) > n) this.ctx.refresh(); if (this.grind >= 1) { this.milling = false; this.ctx.audio.rake(0); this.ctx.audio.brush?.(0); this.homes(); this.ctx.audio.sfx('stone'); this.set('take'); } }

  // ---------- hand ----------
  local(ray, y = .004) { const p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -(this.g.position.y + y)), V()); return p && this.g.worldToLocal(p); }
  near(p, [x, , z], a, b) { return p && Math.abs(p.x - x) < a && Math.abs(p.z - z) < b; }
  hot(ray) { if (!this.on || this.act) return false; const p = this.local(ray, .012); if (this.stage === 'water') return !this.pour && (this.near(p, [.415, 0, -.085], .05, .05) || this.near(p, STONE, .07, .09)); if (this.stage === 'grind') return this.near(p, STONE, .095, .12) || this.near(p, [.413, 0, 0], .025, .06); if (this.stage === 'take') return this.near(p, [.33, 0, .152], .14, .05); if (this.stage === 'dip') return this.near(p, STONE, .09, .11); return this.stage === 'write' && this.near(p, STONE, .085, .11); }
  down(ray) {
    if (this.act) return true; const p = this.local(ray); if (!p) return false; const hot = this.hot(ray);
    if (this.stage === 'water') { if (hot) this.drip(); else this.nudge = 1; return hot; }
    if (this.stage === 'grind') { if (!hot) { this.nudge = 1; this.ctx.say('要按在砚台上发光的圆圈里，再打圈'); return false; } this.held = true; this.milling = false; this.ma = null; this.move(ray); return true; }
    if (this.stage === 'take') { if (hot) this.take(); else this.nudge = 1; return hot; } if (this.stage === 'dip') { if (hot) this.dip(); else this.nudge = 1; return hot; }
    if (this.stage === 'write') { if (hot) { this.dip(); return true; } if (this.auto) { this.auto = false; this.ctx.refresh(); } if (this.ink < .03) { this.nudge = 1; this.ctx.say('笔里没墨了，先到砚台上蘸一蘸'); return true; } this.press = this.fresh = true; this.got = 0; this.lp = null; this.trace(p); return true; } return false;
  }
  move(ray) {
    const p = this.local(ray, this.stage === 'grind' ? .016 : .004); if (!p) return; this.ptr = p;
    if (this.stage === 'grind' && this.held) { const x = p.x - STONE[0], z = p.z - STONE[2] - .016, a = Math.atan2(z, x); if (this.ma !== null && Math.hypot(x, z) > .003) { const d = Math.atan2(Math.sin(a - this.ma), Math.cos(a - this.ma)); if (Math.abs(d) < 2.4) { this.mill(Math.abs(d) / TAU / TURNS); this.rub = Math.min(1, (this.rub || 0) + Math.abs(d) * .5); } } this.ma = a; this.mp = [clamp(x, -.023, .023), clamp(z, -.03, .03)]; }
    if (this.stage === 'write' && this.press) this.trace(p);
  }
  up() { this.held = false; if (this.press && this.stage === 'write') { const m = this.stroke(); if (m && this.got && (this.i > m.length * .4 || m.length < 18)) this.finish(); } this.press = false; }
  stroke() { return this.n < this.text.length ? glyph(this.text[this.n]).m[this.k] : null; }
  // Where the finger is, in the units the strokes are drawn in
  unit(p) { const [x, z] = this.at(this.n - this.n0), k = this.cell * .86 / 1024; return [(p.x - x) / k + 512, 900 - ((p.z - (this.sheet.position.z + z)) / k + 512)]; }
  trace(p) { // Ink follows a loose hand: moving roughly the way the stroke goes is enough, wherever in the square the finger is. It only runs forwards.
    const m = this.stroke(), q = this.lp, k = this.cell * .86 / 1024; this.lp = [p.x, p.z]; if (!m || this.act || this.gap > 0) return; const [x, y] = this.unit(p), L = m.length - 1, i0 = Math.floor(this.i);
    if (!this.got) { if (!this.fresh && Math.hypot(m[i0][0] - x, m[i0][1] - y) > 260) return; this.got = 1; this.rub = 1; this.fresh = false; return; } // a new press may land anywhere; a hand that never lifted comes to the next red dot first
    let to = this.i, bd = 230; for (let j = i0; j <= Math.min(L, i0 + 22); j++) { const d = Math.hypot(m[j][0] - x, m[j][1] - y); if (d < bd) { bd = d; to = j; } }
    if (q) { const dx = (p.x - q[0]) / k, dy = -(p.z - q[1]) / k; let v = 0; for (const s of [0, 6, 12, 18]) { const a = Math.max(0, Math.min(L - 1, i0 + s)), b = Math.min(L, a + 7), c = Math.max(0, b - 7), ex = m[b][0] - m[c][0], ey = m[b][1] - m[c][1], e = Math.hypot(ex, ey) || 1; v = Math.max(v, (dx * ex + dy * ey) / e); } to = Math.max(to, this.i + Math.min(40, v * 1.2 / 11)); }
    if (to > this.i) { this.rub = 1; this.i = Math.min(L, to); } if (this.i >= L * .86) this.finish();
  }
  finish() { // the stroke is down; on to the next stroke, character, page
    this.ink = Math.max(0, this.ink - .024); this.k++; this.i = 0; this.got = 0; this.fresh = false; this.gap = this.auto ? .07 : .05; const G = glyph(this.text[this.n]); if (this.k < G.s.length) return; this.bake(this.n - this.n0, this.alpha()); this.ctx.audio.written?.(this.n); this.k = 0; this.n++; this.gap = .2; this.keep(); if (this.n >= this.text.length) return this.complete();
    if (this.n - this.n0 >= this.C * this.R) { this.n0 = this.n; this.turn(); this.sheetOut = 1; } else this.marks(); this.ctx.refresh();
  }
  alpha() { return lerp(.7, .95, smooth(0, .35, this.ink)); }
  complete() { this.auto = this.press = false; this.ctx.audio.rake(0); this.ctx.audio.brush?.(0); this.done[this.id] = 0; store.set('sho', this.done); this.restPose(); if (this.text.length > this.C * this.R) { this.lay(Math.ceil(this.text.length / 17), 17, .49 / 17, 88, 0); for (let i = 0; i < this.text.length; i++) this.bake(i); } this.live.visible = false; this.set('seal'); } // a long sutra is shown whole, seventeen to a line as the old copyists wrote

  // ---------- seal and petals ----------
  buildSeal() {
    const s = this.seal = new THREE.Group(), k = new Kit(); k.add(std({ color: '#9a4a38', roughness: .35 }), rbox(.023, .042, .023, .0025), [0, .021, 0]).add(std({ color: '#b96a50', roughness: .35 }), new THREE.SphereGeometry(.0105, 20, 14), [0, .046, 0], [0, 0, 0], [1, .8, 1]); s.add(k.build()); s.visible = false; this.g.add(s);
    const sh = new THREE.Shape(); sh.moveTo(0, -.5); sh.bezierCurveTo(.5, -.2, .42, .34, .1, .5); sh.lineTo(0, .4); sh.lineTo(-.1, .5); sh.bezierCurveTo(-.42, .34, -.5, -.2, 0, -.5); const q = new THREE.ShapeGeometry(sh, 8).rotateX(-Math.PI / 2); this.petals = new THREE.InstancedMesh(q, std({ color: '#ffffff', roughness: .7, side: THREE.DoubleSide }), 64); this.petals.frustumCulled = false; this.petals.castShadow = this.petals.receiveShadow = true; const r = rng(5), c = new THREE.Color(); this.fall = [...Array(64)].map((_, i) => { this.petals.setColorAt(i, c.set(r() > .4 ? '#f7c9d3' : '#fdeef0')); return { x: r.range(-.5, .52), z: r.range(-.3, .28), t: r() * 3.2, s: r.range(.009, .015), a: r() * 6, w: r.range(.5, 1.3), v: r.range(.13, .2) }; }); this.petals.visible = false; this.g.add(this.petals);
  }
  sheetImage() { const c = this.sc, k = Math.min(1, 640 / Math.max(c.width, c.height)), o = canvas(Math.round(c.width * k), Math.round(c.height * k), g => g.drawImage(c, 0, 0, c.width * k, c.height * k)); return { img: o.toDataURL('image/jpeg', .84), w: this.sw, h: this.sh, title: this.title }; }
  stamp() { const g = this.sc.getContext('2d'), k = this.q / this.cell, w = .023 * k, x = ML * .5 * k - w / 2, y = this.sc.height - MT * k - w - .002 * k; g.save(); g.fillStyle = '#b5301e'; g.globalAlpha = .93; g.beginPath(); g.roundRect(x, y, w, w, w * .08); g.fill(); g.restore(); draw(g, '禅', x + w * .06, y + w * .06, w * .88, '#fbf3e2'); this.st.needsUpdate = true; this.stamped = true; }

  // ---------- showing the way ----------
  drawGuide(t, dt) {
    const s = this.stage, G = this.guide, at = this.act || this.milling ? null : s === 'water' && !this.pour ? [.412, .05, -.085] : s === 'grind' ? [STONE[0], .0232, STONE[2] + .016] : s === 'take' ? [.318, .03, .152] : s === 'dip' || s === 'write' && !this.auto && this.ink < .16 && !this.press ? [WELL[0], .026, WELL[2]] : null;
    this.ga = damp(this.ga || 0, at && this.on ? 1 : 0, 7, dt); G.visible = this.ga > .02; if (!at || !G.visible) { G.material.opacity = this.ga; return; } this.nudge = damp(this.nudge || 0, 0, 4, dt);
    G.position.set(...at); G.material.opacity = this.ga; G.material.depthTest = s === 'grind'; G.scale.setScalar(1 + Math.sin(this.nudge * 9) * .12 * this.nudge); const g = this.gc.getContext('2d'); g.clearRect(0, 0, 256, 256); g.lineCap = 'round';
    if (s === 'grind') { // a track to follow, the light that runs ahead on it, and in gold how far the ink has come
      const rx = 60, ry = 74, P = a => [128 + Math.cos(a) * rx, 128 + Math.sin(a) * ry], arc = (a, b, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(128, 128, rx, ry, 0, a, b); g.stroke(); }, h = (t * 2.5) % TAU;
      arc(0, TAU, 17, 'rgba(250,240,215,.16)'); g.setLineDash([9, 12]); arc(0, TAU, 2.5, 'rgba(250,240,215,.75)'); g.setLineDash([]); if (this.grind > .01) arc(-Math.PI / 2, -Math.PI / 2 + TAU * this.grind, 7, '#d9b46a');
      for (let i = 0; i < 14; i++) arc(h - .09 * (i + 1), h - .09 * i, 9 - i * .45, `rgba(255,226,150,${(1 - i / 14) * (this.held ? .4 : .9)})`);
      const [x, y] = P(h), d = Math.atan2(Math.cos(h) * ry, -Math.sin(h) * rx); g.save(); g.translate(x, y); g.rotate(d); g.fillStyle = '#ffe9b4'; g.beginPath(); g.moveTo(17, 0); g.lineTo(-8, -13); g.lineTo(-8, 13); g.fill(); g.restore();
    } else glow(g, 256, t); // a soft gold light and rings spreading like on still water
    this.gt.needsUpdate = true;
  }

  // ---------- every frame ----------
  tick(t, dt) {
    this.show = damp(this.show, this.want || 0, 6, dt); const vis = this.show > .02; for (const p of this.props) p.visible = vis; if (vis) { const s = this.show; this.felt.scale.setScalar(lerp(.6, 1, s)); this.sheet.scale.setScalar(lerp(.5, 1, s)); const b = this.stage === 'seal' || this.stage === 'done' ? (this.bookS = damp(this.bookS ?? 1, 0, 5, dt)) : (this.bookS = 1); const w = this.bw = damp(this.bw || 0, this.stage === 'write' ? 1 : 0, 4, dt); this.book.scale.setScalar(Math.max(.001, s * b * lerp(1, .82, w))); this.book.position.z = lerp(-.172, -.146, w); this.book.visible = b > .02; }
    const a = this.ctx.audio, b = this.brush; this.rub = (this.rub || 0) * Math.exp(-dt * 7);
    if (this.on) {
      this.t = (this.t || 0) + dt; const T = this.t; this.gap = Math.max(0, (this.gap || 0) - dt);
      if (this.flips.length) { const f = this.flips[0]; f.t += dt / .62; if (!f.snd) { f.snd = 1; a.sfx('paper'); } if (f.t >= 1) { this.flips.shift(); this.bend(0); f.land?.(); } else this.bend(f.t); }
      if (this.stage === 'open') { // cover over, two leaves after it, then the first page of text
        if (T > 1.5 && this.coverT < 1) { if (!this.cs) { this.cs = 1; a.sfx('fan'); } this.setCover(Math.min(1, this.coverT + dt / 1.15)); if (this.coverT >= 1) { this.cs = 0; this.flip(); this.flip(() => this.turn()); this.opened = T; } }
        if (this.coverT >= 1 && !this.flips.length && T > this.opened + 3.4) this.set('water'); }
      if (this.stage === 'water' && this.pour && this.t === T) { const q = clamp((T - .1) / 2.2), j = this.jar; j.position.set(lerp(.415, STONE[0] + .03, smooth(0, .3, q) - smooth(.78, 1, q)), .062 * (smooth(0, .25, q) - smooth(.8, 1, q)), lerp(-.085, WELL[2], smooth(0, .3, q) - smooth(.78, 1, q))); j.rotation.z = .95 * (smooth(.28, .45, q) - smooth(.68, .8, q)); if (q > .46) { if (!this.pool.visible) { this.pool.visible = true; this.drops = 0; } if (this.drops < 3 && q > .46 + this.drops * .08) { this.drops++; a.sfx('dip'); } } if (q >= 1) { this.homes(); this.set('grind'); } }
      if (this.stage === 'grind') { const go = this.held || this.milling; if (this.milling) { this.mp = [Math.cos(t * 5.2) * .019, Math.sin(t * 5.2) * .026]; this.rub = .8; this.mill(dt / 5); } if (this.stage === 'grind') { const s = this.stick, m = this.mp || [0, 0], q = go ? 1 : 0; this.lift = damp(this.lift || 0, q, 9, dt); const l = this.lift; s.position.set(lerp(.413, STONE[0] + m[0], l), lerp(.0052, .0178, l) + Math.sin(l * Math.PI) * .03, lerp(.034, STONE[2] + .016 + m[1], l)); s.rotation.set(lerp(-Math.PI / 2, -.16, l), 0, lerp(0, -.12, l)); } }
      if (this.pool.visible) { const g = this.grind, c = this.pool.material; const w = this.stage === 'water' ? clamp(this.t - 1.1, 0, 1) : 1; c.color.set('#8fa3a3').lerp(new THREE.Color('#0c0b0b'), smooth(0, .75, g)); c.opacity = lerp(.35, .985, smooth(0, .6, g)) * w; this.pool.position.y = lerp(.0132, .0172, smooth(0, 1, g) * .6 + w * .4); }
      // brush
      const P = this.pose, hand = (x, y, z, lz = -.3, lx = .2) => { P.p.set(x, y, z); P.q.setFromEuler(new THREE.Euler(lx, 0, lz)); }; let k = 10;
      if (this.act) { const A = this.act; A.t += dt / 1.35; const q = A.t, w = [WELL[0], 0, WELL[2]]; if (q < .3) hand(w[0], .07, w[2]); else if (q < .72) { hand(w[0] + Math.cos(q * 22) * .008, .0185, w[2] + Math.sin(q * 22) * .008); if (!A.s) { A.s = 1; a.sfx('dip'); } if (q > .42) { this.ink = 1; this.wet = damp(this.wet, 1, 9, dt); } } else hand(w[0], .08, w[2]); if (q >= 1) { this.act = null; this.wet = 1; if (this.stage === 'dip') this.startWrite(); else this.ctx.refresh(); } }
      else if (this.stage === 'dip') hand(STONE[0] - .015, .085 + Math.sin(t * 1.6) * .003, STONE[2] + .03);
      else if (this.stage === 'write') {
        const m = this.stroke(), kk = this.cell * .86 / 1024, [cx, cz] = this.at(this.n - this.n0), to = i => [cx + (m[i][0] - 512) * kk, this.sheet.position.z + cz + (900 - m[i][1] - 512) * kk];
        if (this.auto && m && !this.gap && !this.sheetOut) { if (this.ink < .16) this.dip(); else { this.aw = (this.aw || 0) + dt * 78; const s = Math.floor(this.aw); this.aw -= s; this.i = Math.min(m.length - 1, this.i + s); this.rub = 1; if (this.i >= m.length - 2) this.finish(); } }
        const m2 = this.stroke(); if (m2 && !this.act) { if (this.press && this.got) { const [x, z] = to(Math.min(Math.round(this.i), m2.length - 1)); hand(x, .0036, z, -.42, -.34); k = 34; } else if (this.auto) { const [x, z] = to(Math.min(Math.round(this.i), m2.length - 1)); hand(x, this.gap ? .014 : .0036, z, -.42, -.34); k = 26; } else { const p = this.ptr && !this.near(this.ptr, STONE, .2, .2) ? [this.ptr.x, this.ptr.z] : to(0); hand(p[0] + .002, .012, p[1], -.46, -.38); k = 18; } }
      } else this.restPose();
      if (this.gap && this.stage === 'write' && !this.auto) k = 12; b.position.lerp(P.p, 1 - Math.exp(-k * dt)); b.quaternion.slerp(P.q, 1 - Math.exp(-Math.min(k, 12) * dt));
      const down = this.stage === 'write' && b.position.y < .0075; this.hairs.scale.y = damp(this.hairs.scale.y, down ? .8 : 1, 20, dt); this.hairs.scale.x = this.hairs.scale.z = damp(this.hairs.scale.x, down ? 1.16 : 1, 20, dt);
      a.rake(this.stage === 'grind' && this.rub > .05 ? this.rub * .75 : 0, true); a.brush?.(down && this.rub > .05 ? Math.min(1, this.rub) : 0); if (down && !this.wasDown) a.touch?.(); this.wasDown = down;
      // sheet: slides so that the hand stays in one place
      if (this.sheetOut) { this.sheetOut = Math.max(0, this.sheetOut - dt / .95); if (this.sheetOut < .5 && !this.swapped) { this.swapped = 1; this.page(this.n); } if (!this.sheetOut) this.swapped = 0; }
      const i = clamp(this.n - this.n0, 0, this.SC * this.SR - 1), want = this.stage === 'seal' || this.stage === 'done' ? .012 : this.sc ? WRITE - this.at(i)[1] : 0; if (this.sc) { this.sheetZ = this.sheetZ === null || this.sheetZ === undefined ? want : damp(this.sheetZ, want, 7, dt); this.sheet.position.z = this.sheetZ; this.sheet.position.x = this.sheetOut ? -Math.sin(this.sheetOut * Math.PI) * .9 : 0; }
      if (this.stage === 'write' && this.sc && !this.sheetOut) { const [x, z] = this.at(i); this.live.visible = true; this.live.position.set(x, .0037, z); this.drawLive(t); this.ctx.follow(x); } else this.live.visible = false;
      if (this.stage === 'seal' && this.t === T) { const s = this.seal, q = clamp((T - 1.9) / 1.5), x = this.cx - this.sw / 2 + ML * .5, z = this.sheet.position.z + this.sh / 2 - MT - .0135; s.visible = q > 0 && q < 1; const d = smooth(0, .42, q); s.position.set(lerp(x + .13, x, d), q < .42 ? lerp(.13, .022, d) : q < .5 ? lerp(.022, .0036, (q - .42) / .08) : q < .68 ? .0036 : lerp(.0036, .12, smooth(.68, 1, q)), lerp(z + .06, z, d)); if (q >= .5 && !this.stamped) { this.stamp(); a.sfx('stone'); } if (q >= 1) { this.petals.visible = true; this.pt = 0; this.ctx.reward(this.title); this.set('done'); } }
    }
    if (this.on && this.stage === 'write') { const band = this.auto ? 0 : this.ink < .03 ? 2 : this.ink < .16 ? 1 : 0, k = band && !this.act || this.act ? 'shoReach' : 'shoWrite'; if (band !== this.band) { this.band = band; this.ctx.refresh(); } if (k !== this.key && !this.press && (k === 'shoReach' || !this.act)) { this.key = k; this.ctx.go(k); } } // when the ink runs low the view moves over to the stone
    this.drawGuide(t, dt);
    if (this.petals.visible) { this.pt += dt; const o = this._o ||= new THREE.Object3D(); this.fall.forEach((f, i) => { const q = Math.max(0, this.pt - f.t), y = Math.max(.0052, .62 - q * f.v), air = y > .0054 ? 1 : 0; o.position.set(f.x + Math.sin(q * f.w * 1.4 + f.a) * .035 * air + (air ? 0 : Math.sin(.6 / f.v * f.w * 1.4 + f.a) * 0), y, f.z + Math.cos(q * f.w + f.a) * .02); if (!air) { f.rx ??= [o.position.x, o.position.z]; o.position.set(f.rx[0], y, f.rx[1]); o.rotation.set(0, f.a, 0); } else { f.rx = undefined; o.rotation.set(Math.sin(q * 2.1 + f.a) * .9, f.a + q * .6, Math.cos(q * 1.7) * .9); } o.scale.setScalar(this.pt > f.t ? f.s : .0001); o.updateMatrix(); this.petals.setMatrixAt(i, o.matrix); }); this.petals.instanceMatrix.needsUpdate = true; }
    if (!this.on) { b.position.lerp(this.pose.p, 1 - Math.exp(-6 * dt)); b.quaternion.slerp(this.pose.q, 1 - Math.exp(-6 * dt)); } this.paintHairs(Math.round(this.wet * 10) / 10);
    const bl = this.blob; bl.visible = this.on && (this.stage === 'write' || this.stage === 'dip') && b.position.x < .24; if (bl.visible) { const h = clamp(b.position.y / .06); bl.position.set(b.position.x + .006, .0041, b.position.z + .004); bl.scale.setScalar(lerp(.45, 1.5, h)); bl.material.opacity = lerp(.7, .12, h); }
  }
  drawLive(t) {
    const g = this.lc.getContext('2d'), S = LIVE, ch = this.text[this.n]; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (!ch) return; g.strokeStyle = 'rgba(178,60,40,.26)'; g.lineWidth = 1.5; g.setLineDash([7, 8]); g.beginPath(); g.moveTo(S / 2, 6); g.lineTo(S / 2, S - 6); g.moveTo(6, S / 2); g.lineTo(S - 6, S / 2); g.stroke(); g.setLineDash([]);
    const G = glyph(ch), m = G.m[this.k], back = space(g, 0, 0, S), al = this.alpha(); G.s.forEach((p, j) => { if (j < this.k) { g.globalAlpha = al; g.fillStyle = INK; } else { g.globalAlpha = j === this.k ? .5 : .24; g.fillStyle = '#b8432c'; } g.fill(p); }); g.globalAlpha = 1; if (m) { if (this.i || this.got) part(g, G.s[this.k], m, Math.min(Math.round(this.i), m.length - 1), INK, al); if (!this.auto) { // the line to follow, an arrow at its end, and a light that keeps showing the way
      const i0 = Math.min(m.length - 1, Math.round(this.i)), E = m.length - 1, f = Math.max(0, E - 5), an = Math.atan2(m[E][1] - m[f][1], m[E][0] - m[f][0]); g.strokeStyle = GOLD; g.globalAlpha = .8; g.lineWidth = 11; g.lineCap = 'round'; g.setLineDash([2, 30]); g.beginPath(); g.moveTo(...m[i0]); for (let j = i0 + 1; j <= E; j++) g.lineTo(...m[j]); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(...m[E]); g.rotate(an); g.fillStyle = GOLD; g.beginPath(); g.moveTo(52, 0); g.lineTo(-20, 40); g.lineTo(-20, -40); g.fill(); g.restore(); const q = (t * .7) % 1.3, j = Math.round(lerp(i0, E, smooth(0, 1, q))); g.fillStyle = GLOW; g.globalAlpha = smooth(1.3, 1, q); g.beginPath(); g.arc(...m[j], 30, 0, TAU); g.fill(); g.globalAlpha = 1; if (!this.got) { g.fillStyle = GOLD; g.beginPath(); g.arc(...m[i0], 50, 0, TAU); g.fill(); g.save(); g.translate(...m[i0]); g.scale(1, -1); g.fillStyle = '#fff6e6'; g.font = '600 66px "Noto Serif SC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.k + 1, 0, 3); g.restore(); } } } back(); this.lt.needsUpdate = true;
  }
  get step() { return STEPS.findIndex(s => s[1].includes(this.stage)); }
  get hint() { return { pick: DATA ? '' : '正在准备笔墨…', open: '经书翻开了，先静静看一眼', water: this.pour ? '清水滴进砚台' : '点一下小水壶，往砚台里滴几滴清水', grind: `按住砚台上的圆圈，跟着光点打圈（${Math.min(TURNS, Math.floor(this.grind * TURNS + .02))} / ${TURNS}）`, take: '墨磨好了。点一下毛笔，把它拿起来', dip: '点一下砚台，让笔尖蘸饱墨', write: this.auto ? '看笔怎么走，想自己写就按住纸面' : this.ink < .15 ? this.ink < .03 ? '笔里没墨了，把笔移到砚台上蘸一蘸' : '墨淡了，到砚台上再蘸一蘸' : '从金色圆点开始，顺着箭头描过去，歪一点也没关系', seal: '盖上印章', done: '抄好了。拍张照收起来，或者再抄一篇' }[this.stage]; }
}
