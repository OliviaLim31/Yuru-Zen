// The study: low desk, the tray you build, and its little tools.
import * as THREE from 'three';
import { Kit, V, TAU, lathe, tube, rng, canvas, canvasTex, noise } from './util.js';
import { M, U, interior, toInterior } from './mats.js';
import { rbox, zabuton, incense } from './props.js';
import { FL, andon } from './house.js';
import { Sand } from './sand.js';
import { pine, rockGeo } from './plants.js';
import { wisp, bowlMesh } from './tea.js';

export const DESK = { x: 3.6, y: FL + .36, z: -8.55, k: .035 };
export const SANDS = { 白: '#f2efe8', 米: '#e0cba2', 樱: '#efc6c8', 青: '#a9bcc0', 墨: '#4d4d50' };
export const TRAYS = { 黑: ['#1a1817', .3], 白: ['#f1ede4', .42], 浅木: ['#e6c08c', .6] };

export class Desk {
  constructor(scene, renderer) {
    const g = this.g = new THREE.Group(); scene.add(g); const k = new Kit(), { x, y, z } = DESK;
    k.add(M.cedar, rbox(1.5, .04, .74, .012), [x, y - .02, z]); for (const a of [-1, 1]) { k.add(M.cedar, rbox(.04, .32, .6, .01), [x + a * .64, FL + .16, z]); k.add(M.cedar, rbox(.05, .04, .68, .01), [x + a * .64, FL + .02, z]); } k.box(M.cedar, 1.26, .07, .025, [x, y - .08, z + .22]);
    // books, inkstone, brush
    for (let i = 0; i < 3; i++) k.add([M.indigo, M.cloth, M.white][i], rbox(.2 - i * .015, .018, .27 - i * .02, .003), [x - .57, y + .01 + i * .0185, z + .12], [0, .12 - i * .1, 0]);
    k.add(M.basalt, rbox(.085, .016, .13, .006), [x + .57, y + .008, z + .16], [0, -.15, 0]).add(M.bambooDry, new THREE.CylinderGeometry(.0045, .0045, .2, 10), [x + .5, y + .012, z + .14], [Math.PI / 2, 0, .12]).add(M.barkDark, new THREE.ConeGeometry(.006, .034, 10), [x + .488, y + .012, z + .257], [Math.PI / 2, 0, 0]);
    const inn = toInterior(k.build()); g.add(inn);
    const cup = bowlMesh({ clay: '#403028', glaze: '#39566b', glaze2: '#7aa0aa', seed: 9, line: .2 }); cup.scale.setScalar(.72); cup.position.set(x + .58, y, z - .13); g.add(cup); const tea = new THREE.Mesh(new THREE.CircleGeometry(.04, 32).rotateX(-Math.PI / 2), interior(new THREE.MeshStandardMaterial({ color: '#8c9440', roughness: .1 }))); tea.position.set(x + .58, y + .044, z - .13); g.add(tea); const st = wisp({ w: .1, h: .2, k: .4 }); st.position.set(x + .58, y + .05, z - .13); g.add(st); this.drink = { cup, top: tea, steam: st, depth: .022 };
    const zb = zabuton(M.indigo, .6); zb.material = interior(M.indigo); zb.position.set(x, FL, z - .78); g.add(zb); const an = andon(.6); an.position.set(x + 1.25, FL, z + .55); g.add(an); const an2 = andon(.6); an2.position.set(-6.5, FL, -8.6); g.add(an2);
    { const b = new THREE.Group(), p = pine(2); p.scale.setScalar(.15); p.position.y = .085; b.add(p); const bk = new Kit(); bk.add(M.indigo, rbox(.3, .075, .2, .02), [0, .04, 0]).add(M.heri, rbox(.27, .02, .17, .008), [0, .075, 0]); b.add(bk.build()); toInterior(b); b.position.set(2.75, FL + 1.47, -13.2); b.scale.setScalar(.9); g.add(b); }
    { const v = bowlMesh({ clay: '#6b4a38', glaze: '#c9c2ae', glaze2: '#8c6a50', seed: 2, line: .5 }); v.position.set(2.2, FL + 1.12, -13.2); v.scale.setScalar(1.1); g.add(v); }
    // tray group: local units are "garden metres" shrunk onto the desk, facing the sitter
    const t = this.root = new THREE.Group(); t.position.set(x, y + .024, z - .02); t.scale.setScalar(DESK.k); t.rotation.y = Math.PI; g.add(t);
    this.W = 16.4; this.H = 10.4; this.R = 6.5; this.trayMat = interior(new THREE.MeshStandardMaterial({ map: M.hinoki.map, bumpMap: M.hinoki.map, bumpScale: .5, color: '#e6c08c', roughness: .6 }));
    const rk = new Kit(), w = this.W, h = this.H, th = .4, hh = 1.15; for (const s of [-1, 1]) { const gz = new THREE.BoxGeometry(w + th * 2, hh, th), gx = new THREE.BoxGeometry(th, hh, h); for (const q of [gz, gx]) { const uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * .09 + (s > 0 ? .3 : .6), uv.getX(i) * .5); } rk.add(this.trayMat, gz, [0, hh / 2 - .68, s * (h + th) / 2]).add(this.trayMat, gx, [s * (w + th) / 2, hh / 2 - .68, 0]); } rk.add(this.trayMat, new THREE.BoxGeometry(w + th, .12, h + th), [0, -.62, 0]); this.rect = rk.build(); t.add(this.rect);
    const ck = new Kit(), R = this.R; ck.add(this.trayMat, lathe([[0, -.68], [R + .2, -.68], [R + .42, -.5], [R + .46, .4], [R + .38, .47], [R + .12, .47], [R + .02, .4], [R, -.56], [0, -.56]], 120)); this.circ = ck.build(); t.add(this.circ);
    const mk = round => { const s = new Sand(renderer, { w: round ? R * 2 : w, h: round ? R * 2 : h, res: round ? 100 : 100, spacing: .34, amp: .15, grainSize: 1.5, grainK: .34, seg: round ? [200, 200] : [260, 168], pattern: 3, round: round ? R : 0, indoor: true, color: '#f2efe8' }); s.u.flip.value = -1; t.add(s.mesh); return s; }; this.sandR = mk(false); this.sandC = mk(true);
    this.smokes = []; this.fill = 1; this.shape = 'rect'; this.set({ shape: 'rect', tray: '浅木', sand: '白' });
  }
  get sand() { return this.shape === 'rect' ? this.sandR : this.sandC; }
  // tray and sand take a preset name or any #rrggbb; a colour of one's own can be wood or lacquer
  set({ shape, tray, sand, finish }) { if (finish) { this.finish = finish; if (!tray && this.tray?.[0] === '#') tray = this.tray; } if (shape) { this.shape = shape; this.rect.visible = this.sandR.mesh.visible = shape === 'rect'; this.circ.visible = this.sandC.mesh.visible = shape === 'round'; } if (tray) { this.tray = tray; const own = tray[0] === '#', wood = own ? this.finish !== 'lacquer' : tray === '浅木', [c, r] = own ? [tray, wood ? .6 : .26] : TRAYS[tray], m = wood ? M.hinoki.map : null; this.trayMat.color.set(c); this.trayMat.roughness = r; if (this.trayMat.map !== m) { this.trayMat.map = m; this.trayMat.needsUpdate = true; } } if (sand) { this.sandCol = sand; for (const s of [this.sandR, this.sandC]) s.mat.color.set(SANDS[sand] || sand); } }
  bounds() { return this.shape === 'rect' ? { x0: -this.W / 2 + .5, x1: this.W / 2 - .5, z0: -this.H / 2 + .5, z1: this.H / 2 - .5 } : { round: this.R - .6 }; }
  syncSmoke(items) { for (const s of this.smokes) this.root.remove(s); this.smokes = items.filter(i => i.id === 'incense').map(i => { const w = wisp({ w: 2.6, h: 6.5, thin: 1, k: .8 }); w.position.set(i.x, 1.72 * i.s, i.z); this.root.add(w); return w; }); }
}
// Hand tools that follow the pointer
export function rakeTool(width, tines, big) { const g = new THREE.Group(), k = new Kit(), s = big ? 1 : 1; const hd = M.hinoki; k.add(hd, rbox(.08, .09, width * 1.06, .02), [0, .22, 0]); for (let i = 0; i < tines; i++) { const z = (i + .5) / tines * width - width / 2; k.add(hd, tube([[0, .2, z], [.03, .1, z], [-.02, -.02, z]], .022, 8, 7)); } const L = big ? 2.2 : 5.6; k.add(hd, new THREE.CylinderGeometry(.03, .036, L, 12), [Math.cos(.62) * L / 2, .24 + Math.sin(.62) * L / 2, 0], [0, 0, -(Math.PI / 2 - .62)]); g.add(k.build()); if (!big) toInterior(g); return g; }
export function stickTool(big) { const g = new THREE.Group(), k = new Kit(), L = big ? 1.8 : 4.6; k.add(M.bambooDry, new THREE.CylinderGeometry(.075, .02, L, 12), [Math.cos(.95) * L / 2, Math.sin(.95) * L / 2, 0], [0, 0, -(Math.PI / 2 - .95)]); g.add(k.build()); if (!big) toInterior(g); return g; }
export function boardTool(width, big) { const g = new THREE.Group(), k = new Kit(); k.add(M.hinoki, rbox(.07, .34, width, .02), [0, .17, 0], [0, 0, -.25]).add(M.hinoki, new THREE.CylinderGeometry(.035, .035, big ? 1.9 : 2.6, 12), [(big ? .75 : 1.05), big ? .85 : 1.1, 0], [0, 0, -.82]); g.add(k.build()); if (!big) toInterior(g); return g; }
