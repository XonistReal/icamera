// A CCD camera with wires soldered where they should not be. One chain, in signal order:
//   light -> photosites -> charge transfer -> amplifier -> 12-bit converter -> 12 data wires
//   -> frame memory (address wires) -> camera processor (unaware anything is wrong).
// The circuit is a generic one worked out from how these parts behave, not a copy of a measured camera.
// Fault sizes are set on a 480x640 reference part and rescaled, so preview and photo match.
'use strict';
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const s = i / 255; TO_LIN[i] = s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }
const toSrgb = l => l <= .0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - .055;
let rs = 1;
const seedNoise = s => { rs = (Math.imul(s | 0, 0x9e3779b1) ^ 0x5bd1e995) | 0 || 1; };
const NORM = new Float32Array(65536);
{ const r = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; }; seedNoise(90210); for (let i = 0; i < 65536; i++) NORM[i] = Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.283185307 * r()); }
// Repeatable random numbers for faults, kept apart from pixel noise so size does not change the pattern.
const hash = (s, a, b) => { let h = Math.imul(s | 0, 0x9e3779b1) ^ Math.imul(a + 1, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
const hgauss = (s, a, b) => NORM[(hash(s, a, b) * 65536) | 0];

const BITS = 12, MAXV = 4095, BLACK = 64, WELL = 18000; // electrons
const REFW = 480, REFH = 640, BX = 8, BY = 64; // memory is written in bursts: BX per line, BY groups of lines
// How the sensor's colour filters see light, and the processor's inverse of it.
const SENS = [.75, .20, .05, .15, .70, .15, .05, .25, .70], NATIVE = [.5, 1, .65];
function inv3([a, b, c, d, e, f, g, h, i]) {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(x => x / D);
}
const mul3 = (a, b) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const r = (i / 3 | 0) * 3, c = i % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]; });
const CCM = inv3(SENS);
// Electrons made at a red, green or blue site by each 8-bit input level.
const SITE = [0, 1, 2].map(c => [0, 1, 2].map(k => TO_LIN.map(l => l * SENS[c * 3 + k] * NATIVE[c] * WELL)));

const DEF = { gain: 0, offset: 0, sub: 0, smear: 0, heat: 0, row: 0, vclk: 1, hclk: 1, phase: 0, pix: 0, reset: 0, echo: 0, edge: 0, sag: 0, sync: 0, skew: 0, roll: 0, hum: 0, clamp: 0, over: 0, loose: 0, memop: 'stuck', memx: 0, memy: 0, burst: 0, stale: 0, wbr: 0, wbg: 0, wbb: 0, hue: 0, sat: 1, black: 0, tone: 'normal', tonech: 'all' };

// Work out what the processor reads for every possible sensor value.
function buildBus(wires) {
  const net = [...Array(BITS).keys()], find = x => { while (net[x] !== x) x = net[x]; return x; };
  const from = net.slice(), flip = new Array(BITS).fill(0), divide = [], cut = [];
  for (const w of wires) {
    if (!(w.b >= 0 && w.b < BITS) || (w.op !== 'cut' && !(w.a >= 0 && w.a < BITS))) continue;
    if (w.op === 'short') net[find(w.a)] = find(w.b);
    else if (w.op === 'jumper') { from[w.b] = w.a; flip[w.b] = 0; }
    else if (w.op === 'invert') { from[w.b] = w.a; flip[w.b] = 1; }
    else if (w.op === 'divide') divide.push([w.a, w.b]);
    else if (w.op === 'cut') cut.push([w.b ? w.b - 1 : 1, w.b]);
  }
  const lut = new Uint16Array(4096), tied = new Uint16Array(4096), groups = {};
  for (let b = 0; b < BITS; b++) { const f = find(b); groups[f] = (groups[f] || 0) | 1 << b; }
  const masks = Object.values(groups);
  for (let v = 0; v < 4096; v++) {
    let t = 0, o = 0; // shorted outputs fight; the one pulling low wins
    for (const m of masks) if ((v & m) === m) t |= m;
    for (let b = 0; b < BITS; b++) if (((t >> from[b]) & 1) ^ flip[b]) o |= 1 << b;
    tied[v] = t; lut[v] = o;
  }
  return { lut, tied, divide, cut };
}
const PLAIN = buildBus([]);

