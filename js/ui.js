// The camera body: everything you see and touch. Engines, device access and the picture pipeline live in the other files.
'use strict';
{
const $ = i => document.getElementById(i), body = $('cam'), reduced = matchMedia('(prefers-reduced-motion:reduce)');
const KINDS = [['film', 'Film', 0, 0, -45], ['tape', 'Tape', 1, 0, 45], ['digi', 'Digital', 1, 1, 135], ['bend', 'Bent', 0, 1, 225]];
// Two dial positions hide a pair: Bent has a digital and an analog board, Film a quick bench (film) and a crystal bench (emul).
const PAIRS = { bend: { keep: 'board', label: 'Circuit board', of: [['bend', 'Digital', 'camera chips', 'Bent digital', 'Digital board'], ['vbend', 'Analog', 'video signal', 'Bent analog', 'Analog board']] }, film: { keep: 'bench', label: 'Film bench', of: [['film', 'Quick', 'ready at once', 'Quick film', 'Quick film'], ['emul', 'Crystal', 'richer, takes a while', 'Crystal film', 'Crystal film']] } };
const bentFam = f => f === 'bend' || f === 'vbend', dialOf = f => f === 'vbend' ? 'bend' : f === 'emul' ? 'film' : f, paired = f => { const p = PAIRS[dialOf(f)]; return p && p.of.every(x => looksIn(x[0]).length) ? p : null; };
const kindName = f => { const p = paired(f); return p ? p.of.find(x => x[0] === f)[3] : (KINDS.find(k => k[0] === dialOf(f)) || [0, f])[1]; }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wait = ms => new Promise(r => setTimeout(r, ms));
const NS = 'http://www.w3.org/2000/svg', svg = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const icon = n => { const s = svg('svg', { 'aria-hidden': 'true' }), u = svg('use', { href: '#i-' + n }); s.append(u); return s; };
// h('button.key', {onclick, 'aria-label'}, ...children). Text is always added as text.
function h(tag, a, ...kids) {
  const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); if (t === 'button') e.type = 'button';
  for (const k in a || {}) { const v = a[k]; if (v == null || (v === false && !k.startsWith('aria'))) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true && !k.startsWith('aria') ? '' : v); }
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
const canvasOf = (w, ht) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(ht)); return c; };
const drop = c => { if (c) c.width = c.height = 1; };
const toBlob = (c, q) => new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('Ran out of memory making the picture')), 'image/jpeg', q));
const play = n => { try { IC.Sound && IC.Sound.play(n); } catch {} };
const buzz = n => { try { navigator.vibrate && navigator.vibrate(n); } catch {} };
const Cam = IC.Camera, land = matchMedia('(orientation:landscape)');

// ---------- settings ----------
const S = { kind: 'film', look: {}, tweaks: {}, mine: [], fav: [], video: false, after: false, sound: true, mic: true, date: false, shape: 'auto', timer: 0, facing: 'environment', big: false, rate: false, board: 'bend', bench: 'film', bath: true, told: false };
try { const o = JSON.parse(localStorage.getItem('icamera2')); if (o && typeof o === 'object') for (const k in S) if (o[k] != null && typeof o[k] === typeof S[k] && Array.isArray(o[k]) === Array.isArray(S[k])) S[k] = o[k]; } catch {}
// Saved settings may be old or damaged: keep only what still makes sense.
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o), text = t => typeof t === 'string' && t !== '', FAMS = ['film', 'emul', 'tape', 'digi', 'bend', 'vbend'];
S.mine = S.mine.filter(l => plain(l) && text(l.id) && l.id.startsWith('my-') && text(l.name) && FAMS.includes(l.family) && plain(l.params)); S.fav = S.fav.filter(text);
for (const k in S.tweaks) if (!plain(S.tweaks[k])) delete S.tweaks[k];
delete S.tweaks.guest;
if (!['auto', '3:4', '4:3', '1:1', '9:16'].includes(S.shape)) S.shape = 'auto'; if (![0, 3, 10].includes(S.timer)) S.timer = 0; if (S.facing !== 'user') S.facing = 'environment';
if (!KINDS.some(k => k[0] === dialOf(S.kind))) S.kind = 'film'; if (S.board !== 'vbend') S.board = 'bend'; if (S.bench !== 'emul') S.bench = 'film';
let saveT = 0; const keep = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); }, flush = () => { try { localStorage.setItem('icamera2', JSON.stringify(S)); } catch {} };
addEventListener('pagehide', flush);
if (IC.Sound) IC.Sound.enabled = S.sound; if (Cam) Cam.hiRes = S.big;
// Only settings an engine knows, inside its limits. A damaged saved look would otherwise stop the picture.
const goodWires = (f, list) => { const E = IC.engines[f], out = [], pin = n => Number.isInteger(n) && n >= 0 && n < 12, B = E.board || { outs: [], ins: [] };
  for (const w of Array.isArray(list) ? list : []) { if (!plain(w)) continue; if (f === 'bend') { if ((E.wireOps || []).some(o => o.key === w.op) && pin(w.a) && pin(w.b)) out.push({ op: w.op, a: w.a, b: w.b }); } else if (B.outs.some(o => o.key === w.a) && B.ins.some(o => o.key === w.b) && Number.isFinite(w.amt) && !out.some(x => x.a === w.a && x.b === w.b)) out.push({ a: w.a, b: w.b, amt: clamp(w.amt, -1, 1) }); }
  return out.slice(0, f === 'bend' ? 12 : 8); };
function tidy(f, p) { const o = {}; for (const c of controlsOf(f)) { const v = p[c.key]; if (c.options ? c.options.some(x => x[0] === v) : Number.isFinite(v)) o[c.key] = c.options ? v : clamp(v, c.min, c.max); } if (bentFam(f) && p.wires !== undefined) o.wires = goodWires(f, p.wires); return o; }

const allLooks = () => [...IC.looks.filter(l => IC.engines[l.family]), ...S.mine.filter(l => IC.engines[l.family])];
const looksIn = f => allLooks().filter(l => l.family === f);
let guest = null; // a look opened from a link, tried out before it is kept
const base = () => { if (guest && guest.family === S.kind) return guest; const l = looksIn(S.kind); return l.find(x => x.id === S.look[S.kind]) || l[0]; };
const controlsOf = f => (IC.engines[f] && IC.engines[f].controls) || [];
const tweaked = l => !!(l && S.tweaks[l.id] && Object.keys(S.tweaks[l.id]).length);
const tuned = l => ({ ...l, params: { ...l.params, ...(S.tweaks[l.id] || {}) } }), isMine = l => l.id.startsWith('my-');
for (const l of S.mine) if (IC.engines[l.family]) l.params = tidy(l.family, l.params);
for (const l of allLooks()) if (S.tweaks[l.id]) { S.tweaks[l.id] = tidy(l.family, S.tweaks[l.id]); if (!tweaked(l)) delete S.tweaks[l.id]; }
const defOf = (f, k) => k === 'wires' ? [] : (controlsOf(f).find(c => c.key === k) || {}).def;
// Every setting of a look written out, including the ones it leaves at their normal value.
const fullOf = l => { const o = {}; for (const c of controlsOf(l.family)) o[c.key] = c.def; if (bentFam(l.family)) o.wires = []; return structuredClone({ ...o, ...tuned(l).params }); };
// Turn the current look into these settings; only the differences are remembered.
function putParams(p) { const l = base(), t = {}; for (const k of new Set([...Object.keys(p), ...Object.keys(l.params)])) { const v = p[k] === undefined ? defOf(l.family, k) : p[k], was = l.params[k] === undefined ? defOf(l.family, k) : l.params[k]; if (v !== undefined && JSON.stringify(v) !== JSON.stringify(was)) t[k] = structuredClone(v); } if (Object.keys(t).length) S.tweaks[l.id] = t; else delete S.tweaks[l.id]; keep(); apply(); }
const snap = (c, v) => clamp(+(Math.round((v - c.min) / c.step) * c.step + c.min).toFixed(4), c.min, c.max);
// A tall shape turns wide when the picture itself is wide.
function shapeFor(l, w, ht) { let a = S.shape === 'auto' ? l.aspect || '3:4' : S.shape; const [x, y] = a.split(':').map(Number); if (w > ht && x < y) a = `${y}:${x}`; return a; }

// ---------- textures, drawn once ----------
function tile(w, ht, f) { const c = canvasOf(w, ht), x = c.getContext('2d'), im = x.createImageData(w, ht); f(im.data, w, ht); x.putImageData(im, 0, 0); return `url(${c.toDataURL()})`; }
const relief = (d, i, v) => { const o = v > 0 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = o; d[i + 3] = Math.min(255, Math.abs(v)); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function brushed(d, w, ht) { // long scratches: noise averaged along the rolling direction
  const n = new Float32Array(w);
  for (let y = 0; y < ht; y++) { const row = (rnd() - .5) * 15; let s = 0; const R = 26; for (let x = 0; x < w; x++) n[x] = rnd() - .5; for (let x = -R; x <= R; x++) s += n[(x + w) % w]; for (let x = 0; x < w; x++) { relief(d, (y * w + x) * 4, row + s * 4.5 + n[x] * 5); s += n[(x + R + 1) % w] - n[(x - R + w) % w]; } }
}
// Pebbled surface: rounded cells with creases between them, shaded from above.
const pebbled = (cell, depth, fine) => (d, w, ht) => {
  const N = Math.round(w / cell), P = []; for (let i = 0; i < N * N; i++) P.push([(i % N + .15 + .7 * rnd()) * cell, ((i / N | 0) + .15 + .7 * rnd()) * cell, .75 + rnd() * .5]); const H = new Float32Array(w * ht);
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) { let a = 1e9, b = 1e9; const cx = x / cell | 0, cy = y / cell | 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[((cy + j + N) % N) * N + (cx + i + N) % N]; let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, w - dx); dy = Math.min(dy, ht - dy); const q = Math.sqrt(dx * dx + dy * dy) * p[2]; if (q < a) { b = a; a = q; } else if (q < b) b = q; } const t = clamp((b - a) / (cell * .42), 0, 1); H[y * w + x] = t * t * (3 - 2 * t) + rnd() * fine; }
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) { const g = H[((y + 1) % ht) * w + x] - H[((y - 1 + ht) % ht) * w + x], c = H[y * w + x]; relief(d, (y * w + x) * 4, g * depth - (1 - Math.min(1, c)) * depth * .85); }
};
function board() { // copper tracks under solder mask; every track leaves the tile where it came in
  const c = canvasOf(960, 960), x = c.getContext('2d'); x.scale(2, 2); x.lineWidth = 2.4; x.lineJoin = 'round'; const T = [];
  for (let i = 0; i < 7; i++) { const o = i * 7; T.push([[-9, 60 + o], [130 + o * .4, 60 + o], [190 + o * .4, 120 + o], [330 - o * .4, 120 + o], [390 - o * .4, 60 + o], [490, 60 + o]]); T.push([[40 + o, -9], [40 + o, 230 - o * .4], [90 + o, 280 - o * .4], [90 + o, 400 + o * .4], [40 + o, 450 + o * .4], [40 + o, 490]]); T.push([[430 - o, 490], [430 - o, 330 + o * .4], [380 - o, 280 + o * .4], [380 - o, 236]]); T.push([[430 - o, -9], [430 - o, 20]]); }
  for (const [s, o] of [['rgba(0,0,0,.26)', 1], ['rgba(190,255,200,.13)', 0]]) { x.strokeStyle = s; for (const p of T) { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b + o) : x.moveTo(a, b + o)); x.stroke(); } }
  return `url(${c.toDataURL()})`;
}
function wood(d, w, ht) { for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) { const u = 6.2831853 / w, v = 6.2831853 / ht, g = Math.sin(y * v * 22 + 2.2 * Math.sin(x * u) + 1.3 * Math.sin(y * v * 3 + x * u * 2)) * .5 + Math.sin(y * v * 61 + 3 * Math.sin(x * u + 1)) * .3; relief(d, (y * w + x) * 4, g * 26 + (rnd() - .5) * 16 - (y % 171 < 2 ? 120 : 0)); } }
const css = document.documentElement.style;
css.setProperty('--brush', tile(256, 256, brushed)); css.setProperty('--hide', tile(320, 320, pebbled(8.9, 60, .12)));
const once = (k, f) => { if (!css.getPropertyValue(k)) css.setProperty(k, f()); };
const wideBody = matchMedia('(min-width:700px) and (min-height:560px)'), desk = () => { if (wideBody.matches) once('--wood', () => tile(512, 512, wood)); }; desk(); wideBody.addEventListener('change', desk);

// ---------- segment readouts ----------
const SEG = { A: 'abcefgG', B: 'abcdGil', C: 'adef', D: 'abcdil', E: 'adefgG', F: 'aefg', G: 'acdefG', H: 'bcefgG', I: 'adil', J: 'bcde', K: 'efgjm', L: 'def', M: 'bcefhj', N: 'bcefhm', O: 'abcdef', P: 'abefgG', Q: 'abcdefm', R: 'abefgGm', S: 'acdfgG', T: 'ail', U: 'bcdef', V: 'efkj', W: 'bcefkm', X: 'hjkm', Y: 'hjl', Z: 'adjk', 0: 'abcdef', 1: 'bc', 2: 'abdegG', 3: 'abcdG', 4: 'bcfgG', 5: 'acdfgG', 6: 'acdefgG', 7: 'abc', 8: 'abcdefgG', 9: 'abcdfgG', '-': 'gG', '+': 'gGil', '/': 'jk', "'": 'i', '&': 'gGil', '*': 'gGhijklm' };
const LINE = (() => { const l = 0, r = 1, t = 0, m = .5, b = 1, c = .5; return { a: [l, t, r, t], b: [r, t, r, m], c: [r, m, r, b], d: [l, b, r, b], e: [l, m, l, b], f: [l, t, l, m], g: [l, m, c, m], G: [c, m, r, m], h: [l, t, c, m], i: [c, t, c, m], j: [r, t, c, m], k: [l, b, c, m], l: [c, m, c, b], m: [r, b, c, m] }; })();
function segChar(x, ch, X, Y, w, ht, t, which) {
  x.lineWidth = t; for (const s of which) { let [a, b, c, d] = LINE[s]; const dx = (c - a) * w, dy = (d - b) * ht, L = Math.hypot(dx, dy), g = 'hjkm'.includes(s) ? t * .95 : t * .3; const ux = dx / L * g, uy = dy / L * g; x.beginPath(); x.moveTo(X + a * w + (s === 'G' ? 0 : ux), Y + b * ht + uy); x.lineTo(X + c * w - (s === 'g' ? 0 : ux), Y + d * ht - uy); /* the two middle bars meet, so a minus reads as one dash */ x.stroke(); }
}
// Writes text in 14-segment characters, faint unlit segments included. Dots and colons share the gap after a character.
function segText(cv, text, { color = '#331500', ghost = 'rgba(70,25,0,.045)', maxW = 15, align = 'left', digits = false, pad = 1 } = {}) {
  const dpr = Math.min(3, devicePixelRatio || 1), W = cv.clientWidth || cv.width / dpr, H = cv.clientHeight || cv.height / dpr; if (!W || !H) return;
  const pw = Math.round(W * dpr), ph = Math.round(H * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); const cells = [];
  for (const c of String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014_]/g, '-').toUpperCase()) { if ((c === '.' || c === ':') && cells.length) cells[cells.length - 1][1] = c; else cells.push([c === ',' ? ' ' : c, '']); }
  const fit = Math.max(1, Math.floor((W - pad * 2) / maxW)), n = Math.max(cells.length, digits ? cells.length : fit), cw = Math.min(maxW, (W - pad * 2) / n), t = clamp(cw * .145, 1, 9), w = cw * (digits ? .58 : .66), ht = Math.min(H - t - 2, w * 2.15), y = (H - ht) / 2, sl = -.09;
  const x0 = align === 'right' ? W - pad - cw * n : align === 'center' ? (W - cw * n) / 2 : pad, all = digits ? 'abcdefgG' : 'abcdefgGhijklm'; while (cells.length < n) align === 'right' ? cells.unshift([' ', '']) : cells.push([' ', '']);
  x.transform(1, 0, sl, 1, -sl * H * .5, 0);
  cells.forEach(([c, dot], i) => { const X = x0 + i * cw + (cw - w) / 2 - cw * .06; if (ghost) { x.strokeStyle = ghost; segChar(x, c, X, y, w, ht, t, all); } x.strokeStyle = x.fillStyle = color; if (SEG[c]) segChar(x, c, X, y, w, ht, t, SEG[c]); if (dot) for (const q of dot === ':' ? [.3, .7] : [1]) x.fillRect(X + w + t * .75, y + ht * q - t * (digits ? .7 : .5), t * (digits ? 1.25 : 1), t * (digits ? 1.25 : 1)); });
}

// ---------- pipeline and state ----------
const view = $('view'), freeze = $('freeze'), shotImg = $('shot'), screenEl = $('screen');
let Scope = null, pipe = null, live = false, power = 'off', review = null, sheet = null, recording = false, recT = 0, counting = 0, engineErr = '';
try { pipe = IC.Pipeline(view); pipe.onerror = e => fault(e); } catch (e) { engineErr = 'This browser is missing WebGL 2, which the looks need. Update the phone or try Safari.'; }
function fault(e) { console.error(e); if (fault.last !== e.message) { fault.last = e.message; toast(e.message && e.message.length < 90 && !/^Shader/.test(e.message) ? e.message : 'That look hit a problem. Turn the wheel to try another.'); } }
const toastEl = $('toast'); let toastT = 0; function toast(t, ms = 3800) { const e = toastEl; e.textContent = t; e.hidden = false; (Scope || sheet || body).append(e); clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, ms); }

let look = null;
function apply() { look = tuned(base()); const src = live ? Cam.video : null, w = src ? src.videoWidth : 0, ht = src ? src.videoHeight : 0; const wide = src && w ? [w, ht] : land.matches ? [4, 3] : [3, 4]; look.aspect = review ? `${review.w}:${review.h}` : recording ? startRec.look.aspect : shapeFor(look, ...wide); const [a, b] = look.aspect.split(':'); screenEl.style.setProperty('--r', a / b); try { pipe && pipe.setLook(look); } catch (e) { fault(e); } paintLcd(); keepBtn(); }
const same = l => l.id + JSON.stringify(l.params);
function keepBtn() { const r = review, diff = r && r.done && r.sig !== same(look); $('keep').hidden = !diff; if (r) { shotImg.hidden = !r.url || diff; r.dirty = true; } }

let lcdMsg = '', lcdT = 0; const lcdC = $('lcd-c');
function lcdSay(t, ms = 1100) { lcdMsg = t; clearTimeout(lcdT); if (ms) lcdT = setTimeout(() => { lcdMsg = ''; paintLcd(); }, ms); paintLcd(); }
function paintLcd() {
  const list = looksIn(S.kind), b = base(), i = list.indexOf(b), dim = power === 'off'; $('lcd').classList.toggle('dim', dim);
  $('lcd-l').textContent = i < 0 ? `${kindName(S.kind)}, shared look` : `${kindName(S.kind)} ${i + 1}/${list.length}`; body.classList.toggle('guest', b === guest); $('guest').hidden = b !== guest; const r = $('lcd-r'); r.replaceChildren(...[bathPct >= 0 && (Bath.paused ? 'Paused' : `Developing ${bathPct}%`), tweaked(b) && 'Adjusted', S.date && 'Date', S.after && !S.video && 'After', !S.sound && 'Mute'].filter(Boolean).slice(0, 3).map(t => h('span', null, t))); while (r.children.length > 1 && r.parentNode.scrollWidth > r.parentNode.clientWidth) r.lastChild.remove(); // narrow phones
  segText(lcdC, lcdMsg || (/[a-z0-9]/i.test(b.name.normalize('NFD')) ? b.name : b === guest ? 'Shared look' : `My look ${i + 1}`), { maxW: 15.5 }); $('lcd').setAttribute('aria-label', `${kindName(S.kind)}, ${b.name}. See all looks`);
  const w = $('wheel'); w.setAttribute('aria-valuemin', 1); w.setAttribute('aria-valuemax', list.length); w.setAttribute('aria-valuenow', i + 1); w.setAttribute('aria-valuetext', b.name);
}
function paintOsd() { $('osd-timer').textContent = S.timer ? `Timer ${S.timer}` : ''; $('osd-timer').hidden = !S.timer; const p = $('osd-shape'); p.textContent = S.shape; p.hidden = S.shape === 'auto'; $('osd-rate').hidden = !S.rate; $('osd').hidden = power === 'off'; }
function lamp() { $('lamp').className = 'jewel ' + (recording ? 'rec' : power === 'on' ? 'on' : power === 'wait' ? 'wait' : ''); }

