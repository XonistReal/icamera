// Runs in a Web Worker. Two simulations, no filters or overlays:
//   bend(): CCD charge transfer -> 12-bit ADC -> 12 data wires -> camera processor
//   film(): photons -> crystals -> development -> dye density -> scan
'use strict';

// ---------- shared ----------
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const s = i / 255; TO_LIN[i] = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }
const TO_SRGB = new Uint8ClampedArray(4097);
for (let i = 0; i <= 4096; i++) { const l = i / 4096; TO_SRGB[i] = 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) + 0.5; }
const enc = l => TO_SRGB[l <= 0 ? 0 : l >= 1 ? 4096 : (l * 4096) | 0];

let rs = 1;
const seed = s => { rs = (s | 0) || 1; };
const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const NORM = new Float32Array(65536);
seed(90210);
for (let i = 0; i < 65536; i++) NORM[i] = Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283185307 * rnd());
const gauss = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return NORM[(rs >>> 8) & 65535]; };

// ---------- circuit ----------
const BITS = 12, MAXV = 4095, BLACK = 64, FULL_WELL = 18000; // electrons
// How the sensor's own colour filters see light, and the processor's inverse of it.
const SENS = [0.75, 0.20, 0.05, 0.15, 0.70, 0.15, 0.05, 0.25, 0.70];
const NATIVE = [0.5, 1, 0.65];
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(x => x / D);
}
const CCM = inv3(SENS);

// Work out what the processor reads for every possible sensor value.
function buildBus(wires) {
  const net = [...Array(BITS).keys()];
  const find = x => { while (net[x] !== x) x = net[x]; return x; };
  const from = net.slice(), flip = new Array(BITS).fill(0), divide = [], cut = [];
  for (const w of wires) {
    if (w.op === 'short') net[find(w.a)] = find(w.b);
    else if (w.op === 'jumper') from[w.b] = w.a;
    else if (w.op === 'invert') { from[w.b] = w.a; flip[w.b] = 1; }
    else if (w.op === 'divide') divide.push([w.a, w.b]);
    else if (w.op === 'cut') cut.push([w.b ? w.b - 1 : 1, w.b]);
  }
  const lut = new Uint16Array(4096), tied = new Uint16Array(4096);
  const groups = {};
  for (let b = 0; b < BITS; b++) (groups[find(b)] ||= []).push(b);
  for (let v = 0; v < 4096; v++) {
    let t = 0; // shorted outputs fight; the one pulling low wins
    for (const g of Object.values(groups)) { let on = 1; for (const b of g) on &= v >> b; if (on & 1) for (const b of g) t |= 1 << b; }
    tied[v] = t;
    let o = 0;
    for (let b = 0; b < BITS; b++) if (((t >> from[b]) & 1) ^ flip[b]) o |= 1 << b;
    lut[v] = o;
  }
  return { lut, tied, divide, cut };
}

