// Everything that touches the device: camera, photo picker, recorder, camera roll, saving, sounds.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });

const icErr = (code, msg, from) => Object.assign(new Error(msg), { code, cause: from });
const icWait = ms => new Promise(r => setTimeout(r, ms));
// Settles with the promise, or rejects with code 'timeout'.
const icWithin = (p, ms) => new Promise((ok, bad) => { const t = setTimeout(() => bad(icErr('timeout', 'Took too long')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); bad(e); }); });
const icDropCanvas = c => { if (c) c.width = c.height = 1; }; // iPhones count canvas memory until it is shrunk

// ---------- live camera ----------
IC.Camera = (() => {
  // 4:3 sizes, largest first. The last rung takes whatever the device gives.
  const SIZES = [[4032, 3024], [2560, 1920], [1920, 1440], [1280, 960], null];
  // A preview needs nowhere near 12 megapixels, and reading them every frame is what made it crawl.
  const LIVE = 2; // SIZES entry used while looking through the viewfinder
  const PHOTO_WORTH = 5e6; // below this many video pixels a separate still is worth the wait
  const video = document.createElement('video');
  video.muted = video.defaultMuted = video.playsInline = video.autoplay = true;
  video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  let stream = null, track = null, gen = 0, latest = Promise.resolve(), last = { facing: 'environment' }, facing = 'environment';
  let hopping = 0, lenses = [], torch = null, zoom = null, caps = {}, rung = 0, running = false, revived = 0, zoomBusy = null;
  const photoOff = new Set(), tuned = new Map(), misses = new Map(); // per device: still capture unusable; best size rung

  const C = {
    video, onchange: null, hiRes: false, start, stop, still, setTorch, setZoom,
    get running() { return running; }, get facing() { return facing; }, get mirror() { return facing === 'user'; },
    get lenses() { return lenses; }, get torch() { return torch; }, get zoom() { return zoom; },
  };
  const tell = () => { if (C.onchange) try { C.onchange(C); } catch (e) { console.error(e); } };
  const settings = t => (t && t.getSettings ? t.getSettings() : {}) || {};
  const kill = s => s && s.getTracks().forEach(t => { t.onended = t.onmute = t.onunmute = null; t.stop(); });

  // The element must be in the page or iOS may not decode frames; the UI can move it anywhere.
  function attach() {
    if (video.isConnected || !document.body) return;
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
    document.body.appendChild(video);
  }
  function release() {
    running = false; kill(stream); stream = track = null; torch = null; zoom = null; caps = {};
    if (video.srcObject) { video.pause(); video.srcObject = null; }
  }
  function stop() { gen++; latest = Promise.resolve(); release(); lenses = []; tell(); }

  // Two quick calls: the newest wins, and the older call settles together with it.
  function start(o = {}) {
    const my = ++gen; last = o.deviceId ? { deviceId: o.deviceId, facing: o.facing || 'environment' } : { facing: o.facing || facing };
    release(); facing = last.facing; attach();
    return latest = open(my, last);
  }
  async function open(my, want) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) throw icErr('unavailable', 'This page cannot use the live camera.');
    let err = null, id = want.deviceId, i = tuned.get(id || want.facing) || LIVE, again = true;
    while (i < SIZES.length) {
      let s = null;
      try {
        const z = SIZES[i], v = id ? { deviceId: { exact: id } } : { facingMode: { ideal: want.facing } };
        if (z) Object.assign(v, { width: { ideal: z[0] }, height: { ideal: z[1] }, frameRate: { ideal: 30 } });
        s = await md.getUserMedia({ audio: false, video: v });
        if (my !== gen) { kill(s); return latest; }
        const t = s.getVideoTracks()[0], f = settings(t).frameRate;
        if (f && f < 20 && i < SIZES.length - 1) { kill(s); i++; continue; }
        await show(s, my); if (my !== gen) { kill(s); return latest; }
        adopt(s, t, i, want); await listLenses(my); if (my !== gen) return latest;
        tell(); tune(my); return;
      } catch (e) {
        kill(s); if (my !== gen) return latest; if (video.srcObject === s) video.srcObject = null; err = e;
        if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break; // asking again would only nag
        if (e.name === 'NotFoundError') break;
        if (id && e.name === 'OverconstrainedError') { id = null; continue; } // stale lens id
        if (e.name === 'NotReadableError' && again) { again = false; await icWait(350); if (my !== gen) return latest; continue; } // last user of the camera may still be letting go
        i++;
      }
    }
    release(); lenses = []; tell(); const n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') throw icErr('denied', 'Camera access is not allowed here.', err);
    if (n === 'NotFoundError' || n === 'OverconstrainedError') throw icErr('none', 'No camera was found.', err);
    throw icErr('unavailable', 'The camera could not start. Another app may be using it.', err);
  }
  async function show(s, my) {
    video.srcObject = null; video.srcObject = s; play();
    const end = performance.now() + 5000;
    while (!(video.videoWidth && video.readyState >= 2)) { if (my !== gen) return; if (performance.now() > end) throw icErr('unavailable', 'The camera sent no picture.'); await icWait(30); }
  }
  // Autoplay can be refused (Low Power Mode, for one); the next tap then starts it.
  function play() {
    const p = video.play(); if (!p) return;
    p.catch(e => { if (e.name === 'NotAllowedError') for (const k of ['touchend', 'click']) addEventListener(k, () => { if (stream && video.paused) video.play().catch(() => {}); }, { once: true, capture: true }); });
  }
  function adopt(s, t, i, want) {
    stream = s; track = t; rung = i; running = true;
    const st = settings(t); facing = st.facingMode === 'user' || st.facingMode === 'environment' ? st.facingMode : want.facing;
    readCaps();
    t.onended = () => { if (t !== track) return; const o = last; release(); tell(); revive(o); };
    t.onmute = () => { if (t !== track) return; tell(); setTimeout(() => { if (t === track && t.muted && !document.hidden) revive(last); }, 2500); };
    t.onunmute = () => { if (t !== track) return; if (video.paused) play(); tell(); };
  }
  function readCaps() {
    try { caps = track.getCapabilities ? track.getCapabilities() || {} : {}; } catch { caps = {}; }
    const st = settings(track), z = caps.zoom, tc = Array.isArray(caps.torch) ? caps.torch.includes(true) : !!caps.torch;
    torch = tc ? st.torch === true : null;
    zoom = z && z.max > z.min ? { min: z.min, max: z.max, value: st.zoom || Math.min(z.max, Math.max(z.min, 1)) } : null;
  }
  // Bring the camera back after iOS takes it away (call, other app). Gives up after a few tries.
  function revive(o) {
    if (document.hidden || revived >= 3) return; revived++; const my = gen;
    setTimeout(() => { if (my === gen) start(o).catch(() => {}); }, 400);
  }
  setInterval(() => { if (running) revived = Math.max(0, revived - 1); }, 30000);
  let wasOn = false;
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { wasOn = running; return; }
    if (!wasOn && !running) return; const my = gen, o = last; revived = 0; wasOn = false;
    if (!track || track.readyState === 'ended') return start(o).catch(() => {});
    if (video.paused) play();
    const t0 = video.currentTime; await icWait(1500); // iOS sometimes returns with a frozen picture
    if (my === gen && !document.hidden && (track.muted || video.currentTime === t0)) start(o).catch(() => {});
  });
  video.addEventListener('pause', () => setTimeout(() => { if (running && !document.hidden && video.paused && video.srcObject) play(); }, 100));
  video.addEventListener('resize', () => { if (running) tell(); });

  // iPhones name each rear lens. Only exact, known names become buttons; other languages and phones get none.
  async function listLenses(my) {
    let all = []; try { all = await icWithin(navigator.mediaDevices.enumerateDevices(), 1500); } catch {}
    if (my !== gen) return; lenses = []; if (facing !== 'environment') return;
    const KIND = [[/^back ultra wide camera$/i, '0.5'], [/^back camera$/i, '1'], [/^back telephoto camera$/i, 'tele']], now = settings(track).deviceId;
    const name = ((all.find(d => d.deviceId === now) || {}).label || track.label || '').trim(), out = [];
    // The combined cameras are taken to show the main lens until zoomed.
    const joined = /^back (triple|dual|dual wide) camera$/i.test(name) && (!zoom || Math.abs(zoom.value - 1) < .05);
    for (const [re, label] of KIND) { const d = all.find(d => d.kind === 'videoinput' && d.deviceId && re.test((d.label || '').trim())); if (d) out.push({ id: d.deviceId, label, active: d.deviceId === now || (joined && label === '1') }); }
    if (out.length > 1) lenses = out;
  }
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => { if (running) { const my = gen; await listLenses(my); if (my === gen) tell(); } });

  // Big frames can be too slow to keep up with. Try one size down, keep it only if it clearly helps.
  async function tune(my) {
    const key = last.deviceId || last.facing; if (!video.requestVideoFrameCallback || tuned.has(key)) return;
    const rate = async () => { let n = 0, on = true; const f = () => { n++; if (on) video.requestVideoFrameCallback(f); }; video.requestVideoFrameCallback(f); const t = performance.now(); await icWait(2000); on = false; return document.hidden || hopping || my !== gen ? null : n * 1000 / (performance.now() - t); };
    await icWait(1500); let r = await rate(); if (r === null) return;
    while (r < 25 && rung < 3) {
      const was = rung; if (!await resize(rung + 1) || my !== gen) break; await icWait(500);
      const q = await rate(); if (q === null) return; if (q < r * 1.15) { await resize(was); break; } r = q;
    }
    if (my === gen) { tuned.set(key, rung); tell(); }
  }
  const sized = i => { const z = SIZES[i]; return z ? { width: { ideal: z[0] }, height: { ideal: z[1] }, frameRate: { ideal: 30 } } : {}; };
  async function resize(i) { try { await track.applyConstraints(withExtras(sized(i))); rung = i; return true; } catch { return false; } }
  function withExtras(c, t = torch, z = zoom && zoom.value) { const a = {}; if (t) a.torch = true; if (z && zoom && z !== 1) a.zoom = z; return Object.keys(a).length ? { ...c, advanced: [a] } : c; }

  // Safari replaces every constraint on each call, so size is repeated; Chrome refuses the mix, so retry alone.
  async function extras(a) {
    if (!track) throw icErr('unavailable', 'The camera is off.');
    const t = track; try { await t.applyConstraints({ ...sized(rung), advanced: [a] }); } catch { await t.applyConstraints({ advanced: [a] }); }
  }
  async function setTorch(b) {
    if (torch === null) return false; b = !!b; const t = track, a = { torch: b }; if (zoom) a.zoom = zoom.value;
    await extras(a); if (t === track) { torch = b; tell(); } return b;
  }
  // Pinches arrive faster than the camera answers: one request at a time, always ending on the newest.
  async function setZoom(n) {
    if (!zoom || !isFinite(n)) return; zoom.value = Math.min(zoom.max, Math.max(zoom.min, +n));
    if (zoomBusy) return zoomBusy;
    zoomBusy = (async () => { let sent; try { while (zoom && sent !== zoom.value) { sent = zoom.value; const a = { zoom: sent }; if (torch !== null) a.torch = torch; await extras(a); } } finally { zoomBusy = null; } })();
    try { await zoomBusy; } catch (e) { if (track) readCaps(); throw e; } finally { tell(); }
  }

  // ----- still -----
  const paint = (src, w, h, max) => { const k = Math.min(1, Math.sqrt(max / (w * h))), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c; };
  // Same scene, same framing, same way up? Compares small grey copies.
  function sameView(a, b) {
    const ra = a.width / a.height, rb = b.width / b.height; if (Math.abs(ra / rb - 1) > .02) return false;
    const N = 24, g = [a, b].map(s => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const m = paint(s, s.width, s.height, 96 * 96); x.drawImage(m, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data, o = []; for (let i = 0; i < d.length; i += 4) o.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); const mean = o.reduce((p, v) => p + v) / o.length; return o.map(v => v - mean); });
    let ab = 0, aa = 0, bb = 0; for (let i = 0; i < g[0].length; i++) { ab += g[0][i] * g[1][i]; aa += g[0][i] ** 2; bb += g[1][i] ** 2; }
    if (aa / g[0].length < 9) return true; // blank wall: nothing to compare
    return ab / Math.sqrt(aa * bb + 1e-6) > .75;
  }
  async function still() {
    if (!running || !video.videoWidth) throw icErr('unavailable', 'The camera is not ready yet.');
    const frame = paint(video, video.videoWidth, video.videoHeight, 16e6), key = settings(track).deviceId || facing; // the moment of the tap
    if (frame.width * frame.height >= PHOTO_WORTH || typeof ImageCapture === 'undefined' || photoOff.has(key)) return C.hiRes ? hop(frame) : frame;
    let shot = null;
    try {
      const t = track; let late = false;
      const job = (async () => {
        const ic = new ImageCapture(t); if (!ic.takePhoto) throw icErr('unavailable', 'No still capture');
        const blob = await ic.takePhoto(); if (late) return null; const bm = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        if (late) { bm.close(); return null; } const c = paint(bm, bm.width, bm.height, 12e6); bm.close(); return c;
      })();
      try { shot = await icWithin(job, 1500); } finally { late = true; }
      if (shot && shot.width * shot.height > frame.width * frame.height * 1.2) { if (sameView(frame, shot)) { icDropCanvas(frame); return shot; } const n = (misses.get(key) || 0) + 1; misses.set(key, n); if (n > 1) photoOff.add(key); }
      else photoOff.add(key); // no sharper than the video
    } catch { photoOff.add(key); }
    icDropCanvas(shot); return C.hiRes ? hop(frame) : frame;
  }
  // Largest photo from a video-only browser: switch the stream up for one frame, then back. Takes a moment longer.
  async function hop(frame) {
    if (rung === 0 || frame.width * frame.height >= PHOTO_WORTH) return frame; const was = rung, t = track, px = video.videoWidth * video.videoHeight; let big = null; hopping++;
    try { if (await resize(0)) { const end = performance.now() + 1200; while (performance.now() < end && t === track && video.videoWidth * video.videoHeight < px * 1.2) await icWait(40);
      if (t === track && video.videoWidth * video.videoHeight >= px * 1.2) { await icWait(120); big = paint(video, video.videoWidth, video.videoHeight, 12e6); } if (t === track && !await resize(was) && t === track) start(last).catch(() => {}); } } finally { hopping--; } // never leave the viewfinder on the full-size stream
    if (big && sameView(frame, big)) { icDropCanvas(frame); return big; } icDropCanvas(big); return frame;
  }
  return C;
})();

