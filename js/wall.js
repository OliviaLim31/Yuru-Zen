// Finished calligraphy, mounted as hanging scrolls (kakejiku) on the study wall either side of the round window.
import * as THREE from 'three';
import { V, store } from './util.js';
import { interior } from './mats.js';
import { FL, HZ } from './house.js';

const WALL = HZ.w - .085, SLOTS = [-11.86, -9.24, -12.56, -8.56], ART = .5, MAX = SLOTS.length;
const std = o => interior(new THREE.MeshStandardMaterial(o));
const cloth = std({ color: '#55665a', roughness: .92 }), band = std({ color: '#b89b5e', roughness: .6, metalness: .25 }), wood = std({ color: '#2c211b', roughness: .45 }), knob = std({ color: '#e8dcc2', roughness: .35 }), cord = std({ color: '#8a6d3b', roughness: .8 });

export class Hangings {
  constructor(scene) { this.g = new THREE.Group(); scene.add(this.g); this.list = store.get('hung', []); this.meshes = []; this.build(); }
  build() { for (const m of this.meshes) { this.g.remove(m); m.traverse(o => { if (o.material?.map) o.material.map.dispose(); }); } this.meshes = this.list.map((h, i) => this.scroll(h, SLOTS[i])); }
  // where the newest one hangs, for turning one's head to it
  spot(i = this.last) { return V(WALL, FL + 1.38, SLOTS[i ?? 0]); }
  scroll(h, z) {
    const s = new THREE.Group(), r = h.w / h.h, W = Math.min(ART * r, .43), H = W / r, y0 = (.15 - .09) / 2, mx = .045, top = .15, bot = .09, TW = W + mx * 2, TH = H + top + bot;
    const add = (geo, m, x, y, zz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, zz); o.receiveShadow = true; o.castShadow = true; s.add(o); return o; };
    add(new THREE.BoxGeometry(TW, TH, .004), cloth, 0, 0); // the cloth it is mounted on
    for (const y of [1, -1]) add(new THREE.BoxGeometry(W + .02, .01, .005), band, 0, y0 + y * (H / 2 + .012), .001); // thin gold bands above and below
    const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const img = new Image(); img.onload = () => { tex.image = img; tex.needsUpdate = true; }; img.src = h.img;
    add(new THREE.PlaneGeometry(W, H), std({ map: tex, roughness: .95 }), 0, y0, .0035); // the writing itself
    add(new THREE.CylinderGeometry(.009, .009, TW + .01, 12).rotateZ(Math.PI / 2), wood, 0, TH / 2 + .004, .006); // top rod
    const roll = add(new THREE.CylinderGeometry(.014, .014, TW + .01, 16).rotateZ(Math.PI / 2), wood, 0, -TH / 2 - .006, .01); // weight at the bottom
    for (const x of [-1, 1]) add(new THREE.CylinderGeometry(.017, .015, .03, 16).rotateZ(Math.PI / 2), knob, x * (TW / 2 + .02), -TH / 2 - .006, .01);
    for (const x of [-1, 1]) { const dx = TW * .22, dy = .134, c = add(new THREE.CylinderGeometry(.0018, .0018, Math.hypot(dx, dy), 6), cord, x * dx / 2, TH / 2 + .006 + dy / 2, .004); c.rotation.z = x * Math.atan2(dx, dy); } // the cord to the nail
    add(new THREE.SphereGeometry(.007, 10, 8), wood, 0, TH / 2 + .14, .002);
    s.position.set(WALL, FL + 1.38 - y0, z); s.rotation.y = -Math.PI / 2; this.g.add(s); return s;
  }
  // returns the slot used, or -1 if it could not be kept
  add(h) { const L = this.list.slice(), i = L.length < MAX ? L.length : L.reduce((a, b, j) => b.at < L[a].at ? j : a, 0), out = L.length >= MAX; L[i] = { ...h, at: Date.now() }; if (!store.set('hung', L)) return -1; this.list = L; this.last = i; this.build(); return out ? i + MAX : i; }
}
