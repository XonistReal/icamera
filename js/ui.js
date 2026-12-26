// The camera body: everything you see and touch. Engines, device access and the picture pipeline live in the other files.
'use strict';
{
const $ = i => document.getElementById(i), body = $('cam'), reduced = matchMedia('(prefers-reduced-motion:reduce)');
const KINDS = [['film', 'Film', 0, 0, -45], ['tape', 'Tape', 1, 0, 45], ['digi', 'Digital', 1, 1, 135], ['bend', 'Bent', 0, 1, 225]];
const kindName = f => (KINDS.find(k => k[0] === f) || [0, f])[1], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wait = ms => new Promise(r => setTimeout(r, ms));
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
const S = { kind: 'film', look: {}, tweaks: {}, mine: [], fav: [], video: false, after: false, sound: true, mic: true, date: false, shape: 'auto', timer: 0, facing: 'environment', big: false, rate: false };
try { const o = JSON.parse(localStorage.getItem('icamera2')); if (o && typeof o === 'object') for (const k in S) if (o[k] != null && typeof o[k] === typeof S[k] && Array.isArray(o[k]) === Array.isArray(S[k])) S[k] = o[k]; } catch {}
// Saved settings may be old or damaged: keep only what still makes sense.
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o), text = t => typeof t === 'string' && t !== '';
S.mine = S.mine.filter(l => plain(l) && text(l.id) && l.id.startsWith('my-') && text(l.name) && text(l.family) && plain(l.params)); S.fav = S.fav.filter(text);
for (const k in S.tweaks) if (!plain(S.tweaks[k])) delete S.tweaks[k];
if (!['auto', '3:4', '4:3', '1:1', '9:16'].includes(S.shape)) S.shape = 'auto'; if (![0, 3, 10].includes(S.timer)) S.timer = 0; if (S.facing !== 'user') S.facing = 'environment';
 if (!KINDS.some(k => k[0] === S.kind)) S.kind = 'film';
let saveT = 0; const keep = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); }, flush = () => { try { localStorage.setItem('icamera2', JSON.stringify(S)); } catch {} };
addEventListener('pagehide', flush);
if (IC.Sound) IC.Sound.enabled = S.sound; if (Cam) Cam.hiRes = S.big;

const allLooks = () => [...IC.looks.filter(l => IC.engines[l.family]), ...S.mine.filter(l => IC.engines[l.family])];
const looksIn = f => allLooks().filter(l => l.family === f);
const base = () => { const l = looksIn(S.kind); return l.find(x => x.id === S.look[S.kind]) || l[0]; };
const controlsOf = f => (IC.engines[f] && IC.engines[f].controls) || [];
const tweaked = l => !!(l && S.tweaks[l.id] && Object.keys(S.tweaks[l.id]).length);
const tuned = l => ({ ...l, params: { ...l.params, ...(S.tweaks[l.id] || {}) } });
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
  for (const c of String(text).toUpperCase()) { if ((c === '.' || c === ':') && cells.length) cells[cells.length - 1][1] = c; else cells.push([c === ',' ? ' ' : c, '']); }
  const fit = Math.max(1, Math.floor((W - pad * 2) / maxW)), n = Math.max(cells.length, digits ? cells.length : fit), cw = Math.min(maxW, (W - pad * 2) / n), t = clamp(cw * .145, 1, 9), w = cw * (digits ? .58 : .66), ht = Math.min(H - t - 2, w * 2.15), y = (H - ht) / 2, sl = -.09;
  const x0 = align === 'right' ? W - pad - cw * n : align === 'center' ? (W - cw * n) / 2 : pad, all = digits ? 'abcdefgG' : 'abcdefgGhijklm'; while (cells.length < n) align === 'right' ? cells.unshift([' ', '']) : cells.push([' ', '']);
  x.transform(1, 0, sl, 1, -sl * H * .5, 0);
  cells.forEach(([c, dot], i) => { const X = x0 + i * cw + (cw - w) / 2 - cw * .06; if (ghost) { x.strokeStyle = ghost; segChar(x, c, X, y, w, ht, t, all); } x.strokeStyle = x.fillStyle = color; if (SEG[c]) segChar(x, c, X, y, w, ht, t, SEG[c]); if (dot) for (const q of dot === ':' ? [.3, .7] : [1]) x.fillRect(X + w + t * .75, y + ht * q - t * .5, t, t); });
}

