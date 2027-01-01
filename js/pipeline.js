// Turns camera frames into the current look, live, and shoots full-size photos with the same engine.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Pipeline = function (canvas) {
  const SHOW = 'uniform sampler2D t;uniform vec2 a,b;void main(){vec2 p=vec2(uv.x,1.-uv.y);o=vec4(texture(t,a+p*b).rgb,1.);}';
  const COPY = 'uniform sampler2D t;void main(){o=vec4(texture(t,uv).rgb,1.);}';
  const CROP = 'uniform sampler2D t;uniform vec2 a,b,px;void main(){vec2 p=a+uv*b;vec3 s=vec3(0.);for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=texture(t,p+(vec2(x,y)-1.)*px).rgb;o=vec4(s/9.,1.);}';
  const MAX_FULL = 6e6;
  let g = null, live = {}, look = null, srcTex = null, frame = 0, long = 960, avg = 0, lastT = 0, slow = 0, quick = 0, lost = false;
  let worker = null, wBusy = 0, wFull = null, wIdle = 0, wBeat = 0, wFails = 0, wRest = 0, shooting = false, fullPx = MAX_FULL;
  let reads = [], spare = [], locked = false; // circuit frames travel graphics chip -> worker -> screen without anyone waiting
  let lastSrc = null, lastStamp = -1, vfc = null, vfcOn = null, fresh = false, fence = null, fenceAt = 0, cost = 0, vfcGen = 0, vfcAt = 0, gaps = 0, ceiling = 1280, ceilingEnds = 0;
  let shown = null, drawn = 0, liveAt = -1e9, mixed = false; // what the canvas shows, live pictures so far, and whether a timing was shared with other work
  let side = null, bathing = false, naps = 0, piece = false, scope = null, scopeAt = -1e9, scopeSync = null; // crystal film: second engine object, photo in the bath, microscope
  let R = null, tricks = null, held = null, sent = [], round = 0, heavy = false, sizes = { true: 840 }, light = null; // chain runner, things done to the light, held picture, frames at the worker, long exposure
  let left = false, dressed = false; // images of the look before, or of tricks now off, are still in memory
  const cpu = document.createElement('canvas'), cctx = cpu.getContext('2d', { willReadFrequently: true });
  const P = { canvas, onerror: null, held: false, play: null, tricks: null, stats: { fps: 0, long, cost: 0, drawn: 0 }, busy: () => shooting };
  // Hold the preview size steady, for example while recording video.
  P.lock = b => { locked = !!b; };
  const init = () => { g = IC.GL(canvas); live = {}; srcTex = null; P._w = null; lost = false; R = tricks = null; left = false; dressed = false; sent = []; if (light) light.lost = true; reads = []; spare = []; fence = null; shown = side = scope = scopeSync = null; };
  init();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { try { init(); } catch (e) { P.onerror && P.onerror(e); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) naps++; });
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
    srcTex = g.upload(source, srcTex); if (small) small.width = small.height = 1; return cut(key, srcTex, c, w, h);
  }
  function cut(key, from, c, w, h) {
    const t = g.scratch(key, w, h), k = [Math.abs(c.b[0]) / w / 3, c.b[1] / h / 3];
    g.draw(CROP, t, { t: from, a: c.a, b: c.b, px: k }); return t;
  }
  function pixels(source, l, mirror, maxLong, maxPx) {
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, c = crop(sw, sh, ratio(l), false), [w, h] = sizeFor(c, ratio(l), maxLong, maxPx);
    if (cpu.width !== w || cpu.height !== h) { cpu.width = w; cpu.height = h; }
    cctx.imageSmoothingQuality = 'high'; cctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0); cctx.drawImage(source, c.a[0] * sw, c.a[1] * sh, c.pw, c.ph, 0, 0, w, h); cctx.setTransform(1, 0, 0, 1, 0, 0);
    return cctx.getImageData(0, 0, w, h);
  }
  function show(t) { if (canvas.width !== t.w || canvas.height !== t.h) { canvas.width = t.w; canvas.height = t.h; } g.draw(SHOW, null, { t, a: [0, 0], b: [1, 1] }); shown = t; }
  // The circuit worker can fail to load, throw, or be killed silently for memory. Whatever happens, let go of it,
  // tell whoever is waiting, and start a fresh one next time, with a pause once it keeps failing.
  function dropWorker(why) {
    if (!worker) return; worker.onerror = worker.onmessage = null; worker.terminate(); worker = null; clearInterval(wBeat); wBusy = 0; sent = [];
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
      if (m.type === 'error') { const x = new Error(m.msg); if (m.full) { const f = wFull; wFull = null; f && f.bad(x); } else { wBusy = Math.max(0, wBusy - 1); sent.shift(); P.onerror && P.onerror(x); } return; }
      wFails = 0; const im = new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h);
      if (m.full) { const f = wFull; wFull = null; if (f) { const c = document.createElement('canvas'), x = (c.width = m.w, c.height = m.h, c.getContext('2d')); if (!x) return f.bad(new Error('Ran out of picture memory')); x.putImageData(im, 0, 0); f.ok(c); } }
      else { wBusy = Math.max(0, wBusy - 1); const c = sent.shift(); if (c && c.round === round && look && !gone() && !shooting) try { P._w = g.upload(im, P._w); if (c.steps) walk(c, c.i + 1, P._w); else { show(P._w); tock(); } } catch (e) { P.onerror && P.onerror(e); } }
    };
  }
  // Every kind of look keeps 20 to 40 MB of images for the live picture. Once the next kind is on screen, the others let go of theirs.
  function sweep() { left = false; const f = look.family; for (const k in live) if (k !== f && !(k === 'tape' && f === 'vbend')) g.freeScratch(k + ':'); if (f !== 'tape' && f !== 'vbend') g.freeScratch('tape:'); }
  const undress = () => { dressed = false; for (const k of ['out', 'near', 'room', 'leak', 'after', 'ink', 'first']) g.freeScratch('tricks:' + k); };
  // Frame rate shown, and how long the graphics chip takes per picture. The second one sets the preview size.
  function tock() {
    P.stats.drawn = ++drawn; if (left) sweep(); liveAt = performance.now();
    const n = performance.now(), d = n - lastT; lastT = n; if (d < 1000) { avg = avg ? avg * .9 + d * .1 : d; P.stats.fps = Math.round(1000 / avg); }
    if (!fence && look.family !== 'bend') { fence = g.gl.fenceSync(g.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); fenceAt = n; mixed = piece; g.gl.flush(); }
  }
  function gauge() { // called every screen refresh, never waits
    if (!fence) return; const now = performance.now(), st = g.gl.getSyncParameter(fence, g.gl.SYNC_STATUS); if (st !== g.gl.SIGNALED) return;
    g.gl.deleteSync(fence); fence = null; if (mixed) { mixed = false; return; } const d = now - fenceAt; if (d > 400 && ++gaps < 3) return; gaps = 0; // a drawer, a photo or another app held things up, not this look
    cost = cost ? cost * .85 + Math.min(d, 250) * .15 : Math.min(d, 250); P.stats.cost = Math.round(cost);
    if (locked || (IC.Recorder && IC.Recorder.recording)) return;
    // Finished by the next refresh reads as up to 17 ms, by the one after as about 33.
    const top = heavy ? 960 : 1280; // a chain does the work of two or three looks and may run at half the rate
    if (cost > (heavy ? 52 : 30)) { quick = 0; if (++slow > 8 && long > 480) { ceiling = long - 120; ceilingEnds = now + 60000; long = Math.max(480, long - (cost > (heavy ? 95 : 60) ? 240 : 120)); slow = 0; cost = 0; } }
    else { slow = 0; if (cost < (heavy ? 32 : 18) && avg < (heavy ? 75 : 40)) { if (now > ceilingEnds) ceiling = top; if (++quick > 150 && long < ceiling) { long = Math.min(ceiling, long + 120); quick = 0; cost = 0; } } else quick = 0; }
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
  function askPixels(t, p, c) {
    const gl = g.gl, n = t.w * t.h * 4; let b = spare.pop(); if (!b) b = { buf: gl.createBuffer(), n: 0 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); if (b.n !== n) { gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ); b.n = n; }
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    b.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); b.w = t.w; b.h = t.h; b.p = p; b.seed = frame * 7919 + 1; b.frame = frame; b.c = c; reads.push(b);
  }
  function collect() {
    const gl = g.gl;
    while (reads.length && wBusy < 2) {
      const b = reads[0]; if (!b.sync) { reads.shift(); continue; } if (gl.getSyncParameter(b.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      reads.shift(); gl.deleteSync(b.sync); b.sync = null; const px = new Uint8Array(b.n); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); spare.push(b);
      if (!look || b.c.round !== round) continue; if (!worker) { if (performance.now() < wRest) continue;
        try { startWorker(); } catch (e) { wRest = performance.now() + 5000; if (P.onerror) P.onerror(e); copyWorker().then(() => { wRest = 0; }, () => {}); continue; } }
      wBusy++; sent.push(b.c);
      worker.postMessage({ full: false, buf: px.buffer, w: b.w, h: b.h, p: b.p, seed: b.seed, frame: b.frame }, [px.buffer]);
    }
  }
  // When the picture on screen was drawn. A look that changes by itself (the security camera steps through its tables) is developed
  // for that moment, so the photo is the picture that was seen. Null for every other look: those draw new grain each time.
  // The lower half of the seed stays the same from frame to frame: faulty columns and lost blocks are taken from it.
  const timed = l => !!l && (l.family === 'cctv' || (l.family === 'chain' && l.params.steps.some(s => s.family === 'cctv'))); let at = null;
  P.moment = l => timed(l) && at && at.id === l.id ? { at: { time: at.time, frame: at.frame, seed: at.seed }, params: at.params } : null;
  P.setLook = l => {
    if (!l || !IC.engines[l.family] || (l.family === 'chain' && !(l.params && Array.isArray(l.params.steps) && l.params.steps.length))) throw new Error('Unknown look');
    if (!look || look.family !== l.family || look.id !== l.id) {
      for (const k in live) live[k].reset && live[k].reset(); cost = 0, slow = 0, quick = 0, ceilingEnds = 0; round++; left = true; if (tricks) tricks.reset();
      const h = l.family === 'chain'; if (R) h ? R.reset() : R.end(); if (h !== heavy) { sizes[heavy] = long; if (!locked) P.stats.long = long = sizes[h] || long; ceiling = h ? 960 : 1280; heavy = h; }
    }
    look = l;
  };

  // ---------- playing a look by hand ----------
  // P.play = {settingKey: number}. In a chain a key moves the chain's own number, or that setting on the last step that has it;
  // "2.hue" names the step. Built in for the coming frames, and for a photo taken without naming a look.
  P.playing = () => {
    const p = P.play; if (!look || !p) return look; let out = null; const own = () => out || (out = { ...look, params: { ...look.params } });
    const put = (family, to, key, v) => { const c = IC.engines[family].controls.find(c => c.key === key); if (!c || (c.options ? !c.options.some(o => o[0] === v) : !Number.isFinite(v))) return null; return { ...to, [key]: c.options ? v : Math.min(c.max, Math.max(c.min, v)) }; };
    for (const k in p) {
      const own1 = put(look.family, (out || look).params, k, p[k]); if (own1) { own().params = own1; continue; } if (look.family !== 'chain') continue;
      const m = /^([123])\.(.+)$/.exec(k), steps = (out || look).params.steps, key = m ? m[2] : k;
      for (let i = m ? m[1] - 1 : steps.length - 1; i >= 0; i--) { const s = steps[i], q = s && put(s.family, s.params, key, p[k]); if (q) { own().params.steps = steps.map((x, j) => j === i ? { ...x, params: q } : x); break; } if (m) break; }
    }
    return out || look;
  };

  // ---------- double exposure ----------
  // Keeps a copy of a picture, to be laid under the next one while the double exposure is on. The copy outlives lost graphics.
  P.hold = (source, { mirror = false } = {}) => {
    if (!IC.Tricks) return; let c = source; if (mirror) { c = document.createElement('canvas'); c.width = source.videoWidth || source.width; c.height = source.videoHeight || source.height; const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(source, 0, 0, c.width, c.height); }
    trick().keep(c); held = tricks.first; if (c !== source) c.width = c.height = 1;
  };
  P.letGo = () => { if (tricks) tricks.drop(); held = null; };
  P.holding = () => !!held;

  // ---------- one or more steps, with tricks before and after ----------
  // The tricks that are on, or null. A long exposure is gathered by P.expose, never by a single frame.
  const tricky = t => { if (!t || !IC.Tricks) return null; const o = IC.Tricks.active(t); if (o) delete o.long; return o && Object.keys(o).length ? o : null; }, chained = l => l.family === 'chain', stepsOf = l => chained(l) ? l.params.steps : [l];
  const runner = () => R || (R = IC.Chain.runner(g)), trick = () => tricks || (tricks = IC.Tricks(g), held && tricks.keep(held), held = tricks.first, tricks);
  function before(c, src) {
    if (!c.tricks) return src; const T = trick(), job = { src, w: src.w, h: src.h, params: c.look.params, look: c.look, seed: c.seed, frame: c.frame, time: c.time, full: c.full }, other = c.tricks.double && c.held && c.held !== T.first ? g.upload(c.held) : null; if (other) job.held = other;
    const t = T.before(job, src, c.tricks) || src; if (other) other.free(); return t;
  }
  const after = (c, t) => c.tricks ? trick().after({ src: t, w: t.w, h: t.h, params: c.look.params, look: c.look, seed: c.seed, frame: c.frame, time: c.time, full: c.full }, t, c.tricks) || t : t;
  // Live: runs steps until one needs the circuit worker, which picks the thread up again when it answers.
  function walk(c, i, t) {
    for (; i < c.steps.length; i++) {
      const s = c.steps[i]; if (i) t = runner().between(c.steps, i, t, c);
      if (s.family === 'bend') { if (!t.fbo) { const u = g.scratch('pipe:cpu', t.w, t.h); g.draw(COPY, u, { t }); t = u; } c.i = i; return askPixels(t, s.params, c); }
      t = chained(c.look) ? runner().step(c.steps, i, t, c) : engine(s.family).render({ src: t, w: t.w, h: t.h, params: s.params, seed: c.seed, frame: c.frame, time: c.time, full: false });
    }
    show(after(c, t)); tock();
  }
  // Call once per display frame with the camera video. raw=true shows the untouched picture.
  P.frame = (source, { mirror = false, raw = false } = {}) => {
    if (shooting || !look || gone() || !(source.videoWidth || source.width)) return; gauge(); collect();
    const l = raw ? look : P.playing(), tr = raw ? null : tricky(P.tricks);
    if (!isNew(source, l.id + raw + mirror + JSON.stringify(P.play && source.videoWidth ? look.params : l.params) + /* played numbers change all the time; they wait for the next camera picture, so playing costs no extra drawing */ (tr ? JSON.stringify(tr) : ''))) return; frame++; if (tr) dressed = true; else if (dressed && !raw) undress();
    const lit = light && source.videoWidth && !light.lost ? gather(source) : null; if (lit && fence && cost > 30) return; // every picture counts, even when there is no time to show it
    const take = (key, w, px) => { if (!lit) return cropped(key, source, l, mirror, w, px); const t = tricks.result(...lit), c = crop(t.w, t.h, ratio(l), mirror); return cut(key, t, c, ...sizeFor(c, ratio(l), w, px)); };
    if (raw) { at = null; show(take('pipe:src', long, 4e6)); return tock(); }
    const time = performance.now() / 1000, shot = timed(l) ? { id: l.id, time, frame, seed: ((frame * 7919) & 0x3fff) << 16 | 4177, params: l.params } : null, seed = shot ? shot.seed : (frame * 7919) & 0x7fffffff;
    if (!chained(l) && !tr) {
      if (l.family === 'bend') { if (reads.length < 2) askPixels(take('pipe:cpu', 640, 4e5), l.params, { round }); return; }
      if (fence && cost > 45) return; // let the graphics chip catch up instead of queueing
      const src = take('pipe:src', long, 4e6), out = engine(l.family).render({ src, w: src.w, h: src.h, params: l.params, seed, frame, time, full: false });
      show(out); at = shot; return tock();
    }
    const steps = stepsOf(l); if (steps.some(s => s.family === 'bend') ? reads.length > 1 || wBusy > 1 : fence && cost > 45) return;
    const c = { steps, look: l, o: { ...(IC.Chain && IC.Chain.DEF), ...l.params }, frame, seed, time, full: false, long, px: 4e6, round, tricks: tr, held };
    const w = chained(l) ? runner().want(steps, 0, c) : l.family === 'bend' ? { long: 640, px: 4e5 } : { long, px: 4e6 }, src = take(l.family === 'bend' ? 'pipe:cpu' : 'pipe:src', w.long, w.px); c.w = src.w; c.h = src.h; at = shot;
    walk(c, 0, before(c, src));
  };

  // ---------- long exposure ----------
  // Runs while P.frame keeps being called with the camera, which shows the light gathering, drawn with the look. Resolves with it as a
  // canvas, whole and unmirrored, ready for `shoot`. P.exposed() closes the shutter early and keeps what was caught.
  // mode: 'trails' or 'smooth'; without options the settings in P.tricks.long count.
  function gather(video) {
    const L = light, now = performance.now(), k = Math.min(1, long / Math.max(video.videoWidth, video.videoHeight)); srcTex = g.upload(video, srcTex); L.at = now; L.n++; tricks.feed({ time: now / 1000, full: false }, srcTex); if (L.onprogress) L.onprogress(tricks.progress);
    return [Math.round(video.videoWidth * k), Math.round(video.videoHeight * k)];
  }
  P.expose = async ({ seconds, mode, gain, show: how, onprogress = null, signal = null } = {}) => {
    if (light) throw new Error('The shutter is already open'); if (!IC.Tricks) throw new Error('Long exposure is not loaded.'); if (gone()) throw new Error('The phone switched its graphics off.');
    const set = { ...(P.tricks && P.tricks.long), on: true }; if (seconds) set.secs = seconds; if (mode) set.mode = mode; if (gain !== undefined) set.gain = gain; if (how) set.show = how;
    const T = trick(), L = { at: performance.now(), n: 0, onprogress, lost: false }; T.open(set); light = L; fresh = true;
    try {
      while (!T.done || !L.n) {
        if (signal && signal.aborted) throw stopped(); if (L.lost || gone()) throw new Error('The light was lost. Please try again.');
        if (document.hidden) L.at = performance.now(); else if (performance.now() - L.at > 6000) throw new Error('The camera sent no pictures.'); await nap(document.hidden ? 200 : 8);
      }
      while (shooting) await nap(20); if (L.lost || gone()) throw new Error('The light was lost. Please try again.');
      const t = T.result(), was = shown, c = document.createElement('canvas'); c.width = t.w; c.height = t.h; const x = c.getContext('2d'); if (!x) throw new Error('Ran out of picture memory');
      show(t); x.drawImage(canvas, 0, 0); if (was && g.gl.isTexture(was.tex)) show(was); if (onprogress) onprogress(1); return c;
    } finally { light = null; fresh = true; if (!L.lost) { T.forget(); if (!gone()) g.freeScratch('full:tricks:'); } }
  };
  P.exposed = () => { if (light && !light.lost) tricks.close(); };

  // Full-size photo. Resolves with a plain canvas. `l` defaults to the current look.
  // Phones drop graphics or run short of memory now and then: wait for them to come back and try once more, smaller.
  // Without `look` it takes what is on screen, hand-played numbers included. `tricks` and `held` default to P.tricks and the held
  // picture; small pictures (up to 700 dots) get none unless given. bare: only the light with its tricks, before any engine (for the microscope).
  P.shoot = async (source, { mirror = false, look: l = P.playing(), seed = (Date.now() % 1e9) | 1, tick = null, tricks: tr, held: h = held, bare = false } = {}) => {
    if (shooting) throw new Error('Still working on the last photo'); shooting = true; if (tr === undefined) tr = tiny(source) ? null : P.tricks; tr = tricky(tr);
    try {
      for (let go = 0; ; go++) try { return l.family === 'bend' && !tr ? await viaWorker(source, l, mirror, seed, tick) : await viaChip(source, l, mirror, seed, tick, tr, h, bare); } catch (e) { if (go || !e.retry) throw e; }
    } finally { shooting = false; fresh = true; }
  };
  const tiny = s => Math.max(s.videoWidth || s.width, s.videoHeight || s.height) <= 700;
  const again = m => Object.assign(new Error(m), { retry: true });
  async function viaWorker(source, l, mirror, seed, tick) {
    const im = pixels(source, l, mirror, 1e5, fullPx); cpu.width = cpu.height = 1; return circuit(im.data.buffer, im.width, im.height, l.params, seed, tick);
  }
  async function circuit(buf, w, h, p, seed, tick) {
    if (!worker) try { startWorker(); } catch { try { await copyWorker(); if (!worker) startWorker(); } catch { throw new Error('The circuit engine is blocked on this page.'); } } wIdle = 0;
    return new Promise((ok, bad) => { wFull = { ok, tick, bad: e => bad(Object.assign(e, { retry: true })) }; worker.postMessage({ full: true, buf, w, h, p, seed, frame: 0 }, [buf]); });
  }
  async function viaChip(source, l, mirror, seed, tick, tr, h, bare) {
    for (let i = 0; gone(); i++) { if (i > 80) throw new Error('The phone switched its graphics off. Reload the page.'); await new Promise(r => setTimeout(r, 100)); }
    const gl = g.gl, g0 = g; let c = null, back = null; for (let i = 0; i < 8 && gl.getError(); i++); // old errors are not ours
    try {
      const long = Math.min(4096, g.maxSize), many = chained(l) && !bare, steps = bare ? [] : stepsOf(l), x = { steps, look: l, o: { ...(IC.Chain && IC.Chain.DEF), ...l.params }, frame: 0, seed: seed & 0x7fffffff, time: 0, full: true, long: tiny(source) ? 800 : long, px: fullPx, tricks: tr, held: h };
      const m = timed(l) && l.at; if (m && Number.isFinite(m.time) && Number.isFinite(m.frame) && Number.isFinite(m.seed)) { x.time = m.time; x.frame = m.frame; x.seed = m.seed & 0x7fffffff; }
      const w = many ? runner().want(steps, 0, x) : { long, px: fullPx }; let t = cropped('full:src', source, l, mirror, w.long, w.px); x.w = t.w; x.h = t.h; t = before(x, t);
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i]; if (i) { const u = runner().between(steps, i, t, x); if (u !== t) { runner().drop(i - 1); if (back) { back.free(); back = null; } } t = u; }
        if (s.family === 'bend') {
          const n = t.w * t.h * 4, px = new Uint8Array(n); if (!t.fbo) { const u = g.scratch('full:cpu', t.w, t.h); g.draw(COPY, u, { t }); t = u; } gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const [a, b] = [t.w, t.h]; g.freeScratch('full:'); const out = await circuit(px.buffer, a, b, s.params, seed, tick); if (g !== g0 || gone()) throw again('The phone switched its graphics off.'); back = g.upload(out); t = back; out.width = out.height = 1;
        } else {
          t = many ? runner().step(steps, i, t, x) : engine(s.family).render({ src: t, w: t.w, h: t.h, params: s.params, seed: x.seed, frame: x.frame, time: x.time, full: true });
          if (many) { runner().thin(i, t); g.freeScratch(`full:link${i}:`); if (i) runner().drop(i - 1); else for (const k of ['full:src', 'full:tricks:']) g.freeScratch(k); } if (back) { back.free(); back = null; }
        }
      }
      if (!bare) t = after(x, t); show(t); c = document.createElement('canvas'); c.width = t.w; c.height = t.h; const q = c.getContext('2d'); if (q) q.drawImage(canvas, 0, 0);
      if (!q || gl.isContextLost() || gl.getError() === gl.OUT_OF_MEMORY) { fullPx = 3e6; throw again('Ran out of graphics memory'); }
      return c;
    } catch (e) { if (c) c.width = c.height = 1; if (gl.isContextLost()) { lost = lost || g === g0; e.retry = true; } throw e; } finally { if (g === g0 && !gone()) { if (back) back.free(); g.freeScratch('full:'); } }
  }

  // ---------- crystal film, the long way ----------
  // The engine hands over a photo in many short pieces. Pieces run between live pictures, never two photos at once,
  // and stand still while the page is hidden, a photo is taken, a video is recorded or someone pressed pause.
  const nap = ms => new Promise(r => setTimeout(r, ms)), stopped = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });
  const sideEngine = f => (side && side.f === f ? side : (side = { f, e: IC.engines[f].create(g) })).e;
  const standing = () => document.hidden || shooting || P.held || !!(IC.Recorder && IC.Recorder.recording);
  // Waits for a good moment and says how many milliseconds of graphics time fit in it.
  async function turn(g0, signal) {
    const n = drawn, t0 = performance.now();
    for (;;) {
      if (signal && signal.aborted) throw stopped(); if (g !== g0 || gone()) throw again('The phone switched its graphics off.');
      if (!standing()) { const now = performance.now(); if (now - scopeAt < 400) { if (!scopeSync || P.scopeState() !== 'busy') return 12; } else if (now - liveAt > 300) return 60; else if (!fence && (drawn !== n || now - t0 > 90)) return 12; }
      await nap(document.hidden || P.held ? 250 : shooting ? 50 : 4);
    }
  }
  async function settled(sync, gl) { gl.flush(); while (!gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) await nap(2); gl.deleteSync(sync); }
  // `source` is a picture, or a function that fetches one; a fetched picture is let go as soon as the graphics chip has it.
  P.develop = async (source, { look: l = P.playing(), seed = 1, mirror = false, onprogress = null, signal = null, tricks: tr = P.tricks, held: h = held } = {}) => {
    if (l.family !== 'emul') { const pic = typeof source === 'function' ? await source() : source; return P.shoot(pic, { look: l, seed, mirror, tick: onprogress, tricks: tr, held: h }); } // only crystal film has a long way
    tr = tricky(tr);
    if (bathing) throw new Error('Another photo is in the bath'); bathing = true;
    // Phones take the graphics away from a page in the background. That is nobody's fault, so only losses in plain sight count.
    try { for (let bad = 0; ;) { const was = naps; try { return await bath(source, l, mirror, seed, onprogress, signal, tr, h); } catch (e) { if (!e.retry || (was === naps && ++bad > 1)) throw e; } } } finally { bathing = false; }
  };
  async function bath(source, l, mirror, seed, onprogress, signal, tr, h) {
    for (let i = 0; gone(); i += document.hidden ? 0 : 1) { if (i > 80) throw new Error('The phone switched its graphics off. Reload the page.'); if (signal && signal.aborted) throw stopped(); await nap(100); }
    const own = typeof source === 'function', pic = own ? await source() : source, g0 = g, gl = g.gl; let gen = null, c = null, out = null; const x = { look: l, seed: seed & 0x7fffffff, frame: 0, time: 0, full: true, tricks: tr };
    try {
      try { await turn(g0, signal); for (let i = 0; i < 8 && gl.getError(); i++); let src = cropped('dev:src', pic, l, mirror, Math.min(4096, g.maxSize), fullPx); if (tr) { const u = before({ ...x, full: true, held: h }, src); if (u !== src) { const lit = g.scratch('dev:lit', src.w, src.h); g.draw(COPY, lit, { t: u }); src = lit; } g.freeScratch('full:'); } gen = sideEngine(l.family).develop({ src, w: src.w, h: src.h, params: l.params, seed: seed & 0x7fffffff, frame: 0, time: 0, full: true }); }
      finally { if (own) pic.width = pic.height = 1; }
      let v = 0, took = 0, asked = 0;
      while (!out) {
        const ms = await turn(g0, signal), t0 = performance.now(); piece = true; mixed = !!fence;
        // The engine times itself from one piece to the next, so waiting for the live picture is added to what it may use.
        const s = gen.next(took ? ms * Math.max(1, (t0 - asked) / took) : ms); asked = t0; if (s.done) out = s.value; else if (s.value > v) v = Math.min(1, s.value);
        await settled(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), gl); piece = false; if (gone() || g !== g0) throw again('The phone switched its graphics off.');
        took = performance.now() - t0; if (onprogress) onprogress(v);
      }
      if (tr) { await turn(g0, signal); const u = after(x, out); if (u !== out) { const end = g.scratch('dev:end', u.w, u.h); g.draw(COPY, end, { t: u }); out = end; } g.freeScratch('full:'); }
      c = await lift(out, g0, signal); if (gl.getError() === gl.OUT_OF_MEMORY) { fullPx = 3e6; throw again('Ran out of graphics memory'); }
      return c;
    } catch (e) { if (c) c.width = c.height = 1; if (gl.isContextLost()) { lost = lost || g === g0; e.retry = true; } throw e; }
    finally { piece = false; try { gen && gen.return(); } catch {} if (g === g0 && !gone()) { if (out && out.free) out.free(); g.freeScratch('dev:'); } }
  }
  // Copies a finished photo out in tiles the size of the viewfinder, so the live picture never changes size or flickers.
  async function lift(t, g0, signal) {
    const c = document.createElement('canvas'), W = Math.max(512, Math.min(canvas.width, 1280)), H = Math.max(512, Math.min(canvas.height, 1280)); c.width = t.w; c.height = t.h; const x = c.getContext('2d'); if (!x) throw again('Ran out of picture memory');
    for (let y = 0; y < t.h; y += H) for (let q = 0; q < t.w; q += W) {
      await turn(g0, signal); const w = Math.min(W, t.w - q), h = Math.min(H, t.h - y), was = shown; if (canvas.width < w) canvas.width = w; if (canvas.height < h) canvas.height = h;
      g.draw(SHOW, null, { t, a: [q / t.w, y / t.h], b: [canvas.width / t.w, canvas.height / t.h] }); x.drawImage(canvas, 0, 0, w, h, q, y, w, h); if (was && g.gl.isTexture(was.tex)) show(was);
    }
    return c;
  }
  // The microscope draws on the viewfinder's canvas, which it covers. Hand the picture over once (it may be let go after);
  // later calls pass null. The answer must be copied before the next live picture. Null means: see scopeState().
  P.scopeState = () => { // 'load' needs the picture (again), 'busy' is still drawing, 'ok' is ready
    if (gone() || shooting) return 'busy'; if (!scope) return 'load'; if (scopeSync) { if (g.gl.getSyncParameter(scopeSync, g.gl.SYNC_STATUS) !== g.gl.SIGNALED) return 'busy'; g.gl.deleteSync(scopeSync); scopeSync = null; P.stats.scope = performance.now() - scopeAt; } return 'ok';
  };
  P.microscope = (source, o = {}) => {
    if (gone() || shooting) return null; const l = o.look;
    if (source) { const src = cropped('scope:src', source, l, false, Math.min(4096, g.maxSize), fullPx); scope = { f: l.family, job: { src, w: src.w, h: src.h, params: l.params, seed: (o.seed || 1) & 0x7fffffff, frame: 0, time: 0, full: true } }; }
    if (P.scopeState() !== 'ok') return null; const { x = .5, y = .5, zoom = 1, view = 'dye', layer = 'all', tilt = 0, w = 800, h = 800 } = o;
    const out = sideEngine(scope.f).microscope(scope.job, { ...o, x, y, zoom, view, layer, tilt, w, h }); show(out); scopeAt = performance.now(); scopeSync = g.gl.fenceSync(g.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); g.gl.flush();
    return { ...out, canvas, w: out.w, h: out.h, umPerPixel: out.umPerPixel, frame: [scope.job.w, scope.job.h] };
  };
  P.scopeEnd = () => { scope = null; scopeAt = -1e9; if (gone()) return; if (scopeSync) g.gl.deleteSync(scopeSync); scopeSync = null; g.freeScratch('scope:'); };
  return P;
};
