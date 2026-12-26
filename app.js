'use strict';
{
const $ = i => document.getElementById(i), view = $('view'), vctx = view.getContext('2d'), video = $('video');
const MAX_PHOTO = 6e6, PREVIEW = 640;
const OPS = {
  short: ['Short', '#ff5470', 'Touches two wires together. Whichever pulls low wins, on both.'],
  jumper: ['Jumper', '#54e0c7', 'Sends one sensor wire into a different processor pin.'],
  invert: ['Invert', '#ffd84a', 'Same as a jumper, with the signal flipped.'],
  divide: ['Divide', '#7db4ff', 'A flip-flop that changes state each time the wire goes high.'],
  cut: ['Cut', '#ffffff', 'Tap a processor pin to disconnect it. It floats and picks up noise from its neighbour.'],
};
const w = (op, a, b) => ({ op, a, b }), Z = { wires: [], row: 0, pix: 0, reset: 0, sync: 0, gain: 0 };
const BENDS = {
  'Oil sky': { wires: [w('short', 8, 11), w('jumper', 7, 10)] },
  'Contour': { wires: [w('jumper', 8, 11), w('jumper', 9, 10), w('invert', 11, 8)] },
  'Curtain': { wires: [w('short', 9, 11)], row: .9, gain: 1 },
  'Melt': { wires: [w('invert', 10, 9)], row: .55, reset: .25 },
  'Two tone': { wires: [w('short', 11, 10), w('short', 10, 9), w('short', 9, 8)], gain: 1 },
  'Static': { wires: [w('divide', 8, 11), w('cut', 10, 10)], sync: .15 },
  'Lost sync': { wires: [w('jumper', 8, 10)], sync: .7 },
  'Unbent': {},
};
const STOCKS = {
  tung800: ['Night 800T', 'Balanced for tungsten light with no backing layer, so bright lights bounce back as red halos.'],
  day400: ['Daylight 400', 'An all-round colour negative with medium crystals and a protective backing.'],
  fine50: ['Fine 50', 'Lots of tiny crystals. Cleanest grain and strongest colour.'],
  bw3200: ['Mono 3200', 'One layer of large, fast crystals. Heavy grain.'],
};
const fresh = () => ({ mode: 'bend', name: 'Oil sky', bend: { ...Z, ...structuredClone(BENDS['Oil sky']) }, film: { stock: 'tung800', ev: 0, push: 0, halo: 1 } });
let S = fresh();
try { const o = JSON.parse(localStorage.getItem('icamera')); if (o && o.bend && o.film && Array.isArray(o.bend.wires)) S = o; } catch {}
const keep = () => { try { localStorage.setItem('icamera', JSON.stringify(S)); } catch {} dirty = true; };

// ---------- engine ----------
let worker, busy = false, dirty = true, stream = null, still = null, developing = false, lastURL = null, lastBlob = null, facing = 'environment', frame = 0;
function boot() {
  worker = new Worker('engine.js'); busy = false;
  worker.onerror = () => { busy = false; fail('The simulator failed to load. Reload the page.'); };
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'progress') $('bar').style.width = m.v * 100 + '%';
    else if (m.type === 'preview') { busy = false; if (view.width !== m.w || view.height !== m.h) { view.width = m.w; view.height = m.h; } vctx.putImageData(new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h), 0, 0); }
    else if (m.type === 'full') { busy = false; finish(m); }
    else if (m.type === 'scope') drawScope(m.r);
    else if (m.type === 'error') { busy = false; fail('That one failed: ' + m.msg); }
  };
}
function fail(t) { developing = false; $('busy').hidden = true; $('note').textContent = t; }
const work = document.createElement('canvas'), wctx = work.getContext('2d', { willReadFrequently: true });
function grab(maxLong, maxPx) {
  const src = stream && video.videoWidth ? video : still; if (!src) return null;
  const W = src.videoWidth || src.width, H = src.videoHeight || src.height;
  const k = Math.min(1, maxLong / Math.max(W, H), Math.sqrt(maxPx / (W * H)));
  work.width = Math.max(2, Math.round(W * k) & ~1); work.height = Math.max(2, Math.round(H * k) & ~1);
  if (src === video && facing === 'user') { wctx.translate(work.width, 0); wctx.scale(-1, 1); }
  wctx.drawImage(src, 0, 0, work.width, work.height);
  return wctx.getImageData(0, 0, work.width, work.height);
}
function send(type, im, seed) {
  busy = true;
  const p = { mode: S.mode, bend: { ...S.bend, seed }, film: { ...S.film, seed } };
  worker.postMessage({ type, buf: im.data.buffer, w: im.width, h: im.height, p }, [im.data.buffer]);
}
function loop() {
  requestAnimationFrame(loop);
  if (busy || developing || document.hidden || !$('result').hidden) return;
  const live = stream && video.videoWidth; if (!live && !dirty) return;
  const im = grab(PREVIEW, 1e6); if (!im) return;
  dirty = false; send('preview', im, live ? ++frame * 7919 : 7);
}