// Buffers live in a state object: one for the viewfinder, one per photo.
const newState = () => ({ W: 0, H: 0, raw: null, seen: false, last: null, wires: null, bus: PLAIN, toneKey: '', tone: null });
function resize(S, W, H) {
  if (S.W === W && S.H === H) return; S.W = W; S.H = H; S.seen = false; S.raw = new Uint16Array(W * H);
  for (const k of ['carry', 'line', 'sig', 'colK', 'glow']) S[k] = new Float32Array(W);
  S.col = new Int32Array(W); S.mx0 = new Int32Array(W); S.mx1 = new Int32Array(W); S.sel = new Uint8Array(W); S.bx = new Uint16Array(W);
  S.rows = [0, 1, 2].map(() => new Uint16Array(W + 2));
}
// The gamma table with its address wires bent: folding it back on itself solarises.
function toneTables(p) {
  const f = { normal: s => s, negative: s => 1 - s, fold: s => 1 - Math.abs(1 - 2 * s), fold2: s => { s = s * 2 % 2; return 1 - Math.abs(1 - s * 2 % 2); } }[p.tone] || (s => s);
  return ['red', 'green', 'blue'].map(c => { const t = new Uint8ClampedArray(4097), on = p.tonech === 'all' || p.tonech === c; for (let i = 0; i <= 4096; i++) { const s = toSrgb(i / 4096); t[i] = 255 * (on ? f(s) : s); } return t; });
}
// Charge that spills down and up a column from overfull sites, and light leaking into columns while they shift.
const BLW = REFW / 2, BLH = REFH / 2, bloom = new Float32Array(BLW * BLH), smearCol = new Float32Array(BLW), lumMap = new Float32Array(BLW * BLH);
function spill(px, W, H, well, smear, scaleUp) {
  bloom.fill(0); smearCol.fill(0);
  for (let j = 0; j < BLH; j++) { const y = Math.min(H - 1, ((j + .5) * H / BLH) | 0) * W; for (let i = 0; i < BLW; i++) { const l = TO_LIN[px[(y + Math.min(W - 1, ((i + .5) * W / BLW) | 0)) * 4 + 1]], l4 = l * l * l * l, q = l * (1 + 5 * l4 * l4); lumMap[j * BLW + i] = q; smearCol[i] += q * l4; } } // clipped input: guess the highlight went higher
  for (let i = 0; i < BLW; i++) smearCol[i] *= smear * 8 / BLH * WELL;
  if (!scaleUp) return;
  for (let i = 0; i < BLW; i++) for (let dir = 0; dir < 2; dir++) {
    let c = 0; for (let n = 0; n < BLH; n++) { const k = (dir ? BLH - 1 - n : n) * BLW + i, room = well - lumMap[k]; if (room < 0) c = Math.min(c - room * .8, 60); else if (c > 0) { const t = Math.min(room, c * .6); bloom[k] += t * WELL; c = (c - t) * .985 - .002; } }
  }
}