let raf = 0, tick = 0;
function loop() {
  raf = requestAnimationFrame(loop); if (!pipe || document.hidden) return; if (sheet && !recording) return;
  const busy = pipe.busy(); view.classList.toggle('under', live && busy && !review); // plain picture while a slow look is still working
  if (busy) return; tick++; if (S.rate && tick % 20 === 0) $('osd-rate').textContent = live && !review ? `${pipe.stats.fps} fps` : '';
  try {
    if (review) { if (shotImg.hidden && (!freezeOn || covering) && (review.dirty || tick % 5 === 0)) { pipe.frame(review.small, {}); review.dirty = false; } }
    else if (live && Cam.video.videoWidth) pipe.frame(Cam.video, { mirror: Cam.mirror, raw: S.after && !S.video });
  } catch (e) { fault(e); }
}

// ---------- power ----------
if (Cam) { Cam.video.style.cssText = ''; screenEl.prepend(Cam.video); }
const offT = $('off-t'); let startN = 0;
function setPower(p, t) { power = p; $('off').hidden = !(p === 'off' || p === 'wait'); $('off').classList.toggle('wait', p === 'wait'); if (t) offT.textContent = t; if (p !== 'wait' && p !== 'off') $('msg').hidden = live || !!review; body.classList.toggle('idle', !live && !review); lamp(); paintOsd(); paintLcd(); syncCam(); }
async function switchOn(facing = S.facing, deviceId) {
  const n = ++startN; if (!Cam) return noLive('unavailable'); if (!live) setPower('wait', 'Switching on'); const slow = setTimeout(() => { if (n === startN && !live) offT.textContent = 'Tap Allow when your phone asks about the camera'; }, 1800);
  try { await Cam.start(deviceId ? { deviceId, facing } : { facing }); if (n !== startN) return; live = true; endReview(); S.facing = Cam.facing; keep(); setPower('on'); apply(); }
  catch (e) { if (n !== startN) return; live = false; noLive(e.code); } finally { clearTimeout(slow); }
}
function noLive(code) {
  if (code === 'unavailable' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) return setPower('off', 'The camera did not start. Tap to try again, or press the shutter to use your phone\u2019s own camera.');
  const m = $('msg'); m.replaceChildren(h('b', null, 'Ready to shoot'), h('p', null, 'The live picture is switched off here. Press the shutter and your phone\u2019s own camera opens. The photo is developed as soon as you take it.'), icon('next'), code === 'denied' ? h('p', null, 'For the live picture, allow the camera for this page in the browser\u2019s website settings.') : '',
    code !== 'none' && navigator.mediaDevices ? h('button', { onclick: () => switchOn() }, 'Try the live picture again') : '');
  m.querySelector('svg').classList.add('arrow'); setPower('on');
}
let gone = 0;
function camChanged() { clearTimeout(gone); if (live && !Cam.running) gone = setTimeout(() => { if (!Cam.running && !document.hidden) { live = false; if (recording) stopRec(); setPower('off', 'The camera went to sleep. Tap to switch on.'); } }, 3200); if (live) { Cam.video.classList.toggle('mir', !!Cam.mirror); apply(); } syncCam(); }
if (Cam) Cam.onchange = camChanged;
function syncCam() {
  const t = Cam && live ? Cam.torch : null; $('b-light').hidden = t === null; $('b-light').setAttribute('aria-pressed', !!t);
  if (Cam) Cam.video.classList.toggle('mir', !!Cam.mirror);
  const L = $('lens'), ls = live && Cam.lenses.length > 1 ? Cam.lenses : [], z = live && Cam.zoom; L.replaceChildren(...ls.map(l => h('button', { 'aria-pressed': !!l.active, 'aria-label': l.label === 'tele' ? 'Telephoto lens' : `${l.label} times lens`, onclick: async () => { play('click'); holdFrame(); await switchOn('environment', l.id); letGo(); } }, h('span', null, l.label === 'tele' ? 'Tele' : l.label))),
    ...(z ? [h('button', { 'aria-label': 'Zoom', 'aria-expanded': !$('zoom').hidden, onclick: () => { $('zoom').hidden = !$('zoom').hidden; } }, h('span', null, z.value.toFixed(1) + '\u00d7'))] : []));
  const r = $('zoom-r'); if (z) { r.min = z.min; r.max = z.max; r.step = (z.max - z.min) / 200; if (document.activeElement !== r || Math.abs(r.value - z.value) > .1) r.value = z.value; } else $('zoom').hidden = true;
}
$('zoom-r').oninput = e => Cam.setZoom(+e.target.value).catch(() => {});
$('power').onclick = () => { play('click'); switchOn(); };

// ---------- frozen frame ----------
let freezeOn = false;
function holdFrame() { if (view.width < 2 || review) return; freeze.width = view.width; freeze.height = view.height; try { freeze.getContext('2d').drawImage(view, 0, 0); } catch {} freeze.hidden = false; freezeOn = true; }
function letGo() { freeze.hidden = true; freezeOn = false; }

// ---------- taking pictures ----------
const queue = []; let working = false, leds = 0, ledT = 0;
const ledEls = [...$('leds').children];
function setLeds(v) { leds = v; clearInterval(ledT); if (v === null) { ledEls.forEach(e => e.classList.remove('on')); return; } if (v === 'run') { let i = 0; const f = () => ledEls.forEach((e, k) => e.classList.toggle('on', k === i % 6)); f(); ledT = setInterval(() => { i++; f(); }, 110); return; } ledEls.forEach((e, k) => e.classList.toggle('on', k < Math.max(1, v * 6))); }
// Cut the picture to the chosen shape, mirrored for selfies, so the stored original matches the print.
function trim(src, mirror, l) {
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, [a, b] = shapeFor(l, sw, sh).split(':').map(Number), r = a / b; let w = sw, ht = sh; if (sw / sh > r) w = sh * r; else ht = sw / r;
  const k = Math.min(1, Math.sqrt(6e6 / (w * ht)), 4096 / Math.max(w, ht)), c = canvasOf(Math.round(w * k / 8) * 8, Math.round(ht * k / 8) * 8), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(src, (sw - w) / 2, (sh - ht) / 2, w, ht, 0, 0, c.width, c.height); return c;
}
// The date back shines small lamps onto the film, so the figures are added as light before the look is applied.
function dated(src, when) {
  const c = canvasOf(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); const u = Math.min(c.width, c.height) / 30, d = new Date(when), t = `'${String(d.getFullYear()).slice(2)} ${d.getMonth() + 1} ${d.getDate()}`, cw = u * 1.02, w = cw * .62, ht = w * 1.85, X = c.width - u * 1.9 - cw * t.length, Y = c.height - u * 1.8 - ht;
  x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; for (const [col, k, bl] of [['rgba(255,70,0,.5)', .3, u * .35], ['rgb(255,96,10)', .15, 0], ['rgb(120,90,30)', .08, 0]]) { x.save(); x.strokeStyle = col; if (bl) { x.shadowColor = '#ff4a00'; x.shadowBlur = bl; } [...t].forEach((ch, i) => { if (SEG[ch]) segChar(x, ch, X + i * cw, Y, w, ht, cw * k, ch === "'" ? 'i' : SEG[ch]); }); x.restore(); } return c;
}
async function press() {
  if (counting) { stopCount(); return; } if (recording) return stopRec();
  if (!pipe) return toast(engineErr, 6000);
  if (S.video) { if (!live) return toast('Video needs the live picture. Switch back to Photo to use your phone\u2019s camera.'); if (!IC.Recorder.supported) return toast('This browser cannot record video.'); return startRec(); }
  if (!live) { // must stay inside the tap: the phone's own camera opens from here
    let p; try { p = IC.nativeShot(S.facing === 'user'); } catch (e) { return toast('The phone\u2019s camera could not be opened.'); }
    try { const c = await p; if (c) await fromPhone(c); } catch (e) { toast(e.message || 'That picture could not be opened.'); } return;
  }
  if (queue.length > 5) return toast('Still developing. One moment.'); if (S.timer && !await countdown(S.timer)) return; expose();
}
let exposing = false;
async function expose() {
  if (exposing || !live) return; exposing = true; const l = look, when = Date.now(), mirror = Cam.mirror; play('shutter'); buzz(12); const bl = $('blink'); bl.classList.remove('go'); void bl.offsetWidth; bl.classList.add('go'); holdFrame(); lcdSay('Developing', 900);
  let c = null; try { const s = await Cam.still(); c = trim(s, mirror, l); if (s !== Cam.video) drop(s); } catch (e) { toast(e.message || 'That photo did not come out. Try again.'); }
  exposing = false; if (!c) return letGo(); queue.push({ orig: c, look: l, when, stamp: S.date }); if (l.family === 'bend') setTimeout(letGo, 380); work();
}
async function fromPhone(c) {
  const l = tuned(base()), o = trim(c, false, l); drop(c); endReview(); $('msg').hidden = true;
  const k = Math.min(1, 1100 / Math.max(o.width, o.height)), small = canvasOf(o.width * k, o.height * k); small.getContext('2d').drawImage(o, 0, 0, small.width, small.height);
  review = { small, orig: o, w: o.width, h: o.height, done: false, dirty: true, sig: same(l), url: '' }; setPower('on'); apply(); lcdSay('Developing', 1500); queue.push({ orig: o, look: l, when: Date.now(), stamp: S.date, review }); await wait(60); work();
}
function endReview() { if (!review) return; if (review.url) URL.revokeObjectURL(review.url); drop(review.small); if (!queue.some(q => q.orig === review.orig)) drop(review.orig); review = null; shotImg.hidden = true; shotImg.removeAttribute('src'); $('keep').hidden = true; }
$('keep').onclick = () => { if (!review) return; $('keep').hidden = true; play('shutter'); review.done = false; review.sig = same(look); lcdSay('Developing', 1200); queue.push({ orig: review.orig, look, when: Date.now(), stamp: S.date, review }); work(); };
async function develop(orig, l, stamp, when, onTick, seed) {
  const p = { ...l.params }; let src = orig; if (stamp) { if (l.family === 'digi' && controlsOf('digi').some(c => c.key === 'stamp')) p.stamp = 'on'; else src = dated(orig, when); }
  while (pipe.busy()) await wait(60); const out = await pipe.shoot(src, { mirror: false, look: { ...l, params: p, aspect: `${orig.width}:${orig.height}` }, tick: onTick, ...(seed && { seed }) }); if (src !== orig) drop(src); return out;
}
async function file(out, orig, l, when, dev = null) { if (dev) dev.frame = [orig.width, orig.height]; // the picture on the film; a scan with film edges is bigger
 
  const k = Math.min(1, 420 / Math.min(out.width, out.height)), t = canvasOf(out.width * k, out.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(out, 0, 0, t.width, t.height);
  const [blob, thumb, original] = [await toBlob(out, .93), await toBlob(t, .85), await toBlob(orig, .92)], id = await IC.Roll.add({ blob, thumb, original, look: { id: l.id, family: l.family, name: l.name, params: l.params }, kind: 'photo', w: out.width, h: out.height, dev }); drop(t); if (dev && dev.state === 'wait') bathAdd(id); return { id, blob, thumb };
}
async function work() {
  if (working) return; working = true;
  while (queue.length) {
    const j = queue[0], dev = devNote(j.look, j.stamp, j.when); setLeds('run'); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    try {
      const out = await develop(j.orig, j.look, j.stamp, j.when, v => setLeds(v), dev && dev.seed), r = await file(out, j.orig, j.look, j.when, dev); drop(out); queue.shift();
      if (review && j.review === review) { if (review.url) URL.revokeObjectURL(review.url); review.url = URL.createObjectURL(r.blob); shotImg.src = review.url; review.done = true; review.id = r.id; keepBtn(); } else drop(j.orig);
      trayPut(r.thumb, true, r.id); play('eject'); if (sheet === $('roll') && !viewing) rollGrid(false);
    } catch (e) { console.error(e); queue.shift();
      if (!j.review) { // never lose the shot: keep the plain picture so it can be developed again from the roll
        try { const r = await file(j.orig, j.orig, j.look, j.when, dev); drop(j.orig); trayPut(r.thumb, true, r.id); toast('The look failed, so the plain photo was saved. Open the roll to try again.', 6000); continue; } catch (x) { console.error(x); }
        drop(j.orig); } else { review && (review.done = true); } toast(e.message && e.message.length < 90 ? e.message : 'That photo did not come out. Try again.'); }
    if (!exposing) letGo();
  }
  if (!exposing) letGo(); setLeds(null); working = false; bathShow();
}
let trayURL = '', trayId = 0; function trayPut(b, anim, id = 0) { trayId = id; if (trayURL) URL.revokeObjectURL(trayURL); const t = $('tray-p'); trayURL = b ? URL.createObjectURL(b) : ''; t.classList.remove('drop'); t.replaceChildren(...(b ? [h('img', { src: trayURL, alt: '' })] : [])); if (anim) { void t.offsetWidth; t.classList.add('drop'); } bathShow(); }
async function trayLast() { try { const l = await IC.Roll.list(); trayPut(l[0] && l[0].thumb, false, l[0] && l[0].id); return l; } catch {} }

// ---------- the developer bath ----------
// A crystal-film photo is in the roll at once in its quick version. The slow version, every crystal counted, is made
// one photo at a time from the stored original. Only ids wait in the queue; the pictures stay in the roll.
// dev.state: 'wait' unfinished, 'quick' left alone until asked, 'done'. seed: the same crystals every time.
const devNote = (l, stamp, when) => l.family === 'emul' && IC.engines.emul && IC.engines.emul.count ? { state: S.bath ? 'wait' : 'quick', seed: (Math.floor(Math.random() * 2e9)) | 1, stamp: !!stamp, when } : null;
const Bath = { q: [], job: null, tired: new Set(), subs: new Set(), paused: false, on: false };
const bathSay = (id, what, x) => { for (const f of [...Bath.subs]) try { f(id, what, x); } catch (e) { console.error(e); } };
const crystalsIn = (l, w, ht) => { try { return IC.engines.emul.count({ ...Object.fromEntries(controlsOf('emul').map(c => [c.key, c.def])), ...l.params }, w, ht) || 0; } catch { return 0; } };
const frameOf = it => (it.dev && Array.isArray(it.dev.frame) && it.dev.frame) || [it.w, it.h];
const many = n => n >= 9.95e8 ? `${(n / 1e9).toFixed(1)} billion` : n >= 1e6 ? `${Math.round(n / 1e6)} million` : Math.round(n).toLocaleString();
const leftOf = j => { if (Bath.paused) return 'Paused'; if (!j || !j.rate || j.v < .015 || j.t < 1500) return 'Starting'; const s = (1 - j.v) / j.rate / 1000; return s < 8 ? 'Nearly done' : s < 55 ? `${Math.ceil(s / 10) * 10} s left` : s < 5400 ? `${Math.round(s / 60)} min left` : `${Math.round(s / 3600)} h left`; };
// If the page itself dies in the middle of a photo twice, that photo waits for a tap instead of trying again by itself.
const MARK = 'icamera-bath', mark = v => { try { v ? localStorage.setItem(MARK, JSON.stringify(v)) : localStorage.removeItem(MARK); } catch {} }, marked = () => { try { const m = JSON.parse(localStorage.getItem(MARK)); return plain(m) ? m : {}; } catch { return {}; } };
function bathAdd(id, now) { if (now) { Bath.tired.delete(id); Bath.q = Bath.q.filter(x => x !== id); Bath.q.unshift(id); } else if (!Bath.q.includes(id)) Bath.q.push(id); bathSay(id, 'wait'); bathRun(); }
function bathDrop(id) { Bath.q = Bath.q.filter(x => x !== id); if (Bath.job && Bath.job.id === id) { Bath.job.ctl.abort(); if (Bath.paused) bathPause(false); } }
async function bathRun() {
  if (Bath.on || !pipe) return; Bath.on = true; // one loop only, also in the pause between two photos
  while (Bath.q.length) {
    const id = Bath.q[0], j = Bath.job = { id, v: 0, t: 0, rate: 0, at: 0, total: 0, ctl: new AbortController() }; let it = null, out = null;
    try {
      it = await IC.Roll.get(id); if (!it || !it.dev || it.dev.state === 'done' || !it.original || !plain(it.look)) { Bath.q = Bath.q.filter(x => x !== id); continue; }
      const m = marked(); j.mark = { id, n: (m.id === id ? m.n : 0) + 1 }; if (!document.hidden) mark(j.mark);
      const { look: l, dev } = it, orig = it.original, size = frameOf(it); j.total = crystalsIn(l, ...size); it = null; bathSay(id, 'start');
      out = await pipe.develop(async () => { const c = await decode(orig); if (!dev.stamp) return c; const d = dated(c, dev.when); drop(c); return d; }, { look: { ...l, params: tidy('emul', l.params), aspect: size.join(':') }, seed: dev.seed, signal: j.ctl.signal, onprogress: v => {
        const n = performance.now(), d = Math.min(1500, n - (j.at || n)); j.at = n; if (v > j.v && d) { const r = (v - j.v) / d; j.rate = j.rate ? j.rate + (r - j.rate) * Math.min(.25, d / 4000) : r; j.t += d; const was = Math.floor(j.v * 1000); j.v = v; if (Math.floor(v * 1000) !== was) bathSay(id, 'go'); } else if (v < j.v) { j.v = v; j.rate = j.t = 0; bathSay(id, 'go'); } } });
      const k = Math.min(1, 420 / Math.min(out.width, out.height)), t = canvasOf(out.width * k, out.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(out, 0, 0, t.width, t.height);
      const blob = await toBlob(out, .94), thumb = await toBlob(t, .85), w = out.width, ht = out.height; drop(out); drop(t); out = null; if (j.ctl.signal.aborted) throw Object.assign(new Error('Stopped'), { name: 'AbortError' });
      const ok = await IC.Roll.update(id, { blob, thumb, w, h: ht, dev: { ...dev, state: 'done', n: j.total } }).catch(e => { throw Object.assign(e, { full: true }); }); Bath.q = Bath.q.filter(x => x !== id); mark(null); Bath.job = null; if (ok) { if (trayId === id) trayPut(thumb, false, id); if (review && review.id === id && review.done) { URL.revokeObjectURL(review.url); review.url = URL.createObjectURL(blob); shotImg.src = review.url; } bathSay(id, 'done', { blob, thumb, w, h: ht, dev: { ...dev, state: 'done', n: j.total } }); play('dial'); }
    } catch (e) { if (out) drop(out); mark(null); Bath.job = null; if (!j.ctl.signal.aborted) { /* a stopped photo is out of the queue already, or was put back since */ Bath.q = Bath.q.filter(x => x !== id); console.error(e); Bath.tired.add(id); toast(e.full ? 'The phone had no room for the finished photo. The quick one is safe. Free some space, then develop it again from the roll.' : 'The crystals did not finish. The quick photo is safe, and you can develop it again from the roll.', 6000); } bathSay(id, 'stop'); }
    Bath.job = null; bathShow(); await wait(120);
  }
  Bath.job = null; Bath.on = false; bathShow();
}
function bathPause(on) { Bath.paused = on; if (pipe) pipe.held = on; if (Bath.job) { Bath.job.at = 0; bathSay(Bath.job.id, 'go'); } bathShow(); }
// Photos left over from last time go back in, after the camera has had a moment to start.
async function bathResume(list) { await wait(3500); if (!S.bath) return; const m = marked(); for (const x of [...(list || [])].reverse()) if (x.dev && x.dev.state === 'wait' && !Bath.q.includes(x.id)) { if (m.id === x.id && m.n >= 2) Bath.tired.add(x.id); else bathAdd(x.id); } }
document.addEventListener('visibilitychange', () => { const j = Bath.job; if (!j) return; j.at = 0; document.hidden ? mark(null) : j.mark && mark(j.mark); }); // closing the app is not a crash
addEventListener('pagehide', () => mark(null));
// The liquid over a photo: the part still under is what is left to count.
const liquid = id => { const e = h('i.bath', { 'aria-hidden': 'true' }, h('i.liq', null, h('i.wave'))), p = () => e.style.setProperty('--p', Bath.job && Bath.job.id === id ? Bath.job.v : 0); p(); e.level = p; return e; };
const under = m => m.dev && m.dev.state === 'wait';
let bathPct = -1, bathHeld = false; function bathShow() { // the camera body: roll thumbnail, lamps and readout
  const j = Bath.job, t = $('tray-p'), im = t.querySelector('img'); let b = t.querySelector('.bath'); if (im && trayId && Bath.q.includes(trayId)) { if (!b) { b = liquid(trayId); b.style.setProperty('--r', im.naturalWidth ? im.naturalWidth / im.naturalHeight : .75); im.onload = () => b.style.setProperty('--r', im.naturalWidth / im.naturalHeight); t.append(b); } b.level(); } else if (b) b.remove();
  const n = j ? Math.floor(j.v * 100) : -1; if (!working && !recording) j ? setLeds(j.v) : setLeds(null); if (n !== bathPct || bathHeld !== Bath.paused) { bathPct = n; bathHeld = Bath.paused; paintLcd(); $('tray').setAttribute('aria-label', j ? `Open the roll, developing ${n}%` : 'Open the roll'); }
}
Bath.subs.add(bathShow);

// self timer
let countT = 0, countDone = null;
function countdown(n) { return new Promise(done => { countDone = done; counting = n; $('count').hidden = false; const f = () => { if (!counting) return; segText($('count'), String(counting), { color: '#ffb23e', ghost: 'rgba(255,178,62,.1)', maxW: 62, digits: true, align: 'center' }); play('dial'); countT = setTimeout(() => { counting--; counting ? f() : stopCount(true); }, 1000); }; f(); }); }
function stopCount(ok = false) { clearTimeout(countT); counting = 0; $('count').hidden = true; const d = countDone; countDone = null; d && d(ok); }

// ---------- video ----------
let recStarting = false, clock = 0; const mmss = t => { const s = Math.floor(t / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
async function startRec() {
  if (recStarting) return; recStarting = true;
  try { play('motor'); pipe.lock(true); await IC.Recorder.start(view, { mic: S.mic }); startRec.look = look; recording = true; recT = Date.now(); body.classList.add('recording'); $('shutter').setAttribute('aria-label', 'Stop recording'); $('osd-rec').hidden = false; $('osd-time').textContent = '0:00'; clock = setInterval(() => { const t = Date.now() - recT; $('osd-time').textContent = mmss(t); if (t > 3e5) { stopRec(); toast('Recording stops at five minutes.'); } }, 250); if (S.mic && !IC.Recorder.sound) toast('Recording without sound. The microphone is not allowed.'); }
  catch (e) { pipe.lock(false); toast(e.message || 'Recording could not start.'); } recStarting = false; lamp();
}
async function stopRec() {
  if (!recording) return; recording = false; clearInterval(clock); body.classList.remove('recording'); $('shutter').setAttribute('aria-label', 'Record a video'); $('osd-rec').hidden = true; lamp(); setLeds('run'); lcdSay('Saving', 900); play('click'); const l = startRec.look, k = 420 / Math.min(view.width, view.height), t = canvasOf(view.width * k, view.height * k), w = view.width, ht = view.height; t.getContext('2d').drawImage(view, 0, 0, t.width, t.height);
  try { const r = await IC.Recorder.stop(), thumb = await toBlob(t, .85); await IC.Roll.add({ blob: r.blob, thumb, original: null, look: { id: l.id, family: l.family, name: l.name, params: l.params, ms: r.ms }, kind: 'video', w, h: ht }); trayPut(thumb, true); play('eject'); } catch (e) { toast(e.message || 'The recording was lost.'); } pipe.lock(false); setLeds(null); bathShow();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (recording) stopRec(); if (counting) stopCount(); flush(); } });

// ---------- main controls ----------
$('shutter').onclick = press;
const setSwitch = (id, on) => $(id).setAttribute('aria-checked', !!on);
function mode() { setSwitch('s-mode', S.video); setSwitch('s-live', S.after); body.classList.toggle('video', S.video); $('shutter').setAttribute('aria-label', S.video ? 'Record a video' : 'Take a photo'); }
$('s-mode').onclick = () => { if (recording) return toast('Stop the recording first.'); if (counting) stopCount(); S.video = !S.video; play('click'); mode(); paintLcd(); keep(); };
$('s-live').onclick = () => { S.after = !S.after; play('click'); mode(); lcdSay(S.after ? 'Look after' : 'Look live'); if (S.after && S.video) toast('Video always shows the look live.'); keep(); };
$('b-light').onclick = async () => { play('click'); try { await Cam.setTorch(!Cam.torch); } catch { toast('The light is not available on this lens.'); } };
$('b-timer').onclick = () => { S.timer = { 0: 3, 3: 10, 10: 0 }[S.timer] || 0; play('click'); $('b-timer').setAttribute('aria-label', S.timer ? `Self timer, ${S.timer} seconds` : 'Self timer, off'); $('b-timer').setAttribute('aria-pressed', !!S.timer); lcdSay(S.timer ? `Timer ${S.timer} s` : 'Timer off'); paintOsd(); keep(); };
const SHAPES = ['auto', '3:4', '4:3', '1:1', '9:16'];
$('b-shape').onclick = () => { if (recording) return toast('Stop the recording first.'); S.shape = SHAPES[(SHAPES.indexOf(S.shape) + 1) % SHAPES.length]; play('click'); $('b-shape').setAttribute('aria-pressed', S.shape !== 'auto'); $('b-shape').setAttribute('aria-label', `Picture shape, ${S.shape}`); if (!review) apply(); lcdSay(S.shape === 'auto' ? 'Shape auto' : 'Shape ' + S.shape); paintOsd(); keep(); };
$('b-flip').onclick = async () => { play('click'); S.facing = S.facing === 'user' ? 'environment' : 'user'; keep(); if (!live) { lcdSay(S.facing === 'user' ? 'Front camera' : 'Back camera'); return; } holdFrame(); await switchOn(S.facing); letGo(); };

// kind dial
const dial = $('dial'), dialBtn = {};
for (const [f, name, cx, cy] of KINDS) { const b = dialBtn[f] = h('button', { role: 'radio', onclick: () => turnTo(f), style: `${cx ? 'right' : 'left'}:0;${cy ? 'bottom' : 'top'}:0;justify-content:${cx ? 'flex-end' : 'flex-start'};align-items:${cy ? 'flex-end' : 'flex-start'}` }, name); dial.append(b); }
dial.append($('dialk')); $('dialk').style.pointerEvents = 'none';
let rot = 0;
const lastOf = k => PAIRS[k] && looksIn(S[PAIRS[k].keep]).length ? S[PAIRS[k].keep] : k, turnTo = k => setKind(lastOf(k));
function setKind(f, quiet) { if (!looksIn(f).length) return toast('Those looks could not be loaded.'); const was = S.kind; if (guest && guest.family !== f) dropGuest(); S.kind = f; const pr = paired(f), bb = $('b-board'); if (PAIRS[dialOf(f)]) S[PAIRS[dialOf(f)].keep] = f; bb.hidden = !pr; if (pr) { const [a, b] = pr.of; bb.firstElementChild.textContent = a[1]; bb.lastElementChild.textContent = b[1]; bb.setAttribute('aria-label', b[4]); bb.setAttribute('aria-checked', f === b[0]); } const t = KINDS.find(k => k[0] === dialOf(f))[4]; let d = ((t - rot) % 360 + 540) % 360 - 180; rot += quiet ? t - rot : d; dial.style.setProperty('--rot', rot + 'deg'); for (const k in dialBtn) { dialBtn[k].setAttribute('aria-checked', k === dialOf(f)); dialBtn[k].tabIndex = k === dialOf(f) ? 0 : -1; } if (!quiet && was !== f) { play('dial'); buzz(8); } apply(); drawWheel(); keep(); if (!quiet) tellCrystal(); }
dial.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = KINDS.findIndex(k => k[0] === dialOf(S.kind)), n = KINDS[(i + d + 4) % 4][0]; turnTo(n); dialBtn[n].focus(); };
{ let on = false; const at = e => { const r = dial.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) < 10) return; const k = KINDS.find(k => k[2] === (x > 0 ? 1 : 0) && k[3] === (y > 0 ? 1 : 0)); if (k[0] !== dialOf(S.kind)) turnTo(k[0]); };
  dial.addEventListener('pointerdown', () => { on = true; }); dial.addEventListener('pointermove', e => { if (on && e.buttons) at(e); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { on = false; }); }