// ---------- the phone's own camera, and its photo library ----------
{
  let input = null, pending = null;
  const settle = v => { const p = pending; pending = null; if (p) v instanceof Error ? p.bad(v) : p.ok(v); };
  function field() {
    if (input) return input; input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.tabIndex = -1; input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'; document.body.appendChild(input);
    input.addEventListener('change', async () => { const p = pending, f = input.files && input.files[0]; if (!p) return; if (!f) return settle(null); p.got = true; let r; try { r = await decode(f); } catch (e) { r = e; } if (p === pending) settle(r); });
    input.addEventListener('cancel', () => { if (pending && !pending.got) settle(null); });
    // Older browsers have no cancel event: back on the page for a while with no file means cancelled.
    if (!('oncancel' in input)) addEventListener('focus', () => { const p = pending; if (p) setTimeout(() => { if (p === pending && !p.got && !input.files.length) settle(null); }, 4000); });
    return input;
  }
  async function decode(file) {
    if (!file.size) throw icErr('decode', 'That picture is empty. If it is still in the cloud, open it in Photos first.');
    const url = URL.createObjectURL(file), img = new Image(); let src = null, w = 0, h = 0;
    try {
      try { await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error('image')); img.src = url; }); src = img; w = img.naturalWidth; h = img.naturalHeight; }
      catch { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; h = src.height; }
      if (!w || !h) throw new Error('no size');
      const k = Math.min(1, Math.sqrt(6e6 / (w * h))), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const x = c.getContext('2d'); if (!x) throw new Error('memory'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
    } catch (e) {
      const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
      throw icErr('decode', heic ? 'This browser cannot open HEIC pictures. Use a JPEG copy, or open iCamera on the phone.' : 'That file could not be opened as a picture.', e);
    } finally { if (src && src.close) src.close(); URL.revokeObjectURL(url); }
  }
  function ask(capture) {
    settle(null); const f = field(); f.value = ''; // cleared so the same file can be picked twice
    capture ? f.setAttribute('capture', capture) : f.removeAttribute('capture');
    return new Promise((ok, bad) => { pending = { ok, bad, got: false }; f.click(); });
  }
  IC.nativeShot = front => ask(front ? 'user' : 'environment');
  IC.pickPhoto = () => ask(null);
}

