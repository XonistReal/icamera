// Contact sheets: every picture of one roll laid out on the thing it was shot on. Film lies in strips on black photo paper,
// tape gets a card for its case, digital an index print, and bent looks sit on a circuit board. Drawn here, no pictures loaded.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Contact = (() => {
  const FONT = '"Saira Semi Condensed","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif', clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dice = s => () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff, seedOf = t => { let s = 7; for (const c of String(t)) s = (Math.imul(s, 31) + c.charCodeAt(0)) & 0x7fffffff; return s || 1; };
  const box = (x, a, b, w, h, r) => { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const say = (x, t, a, b, px, o = {}) => { x.font = `${o.w || 600} ${px}px ${FONT}`; x.fillStyle = o.c || '#fff'; x.textAlign = o.a || 'left'; x.textBaseline = o.b || 'alphabetic'; o.max ? x.fillText(t, a, b, o.max) : x.fillText(t, a, b); };
  // What the sheet is made of, by the kind of look.
  const STYLE = { film: 'strip', tape: 'card', digi: 'index', bent: 'board' };
  const two = n => String(n).padStart(2, '0'), clock = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

  // roll: {name, cat, mono, of, time, taken}; frames: [{n, img, w, h, time}], img null for a frame that is missing.
  // Gives {canvas, cells: [{n, x, y, w, h}]} in the dots of the canvas.
  function draw({ roll, frames, width = 1200, per = 6, maxPx = 14e6 }) {
    const style = STYLE[roll.cat] || 'strip', asp = frames.filter(f => f.img).map(f => f.w / f.h).sort((a, b) => a - b), a0 = asp.length ? asp[asp.length >> 1] : .75, n = Math.max(1, Math.min(per, frames.length)); if (a0 > 1.15) per = Math.max(2, Math.round(per * .6)); if (style !== 'strip') per = Math.min(per, Math.max(3, frames.length));
    let plan = LAY[style](width, per, a0, frames, roll), k = Math.min(1, Math.sqrt(maxPx / (plan.W * plan.H))); if (k < 1) plan = LAY[style](Math.floor(width * k), per, a0, frames, roll); // phones refuse very large pictures
    const c = document.createElement('canvas'); c.width = plan.W; c.height = Math.ceil(plan.H); const x = c.getContext('2d'); if (!x) throw new Error('Ran out of picture memory'); x.imageSmoothingQuality = 'high'; plan.paint(x); return { canvas: c, cells: plan.cells };
  }
  const put = (x, f, a, b, w, h, bg) => { x.fillStyle = bg; x.fillRect(a, b, w, h); if (!f.img) return; const k = Math.min(w / f.w, h / f.h), p = f.w * k, q = f.h * k; x.drawImage(f.img, a + (w - p) / 2, b + (h - q) / 2, p, q); };
  const under = r => `${r.taken < r.of ? `${r.taken} of ${r.of}` : r.of} pictures, ${new Date(r.time).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`;

  const LAY = {
    // Portrait pictures stand upright on the strip, as half-frame cameras take them; wide ones use the full frame.
    strip(W, per, a0, frames, roll) {
      const U = W * .945, gap = .07, h = U / (per * (Math.min(a0, 1.5) + gap) + .16), edge = .125 * h, perf = .125 * h, near = .03 * h, tall = h + 2 * (edge + perf + near), rows = [[]]; let used = 0;
      for (const f of frames) { const w = (f.img ? f.w / f.h : a0) * h, go = w + gap * h; if (used + go > U - .1 * h && rows[rows.length - 1].length) { rows.push([]); used = 0; } rows[rows.length - 1].push([f, used + .11 * h, w]); used += go; }
      const head = W * .115, step = tall + .075 * h, H = head + rows.length * step + W * .03, cells = [], r = dice(seedOf(roll.name + roll.time)), tilt = rows.map(() => [(r() - .5) * .006, (r() - .5) * W * .006]), X0 = (W - U) / 2, ink = roll.mono ? '#d9d6cd' : '#f2a540';
      rows.forEach((row, i) => { for (const [f, a, w] of row) cells.push({ n: f.n, x: X0 + tilt[i][1] + a, y: head + i * step + edge + perf + near, w, h }); });
      return { W, H, cells, paint(x) {
        x.fillStyle = '#050505'; x.fillRect(0, 0, W, H); label(x, roll, W, head);
        rows.forEach((row, i) => {
          x.save(); x.translate(X0 + tilt[i][1] + U / 2, head + i * step + tall / 2); x.rotate(tilt[i][0]); x.translate(-U / 2, -tall / 2); const full = i < rows.length - 1, last = row[row.length - 1], L = full ? U : Math.min(U, last[1] + last[2] + .13 * h);
          const g = x.createLinearGradient(0, 0, 0, tall); g.addColorStop(0, '#34302b'); g.addColorStop(.5, '#1c1916'); g.addColorStop(1, '#2e2a26'); x.fillStyle = g; x.fillRect(0, 0, L, tall);
          x.fillStyle = 'rgba(255,240,215,.16)'; x.fillRect(0, 0, L, Math.max(1, h * .006)); x.fillRect(0, tall - Math.max(1, h * .006), L, Math.max(1, h * .006));
          x.fillStyle = '#000'; for (let a = .06 * h; a < L - .09 * h; a += .198 * h) for (const b of [edge, tall - edge - perf]) { box(x, a, b, .092 * h, perf, .022 * h); x.fill(); }
          const px = edge * .78; row.forEach(([f, a, w], j) => {
            const b = edge + perf + near; put(x, f, a, b, w, h, '#0b0a09'); say(x, String(f.n), a + w * .06, tall - edge * .2, px * 1.12, { c: ink, w: 700 }); if (w > h * .6) say(x, `${f.n}A`, a + w * .62, tall - edge * .2, px * .86, { c: ink });
            x.fillStyle = ink; x.beginPath(); const q = a + w * .06 + px * 1.5; x.moveTo(q, tall - edge * .82); x.lineTo(q + px * .55, tall - edge * .52); x.lineTo(q, tall - edge * .22); x.fill();
            if (j % 2 === 0) say(x, roll.name.toUpperCase(), a + w * .06, edge * .8, px * .92, { c: ink, max: h * 1.35 }); else { let m = seedOf(f.n + roll.name), e = a + w * .3; x.fillStyle = ink; for (let q = 0; q < 14; q++) { m = (Math.imul(m, 1103515245) + 12345) & 0x7fffffff; const bar = px * (.09 + .1 * ((m >> 9) & 1)); x.fillRect(e, edge * .2, bar, edge * .62); e += bar + px * (.09 + .09 * ((m >> 12) & 1)); } }
          }); x.restore();
        });
      } };
    },
    card(W, per, a0, frames, roll) {
      const P = W * .04, head = W * .2, cw = (W - 2 * P) / per, iw = cw * .9, ih = iw / clamp(a0, .7, 1.5), ch = ih + cw * .23, rows = Math.ceil(frames.length / per), H = head + rows * ch + P * .8, cells = frames.map((f, i) => ({ n: f.n, x: P + (i % per) * cw + cw * .05, y: head + Math.floor(i / per) * ch, w: iw, h: ih }));
      return { W, H, cells, paint(x) {
        const r = dice(5), g = x.createLinearGradient(0, 0, W * .3, H); g.addColorStop(0, '#f6ecd3'); g.addColorStop(1, '#e8d8b4'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 1500; i++) { x.fillStyle = r() > .5 ? 'rgba(120,80,30,.07)' : 'rgba(255,255,255,.2)'; x.fillRect(r() * W, r() * H, W * .003 * (1 + r() * 3), W * .001); }
        ['#c8321f', '#e8742a', '#f0b13a', '#2d6d78'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, W * (.026 + i * .0135), W, W * .0105); });
        const my = W * .131, mx = W - P - W * .125; x.fillStyle = '#1b1815'; box(x, mx - W * .105, my - W * .04, W * .23, W * .08, W * .009); x.fill(); for (const d of [-.052, .072]) { x.fillStyle = '#4b2e20'; x.beginPath(); x.arc(mx + W * d, my, W * (d < 0 ? .034 : .024), 0, 7); x.fill(); x.fillStyle = '#efe6d2'; x.beginPath(); x.arc(mx + W * d, my, W * .0125, 0, 7); x.fill(); x.fillStyle = '#1b1815'; for (let i = 0; i < 6; i++) { x.save(); x.translate(mx + W * d, my); x.rotate(i * 1.047); x.fillRect(-W * .0014, -W * .0125, W * .0028, W * .005); x.restore(); } }
        say(x, roll.name, P, W * .131, W * .055, { c: '#2c2119', w: 700, max: W * .64 }); say(x, under(roll), P, W * .167, W * .026, { c: '#6b5137', max: W * .64 }); x.fillStyle = 'rgba(60,90,120,.35)'; x.fillRect(P, W * .181, W - 2 * P, Math.max(1, W * .0012));
        frames.forEach((f, i) => { const c = cells[i]; x.fillStyle = 'rgba(70,40,10,.3)'; x.fillRect(c.x + c.w * .012, c.y + c.w * .02, c.w, c.h); put(x, f, c.x, c.y, c.w, c.h, '#15110d'); const y = c.y + c.h + cw * .125; say(x, String(f.n).padStart(3, '0'), c.x, y, cw * .105, { c: '#a8301c', w: 700 }); if (f.time) say(x, clock(f.time), c.x + c.w, y, cw * .092, { c: '#5a4530', a: 'right' }); x.fillStyle = 'rgba(60,90,120,.3)'; x.fillRect(c.x, y + cw * .035, c.w, Math.max(1, W * .001)); });
      } };
    },
    index(W, per, a0, frames, roll) {
      const P = W * .035, head = W * .135, cw = (W - 2 * P) / per, iw = cw * .92, ih = iw / clamp(a0, .7, 1.5), ch = ih + cw * .2, rows = Math.ceil(frames.length / per), H = head + rows * ch + P * .7, cells = frames.map((f, i) => ({ n: f.n, x: P + (i % per) * cw + cw * .04, y: head + Math.floor(i / per) * ch, w: iw, h: ih }));
      return { W, H, cells, paint(x) {
        x.fillStyle = '#fbfcfc'; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#22577f'); g.addColorStop(.6, '#5c97bd'); g.addColorStop(1, '#cfe2ec'); x.fillStyle = g; x.fillRect(0, 0, W, W * .1);
        say(x, roll.name, P + W * .062, W * .054, W * .044, { c: '#fff', w: 700, max: W * .7 }); say(x, under(roll), P + W * .062, W * .083, W * .0235, { c: '#e6f1f7', max: W * .7 });
        x.save(); x.translate(P, W * .022); x.fillStyle = '#f1f5f7'; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * .033, 0); x.lineTo(W * .045, W * .013); x.lineTo(W * .045, W * .058); x.lineTo(0, W * .058); x.fill(); x.fillStyle = '#c8952c'; for (let i = 0; i < 4; i++) x.fillRect(W * (.005 + i * .0085), W * .005, W * .0055, W * .014); x.restore();
        frames.forEach((f, i) => { const c = cells[i]; put(x, f, c.x, c.y, c.w, c.h, '#e4eaed'); const y = c.y + c.h + cw * .115; say(x, `100-${String(f.n).padStart(4, '0')}`, c.x, y, cw * .092, { c: '#1f2d36' }); if (f.time) say(x, clock(f.time), c.x + c.w, y, cw * .085, { c: '#6a7c88', a: 'right' }); });
      } };
    },
    board(W, per, a0, frames, roll) {
      const P = W * .04, head = W * .145, cw = (W - 2 * P) / per, iw = cw * .76, ih = iw / clamp(a0, .7, 1.5), ch = ih + cw * .27, rows = Math.ceil(frames.length / per), H = head + rows * ch + P * .5, cells = frames.map((f, i) => ({ n: f.n, x: P + (i % per) * cw + cw * .12, y: head + Math.floor(i / per) * ch + cw * .03, w: iw, h: ih }));
      return { W, H, cells, paint(x) {
        const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#17644a'); g.addColorStop(1, '#0c3f2f'); x.fillStyle = g; x.fillRect(0, 0, W, H); const r = dice(seedOf(roll.name)); x.lineWidth = W * .0032; x.lineJoin = 'round';
        for (const c of cells) for (let i = 0; i < 5; i++) { const y = c.y + c.h * (.14 + .18 * i), a = c.x + c.w, d = cw * (.06 + .024 * i), q = ch * (r() > .5 ? 1 : -1) * .3; x.strokeStyle = 'rgba(150,235,180,.22)'; x.beginPath(); x.moveTo(a, y); x.lineTo(a + d, y); x.lineTo(a + d + cw * .02, y + cw * .02 * Math.sign(q)); x.lineTo(a + d + cw * .02, y + q); x.stroke(); }
        x.strokeStyle = 'rgba(240,248,240,.85)'; x.lineWidth = W * .002; x.strokeRect(P * .5, P * .5, W - P, head - P * .9); say(x, roll.name, P, W * .078, W * .05, { c: '#f2f7ee', w: 700, max: W * .72 }); say(x, under(roll), P, W * .11, W * .024, { c: '#bfe0c6', max: W * .72 });
        for (let i = 0; i < 6; i++) { const a = W - P * 1.2 - i * W * .029, b = W * .07; x.fillStyle = '#d9b154'; x.beginPath(); x.arc(a, b, W * .0092, 0, 7); x.fill(); x.fillStyle = '#071d15'; x.beginPath(); x.arc(a, b, W * .0042, 0, 7); x.fill(); }
        x.lineCap = 'round'; [['#e8483a', 0, 3], ['#f0c22e', 1, 5]].forEach(([c, i, j]) => { const a = W - P * 1.2 - i * W * .029, b = W - P * 1.2 - j * W * .029, y = W * .07; for (const [s, l] of [['rgba(0,0,0,.35)', .0085], [c, .0062]]) { x.strokeStyle = s; x.lineWidth = W * l; x.beginPath(); x.moveTo(a, y); x.bezierCurveTo(a, y + W * .05, b, y + W * .05, b, y); x.stroke(); } }); x.lineCap = 'butt';
        frames.forEach((f, i) => { const c = cells[i], b = cw * .035, m = Math.max(4, Math.round(c.h / (cw * .11))); for (let k = 0; k < m; k++) { const y = c.y + c.h * (k + .5) / m - cw * .02; for (const [a, s] of [[c.x - b - cw * .045, 1], [c.x + c.w + b, -1]]) { x.fillStyle = '#b9b5ab'; x.fillRect(a, y, cw * .048, cw * .038); x.fillStyle = '#f3f0e6'; x.fillRect(a, y, cw * .048, cw * .011); } }
          x.fillStyle = 'rgba(0,0,0,.4)'; box(x, c.x - b, c.y - b + cw * .015, c.w + 2 * b, c.h + 2 * b, cw * .02); x.fill(); x.fillStyle = '#1b1a18'; box(x, c.x - b, c.y - b, c.w + 2 * b, c.h + 2 * b, cw * .02); x.fill(); put(x, f, c.x, c.y, c.w, c.h, '#0c0b0a'); say(x, `IC${f.n}`, c.x - b, c.y + c.h + cw * .145, cw * .1, { c: '#eef5ea', w: 700 }); });
      } };
    },
  };
  // The paper label at the top of a film sheet, stuck on slightly askew.
  function label(x, r, W, head) {
    x.save(); x.translate(W * .03, head * .16); x.rotate(-.005); const w = W * .6, h = head * .66; x.fillStyle = '#f4e8cc'; x.fillRect(0, 0, w, h); x.fillStyle = r.mono ? '#3a3733' : '#d8481c'; x.fillRect(0, 0, W * .012, h); x.fillStyle = 'rgba(120,80,30,.25)'; x.fillRect(W * .025, h * .62, w - W * .04, Math.max(1, W * .001));
    say(x, r.name, W * .025, h * .52, h * .47, { c: '#2c2119', w: 700, max: w - W * .04 }); say(x, under(r), W * .025, h * .88, h * .225, { c: '#6b5137', max: w - W * .04 }); x.restore(); say(x, 'Contact sheet', W * .97, head * .66, head * .2, { c: '#a59d8d', a: 'right' });
  }

  // A loop of red wax pencil round one picture. Wax skips over the paper, so it is many thin broken lines, a little different every time.
  function mark(x, c, seed) {
    const r = dice(seedOf('m' + seed)), W = Math.min(c.w, c.h), t = W * .055, cx = c.x + c.w / 2, cy = c.y + c.h / 2, a = c.w * (.5 + .02 * r()), b = c.h * (.49 + .02 * r()), p0 = -2.2 + r() * .8, wob = [r() * 6, r() * 6], N = 90, turns = 1.09 + r() * .06;
    x.save(); x.lineCap = 'butt'; x.strokeStyle = '#e5301d';
    for (let l = 0; l < 9; l++) { const o = (l / 8 - .5) * t; x.lineWidth = t / 9 * 1.35; x.globalAlpha = .62 + .3 * r(); let on = false; x.beginPath();
      for (let i = 0; i <= N; i++) { const u = i / N, g = p0 + u * turns * 6.2832, q = 2 / 3.4, cs = Math.cos(g), sn = Math.sin(g), drift = 1 - .045 * u + .012 * Math.sin(g * 2 + wob[0]) + .01 * Math.sin(g * 3 + wob[1]), X = cx + Math.sign(cs) * Math.abs(cs) ** q * (a * drift + o), Y = cy + Math.sign(sn) * Math.abs(sn) ** q * (b * drift + o); if (r() < (l === 0 || l === 8 ? .34 : .07)) { on = false; continue; } on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; } x.stroke(); }
    x.restore();
  }

  // What a roll comes in, drawn small: a film can, a cassette, a memory card, a chip. For the interface; the box is 64 by 60.
  const PACK = {
    film: '<path d="M39 17h21v32H39z" fill="#5a3a26" stroke="#120d09"/><path d="M39 20h21M39 46h21" stroke="#120d09" stroke-width="4" stroke-dasharray="2.6 2.4"/><path d="M8 14h31v38H8z" fill="#d8481c" stroke="#120d09"/><path d="M8 24h31v14H8z" fill="#f4e8cc"/><path d="M12 14v38" stroke="#fff" stroke-width="3" opacity=".35"/><path d="M34 14v38" stroke="#000" stroke-width="7" opacity=".22"/><path d="M5 10h37v6H5zM5 50h37v6H5z" fill="#cfc8bb" stroke="#120d09"/><path d="M6 11.5h35M6 51.5h35" stroke="#fff"/><path d="M17 3h13v7H17z" fill="#1d1915" stroke="#000"/><path d="M19 4v5" stroke="#8c857a" stroke-width="2"/>',
    tape: '<path d="M3 11h58v38H3z" fill="#27231f" stroke="#080605"/><path d="M4 12.5h56" stroke="#8c857a"/><path d="M8 15h48v10H8z" fill="#f4e8cc"/><path d="M8 15h48v3H8z" fill="#d8481c"/><path d="M12 28h40v17H12z" fill="#0c0a08" stroke="#5b534a"/><circle cx="22" cy="36.5" r="7" fill="#5a3525"/><circle cx="42" cy="36.5" r="5.5" fill="#5a3525"/><g fill="#efe6d2"><circle cx="22" cy="36.5" r="3.2"/><circle cx="42" cy="36.5" r="3.2"/></g>',
    digi: '<path d="M14 5h26l10 10v41H14z" fill="#2c4f6b" stroke="#0b151d"/><path d="M15.5 6.5h24" stroke="#9cc3dc"/><path d="M18 9h4v10h-4zM24 9h4v10h-4zM30 9h4v10h-4zM36 9h3.5v10H36z" fill="#e0b352"/><path d="M18 25h28v21H18z" fill="#eef3f5"/><path d="M18 25h28v5H18z" fill="#ff8a2a"/><path d="M22 35h17M22 40h11" stroke="#5c6b75" stroke-width="2"/>',
    bent: '<g stroke="#d9d4ca" stroke-width="3"><path d="M14 9v6M22 9v6M30 9v6M38 9v6M46 9v6M14 45v6M22 45v6M30 45v6M38 45v6M46 45v6"/></g><path d="M7 14h48v32H7z" fill="#191715" stroke="#000"/><path d="M8.5 15.5h45" stroke="#6f685d"/><circle cx="13" cy="39" r="2.5" fill="#3c3732"/><path d="M14 9C6-2 58-2 46 9" fill="none" stroke="#e8483a" stroke-width="3.5"/><path d="M22 51c2 11 30 10 24-2" fill="none" stroke="#f0c22e" stroke-width="3.5"/><path d="M21 26h22v9H21z" fill="#f4e8cc"/>',
  };
  return { draw, mark, pack: c => PACK[c] || PACK.film, STYLE };
})();