// ---------- pipeline and state ----------
const view = $('view'), freeze = $('freeze'), shotImg = $('shot'), screenEl = $('screen');
let pipe = null, live = false, power = 'off', review = null, sheet = null, recording = false, recT = 0, counting = 0, engineErr = '';
try { pipe = IC.Pipeline(view); pipe.onerror = e => fault(e); } catch (e) { engineErr = 'This browser is missing WebGL 2, which the looks need. Update the phone or try Safari.'; }
function fault(e) { console.error(e); if (fault.last !== e.message) { fault.last = e.message; toast(e.message && e.message.length < 90 && !/^Shader/.test(e.message) ? e.message : 'That look hit a problem. Turn the wheel to try another.'); } }
const toastEl = $('toast'); let toastT = 0; function toast(t, ms = 3800) { const e = toastEl; e.textContent = t; e.hidden = false; (sheet || body).append(e); clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, ms); }

let look = null;
function apply() { look = tuned(base()); const src = live ? Cam.video : null, w = src ? src.videoWidth : 0, ht = src ? src.videoHeight : 0; const wide = src && w ? [w, ht] : land.matches ? [4, 3] : [3, 4]; look.aspect = review ? `${review.w}:${review.h}` : recording ? startRec.look.aspect : shapeFor(look, ...wide); const [a, b] = look.aspect.split(':'); screenEl.style.setProperty('--r', a / b); try { pipe && pipe.setLook(look); } catch (e) { fault(e); } paintLcd(); keepBtn(); }
const same = l => l.id + JSON.stringify(l.params);
function keepBtn() { const r = review, diff = r && r.done && r.sig !== same(look); $('keep').hidden = !diff; if (r) { shotImg.hidden = !r.url || diff; r.dirty = true; } }

let lcdMsg = '', lcdT = 0; const lcdC = $('lcd-c');
function lcdSay(t, ms = 1100) { lcdMsg = t; clearTimeout(lcdT); if (ms) lcdT = setTimeout(() => { lcdMsg = ''; paintLcd(); }, ms); paintLcd(); }
function paintLcd() {
  const list = looksIn(S.kind), b = base(), i = list.indexOf(b), dim = power === 'off'; $('lcd').classList.toggle('dim', dim);
  $('lcd-l').textContent = `${kindName(S.kind)} ${i + 1}/${list.length}`; const r = $('lcd-r'); r.replaceChildren(...[tweaked(b) && 'Adjusted', S.date && 'Date', S.after && !S.video && 'After', !S.sound && 'Mute'].filter(Boolean).slice(0, 3).map(t => h('span', null, t)));
  segText(lcdC, lcdMsg || b.name, { maxW: 15.5 }); $('lcd').setAttribute('aria-label', `${kindName(S.kind)}, ${b.name}. See all looks`);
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
    if (review) { if (shotImg.hidden && !freezeOn && (review.dirty || tick % 5 === 0)) { pipe.frame(review.small, {}); review.dirty = false; } }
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
  if (queue.length > 2) return toast('Still developing. One moment.'); if (S.timer && !await countdown(S.timer)) return; expose();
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
async function develop(orig, l, stamp, when, onTick) {
  const p = { ...l.params }; let src = orig; if (stamp) { if (l.family === 'digi' && controlsOf('digi').some(c => c.key === 'stamp')) p.stamp = 'on'; else src = dated(orig, when); }
  while (pipe.busy()) await wait(60); const out = await pipe.shoot(src, { mirror: false, look: { ...l, params: p, aspect: `${orig.width}:${orig.height}` }, tick: onTick }); if (src !== orig) drop(src); return out;
}
async function file(out, orig, l, when) {
  const k = Math.min(1, 420 / Math.min(out.width, out.height)), t = canvasOf(out.width * k, out.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(out, 0, 0, t.width, t.height);
  const [blob, thumb, original] = [await toBlob(out, .93), await toBlob(t, .85), await toBlob(orig, .92)], id = await IC.Roll.add({ blob, thumb, original, look: { id: l.id, family: l.family, name: l.name, params: l.params }, kind: 'photo', w: out.width, h: out.height }); drop(t); return { id, blob, thumb };
}
async function work() {
  if (working) return; working = true;
  while (queue.length) {
    const j = queue[0]; setLeds('run'); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    try {
      const out = await develop(j.orig, j.look, j.stamp, j.when, v => setLeds(v)), r = await file(out, j.orig, j.look, j.when); drop(out); queue.shift();
      if (review && j.review === review) { if (review.url) URL.revokeObjectURL(review.url); review.url = URL.createObjectURL(r.blob); shotImg.src = review.url; review.done = true; keepBtn(); } else drop(j.orig);
      trayPut(r.thumb, true); play('eject'); if (sheet === $('roll') && !viewing) rollGrid(false);
    } catch (e) { console.error(e); queue.shift();
      if (!j.review) { // never lose the shot: keep the plain picture so it can be developed again from the roll
        try { const r = await file(j.orig, j.orig, j.look, j.when); drop(j.orig); trayPut(r.thumb, true); toast('The look failed, so the plain photo was saved. Open the roll to try again.', 6000); continue; } catch (x) { console.error(x); }
        drop(j.orig); } else { review && (review.done = true); } toast(e.message && e.message.length < 90 ? e.message : 'That photo did not come out. Try again.'); }
    if (!exposing) letGo();
  }
  if (!exposing) letGo(); setLeds(null); working = false;
}
let trayURL = ''; function trayPut(b, anim) { if (trayURL) URL.revokeObjectURL(trayURL); const t = $('tray-p'); trayURL = b ? URL.createObjectURL(b) : ''; t.classList.remove('drop'); t.replaceChildren(...(b ? [h('img', { src: trayURL, alt: '' })] : [])); if (anim) { void t.offsetWidth; t.classList.add('drop'); } }
async function trayLast() { try { const l = await IC.Roll.list(); trayPut(l[0] && l[0].thumb); } catch {} }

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
  try { const r = await IC.Recorder.stop(), thumb = await toBlob(t, .85); await IC.Roll.add({ blob: r.blob, thumb, original: null, look: { id: l.id, family: l.family, name: l.name, params: l.params, ms: r.ms }, kind: 'video', w, h: ht }); trayPut(thumb, true); play('eject'); } catch (e) { toast(e.message || 'The recording was lost.'); } pipe.lock(false); setLeds(null);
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
for (const [f, name, cx, cy] of KINDS) { const b = dialBtn[f] = h('button', { role: 'radio', onclick: () => setKind(f), style: `${cx ? 'right' : 'left'}:0;${cy ? 'bottom' : 'top'}:0;justify-content:${cx ? 'flex-end' : 'flex-start'};align-items:${cy ? 'flex-end' : 'flex-start'}` }, name); dial.append(b); }
dial.append($('dialk')); $('dialk').style.pointerEvents = 'none';
let rot = 0;
function setKind(f, quiet) { if (!looksIn(f).length) return toast('Those looks could not be loaded.'); const was = S.kind; S.kind = f; const t = KINDS.find(k => k[0] === f)[4]; let d = ((t - rot) % 360 + 540) % 360 - 180; rot += quiet ? t - rot : d; dial.style.setProperty('--rot', rot + 'deg'); for (const k in dialBtn) { dialBtn[k].setAttribute('aria-checked', k === f); dialBtn[k].tabIndex = k === f ? 0 : -1; } if (!quiet && was !== f) { play('dial'); buzz(8); } apply(); drawWheel(); keep(); }
dial.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = KINDS.findIndex(k => k[0] === S.kind), n = KINDS[(i + d + 4) % 4][0]; setKind(n); dialBtn[n].focus(); };
{ let on = false; const at = e => { const r = dial.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) < 10) return; const k = KINDS.find(k => k[2] === (x > 0 ? 1 : 0) && k[3] === (y > 0 ? 1 : 0)); if (k[0] !== S.kind) setKind(k[0]); };
  dial.addEventListener('pointerdown', () => { on = true; }); dial.addEventListener('pointermove', e => { if (on && e.buttons) at(e); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { on = false; }); }

