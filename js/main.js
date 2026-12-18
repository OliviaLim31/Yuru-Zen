// Boot, camera, modes and interface.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, damp, smooth, ease, store, canvas, rng } from './util.js';
import { Gfx } from './gfx.js';
import { initMats, M, U, T, interior, toInterior } from './mats.js';
import { Sky } from './sky.js';
import { Sand, TOOL } from './sand.js';
import { buildGarden, groundY, sdPond, POND_GLSL, POND_RINGS, ISLAND_RINGS } from './garden.js';
import { buildHouse, FL, HZ } from './house.js';
import { Placer, CAT, GARDEN, TRAY } from './editor.js';
import { cat, offering, ikebana } from './props.js';
import { Tea } from './tea.js';
import { Desk, DESK, SANDS, TRAYS, rakeTool, stickTool, boardTool } from './desk.js';
import { Fan, ARTS } from './fan.js';
import { Audio } from './audio.js';
import { Polaroid } from './polaroid.js';
import { Settings } from './settings.js';
import { isHex, paletteHtml, bindPalette } from './palette.js';
import { whatIs, standAt } from './wander.js';
import { Lamp } from './lamp.js';
import { Lots, Cookie } from './fortune.js';

const $ = i => document.getElementById(i), cv = $('view'), TEST = location.search.includes('test');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, phone = matchMedia('(pointer:coarse)').matches;
const audio = new Audio();
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => audio.start(), { capture: true });
audio.start(); // plays straight away where the browser allows it; otherwise on the first touch or key

// ---------- gate: a sunlit garden beside a dark shoji, maple leaves coming down ----------
const gate = { go: false, done: false, idle: true, send: null }, FALL = [0, .4, 1, 1.8];
{ const c = $('leaves'); const dim = () => ({ w: innerWidth, h: innerHeight, d: Math.min(2, devicePixelRatio || 1), x: $('scene').offsetLeft, n: FALL[store.get('settings', {}).fall ?? 2] });
  if (!calm) { try { const w = new Worker('js/leaves.js'), o = c.transferControlToOffscreen(); w.postMessage({ cv: o, ...dim() }, [o]); gate.send = m => w.postMessage(m); } catch { if (c.getContext) { try { const f = fallLeaves(c); f.size(dim()); f.start(); gate.send = m => m.stop ? f.stop() : m.go ? f.start() : f.size(m); } catch { } } } }
  addEventListener('resize', () => { if (!gate.done) gate.send?.(dim()); });
  const F = $('gfull'); if (!document.documentElement.requestFullscreen) F.hidden = true; F.onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => { F.hidden = true; }); }; }
const setMute = m => { audio.mute(m); store.set('mute', m); for (const i of ['gsnd', 'snd']) $(i).setAttribute('aria-pressed', !m); }; $('gsnd').onclick = $('snd').onclick = () => setMute(audio.on); if (store.get('mute')) setMute(true);
const step = async (p, t) => { $('enter').style.setProperty('--p', p); $('pct').textContent = Math.round(p * 100) + '%'; if (t) $('load').textContent = t; await new Promise(r => TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))); };

// ---------- world ----------
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44, 1, .05, 420); let gfx, sky, garden, house, sand, gEdit, dEdit, desk, lamp, lots, cookie, tea, fan, photo, lamps = [], hour = store.get('hour', 9.4), hourWant = hour;
let mode = 'view', place = 'garden', viewName = '', thumbs = {}, tools = {}, ready = false, simT = 0, frame = 0;

// ---------- settings ----------
const opts = new Settings($('opts'), option); audio.apply(opts.v);
function quality() { if (!gfx) return; const q = opts.v.q, lo = phone || (navigator.hardwareConcurrency || 8) < 4, d = devicePixelRatio || 1, [n, sc, sh] = { low: [0, Math.min(.85, d), 1024], mid: [1, Math.min(1.1, d), 2048], high: [2, Math.min(1.75, d), 4096], auto: lo ? [1, Math.min(1.25, d), 2048] : [2, Math.min(1.5, d), 4096] }[q]; gfx.setQuality(n, TEST ? 1 : sc); if (sky) { sky.sun.shadow.mapSize.set(sh, sh); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; gfx.renderer.shadowMap.needsUpdate = true; } seen = 0; slow = 0; }
function option(k, v, all) {
  if (['tune', 'master', 'music', 'amb', 'fx', 'water', 'birds', 'rain', 'fire', 'knock', 'wind'].includes(k)) { audio.apply({ [k]: v }); if (!all && !audio.on && v) setMute(false); if (k === 'fx' && !all) { clearTimeout(option.t); option.t = setTimeout(() => audio.sfx('wood'), 120); } }
  else if (k === 'fall') { gate.send?.({ w: innerWidth, h: innerHeight, d: Math.min(2, devicePixelRatio || 1), x: $('scene').offsetLeft, n: FALL[v] }); petalCount(); } else if (k === 'q') quality();
  else if (k === 'day' || k === 'flow') clock();
}
const petalCount = () => { if (garden) { const p = garden.petals; p.mesh.count = Math.min(p.n, Math.round(p.n / 1.45 * [0, .35, 1, 1.45][opts.v.fall])); } };
const openOpts = () => { const c = $('opts').classList; c.toggle('first', gate.idle); c.toggle('live', !gate.idle); opts.open(); }; $('gset').onclick = $('set').onclick = openOpts;

async function build() {
  await step(.04); const fonts = Promise.race([Promise.allSettled([document.fonts.load('60px "Yuji Syuku"', '和敬清寂静観自得ゆる禅'), document.fonts.load('40px "Long Cang"', '庭前樱下')]), new Promise(r => setTimeout(r, 3500))]);
  gfx = new Gfx(cv); const lo = phone || (navigator.hardwareConcurrency || 8) < 4; quality(); await step(.1, '正在磨石'); initMats(); await step(.2, '正在铺砂'); sky = new Sky(gfx.renderer, scene); quality(); sky.setShadowBox(V(0, 0, .5), 17); sky.set(hour, true);
  sand = new Sand(gfx.renderer, { w: 24.8, h: 21.2, res: 82, spacing: .2, amp: .05, grainSize: .42, grainK: .42, cut: POND_GLSL, color: '#e6e1d6' }); sand.mesh.position.z = 2.8; sand.mesh.position.y = 0; scene.add(sand.mesh); sand.u.org.value.set(0, 2.8); sand.mat.color.copy(groundTo);
  await step(.28, '正在引水'); const it = buildGarden(scene, !lo); let r, p = .3; while (!(r = it.next()).done) await step(p += .05); garden = r.value; petalCount();
  await step(.56, '正在立柱'); await fonts; house = buildHouse('"Yuji Syuku","Noto Serif JP","Noto Serif CJK JP",serif'); scene.add(house.group);
  await step(.66, '正在种树'); const g = new THREE.Group(); scene.add(g);
  const off = 2.8, cyc = list => list.map(c => [c[0], c[1] - off, c[2], c[3]]);
  gEdit = new Placer({ key: 'garden', root: g, sand: sandProxy(sand, off), bounds: { x0: -11.2, x1: 11.2, z0: -5.6, z1: 11.8 }, groundY: (x, z) => sdPond(x, z) < -.1 ? -.28 : groundY(x, z) - .015, staticRings: cyc([...POND_RINGS, ...ISLAND_RINGS]), defaults: GARDEN }); gEdit.zoff = off;
  for (let i = 0; i < GARDEN.length; i += 4) { for (const q of GARDEN.slice(i, i + 4)) CAT[q.id].make(q.v); await step(.66 + .12 * i / GARDEN.length); }
  gEdit.restore(); const of = offering(); of.position.set(9.15, groundY(9.15, -1.7) - .02, -1.72); of.rotation.y = -.95; scene.add(of); const kitty = cat(); kitty.position.set(-1.0, FL, -6.6); kitty.rotation.y = -2.3; for (const q of [-1, 1]) { const ik = toInterior(ikebana()); ik.position.set(q * 5.25, FL + .12, -13.0); ik.scale.setScalar(1.25); ik.rotation.y = q * .3; scene.add(ik); } scene.add(kitty); kitty.scale.setScalar(.9); garden.cat = kitty;
  await step(.8, '正在温茶'); tea = new Tea(scene, ctx); await step(.85); desk = new Desk(scene, gfx.renderer); lamp = new Lamp(scene, { shadow: !lo, onSwitch: () => audio.sfx('click') }); const cfg = store.get('trayset'); if (cfg) desk.set(cfg); lampRoom(); lamp.onMove = () => { audio.sfx('wood'); gfx.renderer.shadowMap.needsUpdate = true; };
  dEdit = new Placer({ key: 'tray', root: desk.root, sand: desk.sand, bounds: desk.bounds(), indoor: true, defaults: TRAY }); if (dEdit.restore() && !store.get('xmas') && !dEdit.items.some(i => i.id === 'xmas')) dEdit.tuck('xmas', 1.9, -2.7); store.set('xmas', 1); /* a tree for the season, added once to trays made before it */ dEdit.onChange = () => desk.syncSmoke(dEdit.items); desk.syncSmoke(dEdit.items);
  gEdit.onLand = dEdit.onLand = () => audio.sfx('stone'); gEdit.onSelect = dEdit.onSelect = () => knobs(); gEdit.onChange = petalSrc; petalSrc();
  lots = new Lots(scene, ctx); await step(.89); cookie = new Cookie(scene, ctx);
  fan = new Fan(scene, garden, ctx); garden.onKnock = () => audio.sfx('knock');
  tools = { g: { 0: rakeTool(.8, 4, 1), 1: stickTool(1), 2: boardTool(1.1, 1) }, d: { 0: rakeTool(1.7, 5), 1: stickTool(), 2: boardTool(1.9) } }; tools.g.b = rakeTool(1.4, 7, 1); for (const k in tools.g) scene.add(tools.g[k]); for (const k in tools.d) desk.root.add(tools.d[k]); hideTools();
  // warm lights
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffa352', 0, 9.5, 1.5); scene.add(l); lamps.push({ l, k: 13, item: true }); } for (const x of [-3.6, 3.6]) { const l = new THREE.PointLight('#ffae5c', 0, 10, 1.5); l.position.set(x, 2.35, -5.9); scene.add(l); lamps.push({ l, k: 11 }); } for (const x of [-3.6, 3.6]) { const l = new THREE.PointLight('#ffcf9c', 0, 8.5, 1.4); l.position.set(x, FL + 2.1, -10.4); scene.add(l); lamps.push({ l, k: 4.4, room: x < 0 ? 'tea' : 'study', base: .35 }); } { const l = new THREE.PointLight('#ff9a4a', 0, 5, 1.6); l.position.set(7.7, 1.9, 6.7); scene.add(l); lamps.push({ l, k: 10 }); } { const l = new THREE.PointLight('#ffa04c', 0, 9, 1.5); l.position.set(-7.9, .55, 2.7); scene.add(l); lamps.push({ l, k: 10 }); } { const l = new THREE.PointLight('#ffd3a0', 0, 4.6, 1.5); l.position.set(8.5, 1.9, -1.05); scene.add(l); lamps.push({ l, k: 7, base: .62 }); }
  await step(.92, '正在点灯'); resize(); makeThumbs(); await step(.96);
  camera.position.set(1.5, 7.5, .3); go('front', { cut: true }); gfx.renderer.shadowMap.needsUpdate = true; if (!TEST) { const q = gfx.renderer; await q.compileAsync?.(scene, camera).catch(() => { }); } gfx.render(scene, camera, 0); await step(1, '步入庭院'); for (const k of ['garden', 'door']) pic[k] = await fetch(`img/${k}.jpg`).then(r => r.blob()).then(createImageBitmap).catch(() => null); $('enter').disabled = false; ready = true; photo = new Polaroid();
  const w = canvas(128, 256, c => c.drawImage(T.wood.image, 0, 0, 256, 512, 0, 0, 128, 256)), tint = w.getContext('2d'); tint.globalCompositeOperation = 'multiply'; tint.fillStyle = '#e4bd88'; tint.fillRect(0, 0, 128, 256); document.documentElement.style.setProperty('--woodimg', `url(${w.toDataURL('image/jpeg', .85)})`); const w2 = canvas(512, 512, c => { for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.setTransform(x, 0, 0, y, x < 0 ? 512 : 0, y < 0 ? 512 : 0); c.drawImage(T.wood.image, 0, 0, 512, 1024, 0, 0, 256.5, 512); } c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#d2a872'; c.fillRect(0, 0, 512, 512); }); document.documentElement.style.setProperty('--woodimg2', `url(${w2.toDataURL('image/jpeg', .8)})`);
  const ws = canvas(300, 120, (c, W, H) => { const r = rng(6); for (let i = 0; i < 130; i++) { c.strokeStyle = `rgba(${r() > .5 ? '150,130,95' : '255,255,255'},${r() * .28})`; c.lineWidth = r() * 1.1 + .3; c.beginPath(); const x = r() * W, y = r() * H, a = r() * 6; c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 12 + r() * 8, y + Math.sin(a) * 12, x + Math.cos(a + .5) * 26, y + Math.sin(a + .5) * 26); c.stroke(); } }); document.documentElement.style.setProperty('--washiimg', `url(${ws.toDataURL()})`);
}
function lampRoom() { lamp.half = desk.shape === 'rect' ? [.301, .2] : [.246, .246]; lamp.place(lamp.v.x, lamp.v.z); }
// the garden sand plane is centred at z=2.8; this view lets the editor use world coordinates
function sandProxy(s, o) { return { get spacing() { return s.spacing; }, get strokes() { return s.strokes; }, set strokes(v) { s.strokes = v; }, get pattern() { return s.pattern; }, set pattern(v) { s.pattern = v; }, redraw: () => s.redraw(), setCircles: l => s.setCircles(l.map((c, i) => i < POND_RINGS.length + ISLAND_RINGS.length ? c : [c[0], c[1] - o, c[2], c[3]])), begin: (t, w, x, z, sp) => s.begin(t, w, x, z - o, sp), move: (x, z) => s.move(x, z - o), end: () => s.end(), clear: () => s.clear() }; }
function petalSrc() { const s = gEdit.items.filter(i => i.id === 'sakura').map(i => [i.x, i.z, 1.9 * i.s]); garden.petals.src = s.length ? s : [[0, 0, 9]]; const L = gEdit.items.filter(i => CAT[i.id].light).slice(0, 4); lamps.filter(l => l.item).forEach((l, i) => { const q = L[i]; l.on = !!q; if (q) l.l.position.set(q.x, groundY(q.x, q.z) + CAT[q.id].light * q.s + .12, q.z); }); }

