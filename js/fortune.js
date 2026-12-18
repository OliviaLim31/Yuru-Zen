// Two small rituals: shaking a lot from the wooden tube before the Buddha, and opening a fortune cookie in the tea room.
import * as THREE from 'three';
import { Kit, V, TAU, rng, lathe, tube, noise, clamp, lerp, smooth, damp, sculpt, canvas, canvasTex } from './util.js';
import { M, interior, toInterior } from './mats.js';
import { rbox } from './props.js';
import { groundY } from './garden.js';
import { FL } from './house.js';

// rank, name, blessing, something gentle to do today
export const LOTS = [
  ['大吉', '花开有时', '你等的那件事，正在悄悄成形。', '早一点睡，明天会有好消息的力气'], ['大吉', '云开见月', '看不清的路，走几步就亮了。', '把犹豫很久的第一步走出去'], ['大吉', '一路樱花', '往后的日子，温柔的事会比辛苦的事多。', '向喜欢的人道一声谢'], ['大吉', '日日是好日', '平凡的今天，本身就是一份礼物。', '好好吃一顿饭'],
  ['中吉', '风过竹林', '心里打的结，会自己慢慢松开。', '深呼吸三次，再做决定'], ['中吉', '水到渠成', '不必催促，该来的正在路上。', '把手上的小事做完一件'], ['中吉', '松下听泉', '安静下来，你会听见自己真正想要的。', '留半小时给自己'], ['中吉', '细雨润物', '你的付出有人看见，也正在发芽。', '继续做你相信的事'], ['中吉', '归舟有灯', '累了就回头，总有一盏灯为你留着。', '给家里或老朋友打个电话'],
  ['小吉', '石上生苔', '时间会把坚硬的地方，也养得柔软。', '对自己宽容一点'], ['小吉', '一叶知秋', '微小的变化，是好转的开始。', '记下今天一件开心的小事'], ['小吉', '云淡风轻', '放下一点，就轻一点。', '整理一个抽屉，或一个念头'], ['小吉', '茶香满室', '懂你的人，坐下来不用多说。', '约一个人喝杯热的'], ['小吉', '雪融春近', '最冷的那一段，已经走过来了。', '晒一会儿太阳'],
  ['吉', '池中有月', '心静的时候，答案自己会浮上来。', '先不回复，睡一觉再说'], ['吉', '飞石渡水', '一步一步踩稳，就到对岸了。', '把大事拆成三件小事'], ['吉', '鸟鸣山静', '世界很吵，你仍然可以很安静。', '放下手机十分钟'], ['吉', '晨露初晞', '昨天的重量，不必带到今天。', '用冷水洗洗脸，重新开始'], ['吉', '长松伴鹤', '好的关系，经得起慢慢来。', '认真听一个人把话说完'], ['吉', '灯火可亲', '有人正因为你在，而觉得安心。', '对镜子里的自己笑一下'],
];
export const TIPS = ['先把水喝了，再想那件烦心事。', '你不需要今天就想通一切。', '有一个人正想着要不要先联系你，你可以先开口。', '慢一点也没关系，你没有落后。', '明天的你，会感谢今天早睡的你。', '把“应该”换成“可以”，试一天看看。', '那个念头值得写下来，哪怕只有一行。', '今天适合走一条没走过的小路。', '休息不是奖励，是日常。', '你已经比上次做得更好了，只是没有注意到。', '拒绝一件事，等于答应自己另一件事。', '好运常常藏在你懒得打开的那扇窗外。', '有些问题不用解决，只要不再喂养它。', '夸一个人吧，他今天可能正需要。', '把最难的那件事，先做五分钟。', '不确定的时候，选让你呼吸变深的那一个。', '你喜欢的东西，也在慢慢靠近你。', '今晚抬头看一次天空。', '旧朋友会带来新消息。', '允许自己做得不完美，然后做完它。', '有一件你以为丢了的东西，快要找到了。', '笑出来的那一刻，事情就变小了一点。', '别急着下结论，故事还在前半段。', '留一点空白，好事才有地方坐下。'];
const recent = { lot: [], tip: [] };
const draw = (list, k) => { let i; do { i = Math.floor(Math.random() * list.length); } while (recent[k].includes(i)); recent[k].push(i); if (recent[k].length > 8) recent[k].shift(); return i; };
const num = n => { const d = '〇一二三四五六七八九'; return n < 10 ? d[n] : n === 10 ? '十' : n < 20 ? '十' + d[n - 10] : d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : ''); };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