function bend(px, W, H, params, o = {}) {
  const S = o.state || newState(), p = { ...DEF, ...params }, full = !!o.full, tick = o.tick; resize(S, W, H);
  const seed = (o.seed || 7) | 0, frame = o.frame | 0; seedNoise(seed);
  // Loose contacts chatter a few times a second, not every frame. A photo keeps the faults that were on screen.
  const now = full ? (o.last || { fs: seed, t: (seed >>> 0) % 997 }) : { fs: o.live ? frame >> 2 : seed, t: frame }; S.last = now; const fs = now.fs, t = now.t;
  const key = JSON.stringify(p.wires || []); if (S.wires !== key) { S.wires = key; S.bus = buildBus(p.wires || []); }
  const tk = p.tone + p.tonech; if (S.toneKey !== tk) { S.toneKey = tk; S.tone = toneTables(p); }
  const { raw, carry, line, sig, colK, glow, col, bx } = S, bus = S.bus;
  const sv = REFH / H, sh = REFW / W, noise2 = .35 / Math.sqrt(sv * sh); // finer photosites hold less charge, so they are noisier
  const kV = p.row > 0 ? Math.min(.9985, .6 + .3985 * p.row ** .5) : 0, kHs = (p.pix > 0 ? Math.min(.99, .35 + .64 * p.pix) : 0) ** sh, kRs = (p.reset > 0 ? Math.min(.985, .3 + .685 * p.reset) : 0) ** sh;
  const cs = Math.max(1, Math.round(W / REFW)), most = 7e5 / sv, dark = p.heat * p.heat * 900, pair = (v, n) => { v = (((v % n) + n) % n) & ~1; return v; };
  for (let x = 0; x < W; x++) {
    const n = (x / (2 * cs) | 0) * 2 + (x & 1); // red/blue and green columns leak separately; it is the same every frame
    colK[x] = kV ? Math.min(.9995, Math.max(0, 1 - (1 - kV) * Math.exp(1.1 * hgauss(11, n, 0)))) ** sv : 0; carry[x] = 0;
    glow[x] = p.heat * p.heat * WELL * 1.5 * Math.exp(-3.4 * (1 - x / W)); // output amplifier warms one corner
    col[x] = (pair(Math.floor((x >> 1) * p.hclk) * 2, W) | (x & 1)); bx[x] = Math.min(BLW - 1, x * BLW / W | 0);
  }
  const well = 1 - .82 * p.sub, bloomOn = p.sub > 0, smearOn = p.smear > 0; if (bloomOn || smearOn) spill(px, W, H, well, p.smear * p.smear, bloomOn);
  const gain = 2 ** p.gain * (bloomOn ? 1 / well : 1) / WELL * (MAXV - BLACK), wellE = well * WELL, ec = Math.max(1, Math.round(W * .055 / 2)) * 2, ed = 2 * cs, sagA = Math.exp(-1 / (W * .22));
  const seq = bus.divide.length || bus.cut.length, divs = bus.divide, cuts = bus.cut, wrap = !!+p.over, phx = p.phase & 1, phy = p.phase >> 1, off0 = p.offset * 1800;
  const hist = o.prev && o.prev.raw && o.prev.seen ? o.prev : full ? null : S.seen ? S : null, burst = p.burst, stale = Math.min(.95, p.stale), blocky = burst > 0 || stale > 0;
  const seg = Array.from({ length: BX + 1 }, (_, i) => i === BX ? W : 2 * Math.round(i * W / BX / 2));
  // Loose joint: on or off for runs of lines.
  const loose = p.loose > 0, contact = new Uint8Array(REFH).fill(1);
  if (loose) { let on = hash(fs, 1, 9) > p.loose, left = 0; for (let j = 0; j < REFH; j++) { if (left-- <= 0) { on = hash(fs, j, 10) > p.loose; left = 2 + (hash(fs, j, 11) ** 3 * 110 | 0); } contact[j] = on ? 1 : 0; } }
  let slip = 0, slipF = 0, lastRef = -1, ff = 0, last = 0, hc = 0, node = 0, ref = 0, walk = 0, mean = 0, drift = 0;
  const rollOff = p.roll ? (p.roll * .37 + p.roll * t * .012) % 1 : 0, ph = t * .021;
  for (let y = 0; y < H; y++) {
    const jr = Math.min(REFH - 1, y * sv | 0), on = contact[jr];
    let blank = false, ry = Math.floor((y >> 1) * p.vclk) * 2 + (y & 1);
    if (rollOff) { ry += Math.round(rollOff * H / 2) * 2; const f = (ry % H) / H; blank = f < .035; }
    ry = (ry % H + (on ? phy : 0)) % H;
    // ---- light to charge, with shot noise and read noise
    const odd = ry & 1, A = SITE[odd ? 1 : 0], B = SITE[odd ? 2 : 1], base = ry * W, a0 = A[0], a1 = A[1], a2 = A[2], b0 = B[0], b1 = B[1], b2 = B[2], gr = Math.exp(-3.4 * (1 - y / H)), bv = Math.max(0, Math.min(BLH - 1.001, (ry + .5) * BLH / H - .5)), bj = (bv | 0) * BLW, bf = bv % 1;
    let s = rs;
    for (let x = 0; x < W; x += 2) {
      let i = (base + col[x]) * 4, e = a0[px[i]] + a1[px[i + 1]] + a2[px[i + 2]] + 6;
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; line[x] = e + Math.sqrt((e + 40) * noise2) * NORM[s & 65535];
      i = (base + col[x + 1]) * 4; e = b0[px[i]] + b1[px[i + 1]] + b2[px[i + 2]] + 6;
      line[x + 1] = e + Math.sqrt((e + 40) * noise2) * NORM[s >>> 16];
    }
    rs = s;
    if (p.heat) for (let x = 0; x < W; x++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const e = dark + glow[x] * gr; line[x] += e + Math.sqrt(e) * 3 * NORM[s & 65535]; } rs = s;
    const na = odd ? NATIVE[1] : NATIVE[0], nb = odd ? NATIVE[2] : NATIVE[1]; // spilled charge comes from sites of the same colour
    if (smearOn) for (let x = 0; x < W; x += 2) { line[x] += na * smearCol[bx[x]]; line[x + 1] += nb * smearCol[bx[x + 1]]; }
    if (bloomOn) for (let x = 0; x < W; x++) { const q = line[x] + (x & 1 ? nb : na) * (bloom[bj + bx[x]] * (1 - bf) + bloom[bj + BLW + bx[x]] * bf); line[x] = q > wellE ? wellE : q; }
    if (blank) for (let x = 0; x < W; x++) line[x] = 0;
    // ---- weak row clock leaves charge behind in the column
    if (kV) for (let x = 0; x < W; x++) { const c = line[x] + carry[x]; let k = c * colK[x]; if (k > most) k = most; const q = c - k; carry[x] = k; line[x] = q > WELL ? WELL : q; }
    // ---- line timing
    if (jr !== lastRef) {
      lastRef = jr;
      if (p.sync > 0) { if (hash(fs, jr, 1) < p.sync * .25) slipF += hgauss(fs, jr, 2) * p.sync * .08; slipF *= .98; }
      if (p.clamp > 0) { walk = walk * .97 + hgauss(fs, jr, 3) * 150; drift = drift * .96 + mean * .04; }
      slip = Math.round(slipF * W); if (p.skew) slip += Math.round(p.skew * y / H * W / 2) * 2;
      if (p.hum) slip += Math.round(p.hum * p.hum * .02 * W * Math.sin(6.2832 * (y / H * 1.5 + ph)) / 2) * 2;
      if (on) slip += phx; slip = ((slip % W) + W) % W;
    }
    if (slip) { sig.set(line.subarray(slip), 0); sig.set(line.subarray(0, slip), W - slip); } else sig.set(line);
    // ---- output amplifier
    if (kHs) { hc = 0; for (let x = 0; x < W; x++) { const c = sig[x] + hc; hc = c * kHs; sig[x] = c - hc; } }
    if (kRs) { const a = p.reset, b = 1 - a, g = Math.min(1, sh * 1.6) * Math.min(1, ((.7 - .685 * p.reset) / .55) ** .85); /* the node holds only so much: a fully stuck gate must not just white out */ node = 0; for (let x = 0; x < W; x++) { const q = sig[x]; node = node * kRs + q * g; sig[x] = q * b + node * a; } }
    if (p.echo) { const k = p.echo * .65; for (let x = ec; x < W; x++) sig[x] += k * sig[x - ec]; if (k) { const n = 1 / (1 + k * .7); for (let x = 0; x < W; x++) sig[x] *= n; } }
    if (p.edge) { const k = p.edge * 5; let a = sig[0], b = sig[1]; const f = 1 / (1 + ed * .8), n = W - 1; for (let x = 0; x < n; x += 2) { const q = sig[x], r = sig[x + 1]; a += (q - a) * f; b += (r - b) * f; sig[x] = q + k * (q - a); sig[x + 1] = r + k * (r - b); } }
    if (p.sag) { const k = p.sag * 1.1, f = 1 - sagA; for (let x = 0; x < W; x++) { const q = sig[x]; ref = ref * sagA + q * f; sig[x] = q - k * ref; } }
    let g = gain, off = BLACK + off0 + .5;
    if (p.hum) { const u = Math.sin(6.2832 * (y / H * 1.5 + ph)) + .3 * Math.sin(6.2832 * (y / H * 4.5 + ph * 3)); off += p.hum * 420 * u; g *= 1 - .4 * p.hum * (.6 + .5 * u); }
    if (p.clamp) { let m = 0; for (let x = 0; x < W; x += 16) m += sig[x]; mean = m / (W / 16) * gain; off += p.clamp * (walk - drift * 1.5 + 100); }
    // ---- converter and the bent data wires
    const m = y * W, lut = on ? bus.lut : PLAIN.lut, by = Math.min(BY - 1, y * BY / H | 0);
    let parts = 1; if (stale > 0 && hist) parts = BX;
    for (let n = 0; n < parts; n++) {
      const x0 = parts === 1 ? 0 : seg[n], x1 = parts === 1 ? W : seg[n + 1];
      if (parts > 1 && hash(seed, by, 40 + n) < stale * (.3 + 1.4 * hash(fs, by >> 2, 39))) { // write strobe missed: older picture stays in this burst
        if (hist !== S) { const hw = hist.W, hy = (Math.min(hist.H - 2, (y >> 1) * hist.H / H * 2 | 0) & ~1 | y & 1) * hw, r = hw / W; for (let x = x0; x < x1; x++) raw[m + x] = hist.raw[hy + ((x >> 1) * r * 2 & ~1 | x & 1)]; } continue;
      }
      if (!seq || !on) {
        if (wrap) for (let x = x0; x < x1; x++) raw[m + x] = lut[(off + sig[x] * g) & 4095];
        else for (let x = x0; x < x1; x++) { const v = off + sig[x] * g; raw[m + x] = lut[v > MAXV ? MAXV : v > 0 ? v | 0 : 0]; }
      } else for (let x = x0; x < x1; x++) {
        let v = (off + sig[x] * g) | 0; v = wrap ? v & 4095 : v < 0 ? 0 : v > MAXV ? MAXV : v; let q = lut[v]; const w = bus.tied[v];
        for (let k = 0; k < divs.length; k++) { const a = divs[k][0], b = divs[k][1]; if ((w >> a) & ~(last >> a) & 1) ff ^= 1 << b; q = (q & ~(1 << b)) | (ff & (1 << b)); } // toggles on each rising edge
        for (let k = 0; k < cuts.length; k++) { const b = cuts[k][1]; q = (q & ~(1 << b)) | (((last >> cuts[k][0]) & 1) << b); } // floating pin follows its neighbour, one clock late
        last = w; raw[m + x] = q;
      }
    }
    if (tick && !(y & 127)) tick(.6 * y / H);
  }
  S.seen = true;
  // ---- frame memory: address wires decide where each pixel is read from
  const mxn = +p.memx, myn = +p.memy, op = p.memop, moved = mxn || myn, nx = 1 << mxn, ny = 1 << myn, edgeAt = (i, n, L) => 2 * Math.round(i * L / n / 2);
  // Where address `v` of `L` lands when wire `n` is bent. `other` is the crossing wire's level.
  const bent = (v, n, L, other) => {
    if (n < 2) return v; const i = Math.min(n - 1, v * n / L | 0); let b = edgeAt(i, n, L), k = i; if (v < b) { k = i - 1; b = edgeAt(k, n, L); } else if (k < n - 1 && v >= edgeAt(k + 1, n, L)) { k++; b = edgeAt(k, n, L); }
    let r = v - b, z = k; const size = edgeAt(k + 1, n, L) - b;
    if (op === 'stuck') z = k & ~1; else if (op === 'swap') z = k ^ 1; else if (op === 'cross') z = (k & ~1) | other; else if (k & 1) { z = k - 1; r = (size - 2 - (r & ~1)) + (r & 1); if (r < 0) r = 0; }
    return Math.min(L - 1, edgeAt(z, n, L) + r);
  };
  if (moved) for (let x = 0; x < W; x++) { S.mx0[x] = bent(x, nx, W, 0); S.mx1[x] = bent(x, nx, W, 1); S.sel[x] = (x * Math.max(2, ny) / W | 0) & 1; }
  function fetch(y, dst) { // one row of the picture as the processor receives it, with a mirrored pixel each side
    const on = contact[Math.min(REFH - 1, y * sv | 0)];
    if (moved && on) {
      const ra = bent(y, ny, H, 0) * W, rb = bent(y, ny, H, 1) * W, mx = (y * Math.max(2, nx) / H | 0) & 1 ? S.mx1 : S.mx0, sel = S.sel;
      if (ra === rb) for (let x = 0; x < W; x++) dst[x + 1] = raw[ra + mx[x]]; else for (let x = 0; x < W; x++) dst[x + 1] = raw[(sel[x] ? rb : ra) + mx[x]];
    } else dst.set(raw.subarray(y * W, y * W + W), 1);
    if (burst > 0) { const by = Math.min(BY - 1, y * BY / H | 0), bad = hash(fs, by >> 2, 20) < burst; if (bad) for (let n = 0; n < BX; n++) if (hash(fs, by, 21 + n) < burst * .8) { // burst landed in the wrong page
      const k = (hash(fs, by, 60) * 7 | 0) + 1, z = (n + k) % BX, r = Math.max(0, Math.min(H - 1, y + 2 * Math.round((hash(fs, by >> 1, 61 + n) - .5) * H * .22 * burst / 2))) * W, len = Math.min(seg[n + 1] - seg[n], seg[z + 1] - seg[z]); dst.set(raw.subarray(r + seg[z], r + seg[z] + len), seg[n] + 1); } }
    dst[0] = dst[2]; dst[W + 1] = dst[W - 1];
  }
  // ---- processor: white balance, colour matrix, chroma encoder, gamma table
  const bl = BLACK + p.black * 1500, wr = 2 ** p.wbr, wg = 2 ** p.wbg, wb = 2 ** p.wbb, h = p.hue * Math.PI / 180, c = Math.cos(h) * p.sat, z = Math.sin(h) * p.sat;
  const YUV = [.299, .587, .114, -.147, -.289, .436, .615, -.515, -.1], M = mul3(mul3(inv3(YUV), [1, 0, 0, 0, c, -z, 0, z, c]), mul3(YUV, CCM)), K = 4096 / (MAXV - bl);
  const kr = K * wr / NATIVE[0], kg = K * wg, kb = K * wb / NATIVE[2], m0 = M[0] * kr, m1 = M[1] * kg, m2 = M[2] * kb, m3 = M[3] * kr, m4 = M[4] * kg, m5 = M[5] * kb, m6 = M[6] * kr, m7 = M[7] * kg, m8 = M[8] * kb;
  const [T0, T1, T2] = S.tone, out = px; // written back over the input: the picture has already been read
  // White balance clips at white, so blown highlights stay white rather than turning pink.
  const hr = bl + 4096 / kr, hg = bl + 4096 / kg, hb = bl + 4096 / kb;
  const c0 = -bl * (m0 + m1 + m2), c1 = -bl * (m3 + m4 + m5), c2 = -bl * (m6 + m7 + m8);
  let [u, m, d] = S.rows; fetch(1, u); fetch(0, m); fetch(1, d);
  for (let y = 0; y < H; y++) {
    let i = y * W * 4;
    const odd = y & 1;
    // Even rows are R G R G, odd rows G B G B. Values under black stay at black.
    for (let x = 1; x <= W; x += 2) {
      let R, G, B, v;
      if (odd) { G = m[x]; R = (u[x] + d[x]) * .5; B = (m[x - 1] + m[x + 1]) * .5; } else { R = m[x]; G = (u[x] + d[x] + m[x - 1] + m[x + 1]) * .25; B = (u[x - 1] + u[x + 1] + d[x - 1] + d[x + 1]) * .25; }
      R = R < bl ? bl : R > hr ? hr : R; G = G < bl ? bl : G > hg ? hg : G; B = B < bl ? bl : B > hb ? hb : B;
      v = c0 + m0 * R + m1 * G + m2 * B; out[i] = T0[v > 4096 ? 4096 : v > 0 ? v | 0 : 0];
      v = c1 + m3 * R + m4 * G + m5 * B; out[i + 1] = T1[v > 4096 ? 4096 : v > 0 ? v | 0 : 0];
      v = c2 + m6 * R + m7 * G + m8 * B; out[i + 2] = T2[v > 4096 ? 4096 : v > 0 ? v | 0 : 0]; out[i + 3] = 255;
      const e = x + 1;
      if (odd) { B = m[e]; G = (u[e] + d[e] + m[x] + m[e + 1]) * .25; R = (u[x] + u[e + 1] + d[x] + d[e + 1]) * .25; } else { G = m[e]; R = (m[x] + m[e + 1]) * .5; B = (u[e] + d[e]) * .5; }
      R = R < bl ? bl : R > hr ? hr : R; G = G < bl ? bl : G > hg ? hg : G; B = B < bl ? bl : B > hb ? hb : B;
      v = c0 + m0 * R + m1 * G + m2 * B; out[i + 4] = T0[v > 4096 ? 4096 : v > 0 ? v | 0 : 0];
      v = c1 + m3 * R + m4 * G + m5 * B; out[i + 5] = T1[v > 4096 ? 4096 : v > 0 ? v | 0 : 0];
      v = c2 + m6 * R + m7 * G + m8 * B; out[i + 6] = T2[v > 4096 ? 4096 : v > 0 ? v | 0 : 0]; out[i + 7] = 255;
      i += 8;
    }
    const s = u; u = m; m = d; d = s; if (y < H - 1) fetch(y + 2 < H ? y + 2 : H - 2, d);
    if (tick && !(y & 127)) tick(.6 + .4 * y / H);
  }
  return out;
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && self.addEventListener) {
  let live = newState();
  self.addEventListener('message', ({ data: m }) => {
    try {
      const px = new Uint8ClampedArray(m.buf), tick = m.full ? v => self.postMessage({ type: 'progress', v }) : null;
      if (m.full) bend(px, m.w, m.h, m.p, { full: true, seed: m.seed, tick, last: live.last, prev: live });
      else bend(px, m.w, m.h, m.p, { state: live, live: true, seed: m.seed, frame: m.frame });
      self.postMessage({ full: m.full, buf: px.buffer, w: m.w, h: m.h }, [px.buffer]);
    } catch (e) { self.postMessage({ type: 'error', full: m.full, msg: String(e && e.message || e) }); }
  });
}
if (typeof module !== 'undefined') module.exports = { bend, buildBus, newState, DEF };