function makeThumbs() { const r = gfx.renderer, s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, .1, 60), l = new THREE.DirectionalLight('#fff3e0', 3.6); l.position.set(3, 6, 4); s.add(l); s.environment = scene.environment; s.environmentIntensity = .95; const sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setPixelRatio(1); r.setSize(200, 200, false); r.toneMapping = THREE.NeutralToneMapping; r.setClearColor(0, 0);
  for (const k in CAT) { const o = CAT[k].make(0); o.traverse(m => { if (m.material?.isShaderMaterial) m.visible = false; }); s.add(o); const b = new THREE.Box3(); o.traverse(m => { if (!m.visible) return; if (m.isInstancedMesh) { m.computeBoundingBox(); b.union(m.boundingBox.clone()); } else if (m.isMesh) { m.geometry.computeBoundingBox(); m.updateWorldMatrix(true, false); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); } }); const ce = b.getCenter(V()), R = b.getSize(V()).length() / 2 * .86; c.position.copy(ce).add(V(.55, .42, 1).normalize().multiplyScalar(R / Math.sin(13 * Math.PI / 180))); c.lookAt(ce); r.setRenderTarget(null); r.clear(); r.render(s, c); thumbs[k] = canvas(120, 120, g => { g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, 120, 120); }).toDataURL(); s.remove(o); }
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = sh; gfx.resize(innerWidth, innerHeight); }