// ---------- video recorder ----------
IC.Recorder = (() => {
  const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  let on = null; // the recording in progress
  const R = {
    supported: typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream, start, stop, sound: false, reason: '',
    // Watching a video must be heard with the ring switch on silent; the app's own clicks must not be.
    // IC.Audio waits with the change while a microphone is open, because a change then cuts the microphone off.
    watching(yes) { IC.Audio.session(yes ? 'playback' : 'ambient'); },
    get recording() { return !!on; },
    // The sound going into the file right now, 0..1, and whether the microphone has gone quiet.
    level() { return on && on.voice ? on.voice.out() : 0; }, get silent() { return !!(on && on.voice && on.voice.silent); },
    setLook(look) { if (on && on.voice) on.voice.setLook(look); }, setSound(knobs) { if (on && on.voice) on.voice.set(knobs); },
  };
  // If a finished file turns out silent although the microphone was heard, the next one records the plain microphone.
  // 'plain', or 'unsure' when even the plain microphone read as silent and this check cannot be trusted. Forgotten after a month or a browser update, which may have cured it.
  const RAW = 'icamera-plain-sound', past = v => { try { if (v) localStorage.setItem(RAW, JSON.stringify([v, Date.now(), navigator.userAgent])); const [w, t, ua] = JSON.parse(localStorage.getItem(RAW) || '[]'); return w && ua === navigator.userAgent && Date.now() - t < 2.6e9 ? w : null; } catch { return null; } };
  // Plays the sound of the finished file in memory. true or false when it could be read, null when it could not.
  async function hear(blob, ms) {
    if (blob.size > 6e7 || ms > 90000 || past() === 'unsure') return null;
    try { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, b = await blob.arrayBuffer(), a = await icWithin(new Promise((ok, bad) => { const p = new O(1, 1, 8000).decodeAudioData(b, ok, bad); if (p) p.then(ok, bad); }), 3000); for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < d.length; i++) if (d[i] > 2e-5 || d[i] < -2e-5) return true; } return false; } catch { return null; }
  }
  // The brightness down the picture, a few times a second, for the buzz of looks where video leaks into sound.
  function eye(me) {
    const c = document.createElement('canvas'); c.width = 1; c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }); let slow = 0;
    const look = async () => { const v = me.voice; if (!v || !me.copy || document.hidden || !v.spec.media.some(m => m.type === 'bent' && m.buzz > .006)) return; try { const b = await createImageBitmap(me.copy, { resizeWidth: 1, resizeHeight: 16, resizeQuality: 'low' }), t = performance.now(); x.drawImage(b, 0, 0); b.close(); const d = x.getImageData(0, 0, 1, 16).data; if (performance.now() - t > 8 && ++slow > 2) clearInterval(me.eye); v.picture(Array.from({ length: 16 }, (_, i) => (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255)); } catch { clearInterval(me.eye); } };
    me.eye = setInterval(look, 350);
  }
  function build(stream) {
    const ok = t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } };
    for (const mimeType of TYPES.filter(ok)) try { return new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 14e6, audioBitsPerSecond: 128e3 }); } catch {}
    return new MediaRecorder(stream);
  }
  // Call it in the tap. Resolves once recording has begun. `sound` is false when there is no microphone, `reason` says why.
  // look: the sound follows it; sound: the knobs of IC.Audio (own, amount, machine, mic).
  async function start(canvas, { mic = false, look = null, sound = {} } = {}) {
    if (!R.supported) throw icErr('unavailable', 'This browser cannot record video.');
    if (on) throw icErr('busy', 'Already recording.');
    const me = on = { chunks: [], raf: 0, eye: 0, stream: null, voice: null, rec: null, t0: 0, t1: 0, err: null, dead: false }; R.sound = false; R.reason = '';
    const begun = (async () => {
      if (mic && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try { me.voice = await IC.Audio.open({ mic: true, look, knobs: sound, raw: past() === 'plain' }); if (!me.voice.ok) { R.reason = me.voice.reason || 'The microphone gave no sound.'; me.voice.close(); me.voice = null; } } catch (e) { R.reason = (e && e.message) || 'The microphone could not start.'; }
      }
      if (me.dead) throw icErr('empty', 'Recording was stopped before it began.');
      // Encoders do not survive a size change, and the preview changes size with the look and the load,
      // so a fixed, even-sized copy is recorded. Small rasters are enlarged so the encoder keeps their texture.
      const cw = canvas.width, ch = canvas.height, k = Math.min(1920, Math.max(1280, cw, ch)) / Math.max(cw, ch), c = me.copy = document.createElement('canvas');
      c.width = Math.round(cw * k / 2) * 2; c.height = Math.round(ch * k / 2) * 2; const x = c.getContext('2d', { alpha: false }); x.imageSmoothingQuality = 'high';
      const put = () => { const w = canvas.width, h = canvas.height, s = Math.min(c.width / w, c.height / h), dw = w * s, dh = h * s; if (Math.abs(dw - c.width) > 2 || Math.abs(dh - c.height) > 2) { x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh); } else x.drawImage(canvas, 0, 0, c.width, c.height); };
      const loop = () => { me.raf = requestAnimationFrame(loop); put(); }; put();
      // All tracks go in before the recorder is made, picture first: a track added later ends the recording in Safari.
      const cs = c.captureStream(30), at = me.voice && me.voice.track; me.stream = new MediaStream(at ? [...cs.getVideoTracks(), at] : cs.getVideoTracks());
      const go = r => { r.ondataavailable = e => { if (e.data && e.data.size) me.chunks.push(e.data); }; r.onerror = e => { me.err = e.error || new Error('Recorder failed'); }; r.start(); me.rec = r; };
      try { go(build(me.stream)); } catch { go(new MediaRecorder(me.stream)); }
      me.t0 = performance.now(); me.rec.addEventListener('stop', () => { me.t1 = me.t1 || performance.now(); }); R.sound = !!at; loop(); if (at) eye(me);
    })();
    me.begun = begun;
    try { await begun; } catch (e) { clean(me); throw e.code ? e : icErr('unavailable', 'Recording could not start.', e); }
  }
  function clean(me) {
    cancelAnimationFrame(me.raf); clearInterval(me.eye); if (me.stream) me.stream.getVideoTracks().forEach(t => t.stop());
    if (me.voice) me.voice.close(); me.voice = null; icDropCanvas(me.copy); if (on === me) on = null;
  }
  async function stop() {
    const me = on; if (!me) throw icErr('empty', 'Nothing is being recorded.');
    if (me.ending) return me.ending;
    return me.ending = (async () => {
      if (!me.rec) { me.dead = true; clean(me); throw icErr('empty', 'Recording was stopped before it began.'); }
      const r = me.rec; me.t1 = me.t1 || performance.now();
      if (r.state !== 'inactive') { const done = new Promise(ok => r.addEventListener('stop', ok, { once: true })); try { r.stop(); await icWithin(done, 10000); } catch (e) { me.err = me.err || e; } }
      else await icWait(50); // it ended by itself: let the last piece arrive
      const type = (r.mimeType || (me.chunks[0] && me.chunks[0].type) || 'video/mp4').split(';')[0], blob = new Blob(me.chunks, { type }), v = me.voice, had = !!v, heard = had && v.heard > 1e-5, raw = had && v.raw; let reason = R.reason || (v && v.reason) || ''; clean(me);
      if (!blob.size) throw icErr('empty', 'The recording came out empty. Hold it a little longer.', me.err);
      const ms = Math.round(me.t1 - me.t0), file = had ? await hear(blob, ms) : false; const silent = !had || file === false || (!raw && !heard); // machine noise alone does not count as sound
      if (had && file === false && (heard || raw)) { past(raw ? 'unsure' : 'plain'); reason = raw ? 'The phone recorded silence.' : 'The phone recorded silence. The next video uses the plain microphone.'; } else if (silent && !reason) reason = had ? 'The microphone sent only silence.' : 'Recorded without the microphone.';
      return { blob, type, ms, sound: had, silent, plain: raw, reason: silent || raw ? reason : '' };
    })();
  }
  return R;
})();