const swapBoard = f => { const o = PAIRS[dialOf(S.kind)].of, n = f || (S.kind === o[0][0] ? o[1][0] : o[0][0]); if (n === S.kind) return; setKind(n); play('click'); lcdSay(o.find(x => x[0] === n)[4], 900); refreshBay(); };
// Said once, the first time somebody turns to crystal film.
function tellCrystal() { if (S.kind !== 'emul' || S.told || guest) return; S.told = true; keep(); toast(S.bath ? 'Shoot as usual. The photo is in the roll at once, and gets richer while its crystals develop.' : 'Shoot as usual. Then open the photo in the roll to develop its crystals.', 7000); }
$('b-board').onclick = () => swapBoard();
const boardPair = (now, go) => h('div.pair', { role: 'radiogroup', 'aria-label': PAIRS[dialOf(now)].label }, PAIRS[dialOf(now)].of.map(([k, t, d]) => h('button', { role: 'radio', 'aria-checked': k === now, onclick: () => go(k) }, h('b', null, t), h('small', null, d))));

// look wheel
const wheel = $('wheel'), wc = wheel.firstElementChild; let wx = 0, wAnim = 0;
function drawWheel() { // a knurled cylinder seen edge on
  const W = wc.clientWidth, H = wc.clientHeight; if (!W) return; const dpr = Math.min(3, devicePixelRatio || 1); if (wc.width !== Math.round(W * dpr)) { wc.width = Math.round(W * dpr); wc.height = Math.round(H * dpr); } const x = wc.getContext('2d'), R = W * .52, st = 9 / R; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#17130f'; x.fillRect(0, 0, W, H);
  const off = (wx / R) % st; for (let a = -1.62; a < 1.62; a += st) { const t0 = a + off, t1 = t0 + st * .62; if (t0 < -1.55 || t1 > 1.55) continue; const x0 = W / 2 + R * Math.sin(t0), x1 = W / 2 + R * Math.sin(t1), c = Math.cos((t0 + t1) / 2), l = Math.round(70 + 150 * c); x.fillStyle = `rgb(${l},${l * .955 | 0},${l * .885 | 0})`; x.fillRect(x0, 0, x1 - x0, H); x.fillStyle = `rgba(255,255,255,${.6 * c})`; x.fillRect(x0, 0, Math.max(.5, (x1 - x0) * .22), H); }
  const g = x.createLinearGradient(0, 0, 0, H); [[0, 'rgba(0,0,0,.62)'], [.2, 'rgba(255,255,255,.4)'], [.36, 'rgba(255,255,255,0)'], [.66, 'rgba(0,0,0,.12)'], [1, 'rgba(0,0,0,.78)']].forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, W, H);
}
function step(d) { const l = looksIn(S.kind); if (l.length < 2) return; const i = l.indexOf(base()); pick(l[(i + d + l.length) % l.length].id); }
function pick(id) { const l = allLooks().find(x => x.id === id); if (!l) return; if (guest) toast(`${guest.name} was put back. Open its link again to see it.`); dropGuest(); S.look[l.family] = id; lcdMsg = ''; if (l.family !== S.kind) setKind(l.family); else { apply(); play('dial'); buzz(6); } keep(); refreshBay(); }
function roll(d) { cancelAnimationFrame(wAnim); const from = wx, to = wx + d, t0 = performance.now(); const f = n => { const t = Math.min(1, (n - t0) / 170); wx = from + (to - from) * (1 - (1 - t) ** 3); drawWheel(); if (t < 1) wAnim = requestAnimationFrame(f); }; wAnim = requestAnimationFrame(f); }
wheel.onkeydown = e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); step(d); roll(-d * 40); } };
wheel.addEventListener('wheel', e => { e.preventDefault(); const n = performance.now(); if (n - (wheel.t || 0) < 90) return; wheel.t = n; const d = Math.sign(e.deltaY || e.deltaX); step(d); roll(-d * 40); }, { passive: false });
function swipe(el, px, spin) { // drag sideways: one look per notch
  let id = null, x0 = 0, last = 0, acc = 0, moved = false, y0 = 0;
  el.addEventListener('pointerdown', e => { if (id !== null || e.target.closest('button,input,a')) return; id = e.pointerId; x0 = last = e.clientX; y0 = e.clientY; acc = 0; moved = false; if (spin) { cancelAnimationFrame(wAnim); el.setPointerCapture(id); } });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id || pinching) return; const d = e.clientX - last; last = e.clientX; if (spin) { wx += d; drawWheel(); acc += d; while (Math.abs(acc) >= px) { const s = Math.sign(acc); acc -= s * px; moved = true; step(-s); } } });
  const up = e => { if (e.pointerId !== id) return; id = null; const d = e.clientX - x0; if (e.type === 'pointercancel' || pinching) return; if (spin) { if (!moved) { if (Math.abs(d) < 6) { const r = el.getBoundingClientRect(), s = e.clientX > r.left + r.width / 2 ? 1 : -1; step(s); roll(-s * 40); } else if (Math.abs(d) > 14) step(d < 0 ? 1 : -1); } } else if (Math.abs(d) > px && Math.abs(d) > 1.4 * Math.abs(e.clientY - y0)) { step(d < 0 ? 1 : -1); roll(Math.sign(d) * 40); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
let pinching = false; { const pts = new Map(); let d0 = 0, z0 = 1; const g = $('glass'), dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  g.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && live && Cam.zoom) { pinching = true; d0 = dist(); z0 = Cam.zoom.value; } });
  g.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinching && pts.size === 2 && Cam.zoom) Cam.setZoom(z0 * dist() / d0).catch(() => {}); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) g.addEventListener(n, e => { pts.delete(e.pointerId); if (!pts.size) setTimeout(() => { pinching = false; }, 0); }); }
swipe(wheel, 46, true); swipe($('glass'), 44, false);

// ---------- sheets ----------
let back = null, choosing = null; // choosing: a stored photo waiting for a look
function openSheet(id) { if (recording) { toast('Stop the recording first.'); return false; } if (counting) stopCount(); closeBay(); back = document.activeElement; sheet = $(id); sheet.hidden = false; body.inert = true; play('click'); return true; }
function closeSheet() { if (!sheet) return; const s = sheet; sheet = null; s.hidden = true; body.append(toastEl); body.inert = false; bookRun++; closeView(); s.replaceChildren(); if (s.id === 'roll') free(); if (s.id === 'book') { previews.forEach(drop); previews.clear(); drop(shotNow); shotNow = null; } /* iPhones count canvas memory until it is shrunk */ if (review) review.dirty = true; play('click'); back && back.focus && back.focus({ preventScroll: true }); const c = choosing; choosing = null; c && c.done(null); }
const closeBtn = f => h('button.tag.sq', { 'aria-label': 'Close', onclick: f }, h('span', null, icon('x')));
addEventListener('keydown', e => { if (e.key === 'Escape') { const snap = Scope && Scope.querySelector('.snap button'); if (snap) snap.click(); else if (Scope) closeScope(); else if (sheet) viewing ? closeView(true) : closeSheet(); else closeBay(); } else if (e.key === ' ' && !sheet && (document.activeElement === document.body || !document.activeElement)) { e.preventDefault(); press(); } });

// ---------- all looks ----------
let bookRun = 0, bookTab = '', bookSub = '', bookFmt = '', bookFind = ''; // tab, side of a pair, format, search words
$('b-book').onclick = $('lcd').onclick = () => { if (openSheet('book')) { bookTab = dialOf(S.kind); bookSub = PAIRS[bookTab] ? S.kind : ''; bookFmt = bookFind = ''; book(); } };
function frameNow() { const s = choosing ? choosing.pic : review ? review.small : live && Cam.video.videoWidth ? Cam.video : null; if (!s) return null; return squareOf(s, !choosing && !review && Cam.mirror); }
function squareOf(s, mirror) { const w = s.videoWidth || s.width, ht = s.videoHeight || s.height, m = Math.min(w, ht), c = canvasOf(320, 320), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (mirror) { x.translate(320, 0); x.scale(-1, 1); } x.drawImage(s, (w - m) / 2, (ht - m) / 2, m, m, 0, 0, 320, 320); return c; }
let shotNow = null; const previews = new Map();
// Which cassette or film gauge a look uses, as a control option.
const formatCtl = f => (f === 'tape' || f === 'emul') && controlsOf(f).find(c => c.key === 'format' && c.options);
const formatOf = l => { const c = formatCtl(l.family); if (!c) return null; const v = l.params.format === undefined ? c.def : l.params.format; return c.options.find(o => o[0] === v) || null; };
function book() {
  shotNow = frameNow(); previews.clear(); const el = $('book'), TABS = [...KINDS.map(k => [k[0], k[1]]), ['fav', icon('star'), 'Favourites'], ['mine', 'Mine', 'My own looks']], cards = h('div.cards', { role: 'tabpanel' });
  const tab = (k, sub = '') => { bookTab = k; bookSub = sub; bookFmt = bookFind = find.value = ''; play('click'); fill(); };
  const tabs = h('div.tabs', { role: 'tablist' }, TABS.map(([k, t, lb]) => h('button', { role: 'tab', 'aria-label': lb, 'data-k': k, onclick: () => tab(k, PAIRS[k] ? lastOf(k) : '') }, t)));
  const find = h('input', { type: 'search', placeholder: 'Find a look', 'aria-label': 'Find a look by name', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: () => { bookFind = find.value; fill(); } }), chips = h('div.chips.hs'), pairs = h('div.chips.duo');
  find.onkeydown = e => { if (e.key === 'Enter') find.blur(); };
  const count = h('h2', null, 'Looks'), makeBtn = !choosing && h('button.tag.warm', { onclick: startMake }, h('span', null, icon('make'), 'Make a look')); el.replaceChildren(h('div.sheethead', null, count, makeBtn, closeBtn(closeSheet)), h('label.find', null, icon('search'), find), tabs, pairs, chips, cards);
  const words = l => `${l.name} ${l.blurb || ''} ${kindName(l.family)} ${(formatOf(l) || [])[1] || ''}`.toLowerCase();
  const famNow = () => PAIRS[bookTab] && looksIn(bookSub).length ? bookSub : bookTab;
  function chosen() {
    const q = bookFind.trim().toLowerCase().split(/\s+/).filter(Boolean); if (q.length) return allLooks().filter(l => { const w = words(l); return q.every(x => w.includes(x)); });
    if (bookTab === 'fav') return allLooks().filter(l => S.fav.includes(l.id)); if (bookTab === 'mine') return S.mine.filter(l => IC.engines[l.family]);
    const l = looksIn(famNow()); return bookFmt ? l.filter(x => (formatOf(x) || [])[0] + '' === bookFmt) : l;
  }
  function fillChips() {
    const chip = (t, v, n) => h('button', { 'aria-pressed': bookFmt === v, onclick: () => { bookFmt = v; play('click'); fill(); } }, t, n && h('small', null, n)); let c = []; pairs.replaceChildren();
    if (!bookFind.trim() && bookTab !== 'fav' && bookTab !== 'mine') { const f = famNow(), ctl = formatCtl(f); if (paired(f)) pairs.append(boardPair(f, k => { bookSub = k; bookFmt = ''; play('click'); fill(); }));
      if (ctl) { const l = looksIn(f), m = new Map(); for (const x of l) { const o = formatOf(x); if (o) m.set(o[0] + '', [o[1], (m.get(o[0] + '') || [0, 0])[1] + 1]); } if (m.size > 1) c = [chip('All', '', l.length), ...ctl.options.map(o => [o[0] + '', m.get(o[0] + '')]).filter(o => o[1]).map(([k, [t, n]]) => chip(t, k, n))]; } }
    chips.replaceChildren(...c); chips.hidden = !c.length; pairs.hidden = !pairs.firstChild; const on = chips.querySelector('[aria-pressed=true]'); if (on) chips.scrollLeft = Math.max(0, on.offsetLeft - chips.offsetLeft - 60);
  }
  function fill() {
    const run = ++bookRun, list = chosen(), q = bookFind.trim(), now = choosing ? allLooks().find(l => l.id === choosing.id) : base(), seen = new Set(); let on = false;
    for (const b of tabs.children) b.setAttribute('aria-selected', !q && b.dataset.k === bookTab); fillChips(); cards.scrollTop = 0; cards.classList.toggle('nopic', !shotNow);
    // Only cards on screen are drawn, one after another.
    const next = async () => { if (on) return; on = true; while (seen.size && run === bookRun) { const pic = seen.values().next().value, l = pic.look; seen.delete(pic); io.unobserve(pic); try { let c = previews.get(l.id); if (!c) { while (pipe.busy()) await wait(80); if (run !== bookRun) break; const o = await pipe.shoot(shotNow, { look: { ...tuned(l), aspect: '1:1' }, seed: 77 }); c = canvasOf(320, 320); c.getContext('2d').drawImage(o, 0, 0, 320, 320); drop(o); previews.set(l.id, c); } pic.replaceChildren(c); } catch (e) { console.warn(l.id, e); } await wait(16); } on = false; };
    const io = shotNow && pipe && new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); next(); }, { root: cards, rootMargin: '120px' });
    cards.replaceChildren(...list.map(l => {
      const pic = h('span.pic'), fav = h('button.fav', { 'aria-label': `Favourite ${l.name}`, 'aria-pressed': S.fav.includes(l.id), onclick: () => { const i = S.fav.indexOf(l.id); i < 0 ? S.fav.push(l.id) : S.fav.splice(i, 1); fav.setAttribute('aria-pressed', i < 0); play('click'); keep(); if (bookTab === 'fav' && !bookFind) fill(); } }, icon('star')); pic.look = l; if (io) io.observe(pic);
      const more = isMine(l) && !choosing && h('button.rm', { 'aria-label': `Rename, copy, share or delete ${l.name}`, onclick: () => cardMenu(card, l, fill) }, icon('more'));
      const card = h('div.card' + (l === now ? '.on' : ''), null, h('button.pick', { 'aria-current': l === now ? 'true' : null, onclick: () => { const c = choosing; choosing = null; if (!c) pick(l.id); closeSheet(); c && c.done(l); } }, shotNow && pic, h('b', null, l.name), h('small', null, q || bookTab === 'fav' ? kindName(l.family) + '. ' : '', l.blurb || '')), fav, more); return card;
    }));
    if (!q && bookTab === 'mine' && !choosing) cards.prepend(opener());
    if (!list.length) cards.append(h('div.empty', null, h('p', null, q ? `No look called \u201c${q}\u201d.` : bookTab === 'fav' ? 'Tap the star on any look to keep it here.' : 'Your own looks live here. Start from any look, bend it until you like it, and save it under a name.'), bookTab === 'mine' && !q && !choosing && h('button.tag.warm', { onclick: startMake }, h('span', null, icon('make'), 'Make a look'))));
    count.textContent = choosing ? 'Develop it as' : 'Looks'; const cur = cards.querySelector('.on'); if (cur) cards.scrollTop = Math.max(0, cur.offsetTop - cards.offsetTop - 60);
  }
  fill(); el.querySelector('.sheethead button:last-child').focus({ preventScroll: true });
}
const startMake = () => { closeSheet(); openMake(); };
// Paste a look somebody sent.
function opener() {
  const inp = h('input', { type: 'text', 'aria-label': 'Link or code of a shared look', placeholder: 'Paste a shared look here', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 6000 }), go = () => { if (!inp.value.trim()) return inp.focus(); const l = readLook(inp.value); if (!l) return toast('That is not a look, or part of the link is missing.'); closeSheet(); tryGuest(l); };
  inp.onpaste = () => setTimeout(() => { if (readLook(inp.value)) go(); }, 0); const f = h('form.opener', { onsubmit: e => { e.preventDefault(); go(); } }, inp, h('button.tag', null, h('span', null, 'Open'))); f.lastChild.type = 'submit'; return f;
}
// The back of one of my own cards.
function cardMenu(card, l, done) {
  if (card.querySelector('.back')) return; play('click'); let armed = 0; const shut = () => { box.remove(); }, box = h('div.back'), item = (ic, t, f) => h('button', { onclick: f }, h('i', null, icon(ic)), h('span', null, t));
  const rename = () => { const inp = h('input', { type: 'text', maxlength: 18, value: l.name, 'aria-label': 'New name', autocomplete: 'off', enterkeyhint: 'done' }), f = h('form', { onsubmit: e => { e.preventDefault(); l.name = cleanName(inp.value) || l.name; keep(); apply(); play('click'); done(); } }, h('b', null, 'New name'), inp, h('button.tag.warm', null, h('span', null, 'Rename'))); f.lastChild.type = 'submit'; box.replaceChildren(f, closeBtn(shut)); inp.focus(); inp.select(); };
  const bin = item('bin', 'Delete', () => { if (!armed) { armed = 1; bin.classList.add('hot'); bin.lastChild.textContent = 'Sure?'; return; } S.mine = S.mine.filter(x => x.id !== l.id); S.fav = S.fav.filter(x => x !== l.id); delete S.tweaks[l.id]; keep(); play('eject'); done(); apply(); });
  box.append(item('pen', 'Rename', rename), item('copy', 'Duplicate', () => { const c = { ...structuredClone(l), id: newId(), name: freshName(l.name) }; S.mine.splice(S.mine.indexOf(l) + 1, 0, c); keep(); play('click'); done(); toast(`${c.name} is a separate copy.`); }), item('share', 'Share', () => share(l)), bin, closeBtn(shut)); card.append(box); box.querySelector('button').focus({ preventScroll: true });
}

