// A small colour palette for the tray and the sand: a pad for depth and brightness, a strip for hue.
import { clamp } from './util.js';

export const isHex = s => /^#[0-9a-f]{6}$/i.test(s || '');
export function toHsv(hex) { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b); const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M : 0, M]; }
export function toHex(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return '#' + f(5) + f(3) + f(1); }

export const paletteHtml = (hex, extra) => `<div id="mix"><div id="pad" tabindex="0" role="slider" aria-label="深浅与明暗，用方向键调整" aria-valuetext="${hex}"><i></i></div><div class="mixer"><label for="hue"><span>色相</span><input id="hue" type="range" min="0" max="359" step="1"></label><div class="row"><label for="hex"><span>色码</span><input id="hex" maxlength="7" spellcheck="false" autocomplete="off" value="${hex}"></label>${extra}</div></div></div>`;

// live(hex) runs while the colour moves, done(hex) once it settles
export function bindPalette(hex, live, done) {
  const $ = i => document.getElementById(i), pad = $('pad'), hue = $('hue'), box = $('hex'); if (!pad) return; let [h, s, v] = toHsv(hex), on = false;
  const draw = typed => { const c = toHex(h, s, v); pad.style.setProperty('--h', `hsl(${h} 100% 50%)`); pad.firstChild.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%;background:${c}`; pad.setAttribute('aria-valuetext', c); hue.value = h; hue.style.setProperty('--h', `hsl(${h} 90% 50%)`); if (!typed) box.value = c; return c; };
  const at = e => { const r = pad.getBoundingClientRect(); s = clamp((e.clientX - r.left) / r.width); v = 1 - clamp((e.clientY - r.top) / r.height); live(draw()); };
  pad.addEventListener('pointerdown', e => { on = true; pad.setPointerCapture(e.pointerId); at(e); }); pad.addEventListener('pointermove', e => on && at(e)); const up = () => { if (on) { on = false; done(draw()); } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  pad.addEventListener('keydown', e => { const k = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, .03], ArrowDown: [0, -.03] }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); s = clamp(s + k[0]); v = clamp(v + k[1]); live(draw()); done(draw()); });
  hue.addEventListener('input', () => { h = +hue.value; live(draw()); }); hue.addEventListener('change', () => done(draw()));
  box.addEventListener('input', () => { let t = box.value.trim(); if (t && t[0] !== '#') t = '#' + t; if (isHex(t)) { [h, s, v] = toHsv(t); live(draw(true)); done(t.toLowerCase()); } }); box.addEventListener('keydown', e => { if (e.key === 'Enter') box.blur(); }); box.addEventListener('blur', () => draw());
  draw();
}
