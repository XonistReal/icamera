// The sound of each look: microphone, machine and medium, in the order the sound met them.
// The arithmetic lives in `kernel`, one self-contained function that runs in an audio worklet while
// recording and as a plain loop in tests.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });

IC.Audio = (() => {
  // ---------- the arithmetic ----------
  function kernel(sr, seed = 1) {
    const T = 2 * Math.PI, NY = sr * .45; let s = (seed * 2654435761) >>> 0 || 1;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }, nz = () => rnd() * 2 - 1, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    // Knobs glide, so turning one never clicks.
    const K = { mic: 1, machine: 1 }, to = { mic: 1, machine: 1 }; let rows = new Float32Array(16).fill(.5), rowsTo = rows.slice();
    const often = sec => { const next = () => -Math.log(1 - rnd() * .999) * (typeof sec === 'function' ? sec() : sec) * sr; let n = next(); return () => { if (n-- > 0) return false; n = next(); return true; }; }; // about once every `sec` seconds, at random
    const ease = ms => 1 - Math.exp(-1000 / (ms * sr));

    // Second order filter: lp, hp, bp or peak (g in dB).
    function bq(type, f, q = .7071, g = 0) {
      const w = T * Math.min(f, NY) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (g / 40); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al, x1 = 0, x2 = 0;
      if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -1 - c; b0 = b2 = -b1 / 2; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else { b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
      return x => { const y = b0 * x + x1; x1 = b1 * x - a1 * y + x2 + 1e-20; x2 = b2 * x - a2 * y; return y; };
    }
    const seq = (...f) => { const n = f.length; return x => { for (let i = 0; i < n; i++) x = f[i](x); return x; }; };
    const lp4 = f => seq(bq('lp', f, .541), bq('lp', f, 1.307)), hp4 = f => seq(bq('hp', f, .541), bq('hp', f, 1.307)), band = (lo, hi) => seq(bq('hp', lo), bq('lp', hi));
    const lag = f => { const k = 1 - Math.exp(-T * f / sr); let y = 0; return x => y += k * (x - y); };
    // Slow random drift, roughly -1..1.
    const drift = hz => { const f = lag(hz), g = lag(hz * 2), k = 1.1 * Math.sqrt(sr / hz) * .56; return () => g(f(nz())) * k; };

    // A line with a moving reading point: tape passing a head at a speed that is never quite steady.
    function line(ms) {
      const n = 2 ** Math.ceil(Math.log2(ms * sr / 1000 + 8)), b = new Float32Array(n), m = n - 1; let w = 0;
      return (x, d) => {
        b[w & m] = x; const p = w - clamp(d, 2, n - 4), i = Math.floor(p), f = p - i, a = b[(i - 1) & m], c = b[i & m], e = b[(i + 1) & m], g = b[(i + 2) & m]; w++;
        const c1 = .5 * (e - a), c2 = a - 2.5 * c + 2 * e - .5 * g, c3 = .5 * (g - a) + 1.5 * (c - e); return ((c3 * f + c2) * f + c1) * f + c;
      };
    }
    // Speed errors as delay: a deviation e at f Hz is a delay swing of e / (2 pi f). list: [[deviation, Hz], ...]
    function wander(list, scrape) {
      const o = (list || []).map(([e, hz]) => ({ a: e / (T * hz) * sr, hz, p: rnd() * T, d: drift(hz * .7), k: 1 })), mid = o.reduce((v, x) => v + x.a * 1.7, 0) + 6 + (scrape || 0) * 4;
      const sc = band(28, 90), sa = (scrape || 0) * 1.7; let n = 0;
      return () => { let d = mid; for (const x of o) { x.p += T * x.hz / sr * (1 + .25 * x.d()); d += x.a * (Math.sin(x.p) + .3 * Math.sin(2 * x.p + 1)); } if (sa) d += clamp(sc(nz()) * 22, -1, 1) * sa; n++; return d; };
    }
    // Struck metal and plastic: ringing modes [Hz, decay seconds, level] and a puff of contact noise.
    function struck(modes, lo, hi, dec) {
      const m = modes.map(([f, t, a]) => { const r = Math.exp(-1 / (t * sr)), w = T * f / sr; return { c: 2 * r * Math.cos(w), r2: r * r, a: a * Math.sin(w), y1: 0, y2: 0 }; }), b = band(lo, hi), k = Math.exp(-1 / (dec * sr)); let e = 0, hit = 0;
      return { fire(v) { hit += v; e = Math.max(e, v); }, step() { let y = 0; for (const o of m) { const v = o.c * o.y1 - o.r2 * o.y2 + hit * o.a + 1e-20; o.y2 = o.y1; o.y1 = v; y += v; } hit = 0; e *= k; return y + b(nz()) * e * 2.2; } };
    }

    // ----- machines you can hear in the room -----
    // Projector: claw, shutter blades, film slap, gears and motor, all locked to one wandering shaft.
    function projector(o) {
      const claw = struck([[310, .012, .5], [870, .007, .6], [1730, .004, .5], [2900, .003, .3]], 900, 5200, .0045), pin = struck([[540, .007, .5], [2300, .003, .5]], 1500, 7000, .002), air = seq(bq('lp', 1100), bq('hp', 120)), slap = band(1500, 6000), slow = drift(.35), box = seq(bq('hp', 110), bq('peak', 420, 1.1, 4), bq('lp', 5200));
      let p = 0, turn = 0, up = spinning ? 1 : .72, a = 1, was = 0; const k = 1 / (sr * .5), echo = line(24), e2 = line(40), marks = [[0, 1], [.21, .28], [.52, .5], [.71, .2]];
      return () => {
        up += (1 - up) * k; turn += T * 2 * o.fps / 16 / sr; if (turn > T) turn -= T;
        const v = up * (1 + o.hunt * slow() + (o.crank || 0) * Math.sin(turn)); was = p; p += o.fps * v / sr; const wrap = p >= 1; if (wrap) { p -= 1; a = 1 + .22 * nz(); }
        for (let i = 0; i < 4; i++) { const m = marks[i]; if (m[0] === 0 ? wrap : was < m[0] && p >= m[0]) (i & 1 ? pin : claw).fire(m[1] * a); }
        const blades = .6 + .4 * Math.cos(T * 3 * p), gear = Math.sin(T * 13 * p) * .035 + Math.sin(T * 26 * p + 1) * .02 + Math.sin(T * 5 * p) * .05, n = nz();
        const dry = claw.step() * .5 + pin.step() * .45 + air(n) * .5 * blades + slap(n) * .16 * Math.max(0, 1 - 4 * Math.abs(p - .3)) + gear * v;
        return box(dry + .24 * echo(dry, .0113 * sr) + .15 * e2(dry, .0291 * sr)) * o.amp;
      };
    }
    // Camcorder works close to its own microphone: spinning drum, capstan motor, gears.
    function works(o) {
      let p = 0, q = 0; const b = band(500, 3500), wob = drift(3), body = bq('peak', 1150, 2, 6);
      return () => { p += T * o.drum / sr; q += T * o.motor * (1 + .012 * wob()) / sr; if (p > T * 64) p -= T * 64; if (q > T * 64) q -= T * 64;
        const n = nz(); return body(Math.sin(p * 15) * .32 + Math.sin(p * 30 + 1) * .22 + Math.sin(p) * .3 + Math.sin(q) * .3 + Math.sin(q * 2 + .5) * .22 + Math.sin(q * 5.02) * .12 + b(n) * .5 * (.7 + .3 * Math.sin(p * 2))) * o.amp; };
    }
    // Focus motor of a small digital camera: short runs of a stepping motor.
    function focus(o) {
      const go = often(o.every); let left = 0, p = 0, f = 640, e = 0; const k = ease(12), b = bq('peak', 2100, 2, 8);
      return () => { if (left <= 0 && go()) { left = (.12 + .35 * rnd()) * sr; f = rnd() < .5 ? 520 : 690; } left--; e += ((left > 0 ? 1 : 0) - e) * k; if (e < 1e-4) return 0; p += f / sr; if (p >= 1) p -= 1; return b((p < .5 ? .5 : -.5) * .3 + Math.sin(T * 3 * p) * .35 + nz() * .1) * e * o.amp; };
    }
    // Fingers on the case: soft thumps and rubbing.
    function hands(o) {
      const go = often(o.every), low = seq(bq('lp', 170), bq('hp', 45)), rub = band(350, 2600); let e = 0, r = 0, kick = 0; const k = Math.exp(-1 / (.05 * sr)), kr = Math.exp(-1 / (.16 * sr)), in1 = ease(9); let r1 = 0;
      return () => { if (go()) { kick = .4 + .6 * rnd(); if (rnd() < .6) r = .5 * rnd(); } e = e * k + kick * .03; kick *= .97; r *= kr; r1 += (r - r1) * in1; const n = nz(); return (low(n) * e * 9 + rub(n) * r1 * .5) * o.amp; };
    }
    // Power line leaking into the wiring; `sharp` adds the harsher upper part of a bad earth.
    function mains(hz, amp, sharp) { let p = 0; return () => { p += T * hz / sr; if (p > T) p -= T; return amp * (Math.sin(p) * .75 + Math.sin(2 * p + .7) * .5 + Math.sin(3 * p + .2) * .32 + sharp * (Math.sin(5 * p) * .3 + Math.sin(7 * p + 1) * .24 + Math.sin(11 * p) * .16)); }; }
    // Video leaking into sound: a blanking pulse every field, and between them the brightness down the picture.
    function fieldBuzz(hz, amp, pic, o = {}) {
      let p = rnd(), y = 0, w = 0; const h = bq('hp', 180), l = bq('lp', 6500), d = drift(1.1);
      return () => { p += hz * (1 + (o.hold || 0) * (.35 + .5 * d())) / sr; if (p >= 1) { p -= 1; w = 1; } w *= .9985; const u = p * 16, i = u | 0, f = u - i, a = rows[i & 15], b = rows[(i + 1) & 15];
        y = (p < .035 ? -1 : 0) * .8 + (p < .012 ? .7 : 0) + pic * (1.6 * (a + (b - a) * (f > .8 ? (f - .8) * 5 : 0) - .4) + .25 * w * nz()); return l(h(y)) * amp; };
    }

    // ----- camera or recorder front end -----
    function front(c) {
      const eq = seq(bq('hp', c.lo), bq('lp', c.hi), ...(c.res || []).map(r => bq('peak', r[0], r[1], r[2]))), add = [], m = c;
      if (m.works && m.works.amp) add.push(works(m.works)); if (m.focus && m.focus.amp) add.push(focus(m.focus)); if (m.hands && m.hands.amp) add.push(hands(m.hands)); if (m.hum) add.push(mains(m.mains || 60, m.hum, .3));
      // Automatic gain: drops at once, creeps back over seconds, and brings the room and the motor up with it.
      const max = 10 ** ((c.max || 0) / 20), down = ease(4), upk = (c.max || 0) / 20 * Math.LN10 / ((c.rel || 2) * sr), hold = Math.exp(-1 / (.12 * sr)); let g = Math.min(max, 2.5), e = 0;
      return { get g() { return g; }, set g(v) { g = clamp(v, .05, max); }, step(x) {
        x *= K.mic; let n = 0; for (let i = 0; i < add.length; i++) n += add[i](); x = eq(x + n * K.machine) + nz() * (c.hiss || 0); if (!c.max) return x;
        const a = Math.abs(x); e = a > e ? a : e * hold; const want = Math.min(max, .22 / (e + 1e-6)); if (want < g) g += (want - g) * down; else g = Math.min(want, g * (1 + upk)); return x * g; } };
    }

    // ----- magnetic tape: a slow edge track, or sound carried on FM by the picture heads -----
    function tape(t) {
      const cut = t.fm ? seq(bq('hp', t.lo), lp4(t.hi)) : seq(bq('hp', t.lo), bq('hp', t.lo * .6, .6), lp4(t.hi)), hissBand = seq(bq('hp', 60), bq('peak', Math.min(7000, t.hi), .6, 5), bq('lp', Math.min(16000, t.hi * 1.7))), ln = line(80), wow = wander(t.wow, t.scrape), dark = lag(Math.max(700, t.hi * .22)), wob = drift(1.7);
      const buzz = t.buzz ? fieldBuzz(t.field, t.buzz, .12) : null, hum = t.hum ? mains(t.mains, t.hum, .15) : null, lf = lag(1800), ke = .9, kb = 1 - Math.exp(-T * 1800 / sr), z = 1 - kb, sat = 1 + (t.sat || 0) * 5; let u1 = 0, d1 = 0;
      const drop = t.drop ? often(.09 + 1.5 * (1 - Math.min(1, t.drop)) ** 2) : null, chew = t.chew || 0; let hole = 0, deep = 1, lev = 1, snow = 0, env = 0, tick = 0, fp = 0, fl = 0, cp = 0; const ek = ease(18), dk = ease(t.fm ? .4 : 1.6), sw = seq(bq('hp', 300), bq('lp', 7000));
      return x => {
        // Recording: highs are lifted before the tape and lowered after it, so loud highs crush first.
        let v = x + ke * (x - lf(x)); v = Math.tanh(v * sat) / sat; const u = v; v = (u - z * u1 + (1 + ke) * z * d1) / (1 + ke - ke * kb); u1 = u; d1 = v;
        v = ln(cut(v), wow()); env += (Math.abs(v) - env) * ek;
        if (drop && hole <= 0 && drop()) { hole = (t.fm ? .002 + .012 * rnd() : .012 + .07 * rnd() * rnd()) * sr; deep = t.fm ? .05 : 1 - (.35 + .6 * rnd()) * Math.min(1, .45 + t.drop); if (t.fm) snow = 1; }
        let want = 1; if (hole > 0) { hole--; want = deep; } if (chew) { cp += .55 / sr; if (cp >= 1) cp -= 1; const c = Math.max(0, 1 - Math.abs(cp - .5) * 9); want *= 1 - chew * .8 * c; } lev += (want - lev) * dk;
        const dull = clamp((t.dull || 0) * (.65 + .6 * wob()) + (1 - lev) * .8, 0, 1), lo = dark(v); v = (v + (lo - v) * dull) * lev;
        if (t.fm) { // The compander lets the noise breathe with the sound; the heads change over twice a turn.
          snow *= .9965; v += hissBand(nz()) * t.hiss * (.35 + 7 * env) + sw(nz()) * snow * .05 * (t.drop || 0); fp += t.field / sr; if (fp >= 1) { fp -= 1; fl = 1 - .4 * rnd(); tick = -fl; } fl *= .93; tick += (0 - tick) * .02; v += sw(fl + tick * .4) * (t.sw || 0);
        } else v += hissBand(nz()) * t.hiss * (chew ? 1 + chew * (1 - lev) : 1);
        if (buzz) v += buzz() * K.machine; if (hum) v += hum() * K.machine; return v;
      };
    }

    // ----- the striped or wavy track along the edge of a film, read by a lamp and a photocell -----
    function optical(o) {
      const cut = seq(bq('hp', o.lo), lp4(o.hi)), hiss = seq(bq('hp', 90), bq('lp', o.hi * 1.15)), ln = line(80), wow = wander(o.wow, o.scrape), top = bq('hp', 2500), scratch = band(500, Math.min(9000, o.hi * 1.5)), thud = struck([[95, .03, 1], [210, .02, .7], [640, .006, .4]], 150, 2500, .008), tick = o.crackle ? often(1 / o.crackle) : null, pop = o.pops ? often(1 / o.pops) : null;
      let env = 0, c = 0, p = 0, gap = 1, hole = 0; const ek = ease(25), gk = ease(1.2), holes = lag(900);
      return x => {
        // Developed silver spreads past the edge of the wave, which bends loud highs one way.
        let h = top(x), v = x + (o.spread || 0) * 5 * h * h; v = cut(Math.tanh(v * 1.4) / 1.4); v = ln(v, wow()); env += (Math.abs(v) - env) * ek;
        if (tick && tick()) c += nz() * (rnd() < .06 ? 1 : .32 * rnd()); if (pop && pop()) { thud.fire(.55); hole = .035 * sr; }
        gap += ((hole-- > 0 ? .25 : 1) - gap) * gk; v = v * gap + scratch(c) * (o.dirt || 0); c *= .55;
        v += hiss(nz()) * o.noise * (.45 + 3 * env) + thud.step() * .12 * (pop ? 1 : 0); // clear film lets more light and more grain through
        if (o.perf) { p += o.perf / sr; if (p >= 1) p -= 1; const e = (p < .5 ? 1 : -1) * .5 + Math.sin(T * p); v += holes(e) * (o.sprocket || 0) * K.machine; v *= 1 + (o.sprocket || 0) * 2 * Math.sin(T * p); }
        return v;
      };
    }

    // ----- numbers instead of waves -----
    const STEP = []; for (let i = 0, v = 7; i < 89; i++) { STEP.push(Math.min(32767, v)); v = Math.floor(v * 1.1 + (i < 10 ? .5 : 0)) || v + 1; } const INC = [-1, -1, -1, -1, 2, 4, 6, 8];
    const adpcm = () => { let pre = 0, ix = 0; return v => { const st = STEP[ix], d = clamp(v, -1, 1) * 32767 - pre; let q = Math.min(7, Math.floor(Math.abs(d) / st * 4)); pre = clamp(pre + (d < 0 ? -1 : 1) * st * (q + .5) / 4, -32768, 32767); ix = clamp(ix + INC[q], 0, 88); return pre / 32768; }; };
    // Pocket telephone: every 20 ms the throat shape (8 numbers) and a thinned-out buzz (every third sample, 3 bits) are kept, the rest is thrown away.
    function phone(loss) {
      const N = 160, O = 8, x = new Float32Array(N), y = new Float32Array(N), r = new Float64Array(O + 1), a = new Float64Array(O + 1), tmp = new Float64Array(O + 1), e = new Float32Array(N), hx = new Float32Array(O), hy = new Float32Array(O); let n = 0, bad = 1, last = 0, vol = 1, was = 0;
      function frame() {
        for (let k = 0; k <= O; k++) { let v = 0; for (let i = k; i < N; i++) v += x[i] * x[i - k]; r[k] = v * (1 - .002 * k * k); } r[0] = r[0] * 1.015 + 1e-7; const loud = r[0];
        a.fill(0); a[0] = 1; let er = r[0]; for (let i = 1; i <= O; i++) { let k = r[i]; for (let j = 1; j < i; j++) k += a[j] * r[i - j]; k = clamp(Math.round(-k / er * 16) / 16, -.94, .94); tmp.set(a); for (let j = 1; j < i; j++) a[j] = tmp[j] + k * tmp[i - j]; a[i] = k; er *= 1 - k * k; } for (let j = 1, g = .975; j <= O; j++, g *= .975) a[j] *= g;
        for (let i = 0; i < N; i++) { let v = x[i]; for (let j = 1; j <= O; j++) v += a[j] * (i >= j ? x[i - j] : hx[O + i - j]); e[i] = v; } for (let i = 0; i < O; i++) hx[i] = x[N - O + i];
        const lost = rnd() < loss; bad = lost ? bad * .55 : 1;
        for (let b = 0; b < N; b += 40) { let g = 0, best = -1; for (let q = 0; q < 3; q++) { let v = 0; for (let i = q; i < 40; i += 3) v += e[b + i] * e[b + i]; if (v > best) { best = v; g = q; } } let mx = 1e-5; for (let i = g; i < 40; i += 3) mx = Math.max(mx, Math.abs(e[b + i])); mx = 2 ** (Math.round(Math.log2(mx) * 2) / 2); for (let i = 0; i < 40; i++) e[b + i] = i % 3 === g ? (2 * clamp(Math.floor((e[b + i] / mx + 1) * 4), 0, 7) - 7) / 7 * mx * 1.5 * bad : 0; }
        for (let i = 0; i < N; i++) { let v = e[i]; for (let j = 1; j <= O; j++) v -= a[j] * (i >= j ? y[i - j] : hy[O + i - j]); y[i] = clamp(v, -2, 2); } for (let i = 0; i < O; i++) hy[i] = y[N - O + i];
        // The set also sends how loud the frame was, in steps of 1.5 dB.
        let q = 1e-7; for (let i = 0; i < N; i++) q += y[i] * y[i]; const want = Math.min(4, 2 ** (Math.round(Math.log2(loud / q) * 2) / 4)) * bad; for (let i = 0; i < N; i++) { const f = Math.min(1, i / 40); y[i] *= vol + (want - vol) * f; } vol = want;
      }
      return v => { x[n] = v - .86 * was; was = v; const o = y[n]; if (++n >= N) { n = 0; frame(); } last = clamp(o + .86 * last, -1.5, 1.5); return last; };
    }
    // Converter, memory and clock. Address and data wires can be shorted, cut or crossed; the clock can be dragged.
    function digital(d) {
      const bits = clamp(d.bits || 16, 2, 16), q = 2 ** (bits - 1), aa = d.aa ? lp4(Math.min(NY, d.rate * .42)) : null, out = d.smooth ? lp4(Math.min(NY, d.rate * .45)) : null, enc = d.codec === 'adpcm' ? adpcm() : d.codec === 'phone' ? phone(d.loss || 0) : null, wires = d.wires || [], M = Math.max(2, Math.min(32768, d.mem || 2)), buf = new Float32Array(M), slow = drift(d.clockhz || .5);
      const low = d.cut ? hp4(d.cut) : null, fault = d.addr || null, stut = d.stutter ? often(() => 1 / d.stutter) : null; let ph = 1, held = 0, w = 0, fb = 0, lfo = 0, div = 0, prev = 0, hold = 0, len = 0, at = 0, base = 0, burst = 0, dc = 0;
      const wire = v => { let i = clamp(Math.round((v + 1) * q), 0, 2 * q - 1); for (const o of wires) { const A = 1 << o.a, B = 1 << o.b; if (o.op === 'short') { if (!(i & A) || !(i & B)) i &= ~(A | B); } else if (o.op === 'cut') i &= ~A; else if (o.op === 'jumper') i = i & A ? i | B : i & ~B; else if (o.op === 'invert') i = i & A ? i & ~B : i | B; else { const h = i & A; if (h && !prev) div ^= 1; prev = h; i = div ? i | B : i & ~B; } } return i / q - 1; };
      return x => {
        if (aa) x = aa(x); lfo += T * (d.clockhz || .5) / sr; if (lfo > T) lfo -= T; const drag = d.drag ? 2 ** (d.drag * (.6 * Math.sin(lfo) + .5 * clamp(slow(), -1.5, 1.5))) : 1; ph += d.rate * drag / sr; let g = 4;
        while (ph >= 1 && g--) { ph -= 1; let v = x * (d.gain || 1) + fb * (d.echo || 0) + nz() * (d.noise || 0); if (d.wrap) { v = v * .5 + .5; v = (v - Math.floor(v)) * 2 - 1; } else v = clamp(v, -1, 1);
          v = enc ? enc(v) : wires.length ? wire(v) : Math.round(v * q) / q;
          if (stut && len <= 0 && stut()) { at = Math.max(24, Math.round(d.rate * (.03 + .16 * rnd() * rnd()))); at = Math.min(at, M - 2); len = at * (3 + Math.floor(rnd() * 7)); base = (w - at + M) % M; hold = 0; }
          if (len > 0) { len--; const e = Math.min(1, hold / 12, (at - hold) / 12); held = buf[(base + hold) % M] * e; if (++hold >= at) hold = 0; } else {
            buf[w] = v; if (++w >= M) w = 0; let r = w; if (fault) { const k = fault.k; r = fault.op === 'stuck' ? r & ~k : fault.op === 'swap' ? r ^ k : fault.op === 'mirror' ? (r & ~(2 * k - 1)) | (2 * k - 1 - (r & (2 * k - 1))) : r & k ? (r & ~k) | (r & (k >> 1) ? k >> 1 : 0) : r; r %= M; }
            held = buf[r]; fb = Math.tanh(held); }
          if (d.burst && rnd() < d.burst * 4 / d.rate) burst = 1; if (burst > .01) { burst *= .985; held = held * (1 - burst) + (rnd() < .5 ? -.4 : .4) * burst; }
        }
        dc += (held - dc) * .0008; const y = out ? out(held - dc) : held - dc; return low ? low(y) : y;
      };
    }

    // ----- a paused or searching tape: the heads meet the same short stretch again, or race across it -----
    function grab(g) {
      const N = 2 ** 18, m = N - 1, b = new Float32Array(N), sn = band(700, 6000); let w = 0, a = 0, old = 0, f = 1, left = 0, start = 0, bar = 0; const X = 1 / (.004 * sr), field = Math.round(sr / g.field), hop = Math.round(sr * .16);
      const gap = g.mode === 'pause' ? id : lp4(NY / g.speed * .8), at = p => { const i = Math.floor(p), t = p - i; return b[i & m] * (1 - t) + b[(i + 1) & m] * t; }; let seg = 0, creep = 0;
      if (held.b) { b.set(held.b); w = held.w; if (g.mode === 'pause' && held.seg) { seg = held.seg; creep = held.creep; } } const need = g.mode === 'pause' ? 2 * field + 300 : hop * g.speed + 300; held = { b, w, seg, creep }; const me = held;
      return x => {
        b[w & m] = gap(x); me.w = ++w; me.seg = seg; me.creep = creep; if (w < need) return x * .8; // nothing on the drum yet
        if (left-- <= 0) { old = a; f = 0; if (g.mode === 'pause') { left = 2 * field; if (creep-- <= 0) { creep = 14 + Math.floor(rnd() * 30); seg = w - 2 * field - 200; } a = seg; } else { left = hop; const span = Math.min(N * .9, hop * g.speed); a = g.back ? w - 200 : w - span - 200; } }
        const r = g.mode === 'pause' ? 1 : g.back ? -g.speed : g.speed; a += r; old += r; f = Math.min(1, f + X); let y = at(a) * f + at(old) * (1 - f);
        bar += (g.mode === 'pause' ? 1.3 : 9.5) / sr; if (bar >= 1) bar -= 1; const c = Math.max(0, 1 - Math.abs(bar - .5) * 7); return y * (1 - .75 * c) * (g.mode === 'pause' ? .7 : .85) + sn(nz()) * c * .012;
      };
    }

    // ----- a board with wires where none belong -----
    function bent(o) {
      let p = 0, q = 0, lo = 0, bp = 0, env = 0, on = 1, gate = 1, dly = 0; const ln = line(900), bz = o.buzz ? fieldBuzz(o.field, 1, 1, o) : null, vary = drift(.6), wob = drift(.25), ek = ease(30), slip = o.loose ? often(() => .9 - .75 * o.loose) : null, back = often(.07), gk = ease(.7), ec = lp4(3800); let fb = 0;
      return x => {
        env += (Math.abs(x) - env) * ek; if (o.bias) x += o.bias * env;
        if (o.fold) { const g = 1 + 7 * o.fold; x = Math.sin(x * g) / Math.sqrt(g); } if (o.clip) { const g = 1 + 12 * o.clip; x = clamp(x * g, -.45, .45) / Math.sqrt(g); }
        if (o.ring) { p += T * o.ringhz * (1 + .5 * (o.sweep || 0) * vary()) / sr; if (p > T) p -= T; const c = Math.sin(p), k = o.square ? Math.tanh(c * 6) : c; x = x * (1 - o.ring) + x * k * o.ring * 1.3; }
        if (o.howl) { // The enhancer feeds itself: silent until poked, then it sings, held down by its own clipping.
          const f = 2 * Math.sin(Math.PI * Math.min(o.howlhz * (1 + .22 * vary() + 1.2 * env), sr / 7) / sr), damp = .05 - .062 * o.howl * Math.min(1, env * 14 + .15); lo += f * bp; const hi = x * .5 - lo - damp * 2 * bp; bp = Math.tanh((bp + f * hi) * .5) * 2; lo = clamp(lo, -2, 2); x = x * (1 - .35 * o.howl) + bp * .16 * o.howl; }
        if (o.echo) { const d = o.ms * (1 + .08 * wob()); dly += (d - dly) * .0004; const y = ln(x + fb, dly * sr / 1000); fb = Math.tanh(ec(y) * o.echo * 1.02); x += y * .7 * Math.min(1, o.echo * 1.3); }
        if (slip) { if (on && slip()) on = 0; else if (!on && back()) on = 1; gate += (on - gate) * gk; x *= gate; } if (bz) x += bz() * o.buzz * K.machine; return x;
      };
    }

    let spinning = false, held = {}; // a projector already up to speed, and the tape on the heads, live on when the settings change
    const hall = o => { const r = projector(o); return x => x + r() * K.machine; }; // a projector caught by the next machine's microphone
    const MAKE = { tape, optical, digital, grab, bent, hall }, id = x => x;
    function rig(sp) {
      const f = sp.cam ? front(sp.cam) : null, m = (sp.media || []).slice(0, 7).map(o => MAKE[o.type] ? MAKE[o.type](o) : id), r = sp.room && sp.room.amp ? projector(sp.room) : null, tr = sp.trim || 1, up = sp.gain || 1;
      return { f, sp, step(x) { x = f ? f.step(x) : x * K.mic; for (let i = 0; i < m.length; i++) x = m[i](x); x *= tr; if (r) x += r() * K.machine; x *= up; return x === x ? clamp(x, -4, 4) : 0; } };
    }

    // Two rigs run side by side while the look changes: the new one warms up unheard, then they cross over.
    let cur = rig({}), nxt = null, wait = null, warm = 0, mix = 0; const WARM = Math.round(.06 * sr), FADE = Math.round(.12 * sr), kk = ease(25), kr = ease(300);
    // Last stop before the file: long loudness, then peaks, looked at 2 ms ahead.
    const LA = Math.round(.002 * sr), la = new Float32Array(LA); let li = 0, pk = 0, lg = 1, pw = 0, dcx = 0, dcy = 0; const pr = Math.exp(-1 / (.08 * sr)), pa = ease(.5), pwk = ease(300), TOP = .8;
    function begin(sp) { spinning = !!(cur.sp.room || (cur.sp.media || []).some(m => m.type === 'hall')); nxt = rig(sp); warm = WARM; mix = 0; if (nxt.f && cur.f) nxt.f.g = cur.f.g; }
    let fresh = true;
    // Knobs of bent machines glide where they stand. Building the machine again would empty its echo and memory every time.
    const LIVE = { bent: 'fold clip ring ringhz sweep buzz hold howl howlhz echo ms loose bias', digital: 'rate drag clockhz echo burst gain noise stutter' }; for (const k in LIVE) LIVE[k] = LIVE[k].split(' '); let glide = [];
    function slide(sp) {
      const a = cur.sp, bare = s => JSON.stringify({ ...s, say: 0, media: (s.media || []).map(m => { const o = { ...m }; for (const k of LIVE[m.type] || []) if (k !== 'rate' || !(m.aa || m.smooth)) o[k] = /buzz|loose|stutter/.test(k) && o[k] ? 1 : 0; return o; }) }); if (!(sp.media || []).length || bare(a) !== bare(sp)) return false;
      glide = []; sp.media.forEach((m, i) => { for (const k of LIVE[m.type] || []) if (m[k] !== a.media[i][k]) glide.push([a.media[i], k, m[k]]); }); return true;
    }
    return {
      spec(sp) { if (fresh) { cur = rig(sp); fresh = false; } else if (nxt) wait = sp; else if (!slide(sp)) { glide = []; begin(sp); } },
      knobs(k) { for (const n in to) if (Number.isFinite(k[n])) to[n] = clamp(k[n], 0, 3); }, rows(r) { for (let i = 0; i < 16; i++) rowsTo[i] = clamp(+r[Math.floor(i * r.length / 16)] || 0, 0, 1); },
      run(l, r, out, n) {
        // A one-sided stereo microphone counts as mono, so half the level is not lost.
        let both = false; if (r) for (let i = 0; i < n; i += 7) if (r[i] !== 0) { both = true; break; } if (r && both) { let any = false; for (let i = 0; i < n; i += 7) if (l[i] !== 0) { any = true; break; } if (!any) { l = r; both = false; } }
        for (let i = 0; i < 16; i++) rows[i] += (rowsTo[i] - rows[i]) * .02; if (glide.length) glide = glide.filter(([o, k, to]) => { const d = to - o[k]; o[k] = Math.abs(d) <= Math.abs(to) * .002 + 1e-5 ? to : o[k] + d * .06; return o[k] !== to; });
        for (let i = 0; i < n; i++) {
          let x = l ? both ? (l[i] + r[i]) * .5 : l[i] : 0; if (x !== x) x = 0; K.mic += (to.mic - K.mic) * kk; K.machine += (to.machine - K.machine) * kk;
          let y = cur.step(x); if (nxt) { const z = nxt.step(x); if (warm > 0) warm--; else { mix += 1 / FADE; const a = Math.min(1, mix) * Math.PI / 2; y = y * Math.cos(a) + z * Math.sin(a); if (mix >= 1) { cur = nxt; nxt = null; if (wait) { const w = wait; wait = null; if (!slide(w)) begin(w); } } } }
          const h = y - dcx + .9985 * dcy; dcx = y; dcy = h; y = h; pw += (y * y - pw) * pwk; if (pw > .04) y *= .2 / Math.sqrt(pw);
          const a = Math.abs(y); pk = a > pk ? a : pk * pr; const w = pk > TOP ? TOP / pk : 1; lg += (w - lg) * (w < lg ? pa : kr * 20); const o = la[li] * lg; la[li] = y; if (++li >= LA) li = 0; out[i] = clamp(o, -.89, .89);
        }
      },
    };
  }

  // ---------- which machine a look means ----------
  const num = v => typeof v === 'number' && Number.isFinite(v), at = (a, b, t) => a + (b - a) * t, lim = (v, a, b) => Math.min(b, Math.max(a, v)), db = v => 10 ** (v / 20);
  // The setting of a look, or what its control starts at.
  function reader(family, params) { const c = {}; for (const x of (IC.engines[family] || {}).controls || []) c[x.key] = x.def; return (k, d = 0) => { const v = params && params[k] !== undefined ? params[k] : c[k] !== undefined ? c[k] : d; return typeof d === 'number' && num(+v) ? +v : v; }; }
  // Sound tracks of the tape formats. lo, hi: Hz at -3 dB; sn: dB below full recording; wf: speed error; cap: turns of the capstan each second.
  const DECK = {
    vhs: { lo: 80, hi: 10000, sn: 43, wf: .0016, cap: 3.6, cam: 1 }, vhsc: { lo: 100, hi: 9000, sn: 41, wf: .0026, cap: 3.6, cam: 1 }, svhs: { fm: 1, lo: 25, hi: 17000, sn: 66, wf: .0001, cap: 3.6, cam: 1 },
    video8: { fm: 1, lo: 35, hi: 13500, sn: 60, wf: .0002, cap: 2.6, cam: 1 }, hi8: { fm: 1, lo: 25, hi: 15500, sn: 65, wf: .0001, cap: 2.6, cam: 1 }, beta: { lo: 60, hi: 9000, sn: 42, wf: .0016, cap: 3, cam: .6 },
    umatic: { lo: 55, hi: 12000, sn: 47, wf: .0014, cap: 7, cam: 0 }, typec: { lo: 50, hi: 15000, sn: 56, wf: .0007, cap: 11, cam: 0 }, quad: { lo: 45, hi: 14000, sn: 53, wf: .0008, cap: 12, cam: 0 }, reel: { lo: 100, hi: 8000, sn: 38, wf: .0038, cap: 6, cam: .5 },
  };
  const NAME = { vhs: 'edge track of a video cassette', vhsc: 'edge track of a small camcorder cassette', svhs: 'hi-fi track under the picture', video8: 'FM sound of 8 mm tape', hi8: 'FM sound of high-band 8 mm tape', beta: 'edge track of a small cassette', umatic: 'edge track of wide cassette tape', typec: 'one inch studio tape', quad: 'two inch studio tape', reel: 'half-inch portable reel' };
  function deck(p, first) {
    const key = p('format', 'vhs'), D = DECK[key] || DECK.vhs, speed = p('tape'), field = p('std') ? 50 : 59.94, mainsHz = p('std') ? 50 : 60, media = [], say = []; let cam = null;
    if (first) {
      const small = D.cam && p('sensor') !== 1 && p('sensor') !== 2;
      cam = small ? { lo: 160, hi: 9500, res: [[950, 1.3, 3], [3300, 1.5, 5]], hiss: .0007, max: 26, rel: 2.2, works: { amp: .0021 * D.cam, drum: field / 2, motor: key === 'video8' || key === 'hi8' ? 268 : 224 }, hands: { amp: .005 + .002 * Math.min(6, p('motion')), every: 5 } }
        : { lo: 90, hi: 13000, res: [[4200, .9, 2]], hiss: .0004, max: 16, rel: 3.5, hum: .0004, mains: mainsHz }; say.push(small ? 'built-in microphone' : 'studio microphone');
    }
    if (speed === 4) { media.push({ type: 'digital', rate: 32000, bits: 12, aa: 1, smooth: 1, mem: 640, stutter: p('dropouts') > .05 ? p('dropouts') * 1.5 : 0, burst: p('dropouts') * .5 }); say.push('digital tape'); }
    else if (speed > 0) {
      const slow = speed - 1, tiny = p('lines', 480) <= 150, wear = lim(p('wear') + .5 * p('tracking') + .35 * p('crease'), 0, 1), jit = 1 + 1.6 * p('jitter') + 1.5 * wear, copies = Math.round(lim(p('gens', 1), 1, 5)), n = Math.min(3, copies), more = 1 + .22 * Math.max(0, copies - 3);
      const hi = (tiny ? 4200 : D.hi) * (D.fm ? 1 : [1, .68, .46][slow] || 1) * (1 - .4 * wear), hiss = db(-9 - D.sn + (D.fm ? 0 : [0, 3, 6][slow] || 0) + 20 * Math.log10(.5 + 1.1 * p('tapenoise') + wear * .7)) * more * 1.7, wf = D.wf * ([1, 1.7, 2.6][slow] || 1) * jit;
      for (let i = 0; i < n; i++) media.push({ type: 'tape', fm: D.fm ? 1 : 0, lo: tiny ? 140 : D.lo, hi: hi * (i ? 1.05 : 1), sat: .14 + .7 * p('hot'), hiss, wow: [[wf * .75, 1.05 / (1 + slow * .5)], [wf * .55, D.cap / (1 + slow)], [wf * .5, .32]], scrape: D.fm ? .05 : .28 * jit * (1 + .3 * slow), drop: lim(p('dropouts') * .8 + p('blank') * .7 + p('rf') * .15, 0, 1), chew: p('crease'), dull: D.fm ? 0 : lim(.12 * slow + .45 * wear + .25 * p('crease'), 0, .85),
        field, mains: mainsHz, buzz: D.fm ? 0 : .0012 + .012 * p('headsw') * (.4 + p('headsw')) + .016 * p('tracking'), sw: D.fm ? .004 + .03 * p('headsw') + .2 * p('tracking') + .02 * p('heads') : 0, hum: .0011 + .002 * p('composite') });
      if (key === 'quad') media.push({ type: 'tape', lo: 30, hi: 16000, hiss: .0004, sat: 0, wow: [], field: 240, buzz: .0022, mains: mainsHz });
      say.push((tiny ? 'video squeezed onto a music cassette' : NAME[key]) + (slow === 1 && !D.fm ? ' at half speed' : slow === 2 && !D.fm ? ' at the slowest speed' : ''), copies > 1 && `copied ${copies} times`, wear > .35 && 'worn');
    } else { media.push({ type: 'tape', fm: 1, lo: 60, hi: 14500, sat: .05, hiss: .0009 + .02 * p('rf'), wow: [], field, sw: .002, buzz: 0, hum: .0011 + .0016 * p('composite'), mains: mainsHz, drop: p('rf') * .8 }); say.push('straight from the camera'); }
    const tr = p('transport'); if (tr) { media.push({ type: 'grab', mode: tr === 1 ? 'pause' : 'search', speed: tr === 1 ? 1 : 4.6, back: tr === 3 ? 1 : 0, field }); say.push(['', 'held on pause', 'racing forward', 'running backwards'][tr]); }
    return { cam, media, say };
  }
  const SILVER = /^(bw|ortho|silver|line$|wet|starch|two)/, EARLY = /^(ortho|wet|starch|two)/;
  function film(p, first, family) {
    const f = p('format', 'f35'), stock = String(p('stock', 'day400')), wear = lim(family === 'emul' ? p('wear') : p('dust'), 0, 1), age = lim(p('age') / 40, 0, 1), grain = lim(p(family === 'emul' ? 'crystal' : 'grain', 1), .4, 4), weave = family === 'emul' ? p('weave') : .2, home = f === 's8' || f === 'r8', silent = EARLY.test(stock) || (home && SILVER.test(stock)) || (f === 'r8' && wear > .5);
    const G = silent ? { lo: 190, hi: 3300, noise: -37, fps: 16, amp: home ? .05 : .026, hunt: .035, crank: .05, wf: .006, cap: 1.1, perf: 16, spr: .0035, say: 'hand-cranked machine and a worn early track' } : f === 'r8' ? { lo: 130, hi: 4600, noise: -41, fps: 16, amp: .05, hunt: .03, wf: .005, cap: 2.1, perf: 16, spr: .003, say: 'home projector for the first small film' } : f === 's8' ? { lo: 95, hi: 6300, noise: -43, fps: 18, amp: .036, hunt: .02, wf: .0042, cap: 2.4, perf: 18, spr: .0022, stripe: 1, say: 'magnetic stripe and a home projector' } : f === 'm16' ? { lo: 85, hi: 5600, noise: -43, fps: 24, amp: .009, hunt: .006, wf: .0022, cap: 3, perf: 24, spr: .0024, say: '16 mm optical track, projector in the next room' } : { lo: 48, hi: 9800, noise: -52, fps: 24, amp: 0, hunt: 0, wf: .0009, cap: 1.5, perf: 96, spr: .0007, say: '35 mm optical track' };
    const loud = db(-9 + G.noise) * (.7 + .3 * grain) * (1 + 1.6 * age + wear) * 1.6, wow = [[G.wf * (1 + age + weave * .6), .55], [G.wf * .7, G.cap], [G.wf * .35, G.fps / 2]], media = [];
    if (G.stripe) media.push({ type: 'tape', lo: G.lo, hi: G.hi, sat: .22, hiss: loud, wow, scrape: .5, drop: wear * .45 + age * .2, dull: .1 + .3 * age, field: 60, mains: 60, buzz: 0, hum: .001 }, { type: 'optical', lo: 30, hi: 14000, noise: 0, wow: [], crackle: wear * 4, dirt: .1 + .2 * wear, pops: wear * .06, perf: G.perf, sprocket: G.spr });
    else media.push({ type: 'optical', lo: G.lo, hi: G.hi * (1 - .25 * age), noise: loud, wow, scrape: .18, spread: .12 + .25 * wear, crackle: (silent ? 9 : 1.2) + 26 * wear * wear + 8 * wear, dirt: .06 + .34 * wear + (silent ? .12 : 0), pops: .015 + .1 * wear, perf: G.perf, sprocket: G.spr });
    if (p('leak') > .6) media.push({ type: 'bent', loose: 0, buzz: .004, field: G.fps, hold: 0 });
    return { cam: first ? { lo: silent ? 170 : home ? 110 : 50, hi: silent ? 4500 : home ? 8000 : 15000, res: silent ? [[1500, 1.4, 6], [620, 2, 3]] : home ? [[2600, 1.1, 3]] : [], hiss: home ? .0006 : .0002, max: home ? 22 : 14, rel: 4 } : null, media, room: G.amp ? { fps: G.fps, amp: G.amp, hunt: G.hunt, crank: G.crank || 0 } : null, say: [G.say, wear > .4 && 'scratched', age > .4 && 'old'] };
  }
  function digi(p, first) {
    const mp = p('mp', 2), colour = p('colour', 'compact'), q = lim((90 - p('jpeg', 75)) / 70, 0, 1), rough = p('banding'), media = [], say = [], small = [[1150, 1.6, 4], [2850, 2.2, 8], [4300, 2, 4]]; let cam;
    if (mp < .2 || (colour === 'toy' && mp < .6)) { media.push({ type: 'digital', rate: 8000, bits: mp < .06 ? 6 : 8, aa: 0, smooth: 0, noise: .004 + .008 * rough }); cam = { lo: 320, hi: 6500, res: [[1900, 2.6, 11], [3400, 3, 6]], hiss: .002, max: 20, rel: 1.2, hands: { amp: .02, every: 3 } }; say.push('toy with 8 kHz, 8-bit sound and no filters'); }
    else if (colour === 'phone' || mp < .5) { media.push({ type: 'digital', rate: 8000, bits: 13, aa: 1, smooth: 1, codec: 'phone', cut: 230, loss: .008 + .05 * q }); cam = { lo: 300, hi: 3500, res: [[1000, 1.2, 3], [2700, 2, 7]], hiss: .0009, max: 24, rel: 1, hands: { amp: .014, every: 4 } }; say.push('early phone voice squeezer'); }
    else if (mp < 5) { const rate = mp < 1.6 ? 11025 : 22050; media.push({ type: 'digital', rate, bits: 16, aa: 1, smooth: mp < 1.6 ? 0 : 1, codec: 'adpcm', noise: .0006 }); cam = { lo: 190, hi: 8500, res: small, hiss: .0011, max: 20, rel: 1.6, focus: { amp: .005, every: 7 }, hands: { amp: .012 + .02 * p('shake'), every: 4.5 } }; say.push(`pocket camera, ${mp < 1.6 ? 11 : 22} kHz and 4-bit steps`, 'lens motor'); }
    else { media.push({ type: 'digital', rate: 32000, bits: 14, aa: 1, smooth: 1 }); cam = { lo: 120, hi: 12000, res: [[2850, 1.6, 4]], hiss: .0007, max: 16, rel: 2, focus: { amp: .003, every: 10 }, hands: { amp: .008 + .02 * p('shake'), every: 6 } }; say.push('late pocket camera'); }
    const lv = p('levels', 256); if (lv < 64) media[0].bits = Math.min(media[0].bits, lv < 6 ? 5 : lv < 20 ? 6 : 8); if (p('comb') > .3 || p('smear') > .5) cam.hum = .0012;
    return { cam: first ? cam : null, media, say };
  }
  const ADDR = [0, 1024, 512, 256, 128, 64, 32];
  function board(p, first, look) {
    const P = look.params || {}, fault = Math.max(p('memx'), p('memy')), clk = p('hclk', 1) * Math.sqrt(p('vclk', 1)), noise = .0012 + .02 * p('sub') + .02 * p('heat') + .008 * p('pix'), say = [];
    // The same data wires, three steps further down, on a sound converter of the same width.
    const wires = (Array.isArray(P.wires) ? P.wires : []).filter(w => w && num(w.a) && num(w.b)).slice(0, 6).map(w => ({ op: w.op, a: lim(w.a - 3, 1, 8), b: lim((w.op === 'cut' ? w.a : w.b) - 3, 1, 8) }));
    if (p('tone') === 'negative') wires.push({ op: 'invert', a: 3, b: 6 });
    const d = { type: 'digital', rate: lim(15625 * clk * (1 - .45 * p('reset')), 4000, 44100), bits: 12, aa: 0, smooth: 0, gain: 2 ** (lim(p('gain'), -1, 3) * .55), wrap: p('over') ? 1 : 0, wires, noise, mem: fault ? 2048 : 1024, addr: fault ? { op: p('memop', 'stuck'), k: ADDR[fault] } : null, echo: p('stale') * .72, drag: .9 * p('row') + .8 * p('sync') + .35 * Math.abs(p('skew')) + .25 * p('pix') + .3 * p('sag'), clockhz: .35 + 3 * p('row'), stutter: 1.4 * p('roll') + 1.1 * p('stale') + (fault ? .25 : 0) + .6 * p('reset'), burst: p('burst') };
    const phase = p('phase'), hue = Math.abs(p('hue')) / 180, b = { type: 'bent', field: 59.94, fold: p('tone') === 'fold' ? .4 : p('tone') === 'fold2' ? .8 : 0, ring: lim(.22 * phase + .5 * hue, 0, .75), ringhz: 60 + 420 * hue + 70 * phase, sweep: .3 + p('sync'), square: 1, buzz: .004 + .05 * p('hum') + .035 * p('clamp') + .02 * p('smear') + .02 * p('sag'), hold: p('roll') * .6, loose: p('loose'), howl: .8 * p('edge'), howlhz: 900 + 1500 * p('edge'), echo: .6 * p('echo'), ms: 38 + 160 * p('echo'), bias: .4 * p('clamp') };
    if (wires.length) say.push(`${wires.length} bent sound wire${wires.length > 1 ? 's' : ''}`); if (d.wrap) say.push('overflow'); if (d.addr) say.push('crossed memory'); if (d.drag > .1) say.push('dragged clock'); if (d.stutter > .2) say.push('stuttering memory'); if (b.howl > .15) say.push('feedback'); if (b.ring > .15) say.push('ringing'); if (!say.length) say.push('cheap converter with no filters');
    return { cam: first ? { lo: 140, hi: 9000, res: [[2600, 1.8, 5]], hiss: .001, max: 20, rel: 1.4, hands: { amp: .01, every: 5 } } : null, media: [d, b], say, trim: .8 };
  }
  function wave(p, first, look, depth = 0) {
    const W = ((look.params || {}).wires || []).filter(w => w && num(w.amt)), amt = (side, k) => W.reduce((v, w) => v + (w[side] === k ? Math.abs(w.amt) : 0), 0), any = Math.min(1, W.reduce((v, w) => v + Math.abs(w.amt), 0) / 3), say = [], media = [], tapeOf = n => deck(reader('tape', { format: p('format', 'vhs'), tape: 2, tapenoise: .3 + .4 * n, jitter: .5 * n, dropouts: .3 * n, headsw: .3 * n, wear: .3 * n }), false);
    if (p('before') > .05) media.push(...tapeOf(p('before')).media);
    const slip = 1 - lim(p('sync', 1), 0, 1), hold = lim(Math.abs(p('vhold')) + .5 * Math.abs(p('hhold')) + .6 * slip + .4 * amt('b', 'vdef'), 0, 1.4), hue = Math.abs(p('hue')) / 180, osc = amt('a', 'fast') + amt('a', 'slow') + amt('a', 'sub');
    const b = { type: 'bent', field: 59.94, fold: lim(p('fold') + .5 * p('solar') + .15 * amt('b', 'luma'), 0, 1), clip: lim(p('clip') * .8 + .25 * Math.max(0, p('gain')) + .2 * p('key'), 0, 1), ring: lim(.35 * osc + .5 * hue + .35 * p('tintin') + .25 * amt('b', 'phase') + .15 * amt('b', 'chroma') + .3 * Math.abs(1 - p('burst', 1)), 0, .85), ringhz: lim(34 * p('oscl', 3) + 260 * hue + 40 * p('bands', 5) * p('tintin') + 30, 25, 1600), sweep: lim(p('oscs', .3) * .5 + p('spread', .6) * .3, 0, 1.5), square: p('tintin') > .2 || osc > .4 ? 1 : 0, buzz: .008 + .055 * slip + .03 * hold + .03 * amt('a', 'hum') + .022 * amt('b', 'sync') + .018 * amt('a', 'luma') + .014 * amt('a', 'comp') + .012 * p('edge'), hold, howl: lim(p('ring') * 1.1 + .35 * p('edge') * any + .25 * amt('a', 'edges'), 0, 1), howlhz: 380 + 2100 * p('pitch', .5), echo: lim(.85 * p('loop') + .4 * p('mix') + .25 * (amt('a', 'late') + amt('a', 'last')), 0, .93), ms: lim(30 + 120 * Math.abs(p('late', .1)) + 210 * p('loop') + 25 * p('delay', 1.5) * p('mix'), 20, 420), loose: lim(.5 * slip + .3 * amt('b', 'sync') + .25 * amt('a', 'noise'), 0, .8), bias: lim(Math.abs(p('bias')), 0, .5) };
    media.push(b); if (p('after') > .05) media.push(...tapeOf(p('after')).media);
    if (b.ring > .15) say.push('ring modulation'); if (b.howl > .15) say.push('feedback'); if (b.buzz > .02) say.push('picture buzz'); if (b.echo > .15) say.push('loop'); if (b.fold > .2) say.push('folded'); if (p('before') > .05 || p('after') > .05) say.push('on tape'); if (!say.length) say.push('live mixer with a little picture buzz');
    return { cam: first ? { lo: 110, hi: 11000, res: [[3000, 1.2, 3]], hiss: .0006, max: 18, rel: 2, hum: .0006, mains: 60 } : null, media, say, trim: .8 };
  }

  // A security camera on a long cable: a pinhead microphone that turns itself up in every pause, mains hum picked up on the way, and a
  // cheap recorder that keeps 8000 samples a second in 4-bit steps and loses frames. Chosen by ear, not copied from a real one.
  function watch(p, first) {
    const most = (...v) => lim(Math.max(...v), 0, 1), row = Math.max(p('rowbit'), p('colbit')), few = lim(1 - p('levels', 64) / 20, 0, 1), say = ['pinhead microphone', 'hum of a long cable', '8 kHz recorder with 4-bit steps'];
    const bits = most(p('fold') / 2.4, .5 * p('weave'), .4 * p('hatch'), p('swap', 'none') === 'none' ? 0 : .45, p('stuck') ? .4 : 0, p('flip') ? .4 : 0, .6 * few), mem = most(p('drag'), .7 * p('prism'), .8 * p('streak'), p('echo'), .6 * p('late'), .7 * p('slip')), lost = most(p('motion'), .35 * p('squeeze'), .6 * few), turn = most(Math.abs(p('rings')) / 4, Math.abs(p('cycle')), p('table', 'off') === 'off' ? 0 : .25);
    const media = [{ type: 'digital', rate: 8000, bits: 14, aa: 1, smooth: 0, codec: 'adpcm', noise: .0022 + .004 * bits, stutter: .08 + 1.1 * mem + .9 * lost + .5 * p('step'), burst: .3 * lost * bits, mem: 2048, addr: row ? { op: 'stuck', k: 1 << (Math.round(row) + 4) } : null }];
    if (bits > .05 || mem > .05 || turn > .05) media.push({ type: 'bent', field: 59.94, fold: .5 * bits, ring: .3 * turn, ringhz: 60 + 240 * turn, sweep: .6, square: 1, buzz: .005 + .012 * bits, hold: 0, loose: .25 * lost, echo: .5 * mem, ms: 120 + 130 * mem, clip: .2 * bits });
    if (bits > .25) say.push('folded numbers'); if (row) say.push('stuck memory'); if (mem > .25 || lost > .25) say.push('chopped frames'); if (mem > .3) say.push('memory echo'); if (turn > .2) say.push('ringing');
    return { cam: first ? { lo: 280, hi: 5200, res: [[1250, 1.8, 5], [3300, 2.4, 7]], hiss: .0016, max: 27, rel: 1, hum: .0026, mains: 60 } : null, media, say, trim: .85 };
  }

  const CLEAN = { cam: null, media: [], room: null, say: 'the phone\u2019s own sound' }, KNOBS = { own: true, amount: 1, machine: 1, mic: 1 };
  const controls = [
    { key: 'own', label: 'Sound of the look', options: [[true, 'On'], [false, 'Off']], def: true, help: 'Lets the microphone go through the same machine as the picture. Off keeps the plain sound.' },
    { key: 'amount', label: 'Strength', min: 0, max: 1.5, step: .05, def: 1, help: 'How strongly the machine and the medium change the sound.' },
    { key: 'machine', label: 'Machine noise', min: 0, max: 2, step: .05, def: 1, help: 'Projector, motors, handling, hum and buzz.' },
    { key: 'mic', label: 'Microphone level', min: 0, max: 2, step: .05, def: 1, help: 'How loud the microphone goes into the machine.' },
  ];
  // Strength: 0 brings every number to where it does nothing, 1 leaves it, above 1 pushes past it.
  const NEUTRAL = { lo: [20, 40, 500], hi: [20000, 1500, 20000], rate: [48000, 3500, 48000], bits: [16, 3, 16] }, SCALE = new Set(['hiss', 'noise', 'scrape', 'sat', 'drop', 'chew', 'dull', 'buzz', 'sw', 'hum', 'amp', 'sprocket', 'dirt', 'spread', 'crackle', 'pops', 'fold', 'clip', 'ring', 'howl', 'echo', 'loose', 'bias', 'drag', 'stutter', 'burst', 'loss', 'hunt', 'crank', 'max']), ONE = new Set(['ring', 'howl', 'loose', 'echo', 'fold', 'clip', 'drop', 'chew', 'dull']);
  function strength(o, a) {
    if (Array.isArray(o)) return o.map(x => strength(x, a)); if (!o || typeof o !== 'object') return o; const r = {};
    for (const k in o) { const v = o[k], n = NEUTRAL[k]; if (k === 'wow') r[k] = v.map(([e, h]) => [e * a, h]); else if (k === 'res') r[k] = v.map(([f, q, g]) => [f, q, g * a]); else if (k === 'wires' || k === 'addr') r[k] = a < .35 ? null : v; else if (n && num(v) && v < 20001 + 28000 * (k === 'rate')) r[k] = lim(k === 'bits' ? Math.round(16 + (v - 16) * a) : n[0] * (v / n[0]) ** a, n[1], n[2]); else if (SCALE.has(k) && num(v)) r[k] = ONE.has(k) ? Math.min(Math.max(v, .97), v * a) : v * a; else r[k] = strength(v, a); }
    return r;
  }
  const BY = { tape: (p, f) => deck(p, f), film: (p, f) => film(p, f, 'film'), emul: (p, f) => film(p, f, 'emul'), digi, bend: board, vbend: wave, cctv: watch };
  function describe(look, knobs = {}) {
    const k = { ...KNOBS, ...knobs }, a = lim(num(+k.amount) ? +k.amount : 1, 0, 1.5); if (!look || !k.own || !a) return CLEAN;
    const steps = look.family === 'chain' ? ((look.params || {}).steps || []).slice(0, 3) : [look]; let cam = null, room = null, trim = 1; const media = [], say = [];
    steps.forEach((l, i) => { const f = l && BY[l.family]; if (!f) return; const r = f(reader(l.family, l.params), i === 0, l); if (i === 0) cam = r.cam; media.push(...r.media); trim = Math.min(trim, r.trim || 1);
      if (r.room) { if (i === steps.length - 1) room = r.room; else media.push({ type: 'hall', ...r.room }); } say.push(...[].concat(r.say).filter(Boolean)); });
    if (!cam && !media.length) return CLEAN; if (media.length > 6) media.splice(5, media.length - 6); // a long chain keeps its first five machines and its last
    // A projector that was filmed belongs to the sound that goes on to the next machine.
    const s = strength({ cam, media, room }, a); return { ...s, trim, gain: 1.45, say: say.join(', ') };
  }

  // ---------- the microphone and the audio session ----------
  // One microphone and one audio clock for the whole page. Two requests at once can mute each other on phones.
  // `rest` is the session type wanted while no microphone is open; any change while one is open can cut it off.
  let mic = null, users = 0, ctx = null, rest = 'ambient', loading = null, timer = 0; const open_ = new Set();
  const setType = t => { try { const s = navigator.audioSession; if (s && s.type !== t) s.type = t; } catch {} };
  function session(t) { rest = t; if (!users) setType(t); }
  const WANT = { echoCancellation: false, noiseSuppression: false, autoGainControl: true }, wait = ms => new Promise(r => setTimeout(r, ms)), within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw new Error('timeout'); })]);
  const ask = audio => navigator.mediaDevices.getUserMedia({ audio }), track = () => mic && mic.stream && mic.stream.getAudioTracks()[0];
  function clock() {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null; if (ctx && ctx.state === 'closed') ctx = null;
    if (!ctx) { ctx = new C({ latencyHint: 'playback' }); if (ctx.sampleRate > 50000 || ctx.sampleRate < 32000) { ctx.close().catch(() => {}); ctx = new C({ latencyHint: 'playback', sampleRate: 48000 }); } loading = null; ctx.onstatechange = wake; }
    return ctx;
  }
  // After a call, an alarm or a locked screen the clock can stay 'interrupted' until asked again.
  let waking = 0; function wake() { const c = ctx; if (!c || !open_.size || c.state === 'running' || c.state === 'closed' || document.hidden || waking) return; waking = 1; const go = async () => { for (let i = 0; i < 4 && ctx === c && open_.size && c.state !== 'running'; i++) { try { await within(c.resume(), 600); } catch {} await wait(250); } waking = 0; }; go(); }
  function worklet(c) {
    return loading || (loading = (async () => {
      if (!c.audioWorklet || !globalThis.AudioWorkletNode) return false;
      const url = URL.createObjectURL(new Blob([`'use strict';const kernel=${kernel};registerProcessor('icamera-sound',class extends AudioWorkletProcessor{constructor(o){super();const p=o.processorOptions||{};this.k=kernel(sampleRate,p.seed);this.k.knobs(p.knobs||{});this.k.spec(p.spec||{});this.on=true;this.port.onmessage=e=>{const m=e.data;if(m.spec)this.k.spec(m.spec);if(m.knobs)this.k.knobs(m.knobs);if(m.rows)this.k.rows(m.rows);if(m.end)this.on=false}}process(i,o){const a=i[0]||[],b=o[0];this.k.run(a[0],a[1],b[0],b[0].length);for(let c=1;c<b.length;c++)b[c].set(b[0]);return this.on}});`], { type: 'text/javascript' }));
      try { await within(c.audioWorklet.addModule(url), 2500); return true; } catch { return false; } finally { URL.revokeObjectURL(url); }
    })());
  }
  const refused = e => Object.assign(new Error(e && e.name === 'NotFoundError' ? 'No microphone was found.' : e && e.name === 'NotAllowedError' ? 'The microphone is not allowed.' : 'The microphone could not start.'), { code: e && e.name === 'NotAllowedError' ? 'denied' : 'unavailable', cause: e });
  function take() { // the request goes out inside the tap, session type first
    if (!users++) setType('play-and-record');
    if (!mic || (mic.stream && (!track() || track().readyState === 'ended'))) { const m = mic = { stream: null }; m.ready = ask(WANT).catch(e => { if (e && e.name === 'OverconstrainedError') return ask(true); throw e; }).then(s => { m.stream = s; if (mic !== m) s.getTracks().forEach(t => t.stop()); else hook(m); return s; }); m.ready.catch(() => { if (mic === m) mic = null; }); }
    return mic.ready;
  }
  function give() { if (--users > 0) return; users = 0; const m = mic; mic = null; if (m && m.stream) m.stream.getTracks().forEach(t => { t.onended = t.onmute = t.onunmute = null; t.stop(); }); clearInterval(timer); timer = 0; if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); setType(rest); }
  function hook(m) { const t = m.stream.getAudioTracks()[0]; if (!t) return; t.onended = () => again(m); t.onunmute = () => { wake(); }; }
  // Ask for the microphone again and slip the new one into every running graph; the recorder keeps its own track.
  let asking = null; const again = (m, plain) => asking || (asking = (async () => {
    try { if (mic !== m || !users || document.hidden || [...open_].some(v => v.raw)) return false; // a recorder that has the microphone itself must keep it
      const s = await within(ask(plain ? true : WANT), 4000); if (mic !== m || !users) { s.getTracks().forEach(t => t.stop()); return false; } const old = m.stream; m.stream = s; hook(m); for (const v of open_) v._plug(); if (old) old.getTracks().forEach(t => { t.onended = null; t.stop(); }); return true; } catch { return false; } finally { asking = null; }
  })());
  if (globalThis.document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden || !users) return; wake(); const t = track(); if (t && t.readyState === 'ended') again(mic); });

  // Where worklets are missing: ordinary nodes for the band, crushing, speed errors and gain, and a loop of the machine's own noise.
  function plain(c, sp, knobs) {
    const input = c.createGain(), out = c.createGain(), made = [], on = n => (made.push(n), n); let at_ = input; const add = n => { at_.connect(n); at_ = n; return n; }; input.gain.value = knobs.mic;
    const filt = (type, f, q = .707, g = 0) => { const b = add(c.createBiquadFilter()); b.type = type; b.frequency.value = Math.min(f, c.sampleRate * .45); b.Q.value = q; b.gain.value = g; };
    const bend = f => { const s = add(c.createWaveShaper()), n = 4097, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = f(i / 2048 - 1); s.curve = d; };
    if (sp.cam) { filt('highpass', sp.cam.lo); filt('lowpass', sp.cam.hi); for (const r of sp.cam.res || []) filt('peaking', ...r); const k = add(c.createDynamicsCompressor()); k.threshold.value = -34; k.ratio.value = 6; k.release.value = .9; const g = add(c.createGain()); g.gain.value = db(Math.min(9, sp.cam.max / 2)); }
    for (const m of sp.media || []) {
      if (m.type === 'tape' || m.type === 'optical') { bend(x => Math.tanh(x * 1.5) / 1.5); filt('highpass', m.lo); filt('lowpass', m.hi, .54); filt('lowpass', m.hi, 1.3); const d = add(c.createDelay(.2)); d.delayTime.value = .015; for (const [e, hz] of m.wow || []) { const o = on(c.createOscillator()), g = c.createGain(); o.frequency.value = hz; g.gain.value = Math.min(.005, e / (2 * Math.PI * hz)); o.connect(g); g.connect(d.delayTime); o.start(); } }
      else if (m.type === 'digital') { const q = 2 ** ((m.codec ? 7 : m.bits) - 1); filt('lowpass', m.rate * .45); bend(x => Math.round(x * q) / q); filt('lowpass', m.rate * (m.smooth ? .45 : .9)); }
      else if (m.type === 'bent') { if (m.fold) bend(x => Math.sin(x * (1 + 7 * m.fold)) / Math.sqrt(1 + 7 * m.fold)); if (m.ring) { const g = add(c.createGain()), o = on(c.createOscillator()), k = c.createGain(); g.gain.value = 1 - m.ring; o.frequency.value = m.ringhz; k.gain.value = m.ring; o.connect(k); k.connect(g.gain); o.start(); } }
    }
    const trim = add(c.createGain()); trim.gain.value = (sp.trim || 1) * .45; at_.connect(out);
    if (sp.cam || sp.room || (sp.media || []).length) { const sr = c.sampleRate, n = Math.round(sr * 3), lap = Math.round(sr * .1), d = new Float32Array(n + lap), k = kernel(sr, 7); k.knobs({ machine: knobs.machine }); k.spec({ ...sp, cam: sp.cam && { ...sp.cam, max: Math.min(9, sp.cam.max) } }); k.run(null, null, d, n + lap); const b = c.createBuffer(1, n, sr), o = b.getChannelData(0); for (let i = 0; i < n; i++) o[i] = i < lap ? d[i] * Math.sin(i / lap * Math.PI / 2) + d[n + i] * Math.cos(i / lap * Math.PI / 2) : d[i]; const s = on(c.createBufferSource()); s.buffer = b; s.loop = true; s.connect(out); s.start(); }
    const safe = c.createWaveShaper(), n = 4097, cv = new Float32Array(n); for (let i = 0; i < n; i++) cv[i] = .85 * Math.tanh((i / 2048 - 1) * 1.2); safe.curve = cv; out.connect(safe); return { input, out: safe, end() { for (const m of made) try { m.stop(); } catch {} try { safe.disconnect(); } catch {} } };
  }

  // ---------- a voice ----------
  // open({mic, look, knobs, chain}): call it in a tap. chain:false only listens, for pictures that move to sound.
  async function open(o = {}) {
    const useMic = o.mic !== false, chain = o.chain !== false; let c = null; if (!users) setType(useMic ? 'play-and-record' : 'playback'); try { c = clock(); } catch {}
    const asked = useMic ? take() : (users++, null); let started = null; if (c && c.state !== 'running') try { started = c.resume(); started.catch(() => {}); } catch {}
    const load = c && chain ? worklet(c) : null; let ok = false; if (asked) try { await asked; } catch (e) { give(); throw refused(e); }
    const knobs = { ...KNOBS, ...(o.knobs || {}) }; let look = o.look || null, spec = describe(look, knobs), key = JSON.stringify(spec), src = null, node = null, flat = null, closed = false, sent = 0, late = 0, lastLive = performance.now(), heard = 0, wentOut = 0, tries = 0;
    const V = { raw: false, mode: 'none', reason: '', get stream() { return V._stream; }, get track() { return V._stream ? V._stream.getAudioTracks()[0] : null; }, get spec() { return spec; }, get heard() { return heard; }, get wentOut() { return wentOut; }, get silent() { return useMic && performance.now() - lastLive > 1000; }, setLook, set, level, out, bands, picture, close, _plug: plug, _watch() {}, _stream: null };
    const inA = c && c.createAnalyser(), outA = c && c.createAnalyser(), post = c && c.createGain(), dest = c && chain ? c.createMediaStreamDestination() : null, mute = c && c.createGain();
    if (c) { inA.fftSize = 2048; inA.smoothingTimeConstant = .35; outA.fftSize = 2048; mute.gain.value = 0; inA.connect(mute); post.connect(outA); outA.connect(mute); mute.connect(c.destination); if (dest) post.connect(dest); }
    const td = new Float32Array(2048), fd = new Uint8Array(1024), read = a => { a.getFloatTimeDomainData(td); let p = 0, e = 0; for (const v of td) { const x = Math.abs(v); if (x > p) p = x; e += v * v; } return [p, Math.sqrt(e / 2048)]; };
    function plug() { if (!c || !useMic || closed || !mic || !mic.stream) return; let s; try { s = c.createMediaStreamSource(new MediaStream(mic.stream.getAudioTracks())); } catch { return; } if (src) try { src.disconnect(); } catch {} src = s; s.connect(inA); if (node) s.connect(node); else if (flat) s.connect(flat.input); else if (chain && V.mode === 'bypass') s.connect(post); }
    // If the worklet dies half way, plain nodes take its place on the same track.
    function plainChain() { if (closed || !c) return; const old = flat; flat = plain(c, spec, knobs); flat.out.connect(post); if (src) { try { src.disconnect(); } catch {} src.connect(inA); src.connect(flat.input); } if (old) old.end(); node = null; V.mode = 'plain'; }
    open_.add(V); plug();
    if (chain && c) {
      const have = !o.plain && await load; if (closed) return V;
      try { if (!have) throw 0; node = new AudioWorkletNode(c, 'icamera-sound', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { spec, knobs, seed: 1 + Math.floor(Math.random() * 1e6) } }); node.onprocessorerror = () => { try { node && node.disconnect(); } catch {} plainChain(); }; if (src) src.connect(node); node.connect(post); V.mode = 'worklet'; } catch { node = null; try { plainChain(); } catch { if (src) src.connect(post); V.mode = 'bypass'; } }
      V._stream = dest.stream;
    }
    // Prove it before handing it over: the clock moves, the microphone gives something other than zeros, and the chain passes it on.
    const live = async ms => { const t0 = performance.now(), c0 = c ? c.currentTime : 0; for (;;) { const run = c && c.state === 'running' && c.currentTime - c0 > .06, a = run ? read(inA)[0] : 0, b = run && chain ? read(outA)[0] : 1; if (run && (a > 0 || !useMic) && (b > 0 || !chain)) return ''; if (performance.now() - t0 > ms) return !run ? 'clock' : a ? 'chain' : 'zeros'; await wait(30); } };
    if (started) await within(started, 500).catch(() => { try { c.resume().catch(() => {}); } catch {} }); // an open microphone lets the clock start without a tap
    let bad = c ? await live(900) : 'clock';
    if (bad === 'zeros' && !closed) { if (await again(mic, true)) bad = await live(700); }
    if (closed) return V; const t = track();
    if (useMic && chain && (bad === 'clock' || bad === 'chain' || o.raw)) { V.raw = true; V.mode = 'raw'; V._stream = new MediaStream([t]); V.reason = bad === 'clock' ? 'The sound machine did not start, so the plain microphone was used.' : bad ? 'The sound machine stayed quiet, so the plain microphone was used.' : ''; }
    ok = !useMic || !!(t && t.readyState === 'live' && (!V.raw || !t.muted)); V.ok = ok; if (!bad) lastLive = performance.now();
    if (!timer) timer = setInterval(() => { for (const v of open_) v._watch(); }, 200);
    V._watch = () => {
      const now = performance.now(), t = track(); if (late && now >= late) push(); if (!c || c.state !== 'running') { wake(); if (!V.raw) V.reason = 'The phone interrupted the sound.'; return; }
      const [p] = useMic ? read(inA) : [1], [q] = chain ? read(outA) : [0]; wentOut = Math.max(wentOut, q); if (p > 0) { lastLive = now; heard = Math.max(heard, p); return; }
      if (useMic && now - lastLive > 1500 && !document.hidden && tries < 3 && now - lastLive > 1500 * 3 ** tries) { tries++; V.reason = t && t.muted ? 'Another app or a call is using the microphone.' : 'The microphone sends only silence.'; again(mic, tries > 1); }
    };
    function push() { late = 0; sent = performance.now(); if (node) node.port.postMessage({ spec }); else if (flat) plainChain(); }
    function respec() { const s = describe(look, knobs), k = JSON.stringify(s); if (k === key) return; key = k; spec = s; const w = 200 - (performance.now() - sent); if (w > 0) late = performance.now() + w; else push(); }
    function setLook(l) { look = l; respec(); }
    function set(k = {}) { for (const n in KNOBS) if (n in k) knobs[n] = k[n]; if (node) node.port.postMessage({ knobs }); else if (flat) flat.input.gain.value = knobs.mic; respec(); }
    function level() { return c && c.state === 'running' ? Math.min(1, read(inA)[1] * 5) : 0; } function out() { return V.raw || !chain ? level() : c && c.state === 'running' ? Math.min(1, read(outA)[1] * 4) : 0; }
    // Loudness of three ranges against their own recent loudest, so a quiet room and a loud club both move the picture. hit jumps on a beat and falls away.
    let bt = 0, last = { bass: 0, mid: 0, high: 0, hit: 0 }, peak = [.05, .05, .05], mean = 0, hit = 0, gap = 0;
    function bands() { const now = performance.now(), dt = Math.min(100, now - bt); if (dt < 7 || !c || c.state !== 'running') return last; bt = now; inA.getByteFrequencyData(fd); const hz = c.sampleRate / 2048, r = [[35, 160], [250, 2200], [3000, 11000]].map(([a, b], i) => { let v = 0; const m = Math.max(1, Math.floor(a / hz)), n = Math.min(1023, Math.ceil(b / hz)); for (let j = m; j <= n; j++) v += fd[j]; v /= 255 * (n - m + 1); peak[i] = Math.max(.12, v, peak[i] * .99975 ** dt); return Math.min(1, (v / peak[i]) ** 2 * Math.min(1, v * 6)); });
      const e = r[0] * .6 + r[1] * .3 + r[2] * .1; hit *= .992 ** dt; gap -= dt; if (e > mean * 1.35 + .1 && gap < 0) { hit = 1; gap = 160; } mean += (e - mean) * Math.min(1, dt / 220); return last = { bass: r[0], mid: r[1], high: r[2], hit }; }
    function picture(rows) { if (node) node.port.postMessage({ rows }); } // brightness down the picture, 0..1, for the buzz that follows it
    function close() { if (closed) return; closed = true; open_.delete(V); for (const n of [src, node, post, inA, outA, mute]) try { n && n.disconnect(); } catch {} if (node) { node.onprocessorerror = null; node.port.postMessage({ end: 1 }); } if (flat) flat.end(); if (V.track && !V.raw) V.track.stop(); give(); }
    return V;
  }

  // Offline: samples in, samples out.
  function render(x, sr, look, o = {}) { const k = kernel(sr, o.seed || 1), out = new Float32Array(x.length); k.knobs(o); k.spec(o.spec || describe(look, o)); k.run(null, null, new Float32Array(sr), sr); if (o.rows) k.rows(o.rows); for (let i = 0; i < x.length; i += 128) { const n = Math.min(128, x.length - i); if (o.at) for (const [t, l] of o.at) if (t * sr >= i && t * sr < i + n) k.spec(describe(l, o)); k.run(x.subarray(i, i + n), null, out.subarray(i, i + n), n); } return out; }
  async function soak(input, look, o = {}) {
    let b = input; if (typeof Blob !== 'undefined' && input instanceof Blob) { const c = new OfflineAudioContext(1, 1, 48000); b = await c.decodeAudioData(await input.arrayBuffer()); }
    const x = new Float32Array(b.length); for (let j = 0; j < b.numberOfChannels; j++) { const d = b.getChannelData(j); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels; }
    const y = render(x, b.sampleRate, look, o), r = new AudioBuffer({ length: y.length, sampleRate: b.sampleRate, numberOfChannels: 1 }); r.copyToChannel(y, 0); return r;
  }
  return { open, describe, soak, render, controls, session, get live() { return users > 0; } };
})();
