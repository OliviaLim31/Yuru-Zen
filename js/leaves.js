// Maple leaves drifting down over the opening picture.
// Runs in a worker so the fall stays smooth while the garden is being built; the page uses it directly where that is not possible.
(function (G) {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const PAL = [['#ffb03a', '#f0501a', '#b81a10'], ['#ff8f3a', '#e2301a', '#96120e'], ['#ffd25a', '#f58a22', '#cf3d14'], ['#ff6a3a', '#cf1d18', '#7d0f10'], ['#ffc04a', '#ec6a1c', '#a82312']];
  const surface = (w, h) => G.OffscreenCanvas ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  function sprite(pal, blur, lit) { // one momiji leaf: seven narrow lobes, light at the heart
    const S = 160, c = surface(S, S), g = c.getContext('2d'); g.translate(S / 2, S * .56); if (blur && 'filter' in g) g.filter = `blur(${blur}px)`;
    const L = [[0, 70, 12], [.62, 66, 11], [-.62, 66, 11], [1.2, 52, 9], [-1.2, 52, 9], [1.86, 30, 6], [-1.86, 30, 6]], gr = g.createRadialGradient(0, -6, 3, 0, -6, 70); gr.addColorStop(0, pal[0]); gr.addColorStop(.42, pal[1]); gr.addColorStop(1, pal[2]);
    const p = new Path2D(); for (const [a, l, w] of L) { const s = Math.sin(a), k = -Math.cos(a), P = (d, o) => [s * d - k * o, k * d + s * o]; p.moveTo(...P(-4, 0)); for (const q of [1, -1]) { const A = [[.34, w], [.40, w * .78], [.56, w * .86], [.61, w * .58], [.76, w * .5], [.8, w * .3], [1, 0]]; if (q > 0) { p.quadraticCurveTo(...P(l * .12, w * .5), ...P(l * A[0][0], A[0][1])); for (const [d, o] of A.slice(1)) p.lineTo(...P(l * d, o)); } else { for (const [d, o] of [...A].reverse()) p.lineTo(...P(l * d, -o)); p.quadraticCurveTo(...P(l * .12, -w * .5), ...P(-4, 0)); } } p.closePath(); }
    g.strokeStyle = pal[2]; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(3, 20, -3, 40); g.stroke(); g.fillStyle = gr; g.fill(p);
    g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(255,226,150,.55)'; g.lineWidth = 1.1; for (const [a, l] of L) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * l * .86, -Math.cos(a) * l * .86); g.stroke(); } const sh = g.createLinearGradient(-50, -60, 50, 50); if (lit) { sh.addColorStop(0, 'rgba(255,236,170,.55)'); sh.addColorStop(.6, 'rgba(255,200,90,.12)'); } else { sh.addColorStop(0, 'rgba(70,6,10,.12)'); sh.addColorStop(1, 'rgba(50,4,10,.5)'); } g.fillStyle = sh; g.fillRect(-S, -S, S * 2, S * 2); return c;
  }
  G.fallLeaves = function (cv) {
    const g = cv.getContext('2d'); let W = 1, H = 1, D = 1, s = 1, x0 = 0, on = true, last = 0, t = 0; const sp = PAL.map(p => [0, 1.6, 4].map(b => [sprite(p, b, 0), sprite(p, b, 1)])), L = [];
    const spawn = (q, first) => { const d = q.d = Math.pow(Math.random(), 1.25); q.sz = (19 + 40 * d) * (Math.random() < .08 ? 1.45 : 1); q.v = 24 + 40 * d; q.k = Math.random() * PAL.length | 0; q.b = d > .82 ? 2 : d > .6 || d < .1 ? 1 : 0; q.a = rnd(14, 40) * (.5 + d); q.w = rnd(.55, 1.05); q.ph = rnd(0, TAU); q.fw = rnd(.5, 1.25); q.fp = rnd(0, TAU); q.r = rnd(0, TAU); q.rv = rnd(-.35, .35); q.dr = rnd(-16, 5); q.rest = 0; q.o = 1;
      q.x = rnd(.02, 1.12); q.gy = 472 + 205 * d + rnd(-8, 8); q.y = first ? rnd(-40, q.gy - 20) : rnd(-150, -40); return q; };
    const size = m => { W = m.w; H = m.h; D = m.d; x0 = m.x; s = Math.max(W / 1320, H / 800); cv.width = W * D; cv.height = H * D; const n = W < 700 ? 18 : 36; while (L.length < n) L.push(spawn({}, true)); L.length = n; L.sort((a, b) => a.d - b.d); };
    const draw = now => { if (!on) return; (G.requestAnimationFrame || (f => setTimeout(() => f(performance.now()), 16)))(draw); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; t += dt; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const gw = W - x0, wind = Math.sin(t * .21) * 9 + Math.sin(t * .083 + 2) * 8, Y = y => H / 2 + (y - 400) * s;
      for (const q of L) { const c = Math.cos(t * q.w + q.ph); if (!q.rest) { q.y += q.v * (.5 + .5 * Math.abs(c)) * dt; q.x += (q.dr + wind * (.4 + q.d)) * s * dt / gw; q.r += q.rv * dt; if (q.x * gw > .16 * 949 * s && q.x * gw < .52 * 949 * s && q.gy < 604) q.gy = 604 + q.d * 60; if (q.y >= q.gy) { q.y = q.gy; q.rest = t; q.life = rnd(5, 10); } } else if (t - q.rest > q.life) { q.o -= dt * .5; if (q.o <= 0) { spawn(q); continue; } }
        const hgt = q.gy - q.y, air = clamp(hgt / 46), sw = Math.sin(t * q.w + q.ph) * q.a * s * clamp(hgt / 90), x = x0 + q.x * gw + sw, y = Y(q.y), z = q.sz * s / 130 * 2, A = sp[q.k][q.b];
        if (hgt < 130) { g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = .34 * (1 - hgt / 130) * q.o; g.fillStyle = '#3a2414'; g.beginPath(); g.ellipse(x + (6 + hgt * .5) * s * .6, Y(q.gy) + 2.5 * s, q.sz * s * (.5 + hgt / 260), q.sz * s * .15, 0, 0, TAU); g.fill(); }
        const flip = Math.cos(t * q.fw + q.fp), fl = .22 + .78 * Math.abs(flip), tilt = c * .55, rot = q.r + tilt * air, flat = .36 + .64 * air, sx = (fl * air + (1 - air)) * z, co = Math.cos(rot), si = Math.sin(rot);
        g.setTransform(D * co * sx, D * si * sx * flat, -D * si * z, D * co * z * flat, D * x, D * (y - 2 * s)); const li = clamp(.5 + .5 * flip * air); g.globalAlpha = q.o; g.drawImage(A[0], -40, -44.8, 80, 80); g.globalAlpha = q.o * li; g.drawImage(A[1], -40, -44.8, 80, 80); }
      g.globalAlpha = 1; };
    return { size, start() { last = performance.now(); draw(last); }, stop() { on = false; } };
  };
  if (typeof WorkerGlobalScope !== 'undefined' && G instanceof WorkerGlobalScope) { let f; G.onmessage = e => { const m = e.data; if (m.cv) { f = G.fallLeaves(m.cv); f.size(m); f.start(); } else if (m.stop) { f?.stop(); G.close(); } else f?.size(m); }; }
})(typeof self !== 'undefined' ? self : window);