// look wheel
const wheel = $('wheel'), wc = wheel.firstElementChild; let wx = 0, wAnim = 0;
function drawWheel() { // a knurled cylinder seen edge on
  const W = wc.clientWidth, H = wc.clientHeight; if (!W) return; const dpr = Math.min(3, devicePixelRatio || 1); if (wc.width !== Math.round(W * dpr)) { wc.width = Math.round(W * dpr); wc.height = Math.round(H * dpr); } const x = wc.getContext('2d'), R = W * .52, st = 9 / R; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#17130f'; x.fillRect(0, 0, W, H);
  const off = (wx / R) % st; for (let a = -1.62; a < 1.62; a += st) { const t0 = a + off, t1 = t0 + st * .62; if (t0 < -1.55 || t1 > 1.55) continue; const x0 = W / 2 + R * Math.sin(t0), x1 = W / 2 + R * Math.sin(t1), c = Math.cos((t0 + t1) / 2), l = Math.round(70 + 150 * c); x.fillStyle = `rgb(${l},${l * .955 | 0},${l * .885 | 0})`; x.fillRect(x0, 0, x1 - x0, H); x.fillStyle = `rgba(255,255,255,${.6 * c})`; x.fillRect(x0, 0, Math.max(.5, (x1 - x0) * .22), H); }
  const g = x.createLinearGradient(0, 0, 0, H); [[0, 'rgba(0,0,0,.62)'], [.2, 'rgba(255,255,255,.4)'], [.36, 'rgba(255,255,255,0)'], [.66, 'rgba(0,0,0,.12)'], [1, 'rgba(0,0,0,.78)']].forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, W, H);
}
function step(d) { const l = looksIn(S.kind); if (l.length < 2) return; const i = l.indexOf(base()); pick(l[(i + d + l.length) % l.length].id); }
function pick(id) { const l = allLooks().find(x => x.id === id); if (!l) return; S.look[l.family] = id; lcdMsg = ''; if (l.family !== S.kind) setKind(l.family); else { apply(); play('dial'); buzz(6); } keep(); }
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
function closeSheet() { if (!sheet) return; const s = sheet; sheet = null; s.hidden = true; body.append(toastEl); body.inert = false; bookRun++; closeView(); s.replaceChildren(); if (review) review.dirty = true; play('click'); back && back.focus && back.focus({ preventScroll: true }); const c = choosing; choosing = null; c && c.done(null); }
const closeBtn = f => h('button.tag.sq', { 'aria-label': 'Close', onclick: f }, h('span', null, icon('x')));
addEventListener('keydown', e => { if (e.key === 'Escape') { if (sheet) viewing ? closeView(true) : closeSheet(); else closeBay(); } else if (e.key === ' ' && !sheet && (document.activeElement === document.body || !document.activeElement)) { e.preventDefault(); press(); } });