// ---------- camera ----------
const canLive = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
function stop() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; $('torch').hidden = $('flip').hidden = true; $('lenses').replaceChildren(); }
async function start(deviceId) {
  if (!canLive) { $('note').textContent = 'Live camera is blocked here. Tap Photo to take or pick one.'; return; }
  try {
    stop();
    const size = { width: { ideal: 4032 }, height: { ideal: 3024 } };
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: facing, ...size } });
    video.srcObject = stream; await video.play(); $('note').textContent = '';
    const track = stream.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {};
    track.onended = () => { stop(); $('note').textContent = 'Camera stopped. Tap Camera to restart.'; };
    $('flip').hidden = false; $('torch').hidden = !caps.torch; $('torch').setAttribute('aria-pressed', 'false');
    const now = track.getSettings().deviceId, all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    // iPhones list each rear lens by name; skip the combined virtual cameras
    const lens = [[/ultra ?wide/i, 'Ultra wide'], [/telephoto/i, 'Tele'], [/^back camera$/i, 'Main']];
    const rows = facing === 'environment' ? all.map(d => [d, (lens.find(([r]) => r.test(d.label)) || [])[1]]).filter(x => x[1]) : [];
    const order = ['Ultra wide', 'Main', 'Tele'];
    $('lenses').replaceChildren(...(rows.length > 1 ? rows.sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1])) : []).map(([d, n]) => { const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', d.deviceId === now); b.onclick = () => start(d.deviceId); return b; }));
  } catch (e) {
    stop(); dirty = true;
    $('note').textContent = e.name === 'NotAllowedError' ? 'Camera is not allowed here. Tap Photo instead.' : 'No live camera. Tap Photo instead.';
  }
}
$('cam').onclick = () => start();
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; start(); };
$('torch').onclick = async e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true', b = e.currentTarget; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); b.setAttribute('aria-pressed', on); } catch { $('note').textContent = 'The light is not available on this lens.'; } };
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, Math.sqrt(MAX_PHOTO / (img.naturalWidth * img.naturalHeight))), c = document.createElement('canvas');
    c.width = img.naturalWidth * k; c.height = img.naturalHeight * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    stop(); still = c; dirty = true; $('note').textContent = 'Photo loaded. Press the shutter to process it.';
  } catch { $('note').textContent = 'This browser could not open that file.'; }
  URL.revokeObjectURL(url);
};