function bend(px, W, H, p, tick) {
  seed(p.seed || 7);
  const raw = new Uint16Array(W * H), bus = buildBus(p.wires || []);
  // Faults are per clock pulse on a 640x480 part; rescale so preview and photo match.
  const kV = p.row > 0 ? Math.min(0.9985, 0.6 + 0.3985 * p.row ** 0.5) : 0;
  const kH = p.pix > 0 ? Math.min(0.99, 0.35 + 0.64 * p.pix) : 0;
  const kR = p.reset > 0 ? Math.min(0.985, 0.3 + 0.685 * p.reset) : 0;
  const sv = 640 / H, sh = 480 / W, kHs = kH ** sh, kRs = kR ** sh;
  const colK = new Float32Array(W), carry = new Float32Array(W), line = new Float32Array(W);
  const colScale = Math.max(1, Math.round(W / 480));
  for (let x = 0, k = 0; x < W; x++) { // each column leaks differently
    if (x % colScale === 0) k = kV ? Math.max(0, 1 - (1 - kV) * Math.exp(1.1 * gauss())) ** sv : 0;
    colK[x] = Math.min(0.9995, k);
  }
  const gain = 2 ** (p.gain || 0), scale = gain * (MAXV - BLACK);
  let slip = 0, ff = 0, last = 0;
  for (let y = 0; y < H; y++) {
    const evenRow = !(y & 1);
    let hc = 0, node = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, r = TO_LIN[px[i]], g = TO_LIN[px[i + 1]], b = TO_LIN[px[i + 2]];
      const c = evenRow ? (x & 1 ? 1 : 0) : (x & 1 ? 2 : 1); // RGGB
      let q = (SENS[c * 3] * r + SENS[c * 3 + 1] * g + SENS[c * 3 + 2] * b) * NATIVE[c];
      const e = q * FULL_WELL + 6; // photo-electrons + dark current
      q = (e + Math.sqrt(e) * gauss() + 5 * gauss()) / FULL_WELL;
      if (kV) { // weak row clock leaves charge behind in the column
        const t = q + carry[x]; carry[x] = Math.min(t * colK[x], 40); q = t - t * colK[x];
        if (q > 1) q = 1;
      }
      line[x] = q;
    }
    if (p.sync > 0) { // line sync slipping
      if (rnd() < p.sync * 0.25 * sv) slip += Math.round(gauss() * p.sync * W * 0.08);
      slip = Math.round(slip * (1 - 0.02 * sv));
    }
    for (let x = 0; x < W; x++) {
      let sx = x + slip; if (slip) sx = ((sx % W) + W) % W;
      let q = line[sx];
      if (kH) { const t = q + hc; hc = t * kHs; q = t - hc; }
      if (kR) { node = node * kRs + q * Math.min(1, sh * 1.6); q = q * (1 - p.reset) + node * p.reset; }
      let v = (BLACK + q * scale + 0.5) | 0; v = v < 0 ? 0 : v > MAXV ? MAXV : v;
      let o = bus.lut[v];
      const t = bus.tied[v];
      for (let k = 0; k < bus.divide.length; k++) { // flip-flop toggles on each rising edge
        const a = bus.divide[k][0], b = bus.divide[k][1];
        if ((t >> a) & ~(last >> a) & 1) ff ^= 1 << b;
        o = (o & ~(1 << b)) | (ff & (1 << b));
      }
      for (let k = 0; k < bus.cut.length; k++) { // floating pin picks up its neighbour, one clock late
        const n = bus.cut[k][0], b = bus.cut[k][1];
        o = (o & ~(1 << b)) | (((last >> n) & 1) << b);
      }
      last = t;
      raw[y * W + x] = o;
    }
    if (tick && !(y & 127)) tick(0.6 * y / H);
  }
  // Camera processor: it has no idea anything is wrong.
  const out = new Uint8ClampedArray(W * H * 4), wb = NATIVE.map(n => 1 / (n * (MAXV - BLACK)));
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = CCM;
  for (let y = 0; y < H; y++) {
    const u = (y ? y - 1 : 1) * W, m = y * W, d = (y < H - 1 ? y + 1 : H - 2) * W, evenRow = !(y & 1);
    for (let x = 0; x < W; x++) {
      const l = x ? x - 1 : 1, r = x < W - 1 ? x + 1 : W - 2, c = raw[m + x];
      let R, G, B;
      const cross = (raw[u + x] + raw[d + x] + raw[m + l] + raw[m + r]) / 4;
      if (evenRow === !(x & 1)) { // red or blue site
        const diag = (raw[u + l] + raw[u + r] + raw[d + l] + raw[d + r]) / 4;
        G = cross; if (evenRow) { R = c; B = diag; } else { B = c; R = diag; }
      } else {
        G = c; const hz = (raw[m + l] + raw[m + r]) / 2, vt = (raw[u + x] + raw[d + x]) / 2;
        if (evenRow) { R = hz; B = vt; } else { R = vt; B = hz; }
      }
      R = Math.max(0, R - BLACK) * wb[0]; G = Math.max(0, G - BLACK) * wb[1]; B = Math.max(0, B - BLACK) * wb[2];
      const i = (m + x) * 4;
      out[i] = enc(m0 * R + m1 * G + m2 * B); out[i + 1] = enc(m3 * R + m4 * G + m5 * B); out[i + 2] = enc(m6 * R + m7 * G + m8 * B); out[i + 3] = 255;
    }
    if (tick && !(y & 127)) tick(0.6 + 0.4 * y / H);
  }
  return out;
}