// ---------- all looks ----------
let bookRun = 0, bookTab = '';
$('b-book').onclick = $('lcd').onclick = () => { if (openSheet('book')) { bookTab = S.kind; book(); } };
function frameNow() { const s = choosing ? choosing.pic : review ? review.small : live && Cam.video.videoWidth ? Cam.video : null; if (!s) return null; const w = s.videoWidth || s.width, ht = s.videoHeight || s.height, m = Math.min(w, ht), c = canvasOf(320, 320), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (!choosing && !review && Cam.mirror) { x.translate(320, 0); x.scale(-1, 1); } x.drawImage(s, (w - m) / 2, (ht - m) / 2, m, m, 0, 0, 320, 320); return c; }
let shotNow = null; const previews = new Map();
function book() {
  shotNow = frameNow(); previews.clear(); const el = $('book'), TABS = [...KINDS.map(k => [k[0], k[1]]), ['fav', icon('star'), 'Favourites'], ['mine', 'Mine', 'My own looks']], cards = h('div.cards', { role: 'tabpanel' });
  const tabs = h('div.tabs', { role: 'tablist' }, TABS.map(([k, t, lb]) => h('button', { role: 'tab', 'aria-label': lb, 'data-k': k, onclick: () => { bookTab = k; play('click'); fill(); } }, t)));
  const count = h('h2', null, 'Looks'); el.replaceChildren(h('div.sheethead', null, count, closeBtn(closeSheet)), tabs, cards);
  function fill() {
    const run = ++bookRun, list = bookTab === 'fav' ? allLooks().filter(l => S.fav.includes(l.id)) : bookTab === 'mine' ? S.mine.filter(l => IC.engines[l.family]) : looksIn(bookTab), now = choosing ? allLooks().find(l => l.id === choosing.id) : base(), todo = []; let on = false;
    for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.k === bookTab); cards.scrollTop = 0; cards.classList.toggle('nopic', !shotNow);
    const next = async () => { if (on) return; on = true; while (todo.length && run === bookRun) { const [l, pic] = todo.shift(); if (pic.firstChild || !pic.isConnected) continue; try { let c = previews.get(l.id); if (!c) { while (pipe.busy()) await wait(80); if (run !== bookRun) break; const o = await pipe.shoot(shotNow, { look: { ...tuned(l), aspect: '1:1' }, seed: 77 }); c = canvasOf(320, 320); c.getContext('2d').drawImage(o, 0, 0, 320, 320); drop(o); previews.set(l.id, c); } pic.replaceChildren(c); } catch (e) { console.warn(l.id, e); } await wait(16); } on = false; };
    const io = shotNow && pipe && new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); todo.push([e.target.look, e.target]); } next(); }, { root: cards, rootMargin: '120px' });
    cards.replaceChildren(...list.map(l => {
      const pic = h('span.pic'), fav = h('button.fav', { 'aria-label': `Favourite ${l.name}`, 'aria-pressed': S.fav.includes(l.id), onclick: () => { const i = S.fav.indexOf(l.id); i < 0 ? S.fav.push(l.id) : S.fav.splice(i, 1); fav.setAttribute('aria-pressed', i < 0); play('click'); keep(); if (bookTab === 'fav') fill(); } }, icon('star')); pic.look = l; if (io) io.observe(pic);
      const mine = l.id.startsWith('my-'); let armed = 0; const rm = mine && h('button.rm', { 'aria-label': `Delete ${l.name}`, onclick: () => { if (!armed) { armed = 1; toast(`Tap the bin again to delete ${l.name}.`); setTimeout(() => { armed = 0; }, 4000); return; } S.mine = S.mine.filter(x => x.id !== l.id); S.fav = S.fav.filter(x => x !== l.id); delete S.tweaks[l.id]; keep(); fill(); apply(); } }, icon('bin'));
      return h('div.card' + (l === now ? '.on' : ''), null, h('button.pick', { 'aria-current': l === now ? 'true' : null, onclick: () => { const c = choosing; choosing = null; if (!c) pick(l.id); closeSheet(); c && c.done(l); } }, shotNow && pic, h('b', null, l.name), h('small', null, l.blurb || '')), fav, rm);
    }));
    if (!list.length) cards.append(h('p.empty', null, bookTab === 'fav' ? 'Tap the star on any look to keep it here.' : 'Open the service door, turn the knobs until you like it, then press Save. Your looks are kept here.'));
    count.textContent = choosing ? 'Develop it as' : shotNow ? 'Looks on your picture' : 'Looks'; const cur = cards.querySelector('.on'); if (cur) cards.scrollTop = Math.max(0, cur.offsetTop - cards.offsetTop - 60);
  }
  fill(); el.querySelector('.sheethead button').focus({ preventScroll: true });
}