// ---------- shutter ----------
$('shutter').onclick = () => {
  if (developing) return; const im = grab(1e5, MAX_PHOTO); if (!im) return;
  developing = true; $('busyT').textContent = S.mode === 'film' ? 'Developing' : 'Reading sensor'; $('bar').style.width = 0; $('busy').hidden = false;
  send('full', im, (Date.now() % 1e9) | 1);
};
let shotMode = 'bend', info = '';
function finish(m) {
  if (!developing) return;
  shotMode = S.mode; work.width = m.w; work.height = m.h; wctx.putImageData(new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h), 0, 0);
  work.toBlob(b => {
    if (!b) return fail('Ran out of memory making the photo.');
    if (lastURL) URL.revokeObjectURL(lastURL); lastBlob = b; lastURL = URL.createObjectURL(b); $('photo').src = lastURL;
    info = `${m.w} × ${m.h}, ${(m.ms / 1000).toFixed(1)} seconds. You can also press and hold the photo to save it.`;
    $('info').textContent = info; showPhoto(); $('scope').hidden = shotMode !== 'film';
    $('busy').hidden = true; $('result').hidden = false; developing = false; $('save').focus();
  }, 'image/jpeg', .95);
}
function showPhoto() { $('photo').hidden = false; $('micro').hidden = true; $('photo').classList.remove('aim'); $('scope').textContent = 'Grain microscope'; $('info').textContent = info; }
$('again').onclick = () => { $('result').hidden = true; dirty = true; };
$('save').onclick = async () => {
  const f = new File([lastBlob], `icamera-${Date.now()}.jpg`, { type: 'image/jpeg' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = lastURL; a.download = f.name; a.click();
  $('info').textContent = 'If nothing saved, press and hold the photo and choose Save to Photos.';
};
$('scope').onclick = () => { if (!$('micro').hidden || $('photo').classList.contains('aim')) return showPhoto(); $('photo').classList.add('aim'); $('info').textContent = 'Tap anywhere on the photo to look at its crystals.'; $('scope').textContent = 'Cancel microscope'; };
$('photo').onclick = e => {
  if (!$('photo').classList.contains('aim')) return;
  const r = $('photo').getBoundingClientRect(), nw = $('photo').naturalWidth, nh = $('photo').naturalHeight, k = Math.min(r.width / nw, r.height / nh);
  const u = (e.clientX - r.left - (r.width - nw * k) / 2) / (nw * k), v = (e.clientY - r.top - (r.height - nh * k) / 2) / (nh * k);
  if (u >= 0 && u < 1 && v >= 0 && v < 1) worker.postMessage({ type: 'scope', u, v });
};
function drawScope(r) {
  if (!r) return; const c = $('micro').getContext('2d'), k = 800 / 40, l = r.list;
  c.globalCompositeOperation = 'source-over'; c.fillStyle = r.L === 3 ? '#f2b98c' : '#ece8e0'; c.fillRect(0, 0, 800, 800);
  c.globalCompositeOperation = 'multiply'; const ink = r.L === 3 ? ['#5fc4d8', '#dd6fb0', '#efd64e'] : ['#4a4644'];
  for (let i = 0; i < l.length; i += 6) { // developed crystals leave dye or silver; the rest wash away in the fixer
    if (!l[i + 5]) continue; const x = l[i] * k, y = l[i + 1] * k, s = Math.max(1.5, l[i + 2] * k), a = l[i + 3];
    c.fillStyle = ink[l[i + 4]]; c.beginPath(); for (let n = 0; n < 6; n++) c.lineTo(x + s * Math.cos(a + n * 1.0472), y + s * Math.sin(a + n * 1.0472)); c.fill();
  }
  $('photo').hidden = true; $('photo').classList.remove('aim'); $('micro').hidden = false; $('scope').textContent = 'Back to photo';
  $('info').textContent = `A 0.04 mm square of the negative. ${r.dev.toLocaleString()} of ${r.total.toLocaleString()} crystals caught enough light to develop.`;
}

// ---------- controls ----------
const chip = (t, on, fn) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', on); b.onclick = fn; return b; };
const slider = (id, name, o, k, min, max, custom) => { const l = document.createElement('label'); l.className = 'sl'; const s = document.createElement('span'); s.textContent = name; const i = document.createElement('input'); Object.assign(i, { type: 'range', id, min, max, step: .01 }); i.value = o[k]; i.oninput = () => { o[k] = +i.value; if (custom) { S.name = ''; chips(); } keep(); }; i.ondblclick = () => { i.value = 0; i.oninput(); }; l.append(s, i); return l; };
let op = 'jumper', sel = null;
const X = b => 15 + (11 - b) * 30;
function custom() { S.name = ''; keep(); ui(); }
function tap(side, b) {
  const W = S.bend.wires;
  if (side === 'a') { sel = sel === b ? null : b; if (op === 'cut') op = 'jumper'; return ui(); }
  if (op === 'cut') { const had = W.some(x => x.op === 'cut' && x.b === b); S.bend.wires = W.filter(x => x.b !== b); if (!had) S.bend.wires.push(w('cut', b, b)); return custom(); }
  if (sel === null) { if (!W.some(x => x.b === b)) return; S.bend.wires = W.filter(x => x.b !== b); return custom(); }
  if (op === 'short' && sel === b) return;
  S.bend.wires = W.filter(x => x.b !== b || (op === 'short' && x.op === 'short' && x.a !== sel)); S.bend.wires.push(w(op, sel, b)); sel = null; custom();
}
function patch() {
  const svg = $('patch'), at = document.activeElement?.dataset?.j; let h = '<text x="180" y="12">Sensor wires, brightest bit on the left</text><text x="180" y="172">Processor pins</text>';
  for (let b = 11; b >= 0; b--) for (const [s, y] of [['a', 40], ['b', 136]]) h += `<g class="jack${s === 'a' && sel === b ? ' sel' : ''}" data-j="${s}${b}" tabindex="0" role="button" aria-label="${s === 'a' ? 'Sensor wire' : 'Processor pin'} ${b}"><rect x="${X(b) - 15}" y="${y - 24}" width="30" height="48" fill="transparent"/><circle cx="${X(b)}" cy="${y}" r="9"/><text x="${X(b)}" y="${s === 'a' ? 63 : 119}">${b}</text></g>`;
  for (const q of S.bend.wires) h += q.op === 'cut' ? `<path stroke="${OPS.cut[1]}" d="M${X(q.b) - 8} 128l16 16m0-16l-16 16"/>` : `<path stroke="${OPS[q.op][1]}" d="M${X(q.a)} 40C${X(q.a)} 100 ${X(q.b)} 76 ${X(q.b)} 136"/>`;
  svg.innerHTML = h; if (at) svg.querySelector(`[data-j="${at}"]`)?.focus();
}
const jack = e => { const g = e.target.closest('.jack'); if (g) tap(g.dataset.j[0], +g.dataset.j.slice(1)); };
$('patch').onclick = jack; $('patch').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jack(e); } };
function chips() {
  const at = $('bends').scrollLeft;
  $('bends').replaceChildren(chip('Surprise me', false, () => {
    const r = n => (Math.random() * n) | 0, ops = ['short', 'jumper', 'jumper', 'invert', 'invert', 'divide', 'cut'], wires = [], used = new Set();
    for (let i = 0; i < 1 + r(4); i++) { const o = ops[r(7)], b = 11 - r(4); let a = 5 + r(7); if (used.has(b)) continue; if (a === b) a = (b + 6) % 12; used.add(b); wires.push(w(o, o === 'cut' ? b : a, b)); }
    const m = p => Math.random() < p ? +(Math.random() * .9).toFixed(2) : 0; S.bend = { ...Z, wires, row: m(.35), pix: m(.15), reset: m(.15), sync: m(.15) }; custom(); }),
    ...Object.keys(BENDS).map(n => chip(n, S.name === n, () => { S.name = n; S.bend = { ...Z, wires: [], ...structuredClone(BENDS[n]) }; sel = null; keep(); ui(); })));
  $('bends').scrollLeft = at;
}
function ui() {
  document.body.dataset.mode = S.mode; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === S.mode));
  document.querySelector('meta[name=theme-color]').content = S.mode === 'film' ? '#f3b61f' : '#2a1145';
  $('bendP').hidden = S.mode !== 'bend'; $('filmP').hidden = S.mode !== 'film';
  chips(); patch();
  $('ops').replaceChildren(...Object.entries(OPS).map(([k, v]) => chip(v[0], op === k, () => { op = k; if (k === 'cut') sel = null; ui(); })));
  $('hint').textContent = sel !== null ? `Wire ${sel} picked. Now tap a processor pin.` : op === 'cut' ? OPS.cut[2] : OPS[op][2] + ' Tap a sensor wire, then a pin.';
  const b = S.bend; $('bendS').replaceChildren(slider('row', 'Weak row clock', b, 'row', 0, 1, 1), slider('pix', 'Weak pixel clock', b, 'pix', 0, 1, 1), slider('reset', 'Stuck reset gate', b, 'reset', 0, 1, 1), slider('sync', 'Line sync slip', b, 'sync', 0, 1, 1), slider('gain', 'Sensor gain', b, 'gain', -2, 4, 1));
  $('stocks').replaceChildren(...Object.entries(STOCKS).map(([k, v]) => chip(v[0], S.film.stock === k, () => { S.film.stock = k; keep(); ui(); })));
  $('about').textContent = STOCKS[S.film.stock]?.[1] || '';
  const f = S.film; $('filmS').replaceChildren(slider('ev', 'Exposure', f, 'ev', -3, 3), slider('push', 'Development time', f, 'push', -1, 2), slider('halo', 'Halation', f, 'halo', 0, 2));
}
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => { S.mode = b.dataset.m; keep(); ui(); });