// ---------- service door ----------
const bay = $('bay'); let bayOpen = false, bayMode = ''; // 'door' for every knob, 'make' for the look maker
$('b-door').onclick = () => openBay(true); $('b-make').onclick = () => openMake(true);
const refreshBay = () => { if (bayOpen) bayMode === 'make' ? openMake() : openBay(); };
function closeBay() { if (!bayOpen) return; const from = bayMode; bayOpen = false; bayMode = ''; tileRun++; peek(false); body.classList.remove('open'); bay.hidden = true; bay.replaceChildren(); play('click'); requestAnimationFrame(() => { drawWheel(); paintLcd(); }); $(from === 'make' ? 'b-make' : 'b-door').focus({ preventScroll: true }); }
function bayStart(mode, cls, anim) { bayOpen = true; bayMode = mode; $('zoom').hidden = true; body.classList.add('open'); bay.hidden = false; bay.className = cls; if (anim) play('eject'); }
function lidOff() { if (!reduced.matches) { const lid = h('div.lid.metal', { 'aria-hidden': 'true' }, h('i.screw'), h('i.screw'), h('i.screw'), h('i.screw')); lid.onanimationend = () => lid.remove(); bay.append(lid); } bay.querySelector('.bayhead button:last-child').focus({ preventScroll: true }); }
function openBay(anim) {
  const fam = S.kind, bent = bentFam(fam); if (fam === 'bend') once('--pcb', board); else once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25)));
  tileRun++; bayStart('door', fam === 'bend' ? 'pcb' : fam === 'vbend' ? 'rack' : '', anim);
  const b = base(), controls = controlsOf(fam), val = k => { const p = tuned(base()).params; return p[k.key] === undefined ? k.def : p[k.key]; };
  const KNOBS = 'Drag a knob up or down. Double tap puts it back.', hint = fam === 'bend' ? 'Pick a tool, then join a sensor pin to a processor pin.' : fam === 'vbend' ? 'Tap a left jack, then a right one. Or drag a cable.' : KNOBS, help = h('span', null, hint);
  const again = () => { const y = scroll.scrollTop; openBay(); bay.querySelector('.bayscroll').scrollTop = y; };
  const foot = h('div.help'), reset = h('button.tag', { onclick: () => { delete S.tweaks[base().id]; keep(); play('click'); apply(); again(); }, 'aria-label': 'Put everything back' }, h('span', null, 'Reset')), save = h('button.tag', { onclick: () => {
    const old = bay.querySelector('.namer'); if (old) return old.remove(); const inp = nameBox(), own = isMine(base()), ok = over => { const l = saveLook(inp.value, over); openBay(); toast(`${over ? 'Updated' : 'Saved'}. ${l.name} is on the wheel and under Mine.`); };
    const row = h('form.namer', { onsubmit: e => { e.preventDefault(); ok(own); } }, inp, own && h('button.tag', { onclick: () => ok(false) }, h('span', null, 'As new')), h('button.tag.warm', null, h('span', null, own ? 'Update' : 'Save'))); row.lastChild.type = 'submit'; bay.querySelector('.bayhead').after(row); } }, h('span', null, 'Save'));
  const mark = () => { reset.disabled = !tweaked(base()); }, set = (key, v) => { const l = base(), t = S.tweaks[l.id] || (S.tweaks[l.id] = {}), c = controls.find(c => c.key === key), was = l.params[key] === undefined ? c ? c.def : [] : l.params[key]; if (JSON.stringify(was) === JSON.stringify(v)) delete t[key]; else t[key] = v; if (!Object.keys(t).length) delete S.tweaks[l.id]; keep(); apply(); mark(); };
  const scroll = h('div.bayscroll'), jump = h('div.jump.hs', null, h('button.go', { onclick: () => { play('click'); openMake(); } }, icon('make'), 'Make a look')), secs = [];
  const section = (name, first) => { const s = h('section', { 'aria-label': name }, !first && h('h3.grp', null, name)); scroll.append(s); const b = h('button', { onclick: () => { play('click'); scroll.scrollTo({ top: s.offsetTop - scroll.offsetTop - 2, behavior: reduced.matches ? 'auto' : 'smooth' }); } }, name); secs.push([s, b]); return s; };
  if (bent) { const s = section(fam === 'bend' ? 'Wires' : 'Cables', true); if (paired(fam)) s.append(boardPair(fam, swapBoard)); const list = val({ key: 'wires', def: [] }) || [], put = w => set('wires', w), tell = t => { help.textContent = t; }; s.append(fam === 'bend' ? patchbay(list, put, tell) : cables(list, put, tell, foot, scroll)); }
  if (!bent && paired(fam)) scroll.append(boardPair(fam, swapBoard));
  const groups = new Map(); for (const c of controls) { const k = c.group || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  const rack = fam === 'tape' && controls.find(c => c.key === 'format' && c.options); if (rack) section('Cassette', true).append(cassettes(rack, val(rack), v => set('format', v), t => { help.textContent = t; }));
  for (const [name, cs] of groups) { const s = section(name || (groups.size > 1 ? 'Other' : 'Knobs'), (!name && groups.size < 2) || (!secs.length && !!paired(fam))), grid = h('div.knobs'); for (const c of cs) if (c !== rack) grid.append(c.options ? chooser(c, val(c), v => set(c.key, v), help) : pot(c, val(c), v => set(c.key, v), help)); if (grid.children.length) s.append(grid); else { s.remove(); secs.pop(); } }
  if (secs.length > 1) jump.append(...secs.map(x => x[1])); let lit = null; const light = () => { const y = scroll.scrollTop + scroll.offsetTop + 40, end = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 4, n = end && scroll.scrollTop > 0 ? secs[secs.length - 1] : [...secs].reverse().find(x => x[0].offsetTop <= y) || secs[0]; if (!n || n === lit) return; if (lit) lit[1].removeAttribute('aria-current'); lit = n; if (n !== secs[0]) { foot.dispatchEvent(new Event('leave')); if (bent) help.textContent = KNOBS; } else if (help.textContent === KNOBS) help.textContent = hint; n[1].setAttribute('aria-current', 'true'); jump.scrollTo({ left: n[1].offsetLeft - jump.offsetLeft - 120, behavior: 'auto' }); }; scroll.onscroll = light;
  const dice = bent && IC.engines[fam].random && h('button.tag', { 'aria-label': 'Surprise me', onclick: () => { if (luck.id !== b.id) luck = { id: b.id, was: [] }; luck.was.push(copyP(S.tweaks[b.id] || {})); if (luck.was.length > 40) luck.was.shift(); surprise(); play('dial'); buzz(10); again(); } }, h('span', null, icon('dice'), 'Surprise me'));
  const undo = dice && luck.id === b.id && luck.was.length > 0 && h('button.tag.sq', { 'aria-label': 'Go back to the one before', onclick: () => { S.tweaks[b.id] = luck.was.pop(); if (!tweaked(b)) delete S.tweaks[b.id]; keep(); apply(); play('click'); again(); } }, h('span', null, icon('undo')));
  foot.append(help); if (undo) foot.append(undo); if (dice) foot.append(dice);
  bay.replaceChildren(h('div.bayhead', null, h('h2', null, b.name), reset, save, closeBtn(closeBay)), jump, scroll, foot); mark();
  scroll.querySelectorAll('.win canvas').forEach(c => c.paint()); light(); jump.scrollLeft = 0; if (anim) lidOff();
}
let luck = { id: '', was: [] }; // the settings each surprise replaced
function surprise() { const l = base(); putParams({ ...Object.fromEntries(Object.keys(l.params).map(k => [k, defOf(l.family, k)])), wires: [], ...IC.engines[l.family].random(Math.random) }); }
// Cassettes to scale, in millimetres: shell width and height, window, tape colour. Sizes are the published shell sizes.
const SHELLS = [[/vhs-?c|compact/i, 92, 59, 'vhsc'], [/vhs|s-?vhs/i, 187, 103, 'vhs'], [/hi-?8|video ?8|^8|8 ?mm|d8|digital ?8/i, 95, 62.5, 'v8'], [/beta/i, 156, 96, 'beta'], [/matic|umat|3.4/i, 221, 140, 'umat'], [/2000/i, 183, 111, 'vhs'], [/dv/i, 66, 48, 'dv'], [/reel|quad|inch|type ?c|two|\bc\b/i, 190, 190, 'reel']];
function shell(key, label) {
  const m = SHELLS.find(r => r[0].test(label)) || SHELLS.find(r => r[0].test(key)), [, w, ht, kind] = m || [0, 150, 95, /none|live|off|no tape/i.test(label + key) ? 'none' : 'vhs'], k = .4 + 10 / w, W = Math.min(82, w * k), H = Math.min(64, W * ht / w), s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'shell', 'aria-hidden': 'true' }), r = (x, y, a, b, f, o = {}) => { const e = svg('rect', { x, y, width: a, height: b, fill: f, ...o }); s.append(e); return e; }, c = (x, y, q, f, o = {}) => s.append(svg('circle', { cx: x, cy: y, r: q, fill: f, ...o }));
  if (kind === 'none') { s.append(svg('path', { d: `M4 ${H * .5}h${W * .35}M${W * .65 - 4} ${H * .5}h${W * .35}`, stroke: '#15120f', 'stroke-width': 4 })); r(W * .33, H * .3, W * .34, H * .4, '#c9c2b4', { rx: 3, stroke: '#15120f' }); return s; }
  if (kind === 'reel') { const q = H / 2 - 1; c(W / 2, H / 2, q, '#c9c4ba', { stroke: '#15120f' }); c(W / 2, H / 2, q * .82, '#3a2418'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; c(W / 2 + Math.cos(a) * q * .56, H / 2 + Math.sin(a) * q * .56, q * .24, '#8a8378'); } c(W / 2, H / 2, q * .26, '#efebe2', { stroke: '#15120f' }); return s; }
  const dark = { umat: '#4b4a46', dv: '#2c3038', v8: '#26272b' }[kind] || '#23211f'; r(.5, .5, W - 1, H - 1, dark, { rx: 2.5, stroke: '#0a0908' }); r(1.5, 1.2, W - 3, 1, 'rgba(255,255,255,.35)');
  const hub = (x, y, q, pack) => { c(x, y, pack, '#3b241a'); c(x, y, q, '#ece7dc', { stroke: '#15120f', 'stroke-width': .6 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; s.append(svg('path', { d: `M${x + Math.cos(a) * q} ${y + Math.sin(a) * q}L${x + Math.cos(a) * q * .6} ${y + Math.sin(a) * q * .6}`, stroke: '#15120f', 'stroke-width': .9 })); } };
  if (kind === 'vhsc') { r(W * .09, H * .16, W * .5, H * .66, '#c9bfa8', { rx: 1.5 }); r(W * .66, H * .2, W * .26, H * .56, '#0f0d0c', { rx: 2 }); hub(W * .79, H * .48, H * .15, H * .24); return s; }
  const small = kind === 'dv' || kind === 'v8', ly = small ? .08 : .1, lh = small ? .26 : .22; r(W * .1, H * ly, W * .8, H * lh, { vhs: '#efe7d2', beta: '#e8d9b0', umat: '#d6dde0', v8: '#d9d2c2', dv: '#cfd8e2' }[kind], { rx: 1 }); r(W * .14, H * (ly + lh * .55), W * .5, 1, 'rgba(60,40,30,.45)');
  const y = H * (small ? .62 : .64), x0 = W * (kind === 'beta' ? .3 : .27), q = H * (small ? .13 : .12); r(W * .12, y - H * .2, W * .76, H * .4, '#0d0b0a', { rx: 2, stroke: 'rgba(255,255,255,.16)' }); hub(x0, y, q, H * .19); hub(W - x0, y, q, H * .145); if (kind === 'vhs') r(W * .42, y - H * .14, W * .16, H * .28, '#23211f', { rx: 1 }); return s;
}
function cassettes(c, v, set, tell) {
  const box = h('div.tapes.hs', { role: 'radiogroup', 'aria-label': c.label }), about = o => { const f = (IC.engines.tape.formats || []).find(x => x.key === o[0]) || {}; return f.help || f.blurb || c.help || o[1]; };
  box.append(...c.options.map(o => h('button', { role: 'radio', 'aria-checked': o[0] === v, onclick: e => { if (v === o[0]) return tell(about(o)); v = o[0]; for (const b of box.children) b.setAttribute('aria-checked', b === e.currentTarget); play('motor'); buzz(12); tell(about(o)); set(v); } }, h('span.bed', null, shell(String(o[0]), String(o[1]))), h('b', null, o[1]))));
  requestAnimationFrame(() => { const on = box.querySelector('[aria-checked=true]'); if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - 90; }); return box;
}
const dec = s => { const t = String(s); return t.includes('.') ? t.split('.')[1].length : 0; };
function pot(c, v, set, help) {
  const range = c.max - c.min, n = Math.min(2, dec(c.step || 1)), cv = h('canvas'), el = h('div.pot', { role: 'slider', tabindex: 0, 'aria-label': c.label, 'aria-valuemin': c.min, 'aria-valuemax': c.max }, h('i.cap')); let last = Math.round((v - c.min) / range * 24);
  const paint = () => { el.style.setProperty('--v', clamp((v - c.min) / range, 0, 1)); el.setAttribute('aria-valuenow', v); segText(cv, (+v).toFixed(n), { digits: true, align: 'right', maxW: 13, pad: 4 }); }; cv.paint = paint;
  const go = q => { q = clamp(+(Math.round((q - c.min) / c.step) * c.step + c.min).toFixed(4), c.min, c.max); if (q === v) return; v = q; const k = Math.round((v - c.min) / range * 24); if (k !== last) { last = k; play('dial'); } paint(); set(v); };
  let y = 0, raw = 0, id = null, tap = 0, far = 0; const tell = () => { help.textContent = c.help || c.label; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.focus({ preventScroll: true }); id = e.pointerId; el.setPointerCapture(id); y = e.clientY - e.clientX; raw = v; far = 0; tell(); });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const q = e.clientY - e.clientX, d = y - q; y = q; far += Math.abs(d); raw = clamp(raw + d / 190 * range, c.min, c.max); go(raw); });
  const up = e => { if (e.pointerId !== id) return; id = null; if (far < 5 && e.type === 'pointerup') { const t = performance.now(); if (t - tap < 350) { go(c.def); play('click'); } tap = t; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.onfocus = tell; el.onkeydown = e => { const big = range / 10, d = { ArrowUp: c.step, ArrowRight: c.step, ArrowDown: -c.step, ArrowLeft: -c.step, PageUp: big, PageDown: -big }[e.key]; if (d) go(v + d); else if (e.key === 'Home') go(c.min); else if (e.key === 'End') go(c.max); else if (e.key === 'Delete' || e.key === 'Backspace') go(c.def); else return; e.preventDefault(); };
  return h('div.ctl', null, el, h('div.win', { 'aria-hidden': 'true' }, cv), h('span.lb', null, c.label));
}
function chooser(c, v, set, help) {
  const o = c.options, tell = () => { help.textContent = c.help || c.label; };
  if (o.length === 2 && /^(off|no|none)$/i.test(o[0][1])) { const b = h('button.flick', { role: 'switch', 'aria-checked': v === o[1][0], 'aria-label': c.label, onclick: () => { v = v === o[1][0] ? o[0][0] : o[1][0]; b.setAttribute('aria-checked', v === o[1][0]); st.textContent = o.find(x => x[0] === v)[1]; play('click'); tell(); set(v); } }, h('i')), st = h('span.lb', { style: 'min-height:25px;color:#ffc56a' }, (o.find(x => x[0] === v) || o[0])[1]); return h('div.ctl', null, b, st, h('span.lb', null, c.label)); }
  if (o.length > 6) { // long lists step through a window
    const win = h('div.win', { role: 'status' }), at = () => Math.max(0, o.findIndex(x => x[0] === v)), go = d => { v = o[(at() + d + o.length) % o.length][0]; win.textContent = o[at()][1]; play('dial'); tell(); set(v); }; win.textContent = o[at()][1];
    return h('div.ctl.wide', null, h('span.lb', { style: 'min-height:24px' }, c.label), h('div.pickr', null, h('button.tag.sq', { 'aria-label': `${c.label}, previous`, onclick: () => go(-1) }, h('span', null, icon('back'))), win, h('button.tag.sq', { 'aria-label': `${c.label}, next`, onclick: () => go(1) }, h('span', null, icon('next')))));
  }
  const wrap = h('div.opts', { role: 'radiogroup', 'aria-label': c.label }), wide = o.length > 3;
  wrap.append(...o.map(([k, t]) => h('button', { role: 'radio', 'aria-checked': k === v, onclick: e => { v = k; for (const b of wrap.children) b.setAttribute('aria-checked', b === e.currentTarget); play('click'); tell(); set(v); } }, t)));
  return h('div.ctl' + (wide ? '.wide' : ''), null, wide && h('span.lb', { style: 'min-height:24px' }, c.label), wrap, !wide && h('span.lb', null, c.label));
}
// Wires hang between the sensor's twelve data pins (top) and the processor's twelve (bottom).
function patchbay(list, set, tell) {
  let wires = list.map(w => ({ ...w })), from = null, drag = null, sup = 0; const OPS = IC.engines.bend.wireOps || [], op = k => OPS.find(o => o.key === k) || { color: '#fff', label: k }; let tool = patchbay.tool || (OPS[0] && OPS[0].key);
  const ops = h('div.ops', { role: 'radiogroup', 'aria-label': 'Tool' }, OPS.map(o => h('button', { role: 'radio', 'aria-checked': o.key === tool, style: `--w:${o.color}`, onclick: e => { tool = patchbay.tool = o.key; for (const b of ops.children) b.setAttribute('aria-checked', b === e.currentTarget); play('click'); arm(null); tell(o.help); } }, o.label)));
  const s = svg('svg'), pins = { a: [], b: [] }, mk = side => h('div.pins.' + (side === 'a' ? 't' : 'b'), null, Array.from({ length: 12 }, (_, i) => { const b = h('button', { 'aria-label': `${side === 'a' ? 'Sensor' : 'Processor'} pin ${i}`, 'data-side': side, 'data-i': i }); pins[side].push(b); return b; }));
  const bd = h('div.patch', null, h('div.chip.t', null, h('span', null, 'Sensor'), h('small', null, 'fine steps left, big steps right')), h('div.chip.b', null, h('span', null, 'Processor'), h('small', null, '12 data pins')), mk('a'), mk('b'), s);
  const X = i => (i + .5) / 12 * bd.clientWidth, Yt = 59, Yb = () => bd.clientHeight - 59, curve = (x0, y0, x1, y1) => { const m = Math.abs(x1 - x0) * .1 + 20; return `M${x0} ${y0}C${x0 + (x1 - x0) * .1} ${y0 + m + 18},${x1 - (x1 - x0) * .1} ${y1 - 8},${x1} ${y1}`; };
  function draw() {
    if (!bd.clientWidth) return; s.replaceChildren(); wires.forEach((w, n) => { const c = op(w.op), cut = w.op === 'cut', g = svg('g'), x1 = X(w.b), d = cut ? `M${x1 - 11} ${Yb() - 32}l22 18m0 -18l-22 18` : curve(X(w.a), Yt, x1, Yb());
      for (const [st, wd, dy] of [['rgba(0,0,0,.5)', 7, 4], [c.color, 5.5, 0], ['rgba(255,255,255,.5)', 1.4, -1.2]]) g.append(svg('path', { d, stroke: st, 'stroke-width': wd, transform: `translate(0 ${dy})` })); if (!cut) for (const [px, py] of [[X(w.a), Yt], [x1, Yb()]]) g.append(svg('circle', { cx: px, cy: py, r: 5.5, fill: '#dcdad2', stroke: '#5c574e', 'stroke-width': 1 }));
      const hit = svg('path', { d, class: 'hit', tabindex: 0, role: 'button', 'aria-label': cut ? `Reconnect processor pin ${w.b}` : `Pull out the ${c.label} wire from ${w.a} to ${w.b}` }), pull = () => { wires.splice(n, 1); play('click'); buzz(8); set(wires.map(w => ({ ...w }))); draw(); tell('Wire pulled out.'); }; hit.addEventListener('click', pull); hit.addEventListener('keydown', e => { if (['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); pull(); } }); g.append(hit); s.append(g); });
    if (drag) s.append(svg('path', { d: drag, stroke: op(tool).color, 'stroke-width': 5.5, opacity: .85 }));
  }
  const arm = b => { bd.style.setProperty('--w', op(tool).color); if (from) from.classList.remove('sel'); from = b; if (b) b.classList.add('sel'); };
  function join(a, b) { if (wires.length >= 12) return tell('No room for more wires. Pull one out first.'); if (tool === 'short' && a === b) return tell('A short needs two different pins.'); wires = wires.filter(w => !(w.op === tool && w.a === a && w.b === b)); wires.push({ op: tool, a, b }); play('click'); buzz(8); set(wires.map(w => ({ ...w }))); draw(); tell(`${op(tool).label}: ${op(tool).help}`); }
  function tapPin(b) { const i = +b.dataset.i, side = b.dataset.side; if (tool === 'cut') { if (side === 'a') return tell('Cut works on the processor pins, along the bottom.'); if (wires.some(w => w.op === 'cut' && w.b === i)) { wires = wires.filter(w => !(w.op === 'cut' && w.b === i)); set(wires); draw(); return play('click'); } return join(i, i); }
    if (!from) { arm(b); play('dial'); return tell(side === 'a' ? 'Now tap a processor pin along the bottom.' : 'Now tap a sensor pin along the top.'); } if (from === b) return arm(null); if (from.dataset.side === side) { arm(b); return play('dial'); } const f = +from.dataset.i; arm(null); side === 'b' ? join(f, i) : join(i, f); }
  bd.addEventListener('click', e => { const b = e.target.closest('.pins button'); if (b && performance.now() > sup) tapPin(b); });
  let id = null, start = null; bd.addEventListener('pointerdown', e => { const b = e.target.closest('.pins button'); if (!b || tool === 'cut') return; id = e.pointerId; start = b; start.p = [e.clientX, e.clientY]; });
  bd.addEventListener('pointermove', e => { if (e.pointerId !== id || !start) return; if (!drag && Math.hypot(e.clientX - start.p[0], e.clientY - start.p[1]) < 12) return; if (!drag) { bd.setPointerCapture(id); arm(start); } const r = bd.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, i = +start.dataset.i; drag = start.dataset.side === 'a' ? curve(X(i), Yt, x, y) : curve(x, y, X(i), Yb()); draw(); });
  const up = e => { if (e.pointerId !== id) return; id = null; if (!drag) return; drag = null; sup = performance.now() + 80; const t = e.type === 'pointerup' && (document.elementsFromPoint(e.clientX, e.clientY).find(x => x.matches && x.matches('.pins button'))), a = start; arm(null); if (t && t.dataset.side !== a.dataset.side) a.dataset.side === 'a' ? join(+a.dataset.i, +t.dataset.i) : join(+t.dataset.i, +a.dataset.i); else draw(); }; bd.addEventListener('pointerup', up); bd.addEventListener('pointercancel', up);
  new ResizeObserver(draw).observe(bd); return h('div', null, ops, bd);
}

// Analog patch bay: signal points on the left, control points on the right, cables sagging between them.
// Each cable carries a small pot by its right-hand plug: full right is the signal, full left the signal upside down.
function cables(list, set, tell, foot, scroll) {
  const E = IC.engines.vbend, B = E.board || { outs: [], ins: [] }, MAX = 8, HUES = ['#f0c22e', '#e8483a', '#ece8df', '#4db0ea', '#62c46c', '#ee8a2c', '#c07be0', '#f08db0'];
  let wires = list.map(w => ({ ...w })), from = null, drag = null, picked = null, sup = 0; const col = w => (E.wireColor && E.wireColor(w)) || HUES[Math.max(0, B.outs.findIndex(o => o.key === w.a)) % 8];
  const ROW = 36, HT = Math.max(B.outs.length, B.ins.length) * ROW + 6, s = svg('svg'), jack = { a: {}, b: {} };
  const mk = (p, side, i, n) => jack[side][p.key] = h('button.jk.' + side, { 'data-side': side, 'data-k': p.key, 'aria-label': `${side === 'a' ? 'From' : 'Into'} ${p.label}`, style: `top:${(i + .5) * (HT - 6) / n + 3 - ROW / 2}px;height:${ROW}px;--c:${side === 'a' ? col({ a: p.key, b: '', amt: 1 }) : '#1b1a19'}` }, h('span', null, p.label), h('i'));
  const bd = h('div.av', { style: `height:${HT}px` }, B.outs.map((p, i) => mk(p, 'a', i, B.outs.length)), B.ins.map((p, i) => mk(p, 'b', i, B.ins.length)), s);
  const info = (side, k) => B[side === 'a' ? 'outs' : 'ins'].find(p => p.key === k) || { label: k, help: '' }, at = (side, k) => { const e = jack[side][k]; if (!e) return null; const i = e.lastChild; return [e.offsetLeft + i.offsetLeft + i.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2]; };
  const put = () => set(wires.map(w => ({ ...w }))), name = w => `${info('a', w.a).label} into ${info('b', w.b).label}`, pct = v => `${v < 0 ? 'inverted ' : ''}${Math.round(Math.abs(v) * 100)}%`;
  const bez = ([x0, y0], [x1, y1]) => { const dx = Math.max(24, x1 - x0), g = 26 + Math.abs(y1 - y0) * .07; return [[x0, y0], [x0 + dx * .42, y0 + g], [x1 - dx * .42, y1 + g], [x1, y1]]; }, path = p => `M${p[0]}C${p[1]} ${p[2]} ${p[3]}`, on = (p, t) => { const u = 1 - t, f = i => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]; return [f(0), f(1)]; };
  const cord = (d, c, o = 1) => { const g = svg('g', { opacity: o, 'pointer-events': 'none' }); for (const [st, w, dy] of [['rgba(0,0,0,.45)', 7, 5], ['rgba(0,0,0,.65)', 6.6, 0], [c, 5, 0], ['rgba(255,255,255,.4)', 1.2, -1.3]]) g.append(svg('path', { d, stroke: st, 'stroke-width': w, transform: `translate(0 ${dy})` })); return g; };
  const plug = (x, y, c) => { const g = svg('g', { 'pointer-events': 'none' }); g.append(svg('circle', { cx: x, cy: y + 2, r: 9.5, fill: 'rgba(0,0,0,.4)' }), svg('circle', { cx: x, cy: y, r: 9, fill: c, stroke: '#17120e' }), svg('circle', { cx: x, cy: y, r: 5.2, fill: '#cfc9bd', stroke: 'rgba(0,0,0,.55)' }), svg('path', { d: `M${x - 5} ${y - 5}A7 7 0 0 1 ${x + 5} ${y - 5}`, stroke: 'rgba(255,255,255,.6)', 'stroke-width': 1.3 })); return g; };
  function draw() {
    if (!bd.clientWidth) return; s.replaceChildren(); const used = {}, top = []; for (const k of ['a', 'b']) for (const j in jack[k]) jack[k][j].classList.toggle('in', wires.some(w => w[k] === j));
    wires.forEach(w => { const p0 = at('a', w.a), p1 = at('b', w.b); if (!p0 || !p1) return; const p = bez(p0, p1), d = path(p), c = col(w), n = used[w.b] = (used[w.b] || 0) + 1, q = on(p, .8 - (n - 1) * .17), g = svg('g'); g.append(cord(d, c), plug(...p0, c), plug(...p1, c));
      const hit = svg('path', { d: 'M' + Array.from({ length: 13 }, (_, i) => on(p, .08 + i * .07).map(v => v.toFixed(1))).join('L'), class: 'hit', tabindex: 0, role: 'button', 'aria-label': `Pull out ${name(w)}` }), pull = () => out(w); hit.addEventListener('click', () => { if (performance.now() > sup) pull(); }); hit.addEventListener('keydown', e => { if (['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); pull(); } }); g.append(hit); s.append(g);
      const k = svg('g', { class: 'amt' + (picked === w ? ' sel' : ''), transform: `translate(${q})` }), needle = svg('path', { d: 'M0 -10V-3.5', stroke: '#e0491c', 'stroke-width': 3 }), turn = () => needle.setAttribute('transform', `rotate(${(w.amt || 0) * 135})`), pad = svg('circle', { r: 20, fill: 'transparent' }); turn();
      k.append(svg('circle', { r: 13.5, cy: 2, fill: 'rgba(0,0,0,.5)' }), svg('circle', { r: 13, fill: '#1a1713', stroke: c, 'stroke-width': 2 }), svg('circle', { r: 10, fill: '#cfc8bb' }), svg('path', { d: 'M-7 -5A9 9 0 0 1 7 -5', stroke: '#fff', 'stroke-width': 1.6 }), needle, pad); top.push(k);
      let id = null, y = 0, raw = 0, moved = 0; pad.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; pad.setPointerCapture(id); y = e.clientY - e.clientX; raw = w.amt || 0; moved = 0; if (picked !== w) { pick2(w, true); } });
      pad.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const q = e.clientY - e.clientX, dy = y - q; y = q; moved += Math.abs(dy); raw = clamp(raw + dy / 110, -1, 1); const v = Math.abs(raw) < .04 ? 0 : +raw.toFixed(2); if (v === w.amt) return; w.amt = v; turn(); strip(w); put(); }); const up = e => { if (e.pointerId === id) { id = null; sup = performance.now() + 80; draw(); } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); });
    s.append(...top); if (drag) s.append(cord(path(drag.p), drag.c, .9));
  }
  function pick2(w, soft) { picked = w; strip(w); if (!soft) draw(); else for (const k of s.querySelectorAll('.amt')) k.classList.remove('sel'); }
  let sl = null; function strip(w) { // the chosen cable's amount, full width, at the bottom of the panel
    let e = foot.querySelector('.ampot'); if (!w) { e && e.remove(); foot.classList.remove('cable'); return; }
    if (e && e.w === w) { if (document.activeElement !== sl) sl.value = w.amt; e.firstChild.lastChild.textContent = pct(w.amt); return; } e && e.remove(); foot.classList.add('cable');
    sl = h('input', { type: 'range', min: -1, max: 1, step: .02, value: w.amt, 'aria-label': `Amount, ${name(w)}`, oninput: () => { w.amt = Math.abs(sl.value) < .04 ? 0 : +sl.value; put(); draw(); strip(w); } }); sl.value = w.amt;
    e = h('div.ampot', null, h('span', null, h('b', null, name(w)), h('small', null, pct(w.amt))), sl, h('button.tag', { onclick: () => out(w) }, h('span', null, 'Pull out')), h('button.tag.sq', { 'aria-label': 'Done with this cable', onclick: () => pick2(null) }, h('span', null, icon('x')))); e.w = w; foot.append(e);
  }
  function out(w) { wires = wires.filter(x => x !== w); if (picked === w) picked = null; strip(picked); play('click'); buzz(8); put(); draw(); tell(`Pulled out ${name(w)}.`); }
  const arm = b => { if (from) from.classList.remove('sel'); from = b; if (b) b.classList.add('sel'); bd.classList.toggle('want-b', !!b && b.dataset.side === 'a'); bd.classList.toggle('want-a', !!b && b.dataset.side === 'b'); };
  function join(a, b) { const old = wires.find(w => w.a === a && w.b === b); if (old) { pick2(old); return tell('Those two are already joined. Turn its amount.'); } if (wires.length >= MAX) return tell('All eight cables are in use. Pull one out first.'); const w = { a, b, amt: .6 }; wires.push(w); play('click'); buzz(8); put(); picked = w; strip(w); draw(); tell(info('b', b).help || name(w)); }
  bd.addEventListener('click', e => { const b = e.target.closest('.jk'); if (!b || performance.now() < sup) return; const side = b.dataset.side; if (picked) pick2(null); if (!from) { arm(b); play('dial'); return tell(`${info(side, b.dataset.k).help || info(side, b.dataset.k).label} ${side === 'a' ? 'Now tap a jack on the right.' : 'Now tap a jack on the left.'}`); } if (from === b) return arm(null); if (from.dataset.side === side) { arm(b); play('dial'); return tell(info(side, b.dataset.k).help); } const f = from.dataset.k; arm(null); side === 'b' ? join(f, b.dataset.k) : join(b.dataset.k, f); });
  let id = null, start = null, last = null, edge = 0; const slide = () => { if (!drag) return; const r = scroll.getBoundingClientRect(), d = last.clientY < r.top + 36 ? -7 : last.clientY > r.bottom - 36 ? 7 : 0; if (d) { scroll.scrollTop += d; follow(); } edge = requestAnimationFrame(slide); };
  const under = e => document.elementsFromPoint(e.clientX, e.clientY).find(x => x.closest && x.closest('.jk')), follow = () => { const r = bd.getBoundingClientRect(), p = [last.clientX - r.left, last.clientY - r.top], j = at(start.dataset.side, start.dataset.k); drag.p = start.dataset.side === 'a' ? bez(j, p) : bez(p, j); const t = under(last), n = t && t.closest('.jk'); for (const x of bd.querySelectorAll('.over')) x.classList.remove('over'); if (n && n.dataset.side !== start.dataset.side) n.classList.add('over'); draw(); };
  bd.addEventListener('pointerdown', e => { const b = e.target.closest('.jk'); if (!b || (e.pointerType === 'touch' && !e.target.matches('i'))) return; id = e.pointerId; start = b; start.p = [e.clientX, e.clientY]; });
  bd.addEventListener('pointermove', e => { if (e.pointerId !== id || !start) return; last = e; if (!drag) { if (Math.hypot(e.clientX - start.p[0], e.clientY - start.p[1]) < 10) return; bd.setPointerCapture(id); if (picked) pick2(null); arm(start); drag = { c: start.dataset.side === 'a' ? col({ a: start.dataset.k, b: '', amt: 1 }) : '#cfc9bd' }; cancelAnimationFrame(edge); edge = requestAnimationFrame(slide); } follow(); });
  const up = e => { if (e.pointerId !== id) return; id = null; if (!drag) return; cancelAnimationFrame(edge); drag = null; sup = performance.now() + 80; const t = e.type === 'pointerup' && under(e), n = t && t.closest('.jk'), a = start; for (const x of bd.querySelectorAll('.over')) x.classList.remove('over'); arm(null); if (n && n.dataset.side !== a.dataset.side) a.dataset.side === 'a' ? join(a.dataset.k, n.dataset.k) : join(n.dataset.k, a.dataset.k); else draw(); }; bd.addEventListener('pointerup', up); bd.addEventListener('pointercancel', up);
  foot.addEventListener('leave', () => { if (picked) pick2(null); }); new ResizeObserver(draw).observe(bd); return h('div', null, h('div.avhead', null, h('span', null, 'Signal from'), h('span', null, 'Control into')), bd);
}

// ---------- names, saving ----------
const cleanName = t => String(t).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim(), newId = () => 'my-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const taken = n => allLooks().some(l => l.name.toLowerCase() === n.toLowerCase()), freshName = n => { if (!taken(n)) return n; const b = n.replace(/ \d+$/, ''); for (let i = 2; ; i++) { const t = [...b].slice(0, 15).join('').trim() + ' ' + i; if (!taken(t)) return t; } };
const NAMES = { emul: ['Silver Gelatin Latent Amber Midnight Halide Tender Lantern Copper Quiet Glowing Velvet', 'Tram Diner Subway Bakery Harbour Marquee Alley Orchard Ferry Lamplight Kiosk Terrace'], film: ['Amber Velvet Dusty Honey Lemon Faded Copper Peach Silver Tender Salt Paper', 'Sunday Motel Orchard Matinee Balcony Postcard August Harbour Pocket Lido Porch Cinema'], tape: ['Plastic Velvet Late Neon Soft Rental Static Basement Sugar Satin Lazy Beige', 'Wedding Sitcom Arcade Curfew Aerobics Garage Rerun Disco Karaoke Mall Snowday Cartoon'], digi: ['Pocket Frosty Chrome Bubble Mini Cyber Pixel Candy Icy Tiny Glossy Party', 'Upload Flash Ringtone Holiday Locker Mirror Weekend Toast Selfie Lagoon Battery Glitter'], bend: ['Rogue Molten Liquid Feral Toxic Broken Solar Haunted Fizzy Crooked Hot Wild', 'Solder Circuit Parrot Lava Ribbon Prism Lizard Jam Socket Comet Magma Wire'], vbend: ['Melted Wobbly Haunted Acid Purple Drunk Velvet Loose Ghost Electric Runaway Crooked', 'Sync Broadcast Raster Weather Burst Mixer Feedback Channel Antenna Phantom Signal Scanline'] };
function funName(f) { const [a, b] = (NAMES[f] || NAMES.film).map(s => s.split(' ')), one = l => l[Math.floor(Math.random() * l.length)]; for (let i = 0; i < 20; i++) { const n = `${one(a)} ${one(b)}`; if (!taken(n)) return n; } return freshName(`${one(a)} ${one(b)}`); }
const nameBox = () => h('input', { type: 'text', maxlength: 18, value: isMine(base()) ? base().name : [...cleanName(guest === base() ? guest.name : funName(S.kind))].slice(0, 18).join(''), 'aria-label': 'Name for your look', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', onfocus: e => e.target.select() });
function saveLook(name, over) { // over: replace my own look instead of adding one
  const cur = base(), n = [...cleanName(name)].slice(0, 18).join('') || 'My look', params = structuredClone(tuned(cur).params); let l;
  if (over && isMine(cur)) { l = cur; l.name = n; l.params = params; }
  else { const src = cur.from ? allLooks().find(x => x.id === cur.from) : cur; l = { id: newId(), family: cur.family, name: freshName(n), blurb: src && src !== guest ? `Your own, made from ${src.name}.` : 'A look someone shared.', params, from: cur.from || (guest === cur ? '' : cur.id), ...(cur.aspect && { aspect: cur.aspect }) }; S.mine.push(l); }
  delete S.tweaks[cur.id]; if (guest === cur) guest = null; S.look[l.family] = l.id; keep(); apply(); play('click'); buzz(10); return l;
}

// ---------- sharing ----------
// A look as plain text: version, kind, starting look, shape, settings, wires, name. Settings left at normal are not written.
function codeOf(l) {
  const p = tuned(l).params, esc = v => encodeURIComponent(String(v)).replace(/[~,:!'()*]/g, c => '%' + c.charCodeAt(0).toString(16)), kv = controlsOf(l.family).filter(c => p[c.key] !== undefined && p[c.key] !== c.def).map(c => `${c.key}:${c.options ? esc(p[c.key]) : snap(c, +p[c.key])}`);
  const w = (p.wires || []).map(w => l.family === 'bend' ? `${w.op}.${w.a}.${w.b}` : `${w.a}.${w.b}.${Math.round(w.amt * 100)}`); let n; try { n = esc(cleanName(l.name)); } catch { n = 'Shared%20look'; }
  return ['1', l.family, esc(l.from || (isMine(l) ? '' : l.id)), (l.aspect || '').replace(':', 'x'), kv.join(','), w.join(','), n].join('~');
}
// Anything may be pasted here, so only what the engines know gets through, inside its limits.
function readLook(t) {
  const m = /1~[^\s"'<>]+/.exec(String(t).slice(0, 8000).replace(/%7E/gi, '~').replace(/%2C/gi, ',').replace(/%3A/gi, ':')); if (!m) return null; const q = m[0].split('~'); if (q.length < 7) return null;
  const un = s => { try { return decodeURIComponent(s); } catch { return ''; } }, [, f, from, asp, kv, ws] = q, nm = q.slice(6).join('~'); /* a name may hold the mark itself */ if (!FAMS.includes(f) || !IC.engines[f]) return null;
  const params = {}; for (const s of kv.split(',').slice(0, 200)) { const i = s.indexOf(':'), c = i > 0 && controlsOf(f).find(c => c.key === s.slice(0, i)), v = un(s.slice(i + 1)); if (!c) continue; if (c.options) { const o = c.options.find(o => String(o[0]) === v); if (o) params[c.key] = o[0]; } else if (v !== '' && Number.isFinite(+v)) params[c.key] = snap(c, +v); }
  if (bentFam(f)) params.wires = goodWires(f, ws.split(',').slice(0, 40).map(s => { const [x, y, z = ''] = s.split('.'); return f === 'bend' ? { op: x, a: y ? +y : NaN, b: z ? +z : NaN } : { a: x, b: y, amt: z ? +z / 100 : NaN }; }));
  const src = IC.looks.find(l => l.id === un(from) && l.family === f), aspect = asp.replace('x', ':'), name = [...cleanName(un(nm))].slice(0, 24).join('').trim() || 'Shared look';
  return { id: 'guest', family: f, name, blurb: src ? `Shared, made from ${src.name}.` : 'A shared look.', params, ...(src && { from: src.id }), ...(['3:4', '4:3', '1:1', '9:16', '16:9', '2:3', '3:2'].includes(aspect) && { aspect }) };
}
const linkOf = l => location.href.split('#')[0] + '#look=' + codeOf(l);
async function share(l) {
  const url = linkOf(l); play('click'); if (navigator.share) try { await navigator.share({ title: `${l.name}, a look for iCamera`, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast(`Link to ${l.name} copied. Send it to anyone.`); } catch { if (sheet) closeSheet(); if (!openSheet('setup')) return; const inp = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Link to this look', onfocus: e => e.target.select() }); $('setup').replaceChildren(h('div.plate.metal', null, h('div.sheethead', null, h('h2', null, `Share ${l.name}`), closeBtn(closeSheet)), h('div.namer', null, inp), h('p', null, 'Copy this link and send it. Whoever opens it can try the look and keep it.'))); inp.focus(); }
}
function dropGuest() { if (!guest) return; delete S.tweaks.guest; guest = null; }
function tryGuest(l) { if (recording) return toast('Stop the recording first.'); closeBay(); dropGuest(); delete S.tweaks.guest; guest = l; setKind(l.family); toast(`${l.name} is ready to try. Keep it, or turn it away.`); }
$('g-no').onclick = () => { const f = S.kind; dropGuest(); play('click'); setKind(f, true); }; $('g-yes').onclick = () => { if (!guest) return; const l = saveLook(guest.name, false); drawWheel(); toast(`${l.name} is yours now. Find it under Mine.`); };
function fromHash() { if (!location.hash.startsWith('#look=')) return; const l = readLook(location.hash); try { history.replaceState(null, '', location.pathname + location.search); } catch {} if (sheet) closeSheet(); l ? tryGuest(l) : toast('That shared look could not be read. Part of the link may be missing.', 6000); }
addEventListener('hashchange', fromHash);

// ---------- look maker ----------
// One session starts from the look that is on, and every step can be undone.
let M = null, tileRun = 0, covering = false, peeking = false;
const curParams = () => fullOf(base()), sig = p => JSON.stringify(Object.entries(p).sort((a, b) => a[0] < b[0] ? -1 : 1)), copyP = p => structuredClone(p);
const macrosOf = f => { const m = IC.engines[f].macros; return m && m.length ? m : controlsOf(f).filter(c => !c.options).slice(0, 6).map(c => ({ key: c.key, label: c.label, less: 'Less', more: 'More', params: { [c.key]: [c.min, c.max] } })); };
// Each macro moves its knobs from where the look stands toward their far ends.
function macroOn(p, pos, f) {
  const o = { ...p }, cs = controlsOf(f); for (const m of macrosOf(f)) { const t = pos[m.key]; if (!t) continue; for (const k in m.params) { const c = cs.find(c => c.key === k && !c.options), [lo, hi] = m.params[k], to = t > 0 ? hi : lo; if (!c || typeof to !== 'number' || typeof p[k] !== 'number') continue; const d = to - p[k]; if (typeof lo === 'number' && typeof hi === 'number' && d * (hi - lo) * t < 0) continue; /* already past that end */ o[k] = clamp(o[k] + d * Math.abs(t), c.min, c.max); } }
  for (const c of cs) if (!c.options && o[c.key] !== p[c.key]) o[c.key] = snap(c, o[c.key]); return o;
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15, some = a => a[Math.floor(Math.random() * a.length)];
function mutateWires(list, f, wild) {
  const E = IC.engines[f], w = structuredClone(list || []), pins = f === 'bend' ? null : E.board || { outs: [], ins: [] }, extra = () => { const r = E.random ? E.random(Math.random).wires || [] : []; return r.length ? [some(r)] : []; };
  for (const x of w) if (Math.random() < .35 + .4 * wild) { if (f === 'bend') { const k = some(['a', 'b']); x[k] = clamp(x[k] + some([-2, -1, 1, 2]), 3, 11); if (x.a === x.b && x.op === 'short') x.a = Math.max(0, x.b - 1); if (x.op === 'cut') x.a = x.b; if (Math.random() < wild * .4) x.op = some(['short', 'jumper', 'invert']); } else { x.amt = clamp(+(x.amt + gauss() * (.3 + wild)).toFixed(2), -1, 1); if (Math.random() < wild * .5) { if (Math.random() < .5) x.a = some(pins.outs).key; else x.b = some(pins.ins).key; } } }
  if (w.length > 1 && Math.random() < .2) w.splice(Math.floor(Math.random() * w.length), 1); if (w.length < 4 && Math.random() < .25 + .4 * wild) w.push(...extra()); const seen = new Set(); return w.filter(x => { const k = [x.op, x.a, x.b].join(); return seen.has(k) ? false : seen.add(k); }).slice(0, 8);
}
function mutate(p, f, wild, n) { // the first two only turn the big knobs, the rest reach deeper or borrow from a relative
  const pos = {}, ms = macrosOf(f); for (const m of ms) if (Math.random() < .4 + .35 * wild) pos[m.key] = clamp(gauss() * (.5 + 1.1 * wild), -1, 1); if (!Object.keys(pos).length) pos[some(ms).key] = some([-1, 1]) * (.35 + .5 * wild); let q = macroOn(p, pos, f); const cs = controlsOf(f), nums = cs.filter(c => !c.options);
  if (n > 1) for (let i = 1 + Math.floor(Math.random() * (2 + 4 * wild)); i--;) { const c = some(nums), k = /^(ev|exposure|gain|mp|lines|jpeg|black|bright)/i.test(c.key) ? .35 : 1; q[c.key] = snap(c, q[c.key] + gauss() * (c.max - c.min) * (.06 + .32 * wild) * k); }
  if (n === 3 || n === 5 || Math.random() < wild * .3) { const kin = looksIn(f).filter(l => l.id !== base().id); if (kin.length) { const o = fullOf(some(kin)), near = .25 + .5 * wild; for (const c of cs) if (Math.random() < near) q[c.key] = c.options ? (Math.random() < .35 + wild * .5 ? o[c.key] : q[c.key]) : snap(c, q[c.key] + (o[c.key] - q[c.key]) * (.4 + .6 * Math.random())); if (bentFam(f) && Math.random() < wild && o.wires && o.wires.length) q.wires = o.wires; } }
  if (bentFam(f)) q.wires = mutateWires(q.wires, f, n < 2 ? wild * .5 : wild); return q;
}
// Between two looks: knobs glide, switches flip one after another, cables fade from one set to the other.
function blend(a, b, t, f) {
  const o = {}, cs = controlsOf(f), sw = cs.filter(c => c.options && a[c.key] !== b[c.key]); for (const c of cs) { const i = sw.indexOf(c); o[c.key] = c.options ? t >= (i === 0 ? .5 : .32 + .36 * ((i * .618) % 1)) ? b[c.key] : a[c.key] : t <= 0 ? a[c.key] : t >= 1 ? b[c.key] : snap(c, a[c.key] + (b[c.key] - a[c.key]) * t); }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!(k in o) && k !== 'wires') o[k] = t < .5 ? a[k] : b[k];
  if (bentFam(f)) { const A = a.wires || [], B = b.wires || []; if (t <= 0 || t >= 1) o.wires = copyP(t <= 0 ? A : B); else if (f === 'bend') { const seen = new Set(); o.wires = [...A.slice(0, Math.round(A.length * (1 - t))), ...B.slice(0, Math.round(B.length * t))].filter(x => { const k = [x.op, x.a, x.b].join(); return seen.has(k) ? false : seen.add(k); }); }
    else { const m = new Map(); for (const [l, k] of [[A, 1 - t], [B, t]]) for (const w of l) { const id = w.a + '>' + w.b, x = m.get(id) || { a: w.a, b: w.b, amt: 0 }; x.amt += w.amt * Math.sin(k * Math.PI / 2); m.set(id, x); } o.wires = [...m.values()].map(w => ({ ...w, amt: clamp(+w.amt.toFixed(2), -1, 1) })).filter(w => Math.abs(w.amt) > .02).sort((x, y) => Math.abs(y.amt) - Math.abs(x.amt)).slice(0, 8); } }
  return o;
}
function peek(on) { if (peeking === on) return; peeking = on; if (!on) return apply(); try { pipe && pipe.setLook({ ...look, params: M.start }); } catch (e) { fault(e); } if (review) { shotImg.hidden = true; review.dirty = true; } }
// The small pictures are drawn on the same graphics canvas as the viewfinder, so the last live picture covers it meanwhile.
async function tileOf(src, l, run) {
  while (pipe.busy() || working || exposing || recording || recStarting) { await wait(50); if (run !== tileRun) return null; } const own = !freezeOn && shotImg.hidden, w = view.width, ht = view.height; if (own) { freeze.width = w; freeze.height = ht; try { freeze.getContext('2d').drawImage(view, 0, 0); } catch {} freeze.hidden = false; freezeOn = covering = true; } pipe.lock(true);
  try { const o = await pipe.shoot(src, { look: { ...l, aspect: '1:1' }, seed: 77 }), c = canvasOf(240, 240), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, 240, 240); drop(o); return c; }
  finally { if (review) review.dirty = true; if (own) { const t0 = performance.now(); while (performance.now() - t0 < 450 && (view.width !== w || view.height !== ht)) await new Promise(r => requestAnimationFrame(r)); covering = false; letGo(); } if (!recording) pipe.lock(false); }
}
const tiny = canvasOf(16, 16), tinyX = tiny.getContext('2d', { willReadFrequently: true }); function glance(c) { tinyX.drawImage(c, 0, 0, 16, 16); const d = tinyX.getImageData(0, 0, 16, 16).data, o = []; for (let i = 0; i < d.length; i++) if (i % 4 < 3) o.push(d[i]); return o; }
const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length, flat = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return m < 7 || m > 249 || a.reduce((s, v) => s + Math.abs(v - m), 0) / a.length < 5; };
async function stillNow() { // the live picture, or the last photo, or a drawn scene
  const f = frameNow(); if (f) return f; try { const l = (await IC.Roll.list()).find(m => m.kind !== 'video'), it = l && await IC.Roll.get(l.id); if (it && it.original) { const c = await decode(it.original), o = squareOf(c); drop(c); return o; } } catch {}
  const c = canvasOf(320, 320), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 210); g.addColorStop(0, '#5b86b8'); g.addColorStop(1, '#f3cf9c'); x.fillStyle = g; x.fillRect(0, 0, 320, 320); x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(225, 120, 26, 0, 7); x.fill(); x.fillStyle = '#6d7f72'; x.beginPath(); x.moveTo(0, 190); x.lineTo(90, 120); x.lineTo(170, 200); x.lineTo(250, 150); x.lineTo(320, 200); x.lineTo(320, 320); x.lineTo(0, 320); x.fill(); x.fillStyle = '#3e5a34'; x.fillRect(0, 232, 320, 88); x.fillStyle = '#c23b2c'; x.fillRect(60, 190, 80, 66); x.fillStyle = '#e8dcc4'; x.fillRect(78, 208, 20, 22); return c;
}

function openMake(anim) {
  if (recording) return toast('Stop the recording first.'); if (!pipe) return toast(engineErr, 6000);
  once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25))); const b = base(), fam = b.family, now = curParams();
  if (!M || M.id !== b.id || M.look !== b) M = { id: b.id, look: b, start: now, hist: [], tab: (M && M.tab) || 'tune', wild: M ? M.wild : .4, base: now, pos: {}, kids: null, gen: 1, a: now, b: '', t: 0, thumbs: new Map() }; else if (sig(M.last) !== sig(now)) { M.hist.push({ ...M, params: M.last }); Object.assign(M, { base: now, pos: {}, kids: null, a: now, b: '', t: 0 }); } M.last = now; if (anim && M.kids) for (const k of M.kids) k.pic = null; // same variations, but of what the camera sees now
  bayStart('make', 'maker', anim); tileRun++;
  const m = M, help = h('span'), tell = t => { help.textContent = t; }, stage = h('div.mk'), own = isMine(b), inp = nameBox(); if (m.name) inp.value = m.name; else m.name = inp.value; inp.oninput = () => { m.name = inp.value; };
  const push = () => { m.hist.push({ params: m.last, base: m.base, pos: { ...m.pos }, kids: m.kids, gen: m.gen, a: m.a, b: m.b, t: m.t, tab: m.tab }); if (m.hist.length > 60) m.hist.shift(); if (m.hist.length > 6) m.hist[m.hist.length - 7].kids = null; mark(); }, put = p => { m.last = copyP(p); putParams(p); mark(); };
  const save = over => { const l = saveLook(inp.value, over); M = null; closeBay(); lcdSay('Saved', 900); toast(over ? `${l.name} is updated.` : `${l.name} is saved. Find it on the wheel and under Mine.`); };
  const undo = h('button.tag', { 'aria-label': 'Undo', onclick: () => { const s = m.hist.pop(); if (!s) return; play('click'); const { params, ...r } = s; Object.assign(m, r); m.last = copyP(params); putParams(params); show(); mark(); } }, h('span', null, icon('undo'), h('em', null, 'Undo')));
  const before = h('button.tag', { 'aria-label': 'Hold to see the starting look' }, h('span', null, icon('compare'), h('em', null, 'Before'))); { const on = e => { if (e.pointerId !== undefined) before.setPointerCapture(e.pointerId); before.classList.add('hold'); peek(true); }, off = () => { before.classList.remove('hold'); peek(false); }; before.onpointerdown = on; before.onpointerup = before.onpointercancel = off; before.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(e); } }; before.onkeyup = before.onblur = off; }
  const mark = () => { undo.disabled = !m.hist.length; before.disabled = sig(m.last) === sig(m.start); };
  const TABS = { tune: ['Tune', tune], breed: ['Breed', breed], mix: ['Mix', mix] }, tabs = h('div.modes', { role: 'tablist' }, Object.entries(TABS).map(([k, [t]]) => h('button', { role: 'tab', 'data-k': k, onclick: () => { if (m.tab === k) return; m.tab = k; play('click'); show(); } }, t)));
  const foot = h('div.help', null, help, h('button.tag', { onclick: () => share({ ...tuned(base()), name: cleanName(inp.value) || b.name }), 'aria-label': 'Share this look' }, h('span', null, icon('share'), 'Share')), h('button.tag', { onclick: () => { openBay(); play('click'); } }, h('span', null, 'All knobs')));
  const form = h('form.bayhead', { onsubmit: e => { e.preventDefault(); save(own); } }, inp, own && h('button.tag', { onclick: () => save(false), 'aria-label': 'Save as a new look' }, h('span', null, 'As new')), h('button.tag.warm', null, h('span', null, own ? 'Update' : 'Save')), closeBtn(closeBay)); form.children[own ? 2 : 1].type = 'submit';
  bay.replaceChildren(form, h('div.modebar', null, tabs, undo, before), stage, foot);

  function show() { tileRun++; for (const x of tabs.children) x.setAttribute('aria-selected', x.dataset.k === m.tab); stage.className = 'mk ' + m.tab; TABS[m.tab][1](); mark(); }
  function tune() {
    if (sig(macroOn(m.base, m.pos, fam)) !== sig(m.last)) { m.base = m.last; m.pos = {}; } tell('Slide up or down. Double tap to centre.');
    stage.replaceChildren(h('div.eqs', null, macrosOf(fam).slice(0, 8).map(k => fader(k, m.pos[k.key] || 0, push, t => { m.pos = { ...m.pos, [k.key]: t }; put(macroOn(m.base, m.pos, fam)); }))));
  }
  function breed() {
    tell('Tap your favourite. The next six grow from it.'); const grid = h('div.kids'), wild = h('input.fad', { type: 'range', min: 0, max: 1, step: .02, 'aria-label': 'How wild', oninput: () => { m.wild = +wild.value; }, onchange: () => { push(); m.kids = null; litter(); } }); wild.value = m.wild;
    stage.replaceChildren(grid, h('div.wild', null, h('b', null, 'Tame'), wild, h('b', null, 'Wild'), h('button.tag', { 'aria-label': 'Six new ones', onclick: () => { push(); play('dial'); m.kids = null; litter(); } }, h('span', null, icon('dice'), 'New six')))); litter();
    function litter() {
      const run = ++tileRun; if (!m.kids) m.kids = Array.from({ length: 6 }, (_, n) => ({ n, p: mutate(m.last, fam, m.wild, n), pic: null })); const parent = m.last;
      grid.replaceChildren(...m.kids.map((k, i) => { const e = k.el = h('button.kid', { 'aria-label': `Variation ${i + 1}`, onclick: () => { if (run !== tileRun) return; play('shutter'); buzz(12); push(); e.classList.add('won'); put(k.p); m.kids = null; m.gen++; const r = ++tileRun; setTimeout(() => { if (r === tileRun && m === M && m.tab === 'breed') litter(); }, 260); } }, k.pic || h('i')); return e; }));
      if (m.kids.every(k => k.pic)) return; (async () => { const src = await stillNow(), l = { ...tuned(b) }; let mum = null; const old = [];
        try { if (run !== tileRun) return; const c = await tileOf(src, { ...l, params: parent }, run); if (!c) return; mum = glance(c); drop(c); } catch (e) { console.warn(e); }
        for (const k of m.kids || []) { if (k.pic) continue; for (let go = 0; go < 3; go++) { if (run !== tileRun) return; let c; try { c = await tileOf(src, { ...l, params: k.p }, run); } catch (e) { console.warn(e); } if (run !== tileRun) return c && drop(c); const g = c && glance(c); if (go < 2 && (!g || flat(g) && !(mum && flat(mum)) || (mum && apart(g, mum) < 3 + 5 * m.wild) || old.some(o => apart(g, o) < 3))) { if (c) drop(c); k.p = mutate(parent, fam, Math.min(1, m.wild + .15 * go), k.n); await wait(40); continue; } if (c) { old.push(g); k.pic = c; k.el.replaceChildren(c); } break; } await wait(90); } })();
    }
  }
  function mix() {
    const kin = looksIn(fam).filter(l => l.id !== b.id); if (m.b && sig(blend(m.a, fullOf(kin.find(l => l.id === m.b) || b), m.t, fam)) !== sig(m.last)) m.b = ''; if (!m.b) { m.a = m.last; m.t = 0; } let B = m.b && fullOf(kin.find(l => l.id === m.b)), held = false; const run = tileRun;
    tell(m.b ? 'Slide between the two looks.' : 'Pick a second look to mix in.'); const right = h('b'), sl = h('input.fad.big', { type: 'range', min: 0, max: 1, step: .01, 'aria-label': 'Mix', oninput: () => { if (!held) { held = true; push(); } m.t = +sl.value; put(blend(m.a, B, m.t, fam)); }, onchange: () => { held = false; play('click'); } }), list = h('div.kin.hs', { role: 'radiogroup', 'aria-label': 'Second look' });
    const lab = () => { const l = kin.find(l => l.id === m.b); right.textContent = l ? l.name : 'Pick one'; sl.disabled = !l; sl.value = m.t; for (const x of list.children) x.setAttribute('aria-checked', x.look.id === m.b); }, seen = new Set(); let on = false, src = null;
    const next = async () => { if (on) return; on = true; src = src || await stillNow(); while (seen.size && run === tileRun) { const e = seen.values().next().value; seen.delete(e); io.unobserve(e); try { let c = m.thumbs.get(e.look.id); if (!c) { c = await tileOf(src, tuned(e.look), run); if (!c) break; m.thumbs.set(e.look.id, c); } e.firstChild.replaceChildren(c); } catch (x) { console.warn(x); } await wait(90); } on = false; };
    const io = new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); next(); }, { root: list, rootMargin: '0px 90px' });
    list.append(...kin.map(l => { const e = h('button', { role: 'radio', onclick: () => { push(); play('dial'); buzz(8); if (m.b && m.t >= 1) m.a = m.last; m.b = l.id; B = fullOf(l); m.t = .5; put(blend(m.a, B, m.t, fam)); lab(); tell('Slide between the two looks.'); } }, h('span', null, h('i')), h('small', null, l.name)); e.look = l; io.observe(e); return e; }));
    stage.replaceChildren(list, h('div.xf', null, h('b', null, 'Your look'), right, sl)); lab(); const cur = [...list.children].find(e => e.look.id === m.b); if (cur) list.scrollLeft = cur.offsetLeft - 120;
  }
  show(); if (anim) lidOff();
}
// A mixing desk slider with a notch in the middle.
function fader(k, t, begin, set) {
  const slot = h('div.slot2', { role: 'slider', tabindex: 0, 'aria-label': k.label, 'aria-valuemin': -100, 'aria-valuemax': 100 }, h('i.lit'), h('i.capf')), el = h('div.eq', null, h('small', null, k.more || 'More'), slot, h('small', null, k.less || 'Less'), h('b' + (k.label.includes(' ') ? '.two' : ''), null, k.label));
  const paint = () => { slot.style.setProperty('--t', t); slot.setAttribute('aria-valuenow', Math.round(t * 100)); slot.setAttribute('aria-valuetext', !t ? 'untouched' : `${Math.round(Math.abs(t) * 100)}% ${t > 0 ? k.more || 'more' : k.less || 'less'}`); slot.classList.toggle('moved', !!t); }; paint();
  let id = null, y = 0, raw = 0, tap = 0, far = 0, begun = false; const go = v => { v = clamp(v, -1, 1); if (Math.abs(v) < .05) v = 0; v = +v.toFixed(2); if (v === t) return; if (!begun) { begun = true; begin(); } if (!v || Math.round(v * 8) !== Math.round(t * 8)) play('dial'); if (!v) buzz(6); t = v; paint(); set(t); };
  slot.addEventListener('pointerdown', e => { e.preventDefault(); slot.focus({ preventScroll: true }); id = e.pointerId; slot.setPointerCapture(id); y = e.clientY; raw = t; far = 0; begun = false; slot.classList.add('grab'); });
  slot.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const d = y - e.clientY; y = e.clientY; far += Math.abs(d); raw = clamp(raw + d * 2 / Math.max(60, slot.clientHeight - 30), -1, 1); go(raw); });
  const up = e => { if (e.pointerId !== id) return; id = null; slot.classList.remove('grab'); if (far < 5 && e.type === 'pointerup') { const n = performance.now(); if (n - tap < 350) { begun = false; go(0); } tap = n; } }; slot.addEventListener('pointerup', up); slot.addEventListener('pointercancel', up);
  slot.onkeydown = e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .25, PageDown: -.25 }[e.key]; begun = false; if (d) go(Math.abs(t + d) < .051 && t ? 0 : t ? t + d : d * 1.2); else if (e.key === 'Home') go(-1); else if (e.key === 'End') go(1); else if (e.key === 'Delete' || e.key === 'Backspace') go(0); else return; e.preventDefault(); }; return el;
}