// ---------- service door ----------
const bay = $('bay'); let bayOpen = false;
$('b-door').onclick = () => openBay(true);
function closeBay() { if (!bayOpen) return; bayOpen = false; body.classList.remove('open'); bay.hidden = true; bay.replaceChildren(); play('click'); requestAnimationFrame(() => { drawWheel(); paintLcd(); }); $('b-door').focus({ preventScroll: true }); }
function openBay(anim) {
  const fam = S.kind, bent = fam === 'bend'; if (bent) once('--pcb', board); else once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25)));
  bayOpen = true; $('zoom').hidden = true; body.classList.add('open'); bay.hidden = false; bay.className = bent ? 'pcb' : ''; if (anim) play('eject');
  const b = base(), controls = controlsOf(fam), val = k => { const p = tuned(base()).params; return p[k.key] === undefined ? k.def : p[k.key]; };
  const help = h('span', null, bent ? 'Pick a tool, then join a sensor pin to a processor pin.' : 'Drag a knob up or down. Double tap puts it back.');
  const foot = h('div.help'), reset = h('button.tag', { onclick: () => { delete S.tweaks[base().id]; keep(); play('click'); apply(); const y = scroll.scrollTop; openBay(); bay.querySelector('.bayscroll').scrollTop = y; }, 'aria-label': 'Put everything back' }, h('span', null, 'Reset')), save = h('button.tag', { onclick: () => { if (bay.querySelector('.namer')) return; const inp = h('input', { type: 'text', maxlength: 18, 'aria-label': 'Name for your look', placeholder: 'Name your look', autocomplete: 'off', enterkeyhint: 'done' }), ok = () => { const n = inp.value.trim() || 'My look', cur = base(), l = { id: 'my-' + Date.now().toString(36), family: fam, name: n, blurb: `Your own, made from ${cur.name}.`, params: structuredClone(tuned(cur).params), ...(cur.aspect && { aspect: cur.aspect }) }; S.mine.push(l); delete S.tweaks[cur.id]; S.look[fam] = l.id; keep(); apply(); openBay(); toast(`Saved. ${n} is on the wheel and under Mine.`); play('click'); }; const row = h('form.namer', { onsubmit: e => { e.preventDefault(); ok(); } }, inp, h('button.tag', { type: 'submit' }, h('span', null, 'Save'))); row.querySelector('button').type = 'submit'; bay.querySelector('.bayhead').after(row); inp.focus(); } }, h('span', null, 'Save'));
  const mark = () => { reset.disabled = !tweaked(base()); }, set = (key, v) => { const l = base(), t = S.tweaks[l.id] || (S.tweaks[l.id] = {}), c = controls.find(c => c.key === key), was = l.params[key] === undefined ? c && c.def : l.params[key]; if (JSON.stringify(was) === JSON.stringify(v)) delete t[key]; else t[key] = v; if (!Object.keys(t).length) delete S.tweaks[l.id]; keep(); apply(); mark(); };
  const scroll = h('div.bayscroll'); let group = null, grid = null;
  if (bent) scroll.append(patchbay(val({ key: 'wires', def: [] }) || [], w => set('wires', w), t => { help.textContent = t; }));
  for (const c of controls) { if (!grid || c.group !== group) { group = c.group; if (group) scroll.append(h('h3.grp', null, group)); scroll.append(grid = h('div.knobs')); } grid.append(c.options ? chooser(c, val(c), v => set(c.key, v), help) : pot(c, val(c), v => set(c.key, v), help)); }
  const dice = bent && IC.engines.bend.random && h('button.tag', { 'aria-label': 'Surprise me', onclick: () => { const l = base(), p = IC.engines.bend.random(Math.random), t = {}; for (const k in l.params) t[k] = k === 'wires' ? [] : (controls.find(c => c.key === k) || {}).def; Object.assign(t, p); S.tweaks[l.id] = t; keep(); play('dial'); buzz(10); apply(); const y = scroll.scrollTop; openBay(); bay.querySelector('.bayscroll').scrollTop = y; } }, h('span', null, icon('dice'), 'Surprise me'));
  foot.append(help); if (dice) foot.append(dice);
  bay.replaceChildren(h('div.bayhead', null, h('h2', null, b.name), reset, save, closeBtn(closeBay)), scroll, foot); mark();
  scroll.querySelectorAll('.win canvas').forEach(c => c.paint()); if (anim) { if (!reduced.matches) { const lid = h('div.lid.metal', { 'aria-hidden': 'true' }, h('i.screw'), h('i.screw'), h('i.screw'), h('i.screw')); lid.onanimationend = () => lid.remove(); bay.append(lid); } bay.querySelector('.bayhead button:last-child').focus({ preventScroll: true }); }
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