// ---------- opening scene, so there is something to bend before a photo is taken ----------
function scene() {
  const c = document.createElement('canvas'), W = c.width = 1200, H = c.height = 1600, g = c.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, 0, H * .85); [['0', '#27406f'], ['.45', '#7d86a6'], ['.72', '#e8a878'], ['1', '#ffd9a0']].forEach(([o, k]) => sky.addColorStop(+o, k)); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) { const y = 80 + r() * 850, x = r() * W, z = 50 + r() * 170, k = g.createRadialGradient(0, 0, 0, 0, 0, z), l = r() > .45; k.addColorStop(0, l ? `rgba(255,${205 + y / 20 | 0},190,.17)` : 'rgba(52,54,88,.17)'); k.addColorStop(1, 'rgba(120,110,140,0)'); g.save(); g.translate(x, y + Math.sin(x / 170) * 70); g.scale(1.9, .55); g.fillStyle = k; g.fillRect(-z, -z, 2 * z, 2 * z); g.restore(); }
  const sun = g.createRadialGradient(830, 900, 20, 830, 900, 330); sun.addColorStop(0, '#fff'); sun.addColorStop(.16, '#fff6d8'); sun.addColorStop(.3, 'rgba(255,214,140,.5)'); sun.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = sun; g.fillRect(400, 500, 800, 800);
  g.fillStyle = '#3a3440'; for (let x = -20; x < W; x += 95 + r() * 60) { const h = 120 + r() * 230; g.fillRect(x, 1330 - h, 130, h + 40); g.fillStyle = '#ffe2a0'; for (let i = 0; i < 9; i++) if (r() > .45) g.fillRect(x + 16 + (i % 3) * 34, 1350 - h + (i / 3 | 0) * 42, 15, 20); g.fillStyle = r() > .5 ? '#3a3440' : '#4b414b'; }
  g.fillStyle = '#231f26'; g.fillRect(0, 1340, W, 260); g.fillStyle = '#cfc4ae'; for (let i = 0; i < 7; i++) g.fillRect(120 + i * 160, 1450 + i * 4, 90, 12);
  g.strokeStyle = '#141116'; g.lineCap = 'round'; const br = (x, y, a, l, t) => { if (t < 1) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); br(X, Y, a - .2 - r() * .35, l * .8, t * .69); br(X, Y, a + .2 + r() * .35, l * .8, t * .69); }; br(190, 1420, -1.5, 210, 36);
  g.fillStyle = '#141116'; g.fillRect(968, 420, 24, 960); g.fillRect(860, 500, 240, 16); g.fillRect(890, 580, 180, 14); g.lineWidth = 4; for (const [x, y] of [[870, 500], [980, 500], [1090, 500], [900, 580]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(480, y + 160, -10, y - 190); g.stroke(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(1150, y + 50, 1210, y + 30); g.stroke(); }
  g.save(); g.shadowColor = '#ff3860'; g.shadowBlur = 28; g.strokeStyle = '#ffd8dc'; g.lineWidth = 9; g.strokeRect(560, 1190, 190, 66); g.restore();
  return c;
}
still = scene();
ui(); boot(); loop();
document.addEventListener('visibilitychange', () => { if (!document.hidden && stream && video.paused) video.play().catch(() => start()); });
if (canLive && window.top === window) start(); else $('note').textContent = 'Sample scene. Tap Photo to use your own.';
if ('serviceWorker' in navigator && window.top === window && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