// ---------- settings plate ----------
$('b-setup').onclick = () => {
  if (!openSheet('setup')) return; const row = (k, t, d, f) => { const b = h('button.row', { role: 'switch', 'aria-checked': !!S[k], onclick: () => { S[k] = !S[k]; b.setAttribute('aria-checked', S[k]); f && f(); play('click'); paintLcd(); keep(); } }, h('span', null, h('b', null, t), h('small', null, d)), h('i')); return b; };
  const p = h('div.plate.metal', null, h('div.sheethead', null, h('h2', null, 'Settings'), closeBtn(closeSheet)), row('sound', 'Sounds', 'Shutter, dials and motor', () => { IC.Sound.enabled = S.sound; }), row('date', 'Date stamp', 'Orange figures shone onto each photo'), row('mic', 'Record sound with video', 'Asks for the microphone the first time'), row('big', 'Larger photos', 'Sharper where the phone allows it, a little slower', () => { Cam.hiRes = S.big; }), IC.engines.emul && looksIn('emul').length && row('bath', 'Finish crystal film by itself', 'Counts every crystal while you carry on. Off saves battery: develop a photo from the roll when you want it.', () => { if (S.bath) IC.Roll.list().then(l => { for (const m of l) if (m.dev && m.dev.state === 'quick') IC.Roll.update(m.id, { dev: { ...m.dev, state: 'wait' } }).then(() => bathAdd(m.id), () => {}); else if (under(m)) bathAdd(m.id); }, () => {}); else { const j = Bath.job; Bath.q = []; if (j) j.ctl.abort(); } }), row('rate', 'Show frame rate', 'Pictures per second in the viewfinder', paintOsd), h('p', null, 'Turn the wheel or swipe the picture to change the look. Pinch to zoom. Everything stays on this phone.'));
  $('setup').replaceChildren(p); $('setup').onclick = e => { if (e.target === $('setup')) closeSheet(); }; p.querySelector('.row').focus({ preventScroll: true });
};

