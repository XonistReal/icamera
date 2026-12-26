// Turns camera frames into the current look, live, and shoots full-size photos with the same engine.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Pipeline = function (canvas) {
  const SHOW = 'uniform sampler2D t;uniform vec2 a,b;void main(){vec2 p=vec2(uv.x,1.-uv.y);o=vec4(texture(t,a+p*b).rgb,1.);}';
  const CROP = 'uniform sampler2D t;uniform vec2 a,b,px;void main(){vec2 p=a+uv*b;vec3 s=vec3(0.);for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=texture(t,p+(vec2(x,y)-1.)*px).rgb;o=vec4(s/9.,1.);}';
  const MAX_FULL = 6e6;
  let g = null, live = {}, look = null, srcTex = null, frame = 0, long = 960, avg = 0, lastT = 0, slow = 0, quick = 0, lost = false;
  let worker = null, wBusy = 0, wFull = null, wIdle = 0, wBeat = 0, wFails = 0, wRest = 0, shooting = false, fullPx = MAX_FULL;
  let reads = [], spare = [], locked = false; // circuit frames travel graphics chip -> worker -> screen without anyone waiting
  let lastSrc = null, lastStamp = -1, vfc = null, vfcOn = null, fresh = false, fence = null, fenceAt = 0, cost = 0, vfcGen = 0, vfcAt = 0, gaps = 0, ceiling = 1280, ceilingEnds = 0;
  const cpu = document.createElement('canvas'), cctx = cpu.getContext('2d', { willReadFrequently: true });
  const P = { canvas, onerror: null, stats: { fps: 0, long, cost: 0 }, busy: () => shooting };
  // Hold the preview size steady, for example while recording video.
  P.lock = b => { locked = !!b; };
  const init = () => { g = IC.GL(canvas); live = {}; srcTex = null; P._w = null; lost = false; reads = []; spare = []; fence = null; };
  init();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { try { init(); } catch (e) { P.onerror && P.onerror(e); } });
  const gone = () => lost || g.gl.isContextLost(); // the browser reports a loss a moment after it happens
  const engine = f => live[f] || (live[f] = IC.engines[f].create(g));
  const ratio = l => { const [a, b] = (l.aspect || '3:4').split(':'); return a / b; };
  // Biggest centred rectangle with the wanted shape, mirrored for selfies.
  function crop(sw, sh, r, mirror) { let w = 1, h = 1; if (sw / sh > r) w = r * sh / sw; else h = sw / sh / r; return { a: [mirror ? .5 + w / 2 : .5 - w / 2, .5 - h / 2], b: [mirror ? -w : w, h], pw: w * sw, ph: h * sh }; }
  function sizeFor(c, r, maxLong, maxPx) { let w = c.pw, h = c.ph; const k = Math.min(1, maxLong / Math.max(w, h), Math.sqrt(maxPx / (w * h))); return [Math.max(16, Math.round(w * k / 8) * 8), Math.max(16, Math.round(h * k / 8) * 8)]; }
  function cropped(key, source, l, mirror, maxLong, maxPx) {
    let sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, small = null; const over = Math.max(sw, sh) / g.maxSize;
    if (over > 1) { small = document.createElement('canvas'); small.width = sw = Math.floor(sw / over); small.height = sh = Math.max(1, Math.floor(sh / over)); const x = small.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, sw, sh); source = small; } // wider than a texture may be
    const c = crop(sw, sh, ratio(l), mirror), [w, h] = sizeFor(c, ratio(l), maxLong, maxPx);
    srcTex = g.upload(source, srcTex); if (small) small.width = small.height = 1; const t = g.scratch(key, w, h), k = [Math.abs(c.b[0]) / w / 3, c.b[1] / h / 3];
    g.draw(CROP, t, { t: srcTex, a: c.a, b: c.b, px: k }); return t;
  }
  function pixels(source, l, mirror, maxLong, maxPx) {
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, c = crop(sw, sh, ratio(l), false), [w, h] = sizeFor(c, ratio(l), maxLong, maxPx);
    if (cpu.width !== w || cpu.height !== h) { cpu.width = w; cpu.height = h; }
    cctx.imageSmoothingQuality = 'high'; cctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0); cctx.drawImage(source, c.a[0] * sw, c.a[1] * sh, c.pw, c.ph, 0, 0, w, h); cctx.setTransform(1, 0, 0, 1, 0, 0);
    return cctx.getImageData(0, 0, w, h);
  }
  function show(t) { if (canvas.width !== t.w || canvas.height !== t.h) { canvas.width = t.w; canvas.height = t.h; } g.draw(SHOW, null, { t, a: [0, 0], b: [1, 1] }); }
  // The circuit worker can fail to load, throw, or be killed silently for memory. Whatever happens, let go of it,
  // tell whoever is waiting, and start a fresh one next time, with a pause once it keeps failing.
  function dropWorker(why) {
    if (!worker) return; worker.onerror = worker.onmessage = null; worker.terminate(); worker = null; clearInterval(wBeat); wBusy = 0;
    const f = wFull; wFull = null; if (++wFails >= 3) wRest = performance.now() + 5000;
    const x = new Error('Circuit engine failed: ' + why); if (f) f.bad(x); else if (P.onerror) P.onerror(x);
  }
  // A page inside a sandboxed frame may not start a worker from a file, but may from a copy of its text.
  const WORKER = 'js/bend-worker.js'; let copying = null;
  const copyWorker = () => copying || (copying = fetch(WORKER).then(r => { if (!r.ok) throw new Error('could not load'); return r.text(); }).then(t => { IC.engines.bend.workerURL = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); }).finally(() => { copying = null; }));
  function startWorker() {
    worker = new Worker(IC.engines.bend.workerURL || WORKER); wIdle = 0;
    worker.onerror = e => { e.preventDefault && e.preventDefault(); dropWorker(e.message || 'could not load'); };
    // Counted in ticks while the page is visible, so time asleep in the background does not look like a hang.
    wBeat = setInterval(() => { if (document.hidden) return; if (!wBusy && !wFull) { wIdle = 0; return; } if (++wIdle > 20) dropWorker('no answer'); }, 500);
    worker.onmessage = ({ data: m }) => {
      wIdle = 0;
      if (m.type === 'progress') { wFull && wFull.tick && wFull.tick(m.v); return; }
      if (m.type === 'error') { const x = new Error(m.msg); if (m.full) { const f = wFull; wFull = null; f && f.bad(x); } else { wBusy = Math.max(0, wBusy - 1); P.onerror && P.onerror(x); } return; }
      wFails = 0; const im = new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h);
      if (m.full) { const f = wFull; wFull = null; if (f) { const c = document.createElement('canvas'), x = (c.width = m.w, c.height = m.h, c.getContext('2d')); if (!x) return f.bad(new Error('Ran out of picture memory')); x.putImageData(im, 0, 0); f.ok(c); } }
      else { wBusy = Math.max(0, wBusy - 1); if (look && look.family === 'bend' && !gone() && !shooting) { P._w = g.upload(im, P._w); show(P._w); tock(); } }
    };
  }
  // Frame rate shown, and how long the graphics chip takes per picture. The second one sets the preview size.
  function tock() {
    const n = performance.now(), d = n - lastT; lastT = n; if (d < 1000) { avg = avg ? avg * .9 + d * .1 : d; P.stats.fps = Math.round(1000 / avg); }
    if (!fence && look.family !== 'bend') { fence = g.gl.fenceSync(g.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); fenceAt = n; g.gl.flush(); }
  }
  function gauge() { // called every screen refresh, never waits
    if (!fence) return; const now = performance.now(), st = g.gl.getSyncParameter(fence, g.gl.SYNC_STATUS); if (st !== g.gl.SIGNALED) return;
    g.gl.deleteSync(fence); fence = null; const d = now - fenceAt; if (d > 400 && ++gaps < 3) return; gaps = 0; // a drawer, a photo or another app held things up, not this look
    cost = cost ? cost * .85 + Math.min(d, 250) * .15 : Math.min(d, 250); P.stats.cost = Math.round(cost);
    if (locked || (IC.Recorder && IC.Recorder.recording)) return;
    // Finished by the next refresh reads as up to 17 ms, by the one after as about 33.
    if (cost > 30) { quick = 0; if (++slow > 8 && long > 480) { ceiling = long - 120; ceilingEnds = now + 60000; long = Math.max(480, long - (cost > 60 ? 240 : 120)); slow = 0; cost = 0; } }
    else { slow = 0; if (cost < 18 && avg < 40) { if (now > ceilingEnds) ceiling = 1280; if (++quick > 150 && long < ceiling) { long = Math.min(ceiling, long + 120); quick = 0; cost = 0; } } else quick = 0; }
    P.stats.long = long;
  }
  // The screen refreshes more often than the camera delivers. Only work on pictures not seen before.
  function isNew(source, key) {
    if (!source.videoWidth) return true;
    if (source.requestVideoFrameCallback) {
      const hook = () => { const n = ++vfcGen, on = () => { if (vfcOn !== source || n !== vfcGen) return; fresh = true; source.requestVideoFrameCallback(on); }; source.requestVideoFrameCallback(on); };
      if (vfcOn !== source) { vfcOn = source; fresh = true; vfcAt = performance.now(); hook(); }
      if (key !== lastSrc) fresh = true; lastSrc = key; const n = performance.now(); if (!fresh) { if (n - vfcAt < 500) return false; hook(); } vfcAt = n; fresh = false; return true; // a stream swap can drop the callback, so ask again after half a second of silence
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
      const b = reads[0]; if (!b.sync) { reads.shift(); continue; } if (gl.getSyncParameter(b.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      reads.shift(); gl.deleteSync(b.sync); b.sync = null; const px = new Uint8Array(b.n); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); spare.push(b);
      if (!look || look.family !== 'bend') continue; if (!worker) { if (performance.now() < wRest) continue;
        try { startWorker(); } catch (e) { wRest = performance.now() + 5000; if (P.onerror) P.onerror(e); copyWorker().then(() => { wRest = 0; }, () => {}); continue; } }
      wBusy++;
      worker.postMessage({ full: false, buf: px.buffer, w: b.w, h: b.h, p: b.p, seed: b.seed, frame: b.frame }, [px.buffer]);
    }
  }
  P.setLook = l => { if (!l || !IC.engines[l.family]) throw new Error('Unknown look'); if (!look || look.family !== l.family || look.id !== l.id) for (const k in live) live[k].reset && live[k].reset(), cost = 0, slow = 0, quick = 0, ceilingEnds = 0; look = l; };
  // Call once per display frame with the camera video. raw=true shows the untouched picture.
  P.frame = (source, { mirror = false, raw = false } = {}) => {
    if (shooting || !look || gone() || !(source.videoWidth || source.width)) return; gauge(); collect();
    if (!isNew(source, look.id + raw + mirror + JSON.stringify(look.params))) return; frame++;
    if (raw) { show(cropped('pipe:src', source, look, mirror, long, 4e6)); return tock(); }
    if (look.family === 'bend') { if (reads.length < 2) askPixels(cropped('pipe:cpu', source, look, mirror, 640, 4e5), look.params); return; }
    if (fence && cost > 45) return; // let the graphics chip catch up instead of queueing
    const src = cropped('pipe:src', source, look, mirror, long, 4e6), out = engine(look.family).render({ src, w: src.w, h: src.h, params: look.params, seed: (frame * 7919) & 0x7fffffff, frame, time: performance.now() / 1000, full: false });
    show(out); tock();
  };
  // Full-size photo. Resolves with a plain canvas. `l` defaults to the current look.
  // Phones drop graphics or run short of memory now and then: wait for them to come back and try once more, smaller.
  P.shoot = async (source, { mirror = false, look: l = look, seed = (Date.now() % 1e9) | 1, tick = null } = {}) => {
    if (shooting) throw new Error('Still working on the last photo'); shooting = true;
    try {
      for (let go = 0; ; go++) try { return l.family === 'bend' ? await viaWorker(source, l, mirror, seed, tick) : await viaChip(source, l, mirror, seed); } catch (e) { if (go || !e.retry) throw e; }
    } finally { shooting = false; fresh = true; }
  };
  const again = m => Object.assign(new Error(m), { retry: true });
  async function viaWorker(source, l, mirror, seed, tick) {
    if (!worker) try { startWorker(); } catch { try { await copyWorker(); if (!worker) startWorker(); } catch { throw new Error('The circuit engine is blocked on this page.'); } }
    const im = pixels(source, l, mirror, 1e5, fullPx); cpu.width = cpu.height = 1; wIdle = 0;
    return new Promise((ok, bad) => { wFull = { ok, tick, bad: e => bad(Object.assign(e, { retry: true })) }; worker.postMessage({ full: true, buf: im.data.buffer, w: im.width, h: im.height, p: l.params, seed, frame: 0 }, [im.data.buffer]); });
  }
  async function viaChip(source, l, mirror, seed) {
    for (let i = 0; gone(); i++) { if (i > 80) throw new Error('The phone switched its graphics off. Reload the page.'); await new Promise(r => setTimeout(r, 100)); }
    const gl = g.gl; let c = null; for (let i = 0; i < 8 && gl.getError(); i++); // old errors are not ours
    try {
      const src = cropped('full:src', source, l, mirror, Math.min(4096, g.maxSize), fullPx), out = engine(l.family).render({ src, w: src.w, h: src.h, params: l.params, seed: seed & 0x7fffffff, frame: 0, time: 0, full: true });
      show(out); c = document.createElement('canvas'); c.width = out.w; c.height = out.h; const x = c.getContext('2d'); if (x) x.drawImage(canvas, 0, 0);
      if (!x || gl.isContextLost() || gl.getError() === gl.OUT_OF_MEMORY) { fullPx = 3e6; throw again('Ran out of graphics memory'); }
      return c;
    } catch (e) { if (c) c.width = c.height = 1; if (gl.isContextLost()) { lost = true; e.retry = true; } throw e; } finally { if (!gone()) g.freeScratch('full:'); }
  }
  return P;
};