// ---------- settings plate ----------
$('b-setup').onclick = () => {
  if (!openSheet('setup')) return; const row = (k, t, d, f) => { const b = h('button.row', { role: 'switch', 'aria-checked': !!S[k], onclick: () => { S[k] = !S[k]; b.setAttribute('aria-checked', S[k]); f && f(); play('click'); paintLcd(); keep(); } }, h('span', null, h('b', null, t), h('small', null, d)), h('i')); return b; };
  const p = h('div.plate.metal', null, h('div.sheethead', null, h('h2', null, 'Settings'), closeBtn(closeSheet)), row('sound', 'Sounds', 'Shutter, dials and motor', () => { IC.Sound.enabled = S.sound; }), row('date', 'Date stamp', 'Orange figures shone onto each photo'), row('mic', 'Record sound with video', 'Asks for the microphone the first time'), row('big', 'Larger photos', 'Sharper where the phone allows it, a little slower', () => { Cam.hiRes = S.big; }), row('rate', 'Show frame rate', 'Pictures per second in the viewfinder', paintOsd), h('p', null, 'Turn the wheel or swipe the picture to change the look. Pinch to zoom. Everything stays on this phone.'));
  $('setup').replaceChildren(p); $('setup').onclick = e => { if (e.target === $('setup')) closeSheet(); }; p.querySelector('.row').focus({ preventScroll: true });
};