// ---------- camera ----------
const SPOT = {
  front: { n: '庭前', z: 'garden', p: [2.4, 2.3, 11.3], l: [-.7, 1.25, -2.5], f: 46, yaw: 1.05, pit: [-.1, .55], zoom: [.35, 1.12], pan: 1 },
  pond: { n: '池畔', z: 'garden', p: [-3.1, 1.75, 5.4], l: [-7.7, .55, .6], f: 46, yaw: 1.3, pit: [-.12, .6], zoom: [.5, 1.35], pan: 1 },
  sign: { z: 'garden', p: [7.75, 1.42, -.1], l: [10.0, 1.36, -2.35], f: 42, yaw: .3, pit: [-.08, .15], zoom: [1, 1] },
  cookie: { z: 'tea', p: [-3.4, FL + .72, -10.35], l: [-3.35, FL + .42, -8.6], f: 44, yaw: .3, pit: [-.1, .2], zoom: [1, 1] },
  buddha: { n: '佛前', z: 'garden', p: [7.35, 1.4, .35], l: [10.0, 1.28, -2.35], f: 42, yaw: .8, pit: [-.12, .4], zoom: [.5, 1.3], pan: 1 },
  deck: { n: '缘侧', z: 'garden', p: [-2.75, FL + .86, -7.2], l: [2.3, .66, -2.2], f: 56, yaw: .9, pit: [-.12, .35], zoom: [.9, 1.06], turn: 1 },
  air: { n: '箱庭', z: 'garden', p: [13.5, 17.5, 20.5], l: [-.3, -.4, -1.2], f: 34, yaw: 6, pit: [-.45, .55], zoom: [.5, 1.15] },
  rake: { z: 'garden', p: [1.4, 3.5, 9.4], l: [.2, 0, 3.5], f: 46, yaw: 1.2, pit: [-.35, .7], zoom: [.5, 1.6], pan: 1 },
  build: { z: 'garden', p: [3.2, 8.2, 13.2], l: [.1, 0, 1.6], f: 46, yaw: 6, pit: [-.4, .6], zoom: [.4, 1.4], pan: 1 },
  sit: { z: 'garden', p: [-1.6, FL + .95, -6.95], l: [1.3, .85, .4], f: 46, yaw: .5, pit: [-.1, .2], zoom: [1, 1], turn: 1 },
  fan: { z: 'fan', p: [4.2, 1.55, 8.5], l: [8.4, 1.75, 3.9], f: 48, yaw: .7, pit: [-.15, .3], zoom: [.9, 1.05] },
  toss: { z: 'fan', p: [3.45, 1.42, 8.1], l: [5.35, .62, 5.75], f: 46, yaw: .15, pit: [-.05, .1], zoom: [1, 1] },
  tea: { n: '茶席', z: 'tea', p: [-3.35, FL + 1.1, -11.5], l: [-3.6, FL + .5, -8.5], f: 50, yaw: .75, pit: [-.15, .35], zoom: [.7, 1.02] },
  toko: { n: '床之间', z: 'tea', p: [-2.2, FL + 1.05, -9.0], l: [-5.4, FL + 1.02, -12.7], f: 50, yaw: .55, pit: [-.12, .2], zoom: [.75, 1.08] },
  make: { z: 'tea', p: [-3.6, FL + .50, -10.06], l: [-3.6, FL + .19, -9.12], f: 46, yaw: .6, pit: [-.22, .55], zoom: [.72, 1.1] },
  study: { n: '窗边', z: 'study', p: [3.2, FL + 1.18, -10.9], l: [3.6, FL + .48, -8.4], f: 48, yaw: .75, pit: [-.18, .35], zoom: [.6, 1.02] },
  shelf: { n: '书斋', z: 'study', p: [5.6, FL + 1.15, -8.9], l: [3.3, FL + 1.0, -13.0], f: 50, yaw: .55, pit: [-.12, .2], zoom: [.75, 1.06] },
  tray: { z: 'study', p: [DESK.x, DESK.y + .50, DESK.z - .60], l: [DESK.x, DESK.y + .01, DESK.z + .005], f: 42, yaw: 3, pit: [-.38, .62], zoom: [.45, 1.35], small: 1 },
};
const cam = { s: null, key: '', yaw: 0, pit: 0, zoom: 1, ty: 0, tp: 0, tz: 1, pan: V(), tpan: V(), look: V(0, 1, 0), fly: null, f: 44 };
const DOOR = { tea: [[-3.6, 1.95, -3.7], [-3.6, 1.95, -7.6]], study: [[3.6, 1.95, -3.7], [3.6, 1.95, -7.6]] };
function pose(s, out) { // camera position and look point for a spot with the viewer's own turn and zoom
  const P = V(...s.p), L = V(...s.l), d = s.turn ? L.clone().sub(P) : P.clone().sub(L), R = d.length(), y0 = Math.atan2(d.x, d.z), p0 = Math.asin(d.y / R), y = y0 + cam.yaw * (s.turn ? 1 : 1), p = clamp(p0 + cam.pit * (s.turn ? -1 : 1), s.turn ? -1.2 : .02, 1.5), r = R * cam.zoom; const v = V(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); const a = aspectPull(s);
  if (s.turn) { out.p = P.add(cam.pan); out.l = P.clone().addScaledVector(v, R); } else { out.l = L.add(cam.pan); out.p = out.l.clone().addScaledVector(v, r * a); } return out;
}
const aspectPull = s => camera.aspect >= 1 ? 1 : s.small ? lerp(1, 1.45, clamp((1 - camera.aspect) / .5)) : s.z === 'tea' || s.z === 'study' ? 1 : lerp(1, 1.12, 1 - camera.aspect);
const vfov = f => camera.aspect >= 1.25 ? f : Math.min(72, Math.atan(Math.tan(f * Math.PI / 360) * Math.pow(1.25 / camera.aspect, .55)) * 360 / Math.PI);
function go(key, { cut = false, intro = false, after } = {}) { lamp.close();
  const s = SPOT[key], from = cam.s; const z0 = key === 'free' ? (Math.abs(camera.position.x) < HZ.w && camera.position.z < HZ.front ? (camera.position.x < 0 ? 'tea' : 'study') : 'garden') : from ? from.z : 'garden', z1 = s.z; const zone = z => z === 'fan' ? 'garden' : z; const P = [camera.position.clone()], L = [cam.look.clone()];
  if (L[0].distanceTo(P[0]) > 7) L[0].sub(P[0]).setLength(5).add(P[0]);
  cam.s = s; cam.key = key; cam.yaw = cam.pit = cam.ty = cam.tp = 0; cam.zoom = cam.tz = 1; cam.pan.set(0, 0, 0); cam.tpan.set(0, 0, 0); const e = pose(s, {});
  const a = zone(z0), b = zone(z1); const ad = (p, l) => { P.push(V(...p)); L.push(V(...l)); };
  if (a !== b && !cut) {
    if (a === 'garden') { const D = DOOR[b], sx = D[0][0]; if (P[0].z > -5.6) ad(D[0], [sx, 1.55, -11]); ad(D[1], [sx + (b === 'tea' ? -.5 : .5), 1.4, -12.5]); ad([sx + (b === 'tea' ? 1.1 : -1.1), FL + 1.35, -10.2], b === 'tea' ? [-6.4, 1.5, -11.2] : [6.4, 1.5, -11.2]); }
    else if (b === 'garden') { const D = DOOR[a], sx = D[0][0]; ad([sx + (a === 'tea' ? 1.0 : -1.0), FL + 1.3, -9.4], [sx, 1.4, -4]); ad(D[1], [sx * .6, 1.3, 0]); if (e.p.z > -5.6) ad([sx * .9, 1.9, -3.6], [e.l.x * .6, 1.2, e.l.z * .5 + 1.5]); }
    else { const q = a === 'tea' ? -1 : 1; ad([q * 1.7, FL + 1.35, -10.75], [-q * 3, 1.5, -10.7]); ad([-q * .6, FL + 1.35, -10.7], [-q * 5, 1.4, -10.8]); ad([-q * 2.2, FL + 1.35, -11.2], [-q * 5.4, 1.2, -9.6]); }
  } else if (!cut && P[0].distanceTo(e.p) > 5 && key !== 'air' && cam.prev !== 'air') { const m = P[0].clone().lerp(e.p, .5); m.y += .5; const A = P[0], D = e.p.clone().sub(A).setY(0), len = D.length(); D.divideScalar(len); const side = V(-D.z, 0, D.x); let by = null; for (const i of gEdit.items) { const c = CAT[i.id]; if (c.h * i.s < 1) continue; const rx = i.x - A.x, rz = i.z - A.z, al = rx * D.x + rz * D.z, off = rx * side.x + rz * side.z; if (al > 1 && al < len - 1 && Math.abs(off) < c.r * i.s + .6 && (!by || Math.abs(off) < Math.abs(by.off))) by = { al, off, r: c.r * i.s }; } if (by) { m.copy(A).addScaledVector(D, by.al).addScaledVector(side, by.off - Math.sign(by.off || 1) * (by.r + 1.5)); m.y = lerp(A.y, e.p.y, by.al / len) + .35; } else m.x = clamp(m.x, -5, 6); P.push(m); L.push(L[0].clone().lerp(e.l, .5)); }
  P.push(e.p); L.push(e.l); cam.prev = key;
  if (cut) { cam.fly = null; camera.position.copy(e.p); cam.look.copy(e.l); cam.f = s.f; } else { let len = 0; for (let i = 1; i < P.length; i++) len += P[i].distanceTo(P[i - 1]); cam.fly = { P: P.length > 2 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : null, L: L.length > 2 ? new THREE.CatmullRomCurve3(L, false, 'centripetal') : null, a: [P[0], L[0]], t: 0, d: intro ? 5 : clamp(1.2 + len * .24, 1.5, 5.6), f0: cam.f, after, cut: calm ? { p: e.p, l: e.l } : null }; }
  const inside = z1 === 'tea' || z1 === 'study'; place = z1; shadowFor(key); if (a !== b && !cut) { audio.sfx('shoji'); setTimeout(() => audio.ready && audio.sfx('shoji'), 900); } return inside;
}
function shadowFor(k) { const s = SPOT[k]; if (k === 'tray') sky.setShadowBox(V(DESK.x, DESK.y, DESK.z), .62); else if (k === 'make') sky.setShadowBox(V(-3.6, FL, -9.2), 1.1); else if (s.z === 'tea' || s.z === 'study') sky.setShadowBox(V(s.z === 'tea' ? -3.6 : 3.6, 1, -7), 8.5); else sky.setShadowBox(V(0, 0, .5), 17); if (cam.fly) { const to = { ...sky.box, c: sky.box.c.clone() }; if (s.small || k === 'make') { sky.setShadowBox(V(0, 0, .5), 17); cam.fly.shadow = () => { sky.setShadowBox(to.c, to.r); gfx.renderer.shadowMap.needsUpdate = true; }; } } gfx.renderer.shadowMap.needsUpdate = true; }
// The way in: from the right-hand corner with the whole garden in view, past the pond, the cherry tree and the maple, round to the middle
const TOUR = [ // where we are, what we look at
  [[6.4, 5.4, 11.7], [-6.2, .2, 1.0]], [[2.4, 3.5, 8.6], [-7.4, .3, 1.6]], [[-2.2, 2.4, 5.2], [-8.6, .8, 3.6]], [[-3.3, 2.1, 3.6], [-10.6, 2.9, 7.3]],
  [[-3.5, 2.0, 2.4], [-10.2, 1.8, 1.2]], [[-3.0, 2.0, 2.2], [-10.2, 2.7, -4.6]], [[-.6, 2.2, 6.2], [-4.6, 1.9, -4.6]], [[2.4, 2.3, 11.3], [-.7, 1.25, -2.5]],
];
const glide = t => { const a = .1, b = .2, k = 1 - a / 2 - b / 2; return (t < a ? t * t / (2 * a) : t < 1 - b ? t - a / 2 : k - (1 - t) * (1 - t) / (2 * b)) / k; };
function tour(after) { go('front', { cut: true }); const V3 = i => TOUR.map(k => V(...k[i])); const P = V3(0), L = V3(1), e = pose(SPOT.front, {}); P[P.length - 1].copy(e.p); L[L.length - 1].copy(e.l); camera.position.copy(P[0]); cam.look.copy(L[0]); cam.f = 54; cam.fly = { tour: true, P: new THREE.CatmullRomCurve3(P, false, 'centripetal'), L: new THREE.CatmullRomCurve3(L, false, 'centripetal'), a: [P[0], L[0]], t: 0, d: 17, f0: 54, after: () => { $('skip').hidden = true; after(); } }; }
function skipTour() { const F = cam.fly; if (!F?.tour || !gate.done) return false; go('front', { after: F.after }); $('skip').hidden = true; return true; }
function moveCam(dt, t) {
  const s = cam.s; cam.yaw = damp(cam.yaw, cam.ty, 7, dt); cam.pit = damp(cam.pit, cam.tp, 7, dt); cam.zoom = damp(cam.zoom, cam.tz, 6, dt); cam.pan.lerp(cam.tpan, 1 - Math.exp(-6 * dt)); const e = pose(s, {});
  if (cam.fly) { const F = cam.fly; F.t += dt / F.d; if (F.cut) { gfx.fade = F.t < .5 ? F.t * 2 : (1 - F.t) * 2; if (F.t >= .5) { camera.position.copy(F.cut.p); cam.look.copy(F.cut.l); cam.f = s.f; } } else { const u = F.tour ? glide(clamp(F.t)) : ease(clamp(F.t)); const p = F.P ? F.P.getPoint(u) : F.a[0].clone().lerp(e.p, u), l = F.L ? F.L.getPoint(F.tour ? u : clamp(u * 1.04)) : F.a[1].clone().lerp(e.l, u); camera.position.copy(p); cam.look.copy(l); cam.f = lerp(F.f0, s.f, u); } if (F.t >= 1) { gfx.fade = 0; cam.fly = null; F.shadow?.(); F.after?.(); } }
  else { const b = s.small || cam.key === 'make' ? .12 : 1; camera.position.copy(e.p).add(V(Math.sin(t * .23) * .03 * b, Math.sin(t * .31) * .018 * b, 0)); cam.look.copy(e.l); cam.f = s.f; }
  camera.fov = vfov(cam.f); camera.lookAt(cam.look); const want = ['tray', 'tea', 'build', 'rake'].includes(mode) ? $('foot').offsetHeight * .46 : 0; cam.sh = damp(cam.sh || 0, want, 3, dt); if (cam.sh > .5) camera.setViewOffset(innerWidth, innerHeight, 0, cam.sh, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  gfx.aoRadius = s.small ? .12 : cam.key === 'make' ? .16 : .55;
}

// ---------- frame ----------
const ctx = { slip: (h, b, t) => slip(h, b, t), held: () => hold.on === 'hand', audio, camera, refresh: () => panel(), onThrow: r => { verse(r[0], r[1]); if (r[2]) { fan.score = (fan.score || 0) + r[2]; panel(); } } };
function doors(dt) { for (const d of house.doors) { const c = camera.position, near = Math.hypot(c.x - d.c.x, c.z - d.c.z); let w = d.id === 'fusuma' ? (near < 3.1 && c.z < -7.8 && cam.fly ? 1 : 0) : d.id === 'tea' ? .42 : .28; if (d.id !== 'fusuma' && (place === d.id || near < 4.4 && cam.fly)) w = 1; if (cam.key === 'deck' || cam.key === 'sit') w = Math.max(w, d.id === 'fusuma' ? 0 : .6); d.open = damp(d.open, w, 2.6, dt); for (const [o, ax, b, off] of d.parts) o.position[ax] = b + off * smooth(0, 1, d.open); } }
function light(dt) { const n = U.uNight.value; for (const q of lamps) { const on = q.item && !q.on ? 0 : 1; q.l.intensity = (q.room === 'study' ? 1 - .7 * Math.min(1, lamp.level * 1.6) : 1) * on * q.k * Math.max(q.base || 0, n) * (1 + Math.sin(simT * 7 + q.k) * .02); q.l.visible = q.l.intensity > .01 || !!q.base; } const s = sky.s, ins = place === 'tea' || place === 'study'; const tgt = s.exposure * (ins ? lerp(1.18, 1.05, n) : 1); gfx.exposure = damp(gfx.exposure || 1, tgt, 2, dt); gfx.mist = damp(gfx.mist, s.mist * (ins ? .5 : 1), 2, dt); gfx.mistCol.copy(s.mistCol); gfx.warm = s.warm; gfx.fogD = .0028; gfx.sat = 1.03; if (garden.umb) garden.umb.userData.skin.emissiveIntensity = .1 + n * .35; }
function update(dt) {
  simT += dt; U.uTime.value = simT; frame++; if (opts.v.flow && !hold.dial) hourWant += dt * .4 / opts.v.day; let dh = hourWant - hour; if (Math.abs(dh) > .0005) { hour += clamp(dh * (hold.dial ? 2 : 1.4), -2.4, 2.4) * dt; /* the light follows the hands at its own calm pace */ sky.set(hour); gfx.renderer.shadowMap.needsUpdate = true; dial(); }
  moveCam(dt, simT); doors(dt); for (const f of garden.tick) f(simT, dt); if (gEdit.tick(dt) | dEdit.tick(dt)) gfx.renderer.shadowMap.needsUpdate = true; sand.mat.color.lerp(groundTo, 1 - Math.exp(-2.6 * dt)); desk.fill = Math.min(1, desk.fill + dt * .5); desk.sand.u.fill.value = desk.fill; tea.tick(simT, dt, mode === 'tea'); fan.tick(simT, dt, camera); lots.tick(simT, dt, camera); cookie.tick(simT, dt, camera); lamp.tick(dt, place === 'study' || camera.position.z < -4, camera); light(dt); sky.tick(camera);
  garden.reflect = (place === 'garden' || place === 'fan') && camera.position.z > -7 && gfx.quality > 0; if (frame % (gfx.quality > 1 ? 3 : 8) === 0 || cam.fly && frame % 2 === 0) gfx.renderer.shadowMap.needsUpdate = true; walk(dt);
  if (frame % 12 === 0) { const c = camera.position, w = clamp(1 - Math.hypot(c.x + 7.5, c.z - 1.5) / 12, .08, 1), sp = clamp(1 - Math.hypot(c.x + 5.5, c.z + 4.6) / 9, 0, 1); audio.set(U.uNight.value, w, sp, place === 'tea' || place === 'study'); }
  ui(dt);
}
let last = 0, slow = 0, seen = 0, run = !TEST;
function loop(t) { requestAnimationFrame(loop); if (!ready || !run || gate.idle || document.hidden || photo?.open && frame % 4) { if (photo?.open) frame++; last = t; return; } const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, Math.max(.001, raw)); update(dt); spread(dt); gfx.render(scene, camera, simT % 60);
  if (opts.v.q === 'auto' && gate.done && raw < .5 && !cam.fly) { slow = lerp(slow, raw, .03); if (++seen > 150 && slow > 1 / 42) { seen = 0; if (gfx.scale > 1.01) gfx.setQuality(gfx.quality, Math.max(1, gfx.scale * .78)); else if (gfx.quality > 1) { gfx.setQuality(1); sky.sun.shadow.mapSize.set(2048, 2048); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; } else if (gfx.quality > 0 && slow > 1 / 27) gfx.setQuality(0, 1); else if (gfx.scale > .85 && slow > 1 / 18) gfx.setQuality(0, .85); slow = .015; } } }
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); gfx?.resize(w, h); } addEventListener('resize', () => { if (gfx) { resize(); panel(); } });

