// One settings sheet, opened from the first page and from inside the garden.
import { store } from './util.js';

export const DEFAULTS = { tune: 'mix', master: 70, music: 70, amb: 70, fx: 70, water: 70, birds: 70, rain: 0, fire: 0, knock: 70, wind: 0, fall: 2, q: 'auto', sens: 50, flow: 0, stay: 2 };
const CHIPS = {
  tune: ['音乐', [['mix', '筝与钢琴'], ['piano', '钢琴'], ['koto', '筝'], ['box', '八音盒'], ['bowl', '颂钵'], ['none', '无']]],
  fall: ['落叶与花瓣', [[0, '无'], [1, '少'], [2, '适中'], [3, '多']]],
  q: ['画质', [['auto', '自动'], ['low', '流畅'], ['mid', '均衡'], ['high', '精细']]],
};
const chips = k => `<div class="pick" role="group" aria-label="${CHIPS[k][0]}"><h4>${CHIPS[k][0]}</h4><div>${CHIPS[k][1].map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="false">${n}</button>`).join('')}</div></div>`;
const bar = (k, n) => `<label class="slide" for="o-${k}"><span>${n}</span><input type="range" id="o-${k}" data-k="${k}" min="0" max="100" step="1"><output for="o-${k}"></output></label>`;

export class Settings {
  constructor(el, onChange) {
    this.el = el; this.v = { ...DEFAULTS, ...store.get('settings', {}) }; this.on = onChange;
    const quick = el.querySelector('#quick'); el.innerHTML = `<div class="sheet2" role="dialog" aria-modal="true" aria-labelledby="o-t"><header><h2 id="o-t">设置</h2><button id="o-x">收起</button></header><div class="body">
      <section id="o-q"></section><section><h3>声音</h3>${chips('tune')}${bar('master', '总音量')}${bar('music', '音乐')}${bar('amb', '环境声')}${bar('fx', '动作声')}<h4>庭院里的声音</h4>${[['water', '流水'], ['birds', '鸟与虫'], ['knock', '竹筒'], ['rain', '细雨'], ['fire', '炉火'], ['wind', '风']].map(a => bar(...a)).join('')}</section>
      <section><h3>庭院</h3>${chips('fall')}${chips('q')}${bar('sens', '转动灵敏度')}</section><button id="o-r">全部恢复默认</button></div></div>`; el.querySelector('#o-q').prepend(quick);
    el.addEventListener('input', e => { const k = e.target.dataset.k; if (k) this.set(k, +e.target.value); });
    el.addEventListener('click', e => { if (e.target === el) return this.close(); const b = e.target.closest('button'); if (!b) return; if (b.id === 'o-x') return this.close(); if (b.id === 'o-r') { this.v = { ...DEFAULTS }; store.set('settings', this.v); this.draw(); for (const k in this.v) this.on(k, this.v[k], true); return; } const { k, v } = b.dataset; if (k) this.set(k, isNaN(+v) ? v : +v); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') return this.close(); if (e.key === 'Tab') { const f = [...el.querySelectorAll('button,input,[tabindex]')].filter(x => x.id === 'arc' || x.offsetParent), a = document.activeElement; if (e.shiftKey && a === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } } });
    this.draw();
  }
  set(k, v) { this.v[k] = v; store.set('settings', this.v); this.on(k, v); this.draw(); }
  draw() { for (const b of this.el.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(this.v[b.dataset.k]) === b.dataset.v); for (const i of this.el.querySelectorAll('input[data-k]')) { const v = this.v[i.dataset.k]; i.value = v; i.style.setProperty('--f', v + '%'); i.nextElementSibling.textContent = v; } }
  open() { this.back = document.activeElement; this.draw(); this.el.hidden = false; this.el.querySelector('.body').scrollTop = 0; this.el.querySelector('#o-x').focus({ preventScroll: true }); }
  close() { this.el.hidden = true; this.back?.focus?.({ preventScroll: true }); this.back?.blur?.(); }
  get shown() { return !this.el.hidden; }
}