// ---------- roll ----------
let rollList = [], rollURLs = [], viewing = null; const free = () => { rollURLs.forEach(u => URL.revokeObjectURL(u)); rollURLs = []; };
$('tray').onclick = async () => { if (!openSheet('roll')) return; await rollGrid(); };
const importBtn = () => h('button.tag', { onclick: async () => { let p; try { p = IC.pickPhoto(); const c = await p; if (!c) return; const o = trim(c, false, { aspect: `${c.width}:${c.height}` }); drop(c); await redevelop(o, Date.now()); drop(o); } catch (e) { toast(e.message || 'That picture could not be opened.'); } } }, h('span', null, icon('import'), 'Import'));
async function rollGrid(focus = true) {
  const el = $('roll'); once('--crinkle', () => tile(320, 320, pebbled(7, 42, .25))); try { rollList = await IC.Roll.list(); } catch { rollList = []; } if (sheet !== el) return; free();
  const strip = h('div.strip', null, rollList.map((m, i) => { const u = m.thumb ? URL.createObjectURL(m.thumb) : ''; if (u) rollURLs.push(u); const nm = (m.look && m.look.name) || 'Photo'; return h('button.neg', { 'aria-label': `${m.kind === 'video' ? 'Video' : 'Photo'} ${rollList.length - i}, ${nm}`, onclick: () => { play('click'); openView(i); } }, h('span.im', null, u && h('img', { src: u, alt: '' }), m.kind === 'video' && icon('play')), h('span.cap2', null, h('span', null, rollList.length - i), h('span', null, nm))); }));
  el.replaceChildren(h('div.sheethead', null, h('h2', null, 'Roll'), importBtn(), closeBtn(closeSheet)), h('div.table', null, rollList.length ? strip : h('p.empty', null, working ? 'Developing. Your photo lands here in a moment.' : 'Nothing here yet. Close this and press the shutter.'))); if (focus) el.querySelector('.sheethead button:last-child').focus({ preventScroll: true });
}
async function redevelop(orig, when, l = tuned(base())) { // a stored original through another look
  toast(`Developing with ${l.name}`, 1500); await wait(60); const out = await develop(orig, l, S.date, when), r = await file(out, orig, l, when); drop(out); trayPut(r.thumb); play('eject'); if (sheet !== $('roll')) return; rollList = await IC.Roll.list(); await openView(rollList.findIndex(m => m.id === r.id)); 
}
async function decode(blob) { const u = URL.createObjectURL(blob), i = new Image(); try { i.src = u; await i.decode(); const c = canvasOf(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; } finally { URL.revokeObjectURL(u); } }
function closeView(toGrid) { if (!viewing) return; const v = viewing; viewing = null; v.urls.forEach(u => URL.revokeObjectURL(u)); drop(v.canvas); if (toGrid) rollGrid(); }
async function openView(i) {
  if (i < 0 || i >= rollList.length) return; const meta = rollList[i], it = await IC.Roll.get(meta.id); if (sheet !== $('roll')) return; if (!it) return toast('That picture could not be read.');
  closeView(); const v = viewing = { i, it, urls: [], canvas: null }, url = b => { const u = URL.createObjectURL(b); v.urls.push(u); return u; }, isV = it.kind === 'video', nm = (it.look && it.look.name) || 'Imported', film = it.look && it.look.family === 'film' && it.original && IC.film && IC.film.scope;
  const pic = isV ? h('video', { src: url(it.blob), controls: true, playsinline: true, loop: true, preload: 'metadata' }) : h('img', { src: url(it.blob), alt: `Photo with ${nm}`, draggable: 'false' }), was = it.original && !isV && h('img', { src: url(it.original), alt: 'Original photo', hidden: true, draggable: 'false' }), badge = h('span.was', { hidden: true }, 'Original'), micro = h('canvas.micro', { hidden: true, width: 800, height: 800, 'aria-label': 'Film crystals under the microscope' });
  const when = new Date(it.time || it.id), line = `${nm}, ${when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}${isV ? '' : `, ${it.w} by ${it.h}`}`, info = h('p.info', { 'aria-live': 'polite' }, line);
  const stage = h('div.stage', null, pic, was, badge, micro, i > 0 && h('button.side.prev', { 'aria-label': 'Newer', onclick: () => openView(i - 1) }, icon('back')), i < rollList.length - 1 && h('button.side.nxt', { 'aria-label': 'Older', onclick: () => openView(i + 1) }, icon('next')));
  const tool = (ic, t, f, x = {}) => h('button.tool', { onclick: f, ...x }, h('i', null, icon(ic)), t);
  const name = `icamera-${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}-${String(when.getHours()).padStart(2, '0')}${String(when.getMinutes()).padStart(2, '0')}${String(when.getSeconds()).padStart(2, '0')}`;
  const cmp = was && tool('compare', 'Compare', null, { 'aria-label': 'Hold to see the original' }); if (cmp) { const show = on => { was.hidden = badge.hidden = !on; cmp.classList.toggle('hold', on); }; cmp.onpointerdown = e => { cmp.setPointerCapture(e.pointerId); show(true); }; cmp.onpointerup = cmp.onpointercancel = () => show(false); cmp.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(true); } }; cmp.onkeyup = cmp.onblur = () => show(false); cmp.onclick = null; }
  let aim = false; const scopeOff = () => { aim = false; stage.classList.remove('aim'); micro.hidden = true; info.textContent = line; };
  const tools = h('div.tools', null, tool('save', 'Save', async () => { let r; try { r = await IC.save(it.blob, name); } catch { r = 'hold'; } if (r === 'hold') info.textContent = `Press and hold the ${isV ? 'video' : 'picture'}, then choose Save to Photos.`; else if (r === 'saved') toast('Saved.'); else if (r === 'shared') toast('Done.'); }), cmp,
    !isV && it.original && tool('again', 'Redevelop', async e => { const b = e.currentTarget; b.disabled = true; let c; try { c = await decode(it.original); } catch { b.disabled = false; return toast('The original could not be read.'); }
      if (sheet !== $('roll') || viewing !== v) return drop(c); closeSheet(); if (!openSheet('book')) return drop(c); const l0 = it.look || {}; bookTab = looksIn(l0.family).length ? l0.family : S.kind;
      choosing = { pic: c, id: l0.id, done: async l => { try { if (openSheet('roll')) { await openView(Math.max(0, rollList.findIndex(m => m.id === it.id))); if (l) await redevelop(c, when.getTime(), tuned(l)); } } catch (x) { console.error(x); toast('That did not develop. Try again.'); } drop(c); } }; book(); }, { 'aria-label': 'Develop again with another look' }),
    film && tool('loupe', 'Grain', async () => { if (aim) return scopeOff(); aim = true; stage.classList.add('aim'); info.textContent = 'Tap a spot on the picture to see its crystals.'; if (!v.canvas) try { v.canvas = await decode(it.original); } catch { scopeOff(); } }),
    tool('bin', 'Delete', () => { play('click'); const ask = h('div.ask', null, h('span', { style: 'width:100%;text-align:center' }, `Delete this ${isV ? 'video' : 'photo'}? It cannot be brought back.`), h('button.tag', { onclick: () => ask.replaceWith(tools) }, h('span', null, 'Keep it')), h('button.tag.hot', { onclick: async () => { try { await IC.Roll.remove(it.id); } catch { toast('It could not be deleted.'); return; } trayLast(); rollList = rollList.filter(m => m.id !== it.id); rollList.length ? openView(Math.min(i, rollList.length - 1)) : closeView(true); } }, h('span', null, 'Delete'))); tools.replaceWith(ask); ask.querySelector('button').focus(); }));
  let x0 = null, y0 = 0; stage.onpointerdown = e => { x0 = e.target.closest('button') ? null : e.clientX; y0 = e.clientY; }; stage.onpointerup = e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 45 && Math.abs(d) > Math.abs(e.clientY - y0)) return openView(i + (d < 0 ? 1 : -1)); if (aim && Math.abs(d) < 10) look2(e); };
  function look2(e) { if (!v.canvas) return; if (!micro.hidden) { micro.hidden = true; info.textContent = 'Tap another spot, or press Grain to finish.'; return; } const r = pic.getBoundingClientRect(), k = Math.min(r.width / it.w, r.height / it.h), u = (e.clientX - r.left - (r.width - it.w * k) / 2) / (it.w * k), q = (e.clientY - r.top - (r.height - it.h * k) / 2) / (it.h * k); if (u < 0 || q < 0 || u >= 1 || q >= 1) return;
    try { const s = IC.film.scope(v.canvas, it.look.params, u, q); crystals(micro, s); micro.hidden = false; info.textContent = `A square ${s.size} thousandths of a millimetre wide. ${s.dev.toLocaleString()} of ${s.total.toLocaleString()} simulated crystals caught enough light.`; play('dial'); } catch (x) { console.error(x); toast('The microscope could not focus there.'); } }
  $('roll').replaceChildren(h('div.sheethead', { style: 'padding-left:4px' }, h('button.tag', { onclick: () => closeView(true) }, h('span', null, icon('back'), 'Roll')), h('h2', { style: 'text-align:center' }, `${rollList.length - i} of ${rollList.length}`), closeBtn(closeSheet)), stage, info, tools);
  tools.querySelector('button').focus({ preventScroll: true });
}
function crystals(cv, r) { // developed crystals leave dye clouds, or silver in black and white
  const x = cv.getContext('2d'), k = 800 / r.size, l = r.list, ink = r.L === 3 ? ['#5fc4d8', '#dd6fb0', '#efd64e'] : ['#4a4644']; x.globalCompositeOperation = 'source-over'; x.fillStyle = r.L === 3 ? '#f2b98c' : '#ece8e0'; x.fillRect(0, 0, 800, 800); x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < l.length; i += 6) { if (!l[i + 5]) continue; const a = l[i] * k, b = l[i + 1] * k, s = Math.max(1.5, l[i + 2] * k), t = l[i + 3]; x.fillStyle = ink[l[i + 4]] || ink[0]; x.beginPath(); for (let n = 0; n < 6; n++) x.lineTo(a + s * Math.cos(t + n * 1.0472), b + s * Math.sin(t + n * 1.0472)); x.fill(); }
}

// ---------- page manners ----------
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', e => { if (!e.target.closest('.stage img,.stage video,#shot,input')) e.preventDefault(); });
document.addEventListener('touchmove', e => { if (!e.target.closest('.cards,.table,.bayscroll,.plate,input')) e.preventDefault(); }, { passive: false });
let sizeT = 0; const resized = () => { clearTimeout(sizeT); sizeT = setTimeout(() => { apply(); drawWheel(); if (bayOpen) bay.querySelectorAll('.win canvas').forEach(c => c.paint()); }, 60); }; addEventListener('resize', resized); land.addEventListener('change', resized);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintLcd);

// ---------- go ----------
mode(); $('b-timer').setAttribute('aria-pressed', !!S.timer); $('b-shape').setAttribute('aria-pressed', S.shape !== 'auto');
if (!base()) { const f = KINDS.find(k => looksIn(k[0]).length); if (f) S.kind = f[0]; }
if (base()) { setKind(S.kind, true); trayLast(); loop(); switchOn(); } else setPower('off', 'The looks could not be loaded. Reload the page.');
if (engineErr) toast(engineErr, 8000);
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
IC.ui = { state: S, pipe };
}