// ---------- pointer ----------
const hold = { on: null, dial: false, ids: new Map(), key: {} }, ndc = new THREE.Vector2(), ray = new THREE.Raycaster();
const cast = e => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); return ray; };
const floorAt = (y = 0) => { const o = V(); return ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -y), o); };
const ed = () => mode === 'tray' ? dEdit : gEdit; const onTray = () => { const p = floorAt(desk.root.position.y); return p && desk.root.worldToLocal(p); };
const tool = { t: 0, w: .7, s: .2, dir: 0 };
const TOOLS = [['七齿耙', { t: 0, w: .7, m: 'b' }], ['四齿耙', { t: 0, w: .4, m: 0 }], ['竹签', { t: 1, w: .2, m: 1 }], ['抚平', { t: 2, w: .6, m: 2 }], ['涟漪', { t: 3, w: 1.1, m: null }]], DT = [['五齿耙', { t: 0, w: .85, m: 0 }], ['竹签', { t: 1, w: .34, m: 1 }], ['抚平', { t: 2, w: 1.0, m: 2 }], ['涟漪', { t: 3, w: 1.7, m: null }]];
let sel = { g: 0, d: 0 }, trayStep = store.get('traystep', 0), group = 'stone';
const raking = () => mode === 'rake' || mode === 'tray' && trayStep === 4; const curTool = () => mode === 'rake' ? TOOLS[sel.g][1] : DT[sel.d][1];
function hideTools() { for (const s of [tools.g, tools.d]) for (const k in s) s[k].visible = false; }
function showTool(p, dx, dz) { hideTools(); const q = curTool(); if (q.m === null || !p) return; const o = (mode === 'rake' ? tools.g : tools.d)[q.m]; o.visible = true; o.position.set(p.x, (mode === 'rake' ? groundY(p.x, p.z) : 0) + .02, p.z); if (Math.hypot(dx, dz) > .003) { let a = Math.atan2(-dz, dx), d = ((a - tool.dir + Math.PI * 5) % TAU) - Math.PI; tool.dir += d * .3; } o.rotation.y = tool.dir; }
const inTray = p => dEdit.bounds.round ? Math.hypot(p.x, p.z) < desk.R : Math.abs(p.x) < desk.W / 2 && Math.abs(p.z) < desk.H / 2;
let lp = null, lt = 0;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!gate.done || skipTour()) return; cv.setPointerCapture(e.pointerId); hold.ids.set(e.pointerId, [e.clientX, e.clientY]); poke(); const r = cast(e); hold.x = e.clientX; hold.y = e.clientY; hold.moved = 0; if (hold.ids.size > 1) { hold.multi = true; if (hold.on === 'rake') { (mode === 'rake' ? gEdit : dEdit).sand.end(); audio.rake(0); } hold.on = 'cam'; hold.pinch = 0; return; } hold.on = 'cam'; if (e.button === 2 || e.button === 1 || cam.fly) return;
  if (atLamp(r) && (mode === 'tray' || mode === 'view')) { hold.on = 'lamp'; lamp.grab(r); hideTools(); unmark(); return; } lamp.close();
  if (raking()) { const p = mode === 'rake' ? floorAt(0) : onTray(); if (p && (mode === 'rake' ? Math.abs(p.x) < 12 && p.z > -6.5 && p.z < 13 && sdPond(p.x, p.z) > .1 && groundY(p.x, p.z) < .02 : inTray(p))) { const E = ed(), q = curTool(); E.snap(); E.sand.begin(q.t, q.w, p.x, p.z); hold.on = 'rake'; lp = p; lt = performance.now(); if (q.t === TOOL.ripple) { audio.sfx('sand'); E.sand.end(); E.save(); hold.on = 'none'; } } return; }
  if (mode === 'build' || mode === 'tray' && (trayStep === 2 || trayStep === 3)) { const E = ed(), it = E.pick(r); if (it) { if (E.sel !== it) audio.sfx('wood'); E.snap(); E.select(it); const p = mode === 'build' ? floorAt(groundY(it.x, it.z)) : onTray(); hold.on = 'item'; hold.it = it; hold.off = p ? [it.x - p.x, it.z - p.z] : [0, 0]; } else if (E.sel) hold.tapOff = true; return; }
  if (mode === 'sign' || mode === 'cookie') { hold.on = 'hand'; if (mode === 'cookie') cookie.down(); return; }
  if (mode === 'tea') { if (tea.down(r)) hold.on = 'tea'; return; } if (mode === 'fan') { if (fan.mode === 'throw' || ray) { hold.on = 'fan'; fan.down(ndc); } return; }
  if (mode === 'view' && (place === 'garden')) { const p = floorAt(-.1); if (p && sdPond(p.x, p.z) < -.05) { garden.ripple(p.x, p.z, 1.6); garden.food = { x: p.x, z: p.z, t: simT }; audio.sfx('water'); } }
});
cv.addEventListener('pointermove', e => {
  if (!gate.done) return; const prev = hold.ids.get(e.pointerId); const r = cast(e); poke(); const dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.x = e.clientX; hold.y = e.clientY; hold.moved += Math.abs(dx) + Math.abs(dy);
  if (hold.ids.size > 1 && prev) { hold.ids.set(e.pointerId, [e.clientX, e.clientY]); const a = [...hold.ids.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (hold.pinch) zoom(hold.pinch / d); hold.pinch = d; orbit((e.clientX - prev[0]) * .5, (e.clientY - prev[1]) * .5); return; }
  if (mode === 'fan') fan.move(ndc, dx, dy);
  if (raking() && !cam.fly && hold.on !== 'lamp') { const p = mode === 'rake' ? floorAt(0) : onTray(); const ok = p && (mode === 'rake' ? p.distanceTo(camera.position) < 24 && Math.abs(p.x) < 12.2 && p.z < 13 && p.z > -6.4 : inTray(p)); if (e.pointerType !== 'touch' || prev) showTool(ok ? p : null, lp && p ? p.x - lp.x : 0, lp && p ? p.z - lp.z : 0); if (hold.on === 'rake' && p) { const n = performance.now(), d = Math.hypot(p.x - lp.x, p.z - lp.z), k = mode === 'rake' ? 1 : .35; if (ok) ed().sand.move(p.x, p.z); audio.rake(d * k / Math.max(.008, (n - lt) / 1000) * .32, mode === 'tray'); hold.rk = n; lt = n; } lp = p || lp; if (hold.on === 'rake') return; }
  if (!prev) { cursor(r, e); return; } if (hold.moved > 6) unmark(); hold.ids.set(e.pointerId, [e.clientX, e.clientY]);
  if (hold.on === 'item') { const it = hold.it, p = mode === 'build' ? floorAt(0) : onTray(); if (p && hold.moved > 3) { ed().drag(it, p.x + hold.off[0], p.z + hold.off[1]); gfx.renderer.shadowMap.needsUpdate = true; } }
  else if (hold.on === 'lamp') { if (hold.moved > 6) { lamp.drag(r); gfx.renderer.shadowMap.needsUpdate = true; } } else if (hold.on === 'hand') { if (mode === 'sign') lots.move(dx, dy); else if (mode === 'cookie') cookie.move(dx); } else if (hold.on === 'tea') tea.move(r, dx, dy); else if (hold.on === 'cam') orbit(dx, dy);
});
const lift = e => { if (!hold.ids.has(e.pointerId)) return; hold.ids.delete(e.pointerId); const tapped = e.type === 'pointerup' && e.button === 0 && !hold.ids.size && hold.moved < 7 && !hold.multi && (hold.on === 'cam' || hold.on === 'fan'); if (!hold.ids.size) hold.multi = false; if (hold.on === 'rake') { ed().sand.end(); ed().save(); audio.rake(0, mode === 'tray'); } if (hold.on === 'item') { ed().ring(); ed().save(); if (hold.moved > 3) audio.sfx('stone'); } if (hold.on === 'lamp') { if (hold.moved < 7) lamp.toggle(); else { lamp.place(lamp.v.x, lamp.v.z, true); lamp.open(); audio.sfx('wood'); } } if (hold.on === 'hand') cookie.up(); if (hold.on === 'tea') tea.up(); if (hold.on === 'fan') fan.up(ndc); if (hold.tapOff && hold.moved < 6) ed().select(null); hold.tapOff = false; if (hold.ids.size) { const a = [...hold.ids.values()][0]; hold.x = a[0]; hold.y = a[1]; hold.on = 'cam'; } else hold.on = null; hold.pinch = 0; if (tapped) tap(cast(e)); };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', () => { if (!hold.ids.size) { hideTools(); unmark(); } });
const orbit = (dx, dy) => { const s = cam.s; if (!s || cam.fly) return; const k = 3.2 / Math.max(700, innerHeight) * Math.pow(3, (opts.v.sens - 50) / 50), g = s.turn ? 1 : -1; cam.ty = clamp(cam.ty + dx * k * (s.turn ? 1 : -1), -s.yaw, s.yaw); cam.tp = clamp(cam.tp + dy * k * (s.turn ? -1 : 1) * (s.turn ? -1 : 1), ...s.pit); };
const zoom = k => { const s = cam.s; if (s && !cam.fly) cam.tz = clamp(cam.tz * k, ...s.zoom); };
cv.addEventListener('wheel', e => { e.preventDefault(); poke(); zoom(Math.exp(clamp(e.deltaY, -60, 60) * .0022)); }, { passive: false });
// Click anywhere: go there, and begin whatever belongs to that place
const FREE = SPOT.free = { n: '', z: 'garden', p: [0, 1.6, 5], l: [0, 1, 0], f: 46, yaw: 2.6, pit: [-.14, .6], zoom: [.5, 1.5], pan: 1 };
const mark = new THREE.Mesh(new THREE.RingGeometry(.2, .25, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a8321f', transparent: true, opacity: .8, depthWrite: false })); mark.visible = false; mark.renderOrder = 8; scene.add(mark);
const roam = () => !cam.fly && (mode === 'view' || mode === 'fan' && fan.mode === 'wave' && !fan.fly);
const unmark = () => { mark.visible = false; $('tip').hidden = true; };
const atLamp = r => place === 'study' && !cam.fly && lamp.hit(r), look = r => atLamp(r) ? { label: lamp.label + '，拖动可移动', go: 'lamp!', t: 1 } : place === 'tea' && cookie.hit(r) ? { label: '幸运饼干', go: 'cookie!' } : camera.position.z > HZ.front && lots.hit(r) ? { label: '求一支签', go: 'sign!' } : whatIs(r, gEdit);
function point(r, e) { const h = roam() && !(mode === 'fan') ? look(r) : mode === 'tray' && atLamp(r) ? look(r) : null, t = $('tip'), here = h && (h.go === cam.key || h.quiet); mark.visible = !!h?.walk; if (h?.walk) { mark.position.set(h.at.x, h.at.y + .03, h.at.z); mark.scale.setScalar(clamp(h.t / 7, .7, 2.2)); } t.hidden = !h?.label || here || e.pointerType === 'touch'; if (!t.hidden) { t.textContent = h.label; const W = t.offsetWidth / 2 + 8; t.style.left = clamp(e.clientX, W, innerWidth - W) + 'px'; t.style.top = (e.clientY < 70 ? e.clientY + 26 : e.clientY - 44) + 'px'; } return h && !here; }
function tap(r) {
  if (!roam()) return; const h = look(r); if (!h || mode === 'fan' && (h.walk || h.go === 'fan@')) return; unmark(); if (!store.get('roamed')) store.set('roamed', 1);
  if (h.go === 'tea!') return ACT.tea(); if (h.go === 'tray!') return ACT.tray(); if (h.go === 'lamp!') return lamp.toggle(); if (h.go === 'sign!') return ACT.sign(); if (h.go === 'cookie!') return ACT.cookie(); if (h.go?.endsWith('@')) return scenes(h.go.slice(0, -1)); if (h.go) { if (h.go === cam.key) return; if (mode !== 'view') setMode('view'); audio.sfx(h.quiet ? 'none' : 'walk'); go(h.go); return panel(); }
  const a = standAt(h.at, h.R, camera.position, gEdit, h.item), f = h.at.clone().sub(a).setY(0).normalize(), l = h.walk ? h.at.clone().addScaledVector(f, 1.6).setY(h.at.y + .75) : h.at; if (mode !== 'view') setMode('view'); Object.assign(FREE, { n: h.label || '庭中', p: a.toArray(), l: l.toArray() }); audio.sfx('walk'); go('free'); panel();
}
function cursor(r, e) { let c = ''; unmark(); if (e && (mode === 'view' || mode === 'tray' && atLamp(r)) && point(r, e)) { c = 'point'; hideTools(); } else if (raking()) c = curTool().m === null ? 'point' : [tools.g, tools.d].some(s => Object.values(s).some(o => o.visible)) ? 'none' : ''; else if (mode === 'build' || mode === 'tray' && (trayStep === 2 || trayStep === 3)) c = ed().pick(r) ? 'point' : ''; else if (mode === 'fan') c = 'none'; cv.className = c; }
function walk(dt) { const s = cam.s; if (!s?.pan || cam.fly || mode === 'sit') return; const K = hold.key; let x = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0), z = (K.s || K.arrowdown ? 1 : 0) - (K.w || K.arrowup ? 1 : 0); if (!x && !z) return; poke(); const f = camera.getWorldDirection(V()).setY(0).normalize(), q = V(-f.z, 0, f.x), v = q.multiplyScalar(x).addScaledVector(f, -z).normalize().multiplyScalar(dt * 2.4); const p = camera.position, nx = p.x + cam.tpan.x - cam.pan.x + v.x, nz = p.z + cam.tpan.z - cam.pan.z + v.z; if (Math.abs(nx) < 10.6) cam.tpan.x += v.x; if (nz > -5.2 && nz < 12.6) cam.tpan.z += v.z; }

// ---------- keys ----------
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey && e.key !== 'z') return; const k = e.key.toLowerCase(); if (opts.shown) { if (k === 'escape') opts.close(); return; } if (!gate.done) { if ((k === 'enter' || k === ' ') && ready && e.target.tagName !== 'BUTTON') enter(); return; } if (k !== 'c' && k.length < 7 && skipTour()) return; if (photo.open) { if (k === 'escape' || k === 'c') { if (!$('photo').hidden) photo.close(); else $('wall').hidden = true; } return; } poke();
  if (k === 'c' && !e.repeat) return shoot(); if (k === 'm') return $('snd').click(); if (k === 'l' && place === 'study') return lamp.toggle(false); if (k === 'h') { forceQuiet = !forceQuiet; return; } if ('1234'.includes(k)) return scenes(['garden', 'tea', 'fan', 'study'][k - 1]); if (k === 'escape') { if (ed().sel) return ed().select(null); return leave(); }
  if (mode === 'build' || mode === 'tray' || mode === 'rake') { const E = ed(); if (k === 'z') { if (E.undo()) audio.sfx('wood'); return; } if (E.sel) { if (k === 'q') { E.turn(.2); return E.save(); } if (k === 'e') { E.turn(-.2); return E.save(); } if (k === '+' || k === '=') { E.size(1.08); return E.save(); } if (k === '-') { E.size(.93); return E.save(); } if (k === 'delete' || k === 'backspace') return E.remove(); } }
  if (e.target.closest?.('#arc') && k.startsWith('arrow')) return; hold.key[k] = true; if (k.startsWith('arrow') && e.target === document.body) e.preventDefault(); });