// ---------- roll ----------
let rollList = [], rollURLs = [], viewing = null; const free = () => { rollURLs.forEach(u => URL.revokeObjectURL(u)); rollURLs = []; };
$('tray').onclick = async () => { if (!openSheet('roll')) return; await rollGrid(); };
const importBtn = () => h('button.tag', { onclick: async () => { let p; try { p = IC.pickPhoto(); const c = await p; if (!c) return; const o = trim(c, false, { aspect: `${c.width}:${c.height}` }); drop(c); await redevelop(o, Date.now()); drop(o); } catch (e) { toast(e.message || 'That picture could not be opened.'); } } }, h('span', null, icon('import'), 'Import'));
const bathWord = id => { const j = Bath.job; return j && j.id === id ? Bath.paused ? 'Paused' : `${Math.floor(j.v * 100)}%` : Bath.q.includes(id) ? 'In line' : 'Unfinished'; };
// Keeps the contact prints and the list in step with the bath without redrawing the page under someone's finger.
Bath.subs.add((id, what, x) => {
  const m = rollList.find(m => m.id === id); if (m && x) Object.assign(m, x, { blob: undefined }); const g = rollGrid.strip; if (!m || !g || !g.isConnected || sheet !== $('roll') || viewing) return; const e = g.of(id); if (!e) return; const im = e.querySelector('.im'), nm = e.querySelector('[data-nm]'), b = im.querySelector('.bath');
  if (what === 'done') { const u = URL.createObjectURL(m.thumb); rollURLs.push(u); im.querySelector('img').src = u; nm.textContent = nm.dataset.nm; if (b) { b.style.setProperty('--p', 1); setTimeout(() => b.remove(), 900); } } else if (under(m)) { nm.textContent = bathWord(id); if (b) b.level(); }
});
async function rollGrid(focus = true) {
  const el = $('roll'); once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25))); try { rollList = await IC.Roll.list(); } catch { rollList = []; } if (sheet !== el) return; free();
  const strip = h('div.strip', null, rollList.map((m, i) => { const u = m.thumb ? URL.createObjectURL(m.thumb) : ''; if (u) rollURLs.push(u); const nm = (m.look && m.look.name) || 'Photo'; return h('button.neg', { 'aria-label': `${m.kind === 'video' ? 'Video' : 'Photo'} ${rollList.length - i}, ${nm}`, onclick: () => { play('click'); openView(i); } }, h('span.im', null, u && h('img', { src: u, alt: '' }), m.kind === 'video' && icon('play'), under(m) && liquid(m.id)), h('span.cap2', null, h('span', null, rollList.length - i), h('span', { 'data-nm': nm }, under(m) ? bathWord(m.id) : nm))); }));
  strip.of = id => strip.children[rollList.findIndex(m => m.id === id)]; rollGrid.strip = strip;
  el.replaceChildren(h('div.sheethead', null, h('h2', null, 'Roll'), importBtn(), closeBtn(closeSheet)), h('div.table', null, rollList.length ? strip : h('p.empty', null, working ? 'Developing. Your photo lands here in a moment.' : 'Nothing here yet. Close this and press the shutter.'))); if (focus) el.querySelector('.sheethead button:last-child').focus({ preventScroll: true });
}
async function redevelop(orig, when, l = tuned(base())) { // a stored original through another look
  toast(`Developing with ${l.name}`, 1500); await wait(60); const dev = devNote(l, S.date, when), out = await develop(orig, l, S.date, when, null, dev && dev.seed), r = await file(out, orig, l, when, dev); drop(out); trayPut(r.thumb, false, r.id); play('eject'); if (sheet !== $('roll')) return; rollList = await IC.Roll.list(); await openView(rollList.findIndex(m => m.id === r.id)); 
}
async function decode(blob) { const u = URL.createObjectURL(blob), i = new Image(); try { i.src = u; await i.decode(); const c = canvasOf(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; } finally { URL.revokeObjectURL(u); } }
let lock = null; async function awake(on) { try { if (!on) { const l = lock; lock = null; if (l) await l.release(); return true; } if (!navigator.wakeLock) return false; const l = await navigator.wakeLock.request('screen'); if (lock) lock.release(); lock = l; if (!viewing || !viewing.waits) awake(false); return true; } catch { return false; } } // a locked phone stops the page
document.addEventListener('visibilitychange', () => { if (!document.hidden && viewing && viewing.waits) awake(true); });
function closeView(toGrid) { if (viewing && viewing.it && viewing.it.kind === 'video') IC.Recorder.watching(false); if (!viewing) return; awake(false); const v = viewing; viewing = null; Bath.subs.delete(v.tick); v.urls.forEach(u => URL.revokeObjectURL(u)); drop(v.canvas); if (toGrid) rollGrid(); }
async function openView(i) {
  if (i < 0 || i >= rollList.length) return; const meta = rollList[i], it = await IC.Roll.get(meta.id); if (sheet !== $('roll')) return; if (!it) return toast('That picture could not be read.');
  closeView(); const v = viewing = { i, it, urls: [], canvas: null }, url = b => { const u = URL.createObjectURL(b); v.urls.push(u); return u; }, isV = it.kind === 'video', nm = (it.look && it.look.name) || 'Imported', deep = it.look && it.look.family === 'emul' && it.original && pipe && IC.engines.emul && it.dev, film = it.look && it.look.family === 'film' && it.original && IC.film && IC.film.scope;
  if (isV) IC.Recorder.watching(true);
  const pic = isV ? h('video', { src: url(it.blob), controls: true, playsinline: true, loop: true, preload: 'metadata' }) : h('img', { src: url(it.blob), alt: `Photo with ${nm}`, draggable: 'false' }), was = it.original && !isV && h('img', { src: url(it.original), alt: 'Original photo', hidden: true, draggable: 'false' }), badge = h('span.was', { hidden: true }, 'Original'), micro = h('canvas.micro', { hidden: true, width: 800, height: 800, 'aria-label': 'Film crystals under the microscope' });
  const when = new Date(it.time || it.id); let line = `${nm}, ${when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}${isV ? '' : `, ${it.w} by ${it.h}`}${it.dev && it.dev.n ? `. ${many(it.dev.n)} crystals` : ''}`; const info = h('p.info', { 'aria-live': 'polite' }, line);
  const wet = deep && it.dev.state === 'wait' && liquid(it.id), tank = deep && it.dev.state !== 'done' && bathPlate(it); if (wet) { wet.style.setProperty('--r', it.w / it.h); if (Bath.q.indexOf(it.id) > 1) { Bath.q = Bath.q.filter(x => x !== it.id); Bath.q.splice(1, 0, it.id); } } // the one being looked at goes next
  const stage = h('div.stage', null, pic, was, badge, wet, micro, i > 0 && h('button.side.prev', { 'aria-label': 'Newer', onclick: () => openView(i - 1) }, icon('back')), i < rollList.length - 1 && h('button.side.nxt', { 'aria-label': 'Older', onclick: () => openView(i + 1) }, icon('next')));
  const tool = (ic, t, f, x = {}) => h('button.tool', { onclick: f, ...x }, h('i', null, icon(ic)), t);
  const name = `icamera-${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}-${String(when.getHours()).padStart(2, '0')}${String(when.getMinutes()).padStart(2, '0')}${String(when.getSeconds()).padStart(2, '0')}`;
  const cmp = was && tool('compare', 'Compare', null, { 'aria-label': 'Hold to see the original' }); if (cmp) { const show = on => { was.hidden = badge.hidden = !on; cmp.classList.toggle('hold', on); }; cmp.onpointerdown = e => { cmp.setPointerCapture(e.pointerId); show(true); }; cmp.onpointerup = cmp.onpointercancel = () => show(false); cmp.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(true); } }; cmp.onkeyup = cmp.onblur = () => show(false); cmp.onclick = null; }
  let aim = false; const scopeOff = () => { aim = false; stage.classList.remove('aim'); micro.hidden = true; info.textContent = line; };
  const saveNow = async () => { let r; try { r = await IC.save(it.blob, name); } catch { r = 'hold'; } if (r === 'hold') info.textContent = `Press and hold the ${isV ? 'video' : 'picture'}, then choose Save to Photos.`; else if (r === 'saved') toast('Saved.'); else if (r === 'shared') toast('Done.');  };
  // Still in the bath: take it as it is, or be told when it is ready. Phones only open the share sheet from a tap, so ready means one more tap.
  const swap = (a, b) => { a.replaceWith(b); const f = b.querySelector('button'); f && f.focus({ preventScroll: true }); }, ready = old => { v.waits = v.ask = null; awake(false); const b = h('div.ask', null, h('span.say', null, 'It is ready.'), h('button.tag', { onclick: () => swap(b, tools) }, h('span', null, 'Later')), h('button.tag.warm', { onclick: () => { swap(b, tools); saveNow(); } }, h('span', null, 'Save it'))); swap(old, b); play('eject'); }, askSave = () => { play('click'); const now = h('button.tag', { onclick: () => { swap(ask, tools); saveNow(); } }, h('span', null, 'Save the quick version')), hold = h('button.tag.warm', { onclick: () => { v.waits = ask; play('click'); if (Bath.paused) bathPause(false); say.textContent = 'Keep this page open and the phone unlocked.'; awake(true).then(ok => { if (ok && v.waits) say.textContent = 'Keep this page open. The screen stays on until it is ready.'; }); hold.replaceWith(h('button.tag', { onclick: () => { v.waits = null; awake(false); swap(ask, tools); } }, h('span', null, 'Back'))); } }, h('span', null, 'Wait for it')), say = h('span.say', null, 'This photo is still developing.'), ask = h('div.ask', null, say, now, hold); v.ask = ask; swap(tools, ask); };
  const tools = h('div.tools', null, tool('save', 'Save', () => { if (wet && !v.done && Bath.q.includes(it.id)) return askSave(); saveNow(); }), cmp,
    !isV && it.original && tool('again', 'Redevelop', async e => { const b = e.currentTarget; b.disabled = true; let c; try { c = await decode(it.original); } catch { b.disabled = false; return toast('The original could not be read.'); }
      if (sheet !== $('roll') || viewing !== v) return drop(c); closeSheet(); if (!openSheet('book')) return drop(c); const l0 = it.look || {}; { const f = looksIn(l0.family).length ? l0.family : S.kind; bookTab = dialOf(f); bookSub = PAIRS[bookTab] ? f : ''; bookFmt = bookFind = ''; }
      choosing = { pic: c, id: l0.id, done: async l => { try { if (openSheet('roll')) { await openView(Math.max(0, rollList.findIndex(m => m.id === it.id))); if (l) await redevelop(c, when.getTime(), tuned(l)); } } catch (x) { console.error(x); toast('That did not develop. Try again.'); } drop(c); } }; book(); }, { 'aria-label': 'Develop again with another look' }),
    deep && tool('scope', 'Microscope', () => openScope(it), { 'aria-label': 'Look at the crystals under the microscope' }),
    film && tool('loupe', 'Grain', async () => { if (aim) return scopeOff(); aim = true; stage.classList.add('aim'); info.textContent = 'Tap a spot on the picture to see its crystals.'; if (!v.canvas) try { v.canvas = await decode(it.original); } catch { scopeOff(); } }),
    tool('bin', 'Delete', () => { play('click'); const ask = h('div.ask', null, h('span', { style: 'width:100%;text-align:center' }, `Delete this ${isV ? 'video' : 'photo'}? It cannot be brought back.`), h('button.tag', { onclick: () => ask.replaceWith(tools) }, h('span', null, 'Keep it')), h('button.tag.hot', { onclick: async () => { bathDrop(it.id); try { await IC.Roll.remove(it.id); } catch { toast('It could not be deleted.'); return; } trayLast(); rollList = rollList.filter(m => m.id !== it.id); rollList.length ? openView(Math.min(i, rollList.length - 1)) : closeView(true); } }, h('span', null, 'Delete'))); tools.replaceWith(ask); ask.querySelector('button').focus(); }));
  // The finished photo replaces the quick one in place; nothing the person has open or is holding changes.
  if (tank) { v.tick = (id, what, x) => { if (viewing !== v) return; tank.show(); if (id !== it.id) return; if (wet) wet.level(); if (what === 'stop' && v.ask && v.ask.isConnected) { swap(v.ask, tools); v.ask = v.waits = null; awake(false); } if (what !== 'done') return; v.done = true; const u = url(x.blob), n = new Image(); n.src = u; n.decode().catch(() => {}).then(() => { if (viewing !== v) return; Object.assign(it, x); pic.src = u; line = `${nm}. ${many(x.dev.n)} crystals, every one counted`; if (!aim) info.textContent = line; if (wet) { wet.style.setProperty('--p', 1); setTimeout(() => wet.remove(), 1100); } tank.remove(); if (v.ask && v.ask.isConnected) ready(v.ask); }); }; Bath.subs.add(v.tick); }
  let x0 = null, y0 = 0; stage.onpointerdown = e => { x0 = e.target.closest('button') ? null : e.clientX; y0 = e.clientY; }; stage.onpointerup = e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 45 && Math.abs(d) > Math.abs(e.clientY - y0)) return openView(i + (d < 0 ? 1 : -1)); if (aim && Math.abs(d) < 10) look2(e); };
  function look2(e) { if (!v.canvas) return; if (!micro.hidden) { micro.hidden = true; info.textContent = 'Tap another spot, or press Grain to finish.'; return; } const r = pic.getBoundingClientRect(), k = Math.min(r.width / it.w, r.height / it.h), u = (e.clientX - r.left - (r.width - it.w * k) / 2) / (it.w * k), q = (e.clientY - r.top - (r.height - it.h * k) / 2) / (it.h * k); if (u < 0 || q < 0 || u >= 1 || q >= 1) return;
    try { const s = IC.film.scope(v.canvas, it.look.params, u, q); crystals(micro, s); micro.hidden = false; info.textContent = `A square ${s.size} thousandths of a millimetre wide. ${s.dev.toLocaleString()} of ${s.total.toLocaleString()} simulated crystals caught enough light.`; play('dial'); } catch (x) { console.error(x); toast('The microscope could not focus there.'); } }
  $('roll').replaceChildren(h('div.sheethead', { style: 'padding-left:4px' }, h('button.tag', { onclick: () => closeView(true) }, h('span', null, icon('back'), 'Roll')), h('h2', { style: 'text-align:center' }, `${rollList.length - i} of ${rollList.length}`), closeBtn(closeSheet)), stage, info, ...(tank ? [tank] : []), tools); if (!toastEl.hidden) $('roll').append(toastEl); if (tank) tank.show();
  tools.querySelector('button').focus({ preventScroll: true });
}
// What the bath is doing with this photo, on the same amber glass as the look readout.
function bathPlate(it) {
  const cv = h('canvas', { 'aria-hidden': 'true' }), a = h('span'), b = h('span'), bar = h('i.meter', null, h('i')), box = h('div.lcd', { role: 'status' }, h('span.lcd-t', null, a, b), cv, bar), lab = h('span'), btn = h('button.tag', { onclick: () => { play('click'); act(); } }, lab), el = h('div.tank', null, box, btn), all = crystalsIn(it.look, ...frameOf(it)); let act = () => {}, was = '';
  el.show = () => {
    const j = Bath.job && Bath.job.id === it.id ? Bath.job : null, n = Bath.q.indexOf(it.id), set = (t, u, seg, l, warm, f, v) => { a.textContent = t; b.textContent = u; lab.textContent = l; btn.classList.toggle('warm', warm); btn.hidden = !l; act = f; bar.style.setProperty('--p', v); if (was !== seg + cv.clientWidth) { was = seg + cv.clientWidth; segText(cv, seg, { maxW: 14, digits: true }); } };
    const [q, unit] = many(all).split(' ');
    if (j) { const got = unit === 'billion' ? (j.v * all / 1e9).toFixed(1) : Math.round(j.v * all / 1e6); set(`Developing ${Math.floor(j.v * 100)}%`, leftOf(j), `${got} of ${q} ${unit || ''}`, Bath.paused ? 'Go on' : 'Pause', Bath.paused, () => bathPause(!Bath.paused), j.v); }
    else if (n >= 0) set(n < 2 ? 'Next in the bath' : 'In line for the bath', '', `${q} ${unit || ''}`, '', false, () => {}, 0);
    else set(it.dev.state === 'wait' ? 'Not finished' : 'Quick version', 'crystals to count', `${q} ${unit || ''}`, 'Develop', true, () => { if (Bath.paused) bathPause(false); const id = it.id, dev = { ...it.dev, state: 'wait' }; IC.Roll.update(id, { dev }).then(() => { const m = rollList.find(m => m.id === id); if (m) m.dev = dev; bathAdd(id, true); if (viewing && viewing.it === it) openView(rollList.indexOf(m)); }, () => toast('The roll could not be changed.')); }, 0);
  }; return el;
}
function crystals(cv, r) { // developed crystals leave dye clouds, or silver in black and white
  const x = cv.getContext('2d'), k = 800 / r.size, l = r.list, ink = r.L === 3 ? ['#5fc4d8', '#dd6fb0', '#efd64e'] : ['#4a4644']; x.globalCompositeOperation = 'source-over'; x.fillStyle = r.L === 3 ? '#f2b98c' : '#ece8e0'; x.fillRect(0, 0, 800, 800); x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < l.length; i += 6) { if (!l[i + 5]) continue; const a = l[i] * k, b = l[i + 1] * k, s = Math.max(1.5, l[i + 2] * k), t = l[i + 3]; x.fillStyle = ink[l[i + 4]] || ink[0]; x.beginPath(); for (let n = 0; n < 6; n++) x.lineTo(a + s * Math.cos(t + n * 1.0472), b + s * Math.sin(t + n * 1.0472)); x.fill(); }
}