// ---------- film ----------
// Crystal classes per layer: relative light-catching area, share of density, crystals per square micron.
// Totals land near 15 billion crystals for a 36x24 mm colour frame.
const STOCKS = {
  day400: { layers: 3, tint: [1, 1, 1], halo: [0.05, 0.012, 0.002], cls: [[1, .33, .4], [.25, .35, 1.4], [.0625, .32, 4.2]], inter: .16, contrast: 1.0, cross: .05 },
  tung800: { layers: 3, tint: [.84, 1, 1.32], halo: [0.34, 0.075, 0.008], cls: [[1, .4, .22], [.25, .34, 1.1], [.0625, .26, 4.0]], inter: .2, contrast: 1.05, cross: .06 },
  fine50: { layers: 3, tint: [1.02, 1, .98], halo: [0.02, 0.006, 0.001], cls: [[1, .3, 1.4], [.3, .35, 4], [.09, .35, 9]], inter: .3, contrast: 1.18, cross: .03 },
  bw3200: { layers: 1, tint: [1, 1, 1], halo: [0.06, .06, .06], cls: [[1, .5, .12], [.28, .3, .7], [.07, .2, 3]], inter: 0, contrast: 1.2, cross: 0 },
};
const LN = 2048, LO = -14, HI = 12; // log2 exposure table
// Chance a crystal catches at least k photons: Poisson, averaged over the spread of crystal sizes.
function atLeast(k, lam) { let t = Math.exp(-lam), s = 0; for (let i = 0; i < k; i++) { s += t; t *= lam / (i + 1); } return Math.max(0, 1 - s); }
function develop(lam, k) { const f = Math.floor(k), a = k - f; return a ? atLeast(f, lam) * (1 - a) + atLeast(f + 1, lam) * a : atLeast(f, lam); }
const SPREAD = [[.42, .1], [.67, .22], [1, .36], [1.5, .22], [2.4, .1]];
const GREY = 7; // photons per large crystal at mid grey
const kOf = push => 4 - push; // longer development wakes crystals with fewer photons
function curves(st, push) {
  const k = kOf(push);
  return st.cls.map(([area]) => { const t = new Float32Array(LN + 1);
    for (let i = 0; i <= LN; i++) { const lam = GREY * area * 2 ** (LO + (HI - LO) * i / LN); for (const [s, w] of SPREAD) t[i] += w * develop(lam * s, k); } return t; });
}
let slide = null; // small exposure map kept for the microscope