addEventListener('keyup', e => { hold.key[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { hold.key = {}; });

// ---------- modes ----------
function scenes(z) { if (cam.fly && cam.fly.t < .6) return; leave(true); const b = document.querySelector(`[data-go=${z}]`); b.classList.remove('sway'); void b.offsetWidth; b.classList.add('sway'); if (z === 'fan') { setMode('fan'); go('fan'); } else if (z === 'garden') go('front'); else go(z); panel(); }
// Nothing in the tray is ever lost: every change is stored as it is made, and once more on the way out
const toast = t => { const e = $('toast'); e.hidden = true; void e.offsetWidth; e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 2600); };
function keepAll(say) { if (hold.on === 'rake') { ed().sand.end(); hold.on = 'none'; audio.rake(0); } if (mode === 'tray') { dEdit.save(); const ok = keepTray(); if (say) toast(dEdit.ok && ok ? '沙盘已自动保存' : '这个浏览器不让保存，离开后沙盘会不见'); } else if (mode === 'rake' || mode === 'build') gEdit.save(); }
addEventListener('pagehide', () => ready && keepAll()); document.addEventListener('visibilitychange', () => { if (document.hidden && ready) keepAll(); });
function slip(html, acts, say) { const e = $('slip'); e.hidden = !html; document.body.classList.toggle('paper', !!html); e.innerHTML = html ? html + `<div class="acts">${acts.map(([a, t, c]) => `<button data-a="${a}" class="${c || ''}">${t}</button>`).join('')}</div>` : ''; if (html) { e.setAttribute('aria-label', say); e.focus({ preventScroll: true }); } }
$('slip').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { poke(); ACT[b.dataset.a](); } });
function setMode(m) { unmark(); if (m !== mode) { if (mode === 'tray' || mode === 'rake' || mode === 'build') keepAll(mode === 'tray'); if (mode === 'sign') lots.exit(); if (mode === 'cookie') cookie.exit(); } if (mode === 'fan' && m !== 'fan') fan.exit(); if (mode === 'sit' && m !== 'sit') sitEnd(); gEdit.select(null); dEdit.select(null); hideTools(); cv.className = ''; tea.up(); audio.whisk(0); mode = m; if (m === 'fan') fan.enter(); if (m === 'sign') lots.enter(); if (m === 'cookie') cookie.enter(); if (m === 'sit') sitStart(); if (m === 'tea' && tea.step > 5) tea.reset(); hint(''); panel(); }
function leave(silent) { if (mode === 'view') return; const m = mode; setMode('view'); if (!silent) go(m === 'tea' || m === 'cookie' ? 'tea' : m === 'tray' ? 'study' : m === 'sign' ? 'buddha' : 'front'); panel(); }
const ACT = {
  sign: () => { setMode('sign'); go('sign'); hint('按住木筒来回摇，摇到掉出一支签'); }, shake: () => lots.shake(), lotagain: () => { slip(null); lots.reset(); panel(); hint('心里想着一件事，再摇一次'); },
  cookie: () => { setMode('cookie'); go('cookie'); panel(); }, open: () => cookie.go(), eat: () => { cookie.bite(); const b = document.querySelector('#slip [data-a=eat]'); if (b) b.remove(); }, cookieagain: () => { slip(null); cookie.reset(); panel(); },
  lamp: () => lamp.card.hidden ? lamp.open() : lamp.close(),
  spot: v => { if (mode !== 'view') setMode('view'); go(v); panel(); }, leave: () => leave(),
  rake: () => { setMode('rake'); go('rake'); hint('按住拖动耙沙，下面可以换砂色。右键或双指转动视角，W A S D 走动'); }, build: () => { setMode('build'); go('build'); hint('从下面挑一件放进庭院，再拖到喜欢的位置'); }, sit: () => { setMode('sit'); go('sit'); },
  tea: () => { setMode('tea'); go('make'); }, again: () => { tea.reset(); panel(); }, tray: () => { setMode('tray'); go('tray'); panel(); },
  tool: v => { sel[mode === 'rake' ? 'g' : 'd'] = +v; audio.sfx('wood'); hideTools(); panel(); }, pat: v => { const E = ed(); E.snap(); E.sand.strokes = []; E.sand.pattern = +v; E.ring(); E.save(); audio.sfx('sand'); panel(); }, rings: () => { const E = ed(); E.rings = !E.rings; E.ring(); E.save(); panel(); },
  undo: () => { if (ed().undo()) audio.sfx('wood'); }, reset: () => { ed().reset(); audio.sfx('sand'); if (mode === 'tray') desk.syncSmoke(dEdit.items); }, clear: () => { const E = ed(); E.snap(); E.sand.strokes = []; E.load([]); E.save(); audio.sfx('sand'); },
  group: v => { group = v; panel(); }, add: v => { const E = ed(); let x = 0, z = 0; if (mode === 'build') { const c = new THREE.Vector3(); ray.setFromCamera(new THREE.Vector2(0, .05), camera); const p = floorAt(0); x = p?.x || 0; z = p?.z || 0; } else { ray.setFromCamera(new THREE.Vector2(0, 0), camera); const p = onTray(); if (p && inTray(p)) { x = p.x; z = p.z; } } const it = E.add(v, x, z); audio.sfx('wood'); hint(v === 'incense' ? '莲香已点，看一缕烟慢慢上升' : `拖动${CAT[v].n}，放到喜欢的位置`); return it; },
  step: v => { trayStep = +v; store.set('traystep', trayStep); dEdit.select(null); hideTools(); audio.sfx('wood'); panel(); if (trayStep === 5) audio.sfx('done'); },
  shape: v => { dEdit.snap(); const d = dEdit.data(), st = dEdit.sand.strokes; desk.set({ shape: v }); lampRoom(); dEdit.sand = desk.sand; dEdit.bounds = desk.bounds(); dEdit.sand.strokes = []; dEdit.sand.pattern = v === 'rect' ? desk.sandC.pattern : desk.sandR.pattern; dEdit.load(d.map(i => { const [x, z] = dEdit.inside(i.x, i.z); return { ...i, x, z }; })); dEdit.hist = []; dEdit.save(); cfg(); audio.sfx('wood'); },
  wood: v => { desk.set({ tray: v }); cfg(); audio.sfx('wood'); }, sand: v => { desk.set({ sand: v }); desk.fill = 0; cfg(); audio.sfx('sand'); }, shoot: () => shoot(),
  art: v => { fan.f.set(v); fan.art = v; audio.sfx('wood'); panel(); }, fold: () => { fan.want = fan.want ? 0 : 1; audio.sfx('fan'); panel(); }, fmode: v => { fan.setMode(v); fan.want = 1; fan.score = 0; go(v === 'throw' ? 'toss' : 'fan'); panel(); },
};
const keepTray = () => store.set('trayset', { shape: desk.shape, tray: desk.tray, sand: desk.sandCol, finish: desk.finish }), cfg = () => { keepTray(); panel(); };
const GRAVEL = '#e6e1d6'; let ground = store.get('ground', '白'); const groundTo = new THREE.Color(ground === '白' ? GRAVEL : SANDS[ground] || ground);
// colours of one's own for the tray and the sand
const mine = { tray: [], sand: [], ...store.get('colours', {}) }; mine.last = { tray: '#7d8f72', sand: '#c9d6cf', garden: '#c9d6cf', ...mine.last }; const listOf = k => mine[k === 'garden' ? 'sand' : k], keepMine = () => store.set('colours', mine), nowCol = k => k === 'tray' ? desk.tray : k === 'sand' ? desk.sandCol : ground;
const setCol = (k, c) => { if (k === 'garden') { ground = c; groundTo.set(c === '白' ? GRAVEL : SANDS[c] || c); } else desk.set({ [k]: c }); }, keepCol = k => k === 'garden' ? store.set('ground', ground) : keepTray();
Object.assign(ACT, {
  mix: k => { setCol(k, mine.last[k]); if (k === 'sand') desk.fill = 0; audio.sfx(k === 'tray' ? 'wood' : 'sand'); keepCol(k); panel(); }, ground: v => { setCol('garden', v); keepCol('garden'); audio.sfx('sand'); panel(); }, finish: v => { desk.set({ finish: v }); audio.sfx('wood'); cfg(); },
  own: v => { const [k, c] = v.split('|'); mine.last[k] = c; keepMine(); ACT.mix(k); },
  keep: k => { const c = nowCol(k), L = listOf(k), i = L.indexOf(c); if (i >= 0) L.splice(i, 1); else { L.push(c); if (L.length > 8) L.shift(); } keepMine(); audio.sfx('wood'); panel(); },
});
const swatches = k => { const c = nowCol(k), own = isHex(c); return listOf(k).map(q => btn('own', `<span class="swatch solo" style="background:${q}"></span>`, `${k}|${q}`, q === c, `aria-label="我的颜色 ${q}"`)).join('') + btn('mix', `<span class="swatch wheel"></span>调色盘`, k, own); };
const mixer = k => { const c = nowCol(k); return isHex(c) ? paletteHtml(c, (k === 'tray' ? btn('finish', '木纹', 'wood', desk.finish !== 'lacquer') + btn('finish', '漆面', 'lacquer', desk.finish === 'lacquer') : '') + btn('keep', listOf(k).includes(c) ? '移走这个颜色' : '存下这个颜色', k, undefined, 'id="keep"')) : ''; };
const bindMixer = k => bindPalette(nowCol(k), c => { setCol(k, c); $('keep').textContent = listOf(k).includes(c) ? '移走这个颜色' : '存下这个颜色'; for (const b of document.querySelectorAll('[data-a=own]')) b.setAttribute('aria-pressed', b.dataset.v === k + '|' + c); }, c => { mine.last[k] = c; keepMine(); keepCol(k); });
$('foot').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; poke(); ACT[b.dataset.a](b.dataset.v); });
$('tags').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) scenes(b.dataset.go); });
$('knobs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const E = ed(), k = b.dataset.k; if (k === 'x') { E.remove(); audio.sfx('wood'); return; } E.snap(); k === 'l' ? E.turn(.26) : k === 'r' ? E.turn(-.26) : E.size(k === '+' ? 1.1 : .91); E.save(); gfx.renderer.shadowMap.needsUpdate = true; });

const btn = (a, t, v, on, extra = '') => `<button data-a="${a}" ${v !== undefined ? `data-v="${v}"` : ''} ${on !== undefined ? `aria-pressed="${!!on}"` : ''} ${extra}>${t}</button>`;
const things = g => `<div class="things">${Object.entries(CAT).filter(([, c]) => c.g === g).map(([k, c]) => `<button data-a="add" data-v="${k}"><img alt="" src="${thumbs[k]}">${c.n}</button>`).join('')}</div>`;
const SP = { garden: ['front', 'pond', 'buddha', 'deck', 'air'], tea: ['tea', 'toko'], study: ['study', 'shelf'] };
const PATS = ['直纹', '流水', '青海波', '素沙'];
function panel() {
  if (!cam.s) return; const z = place; document.querySelectorAll('[data-go]').forEach(b => b.dataset.go === z ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); const keep = document.querySelector('.things')?.scrollLeft || 0; let h = '';
  if (mode === 'view') h = `<div class="bar row scroll">${(SP[z] || []).map(k => btn('spot', SPOT[k].n, k, cam.key === k)).join('')}<span class="sep"></span>${cam.key === 'buddha' ? btn('sign', '求签', undefined, undefined, 'class="go"') : ''}${z === 'garden' ? btn('rake', '耙沙', undefined, undefined, 'class="go"') + btn('build', '造庭') + btn('sit', '静坐') : z === 'tea' ? btn('cookie', '幸运饼干') + btn('tea', '点一碗茶', undefined, undefined, 'class="go"') : btn('lamp', '台灯') + btn('tray', '做我的沙盘', undefined, undefined, 'class="go"')}</div>`;
  else if (mode === 'sign') h = `<div class="bar row scroll">${lots.phase === 'shake' ? btn('shake', '摇一摇', undefined, undefined, 'class="go"') : ''}${btn('leave', '离开')}</div>`;
  else if (mode === 'cookie') h = `<div class="bar row scroll">${cookie.stage < 2 ? btn('open', cookie.stage ? '掰开饼干' : '撕开包装', undefined, undefined, 'class="go"') : ''}${btn('leave', '离开')}</div>`;
  else if (mode === 'rake') h = `<div class="bar sheet"><div class="row head"><div class="row scroll rakes">${TOOLS.map(([n], i) => btn('tool', n, i, sel.g === i)).join('')}<span class="sep"></span><span class="lab">重铺</span>${PATS.slice(0, 3).map((n, i) => btn('pat', n, i)).join('')}</div><div class="row">${btn('undo', '撤回')}${btn('leave', '收耙', undefined, undefined, 'class="go"')}</div></div><div class="row scroll" style="justify-content:flex-start"><span class="lab" style="padding-left:14px">砂色</span>${Object.entries(SANDS).map(([n, c]) => btn('ground', `<span class="swatch" style="background:${c}"></span>${n}砂`, n, ground === n)).join('')}${swatches('garden')}</div>${mixer('garden')}</div>`;
  else if (mode === 'build') h = `<div class="bar sheet"><div class="row head"><div class="row">${[['stone', '石'], ['plant', '草木'], ['charm', '灯与佛']].map(([k, n]) => btn('group', n, k, group === k)).join('')}</div><div class="row">${btn('undo', '撤回')}${btn('reset', '复原')}${btn('leave', '完成', undefined, undefined, 'class="go"')}</div></div>${things(group)}</div>`;
  else if (mode === 'tea') h = tea.step > 5 ? `<div class="bar row scroll">${btn('again', '再点一碗')}${btn('leave', '放下茶碗', undefined, undefined, 'class="go"')}</div>` : `<div class="bar row scroll steps">${tea.STEPS.map(([n], i) => `<button disabled aria-pressed="${i === tea.step}" style="${i === tea.step ? 'opacity:1' : i < tea.step ? 'opacity:.75' : ''}">${n}</button>`).join('')}<span class="sep"></span>${btn('leave', '起身')}</div>`;
  else if (mode === 'fan') h = `<div class="bar row scroll">${btn('fmode', '扇风', 'wave', fan.mode === 'wave')}${btn('fmode', '投扇兴', 'throw', fan.mode === 'throw')}<span class="sep"></span>${ARTS.map(a => btn('art', a, a, fan.art === a)).join('')}<span class="sep"></span>${fan.mode === 'wave' ? btn('fold', fan.want ? '合扇' : '展扇') : `<span class="lab">得点 ${fan.score || 0}</span>`}</div>`;
  else if (mode === 'tray') { const S = [['器', '选盘'], ['沙', '铺砂'], ['石', '置石'], ['景', '布景'], ['耙', '理纹'], ['赏', '静赏']]; const body = [
    () => `<div class="row scroll" style="justify-content:flex-start">${btn('shape', '<span class="trayshape"></span>长方形', 'rect', desk.shape === 'rect')}${btn('shape', '<span class="trayshape round"></span>圆形', 'round', desk.shape === 'round')}<span class="sep"></span>${Object.entries(TRAYS).map(([n, c]) => btn('wood', `<span class="swatch" style="background:${c[0]}"></span>${n}`, n, desk.tray === n)).join('')}${swatches('tray')}</div>${mixer('tray')}`,
    () => `<div class="row scroll" style="justify-content:flex-start">${Object.entries(SANDS).map(([n, c]) => btn('sand', `<span class="swatch" style="background:${c}"></span>${n}砂`, n, desk.sandCol === n)).join('')}${swatches('sand')}</div>${mixer('sand')}`,
    () => things('stone'), () => `<div class="things">${['plant', 'charm'].map(g => things(g).replace(/^<div[^>]*>|<\/div>$/g, '')).join('')}</div>`,
    () => `<div class="row scroll" style="justify-content:flex-start">${DT.map(([n], i) => btn('tool', n, i, sel.d === i)).join('')}<span class="sep"></span><span class="lab">底纹</span>${[0, 1, 2, 3].map(i => btn('pat', PATS[i], i, dEdit.sand.pattern === i)).join('')}${btn('rings', '绕石水纹', undefined, dEdit.rings)}</div>`,
    () => `<div class="row scroll" style="justify-content:flex-start">${btn('shoot', '拍一张', undefined, undefined, 'class="go"')}${btn('add', '点一支莲香', 'incense')}${btn('clear', '清空重来')}${btn('reset', '换回样例')}</div>`][trayStep]();
    h = `<div class="bar sheet"><div class="row head"><div class="row scroll steps">${S.map(([k, n], i) => btn('step', `<b>${k}</b><span>${n}</span>`, i, i === trayStep, `aria-label="${n}"`)).join('')}</div><div class="row">${btn('lamp', '台灯')}${btn('undo', '撤回')}${trayStep < 5 ? btn('step', '下一步', trayStep + 1, undefined, 'class="go"') : ''}${btn('leave', '离开', undefined, undefined, trayStep < 5 ? 'title="会自动保存"' : 'class="go"')}</div></div>${body}</div>`; hint(['先挑一个盘子：形状和颜色，也可以用调色盘自己调', '选砂，看它铺满盘底，颜色也可以自己调', '挑几颗石头放进去，拖动可以移动', '种树、摆桥、请一尊佛，点莲香有烟', '按住拖动耙出纹路，右键转动视角', '好了。静静看一会儿'][trayStep]); }
  $('panel').innerHTML = h; if ($('pad')) bindMixer(mode === 'rake' ? 'garden' : trayStep ? 'sand' : 'tray'); const th = document.querySelector('.things'); if (th) th.scrollLeft = keep; for (const r of document.querySelectorAll('#panel .scroll')) { const q = r.querySelector('[aria-pressed=true]'); if (q && r.scrollWidth > r.clientWidth) r.scrollLeft = q.offsetLeft - r.clientWidth / 2 + q.offsetWidth / 2; }
  if (mode === 'tea') { cam.tp = tea.step === 3 ? .34 : 0; } if (mode === 'tea') hint(tea.step > 5 ? '' : tea.STEPS[tea.step][1]); if (mode === 'tea' && tea.step === 6 && !tea.said) { tea.said = true; audio.sfx('done'); verse('一期一会', '这一碗，只此一回'); } if (tea.step < 6) tea.said = false;
  if (mode === 'cookie') hint(['按住，往左或往右拉，撕开包装袋', '按住再拉一次，把饼干掰开', ''][cookie.stage]); if (mode === 'sign') hint(lots.phase === 'shake' ? '按住木筒来回摇，摇到掉出一支签' : '');
  if (mode === 'fan') hint(fan.mode === 'throw' ? '按住向上一甩，把扇子投向红毡上的蝶' : '挥动扇子，让风带起花瓣'); if (mode === 'view') hint(z === 'garden' ? (cam.key === 'pond' ? '点一下水面，锦鲤会游过来' : store.get('roamed') ? '' : '点一下想去的地方，就会走过去') : '');
}
const hint = t => { const h = $('hint'); h.textContent = t; h.hidden = !t; };
function verse(a, b) { const v = $('verse'); v.hidden = true; void v.offsetWidth; v.innerHTML = '<b></b><span></span>'; v.firstChild.textContent = a; v.lastChild.textContent = b; v.hidden = false; clearTimeout(verse.t); verse.t = setTimeout(() => { v.hidden = true; }, 7000); }
function knobs() { const E = ed(), it = E?.sel, k = $('knobs'); k.hidden = !it || !(mode === 'build' || mode === 'tray'); }

// breathing: four in, four held, six out
let sit = null; function sitStart() { sit = { t: -3.5, n: -1 }; $('breath').hidden = false; $('hud').classList.add('quiet'); } function sitEnd() { sit = null; $('breath').hidden = true; } $('breath').addEventListener('click', () => leave());

let idle = 0, forceQuiet = false; const poke = () => { idle = 0; };
addEventListener('pointermove', poke);
function ui(dt) {
  idle += dt; $('hud').classList.toggle('quiet', forceQuiet || !!sit || mode === 'view' && idle > 14 && !opts.shown);
  if (hold.on === 'rake' && performance.now() - (hold.rk || 0) > 90) audio.rake(0, mode === 'tray');
  if (!$('knobs').hidden) { const E = ed(), it = E.sel, p = V(it.x, E.groundY(it.x, it.z), it.z); E.root.localToWorld(p); p.project(camera); const k = $('knobs'), w = k.offsetWidth / 2 + 8; k.style.left = clamp((p.x * .5 + .5) * innerWidth, w, innerWidth - w) + 'px'; k.style.top = clamp((.5 - p.y * .5) * innerHeight + (mode === 'tray' ? 44 : 34), 120, innerHeight - $('foot').offsetHeight - 54) + 'px'; }
  const d = $('dot'), on = mode === 'tea' && !cam.fly && !tea.busy && tea.step < 6 && !tea.grab; d.hidden = !on; if (on) { const p = tea.target().project(camera); d.style.left = (p.x * .5 + .5) * innerWidth + 'px'; d.style.top = (.5 - p.y * .5) * innerHeight + 'px'; }
  if (sit) { sit.t += dt; const c = $('breath').querySelector('circle'), tx = $('breath').querySelector('p'); if (sit.t < 0) { tx.textContent = '坐定'; c.style.strokeDasharray = '0 100'; } else { const q = sit.t % 14, n = Math.floor(sit.t / 14); if (n !== sit.n) { sit.n = n; audio.sfx('gong'); } const k = q < 4 ? smooth(0, 4, q) : q < 8 ? 1 : 1 - smooth(8, 14, q); tx.textContent = q < 4 ? '吸' : q < 8 ? '止' : '呼'; c.style.strokeDasharray = `${k * 96} 100`; c.setAttribute('r', 62 + k * 18); } }
}
// Time: a small wall clock over the garden. Turning it anywhere turns the hour hand with the finger, one round for twelve hours.
const PACE = [0, 240, 180, 120, 90, 60, 30, 15], TP = $('t-pace'), W = $('watch'), wrap = h => ((h % 24) + 24) % 24;
function dial() { const h = wrap(hourWant), n = Math.floor(h * 12 + .01) % 288, w = h < 5 ? '深夜' : h < 7.5 ? '清晨' : h < 11 ? '上午' : h < 13.5 ? '正午' : h < 16.5 ? '午后' : h < 19 ? '黄昏' : h < 22 ? '夜晚' : '深夜', s = `${w} ${Math.floor(n / 12)}:${String(n % 12 * 5).padStart(2, '0')}`; $('w-h').setAttribute('transform', `rotate(${h * 30})`); $('w-m').setAttribute('transform', `rotate(${h % 1 * 360})`); if (s !== dial.s) { dial.s = s; $('w-o').textContent = s; W.setAttribute('aria-valuetext', s); W.setAttribute('aria-valuenow', h.toFixed(2)); } }
function turn(d) { const a = Math.floor(hourWant); hourWant += d; if (Math.floor(hourWant) !== a) audio.sfx('click'); store.set('hour', wrap(hourWant)); poke(); dial(); }
{ let px = 0, py = 0; const off = () => { hold.dial = false; W.classList.remove('on'); };
  W.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); W.setPointerCapture(e.pointerId); hourWant = hour; hold.dial = true; W.classList.add('on'); px = e.clientX; py = e.clientY; poke(); });
  W.addEventListener('pointermove', e => { if (!hold.dial || !W.hasPointerCapture(e.pointerId)) return; const r = W.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, b = Math.atan2(e.clientX - x, y - e.clientY) - Math.atan2(px - x, y - py); px = e.clientX; py = e.clientY; /* both against where the dial is now: it grows under the finger */ if (Math.hypot(px - x, py - y) > 7) turn(Math.atan2(Math.sin(b), Math.cos(b)) / TAU * 12); });
  W.addEventListener('pointerup', off); W.addEventListener('pointercancel', off); W.addEventListener('lostpointercapture', off);
  W.addEventListener('keydown', e => { const k = { ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25, PageUp: 1, PageDown: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); turn(k); } }); }