const inHand = (o, cam, x, y, z) => { o.position.set(x, y, z).applyMatrix4(cam.matrixWorld); o.quaternion.copy(cam.quaternion); };

// ---------- the lot tube ----------
export class Lots {
  constructor(scene, ctx) {
    this.ctx = ctx; this.on = false; const red = new THREE.MeshStandardMaterial({ color: '#b8301f', roughness: .6 }), pale = new THREE.MeshStandardMaterial({ color: '#e6c48e', roughness: .65 });
    const cup = k => { k.add(M.cedar, lathe([[0, 0], [.047, 0], [.05, .004], [.0515, .08], [.054, .168], [.0525, .172], [.049, .17], [.0465, .08], [.045, .008], [0, .008]], 48)); for (const y of [.026, .142]) k.add(M.bronze, new THREE.TorusGeometry(.0527, .0024, 8, 48), [0, y, 0], [Math.PI / 2, 0, 0]); return k; };
    const stick = (k, x, z, ry, rx, rz, y) => { k.add(pale, new THREE.BoxGeometry(.0085, .21, .0018), [x, y, z], [rx, ry, rz]).add(red, new THREE.BoxGeometry(.0088, .022, .0021), [x + Math.sin(-rz) * .105, y + .104, z + Math.sin(rx) * .105], [rx, ry, rz]); };
    const bundle = () => { const k = new Kit(), r = rng(12); for (let i = 0; i < 25; i++) { const a = i * 2.4, q = Math.sqrt(i / 25) * .035, x = Math.cos(a) * q, z = Math.sin(a) * q; stick(k, x, z, r() * 3, z * 2.6, -x * 2.6, .118 + r.range(-.008, .012)); } return k.build(); };
    // resting on its little stand beside the Buddha
    const rest = this.rest = new THREE.Group(), y = groundY(8.62, -2.75) - .02; rest.position.set(8.62, y, -2.75); rest.rotation.y = .5; const k = new Kit(); k.add(M.cedar, rbox(.36, .035, .3, .006), [0, .62, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(M.cedar, rbox(.03, .6, .03, .004), [a * .14, .3, b * .11]); k.add(M.cedar, rbox(.28, .022, .02, .004), [0, .2, .11]).add(M.cedar, rbox(.28, .022, .02, .004), [0, .2, -.11]).add(M.cloth, rbox(.2, .006, .31, .002), [0, .641, 0]); rest.add(k.build());
    const t = this.still = new THREE.Group(); t.add(cup(new Kit()).build(), bundle()); t.position.y = .645; t.scale.setScalar(1.25); rest.add(t); scene.add(rest); this.box = new THREE.Box3(V(8.36, y, -3.0), V(8.88, y + 1.12, -2.5));
    // the one in your hands
    const h = this.hand = new THREE.Group(); this.tube = new THREE.Group(); this.sticks = bundle(); this.tube.add(cup(new Kit()).build(), this.sticks); h.add(this.tube); const lk = new Kit(); stick(lk, 0, 0, 0, 0, 0, 0); this.lot = lk.build(); this.lot.scale.set(1.15, 1, 1); h.add(this.lot); h.visible = false; scene.add(h); h.traverse(o => { o.castShadow = false; }); this.reset();
  }
  hit(r) { return r.ray.intersectsBox(this.box); }
  reset() { this.p = 0; this.e = 0; this.auto = 0; this.phase = 'shake'; this.t = 0; this.x = this.y = this.vx = this.vy = 0; this.tx = 0; this.ty = 0; this.nt = 0; this.lot.visible = true; }
  enter() { this.on = true; this.hand.visible = true; this.still.visible = false; this.reset(); } exit() { this.on = false; this.hand.visible = false; this.still.visible = true; this.ctx.slip(null); }
  move(dx, dy) { if (this.phase !== 'shake') return; this.tx = clamp(this.tx + dx * .0006, -.1, .1); this.ty = clamp(this.ty - dy * .0006, -.06, .07); this.e = Math.min(1.4, this.e + Math.hypot(dx, dy) * .0065); }
  shake() { if (this.phase === 'shake') this.auto = 3; }
  tick(t, dt, cam) {
    if (!this.on) return; const a = this.ctx.audio;
    if (this.auto > 0 && this.phase === 'shake') { this.auto -= dt; this.e = 1; this.tx = Math.sin(t * 17) * .035; this.ty = Math.sin(t * 23 + 1) * .022; }
    const ox = this.x, oy = this.y; this.x = damp(this.x, this.tx, 22, dt); this.y = damp(this.y, this.ty, 22, dt); if (!this.ctx.held()) { this.tx = damp(this.tx, 0, 4, dt); this.ty = damp(this.ty, 0, 4, dt); } this.vx = damp(this.vx, (this.x - ox) / dt, 20, dt); this.vy = damp(this.vy, (this.y - oy) / dt, 20, dt); this.e *= Math.exp(-dt * 3.2);
    inHand(this.hand, cam, this.x, this.y - .185, -.62); const jig = this.phase === 'shake' ? this.e : 0; this.tube.rotation.set(.34 + this.vy * .25, 0, clamp(-this.vx * .5, -.5, .5) + Math.sin(t * 31) * .03 * jig); this.sticks.position.y = Math.abs(Math.sin(t * 24)) * .014 * jig; this.sticks.rotation.y = Math.sin(t * 19) * .05 * jig;
    if (this.phase === 'shake') {
      if (this.e > .22) { this.p = Math.min(1, this.p + dt * this.e * .42); this.nt -= dt; if (this.nt <= 0) { this.nt = .035 + Math.random() * .05; a.sfx('rattle', Math.min(1, this.e)); } }
      const up = smooth(.45, 1, this.p) * .11; this.lot.rotation.copy(this.tube.rotation); this.lot.rotation.z -= .1 * smooth(.4, 1, this.p); this.lot.position.set(0, .125 + up, .012).applyEuler(this.tube.rotation); if (this.p >= 1) { this.phase = 'fall'; this.t = 0; this.from = this.lot.position.clone(); this.r0 = this.lot.rotation.clone(); a.sfx('pop'); this.ctx.refresh(); }
    } else if (this.phase === 'fall') { this.t += dt; const q = this.t; this.lot.position.set(this.from.x + q * .16, this.from.y + q * .42 - q * q * 1.15, this.from.z + q * .12); this.lot.rotation.set(this.r0.x + q * 3, this.r0.y + q * 2, this.r0.z - q * 7); if (q > .86) { this.phase = 'done'; this.lot.visible = false; a.sfx('stick'); const i = draw(LOTS, 'lot'), [rank, name, line, todo] = LOTS[i]; setTimeout(() => { if (this.on && this.phase === 'done') { a.sfx('paper'); this.ctx.slip(`<div class="lot"><p class="no">第${num(i + 1)}签</p><h3>${rank}</h3><h4>${esc(name)}</h4><p>${esc(line)}</p><p class="do"><b>宜</b>${esc(todo)}</p></div>`, [['lotagain', '再求一签'], ['leave', '收下祝福', 'go']], `${rank}，${name}。${line}`); } }, 650); this.ctx.refresh(); } }
  }
}

// ---------- the fortune cookie ----------
const A = .8, PH = 1.5; // the arc a folded cookie bends along
function half(sign) {
  const f = p => { const [x, y, z] = p, a = Math.atan2(x, y + A), ph = clamp(a, -PH, PH), rho = Math.hypot(x, y + A) - A, k = Math.abs(ph) / PH; let r = .5 * (1 - .3 * k * k); const inner = smooth(.05, -.12, rho), pinch = lerp(.12, 1, smooth(0, .5, Math.abs(ph))); r *= lerp(1, pinch, inner); const d = Math.hypot(rho, z * (1.08 - .25 * k)) - r; let s = Math.abs(d + .03) - .034; s = Math.max(s, (Math.abs(a) - PH - noise(z * 3, rho * 3) * .06) * .8); const gap = .016 + .1 * k * k * k, wz = z + noise(a * 2.2, 8) * .07; s = Math.max(s, -Math.max(Math.abs(wz) - gap, .12 - rho)); const jag = .05 * noise(y * 7, z * 7, 3) + .022 * noise(y * 23, z * 23, 5); return Math.max(s, sign * (jag - x)); }; // both halves share one ragged break
  const g = sculpt(f, [sign > 0 ? -.1 : -1.5, -1.36, -.62], [sign > 0 ? 1.5 : .1, .6, .62], 96), P = g.attributes.position, c = new Float32Array(P.count * 3), a = new THREE.Color('#e9b060'), b = new THREE.Color('#a85f22'), q = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), rim = smooth(.16, .02, Math.abs(z)) * smooth(.2, .42, Math.hypot(x, y + A) - A), ph = Math.abs(Math.atan2(x, y + A)) / PH; q.copy(a).lerp(b, clamp(smooth(.72, 1, ph) * .85 + rim * .8 + noise(x * 3, y * 3, z * 3) * .55 + smooth(.3, .62, noise(x * 19, y * 19, z * 19)) * .3)); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const wrapTex = () => canvasTex(canvas(512, 384, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.17)'; g.fillRect(0, 0, w, h); for (const x of [0, w - 46]) { g.fillStyle = 'rgba(255,255,255,.42)'; g.fillRect(x, 0, 46, h); g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 4; i < 46; i += 7) g.fillRect(x + i, 0, 2, h); } const r = rng(9); for (let i = 0; i < 60; i++) { const x = 50 + r() * (w - 100), y = r() * h, L = 30 + r() * 110, a = (r() - .5) * 1.4; g.strokeStyle = `rgba(255,255,255,${.12 + r() * .5})`; g.lineWidth = .6 + r() * 3.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * .5 + 8, y + Math.sin(a) * L * .5 - 8, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); } g.fillStyle = 'rgba(190,40,30,.92)'; g.beginPath(); g.arc(w * .5, h * .69, 34, 0, TAU); g.fill(); g.fillStyle = '#fbe6b4'; g.font = '46px "Yuji Syuku","Noto Serif JP",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('福', w * .5, h * .695); }));
function bag(sign) { // one side of the pillow pack, front and back, torn along the middle
  const pos = [], uv = [], idx = [], nx = 22, ny = 20, Wd = 1.75, H = 1.15; for (const f of [1, -1]) { const b = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, u = i / nx, x = sign * u * Wd + (u < .02 ? noise(v * 9, 2) * .07 + noise(v * 31, 4) * .03 : 0), e = Math.max(0, 1 - Math.pow(Math.abs(x) / 1.52, 4)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v), 2.6))); const cr = noise(x * 4, v * 5, f * 3) * .07 + noise(x * 11, v * 12, f) * .025; pos.push(x, v * H * (1 - .1 * (1 - Math.pow(x / Wd, 2))) + (u > .97 ? noise(v * 30) * .02 : 0) - .22, f * (e * .66 + cr * e)); uv.push(.5 + x / Wd / 2, f > 0 ? .5 + v / 2 : .68 + v * .32); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i, c = a + nx + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export class Cookie {
  constructor(scene, ctx) {
    this.ctx = ctx; this.on = false; const crust = interior(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .35, clearcoatRoughness: .4, side: THREE.DoubleSide })), film = interior(new THREE.MeshPhysicalMaterial({ map: wrapTex(), transparent: true, roughness: .12, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide, depthWrite: false })); this.film = film;
    const G = [half(-1), half(1)], W = [bag(-1), bag(1)]; const make = () => { const g = new THREE.Group(), c = G.map(q => new THREE.Mesh(q, crust)), w = W.map(q => { const m = new THREE.Mesh(q, film); m.renderOrder = 7; return m; }); g.add(...c, ...w); return { g, c, w }; };
    const r = make(); this.rest = r.g; r.c.forEach(m => { m.castShadow = true; }); r.g.scale.setScalar(.036); r.g.rotation.set(-1.15, 0, .5); r.g.position.set(-3.6 + .44, FL + .052, -9.2 - .13); scene.add(r.g); const r2 = make(); r2.g.scale.setScalar(.036); r2.g.rotation.set(-1.2, .1, -.6); r2.g.position.set(-3.6 + .53, FL + .05, -9.2 - .02); scene.add(r2.g); this.spare = r2.g; this.box = new THREE.Box3(V(-3.24, FL, -9.42), V(-2.99, FL + .13, -9.13));
    const h = make(); this.hand = h.g; this.c = h.c; this.w = h.w; h.g.visible = false; scene.add(h.g);
    const st = new THREE.PlaneGeometry(1.7, .24, 24, 1), p = st.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.2) * .07); st.computeVertexNormals(); this.strip = new THREE.Mesh(st, interior(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9, emissive: '#fff6e4', emissiveIntensity: .3, map: canvasTex(canvas(512, 72, (g, w, q) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, q); g.fillStyle = '#b5392c'; for (let i = 0; i < 9; i++) g.fillRect(70 + i * 42, 30, 30, 11); })) }))); h.g.add(this.strip);
    this.N = 60; this.crumb = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.035), crust.clone(), this.N); this.crumb.material.vertexColors = false; this.crumb.material.color.set('#d99b4c'); this.crumb.frustumCulled = false; h.g.add(this.crumb); this.bits = [...Array(this.N)].map(() => ({ p: V(), v: V(), r: V(), s: 0 })); this.reset();
  }
  hit(r) { return r.ray.intersectsBox(this.box); }
  reset() { this.stage = 0; this.p = 0; this.want = 0; this.auto = false; this.t = 0; this.open = 0; this.apart = 0; this.eat = 0; this.n = 0; this.strip.visible = false; this.bits.forEach(b => { b.s = 0; }); this.c.forEach(m => { m.visible = true; }); }
  enter() { this.on = true; this.hand.visible = true; this.rest.visible = false; this.reset(); } exit() { this.on = false; this.hand.visible = false; this.rest.visible = true; this.ctx.slip(null); }
  down() { this.pull = 0; } move(dx) { if (this.stage > 1 || this.auto) return; this.pull = (this.pull || 0) + dx; this.want = clamp(Math.abs(this.pull) / (Math.min(innerWidth, 900) * .24)); } up() { if (this.want < 1 && !this.auto) this.want = 0; }
  go() { if (this.stage < 2) this.auto = true; }
  burst(n, v) { let k = 0; for (const b of this.bits) if (b.s <= 0 && k++ < n) { b.p.set((Math.random() - .5) * .2, (Math.random() - .5) * .8, (Math.random() - .5) * .5); b.v.set((Math.random() - .5) * v, Math.random() * v * .8, (Math.random() - .2) * v * .6); b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.s = .4 + Math.random() * 1.1; } }
  tick(t, dt, cam) {
    if (!this.on) return; const a = this.ctx.audio; this.t += dt; if (this.auto && this.stage < 2) this.want = Math.min(1, this.want + dt * 1.25); const was = this.p; this.p = damp(this.p, this.want, 16, dt); if (this.want >= 1 && this.p > .97) this.p = 1;
    if (this.stage === 0) { this.n += Math.abs(this.p - was); if (this.n > .05) { this.n = 0; a.sfx('crinkle', .6 + this.p * .4); } if (this.p >= 1) { this.stage = 1; this.p = this.want = this.pull = 0; this.auto = false; this.open = .0001; a.sfx('tear'); this.ctx.refresh(); } }
    else if (this.stage === 1) { if (Math.abs(this.p - was) > .012 && Math.random() < .25) a.sfx('creak'); if (this.p >= 1) { this.stage = 2; this.want = 0; this.auto = false; this.apart = .0001; a.sfx('crack'); this.burst(this.N, 4.6); this.strip.visible = true; this.ctx.refresh(); const i = draw(TIPS, 'tip'); setTimeout(() => { if (this.on && this.stage === 2) { a.sfx('paper'); this.ctx.slip(`<div class="tipslip"><i>福</i><p>${esc(TIPS[i])}</p></div>`, [['eat', '吃掉饼干'], ['cookieagain', '再拆一块'], ['leave', '收好纸条', 'go']], TIPS[i]); } }, 1250); } }
    if (this.open) this.open = Math.min(1, this.open + dt * 1.1); if (this.apart) this.apart = damp(this.apart, 1, 4.2, dt);
    const s = .066, bob = Math.sin(t * 1.4) * .0022; inHand(this.hand, cam, 0, -.014 + bob, -.56); this.hand.scale.setScalar(s); this.hand.rotateX(.48); this.hand.rotateY(Math.sin(t * .7) * .07);
    const tear = this.stage === 0 ? this.p : 0, fly = this.open * this.open; [-1, 1].forEach((q, i) => { const w = this.w[i]; w.visible = this.open < 1; w.position.set(q * (tear * .16 + this.open * 1.9), -fly * 3.4, this.open * .6); w.rotation.set(this.open * 1.2, q * tear * .28, -q * (tear * .05 + this.open * 1.1)); });
    const bend = this.stage === 1 ? this.p : 0, ap = this.apart, e = this.eat; [-1, 1].forEach((q, i) => { const c = this.c[i]; c.position.set(q * (bend * .05 + ap * .98), bend * .02 - ap * .1 + Math.sin(t * 1.2 + i * 2) * .02 * ap - e * .25, ap * .05); c.rotation.set(ap * .25, -q * ap * .55, -q * (bend * .16 + ap * .42)); c.scale.setScalar(Math.max(.001, 1 - e)); c.visible = e < .98; });
    if (this.biting) { this.eat = Math.min(1, this.eat + dt * .9); if (this.eat >= 1) this.biting = false; }
    this.strip.position.set(0, -.28 + ap * .34, .1 + ap * .25); this.strip.scale.set(.3 + ap * .75, 1, 1); this.strip.rotation.z = -.06 + Math.sin(t * 1.1) * .03;
    const o = this._o ||= new THREE.Object3D(); this.bits.forEach((b, i) => { if (b.s > 0) { b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); b.r.x += dt * 7; b.r.y += dt * 5; if (b.p.y < -5) b.s = 0; } o.position.copy(b.p); o.rotation.set(b.r.x, b.r.y, b.r.z); o.scale.setScalar(Math.max(.0001, b.s)); o.updateMatrix(); this.crumb.setMatrixAt(i, o.matrix); }); this.crumb.instanceMatrix.needsUpdate = true;
  }
  bite() { if (this.stage === 2 && !this.biting && this.eat < 1) { this.biting = true; this.ctx.audio.sfx('crunch'); this.burst(30, 2.6); } }
}