// ---------- camera roll ----------
IC.Roll = (() => {
  const KEEP = 80, mem = new Map(); let db = null, opening = null, lastId = 0, asked = false;
  const R = { add, list, get, update, remove, stored: id => !mem.has(+id), get persistent() { return !!db && !mem.size; } }; // stored(id) is false for a picture that found no room and lives only until the page closes
  // Safari can leave an open request hanging for ever. Carry on in memory, and use the disk if it wakes up.
  function open() {
    if (db) return Promise.resolve(db); if (opening) return opening;
    const real = new Promise((ok, bad) => {
      const q = indexedDB.open('icamera-roll', 1); // throws where storage is blocked
      q.onupgradeneeded = () => { q.result.createObjectStore('meta', { keyPath: 'id' }); q.result.createObjectStore('data', { keyPath: 'id' }); };
      q.onerror = () => bad(q.error); q.onblocked = () => {};
      q.onsuccess = () => { db = q.result; db.onversionchange = () => { db && db.close(); db = null; opening = null; }; db.onclose = () => { db = null; opening = null; }; ok(db); };
    });
    opening = icWithin(real, 2500); opening.catch(e => { if (e.code !== 'timeout') setTimeout(() => { opening = null; }, 5000); });
    real.catch(() => {}); return opening;
  }
  // Runs fn inside one transaction; nothing in it may await, or Safari closes the transaction.
  async function tx(mode, fn, again = true) {
    const d = await open();
    try {
      return await icWithin(new Promise((ok, bad) => {
        const t = d.transaction(['meta', 'data'], mode), box = {}; t.oncomplete = () => ok(box.v); t.onerror = () => bad(t.error || new Error('Storage failed')); t.onabort = () => bad(t.error || new Error('Storage stopped'));
        try { fn(t.objectStore('meta'), t.objectStore('data'), box); } catch (e) { try { t.abort(); } catch {} bad(e); }
      }), mode === 'readonly' ? 8000 : 30000);
    } catch (e) { // iOS drops the storage connection in the background; reconnect once
      if (again && e && (e.name === 'InvalidStateError' || e.name === 'UnknownError' || /connection/i.test(e.message || ''))) { try { d.close(); } catch {} if (db === d) { db = null; opening = null; } return tx(mode, fn, false); }
      throw e;
    }
  }
  const pack = async b => b instanceof Blob ? { buf: await b.arrayBuffer(), type: b.type } : b;
  const unpack = v => v && v.buf instanceof ArrayBuffer ? new Blob([v.buf], { type: v.type }) : v;
  const plain = v => { try { return v === undefined ? null : JSON.parse(JSON.stringify(v)); } catch { return null; } };
  // roll: {id, n, of}, a picture taken on a roll of film. Those are never cleared away to make room.
  // held: the first exposure of a double one; tricks: what was done to the light, so the photo can be developed again the same way.
  async function add({ blob, thumb = null, original = null, look = null, kind = 'photo', w = 0, h = 0, dev = null, tricks = null, held = null, roll = null }) {
    const id = lastId = Math.max(Date.now(), lastId + 1), meta = { id, time: id, kind, w, h, look: plain(look), type: blob.type, size: blob.size, ...(dev && { dev: plain(dev) }), ...(tricks && { tricks: plain(tricks) }), ...(roll && { roll: plain(roll) }) };
    if (!asked) { asked = true; try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch {} }
    const put = (t, b, o, f) => tx('readwrite', (m, d) => {
      m.put({ ...meta, thumb: t }); d.put({ id, blob: b, original: o, ...(f && { held: f }) });
      const n = m.count(); n.onsuccess = () => { if (n.result <= KEEP) return; const q = m.getAll(); q.onsuccess = () => { const loose = q.result.filter(x => !x.roll); for (const { id: k } of loose.slice(0, Math.max(0, loose.length - KEEP))) { m.delete(k); d.delete(k); } }; };
    });
    try { await put(thumb, blob, original, held); }
    catch (e) {
      try { if (!db) throw e; const [t, b, o, f] = await Promise.all([thumb, blob, original, held].map(pack)); await put(t, b, o, f); } // some private modes refuse Blobs
      catch { mem.set(id, { ...meta, thumb, blob, original, ...(held && { held }) }); const loose = [...mem.values()].filter(x => !x.roll); for (const x of loose.slice(0, Math.max(0, loose.length - 20))) mem.delete(x.id); } // full or blocked: keep it for this visit
    }
    return id;
  }
  async function list() {
    let rows = []; try { rows = await tx('readonly', (m, d, box) => { const q = m.getAll(); q.onsuccess = () => { box.v = q.result; }; }); } catch {}
    const out = rows.map(r => ({ ...r, thumb: unpack(r.thumb) })); for (const { blob, original, held, ...m } of mem.values()) out.push(m);
    let n = 0; return out.sort((a, b) => b.id - a.id).filter(x => x.roll || n++ < KEEP);
  }
  async function get(id) {
    id = +id; if (mem.has(id)) return { ...mem.get(id) };
    try { const [m, d] = await tx('readonly', (m, d, box) => { box.v = []; const a = m.get(id), b = d.get(id); a.onsuccess = () => { box.v[0] = a.result; }; b.onsuccess = () => { box.v[1] = b.result; }; }); return m && d ? { ...m, thumb: unpack(m.thumb), blob: unpack(d.blob), original: unpack(d.original), ...(d.held && { held: unpack(d.held) }) } : null; } catch { return null; }
  }
  // Swap in a better picture or a new note. Both halves change together or not at all; false when the entry is gone.
  async function update(id, { blob, thumb, ...rest }) {
    id = +id; const note = { ...plain(rest), ...(blob && { type: blob.type, size: blob.size }) };
    if (mem.has(id)) { mem.set(id, { ...mem.get(id), ...note, ...(blob && { blob }), ...(thumb && { thumb }) }); return true; }
    const put = (b, t) => tx('readwrite', (m, d, box) => { box.v = false; const q = m.get(id); q.onsuccess = () => { if (!q.result) return; m.put({ ...q.result, ...note, ...(t && { thumb: t }) }); box.v = true; if (b) { const r = d.get(id); r.onsuccess = () => { if (r.result) d.put({ ...r.result, blob: b }); }; } }; });
    try { return await put(blob, thumb); } catch (e) { if (!blob && !thumb) throw e; return put(blob && await pack(blob), thumb && await pack(thumb)); }
  }
  async function remove(id) { id = +id; if (mem.delete(id)) return; await tx('readwrite', (m, d) => { m.delete(id); d.delete(id); }); }
  return R;
})();

