// The desk lamp beside the sand tray: click it, dim it, choose its light.
import * as THREE from 'three';
import { Kit, V, lathe, tube, damp, store } from './util.js';
import { M, interior, toInterior } from './mats.js';
import { DESK } from './desk.js';

export const GLOW = { warm: ['暖光', '#ffad62', '#ffbe80'], white: ['白光', '#ffeedb', '#fff4e6'], cool: ['冷光', '#a6c8ff', '#cfe1ff'] }; // name, light, shade

export class Lamp {
  constructor(scene, { shadow, onSwitch }) {
    this.v = { on: false, b: 60, c: 'warm', ...store.get('lamp', {}) }; this.level = 0; this.onSwitch = onSwitch; this.pull = 0;
    const g = this.g = new THREE.Group(); g.position.set(DESK.x - .42, DESK.y, DESK.z + .275); scene.add(g); const k = new Kit();
    k.add(M.black, lathe([[0, 0], [.056, 0], [.06, .004], [.058, .011], [.02, .016], [.009, .022], [0, .022]], 48)).add(M.hinoki, tube([[0, .015, 0], [-.012, .14, .012], [-.022, .28, .016], [-.008, .375, .0], [.035, .405, -.035], [.06, .392, -.058]], .0062, 48, 12)).add(M.bronze, new THREE.SphereGeometry(.0085, 16, 12), [.06, .39, -.058]);
    const S = this.head = V(.06, .325, -.058); // centre of the shade, leaning over the tray
    for (const [r, y] of [[.074, -.045], [.036, .05]]) k.add(M.black, new THREE.TorusGeometry(r, .0022, 8, 48), [S.x, S.y + y, S.z], [Math.PI / 2, 0, 0]); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.add(M.black, tube([[S.x + c * .036, S.y + .05, S.z + s * .036], [S.x + c * .06, S.y + .012, S.z + s * .06], [S.x + c * .074, S.y - .045, S.z + s * .074]], .0009, 8, 5)); } k.add(M.bronze, new THREE.CylinderGeometry(.0022, .0022, .03, 8), [S.x, S.y + .055, S.z]);
    g.add(toInterior(k.build()));
    this.skin = interior(new THREE.MeshStandardMaterial({ color: '#f3eadb', roughness: .9, side: THREE.DoubleSide, emissive: '#ffbe80', emissiveIntensity: 0 })); const shade = new THREE.Mesh(lathe([[.0735, -.045], [.0685, -.018], [.0595, .012], [.048, .034], [.0355, .05]], 60), this.skin); shade.position.copy(S); shade.castShadow = true; g.add(shade);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#000' }); const bulb = new THREE.Mesh(new THREE.SphereGeometry(.02, 20, 14), this.bulbMat); bulb.position.set(S.x, S.y - .012, S.z); g.add(bulb);
    const cord = this.cord = new THREE.Group(), ck = new Kit(); ck.add(M.bronze, new THREE.CylinderGeometry(.0008, .0008, .07, 5), [0, -.035, 0]).add(M.cloth, new THREE.SphereGeometry(.0052, 14, 10), [0, -.073, 0]); cord.add(toInterior(ck.build())); cord.position.set(S.x - .045, S.y - .03, S.z - .02); g.add(cord);
    const L = this.light = new THREE.SpotLight('#ffad62', 0, 4.5, 1.12, .85, 1.55); L.position.set(S.x, S.y - .04, S.z); L.target.position.set(S.x + .2, 0, S.z - .13); g.add(L, L.target); L.castShadow = shadow; if (shadow) { L.shadow.mapSize.set(1024, 1024); L.shadow.camera.near = .04; L.shadow.camera.far = 2.4; L.shadow.bias = -.0012; L.shadow.normalBias = .0012; L.shadow.radius = 3; L.shadow.autoUpdate = false; L.shadow.needsUpdate = true; }
    const o = g.position; this.hits = [new THREE.Box3(V(S.x - .085, S.y - .12, S.z - .085).add(o), V(S.x + .085, S.y + .09, S.z + .085).add(o)), new THREE.Box3(V(-.04, .08, -.03).add(o), V(.03, .42, .04).add(o)), new THREE.Box3(V(-.065, 0, -.065).add(o), V(.065, .05, .065).add(o))];
    this.card = document.getElementById('lamp'); this.bind(); this.draw();
  }
  hit(ray) { return this.hits.some(b => ray.ray.intersectsBox(b)); }
  get label() { return this.v.on ? '关灯' : '开灯'; }
  set(o) { Object.assign(this.v, o); store.set('lamp', this.v); this.draw(); }
  toggle(show = true) { this.set({ on: !this.v.on }); this.pull = 1; this.onSwitch(); if (show) this.open(); }
  open() { this.card.hidden = false; this.draw(); } close() { this.card.hidden = true; }
  bind() {
    this.card.innerHTML = `<div class="row"><button id="l-on"></button>${Object.entries(GLOW).map(([k, q]) => `<button data-c="${k}" aria-pressed="false"><span class="swatch" style="background:${q[1]}"></span>${q[0]}</button>`).join('')}</div><label class="slide" for="l-b"><span>亮度</span><input id="l-b" type="range" min="5" max="100" step="1"><output for="l-b"></output></label>`;
    this.card.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'l-on') this.toggle(); else this.set({ c: b.dataset.c, on: true }); }); this.card.addEventListener('input', e => this.set({ b: +e.target.value, on: true })); this.card.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
  }
  draw() { const { on, b, c } = this.v, q = i => this.card.querySelector(i); q('#l-on').textContent = this.label; q('#l-on').className = on ? '' : 'go'; for (const x of this.card.querySelectorAll('[data-c]')) x.setAttribute('aria-pressed', x.dataset.c === c); const r = q('#l-b'); r.value = b; r.style.setProperty('--f', (b - 5) / 95 * 100 + '%'); r.nextElementSibling.textContent = b; }
  tick(dt, near, cam) {
    const { on, b, c } = this.v, t = on ? Math.pow(b / 100, 1.5) : 0; this.level = damp(this.level, t, on ? 9 : 13, dt); if (this.level < .0008 && !on) this.level = 0; const k = 1 - Math.exp(-7 * dt), tint = (this._t ||= new THREE.Color()); this.light.color.lerp(tint.set(GLOW[c][1]), k); this.skin.emissive.lerp(tint.set(GLOW[c][2]), k);
    this.light.intensity = this.level * 2.1; this.skin.emissiveIntensity = this.level * 2.3; this.bulbMat.color.copy(this.light.color).multiplyScalar(this.level ? .6 + this.level * 9 : .12); if (this.light.castShadow && near && this.level) this.light.shadow.needsUpdate = true;
    this.pull = damp(this.pull, 0, 9, dt); this.cord.position.y = this.head.y - .03 - .014 * this.pull;
    if (!this.card.hidden) { const p = this.g.localToWorld(this.head.clone()).project(cam), w = this.card.offsetWidth, h = this.card.offsetHeight, x = (p.x * .5 + .5) * innerWidth, y = (.5 - p.y * .5) * innerHeight, small = innerWidth < 560, off = y < 40; /* looking down at the tray the shade is out of sight: rest in the corner */ const left = small ? (innerWidth - w) / 2 : off ? innerWidth - w - 20 : x - 60 - w > 10 ? x - 60 - w : Math.min(innerWidth - w - 10, x + 60); this.card.style.left = left + 'px'; this.card.style.top = Math.min(innerHeight - h - 150, small ? Math.max(100, off ? 100 : y + 60) : Math.max(84, y - h / 2)) + 'px'; }
  }
}