function clock() { const p = opts.v.flow ? opts.v.day : 0, i = PACE.reduce((a, v, j) => v && p && Math.abs(v - p) < Math.abs(PACE[a] - p) ? j : a, p ? 1 : 0), s = p ? `一昼夜 ${p < 60 ? p + ' 分钟' : p / 60 + ' 小时'}` : '停住'; TP.value = i; TP.style.setProperty('--f', i / 7 * 100 + '%'); $('t-po').textContent = s; TP.setAttribute('aria-valuetext', s); }
TP.addEventListener('input', () => { const v = PACE[+TP.value]; if (v) opts.set('day', v); opts.set('flow', v ? 1 : 0); hourWant = hour; }); addEventListener('pointerup', () => { if (document.activeElement === TP) TP.blur(); });
$('home').onclick = () => { opts.close(); goHome(); }; $('album').onclick = () => photo.album(); $('cap').onclick = () => { opts.close(); shoot(); };
function shoot() { if (!ready || photo.open) return; const E = ed(), mk = E.mark.visible; gEdit.mark.visible = dEdit.mark.visible = false; const tv = []; unmark(); if (!hold.ids.size) for (const s of [tools.g, tools.d]) for (const k in s) if (s[k].visible) { s[k].visible = false; tv.push(s[k]); } gfx.render(scene, camera, simT % 60); audio.sfx('shutter'); const n = { tray: '我的小庭', tea: '一碗茶', fan: fan.mode === 'throw' ? '投扇' : '樱下风', sign: '佛前求签', cookie: '幸运饼干', rake: '砂纹', build: '造庭', sit: '静坐' }[mode] || SPOT[cam.key].n || 'ゆる禅'; const N = U.uNight.value > .6 ? '，夜' : sky.hour > 16.6 && sky.hour < 19 ? '，黄昏' : ''; const m = photo.take(cv, n + N); E.mark.visible = mk; tv.forEach(o => { o.visible = true; }); return m; }