// ---------- saving ----------
IC.save = (() => {
  // Some hosts frame the page and offer their own download call, which may take a minute to say no.
  // Ask early in the background so a tap never waits for it.
  let host = null; const framed = () => !!(window.claude && typeof window.claude.use === 'function');
  const look = () => { if (host || !framed()) return; host = { api: null }; Promise.resolve().then(() => window.claude.use('downloads')).then(d => { host.api = d || null; }, () => {}); };
  look(); addEventListener('load', look);
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
  return async (blob, name = 'iCamera') => {
    const type = (blob.type || 'image/jpeg').split(';')[0]; if (!/\.[a-z0-9]{2,4}$/i.test(name)) name += '.' + (EXT[type] || 'bin');
    look();
    if (framed()) {
      if (!host.api) return 'hold';
      try { await host.api.save({ filename: name, data: blob }); return 'saved'; } catch (e) { return /abort|declin|cancel|denied|reject/i.test(`${e && e.name} ${e && e.code} ${e && e.message}`) ? 'cancelled' : 'hold'; }
    }
    // The share sheet is how a page reaches Photos on a phone. With a mouse, a plain download is what people expect.
    if (navigator.canShare && navigator.share && matchMedia('(any-pointer:coarse)').matches) {
      let file = null; try { file = new File([blob], name, { type }); if (!navigator.canShare({ files: [file] })) file = null; } catch { file = null; }
      if (file) try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a);
    try { a.click(); } catch { return 'hold'; } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    return window.top !== window ? 'hold' : 'saved'; // a frame may silently refuse
  };
})();

