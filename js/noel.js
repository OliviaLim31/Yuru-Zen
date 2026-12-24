// Christmas edition: snow drifting over the garden and settling on everything that faces the sky, a great tree where the big stone stands,
// and a yukidaruma one rolls from the snow and dresses oneself. Turned on and off with the tree button; the snowman is kept.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, damp, smooth, rng, store, canvas, canvasTex } from './util.js';
import { xmas } from './props.js';
import { groundY, ISLAND_RINGS, sdPond } from './garden.js';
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

// ---- decorating the tree: colours, tanzaku wishes, and gifts to open ----
export const DECO = {
  leaf: ['树色', [['pine', '松绿'], ['frost', '霜白'], ['sakura', '樱粉'], ['gold', '金箔'], ['navy', '藏青']]],
  ball: ['彩球', [['akakin', '红金'], ['silver', '银蓝'], ['peach', '粉白'], ['murasaki', '紫金'], ['wa', '朱黑金']]],
  light: ['灯光', [['warm', '暖黄'], ['cool', '冷白'], ['iro', '彩色'], ['pink', '樱粉'], ['off', '关灯']]],
};
const LEAF = { frost: '#d8cdd8', sakura: '#ee97ae', gold: '#b88f3e', navy: '#2d4a6e' };
const BALL = { akakin: ['#b01d18', '#e2ac45', '#f5e9dc'], silver: ['#9fb4c8', '#d9dee4', '#3f5f8f'], peach: ['#f0a8b8', '#f7ece6', '#d9a07a'], murasaki: ['#6b4c8a', '#e2ac45', '#efe3f2'], wa: ['#c8361f', '#1e1a19', '#e2ac45'] };
const LIGHT = { warm: [3.2, 2.0, .95], cool: [2.5, 2.8, 3.3], iro: [3, 3, 3], pink: [3.2, 1.55, 2.1], off: [.25, .22, .2] };
export const TZ = [['#7fa7c4', '青'], ['#d0675b', '赤'], ['#e8c766', '黄'], ['#f5f0e4', '白'], ['#9a83b6', '紫']];
const ink = c => (c === '#7fa7c4' || c === '#9a83b6' || c === '#d0675b') ? '#1f1a17' : '#2a221c';
export const GIFTS = [
  ['maneki', '招财猫', '举起的小手，愿来年福气满满', '<svg viewBox="0 0 120 120"><ellipse cx="60" cy="88" rx="30" ry="22" fill="#fbf8f1" stroke="#2b2522" stroke-width="2"/><circle cx="60" cy="52" r="26" fill="#fbf8f1" stroke="#2b2522" stroke-width="2"/><path d="M38 36 L40 18 L52 30Z M82 36 L80 18 L68 30Z" fill="#fbf8f1" stroke="#2b2522" stroke-width="2" stroke-linejoin="round"/><path d="M41 21 L48 29 L42 31Z" fill="#f2a3a8"/><path d="M50 52q4-4 8 0M62 52q4-4 8 0" stroke="#2b2522" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M57 60q3 3 6 0" stroke="#2b2522" stroke-width="2" fill="none"/><path d="M36 74 h48" stroke="#c4302b" stroke-width="5"/><circle cx="60" cy="80" r="6" fill="#e2ac45" stroke="#a87b22"/><path d="M86 62 q14-12 10-30" stroke="#2b2522" stroke-width="2" fill="#fbf8f1"/><ellipse cx="94" cy="34" rx="8" ry="9" fill="#fbf8f1" stroke="#2b2522" stroke-width="2"/><circle cx="46" cy="44" r="5" fill="#e2ac45" opacity=".8"/><circle cx="76" cy="66" r="5" fill="#2b2522" opacity=".8"/></svg>'],
  ['daruma', '达摩', '先点上一只眼睛，许一个愿望', '<svg viewBox="0 0 120 120"><path d="M60 14c26 0 40 22 40 50 0 26-18 42-40 42S20 90 20 64c0-28 14-50 40-50z" fill="#c4302b"/><ellipse cx="60" cy="56" rx="24" ry="22" fill="#f8efe2"/><circle cx="50" cy="54" r="7" fill="#fff" stroke="#2b2522" stroke-width="2"/><circle cx="50" cy="54" r="3.5" fill="#2b2522"/><circle cx="70" cy="54" r="7" fill="#fff" stroke="#2b2522" stroke-width="2"/><path d="M42 44q8-6 14 0M64 44q8-6 14 0" stroke="#2b2522" stroke-width="3" fill="none"/><path d="M48 66q12 8 24 0" stroke="#2b2522" stroke-width="2" fill="none"/><text x="60" y="96" font-size="16" text-anchor="middle" fill="#e2ac45" font-family="Yuji Syuku,serif">福</text></svg>'],
  ['omamori', '御守', '平安御守，护你一路顺遂', '<svg viewBox="0 0 120 120"><path d="M60 8 v18" stroke="#e2ac45" stroke-width="3"/><path d="M48 18 q12-10 24 0" stroke="#e2ac45" stroke-width="3" fill="none"/><path d="M38 30 h44 v70 l-22 10 l-22-10z" fill="#3b5a8c"/><path d="M38 30 l22 10 l22-10" fill="#2e476f"/><rect x="50" y="46" width="20" height="46" rx="2" fill="#f5ecd8"/><text x="60" y="64" font-size="13" text-anchor="middle" fill="#2b2522" font-family="Yuji Syuku,serif">御</text><text x="60" y="84" font-size="13" text-anchor="middle" fill="#2b2522" font-family="Yuji Syuku,serif">守</text><path d="M40 98 q20 12 40 0" stroke="#e2ac45" stroke-width="2" fill="none" opacity=".7"/></svg>'],
  ['furin', '风铃', '夏天的风，先送给冬天的你', '<svg viewBox="0 0 120 120"><path d="M60 6 v14" stroke="#6b5a4a" stroke-width="2"/><path d="M34 52 q0-32 26-32 q26 0 26 32z" fill="#e8f2f4" stroke="#8fb3bf" stroke-width="2"/><path d="M42 40 q6-10 14-4 q8 8 16 0" stroke="#c4302b" stroke-width="3" fill="none"/><circle cx="66" cy="32" r="3" fill="#3f7a5a"/><path d="M60 52 v18" stroke="#6b5a4a" stroke-width="1.6"/><rect x="50" y="70" width="20" height="40" rx="2" fill="#f3d7a2" stroke="#c9a565"/><text x="60" y="94" font-size="12" text-anchor="middle" fill="#2b2522" font-family="Yuji Syuku,serif">涼</text></svg>'],
  ['mikan', '蜜柑', '冬天就要和蜜柑一起窝在被炉里', '<svg viewBox="0 0 120 120"><circle cx="52" cy="70" r="30" fill="#f29a2e"/><circle cx="44" cy="60" r="8" fill="#f7b75c" opacity=".7"/><path d="M52 40 q4-8 12-10" stroke="#4d6b33" stroke-width="3" fill="none"/><path d="M62 32 q14-6 20 4 q-12 6-20-4z" fill="#5f8a3e"/><circle cx="86" cy="84" r="18" fill="#f5a63c"/><path d="M86 66 l2-6" stroke="#4d6b33" stroke-width="3"/></svg>'],
  ['konpeito', '金平糖', '一颗一颗，都是小小的甜', '<svg viewBox="0 0 120 120"><path d="M36 40 h48 l-6 66 h-36z" fill="#eef5f6" stroke="#9fb7bd" stroke-width="2" opacity=".9"/><rect x="34" y="30" width="52" height="12" rx="3" fill="#c4302b"/>' + [[48, 60, '#f2a3a8'], [62, 66, '#f7e08a'], [74, 58, '#a8d5c3'], [54, 80, '#c9b5e6'], [68, 84, '#f2a3a8'], [50, 96, '#fff'], [66, 98, '#a8d5c3'], [58, 70, '#fff']].map(([x, y, c]) => `<path d="M${x} ${y - 6}l2 4 4-1-2 4 3 3-4 1-1 4-3-3-3 3-1-4-4-1 3-3-2-4 4 1z" fill="${c}"/>`).join('') + '</svg>'],
  ['taiyaki', '鲷鱼烧', '热乎乎的，小心烫', '<svg viewBox="0 0 120 120"><path d="M20 62 q18-30 56-26 l22-12 l-4 22 q8 8 0 18 l6 22 l-24-12 q-36 8-56-12z" fill="#d9944a" stroke="#9c5f26" stroke-width="2"/><circle cx="34" cy="56" r="3.5" fill="#5a3416"/><path d="M48 46 q6 8 0 16 M60 44 q6 10 0 20 M72 44 q6 10 0 20" stroke="#b5732f" stroke-width="2" fill="none"/><path d="M28 70 q6 4 12 2" stroke="#5a3416" stroke-width="2" fill="none"/><path d="M50 24 q4-8 0-14 M62 26 q4-8 0-14" stroke="#c9c2b8" stroke-width="2" fill="none" opacity=".7"/></svg>'],
  ['kokeshi', '木芥子', '一个安安静静的小伙伴', '<svg viewBox="0 0 120 120"><circle cx="60" cy="36" r="22" fill="#f6e7cf"/><path d="M38 34 q2-22 22-22 q20 0 22 22 q-6-10-22-10 q-16 0-22 10z" fill="#1e1a19"/><circle cx="40" cy="30" r="5" fill="#c4302b"/><circle cx="80" cy="30" r="5" fill="#c4302b"/><path d="M50 40 q3 2 6 0 M64 40 q3 2 6 0" stroke="#1e1a19" stroke-width="2" fill="none"/><circle cx="60" cy="48" r="2" fill="#c4302b"/><path d="M44 58 h32 l4 50 h-40z" fill="#f6e7cf"/><path d="M44 66 h32" stroke="#c4302b" stroke-width="4"/><circle cx="52" cy="84" r="6" fill="#c4302b"/><circle cx="68" cy="92" r="5" fill="#3f7a5a"/><path d="M42 104 h36" stroke="#c4302b" stroke-width="4"/></svg>'],
  ['temari', '手鞠', '彩线一圈一圈，绕成圆满', '<svg viewBox="0 0 120 120"><circle cx="60" cy="62" r="40" fill="#2e3d68"/>' + [0, 1, 2, 3, 4, 5].map(i => `<path d="M60 22 L${60 + Math.cos(i / 6 * 6.283) * 40} ${62 + Math.sin(i / 6 * 6.283) * 40} L60 102" stroke="${['#c4302b', '#e2ac45', '#f2a3a8'][i % 3]}" stroke-width="3" fill="none" opacity=".9"/>`).join('') + '<circle cx="60" cy="62" r="12" fill="none" stroke="#f5f0e4" stroke-width="4"/><circle cx="60" cy="62" r="40" fill="none" stroke="#e2ac45" stroke-width="2"/></svg>'],
];
// a wrapping paper pattern for each of the three gifts under the tree
const PAPER = [['#b8322c', '#e9c46a', 'asanoha'], ['#2e3d68', '#e8e2d0', 'seigaiha'], ['#3e6a4b', '#e2ac45', 'ichimatsu']];
function paperTex([bg, fg, kind]) { return canvasTex(canvas(256, 256, c => { c.fillStyle = bg; c.fillRect(0, 0, 256, 256); c.strokeStyle = fg; c.fillStyle = fg; c.lineWidth = 2; c.globalAlpha = .55;
  if (kind === 'seigaiha') for (let y = -32; y < 290; y += 32) for (let x = (y / 32 % 2) * 32 - 64; x < 300; x += 64) for (const r of [30, 22, 14]) { c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.stroke(); }
  else if (kind === 'ichimatsu') { c.globalAlpha = .25; for (let y = 0; y < 256; y += 32) for (let x = (y / 32 % 2) * 32; x < 256; x += 64) c.fillRect(x, y, 32, 32); }
  else for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) { c.beginPath(); for (const [a, b] of [[0, 0], [64, 64], [64, 0], [0, 64]]) { c.moveTo(x + 32, y + 32); c.lineTo(x + a, y + b); } c.moveTo(x, y + 32); c.lineTo(x + 64, y + 32); c.moveTo(x + 32, y); c.lineTo(x + 32, y + 64); c.stroke(); } }), { repeat: true }); }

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
    this.tm = {}; const near = (m, h) => { const q = new THREE.Color(h); return m.color && Math.abs(m.color.r - q.r) + Math.abs(m.color.g - q.g) + Math.abs(m.color.b - q.b) < .02; }; for (const [o, c] of keep) { if (near(o, '#b01d18')) this.tm.red = c; else if (near(o, '#e2ac45')) this.tm.gold = c; else if (near(o, '#f5e9dc')) this.tm.pearl = c; }
    this.tree.traverse(o => { if (o.isInstancedMesh && o.instanceColor && o.material?.isMeshStandardMaterial) { this.leaf = o; this.leaf0 = o.instanceColor.array.slice(); } else if (o.isInstancedMesh && o.material?.isMeshBasicMaterial) { o.material = o.material.clone(); this.bulbs = o; } });
    this.deco = { leaf: 'pine', ball: 'akakin', light: 'warm', ...(st.deco || {}) }; this.tz = st.tz || []; this.gift = st.gift || null; this.dcat = 'leaf';
    this.tzG = new THREE.Group(); this.tree.add(this.tzG); this.tzM = []; this.tzs();
    this.gifts(); this.decorate();
    this.manG = null; this.ball = null; this.show();
  }
  save() { store.set('noel', { on: this.on, man: this.man, deco: this.deco, tz: this.tz, gift: this.gift }); }
  toggle() { this.on = !this.on; this.save(); if (this.giftG) this.giftG.visible = this.on; if (this.on) { this.gifts(); this.flakes.visible = this.tree.visible = true; this.snowCover(); this.place(); } this.show(); return this.on; }
  // the rock nearest the middle of the big island makes way for the tree
  place() { const [cx, cz] = ISLAND_RINGS[0], E = this.ctx.gEdit; this.placed = true; let best = null, bd = 1.3; for (const it of E.items) if (it.id.startsWith('rock')) { const d = Math.hypot(it.x - cx, it.z - cz); if (d < bd) { bd = d; best = it; } }
    if (this.rock && this.rock !== best) this.rock.o.visible = true; this.rock = best; const x = best ? best.x : cx, z = best ? best.z : cz; this.tree.position.set(x, groundY(x, z) - .03, z); this.tree.rotation.y = .4; this.gifts(); }
  // snow settles on whatever faces up out of doors; the house's rooms are left as they are
  snowCover() { const inside = new Set(), box = new THREE.Box3(), c = V(), indoor = o => { box.setFromObject(o); box.getCenter(c); return Math.abs(c.x) < 13.5 && c.z < -7.55 && c.z > -14.5 && c.y < 3.1; };
    this.scene.traverse(o => { if (o.isMesh && indoor(o)) for (const m of [o.material].flat()) inside.add(m); });
    this.scene.traverse(o => { if (!o.isMesh || o === this.flakes) return; for (const m of [o.material].flat()) { if (!m || this.done.has(m) || !m.isMeshStandardMaterial || m.transparent || m.userData.noSnow || isInterior(m) || inside.has(m)) continue; this.done.add(m);
      const pb = m.onBeforeCompile, pk = m.customProgramCacheKey, SN = this.SN; m.onBeforeCompile = function (s, r) { pb?.call(this, s, r); if (!s.fragmentShader.includes('#include <normal_fragment_maps>')) return; s.uniforms.uSnow = SN; s.fragmentShader = 'uniform float uSnow;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SNOW_GLSL); };
      m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|snow'; }; m.needsUpdate = true; } }); }
  decorate() { const D = this.deco, L = this.leaf, a = L.instanceColor.array, c = new THREE.Color();
    if (D.leaf === 'pine') a.set(this.leaf0); else { // the needles' texture is green, so divide it out: the colour that shows is the one asked for
      const T = this.texAvg ||= (() => { const img = L.material.map?.image, cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); let r = 0, g = 0, b = 0, n = 0; try { x.drawImage(img, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } } catch (e) {} return n ? new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace) : new THREE.Color(.1, .2, .08); })();
      const lum = i => this.leaf0[i] * .3 + this.leaf0[i + 1] * .55 + this.leaf0[i + 2] * .15; let mean = 0; for (let i = 0; i < a.length; i += 3) mean += lum(i); mean /= a.length / 3;
      const t = new THREE.Color(LEAF[D.leaf]); for (let i = 0; i < a.length; i += 3) { const f = clamp(lum(i) / mean, .7, 1.3); a[i] = t.r / Math.max(T.r, .02) * f; a[i + 1] = t.g / Math.max(T.g, .02) * f; a[i + 2] = t.b / Math.max(T.b, .02) * f; } } L.instanceColor.needsUpdate = true;
    const [r, g, p] = BALL[D.ball]; this.tm.red?.color.set(r); this.tm.gold?.color.set(g); this.tm.pearl?.color.set(p); const metal = D.ball === 'silver' ? .8 : .75; if (this.tm.gold) this.tm.gold.metalness = D.ball === 'wa' ? .2 : metal;
    const B = this.bulbs; if (B) { B.material.color.setRGB(...LIGHT[D.light]); if (D.light === 'iro') { const P = ['#ff6b5e', '#ffd45e', '#7fd6ff', '#9dff8a', '#ff9be0'], k = new THREE.Color(); for (let i = 0; i < B.count; i++) B.setColorAt(i, k.set(P[i % 5])); } else if (B.instanceColor) for (let i = 0; i < B.count; i++) B.setColorAt(i, c.set('#ffffff')); if (B.instanceColor) B.instanceColor.needsUpdate = true; } }
  setDeco(k, v) { this.deco[k] = v; this.save(); this.decorate(); }
  // tanzaku: a narrow washi strip with a wish brushed down it, hung from a bough by a thread
  tzTex(t, col) { return canvasTex(canvas(128, 448, (c, w, h) => { const r = rng(t.length * 7 + 3); c.fillStyle = col; c.fillRect(0, 0, w, h); for (let i = 0; i < 320; i++) { c.strokeStyle = `rgba(255,255,255,${r() * .22})`; c.lineWidth = r() + .3; c.beginPath(); const x = r() * w, y = r() * h; c.moveTo(x, y); c.lineTo(x + r.range(-8, 8), y + r.range(-14, 14)); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(w / 2, 22, 6, 0, TAU); c.fill(); c.fillStyle = ink(col); c.textAlign = 'center'; c.textBaseline = 'middle'; const ch = [...t].slice(0, 12), fs = Math.min(42, 380 / Math.max(ch.length, 1)); c.font = `${fs}px "Yuji Syuku","Noto Serif SC",serif`;
    if (ch.length <= 7) ch.forEach((q, i) => c.fillText(q, w / 2, 60 + fs / 2 + i * fs * 1.05)); else { const half = Math.ceil(ch.length / 2), f2 = Math.min(40, 380 / half); c.font = `${f2}px "Yuji Syuku","Noto Serif SC",serif`; ch.forEach((q, i) => c.fillText(q, i < half ? w * .68 : w * .32, 60 + f2 / 2 + (i % half) * f2 * 1.05)); } })); }
  tzs() { for (const m of this.tzM) this.tzG.remove(m.g); this.tzM = []; const Y0 = .62, Y1 = 2.92, rad = y => lerp(.98, .05, Math.pow((y - Y0) / (Y1 - Y0), .86));
    this.tz.forEach((z, i) => { const q = (i * .618 + .13) % 1, y = lerp(.95, 2.35, q), a = .4 + Math.PI / 2 + (i % 2 ? 1 : -1) * (.12 + ((i * .37) % 1) * .95), R = rad(y) * .97 + .02, g = new THREE.Group(); g.position.set(Math.cos(a) * R, y, Math.sin(a) * R); g.rotation.y = -a + Math.PI / 2; this.tzG.add(g);
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(.0018, .0018, .06, 4), std('tz-thread', { color: '#c8b28a', roughness: .9 })); thread.position.y = -.03; g.add(thread);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.095, .33).translate(0, -.165, 0), new THREE.MeshStandardMaterial({ map: this.tzTex(z.t, z.c), roughness: .85, side: THREE.DoubleSide })); m.material.userData.noSnow = true; m.position.y = -.06; m.castShadow = true; g.add(m); m.userData.tz = i; this.tzM.push({ g, m, ph: i * 1.7 }); }); }
  hang(t, c) { t = t.trim(); if (!t) return false; this.tz.push({ t, c }); if (this.tz.length > 16) this.tz.shift(); this.save(); this.tzs(); return true; }
  unhang(i) { this.tz.splice(i, 1); this.save(); this.tzs(); }
  hitTz(ray) { const h = ray.intersectObjects(this.tzM.map(z => z.m), false)[0]; return h ? h.object.userData.tz : -1; }
  hitTree(ray) { if (!this.on) return false; const p = this.tree.position; return ray.ray.intersectsBox(new THREE.Box3(V(p.x - 1.5, p.y, p.z - 1.5), V(p.x + 1.5, p.y + 4.7, p.z + 1.5))); }
  // three gifts wait under the tree each day, each one something different
  gifts() { const day = new Date().toDateString(); if (this.gift?.day !== day) { const r = rng(Date.now() % 100000), pool = GIFTS.map((_, i) => i); this.gift = { day, open: [0, 0, 0], pick: [0, 1, 2].map(() => pool.splice(r() * pool.length | 0, 1)[0]), got: this.gift?.got || 0 }; this.save(); }
    if (this.giftG) this.scene.remove(this.giftG); const G = this.giftG = new THREE.Group(); G.visible = this.on; this.scene.add(G); this.box = [];
    const cord = std('mizuhiki-gold', { color: '#e2ac45', metalness: .7, roughness: .3 }), cord2 = std('mizuhiki-red', { color: '#c4302b', roughness: .4 }), inner = std('gift-in', { color: '#f3ead7', roughness: .9 });
    [[-.85, 1.45, .34, .22, -.3], [.05, 1.75, .28, .3, .2], [.92, 1.5, .3, .18, .5]].forEach(([dx, dz, w, h, ry], i) => { const g = new THREE.Group(), x = this.tree.position.x + dx, z = this.tree.position.z + dz; g.position.set(x, groundY(x, z) - .01, z); g.rotation.y = ry; G.add(g);
      const pm = std('paper' + i, { map: paperTex(PAPER[i]), roughness: .75 }), base = new THREE.Mesh(new THREE.BoxGeometry(w, h * .82, w), [pm, pm, inner, pm, pm, pm]); base.position.y = h * .41; base.castShadow = base.receiveShadow = true; g.add(base);
      const lid = new THREE.Group(); lid.position.y = h * .82; g.add(lid); const top = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * .2, w * 1.04), pm); top.position.y = h * .1 - .01; top.castShadow = true; lid.add(top);
      const c = i === 1 ? cord2 : cord; for (const [sx, sz] of [[w * 1.06, .012], [.012, w * 1.06]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, .008, sz), c); b.position.y = h * .2; lid.add(b); }
      for (const s of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(.035, .006, 6, 18), c); loop.position.set(s * .036, h * .2 + .022, 0); loop.rotation.set(Math.PI / 2 - .6, 0, s * .5); lid.add(loop); } // an awaji knot of mizuhiki cord
      const shine = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), std('gift-glow', { color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 1.4 })); shine.position.y = h * .7; shine.visible = false; g.add(shine);
      const open = !!this.gift.open[i]; if (open) { lid.visible = false; shine.visible = false; } this.box.push({ g, lid, base, shine, open, t: open ? 2 : -1, h }); }); }
  hitGift(ray) { if (!this.on || !this.giftG) return -1; const h = ray.intersectObjects(this.giftG.children, true)[0]; if (!h) return -1; let o = h.object; while (o.parent !== this.giftG) o = o.parent; const i = this.box.findIndex(b => b.g === o); return i >= 0 && !this.box[i].open ? i : -1; }
  unwrap(i) { const b = this.box[i]; if (!b || b.open) return null; b.open = true; b.t = 0; b.shine.visible = true; this.gift.open[i] = 1; this.gift.got++; this.save(); return GIFTS[this.gift.pick[i]]; }
  // ---- skating on the frozen pond ----
  // the ice the skater may cross: the pond less a margin at the rim, and under the bridge only where it arches high
  iceSd(x, z) { let d = sdPond(x, z) + .42; for (const s of [-1, 1]) { const bx = Math.abs(x + 7.35 - s * 1.8) - 1.05, bz = Math.abs(z - 1.2) - .82, br = Math.hypot(Math.max(bx, 0), Math.max(bz, 0)) + Math.min(Math.max(bx, bz), 0); d = Math.max(d, -br); } /* the bridge's two ends; under its high middle one can duck through */ for (const [a, b, r] of [[-7.1, 2.4, .55], [-6.65, 2.05, .4], [-9.0, 3.9, .52]]) d = Math.max(d, r - Math.hypot(x - a, z - b)); return d; } // the stones standing in the pond are in the way too
  hitPond(ray) { if (!this.on) return false; const p = V(); return !!ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), .1), p) && sdPond(p.x, p.z) < -.1; }
  get skateSpot() { const S = this.sk; return { n: '冰上', z: 'garden', p: [S.x, -.1 + 1.5, S.z], l: [S.x + Math.sin(S.yaw) * 3, .7, S.z + Math.cos(S.yaw) * 3], f: 62, yaw: 0, pit: [0, 0], zoom: [1, 1] }; }
  skateStart() { this.sk = { x: -5.75, z: 3.0, yaw: -1.62, v: 0, steer: 0, keys: {}, kick: 0, last: null, ink: 0 }; this.ctx.garden.ice.ctx.lineCap = 'round'; return this.skateSpot; }
  skateKey(code, down) { const k = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'f' }[code]; if (!k || !this.sk) return false; this.sk.keys[k] = down; return true; }
  skateTick(dt, spot, live) { const S = this.sk; if (!S || !live) return; const K = S.keys, A = this.ctx.audio;
    // pushing off: a long glide each stride; braking scrapes; turning is easier when moving
    S.kick -= dt; if (K.f && S.kick <= 0) { S.v = Math.min(3.4, S.v + 1.05 * (1 - S.v / 4.2)); S.kick = .62; A?.sfx('skate'); S.bob = 1; }
    if (K.b && S.v > .05) { S.v *= Math.exp(-2.4 * dt); if ((S.scr = (S.scr || 0) - dt) <= 0) { A?.sfx('scrape'); S.scr = .35; } }
    S.v *= Math.exp(-.1 * dt); const turn = ((K.r ? 1 : 0) - (K.l ? 1 : 0)) * (1.1 + S.v * .35) * dt + S.steer; S.steer = 0; S.yaw -= turn;
    const nx = S.x + Math.sin(S.yaw) * S.v * dt, nz = S.z + Math.cos(S.yaw) * S.v * dt;
    if (this.iceSd(nx, nz) < 0) { S.x = nx; S.z = nz; } else { // the rim: glance off it and lose some speed
      const e = .02, gx = this.iceSd(nx + e, nz) - this.iceSd(nx - e, nz), gz = this.iceSd(nx, nz + e) - this.iceSd(nx, nz - e), gl = Math.hypot(gx, gz) || 1, dx = Math.sin(S.yaw), dz = Math.cos(S.yaw), d = (dx * gx + dz * gz) / gl, rx = dx - 2 * d * gx / gl, rz = dz - 2 * d * gz / gl;
      S.yaw = Math.atan2(rx, rz); S.v *= .45; if (S.v > .4) A?.sfx('pop'); }
    // the blade's line, drawn into the ice
    const I = this.ctx.garden.ice; if (S.v > .2) { const [px, py] = I.at(S.x + Math.cos(S.yaw) * .06, S.z - Math.sin(S.yaw) * .06); if (S.last) { const c = I.ctx; c.strokeStyle = `rgba(255,255,255,${Math.min(.5, .15 + S.v * .1)})`; c.lineWidth = 1.6; c.beginPath(); c.moveTo(...S.last); c.lineTo(px, py); c.stroke(); S.ink += dt; if (S.ink > .1) { I.tex.needsUpdate = true; S.ink = 0; } } S.last = [px, py]; } else S.last = null;
    S.bob = Math.max(0, (S.bob || 0) - dt * 2.4); const duck = (1 - smooth(.45, 1.15, Math.abs(S.z - 1.2))) * (1 - smooth(.6, 1.1, Math.abs(S.x + 7.35))), h = lerp(1.5, .4, duck) - Math.sin(S.bob * Math.PI) * .05, sw = Math.sin(this.t0 = (this.t0 || 0) + dt * (1.2 + S.v)) * .02 * Math.min(1, S.v);
    spot.p[0] = S.x + Math.cos(S.yaw) * sw; spot.p[1] = -.1 + h; spot.p[2] = S.z - Math.sin(S.yaw) * sw; spot.l[0] = S.x + Math.sin(S.yaw) * 3; spot.l[1] = lerp(.7, .32, duck); spot.l[2] = S.z + Math.cos(S.yaw) * 3; }
  show() { if (this.manG) { this.scene.remove(this.manG); this.manG = null; } if (this.man && this.on && this.stage !== 'roll1' && this.stage !== 'roll2') { const g = this.manG = snowman(this.stage === 'dress' ? { ...this.man, ...this.look } : this.man); g.position.set(this.man.x, groundY(this.man.x, this.man.z) - .02, this.man.z); g.rotation.y = this.man.r; this.scene.add(g); } }
  hitMan(ray) { if (!this.manG || !this.on) return false; const b = new THREE.Box3().setFromObject(this.manG); return ray.ray.intersectsBox(b); }
  // making one
  get spot() { const { x, z } = MAN_AT; return { n: '雪地', z: 'garden', p: [x + .55, 1.7, z + 3.05], l: [x - .05, .25, z - .25], f: 46, yaw: .5, pit: [-.15, .3], zoom: [.7, 1.2], small: 1 }; }
  get treeSpot() { const p = this.tree.position; return { n: '圣诞树', z: 'garden', p: [p.x - 1.1, 1.35, p.z + 5.6], l: [p.x, 1.3, p.z], f: 62, yaw: .6, pit: [-.2, .35], zoom: [.65, 1.2], small: 1 }; }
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
    const want = this.on ? 1 : 0; this.k = damp(this.k, want, want ? 1.2 : 2.4, dt); if (!this.on && this.k < .01 && this.flakes.visible) { this.flakes.visible = this.tree.visible = false; if (this.giftG) this.giftG.visible = false; if (this.rock) this.rock.o.visible = true; }
    this.SN.value = this.k * .9; if (this.ctx.garden?.ice) this.ctx.garden.ice.u.value = this.k; this.U.uA.value = this.k; this.U.uT.value = t; this.U.uPx.value = sizePx; this.U.uC.value.setScalar(lerp(1, .62, this.ctx.night?.() || 0));
    if (this.on && this.rock) this.rock.o.visible = false; if (this.on && this.rock && !this.ctx.gEdit.items.includes(this.rock)) this.place(); // the garden was rebuilt: find the stone again
    for (const z of this.tzM) z.g.rotation.z = Math.sin(t * 1.3 + z.ph) * .06; // tanzaku sway in the wind
    for (const b of this.box || []) if (b.t >= 0 && b.t < 2) { b.t += dt; const e = smooth(0, 1, b.t / .9); b.lid.position.y = b.h * .82 + e * .55; b.lid.rotation.set(e * 1.2, 0, e * .6); b.lid.position.x = e * .25; b.lid.visible = b.t < 1.1; b.shine.scale.setScalar(.4 + Math.sin(Math.min(b.t, 1.6) / 1.6 * Math.PI) * 1.4); if (b.t >= 1.6) b.shine.visible = false; }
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