// The shoji slides away, we step forward, and the picture becomes the garden itself
function endGate() { gate.send?.({ stop: 1 }); gate.done = true; gate.idle = false; $('gate').hidden = true; }
// The name rises over the garden, stays three seconds once fully there, and fades again
function logo(show) { const e = $('logo'), f = calm ? 0 : 1600; for (const t of logo.t || []) clearTimeout(t); e.classList.remove('on'); e.hidden = !show; if (!show) return; void e.offsetWidth; e.classList.add('on'); logo.t = [setTimeout(() => e.classList.remove('on'), f + 3000), setTimeout(() => { e.hidden = true; }, f * 2 + 3100)]; }
// and the same way back: the picture returns, the shoji closes over it
function goHome() { if (!gate.done || !gate.go) return; if (cam.fly) cam.fly.after = null; if (mode !== 'view') setMode('view'); logo(false); dry(); $('gate').classList.remove('rip'); gate.done = false; $('skip').hidden = true; hold.key = {}; hold.ids.clear(); hold.on = null; $('hud').hidden = true; $('verse').hidden = true; const g = $('gate'); g.hidden = false; $('enter').blur(); gate.send?.({ w: innerWidth, h: innerHeight, d: Math.min(2, devicePixelRatio || 1), x: $('scene').offsetLeft, n: FALL[opts.v.fall] }); gate.send?.({ go: 1 }); audio.sfx('shoji'); void g.offsetWidth; g.classList.add('back'); void g.offsetWidth; g.classList.remove('go'); setTimeout(() => { g.classList.remove('back'); gate.go = false; gate.idle = true; $('enter').focus({ preventScroll: true }); }, calm ? 60 : 3100); }
// Stepping in: the opening picture becomes the surface of a pond. A drop falls on the button and the rings carry the garden in with them.
const pic = {}, RIP = 3.5;
function still() { // the opening picture as it stands at this moment, leaves included
  const d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, c = Object.assign(document.createElement('canvas'), { width: Math.round(W * d), height: Math.round(H * d) }), g = c.getContext('2d'), L = $('scene').offsetLeft, D = $('door').offsetWidth;
  const cover = (k, x, w, px) => { const m = pic[k] || document.querySelector(k === 'door' ? '#door img' : '#scene img'), iw = m.naturalWidth || m.width, ih = m.naturalHeight || m.height, z = Math.max(w / iw, H / ih); g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); g.drawImage(m, x + (w - iw * z) * px, (H - ih * z) / 2, iw * z, ih * z); g.restore(); };
  g.scale(d, d); g.fillStyle = '#140a05'; g.fillRect(0, 0, W, H); cover('garden', L, W - L, .44);
  g.save(); g.globalAlpha = +getComputedStyle(document.querySelector('#scene .sun')).opacity; g.translate(L + (W - L) * .24, 0); g.scale((W - L) * .6, H * .7); const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, 'rgba(255,226,160,.34)'); s.addColorStop(.7, 'rgba(255,226,160,0)'); g.fillStyle = s; g.fillRect(-.4, 0, 2, 1.5); g.restore();
  if ($('leaves').width) g.drawImage($('leaves'), 0, 0, W, H);
  g.save(); g.shadowColor = 'rgba(10,4,0,.35)'; g.shadowBlur = 26 * d; g.shadowOffsetX = 6 * d; g.fillStyle = '#140a05'; g.fillRect(-60, -60, D + 60, H + 120); g.restore(); cover('door', 0, D, 1);
  g.getImageData(0, 0, 1, 1); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; return t;
}
function dropIn() { const b = $('enter').getBoundingClientRect(), x = (b.left + b.width / 2) / innerWidth, y = 1 - (b.top + b.height / 2) / innerHeight, A = innerWidth / innerHeight; gfx.ripple = { x, y, r: 0, a: 1, t: 0, tex: still(), far: Math.hypot(Math.max(x, 1 - x) * A, Math.max(y, 1 - y)) }; }
function spread(dt) { const w = gfx.ripple; if (!w) return; w.t += dt / RIP; if (w.t >= 1) return dry(); w.r = (w.far + .45) * (1 - Math.pow(1 - w.t, 1.45)); w.a = 1 - smooth(.55, 1, w.t); }
function dry() { gfx.ripple?.tex.dispose(); gfx.ripple = null; }
function enter() { if (!ready || gate.go) return; gate.go = true; gate.idle = false; audio.start(); const w = $('scene').offsetLeft; $('scene').style.setProperty('--k', (innerWidth / (innerWidth - w) * 1.12).toFixed(3)); audio.sfx('drop'); setTimeout(() => audio.ready && audio.sfx('enter'), 900);
  const land = () => { $('hud').hidden = false; panel(); }; cam.s = SPOT.front;
  if (calm) { go('front', { cut: true }); land(); } else { tour(land); try { dropIn(); update(.001); gfx.render(scene, camera, simT % 60); $('gate').classList.add('rip'); } catch (e) { console.warn(e); dry(); } } $('gate').classList.add('go');
  setTimeout(() => { endGate(); logo(true); $('skip').hidden = !cam.fly?.tour; }, calm ? 300 : 4000); }