function film(px, W, H, p, tick, keep) {
  seed(p.seed || 7);
  const st = STOCKS[p.stock] || STOCKS.day400, n = W * H, L = st.layers;
  const um = 36000 / Math.max(W, H), area = um * um; // microns per pixel
  const E = new Float32Array(n * L), ev = 2 ** (p.ev || 0) / 0.18, x0 = st.cross;
  // Halation source, at reduced size
  const F = Math.max(1, Math.round(45 / um)), hw = Math.ceil(W / F), hh = Math.ceil(H / F), src = new Float32Array(hw * hh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = y * W + x, i = j * 4; let r = TO_LIN[px[i]], g = TO_LIN[px[i + 1]], b = TO_LIN[px[i + 2]];
    const m = Math.max(r, g, b); // phone photos clip; estimate how bright clipped light really was
    if (m > .75) { const t = (m - .75) * 4, up = 1 + 9 * t * t * t; r *= up; g *= up; b *= up; }
    r *= ev; g *= ev; b *= ev;
    src[((y / F) | 0) * hw + ((x / F) | 0)] += (.65 * r + .3 * g + .05 * b) / (F * F);
    if (L === 3) { const s = x0 * (r + g + b), o = 1 - 3 * x0; E[j * 3] = (r * o + s) * st.tint[0]; E[j * 3 + 1] = (g * o + s) * st.tint[1]; E[j * 3 + 2] = (b * o + s) * st.tint[2]; }
    else E[j] = .3 * r + .5 * g + .2 * b;
  }
  tick && tick(.2);
  // Light goes through the emulsion, reflects inside the 125 um base past the critical angle,
  // and comes back up as a ring about 2 * 125 * tan(41.8 deg) = 223 um out, fading beyond.
  const cell = F * um, R = Math.max(1, Math.ceil(620 / cell)), ker = []; let ks = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y) * cell; if (d > 620) continue;
    const w = d < 223 ? .12 + .88 * Math.exp(-(((d - 223) / 70) ** 2)) : Math.exp(-(d - 223) / 130);
    ker.push([x, y, w]); ks += w;
  }
  const halo = new Float32Array(hw * hh), hk = (p.halo ?? 1);
  if (hk > 0) for (const [dx, dy, w0] of ker) { const w = w0 / ks;
    for (let y = Math.max(0, -dy), ye = Math.min(hh, hh - dy); y < ye; y++) { const a = y * hw, b = (y + dy) * hw + dx;
      for (let x = Math.max(0, -dx), xe = Math.min(hw, hw - dx); x < xe; x++) halo[a + x] += src[b + x] * w; } }
  tick && tick(.4);
  const tab = curves(st, p.push || 0), C = st.cls.length, D = new Float32Array(n * L);
  const sd = st.cls.map(c => 1 / Math.sqrt(Math.max(1, c[2] * area))), wt = st.cls.map(c => c[1]);
  const ix = h => { const t = (Math.log2(h + 1e-9) - LO) * LN / (HI - LO); return t < 0 ? 0 : t > LN ? LN : t | 0; };
  if (keep) { const s = Math.ceil(Math.max(W, H) / 500), sw = Math.floor(W / s), shh = Math.floor(H / s); slide = { w: sw, h: shh, L, s, e: new Float32Array(sw * shh * L), st, k: kOf(p.push || 0) }; }
  for (let y = 0; y < H; y++) {
    const fy = Math.min(hh - 1.001, Math.max(0, (y + .5) / F - .5)), y1 = fy | 0, ty = fy - y1, y2 = Math.min(hh - 1, y1 + 1);
    for (let x = 0; x < W; x++) {
      const fx = Math.min(hw - 1.001, Math.max(0, (x + .5) / F - .5)), x1 = fx | 0, tx = fx - x1, x2 = Math.min(hw - 1, x1 + 1);
      const h = ((halo[y1 * hw + x1] * (1 - tx) + halo[y1 * hw + x2] * tx) * (1 - ty) + (halo[y2 * hw + x1] * (1 - tx) + halo[y2 * hw + x2] * tx) * ty) * hk;
      const j = (y * W + x) * L;
      for (let l = 0; l < L; l++) {
        const e = E[j + l] + h * st.halo[l], t = ix(e); let d = 0;
        for (let c = 0; c < C; c++) { // how many of this pixel's crystals developed
          const q = tab[c][t]; let f = q + Math.sqrt(q * (1 - q)) * sd[c] * gauss();
          d += wt[c] * (f < 0 ? 0 : f > 1 ? 1 : f);
        }
        D[j + l] = d; E[j + l] = e;
      }
    }
    if (tick && !(y & 127)) tick(.4 + .4 * y / H);
  }
  if (keep) for (let y = 0; y < slide.h; y++) for (let x = 0; x < slide.w; x++) for (let l = 0; l < L; l++) slide.e[(y * slide.w + x) * L + l] = E[((y * slide.s) * W + x * slide.s) * L + l];
  // Scan: read density against mid grey, turn the negative into a positive.
  const dens = h => { const t = ix(h); let d = 0; for (let c = 0; c < C; c++) d += wt[c] * tab[c][t]; return d; };
  const I = st.inter, g0 = dens(1), slope = (dens(1.5) - dens(1 / 1.5)) / (2 * Math.log2(1.5)), G = 1 / Math.max(.03, slope);
  const PN = 4096, print = new Uint8ClampedArray(PN + 1);
  const tone = d => 1 / (1 + 4.556 * 2 ** (-1.3 * d * G * st.contrast));
  // Bare film base scans as black, a fully developed negative as white, mid grey stays put.
  const lo = tone(-g0), hi = tone(1 - g0), mid = Math.log(.18) / Math.log((.18 - lo) / (hi - lo));
  for (let i = 0; i <= PN; i++) print[i] = enc(Math.max(0, (tone(i / PN * 2 - 1) - lo) / (hi - lo)) ** mid);
  const pr = d => { const i = ((d + 1) * PN / 2) | 0; return print[i < 0 ? 0 : i > PN ? PN : i]; };
  const out = new Uint8ClampedArray(n * 4), blur = um < 25 ? .13 : 0; // scanner lens softness
  const row = W * L;
  for (let y = 0; y < H; y++) {
    const u = y ? -row : 0, dn = y < H - 1 ? row : 0;
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * L, i = (y * W + x) * 4, a = x ? -L : 0, b = x < W - 1 ? L : 0;
      const at = l => { const q = j + l; return blur ? D[q] * (1 - 4 * blur) + blur * (D[q + a] + D[q + b] + D[q + u] + D[q + dn]) : D[q]; };
      if (L === 1) { out[i] = out[i + 1] = out[i + 2] = pr(at(0) - g0); }
      else { const r = at(0), g = at(1), c = at(2); // inhibitor from neighbouring layers pushes colours apart; greys stay balanced
        out[i] = pr(r + I * (2 * r - g - c) - g0); out[i + 1] = pr(g + I * (2 * g - r - c) - g0); out[i + 2] = pr(c + I * (2 * c - r - g) - g0); }
      out[i + 3] = 255;
    }
    if (tick && !(y & 127)) tick(.8 + .2 * y / H);
  }
  return out;
}