// Several pictures at once, [{blob, name}]. Call it in a tap with everything ready. One share sheet on a phone, single downloads elsewhere.
IC.saveMany = async list => {
  const files = list.map(({ blob, name }) => new File([blob], name + (/png/.test(blob.type) ? '.png' : '.jpg'), { type: blob.type || 'image/jpeg' }));
  if (navigator.canShare && navigator.share && matchMedia('(any-pointer:coarse)').matches && !(window.claude && typeof window.claude.use === 'function')) try { if (navigator.canShare({ files })) { await navigator.share({ files }); return 'shared'; } } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  let r = 'saved'; for (const x of list) { r = await IC.save(x.blob, x.name); if (r === 'hold' || r === 'cancelled') return r; await icWait(250); } return r;
};

// ---------- sounds ----------
// Struck parts are modelled as a few ringing modes plus a burst of contact noise; motors as commutator hum,
// gear mesh and pawl ticks. Built once, then played from memory.
IC.Sound = (() => {
  const S = { enabled: true, play, render, ready: n => { if (ctx) takes(n); } } /* ready: made ahead, for the two that belong to rolls of film */, bank = new Map(); let ctx = null, out = null;
  const GAIN = { shutter: .75, click: .5, dial: .4, motor: .4, eject: .6, wind: .5, rewind: .45 };
  const RECIPE = {
    // Leaf shutter: release, blades open, blades close and bounce.
    shutter(k) {
      k.len(.16); k.hit(.002, .3, [[210, .012, .8], [1180, .006, .5]], [1500, 6000, .0025, .5]);
      k.hit(.011, .75, [[2380, .0045, .5], [3910, .003, .45], [6150, .002, .3], [640, .009, .4]], [2500, 11000, .003, 1]);
      k.air(.012, .017, 3500, 10000, .1);
      k.hit(.031, 1, [[1990, .006, .5], [3440, .004, .5], [5480, .0025, .3], [470, .014, .6], [175, .018, .5]], [1800, 9500, .004, 1.1]);
      k.hit(.041, .3, [[2650, .003, .5], [4300, .002, .4]], [3000, 10000, .002, .8]); k.hit(.058, .1, [[2650, .003, .5], [900, .006, .4]], [2500, 8000, .002, .6]);
    },
    // Detented wheel: the ball climbs, then snaps into the next notch.
    dial(k) {
      k.len(.07); k.hit(.001, .22, [[3600, .002, .4], [1900, .003, .3]], [2500, 9000, .0015, .7]);
      k.hit(.008, 1, [[1480, .007, .5], [3130, .0045, .5], [5260, .0025, .3], [340, .010, .5]], [2000, 9000, .0018, .9]); k.hit(.0135, .18, [[3300, .003, .5]], [3000, 9000, .0012, .6]);
    },
    // Chunky plastic key: a hollow bottom-out, then a lighter return.
    click(k) {
      k.len(.13); k.hit(.001, .9, [[265, .013, .9], [830, .008, .6], [1720, .005, .4], [2950, .003, .2]], [700, 5200, .004, .8]);
      k.hit(.007, .3, [[1250, .005, .5], [2500, .003, .4]], [1500, 7000, .002, .6]); k.hit(.068, .34, [[410, .009, .6], [1330, .006, .6], [3100, .003, .3]], [1200, 6500, .0025, .7]);
    },
    motor(k) {
      k.len(.86); k.hit(.004, .5, [[240, .012, .7], [1100, .006, .5]], [900, 6000, .003, .7]);
      k.motor(.015, .70, 205, 13.3, .3, .031); k.hit(.725, .75, [[205, .016, .8], [760, .010, .6], [1650, .006, .5], [2900, .003, .3]], [800, 7000, .004, .9]); k.hit(.742, .22, [[1500, .006, .5]], [1500, 7000, .002, .6]);
    },
    // Tape door: latch, spring, damped carriage, then the lid lands and rattles.
    eject(k) {
      k.len(.86); k.hit(.003, .9, [[330, .012, .8], [1040, .009, .6], [2210, .005, .5], [3800, .003, .3]], [900, 8000, .004, 1]);
      k.hit(.018, .35, [[1460, .02, .4], [2930, .014, .3], [4420, .009, .2]], [2000, 8000, .002, .4]);
      k.motor(.07, .50, 150, 17.7, .2, 0); k.air(.08, .5, 900, 4200, .07);
      k.hit(.60, 1, [[155, .026, 1], [390, .018, .7], [870, .010, .5], [1910, .005, .3]], [400, 5000, .006, .9]); k.hit(.632, .3, [[520, .010, .6], [1700, .005, .5]], [1200, 6000, .003, .6]); k.hit(.655, .13, [[560, .010, .6], [2100, .004, .5]], [1500, 6000, .002, .6]);
    },
    // Film lever: a fast ratchet out, the frame stops against its catch, and the lever springs home.
    wind(k) {
      k.len(.62); k.air(.01, .34, 1800, 7000, .06); for (let i = 0; i < 13; i++) k.hit(.015 + .33 * (i / 13) ** .88, .34 + .02 * i, [[1350, .004, .5], [2900, .0028, .4], [420, .007, .3]], [1600, 8000, .0016, .7]);
      k.hit(.36, .9, [[290, .014, .8], [980, .008, .5], [2300, .004, .4]], [900, 6500, .003, .8]); k.air(.4, .12, 1200, 5000, .05); k.hit(.53, .55, [[360, .012, .8], [1240, .007, .5], [3300, .003, .3]], [1100, 7000, .0025, .8]);
    },
    // The whole roll going back into its can: a longer motor, then the end of the film slips off the spool.
    rewind(k) {
      k.len(1.9); k.hit(.004, .6, [[260, .012, .7], [1200, .006, .5]], [900, 6000, .003, .7]); k.motor(.02, 1.45, 262, 11.9, .27, 0); for (let i = 0; i < 9; i++) k.hit(1.5 + i * .024, .5 - i * .045, [[900, .004, .5], [2400, .003, .4]], [1500, 7000, .002, .9]);
      k.hit(1.74, .8, [[230, .018, .8], [820, .010, .6], [1900, .005, .4]], [700, 6000, .005, .8]);
    },
  };
  // One take of a sound as samples. Every take differs a little, like a real part.
  function render(name, sr, seed = 1) {
    let d = new Float32Array(1), s = (seed * 2654435761) >>> 0 || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }, wob = a => 1 + (rnd() - .5) * a;
    const band = (lo, hi) => { const a = Math.exp(-2 * Math.PI * lo / sr), b = 1 - Math.exp(-2 * Math.PI * Math.min(hi, sr * .45) / sr); let x1 = 0, h1 = 0, h2 = 0, y1 = 0, l1 = 0, l2 = 0, lv = 1; const f = x => { h1 = a * (h1 + x - x1); x1 = x; h2 = a * (h2 + h1 - y1); y1 = h1; l1 += b * (h2 - l1); l2 += b * (l1 - l2); return l2 * lv; }; let e = 0; for (let i = 0; i < 1500; i++) e += f(rnd() * 2 - 1) ** 2; lv = .4 / Math.sqrt(e / 1500 + 1e-9); return f; }; // filtered noise, evened to the same loudness
    const k = {
      len(t) { d = new Float32Array(Math.ceil(t * sr)); },
      hit(t, g, modes, [lo, hi, dec, amt]) {
        t += (rnd() - .5) * .04 * Math.min(t, .06); g *= wob(.12); const o = Math.round(t * sr);
        for (const [f0, tau, a] of modes) { const f = 2 * Math.PI * f0 * wob(.03) / sr, n = Math.min(d.length - o, Math.ceil(tau * 8 * sr)); for (let i = 0; i < n; i++) d[o + i] += g * a * .6 * (1 - Math.exp(-i / (sr * 1.2e-4))) * Math.exp(-i / (tau * sr)) * Math.sin(f * i); }
        const b = band(lo, hi), n = Math.min(d.length - o, Math.ceil(dec * 9 * sr)); for (let i = 0; i < n; i++) d[o + i] += g * amt * 1.3 * Math.exp(-i / (dec * sr)) * b(rnd() * 2 - 1);
      },
      air(t, dur, lo, hi, g) { const o = Math.round(t * sr), n = Math.min(d.length - o, Math.round(dur * sr)), b = band(lo, hi); for (let i = 0; i < n; i++) d[o + i] += g * 1.5 * Math.sin(Math.PI * i / n) * b(rnd() * 2 - 1); },
      // f0: commutator rate in Hz; teeth: gear mesh ratio; pawl: seconds between ratchet ticks, 0 for none.
      motor(t, dur, f0, teeth, g, pawl) {
        const o = Math.round(t * sr), n = Math.min(d.length - o, Math.round(dur * sr)), b = band(1200, 6500), body = band(250, 3200); let ph = 0, slow = 0, w = 0;
        for (let i = 0; i < n; i++) {
          const u = i / sr, up = 1 - Math.exp(-u / .045), down = Math.min(1, (n - i) / (sr * .05)); w += ((rnd() - .5) * .5 - w) * 40 / sr; slow += 2 * Math.PI * 23 * up / sr;
          const v = up * (.55 + .45 * down) * (1 - .06 * u / dur + w * .6 + .012 * Math.sin(slow)); ph += 2 * Math.PI * f0 * v / sr; const e = up * down, load = 1 + .3 * Math.sin(slow);
          const hum = Math.sin(ph) * .35 + Math.sin(2 * ph + .4) * .4 + Math.sin(3 * ph + 1.1) * .22 + Math.sin(5 * ph) * .12 + Math.sin(7 * ph + 2) * .07, mesh = (Math.sin(ph * teeth) * .16 + Math.sin(ph * teeth * 2.01) * .06) * load;
          d[o + i] += g * e * (body(hum + (rnd() - .5) * .25) + mesh + b(rnd() * 2 - 1) * .3 * (.6 + .4 * Math.abs(Math.sin(ph))));
        }
        if (pawl) for (let u = .05; u < dur - .03; u += pawl * wob(.05)) k.hit(t + u, 1.7 * g, [[1750, .004, .5], [3300, .0025, .4]], [1800, 8000, .0015, .8]);
      },
    };
    RECIPE[name](k);
    // A little casing and hand: short, dull reflections. Then even out the level and fade the end.
    const dry = d.slice(); for (const [ms, a] of [[2.3, .16], [4.9, .1], [8.7, .06]]) { const o = Math.round(ms * sr / 1000); let y = 0; for (let i = o; i < d.length; i++) { y += .35 * (dry[i - o] - y); d[i] += a * y; } }
    let pk = 1e-6; for (const v of d) pk = Math.max(pk, Math.abs(v)); const fade = Math.min(d.length, Math.round(.012 * sr)); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(1.3 * d[i] / pk) / Math.tanh(1.3) * Math.min(1, (d.length - 1 - i) / fade); return d;
  }
  function wake() {
    try {
      if (!ctx) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        IC.Audio.session('ambient'); // mix with music, obey the silent switch
        ctx = new A({ latencyHint: 'interactive' }); out = ctx.createGain(); out.connect(ctx.destination);
        const q = Object.keys(RECIPE).filter(n => !/wind/.test(n)), next = () => { const n = q.shift(); if (n) { takes(n); setTimeout(next, 30); } }; setTimeout(next, 30);
      }
      if (ctx.state !== 'running') return ctx.resume();
    } catch {}
  }
  function takes(n) {
    let t = bank.get(n); if (t) return t;
    t = [1, 2, 3].map(s => { const d = render(n, ctx.sampleRate, s), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return b; }); t.i = 0; bank.set(n, t); return t;
  }
  function play(name) {
    if (!S.enabled || !RECIPE[name]) return;
    const p = wake(); if (!ctx) return;
    const go = () => { const t = takes(name), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = t[t.i++ % 3]; s.playbackRate.value = .98 + Math.random() * .04; g.gain.value = GAIN[name]; s.connect(g).connect(out); s.start(); };
    const t0 = performance.now(); // a sound that would come late is dropped
    try { if (ctx.state === 'running') go(); else if (p) p.then(() => { if (performance.now() - t0 < 200) go(); }, () => {}); } catch {}
  }
  for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (S.enabled && (!ctx || ctx.state !== 'running')) { const p = wake(); if (p) p.catch(() => {}); } }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; const p = document.hidden ? ctx.suspend() : ctx.resume(); if (p) p.catch(() => {}); });
  return S;
})();