$('enter').onclick = enter;

if (TEST) window.Z = { THREE, scene, camera, SPOT, cam, U, M, get gfx() { return gfx; }, get sky() { return sky; }, get garden() { return garden; }, get gEdit() { return gEdit; }, get dEdit() { return dEdit; }, get tea() { return tea; }, get desk() { return desk; }, get lamp() { return lamp; }, get lots() { return lots; }, get cookie() { return cookie; }, get fan() { return fan; }, get sand() { return sand; }, get photo() { return photo; }, audio, ACT, spread, go, setMode, scenes, shoot, panel, update, get mode() { return mode; }, get ready() { return ready; }, house: () => house, opts, goHome, enter, gate, tour, skipTour, skip() { gate.go = true; $('gate').classList.add('go'); endGate(); $('hud').hidden = false; panel(); }, at(h) { hour = hourWant = h; sky.set(h, true); sky._t = 0; sky.updateEnv(); dial(); }, shot(dt = 0, n = 1) { for (let i = 0; i < n; i++) update(dt || .016); sky._t = 0; sky.updateEnv(); gfx.exposure = sky.s.exposure * (place === 'tea' || place === 'study' ? 1.15 : 1); gfx.mist = sky.s.mist; gfx.renderer.shadowMap.needsUpdate = true; gfx.render(scene, camera, 1); return cv.toDataURL('image/jpeg', .92); } };
build().then(() => { dial(); clock(); if (!TEST) { last = performance.now(); requestAnimationFrame(loop); } }).catch(e => { console.error(e); $('load').textContent = /webgl|context/i.test(e.message) ? '这个浏览器没有开启 WebGL，换一个浏览器再来' : '没有载入成功，请刷新再试'; });