// Microscope: every crystal in a 40 um square, each one catching its own photons.
function scope(u, v) {
  if (!slide) return null;
  const S = 40, { w, h, L, e, st, k } = slide, j = (Math.min(h - 1, (v * h) | 0) * w + Math.min(w - 1, (u * w) | 0)) * L, list = [];
  seed(((u * 9973) | 0) * 7919 + ((v * 9973) | 0) + 1);
  let total = 0, dev = 0;
  for (let l = 0; l < L; l++) for (const [area, , num] of st.cls) for (let q = Math.round(num * S * S); q--;) {
    let r = rnd(), s = 0; for (const [sz, wgt] of SPREAD) { s = sz; if ((r -= wgt) <= 0) break; }
    const lam = GREY * area * s * e[j + l]; let c = 0;
    if (lam > 60) c = 60; else { let t = Math.exp(-lam), pr = rnd(); while (pr > t) { c++; pr *= rnd(); if (c > 60) break; } }
    const need = Math.floor(k) + (rnd() < k % 1 ? 1 : 0), on = c >= need ? 1 : 0; total++; dev += on;
    list.push(rnd() * S, rnd() * S, .62 * Math.sqrt(area * s), rnd() * 6.28, l, on);
  }
  return { list: new Float32Array(list), total, dev, L };
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && self.addEventListener) self.addEventListener('message', ({ data: m }) => {
  try {
    if (m.type === 'scope') return self.postMessage({ type: 'scope', r: scope(m.u, m.v) });
    const px = new Uint8ClampedArray(m.buf), t0 = performance.now(), full = m.type === 'full';
    const tick = full ? v => self.postMessage({ type: 'progress', v }) : null;
    const out = m.p.mode === 'film' ? film(px, m.w, m.h, m.p.film, tick, full) : bend(px, m.w, m.h, m.p.bend, tick);
    self.postMessage({ type: m.type, buf: out.buffer, w: m.w, h: m.h, ms: performance.now() - t0 }, [out.buffer]);
  } catch (e) { self.postMessage({ type: 'error', of: m.type, msg: String(e && e.message || e) }); }
});
if (typeof module !== 'undefined') module.exports = { bend, film, buildBus, scope };
