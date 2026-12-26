// Turns camera frames into the current look, live, and shoots full-size photos with the same engine.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Pipeline = function (canvas) {
  const SHOW = 'uniform sampler2D t;uniform vec2 a,b;void main(){vec2 p=vec2(uv.x,1.-uv.y);o=vec4(texture(t,a+p*b).rgb,1.);}';
  const CROP = 'uniform sampler2D t;uniform vec2 a,b,px;void main(){vec2 p=a+uv*b;vec3 s=vec3(0.);for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=texture(t,p+(vec2(x,y)-1.)*px).rgb;o=vec4(s/9.,1.);}';
  const MAX_FULL = 6e6;
  let g = null, live = {}, look = null, srcTex = null, frame = 0, long = 960, avg = 0, lastT = 0, slow = 0, quick = 0, lost = false;
  let worker = null, wBusy = 0, wFull = null, shooting = false;
  let reads = [], spare = [], locked = false; // circuit frames travel graphics chip -> worker -> screen without anyone waiting
  let lastSrc = null, lastStamp = -1, vfc = null, vfcOn = null, fresh = false, fence = null, fenceAt = 0, cost = 0;
  const cpu = document.createElement('canvas'), cctx = cpu.getContext('2d', { willReadFrequently: true });
  const P = { canvas, onerror: null, stats: { fps: 0, long, cost: 0 }, busy: () => shooting };
  // Hold the preview size steady, for example while recording video.
  P.lock = b => { locked = !!b; };
  const init = () => { g = IC.GL(canvas); live = {}; srcTex = null; P._w = null; lost = false; reads = []; spare = []; fence = null; };
  init();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { try { init(); } catch (e) { P.onerror && P.onerror(e); } });
  const engine = f => live[f] || (live[f] = IC.engines[f].create(g));
  const ratio = l => { const [a, b] = (l.aspect || '3:4').split(':'); return a / b; };
  // Biggest centred rectangle with the wanted shape, mirrored for selfies.
  function crop(sw, sh, r, mirror) { let w = 1, h = 1; if (sw / sh > r) w = r * sh / sw; else h = sw / sh / r; return { a: [mirror ? .5 + w / 2 : .5 - w / 2, .5 - h / 2], b: [mirror ? -w : w, h], pw: w * sw, ph: h * sh }; }
  function sizeFor(c, r, maxLong, maxPx) { let w = c.pw, h = c.ph; const k = Math.min(1, maxLong / Math.max(w, h), Math.sqrt(maxPx / (w * h))); return [Math.max(16, Math.round(w * k / 8) * 8), Math.max(16, Math.round(h * k / 8) * 8)]; }
  function cropped(key, source, l, mirror, maxLong, maxPx) {
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, c = crop(sw, sh, ratio(l), mirror), [w, h] = sizeFor(c, ratio(l), maxLong, maxPx);
    srcTex = g.upload(source, srcTex); const t = g.scratch(key, w, h), k = [Math.abs(c.b[0]) / w / 3, c.b[1] / h / 3];
    g.draw(CROP, t, { t: srcTex, a: c.a, b: c.b, px: k }); return t;
  }
  function pixels(source, l, mirror, maxLong, maxPx) {
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, c = crop(sw, sh, ratio(l), false), [w, h] = sizeFor(c, ratio(l), maxLong, maxPx);
    if (cpu.width !== w || cpu.height !== h) { cpu.width = w; cpu.height = h; }
    cctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0); cctx.drawImage(source, c.a[0] * sw, c.a[1] * sh, c.pw, c.ph, 0, 0, w, h); cctx.setTransform(1, 0, 0, 1, 0, 0);
    return cctx.getImageData(0, 0, w, h);
  }
  function show(t) { if (canvas.width !== t.w || canvas.height !== t.h) { canvas.width = t.w; canvas.height = t.h; } g.draw(SHOW, null, { t, a: [0, 0], b: [1, 1] }); }
  function startWorker() {
    worker = new Worker(IC.engines.bend.workerURL || 'js/bend-worker.js');
    worker.onerror = e => { wBusy = 0; const f = wFull; wFull = null; worker = null; const x = new Error('Circuit engine failed: ' + (e.message || 'could not load')); f ? f.bad(x) : P.onerror && P.onerror(x); };
    worker.onmessage = ({ data: m }) => {
      if (m.type === 'progress') { wFull && wFull.tick && wFull.tick(m.v); return; }
      if (m.type === 'error') { const x = new Error(m.msg); if (m.full) { const f = wFull; wFull = null; f && f.bad(x); } else { wBusy = Math.max(0, wBusy - 1); P.onerror && P.onerror(x); } return; }
      const im = new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h);
      if (m.full) { const f = wFull; wFull = null; if (f) { const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; c.getContext('2d').putImageData(im, 0, 0); f.ok(c); } }
      else { wBusy = Math.max(0, wBusy - 1); if (look && look.family === 'bend' && !lost && !shooting) { P._w = g.upload(im, P._w); show(P._w); tock(); } }
    };
  }
  // Frame rate shown, and how long the graphics chip takes per picture. The second one sets the preview size.
  function tock() {
    const n = performance.now(), d = n - lastT; lastT = n; if (d < 1000) { avg = avg ? avg * .9 + d * .1 : d; P.stats.fps = Math.round(1000 / avg); }
    if (!fence && look.family !== 'bend') { fence = g.gl.fenceSync(g.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); fenceAt = n; g.gl.flush(); }
  }
  function gauge() { // called every screen refresh, never waits
    if (!fence) return; const st = g.gl.getSyncParameter(fence, g.gl.SYNC_STATUS); if (st !== g.gl.SIGNALED) return;
    g.gl.deleteSync(fence); fence = null; const d = performance.now() - fenceAt; cost = cost ? cost * .85 + d * .15 : d; P.stats.cost = Math.round(cost);
    if (locked) return;
    if (cost > 30) { quick = 0; if (++slow > 8 && long > 480) { long = Math.max(480, long - (cost > 60 ? 240 : 120)); slow = 0; cost = 0; } }
    else { slow = 0; if (cost < 13 && avg < 40) { if (++quick > 150 && long < 1280) { long += 120; quick = 0; cost = 0; } } else quick = 0; }
    P.stats.long = long;
  }
  // The screen refreshes more often than the camera delivers. Only work on pictures not seen before.
  function isNew(source, key) {
    if (!source.videoWidth) return true;
    if (source.requestVideoFrameCallback) {
      if (vfcOn !== source) { vfcOn = source; fresh = true; const on = () => { if (vfcOn !== source) return; fresh = true; source.requestVideoFrameCallback(on); }; source.requestVideoFrameCallback(on); }
      if (key !== lastSrc) fresh = true; lastSrc = key; if (!fresh) { if (performance.now() - lastT < 500) return false; } fresh = false; return true; // the 500 ms rescue covers a stream swap that drops the callback
    }
    const t = source.currentTime; if (t === lastStamp && key === lastSrc) return false; lastStamp = t; lastSrc = key; return true;
  }
  // Ask for the shrunken picture back, and collect it on a later refresh once it has arrived.
  function askPixels(t, p) {
    const gl = g.gl, n = t.w * t.h * 4; let b = spare.pop(); if (!b) b = { buf: gl.createBuffer(), n: 0 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); if (b.n !== n) { gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ); b.n = n; }
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    b.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); b.w = t.w; b.h = t.h; b.p = p; b.seed = frame * 7919 + 1; b.frame = frame; reads.push(b);
  }
  function collect() {
    const gl = g.gl;
    while (reads.length && wBusy < 2) {
      const b = reads[0]; if (gl.getSyncParameter(b.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      reads.shift(); gl.deleteSync(b.sync); b.sync = null; const px = new Uint8Array(b.n); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); spare.push(b);
      if (!look || look.family !== 'bend') continue; if (!worker) startWorker(); wBusy++;
      worker.postMessage({ full: false, buf: px.buffer, w: b.w, h: b.h, p: b.p, seed: b.seed, frame: b.frame }, [px.buffer]);
    }
  }
  P.setLook = l => { if (!l || !IC.engines[l.family]) throw new Error('Unknown look'); if (!look || look.family !== l.family || look.id !== l.id) for (const k in live) live[k].reset && live[k].reset(); look = l; };
  // Call once per display frame with the camera video. raw=true shows the untouched picture.
  P.frame = (source, { mirror = false, raw = false } = {}) => {
    if (lost || shooting || !look || !(source.videoWidth || source.width)) return; gauge(); collect();
    if (!isNew(source, look.id + raw + mirror + JSON.stringify(look.params))) return; frame++;
    if (raw) { show(cropped('pipe:src', source, look, mirror, long, 4e6)); return tock(); }
    if (look.family === 'bend') { if (reads.length < 2) askPixels(cropped('pipe:cpu', source, look, mirror, 640, 4e5), look.params); return; }
    if (fence && cost > 45) return; // let the graphics chip catch up instead of queueing
    const src = cropped('pipe:src', source, look, mirror, long, 4e6), out = engine(look.family).render({ src, w: src.w, h: src.h, params: look.params, seed: (frame * 7919) & 0x7fffffff, frame, time: performance.now() / 1000, full: false });
    show(out); tock();
  };
  // Full-size photo. Resolves with a plain canvas. `l` defaults to the current look.
  P.shoot = async (source, { mirror = false, look: l = look, seed = (Date.now() % 1e9) | 1, tick = null } = {}) => {
    if (shooting) throw new Error('Still working on the last photo'); if (lost) throw new Error('Graphics were interrupted, try again'); shooting = true;
    try {
      if (l.family === 'bend') {
        if (!worker) startWorker(); const im = pixels(source, l, mirror, 1e5, MAX_FULL); cpu.width = cpu.height = 1;
        return await new Promise((ok, bad) => { wFull = { ok, bad, tick }; worker.postMessage({ full: true, buf: im.data.buffer, w: im.width, h: im.height, p: l.params, seed, frame: 0 }, [im.data.buffer]); });
      }
      const src = cropped('full:src', source, l, mirror, Math.min(4096, g.maxSize), MAX_FULL), out = engine(l.family).render({ src, w: src.w, h: src.h, params: l.params, seed: seed & 0x7fffffff, frame: 0, time: 0, full: true });
      show(out); if (g.gl.isContextLost()) throw new Error('Ran out of graphics memory');
      const c = document.createElement('canvas'); c.width = out.w; c.height = out.h; c.getContext('2d').drawImage(canvas, 0, 0); return c;
    } finally { g && !lost && g.freeScratch('full:'); shooting = false; fresh = true; }
  };
  return P;
};