// ---------- the microscope ----------
// Draws only when something moved. While a view is still being made, the last one is slid and scaled under the finger.
const TOP = 3; // the coarse knob ends at 10^3 times
const nice = um => { const e = 10 ** Math.floor(Math.log10(um)), m = um / e; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * e; }, lengthOf = um => um >= 1000 ? `${+(um / 1000).toFixed(2)} mm` : `${+um.toFixed(um < 1 ? 2 : 1)} \u00b5m`;
const VIEWS = { dye: ['Dye', 'Dye clouds, as on the finished film.'], crystals: ['Crystals', 'Silver crystals, before they are washed out.'], stack: ['Stack', 'Layers lifted apart. Drag to tilt.'] };
let closeScope = () => {};
async function openScope(it) {
  if (Scope) return; const el = $('scope'), l = { ...it.look, params: tidy('emul', it.look.params), aspect: frameOf(it).join(':') }, W = it.w / Math.max(it.w, it.h), H = it.h / Math.max(it.w, it.h), from = document.activeElement;
  once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25)));
  const V = { x: .5, y: .5, z: 0, view: 'dye', layer: 'all', tilt: .55 }, MIN = -.12, D = () => eye.clientWidth || 300, zoom = () => 10 ** V.z; let raf = 0, last = null, idle = 0, busyT = 0, soft = 1, over = false, fetching = false, tries = 0, url = '';
  const cv = h('canvas', { 'aria-hidden': 'true' }), barI = h('i'), barT = h('b'), sbar = h('div.sbar', null, barT, barI), wait0 = h('p.focusing', null, 'Focusing'), eye = h('div.eye', { tabindex: 0, role: 'application', 'aria-label': 'Eyepiece. Arrow keys move, plus and minus change the magnification.' }, h('div.port', null, cv), h('i.glare'), sbar, wait0);
  const num = h('canvas'), knob = h('div.brass', { role: 'slider', tabindex: 0, 'aria-label': 'Magnification', 'aria-valuemin': 1, 'aria-valuemax': 1000 }, h('i.kn'), h('i.kc')), note = h('p.note');
  const im = h('img', { alt: '', draggable: 'false' }), spot = h('i.spot'), film = h('span.film', { style: `--w:${W};--h:${H}` }, im, spot), slide = h('div.slip', { 'aria-hidden': 'true' }, film); url = URL.createObjectURL(it.thumb || it.blob); im.src = url;
  const group = (cls, label, list, key) => { const e = h('div.' + cls, { role: 'radiogroup', 'aria-label': label }, list.map(([k, t]) => h('button', { role: 'radio', 'data-k': k, onclick: () => { if (V[key] === k) return; V[key] = k; play('dial'); buzz(8); sync(); draw(); } }, h('i'), h('span', null, t)))); return e; };
  const modes = group('modes', 'What to look at', Object.entries(VIEWS).map(([k, v]) => [k, v[0]]), 'view'), gels = group('gels', 'Layer', [['all', 'All'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']], 'layer');
  const nose = h('div.nose', { role: 'group', 'aria-label': 'Lenses' }, [0, 1, 2, 3].map(n => h('button', { 'aria-label': `${10 ** n} times`, onclick: () => { play('eject'); buzz(12); glide(n); } }, h('span', null, `${10 ** n}\u00d7`))));
  const head = h('div.sheethead', null, h('button.tag', { onclick: () => closeScope() }, h('span', null, icon('back'), 'Photo')), h('h2', null, 'Microscope'), h('button.tag.warm', { onclick: snapshot }, h('span', null, icon('save'), 'Save view')));
  el.replaceChildren(head, h('div.eyebox', null, eye), h('div.arm', null, nose, h('div.bench', null, slide, h('div.focus', null, h('div.win', { 'aria-hidden': 'true' }, num), knob), gels), modes, note)); el.hidden = false; $('roll').inert = true; Scope = el; play('motor');

  const mono = () => !!(last && last.layers && last.layers.length === 1); // black and white: one coating, silver instead of dye
  function sync() {
    V.z = clamp(V.z, MIN, TOP); const Z = zoom(), edge = (v, side) => { const m = Math.min(.5, .3 / Z / side); return clamp(v, m, 1 - m); }; V.x = edge(V.x, W); V.y = edge(V.y, H); /* corners can be looked at, but the view never slides off into the dark */ segText(num, `${Z < 9.95 && Math.abs(Z - 1) > .02 ? Z.toFixed(1) : Math.round(Z)}X`, { digits: true, align: 'right', maxW: 14.5, pad: 4 });
    knob.style.setProperty('--v', V.z * 150 + 'deg'); knob.setAttribute('aria-valuenow', Math.round(Z)); knob.setAttribute('aria-valuetext', `${Math.round(Z)} times`); for (const [e, k] of [[modes, V.view], [gels, V.layer]]) for (const b of e.children) b.setAttribute('aria-checked', b.dataset.k === k);
    [...nose.children].forEach((b, i) => b.setAttribute('aria-pressed', Math.abs(V.z - i) < .02)); const s = 1 / Z; spot.style.cssText = `left:${V.x * 100}%;top:${V.y * 100}%;width:max(7px,${s / W * 100}%);height:max(7px,${s / H * 100}%)`; spot.classList.toggle('far', s > 1.3);
    const u = last && last.um ? last.um / Z : 0, dp = V.layer === 'all' ? null : last && (last.layers || []).find(x => x.key === V.layer), what = dp ? `${gels.querySelector(`[data-k=${V.layer}]`).textContent} layer, ${dp.from} to ${dp.to} \u00b5m deep.` : mono() && V.view === 'dye' ? 'Silver grain, as on the finished film.' : VIEWS[V.view][1]; /* microns per css pixel */ sbar.hidden = !u; if (u) { const n = nice(u * D() * .34); barI.style.width = n / u + 'px'; barT.textContent = lengthOf(n); note.textContent = `${what} ${lengthOf(+(u * D()).toPrecision(2))} across.`; } else note.textContent = what; if (mono()) { V.layer = 'all'; for (const b of gels.children) b.disabled = b.dataset.k !== 'all'; modes.firstChild.lastChild.textContent = 'Grain'; }
    if (last && last.view === V.view) { const k = Z / last.z, q = D() * Z; cv.style.transform = `translate(${(last.x - V.x) * W * q}px,${(last.y - V.y) * H * q}px) scale(${k})`; }
  }
  const draw = () => { if (!raf && !over) raf = requestAnimationFrame(paint); };
  async function load() { // the original goes to the graphics chip and is let go
    if (fetching) return; fetching = true; try { if (++tries > 4) throw new Error('The microscope could not be set up. Reload the page.'); const full = await IC.Roll.get(it.id); if (!full || !full.original) throw new Error('The original could not be read.'); let c = await decode(full.original);
      if (it.dev && it.dev.stamp) { const d = dated(c, it.dev.when); drop(c); c = d; }
      while (pipe.busy()) await wait(50); if (!over) pipe.microscope(c, { look: l, seed: it.dev.seed, ...opts(64) }); drop(c); } catch (e) { console.error(e); if (!over) { closeScope(); toast(e.message || 'The microscope could not be set up.'); } } fetching = false; if (over) return; wait0.hidden = true; draw();
  }
  const opts = px => ({ look: l, x: V.x, y: V.y, zoom: Math.max(1, zoom()), view: V.view, layer: V.layer, tilt: V.view === 'stack' ? V.tilt : 0, w: px, h: px });
  function paint() {
    raf = 0; if (over) return; const st = pipe.scopeState(); if (st === 'load') return load(); if (st === 'busy') { if (!busyT) busyT = performance.now(); return draw(); }
    const ms = pipe.stats.scope || 0; if (ms > 45 && soft > .35) soft *= .8; else if (ms && ms < 22 && soft < 1) soft = Math.min(1, soft * 1.12); busyT = 0; // moving views get coarser on a slow chip, then sharp once still
    const full = Math.min(1100, Math.round(D() * Math.min(3, devicePixelRatio || 1))), px = Math.round(full * (idle ? 1 : soft)); idle = 0;
    let r; try { r = pipe.microscope(null, opts(px)); } catch (e) { console.error(e); closeScope(); return toast('The microscope could not focus there.'); } if (!r) return draw();
    put(cv, r, px); last = { x: V.x, y: V.y, z: zoom(), view: V.view, layers: r.layers, um: r.umPerPixel * r.w / D() * Math.max(1, zoom()) }; tries = 0; sync(); clearTimeout(paint.t); if (px < full) paint.t = setTimeout(() => { idle = 1; draw(); }, 140);
  }
  function put(c, r, px) { if (c.width !== px) c.width = c.height = px; const x = c.getContext('2d'), k = Math.min(1, zoom()), q = px * k, o = [px / 2, px / 2]; x.fillStyle = '#090807'; x.fillRect(0, 0, px, px); x.imageSmoothingQuality = 'high'; x.drawImage(r.canvas, 0, 0, r.w, r.h, o[0] - q / 2, o[1] - q / 2, q, q); }
  let gl = 0; function glide(to) { cancelAnimationFrame(gl); const a = V.z, t0 = performance.now(), T = reduced.matches ? 1 : 420 + 220 * Math.abs(to - a), f = n => { if (over) return; const t = clamp((n - t0) / T, 0, 1); V.z = a + (to - a) * (t * t * (3 - 2 * t)); sync(); draw(); if (t < 1) gl = requestAnimationFrame(f); }; gl = requestAnimationFrame(f); }
  let notch = 0; const turn = (dz, px = 0, py = 0) => { cancelAnimationFrame(gl); const a = zoom(); V.z = clamp(V.z + dz, MIN, TOP); const b = zoom(), q = D(); V.x += px / q / W * (1 / a - 1 / b); V.y += py / q / H * (1 / a - 1 / b); const n = Math.round(V.z * 12); if (n !== notch) { notch = n; play('dial'); } sync(); draw(); };
  const move = (dx, dy) => { cancelAnimationFrame(gl); const q = D() * zoom(); V.x -= dx / q / W; if (V.view === 'stack') V.tilt = clamp(V.tilt - dy / 260, 0, 1); else V.y -= dy / q / H; sync(); draw(); };

  // fingers: one moves, two pinch
  const pts = new Map(); let d0 = 0, m0 = null, tap = 0, far = 0; const mid = () => { const p = [...pts.values()], r = eye.getBoundingClientRect(), a = p[0], b = p[1] || p[0]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2 - r.left - r.width / 2, y: (a[1] + b[1]) / 2 - r.top - r.height / 2 }; };
  eye.addEventListener('pointerdown', e => { if (e.target.closest('.snap')) return; e.preventDefault(); eye.focus({ preventScroll: true }); pts.set(e.pointerId, [e.clientX, e.clientY]); try { eye.setPointerCapture(e.pointerId); } catch {} m0 = mid(); if (pts.size === 1) far = 0; });
  eye.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); const m = mid(), dx = m.x - m0.x, dy = m.y - m0.y; far += Math.abs(dx) + Math.abs(dy); if (pts.size > 1) { far += 99; const q = D() * zoom(); V.x -= dx / q / W; V.y -= dy / q / H; if (m0.d > 12 && m.d > 12) turn(Math.log10(m.d / m0.d), m.x, m.y); else { sync(); draw(); } } else if (dx || dy) move(dx, dy); m0 = m; });
  const up = e => { if (!pts.delete(e.pointerId)) return; if (pts.size) { m0 = mid(); return; } if (e.type === 'pointerup' && far < 8) { const n = performance.now(); if (n - tap < 330) { const r = eye.getBoundingClientRect(), a = zoom(); V.x += (e.clientX - r.left - r.width / 2) / (D() * a) / W; V.y += (e.clientY - r.top - r.height / 2) / (D() * a) / H; tap = 0; glide(Math.min(TOP, V.z + .7)); } else tap = n; } }; eye.addEventListener('pointerup', up); eye.addEventListener('pointercancel', up);
  eye.addEventListener('wheel', e => { e.preventDefault(); const r = eye.getBoundingClientRect(); turn(-e.deltaY / 500, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); }, { passive: false });
  eye.onkeydown = e => { const s = e.shiftKey ? 120 : 40, m = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) move(...m); else if (e.key === '+' || e.key === '=') turn(.1); else if (e.key === '-' || e.key === '_') turn(-.1); else if (e.key === '0' || e.key === 'Home') glide(0); else return; e.preventDefault(); };
  { let id = null, y = 0; knob.addEventListener('pointerdown', e => { e.preventDefault(); knob.focus({ preventScroll: true }); id = e.pointerId; knob.setPointerCapture(id); y = e.clientY - e.clientX; }); knob.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const q = e.clientY - e.clientX; turn((y - q) / 130); y = q; }); const off = e => { if (e.pointerId === id) id = null; }; knob.addEventListener('pointerup', off); knob.addEventListener('pointercancel', off); knob.addEventListener('wheel', e => { e.preventDefault(); turn(-e.deltaY / 500); }, { passive: false }); }
  knob.onkeydown = e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .5, PageDown: -.5 }[e.key]; if (d) turn(d); else if (e.key === 'Home') glide(0); else if (e.key === 'End') glide(TOP); else return; e.preventDefault(); };
  { let on = false; const at = e => { const r = film.getBoundingClientRect(); cancelAnimationFrame(gl); V.x = (e.clientX - r.left) / r.width; V.y = (e.clientY - r.top) / r.height; sync(); draw(); }; slide.addEventListener('pointerdown', e => { e.preventDefault(); on = true; slide.setPointerCapture(e.pointerId); at(e); }); slide.addEventListener('pointermove', e => { if (on) at(e); }); for (const n of ['pointerup', 'pointercancel']) slide.addEventListener(n, () => { on = false; }); }

  async function snapshot() { // the round view goes out as a square print with its scale bar and a label
    if (over || !last) return; play('shutter'); for (let i = 0; pipe.scopeState() !== 'ok'; i++) { if (i > 100 || over) return toast('Try again in a moment.'); await wait(40); }
    const px = 1100, r = pipe.microscope(null, opts(px)); if (!r) return toast('Try again in a moment.'); const c = canvasOf(px, px + 92), t = canvasOf(px, px), x = c.getContext('2d'); put(t, r, px); x.drawImage(t, 0, 0); drop(t); draw();
    const u = r.umPerPixel / Math.min(1, zoom()) * r.w / px, n = nice(u * px * .3), w = n / u, f = s => `600 ${s}px "Saira Semi Condensed","Avenir Next Condensed","Arial Narrow",sans-serif`; for (const [col, lw] of [['rgba(0,0,0,.75)', 12], ['#fff', 5]]) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(40, px - 58); x.lineTo(40, px - 36); x.lineTo(40 + w, px - 36); x.lineTo(40 + w, px - 58); x.stroke(); } x.font = f(34); x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 7; x.strokeText(lengthOf(n), 42, px - 72); x.fillStyle = '#fff'; x.fillText(lengthOf(n), 42, px - 72);
    x.fillStyle = '#f6ecd8'; x.fillRect(0, px, px, 92); x.fillStyle = '#33291c'; x.font = f(36); x.textBaseline = 'middle'; x.fillText(`${it.look.name}, ${Math.round(zoom())}\u00d7`, 40, px + 47, 640); x.textAlign = 'right'; x.fillText(`${mono() && V.view === 'dye' ? 'Grain' : VIEWS[V.view][0]}${V.layer === 'all' ? '' : `, ${{ r: 'red', g: 'green', b: 'blue' }[V.layer]} layer`}`, px - 40, px + 47, 360);
    const b = await toBlob(c, .94); drop(c); let s; try { s = await IC.save(b, `icamera-microscope-${Date.now()}`); } catch { s = 'hold'; } if (s === 'saved') toast('Saved.'); else if (s === 'shared') toast('Done.'); else if (s === 'hold' && !over) { const u = URL.createObjectURL(b), shut = () => { URL.revokeObjectURL(u); box.remove(); }, box = h('div.snap', null, h('img', { src: u, alt: 'Saved microscope view' }), h('p', null, 'Press and hold the picture, then choose Save to Photos.'), closeBtn(shut)); el.append(box); }
  }
  const seen = new ResizeObserver(() => { idle = 1; sync(); draw(); }); seen.observe(eye); const redo = () => { if (!document.hidden) draw(); }; document.addEventListener('visibilitychange', redo);
  closeScope = () => { closeScope = () => {}; over = true; cancelAnimationFrame(raf); cancelAnimationFrame(gl); clearTimeout(paint.t); seen.disconnect(); document.removeEventListener('visibilitychange', redo); pipe.scopeEnd(); URL.revokeObjectURL(url); drop(cv); el.hidden = true; el.replaceChildren(); Scope = null; $('roll').inert = false; body.append(toastEl); if (sheet) sheet.append(toastEl); play('click'); from && from.focus && from.focus({ preventScroll: true }); };
  sync(); eye.focus({ preventScroll: true }); load();
}

