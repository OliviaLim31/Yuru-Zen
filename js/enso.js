// The focus timer's face: a circle drawn with one breath of the brush, closing as the time goes by. Colours are old Japanese dye names.
import { TAU, canvas, lerp, smooth, noise, rng } from './util.js';

// [ring by day, ring by night]
const DYE = { focus: ['#2d5c86', '#a9cbe6'] /* 藍 indigo */, short: ['#7a9140', '#cbdc98'] /* 抹茶 matcha */, long: ['#c05a78', '#f6bccb'] /* 紅梅 plum */ };
const SZ = 720, A0 = TAU * .31, SWEEP = TAU * .965, made = new Map();

function stroke(col) { // many hairs side by side: wet where the brush lands, dry and split where it leaves
  if (made.has(col)) return made.get(col); const c = canvas(SZ, SZ, g => {
    const r = rng(23), n = 190, N = 260; g.strokeStyle = col; g.lineJoin = 'round';
    for (let j = 0; j < n; j++) { const u = j / (n - 1) * 2 - 1, own = r(), late = own * .022 * (1 + u * u), tone = r.range(.3, .62); g.globalAlpha = tone; g.lineWidth = r.range(.7, 1.3); let on = false; g.beginPath();
      for (let i = 0; i <= N; i++) { const t = i / N, w = 27 * smooth(-.04, .03, t) * lerp(1.12, .62, smooth(.1, 1, t)) * (1 + noise(t * 5, 3) * .22), dry = smooth(.3, 1, t) * .95 + Math.abs(u) ** 6 * .3, hair = .5 + .5 * noise(j * .42, t * 3.2 + own) + (own - .5) * .5;
        if (t < late || hair < dry * .8) { on = false; continue; } const a = A0 + SWEEP * t, R = 313 + noise(Math.cos(a) * 1.3, Math.sin(a) * 1.3, 7) * 9 - t * 7 + u * w, x = SZ / 2 + Math.cos(a) * R, y = SZ / 2 + Math.sin(a) * R; on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } g.stroke(); }
  }); made.set(col, c); return c;
}

export function enso(cv, kind, night, part) { // part: 0 only the faint trace, 1 the whole circle
  const c = stroke(DYE[kind][night ? 1 : 0]), g = cv.getContext('2d'), m = SZ / 2; if (cv.width !== SZ) cv.width = cv.height = SZ; g.clearRect(0, 0, SZ, SZ); g.globalAlpha = part < 1 ? .2 : 1; g.drawImage(c, 0, 0); g.globalAlpha = 1; if (part >= 1 || part <= 0) return;
  g.save(); g.beginPath(); g.moveTo(m, m); g.arc(m, m, SZ, A0 - .1, A0 + SWEEP * part); g.closePath(); g.clip(); g.drawImage(c, 0, 0); g.restore();
}

// one persimmon for every round of focus; four of them earn the long rest
export const kaki = n => [0, 1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i < n ? 'ripe' : ''}" aria-hidden="true"><path class="f" d="M12 7.2c5.4-1.5 9.4 1.1 9.4 6 0 4.9-4.2 8.3-9.4 8.3s-9.4-3.4-9.4-8.3c0-4.9 4-7.5 9.4-6z"/><path class="l" d="M12 8.6c-1.5 1.7-4.1 1.9-6.1.6 1.7-.5 2.7-1.400 3.200-2.800C10 5.600 11 5.200 11.3 4.900V2.7h1.5v2.200c.4.300 1.300.7 2.100 1.5.5 1.400 1.5 2.300 3.200 2.800-2 1.300-4.600 1.100-6.1-.6z"/></svg>`).join('');