// ---------- page manners ----------
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', e => { if (!e.target.closest('.stage img,.stage video,.snap img,#shot,input')) e.preventDefault(); });
document.addEventListener('touchmove', e => { if (!e.target.closest('.cards,.table,.bayscroll,.plate,.hs,input')) e.preventDefault(); }, { passive: false });
let sizeT = 0; const resized = () => { clearTimeout(sizeT); sizeT = setTimeout(() => { apply(); drawWheel(); if (bayOpen) bay.querySelectorAll('.win canvas').forEach(c => c.paint()); }, 60); }; addEventListener('resize', resized); land.addEventListener('change', resized);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintLcd);

// ---------- go ----------
mode(); $('b-timer').setAttribute('aria-pressed', !!S.timer); $('b-shape').setAttribute('aria-pressed', S.shape !== 'auto');
if (!base()) { const f = KINDS.find(k => looksIn(k[0]).length); if (f) S.kind = f[0]; }
if (base()) { setKind(S.kind, true); fromHash(); trayLast().then(bathResume); loop(); switchOn(); } else setPower('off', 'The looks could not be loaded. Reload the page.');
if (engineErr) toast(engineErr, 8000);
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
IC.ui = { bath: Bath, state: S, pipe, codeOf, readLook, mutate, blend, macroOn, fullOf }; // the last six are here for tests
}
