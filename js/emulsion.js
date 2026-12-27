// Crystal film. Light enters a coated film as a spectrum, is absorbed layer by layer, reflects off the back of the base,
// wakes individual silver halide crystals, and those are developed into dye clouds and read by a scanner or printed on paper.
// Grain, halation, edge effects and colour come out of that chain; none of them is laid over the picture.
//
// How sure the numbers are:
// - Textbook: Beer-Lambert absorption, Fresnel and total internal reflection, black-body light, Poisson photon arrival, about four silver
//   atoms for a developable crystal, inhibitor-releasing couplers, coloured masking couplers.
// - Published standards, rounded: film widths, frame sizes, perforations, base thickness.
// - Typical for the kind of film, chosen by us: crystal sizes and numbers, layer depths, dye and sensitiser spectra (smooth bumps).
// - By eye: tone curves of the print, lab correction, how fast old film fogs, the cross-process shift, dirt.
// No table here was measured from, or copied from a profile of, a real product.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  // ---- film stocks ----
  // cls: fast, medium, slow sublayer: [diameter um, thickness um, crystals per square um, share of the layer's dye, spread of log size, tabular 0..1].
  // grey: photons an average fast crystal absorbs at mid grey. dmax: dye density at full development. con: contrast of the finished picture.
  // tilt, shift: contrast and offset (stops) of r,g,b against the neutral lab setting: the stock's own colour character.
  // scat: sideways scatter, um in the deepest layer. inh: inhibitor strength. mask: orange mask. pan: r,g,b response of a silver stock.
  const NEG = [[1.35, .13, .55, .34, .42, .85], [.75, .15, 1.5, .33, .42, .5], [.4, .3, 4, .33, .45, .1]];
  const FINE = [[.85, .1, 1.3, .3, .38, .85], [.5, .13, 3, .35, .4, .5], [.3, .24, 6.5, .35, .42, .1]];
  const FAST = [[2, .14, .26, .4, .45, .9], [.95, .17, 1, .33, .45, .6], [.45, .33, 3.2, .27, .48, .1]];
  const REV = [[.75, .1, 1.6, .38, .3, .7], [.5, .14, 3, .34, .32, .4], [.33, .26, 5.4, .28, .34, .1]];
  const S = {
    day400: { name: 'Daylight 400', cls: NEG, con: 1.42, inh: 1, tilt: [1, 1, .97], shift: [.05, 0, -.03] },
    warm200: { name: 'Snapshot 200', cls: NEG, con: 1.5, inh: 1.1, tilt: [1.05, 1, .9], shift: [.16, .02, -.2] },
    port160: { name: 'Portrait negative', cls: FINE, grey: 15, con: 1.18, inh: .75, tilt: [.98, 1, .98], shift: [.09, 0, -.05], colour: -.12 },
    cine50: { name: 'Cinema daylight 50', cls: FINE, grey: 14, con: 1.25, inh: 1.1, tilt: [1.05, 1, .93], shift: [.03, 0, 0] },
    cine500: { name: 'Cinema tungsten 500', cls: NEG, con: 1.28, inh: 1, tilt: [.98, 1, 1.03], shift: [0, .02, .05] },
    night800: { name: 'Night tungsten 800', cls: FAST, con: 1.38, inh: 1.1, tilt: [1.03, 1, 1.02], shift: [.02, .02, .04] },
    vivid50: { name: 'Vivid slide 50', cls: REV, rev: 1, grey: 6, dmax: 3.1, con: 1.52, inh: 1.6, mask: 0, tilt: [1, 1, 1], colour: .2 },
    calm100: { name: 'Calm slide 100', cls: REV, rev: 1, grey: 6, dmax: 2.9, con: 1.42, inh: .8, mask: 0, tilt: [1.02, 1, .96], shift: [.05, .01, -.06], colour: -.05 },
    silver100: { name: 'Silver 100', cls: FINE, grey: 14, bw: 1, con: 1.42, inh: .5, pan: [.3, .46, .24] },
    silver400: { name: 'Silver 400', cls: NEG, bw: 1, con: 1.55, inh: .35, pan: [.33, .43, .24], scat: 7 },
    silver3200: { name: 'Silver 3200', cls: FAST, bw: 1, con: 1.55, inh: .2, pan: [.4, .38, .22], scat: 8 },
    ortho: { name: 'Silver, blind to red', cls: NEG, bw: 1, con: 1.5, inh: .3, pan: [.02, .5, .48], scat: 8 },
    line: { name: 'High-contrast line film', cls: [[.5, .16, 4, .4, .18, .2], [.42, .18, 5, .3, .18, .1], [.36, .2, 6, .3, .18, .1]], grey: 7, bw: 1, con: 2.9, inh: .9, pan: [.25, .5, .25], scat: 4 },
  };
  for (const k in S) S[k] = Object.assign({ grey: 21, dmax: 2, tilt: [1, 1, 1], shift: [0, 0, 0], scat: 6, mask: 1, colour: 0 }, S[k]);
  // Frame long and short side, base thickness, film width, gap between frames (um). along: which side of the picture runs along the film.
  // fps: movie sizes only.
  // perf: [size across, size along, spacing (0 = one per frame), distance of its centre from the film edge, both sides?, 1 = on the frame line]. off: picture centre from film centre.
  const F = {
    r8: { name: 'Standard 8 mm', long: 4500, short: 3300, base: 125, wide: 8000, gap: 480, along: 's', perf: [1830, 1270, 0, 1800, 0, 1], off: 1080, fps: 16 },
    s8: { name: 'Super 8', long: 5790, short: 4010, base: 125, wide: 7975, gap: 220, along: 's', perf: [914, 1143, 0, 960, 0, 0], off: 560, fps: 18 },
    m16: { name: '16 mm', long: 10260, short: 7490, base: 125, wide: 15950, gap: 200, along: 's', perf: [1829, 1270, 0, 1815, 1, 1], off: 0, fps: 24 },
    c35: { name: '35 mm cinema', long: 22000, short: 16000, base: 125, wide: 35000, gap: 2600, along: 's', perf: [2800, 1980, 4750, 3400, 1, 0], off: 0, fps: 24 },
    f35: { name: '35 mm still', long: 36000, short: 24000, base: 125, wide: 35000, gap: 2000, along: 'l', perf: [2800, 1980, 4750, 3400, 1, 0], off: 0 },
    m120: { name: '120 roll film', long: 56000, short: 42000, base: 100, wide: 61500, gap: 4500, along: 's', perf: null, off: 0 },
  };
  const opt = o => Object.keys(o).map(k => [k, o[k].name]);
  const controls = [
    { group: 'Film', key: 'stock', label: 'Film', options: opt(S), def: 'day400', help: 'The coating: crystal sizes, layers, dyes and contrast.' },
    { group: 'Film', key: 'format', label: 'Film size', options: opt(F), def: 'f35', help: 'Crystals and glow keep their real size in microns, so on a small frame both look bigger.' },
    { group: 'Film', key: 'crystal', label: 'Crystal size', min: .5, max: 4, step: .05, def: 1, help: 'Diameter of every crystal. Bigger means fewer, so rougher grain. Exposure is corrected for the change in speed.' },
    { group: 'Film', key: 'turb', label: 'Cloudiness', min: 0, max: 3, step: .05, def: 1, help: 'How much the milky layers scatter light sideways. More is softer and sends more light into the glow.' },
    { group: 'Film', key: 'age', label: 'Years expired', min: 0, max: 40, step: 1, def: 0, help: 'Heat and time leave fog on the crystals and make them slower, the blue layer first.' },
    { group: 'Loading', key: 'loaded', label: 'Loaded', options: [['normal', 'Normal'], ['back', 'Backwards']], def: 'normal', help: 'Backwards, light goes through the tinted base and the red layer first. Blue is nearly gone when it reaches its own layer.' },
    { group: 'Loading', key: 'physics', label: 'Physics', options: [['normal', 'Normal'], ['mirror', 'Inverted light and film'], ['swap', 'Inverted light only']], def: 'normal', help: 'What if blue waves were longer than red ones? Inverted, blue light runs deepest and does the glowing. Light only: ordinary film meets that light and mistakes the colours.' },
    { group: 'Glow', key: 'backing', label: 'Back of the film', options: [['remjet', 'Black carbon'], ['layer', 'Dark dye layer'], ['none', 'Nothing']], def: 'layer', help: 'What stops light that went right through. With nothing there it reflects off the back and exposes the film again from behind.' },
    { group: 'Glow', key: 'halo', label: 'Halation', min: 0, max: 4, step: .05, def: 1, help: '1 is what the optics give. Its width follows from the film thickness and film size.' },
    { group: 'Glow', key: 'lamp', label: 'Lamp brightness', min: 0, max: 8, step: .1, def: 3, help: 'A phone picture cuts bright lights off at white. This many stops are given back to them before they reach the film.' },
    { group: 'Glow', key: 'haze', label: 'Lens haze', min: 0, max: 1, step: .02, def: 0, help: 'Light scattered inside old or dirty glass.' },
    { group: 'Camera', key: 'ev', label: 'Exposure', min: -4, max: 4, step: .1, def: 0, help: 'Stops of light reaching the film.' },
    { group: 'Camera', key: 'balance', label: 'Film balance', min: 2800, max: 9000, step: 100, def: 5500, help: 'Colour temperature the film expects. 5500 is daylight, 3200 tungsten. Low numbers turn daylight blue.' },
    { group: 'Camera', key: 'tint', label: 'Green or magenta', min: -1, max: 1, step: .02, def: 0, help: 'Right, the green spike of strip lights. Left, a magenta filter on the lens.' },
    { group: 'Camera', key: 'secs', label: 'Long exposure', min: 0, max: 3, step: .1, def: 0, help: 'Shutter time: 0 is short, 1 ten seconds, 2 a hundred. Slow light is wasted, the shadows lose most and the colour drifts.' },
    { group: 'Camera', key: 'soft', label: 'Lens softness', min: 0, max: 1, step: .02, def: .06, help: 'Blur from a simple lens, strongest in the corners.' },
    { group: 'Camera', key: 'vignette', label: 'Dark corners', min: 0, max: 1, step: .02, def: .12, help: 'Less light reaches the edge of the frame.' },
    { group: 'Development', key: 'process', label: 'Process', options: [['std', 'As intended'], ['bypass', 'Silver left in'], ['cross', 'Wrong chemistry']], def: 'std', help: 'Silver left in skips the bleach, for hard contrast and weak colour. Wrong chemistry swaps the slide and negative baths.' },
    { group: 'Development', key: 'push', label: 'Push', min: -1, max: 3, step: .1, def: 0, help: 'Longer development. A crystal wakes with fewer photons, contrast rises, and so does fog.' },
    { group: 'Development', key: 'inhib', label: 'Inhibitor', min: 0, max: 3, step: .05, def: 1, help: 'A chemical set free where film develops. It drifts tens of microns and holds back its neighbours: crisper edges, cleaner colour.' },
    { group: 'Development', key: 'mask', label: 'Orange mask', min: 0, max: 1, step: .05, def: 1, help: 'Coloured couplers that cancel the impurity of the dyes. The scanner takes the orange out again.' },
    { group: 'Development', key: 'uneven', label: 'Uneven film', min: 0, max: 1, step: .02, def: 0, help: 'Coating, light and chemistry that did not spread evenly.' },
    { group: 'Reading', key: 'read', label: 'Read by', options: [['scan', 'Scanner'], ['paper', 'Print paper']], def: 'scan', help: 'Paper has its own curve and dyes: deeper contrast, warmer white.' },
    { group: 'Reading', key: 'lift', label: 'Scan lift', min: -3, max: 4, step: .1, def: 0, help: 'Stops of brightness added when reading the film. It rescues thin negatives and lifts their grain too.' },
    { group: 'Reading', key: 'contrast', label: 'Contrast', min: .5, max: 1.7, step: .02, def: 1, help: 'Contrast of the scan or the paper grade.' },
    { group: 'Reading', key: 'colour', label: 'Colour strength', min: -1, max: 1, step: .02, def: 0, help: 'How far the reading undoes the overlap of layers and dyes.' },
    { group: 'Reading', key: 'warm', label: 'Paper warmth', min: -1, max: 1, step: .02, def: 0, help: 'Right, a yellowed base. Left, cold white.' },
    { group: 'Reading', key: 'tone', label: 'Silver tone', min: -1, max: 1, step: .02, def: 0, help: 'Black and white only: cold blue-black to sepia.' },
    { group: 'Film strip', key: 'overscan', label: 'Show the strip', options: [['off', 'Picture only'], ['on', 'With film edges']], def: 'off', help: 'Scans past the picture: border, next frame and holes. The glow in the border is light from the picture inside the film.' },
    { group: 'Film strip', key: 'weave', label: 'Gate weave', min: 0, max: 1, step: .02, def: .2, help: 'Movie sizes only: the film sits a little differently for every frame.' },
    { group: 'Film strip', key: 'leak', label: 'Claw leak', min: 0, max: 1, step: .02, def: 0, help: 'Light that gets in through the film holes, or at the edge of a roll.' },
    { group: 'Film strip', key: 'wear', label: 'Scratches and dust', min: 0, max: 1, step: .02, def: 0, help: 'Scratches cut the top layers away first. Dust blocks the lamp.' },
  ];
  const macros = [
    { key: 'light', label: 'Light', less: 'Dark', more: 'Bright', params: { ev: [-1.7, 1.7] } },
    { key: 'contrast', label: 'Contrast', less: 'Gentle', more: 'Hard', params: { contrast: [.66, 1.5], push: [-.5, 1.2] } },
    { key: 'colour', label: 'Colour', less: 'Muted', more: 'Rich', params: { colour: [-.85, .8], inhib: [.2, 2] } },
    { key: 'warmth', label: 'Warmth', less: 'Cool', more: 'Warm', params: { balance: [3600, 8000], warm: [-.5, .6], tone: [-1, .9] } },
    { key: 'glow', label: 'Glow', less: 'Crisp', more: 'Glowing', params: { halo: [0, 3.2], lamp: [1, 6.5], haze: [0, .5], turb: [.3, 1.8] } },
    { key: 'grain', label: 'Crystals', less: 'Tiny', more: 'Huge', params: { crystal: [.5, 3.4] } },
    { key: 'wear', label: 'Wear', less: 'Fresh', more: 'Battered', params: { age: [0, 20], wear: [0, .8], uneven: [0, .6], leak: [0, .6], vignette: [0, .55] } },
  ];
  const DEF = Object.fromEntries(controls.map(c => [c.key, c.def]));
  const full = p => { const q = { ...DEF, ...p }; if (!S[q.stock]) q.stock = 'day400'; if (!F[q.format]) q.format = 'f35'; return q; };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

  // ---- light through the layers ----
  const NL = 36, WL = Array.from({ length: NL }, (_, i) => 380 + i * 10), rise = (l, c, w) => 1 / (1 + Math.exp((c - l) / w)), bump = (l, c, w) => Math.exp(-(((l - c) / w) ** 2) / 2), spec = f => Float64Array.from(WL, f);
  // Any linear RGB as a smooth spectrum: three overlapping bands that add up to flat white, so never negative. Plausible, not unique.
  const BASIS = [spec(l => rise(l, 583, 9)), spec(l => rise(l, 490, 9) - rise(l, 583, 9)), spec(l => 1 - rise(l, 490, 9))];
  const planck = (nm, T) => nm ** -5 / (Math.exp(1.4388e7 / (nm * T)) - 1);
  // Absorbance of each layer. Every silver halide layer sees blue by itself; sensitising dyes add green or red. That is why a yellow filter
  // layer sits under the blue one, and why film loaded backwards goes so wrong.
  const OWN = l => 1 - rise(l, 488, 11);
  const LAY = {
    b: spec(l => .7 * OWN(l) + .2 * bump(l, 468, 16)), g: spec(l => .34 * OWN(l) + .8 * bump(l, 549, 26) + .2 * bump(l, 515, 18)), r: spec(l => .3 * OWN(l) + .42 * bump(l, 645, 24) + .24 * bump(l, 602, 20)),
    y: spec(l => 1.7 * (1 - rise(l, 494, 8))), tint: spec(l => .1 + .4 * (1 - rise(l, 572, 16)) + .25 * (1 - rise(l, 500, 14))),
  };
  const BACK = { remjet: spec(() => 2.6), layer: spec(l => .62 - .16 * rise(l, 620, 20)), none: spec(() => 0) };
  // How light that went through comes back: diffuse light meets the back of the base at angle t and lands 2*thickness*tan(t) away.
  // Falling per unit area it goes as cos(t)^4 times the Fresnel reflectance, which jumps to 1 past the critical angle (41 degrees).
  const N = 1.52, fresnel = c => { const s = N * Math.sqrt(1 - c * c); if (s >= 1) return 1; const q = Math.sqrt(1 - s * s), a = (N * c - q) / (N * c + q), b = (c - N * q) / (c + N * q); return (a * a + b * b) / 2; };
  function returned(T, D, turb) { // -> {energy, ring samples x,y,weight in um}
    const ns = 240, top = 1.36, prof = [], wide = .55 + .25 * Math.min(2, turb); let sum = 0, all = 0;
    for (let i = 0; i < ns; i++) { const t = (i + .5) / ns * top, c = Math.cos(t), e = c * Math.sin(t) * Math.exp(-((t / wide) ** 2) / 2); all += e;
      let k = e * fresnel(c) * 10 ** (-2 * D / c); for (let b = 1; b <= 3; b++) { prof.push([2 * T * Math.tan(t) * b, k]); sum += k; k *= fresnel(c) * .3 * 10 ** (-2 * D / c); } } // up to three trips; on the way only part leaves the layers again
    const cut = [0, .3, .72, 1.04, 1.3, 1.72, 2.2, 2.8, 3.6, 4.8, 7], R = 2 * T * Math.tan(Math.asin(1 / N)), num = [3, 8, 14, 15, 16, 14, 14, 14, 14, 14], out = []; // the last five rings are drawn on a coarser grid
    num.forEach((n, j) => { let w = 0, r = 0; for (const [a, k] of prof) if (a >= cut[j] * R && (a < cut[j + 1] * R || j === 9)) { w += k; r += k * Math.min(a, 7 * R); } r = w ? r / w : 0; for (let i = 0; i < n; i++) { const a = 6.2831853 * (i + j * .37) / n; out.push(r * Math.cos(a), r * Math.sin(a), w / n / (sum || 1)); } });
    return { energy: sum / all, ring: new Float32Array(out), radius: R };
  }
  // Because everything up to exposure is linear in light, the whole spectral path collapses to two 3x3 matrices: scene r,g,b to the exposure
  // of the r,g,b layers from the front (M) and from behind (H).
  // Loaded backwards, a dark backing would face the lens and swallow most of the light; that loss is left out.
  function path(p, neutral) {
    const st = S[p.stock], inv = p.physics !== 'normal' && !(neutral && p.physics === 'swap'), back = p.loaded === 'back' && !neutral, bal = neutral ? 5500 : p.balance, D = BACK[p.backing];
    const lit = spec(l => (planck(l, 5500) / planck(l, bal) / (planck(550, 5500) / planck(550, bal))) ** .72 * 2 ** ((neutral ? 0 : p.tint) * (3 * bump(l, 536, 32) - 1.3))); // the lab corrects about a quarter of a wrong balance (by eye)
    const rows = { r: [], g: [], b: [] }, hal = { r: [], g: [], b: [] }, way = back ? ['tint', 'r', 'g', 'y', 'b'] : ['b', 'y', 'g', 'r'], home = back ? ['r', 'g', 'y', 'b'] : ['r', 'g', 'y', 'b'];
    for (let c = 0; c < 3; c++) {
      const I = new Float64Array(NL); for (let i = 0; i < NL; i++) { const j = inv ? NL - 1 - i : i; I[i] = BASIS[c][j] * lit[j]; }
      const go = (I, order, to, k, slant = 1) => { for (const n of order) { let s = 0; for (let i = 0; i < NL; i++) { const t = 10 ** (-LAY[n][i] * slant); s += I[i] * (1 - t); I[i] *= t; } if (to[n]) to[n][c] = s * k; } };
      let B; if (back) { B = I.map((x, i) => x * 10 ** (-2 * LAY.tint[i])); go(I, way, rows, 1); go(B, home, hal, .22); } // the milky layers throw some light back into the base
      else { const J = I.slice(); go(I, way, rows, 1); go(J, way, {}, 0, 1.35); go(J, home, hal, 1.2, 1.7); } // what reflects is scattered light, slanted, so its path through each layer is longer both ways
    }
    // Reverse the order of layers too, and the deepest one now belongs to scene blue.
    const pick = q => { const [r, g, b] = p.physics === 'mirror' ? [q.b, q.g, q.r] : [q.r, q.g, q.b]; return [...r, ...g, ...b]; };
    let M = pick(rows), H = pick(hal); const w = [0, 1, 2].map(i => i);
    if (st.bw) { // one panchromatic coating: the backwards base and the mirrored spectrum still count
      const o = inv ? [2, 1, 0] : [0, 1, 2], t = bal === 5500 ? [1, 1, 1] : [615, 540, 460].map(l => (planck(l, 5500) / planck(l, bal) / (planck(540, 5500) / planck(540, bal))) ** .72), f = back ? [.8, .45, .2] : [1, 1, 1], q = w.map(i => st.pan[o[i]] * t[i] * f[o[i]] * (neutral ? 1 : 2 ** (p.tint * (i === 1 ? 1 : -.6)))); M = [...q, ...q, ...q]; H = M.map(x => x * .28); }
    return { M, H, D: st.bw ? D[27] : D[p.physics === 'normal' ? 27 : 26] };
  }
  function light(p) {
    const ref = path(p, true), now = path(p, false), T = F[p.format].base, st = S[p.stock], gain = [0, 1, 2].map(l => 1 / (ref.M[l * 3] + ref.M[l * 3 + 1] + ref.M[l * 3 + 2])); // layer speeds are coated so that white light of the right colour exposes all three alike
    const ret = returned(T, now.D, p.turb), ev = 2 ** p.ev / .18, k = ret.energy * p.halo * (.55 + .45 * Math.min(2, p.turb));
    const deep = p.physics === 'mirror' !== (p.loaded === 'back') ? [.3, .6, 1] : [1, .6, .3]; // scatter grows with depth
    const loss = [0, 1, 2].map(l => 2 ** (-p.age / 40 * [1.5, 1, 2.6][l]));
    const fog = [0, 1, 2].map(l => .012 * 2 ** (1.1 * p.push) - .012 + p.age / 40 * (st.bw ? .16 : [.13, .17, .3][l]));
    // Reciprocity failure: weak light over a long time loses atoms again before four are together. Exponents typical for colour film.
    const rec = [.075, .055, .1].map(x => 1 + x * p.secs), recg = [.45, .3, .62].map(x => 2 ** (-x * p.secs));
    if (st.bw) { rec.fill(1.07 ** p.secs); recg.fill(2 ** (-.4 * p.secs)); loss.fill(loss[1]); }
    return { M: now.M.map((x, i) => x * gain[i / 3 | 0] * ev), H: now.H.map((x, i) => x * gain[i / 3 | 0] * ev * k), Mref: ref.M.map((x, i) => x * gain[i / 3 | 0]), ring: ret.ring, radius: ret.radius, scat: deep.map(x => x * st.scat * p.turb), loss, fog, rec, recg };
  }

  // ---- crystals ----
  const need = push => clamp(4 - push, 1, 5); // photons turned into silver atoms before a crystal can develop: about four (textbook), fewer when pushed
  // Normal deviate from a 12-bit number, by a simple odd fraction (within 0.025 out to 2.8 sigma). Used the same way on the graphics chip.
  const probit = u => { const t = u - .5, q = t * t; return t * (2.55512 - 16.23864 * q + 24.22392 * q * q) / (1 - 7.11664 * q + 12.48702 * q * q); };
  const sizeOf = (u, sd) => Math.exp(sd * probit(u) - sd * sd / 2);
  const SLAB = .5; // stops of light lost between the top and the bottom of one sublayer
  // Photons caught go with area; small crystals also waste more of them, hence a power a little over two.
  const classes = (st, c) => { const big = st.cls[0][0]; return st.cls.map(([d, t, n, share, sd, tab], i) => { const per = [3, 4, 6][i]; return { d: d * c, t, tab, sd, share, n: n / c / c, per, cell: Math.sqrt(per / n) * c, q: st.grey * (d / big) ** 2.6, R: (d + 1) * Math.sqrt(c) * (c > 1 ? Math.sqrt(c) : 1) }; }); };
  // Chance and spread of the dye one crystal makes, at exposure e (1 = mid grey). Dye goes with crystal area, so do the photons it catches.
  const atLeast = (k, lam) => { let t = Math.exp(-lam), s = 0; for (let i = 0; i < k; i++) { s += t; t *= lam / (i + 1); } return Math.max(0, 1 - s); };
  function yieldOf(c, k, e) {
    const f = Math.floor(k), a = k - f; let m = 0, m2 = 0;
    for (let i = 0; i < 28; i++) { const v = (i + .5) / 28, w = 6 * v * (1 - v), s = sizeOf(v * v * (3 - 2 * v), c.sd); for (let j = 0; j < 3; j++) { const lam = e * c.q * s * 2 ** (-SLAB * (j + .5) / 3), q = a > 0 ? atLeast(f, lam) * (1 - a) + atLeast(f + 1, lam) * a : atLeast(f, lam); m += w * s * q; m2 += w * s * s * q; } }
    return [m / 84, m2 / 84];
  }
  const TN = 256, LO = -12, HI = 11; let chemKept = { key: '' };
  function chemistry(p) { // per class: mean and mean square of the dye from one crystal against log2 exposure
    const key = [p.stock, p.push].join(); if (chemKept.key === key) return chemKept;
    const cls = classes(S[p.stock], 1), k = need(p.push), m = cls.map(() => new Float32Array(TN)), m2 = cls.map(() => new Float32Array(TN)), mean = new Float32Array(TN);
    for (let i = 0; i < TN; i++) cls.forEach((c, j) => { const [a, b] = yieldOf(c, k, 2 ** (LO + (HI - LO) * i / (TN - 1))); m[j][i] = a; m2[j][i] = b; mean[i] += c.share * a; });
    const at = (t, e) => { const x = clamp((Math.log2(Math.max(e, 1e-9)) - LO) / (HI - LO) * (TN - 1), 0, TN - 1.001), i = x | 0; return lerp(t[i], t[i + 1], x - i); };
    return chemKept = { key, m, m2, mean, X: e => at(mean, e), at };
  }
  // What a pixel um wide averages. A cloud is a soft blob of radius R; crystals sit in cells that each hold the same number, so part of the
  // chance in their positions is missing. Returns the variance factors for one class: var = v * noise + m^2 * placing.
  const blob = t => t <= -1 ? 0 : t >= 1 ? 1 : .5 + .75 * t - .25 * t * t * t; // running total of the cloud's profile
  function aperture(c, um, sg = 0) { // sg: scanner blur in pixels; then the factors are those that come out right after that blur
    const k = sg ? Math.exp(-.5 / (sg * sg)) : 0, K = [k, 1, k].map(x => x / (1 + 2 * k));
    if (homeOnly(c, um)) return { noise: 1 / (c.n * um * um), place: 0, sig: um / Math.sqrt(12) };
    const n = 96, half = um * (k ? 1.5 : .5) + c.R, dx = 2 * half / n, w = Array.from({ length: n }, (_, i) => { const x = -half + (i + .5) * dx; return K.reduce((s, q, j) => { const y = x + (j - 1) * um; return s + (q ? q * (blob((y + um / 2) / c.R) - blob((y - um / 2) / c.R)) / um : 0); }, 0); });
    let a0 = 0, same = 0; for (let l = 0; l < n && l * dx < Math.max(c.cell, dx * 1.01); l++) { let a = 0; for (let i = 0; i + l < n; i++) a += w[i] * w[i + l]; a *= dx; if (!l) a0 = a; same += a * Math.max(0, 1 - l * dx / c.cell) * dx * (l ? 2 : 1); }
    const sig = Math.sqrt(c.R * c.R / 5 + um * um / 12), near = Math.exp(-((um / sig) ** 2) / 4), kept = K[1] ** 2 + 2 * K[0] ** 2 + 4 * K[0] * K[1] * near + 2 * K[0] ** 2 * near ** 4, f = 1 / (c.n * kept * kept); // kept: how much of the drawn noise the same blur leaves
    return { noise: a0 * a0 * f, place: Math.max(0, a0 * a0 - (same / c.cell) ** 2) * f, sig };
  }
  // Slow crystals are tiny and make tiny clouds. Once a pixel is much larger, each one's dye all goes to the pixel its cell is centred in.
  const homeOnly = (c, um) => um > 5 * c.R && c.per === 6;
  const scanBlur = (um, big) => Math.min(big ? .66 : .4, 8 / um + .1); // scanner lens, in pixels: about 8 um, or two thirds of a pixel when pixels are coarser
  function statistics(p, um, sg) { // table rows r,g,b: mean, variance from fast crystals, variance from the rest
    const ch = chemistry(p), cls = classes(S[p.stock], p.crystal), ap = cls.map(c => aperture(c, um, sg)), t = new Float32Array(TN * 4);
    for (let i = 0; i < TN; i++) { t[i * 4] = ch.mean[i]; cls.forEach((c, j) => { const m = ch.m[j][i]; t[i * 4 + (j ? 2 : 1)] += c.share ** 2 * (ap[j].noise * (ch.m2[j][i] - m * m) + ap[j].place * m * m); }); }
    const wide = cls.slice(1).reduce((s, c, j) => { const v = c.share ** 2 * ap[j + 1].noise; return [s[0] + v * ap[j + 1].sig, s[1] + v]; }, [0, 0]);
    return { t, sig: [ap[0].sig, wide[0] / wide[1]], cls, ap };
  }

  // The same integer hash as the shader, for the checks in test.js.
  const mul = Math.imul, pcg = (x, y, z) => { x = mul(x, 1664525) + 1013904223 | 0; y = mul(y, 1664525) + 1013904223 | 0; z = mul(z, 1664525) + 1013904223 | 0; x = x + mul(y, z) | 0; y = y + mul(z, x) | 0; z = z + mul(x, y) | 0; x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16; x = x + mul(y, z) | 0; y = y + mul(z, x) | 0; z = z + mul(x, y) | 0; return [x >>> 0, y >>> 0, z >>> 0]; };
  const idOf = (layer, cls, i, salt) => (salt * 4096 + layer * 1024 + cls * 256 + i) | 0;
  function crystalAt(c, k, e, x, y, id) { // -> [developed, relative area]
    const h = pcg(x, y, id), u = [(h[0] >>> 16) + .5, (h[0] & 65535) + .5, (h[1] >>> 16) + .5, (h[1] & 65535) + .5].map(v => v / 65536), pick = ((h[2] & 4095) + .5) / 4096, f = Math.floor(k), a = k - f, K = f + (pick < a ? 1 : 0);
    let luck = 1; for (let i = 0; i < Math.min(K, 4); i++) luck *= u[i]; if (K > 4) luck *= a > 0 ? pick / a : pick;
    const s = sizeOf(((h[2] >>> 20) + .5) / 4096, c.sd), lam = e * c.q * s * 2 ** (-SLAB * ((h[2] >>> 12 & 255) + .5) / 256); return [luck > Math.exp(-lam), s];
  }
  // Every crystal in side*side pixels at one even exposure, against the statistics.
  function prove(params, e, um, side) {
    const p = full(params), st = statistics(p, um), k = need(p.push), ch = chemistry(p), out = []; let visited = 0;
    for (let py = 0; py < side; py++) for (let px = 0; px < side; px++) { let x = 0;
      st.cls.forEach((c, j) => { const home = homeOnly(c, um), r = home ? 0 : c.R, X0 = px * um, Y0 = py * um, a = home ? v => Math.ceil(v / c.cell - .5) : v => Math.floor(v / c.cell), x0 = a(X0 - r), y0 = a(Y0 - r), x1 = home ? a(X0 + um) - 1 : a(X0 + um + r), y1 = home ? a(Y0 + um) - 1 : a(Y0 + um + r); let s = 0, cells = 0;
        for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { cells++; for (let i = 0; i < c.per; i++) { visited++; const id = idOf(0, j, i, 7), [on, z] = crystalAt(c, k, e, cx + 65536, cy + 65536, id); if (!on) continue; if (home) { s += z; continue; }
          const h = pcg(cx + 65536 ^ 0x2545f491, cy + 65536, id), qx = (cx + h[0] / 4294967296) * c.cell - X0 - um / 2, qy = (cy + h[1] / 4294967296) * c.cell - Y0 - um / 2, f = q => (blob((um / 2 - q) / c.R) - blob((-um / 2 - q) / c.R)) / um; s += z * f(qx) * f(qy); } }
        x += c.share * (home ? s / (cells * c.per) : s / c.n); }); out.push(x); }
    const mean = out.reduce((a, b) => a + b) / out.length, sd = Math.sqrt(out.reduce((a, b) => a + (b - mean) ** 2, 0) / (out.length - 1)), at = o => { const f = clamp((Math.log2(e) - LO) / (HI - LO) * (TN - 1), 0, TN - 1.001), i = f | 0; return lerp(st.t[i * 4 + o], st.t[i * 4 + 4 + o], f - i); };
    return { mean, sd, wantMean: ch.X(e), wantSd: Math.sqrt(at(1) + at(2)), visited };
  }

  // ---- development chemistry and reading ----
  // How much each developing layer holds back the others (rows: held back r,g,b; columns: source). Neighbours in the stack feel it most.
  const hold = (st, p) => { const k = st.inh * p.inhib, near = p.physics === 'mirror' ? [.1, .26, .05, .24, .1, .2, .05, .22, .1] : [.1, .24, .05, .24, .1, .22, .06, .26, .1]; return st.bw ? [.22 * k, 0, 0, 0, .22 * k, 0, 0, 0, .22 * k] : near.map(x => x * k); };
  const DYE = [spec(l => bump(l, 657, 48) + .1 * bump(l, 540, 60) + .09 * bump(l, 420, 40)), spec(l => bump(l, 541, 30) + .24 * bump(l, 432, 34) + .07 * bump(l, 640, 40)), spec(l => bump(l, 446, 34) + .07 * bump(l, 530, 30))];
  const EYE = { scan: [spec(l => bump(l, 645, 15)), spec(l => bump(l, 541, 14)), spec(l => bump(l, 455, 14))], paper: [spec(l => bump(l, 682, 18)), spec(l => bump(l, 550, 15)), spec(l => bump(l, 474, 15))] };
  const inv3 = m => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(x => x / D); };
  const LG = 17, UP = 1.15; // table steps per dye, and the most dye it covers
  function reader(p, L) {
    const st = S[p.stock], ch = chemistry(p), ref = p.push ? chemistry({ ...p, push: 0 }) : ch; chemKept = ch;
    const K = hold(st, p), rev = p.process === 'cross' ? !st.rev : !!st.rev, eye = EYE[p.read].map(e => e.map(x => x / e.reduce((a, b) => a + b))), dm = st.dmax, mask = rev || p.process === 'cross' ? 0 : p.mask * st.mask, grow = 1 + .13 * p.push, silver = p.process === 'bypass' ? .5 : 0;
    const held = x => x.map((v, i) => v * Math.exp(-(K[i * 3] * x[0] + K[i * 3 + 1] * x[1] + K[i * 3 + 2] * x[2])));
    const used = x => (1 - Math.exp(-.9 * x)) / (1 - Math.exp(-.9)); // coupler runs short where a lot has developed
    // Light left after one dye at amount x, by wavelength. Couplers not yet used keep their own colour: that is the orange mask.
    const veil = (d, x, g) => { let a = used(x * g); if (rev) a = Math.max(0, 1 - a); const own = [.24 * .2, .24, 0][d] * mask; return WL.map((l, i) => { const m = own ? (1 - Math.min(1, a)) * (d === 1 ? .24 * bump(l, 432, 34) + .07 * bump(l, 640, 40) : .1 * bump(l, 540, 60) + .09 * bump(l, 420, 40)) * dm * mask : 0; return 10 ** -(a * dm * DYE[d][i] + m); }); };
    const read = (tr, ag) => eye.map(e => { let s = 0; for (let i = 0; i < NL; i++) if (e[i] > 1e-4) s += e[i] * tr[0][i] * tr[1][i] * tr[2][i]; return (st.bw ? 0 : -Math.log10(s)) + ag; });
    const metal = (x, g, k) => k * dm * (rev ? 3 - x.reduce((a, b) => a + Math.min(1, used(b * g)), 0) : x.reduce((a, b) => a + used(b * g), 0)) / 3;
    const meas = (x, g, k) => read(x.map((v, d) => veil(d, v, g)), st.bw ? metal(x, g, 1) : metal(x, g, k)), sign = rev ? -1 : 1, X3 = (c, e) => held(e.map(c.X)), stop = s => [s, s, s].map(v => 2 ** v);
    // The lab sets up once on fresh film, normally loaded and developed: grey to grey, one stop to one stop, and partly undoes the overlap of
    // layers and dyes. Everything unusual (backwards, inverted, pushed, old) then passes through that same setting.
    const J = new Array(9), a0 = X3(ref, [1, 1, 1]); for (let l = 0; l < 3; l++) { const hi = [1, 1, 1], lo = [1, 1, 1]; hi[l] = 2 ** .8; lo[l] = 2 ** -.8; const a = meas(X3(ref, hi), 1, 0), b = meas(X3(ref, lo), 1, 0); for (let c = 0; c < 3; c++) J[c * 3 + l] = sign * (a[c] - b[c]) / 1.6; }
    const JM = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) JM[r * 3 + c] = J[r * 3] * L.Mref[c] + J[r * 3 + 1] * L.Mref[3 + c] + J[r * 3 + 2] * L.Mref[6 + c];
    const am = clamp(.84 + st.colour * .4 + p.colour * (p.colour < 0 ? .8 : .3), 0, 1.35), Cm = st.bw ? null : inv3(JM.map((v, i) => { const r = i / 3 | 0, s = JM[r * 3] + JM[r * 3 + 1] + JM[r * 3 + 2]; return v * am + (i % 4 ? 0 : s * (1 - am)); }));
    const bwk = st.bw ? 1 / (J[0] + J[1] + J[2]) : 0, zero = meas(p.process === 'std' ? a0 : X3(ch, [1, 1, 1]), p.process === 'std' ? 1 : grow, silver);
    const cross = p.process === 'cross', tilt = st.tilt.map((x, i) => x * (cross ? [1.42, 1.22, .72][i] : 1)), shift = st.shift.map((x, i) => x + (cross ? [-.25, .16, .1][i] : 0));
    let con = st.con * p.contrast * (p.read === 'paper' ? 1.16 : 1) * (silver ? .82 : 1); const tone = d => 1 / (1 + 2 ** (-con * d));
    const stops = R => { const q = R.map((v, i) => sign * (v - zero[i])); return st.bw ? q.map(v => v * bwk) : [0, 1, 2].map(i => Cm[i * 3] * q[0] + Cm[i * 3 + 1] * q[1] + Cm[i * 3 + 2] * q[2]); };
        const dark = stops(meas([0, 0, 0], 1, silver)), aged = stops(meas(X3(ref, L.fog), grow, silver)), lite = stops(meas(X3(ref, stop(3.6)), 1, silver));
    con = Math.max(con, 2.62 / Math.max(.8, Math.min(...lite.map((v, i) => v * tilt[i])))); // film with a short range needs a steeper reading to reach white
    // Bare film reads as black, a bright white three and a half stops over grey as white; the offset is then found that keeps mid grey at 0.18.
    const set = [0, 1, 2].map(i => { const d0 = tilt[i] * lerp(dark[i], Math.max(dark[i], aged[i]), .55), d1 = tilt[i] * lite[i]; let a = -12, b = 6; for (let n = 0; n < 40; n++) { const m = (a + b) / 2, l = tone(d0 + m); if ((tone(m) - l) / (tone(d1 + m) - l) > .18) b = m; else a = m; } const lo = tone(d0 + a); return [a, lo, 1 / (tone(d1 + a) - lo)]; }); // the scanner chases about half of any fog
    const paper = p.read === 'paper', ink = paper ? [.011, .011, .012] : [.0025, .0025, .003], wht = paper ? [.96, .945, .905] : [1, 1, 1], w = p.warm, tint = w > 0 ? [1, 1 - .13 * w, 1 - .4 * w] : [1 + .16 * w, 1 + .04 * w, 1], ag = st.bw ? [1 - .16 * p.tone * (p.tone < 0 ? .7 : 1), 1, 1 + .34 * p.tone * (p.tone < 0 ? .5 : 1)] : [1, 1, 1];
    const out = new Float32Array(LG * LG * LG * 4), V = [0, 1, 2].map(d => Array.from({ length: LG }, (_, i) => veil(d, i / (LG - 1) * UP, grow))), U = Array.from({ length: LG }, (_, i) => Math.min(1, used(i / (LG - 1) * UP * grow)));
    for (let b = 0; b < LG; b++) for (let gg = 0; gg < LG; gg++) for (let r = 0; r < LG; r++) {
      if (st.bw && (gg !== r || b !== r)) continue;
      const k3 = (U[r] + U[gg] + U[b]) / 3, m = (st.bw ? 1 : silver) * dm * (rev ? 1 - k3 : k3), d = stops(read([V[0][r], V[1][gg], V[2][b]], m)), at = (b * LG + r + gg * LG * LG) * 4;
      for (let i = 0; i < 3; i++) out[at + i] = con * (tilt[i] * d[i] + shift[i] + p.lift + set[i][0]); } // log2 of the odds of white; smooth in the dyes, so few steps are enough
    if (st.bw) for (let b = 0; b < LG; b++) for (let gg = 0; gg < LG; gg++) for (let r = 0; r < LG; r++) for (let i = 0; i < 3; i++) out[(b * LG + r + gg * LG * LG) * 4 + i] = out[(r * LG + r + r * LG * LG) * 4 + i];
    const fin = { lo: set.map(q => q[1]), sc: set.map(q => q[2]), ink, wht: wht.map((x, i) => x * tint[i]), ag, imp: paper && !st.bw ? .05 : 0 };
    const print = x => { // the shader's reading, for tests: dye of the three layers to sRGB 0..1
      const q = held(x).map(v => clamp(v / UP, 0, 1) * (LG - 1)), L3 = [0, 0, 0]; for (let k = 0; k < 8; k++) { let w = 1; const ix = q.map((v, d) => { const i = Math.min(LG - 2, v | 0), on = k >> d & 1; w *= on ? v - i : 1 - v + i; return i + on; }); for (let i = 0; i < 3; i++) L3[i] += w * out[(ix[2] * LG + ix[0] + ix[1] * LG * LG) * 4 + i]; }
      const z = L3.map((v, i) => fin.ink[i] + (fin.wht[i] - fin.ink[i]) * clamp((1 / (1 + 2 ** -v) - fin.lo[i]) * fin.sc[i], 0, 1) ** fin.ag[i]), g = (z[0] * z[1] * z[2]) ** (fin.imp / 3); return z.map(v => { v = clamp(v ** (1 - fin.imp) * g, 0, 1); return v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055; }); };
    // What the film itself looks like over a lamp, for the microscope: density of each full dye, and of the mask, to r,g,b.
    const dens = f => EYE.scan.map(e => { let s = 0, n = 0; for (let i = 0; i < NL; i++) { s += e[i] * f(i); n += e[i]; } return s / n; }), cols = DYE.map(d => dens(i => d[i] * dm));
    return { lut: out, fin, print, K, rev, film: st.bw ? [dm / 3, dm / 3, dm / 3, dm / 3, dm / 3, dm / 3, dm / 3, dm / 3, dm / 3] : [0, 1, 2].flatMap(c => cols.map(q => q[c])), mask: mask ? dens(i => dm * mask * (.24 * bump(WL[i], 432, 34) + .1 * bump(WL[i], 540, 60) + .09 * bump(WL[i], 420, 40))) : [0, 0, 0] };
  }

  // ---- the film strip ----
  function strip(p, w, h) { // all in um, picture centre at 0,0. ax 0: film runs up and down.
    const f = F[p.format], tall = h > w, a = Math.max(w, h) / Math.min(w, h), long = Math.min(f.long, f.short * a), P = tall ? [long / a, long] : [long, long / a], along = f.along === 'l', ax = along ? (tall ? 0 : 1) : (tall ? 1 : 0), on = p.overscan === 'on', pitch = P[ax ? 0 : 1] + f.gap, wide = f.wide * .992;
    let V = P, vo = [0, 0]; if (on) { const wd = ax ? 1 : 0, r = w / h; V = wd ? [wide * r, wide] : [wide, wide / r]; const k = Math.max(1, P[1 - wd] * 1.04 / V[1 - wd]); V = V.map(x => x * k); vo[wd] = -f.off; }
    return { f, P, V, vo, ax, on, pitch, um: V[0] / w };
  }
  const DEPTH = { b: [1, 7], g: [9, 15], r: [16, 22] }; // um under the surface; the base starts at 23
  const depthOf = p => p.physics === 'mirror' ? { r: DEPTH.b, g: DEPTH.g, b: DEPTH.r } : DEPTH;
  function count(params, w = 4, h = 3) { const p = full(params), s = strip(p, w, h), st = S[p.stock]; return Math.round(classes(st, p.crystal).reduce((a, c) => a + c.n, 0) * (st.bw ? 1 : 3) * s.P[0] * s.P[1]); }

  // ---- shaders ----
  const G = IC.GLSL || '';
  const SEED = G + 'uniform int seed;void main(){ivec2 p=ivec2(gl_FragCoord.xy);o=vec4(gauss3(p,seed),gauss3(p,seed+9).x);}';
  const SMOOTH = 'uniform sampler2D t;uniform ivec2 d;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 a=vec4(0.);for(int i=-4;i<=4;i++)a+=texelFetch(t,(p+d*i)&1023,0)*.398942*exp(-.5*float(i*i));o=a/.53113;}'; // blur of one texel, back to unit variance
  // Light on the film plane at p (um): the picture, its neighbours along the strip, dark film between them.
  const SCENE = G + `uniform sampler2D src;uniform vec2 V,vo,P;uniform float pitch,lamp,vig;uniform int ax,strp;
vec3 bright(vec3 c){c=toLin(c);float m=max(c.r,max(c.g,c.b)),t=clamp((m-.8)/.2,0.,1.);return c*(1.+lamp*t*t*t);}
float gate(vec2 p,float s){vec2 q=abs(p)-P*.5+120.;return 1.-smoothstep(-s,s,length(max(q,0.))+min(max(q.x,q.y),0.)-120.);}
vec3 scene(vec2 p,float s){float m=1.;
 if(strp==1){float a=ax==0?p.y:p.x,n=floor(a/pitch+.5);a-=n*pitch;if(ax==0)p.y=a;else p.x=a;m=gate(p,s);if(m<=0.)return vec3(0.);p.x+=n*P.x*.012;}
 vec2 q=p/P,c=q*P/max(P.x,P.y)*2.;float v=1./(1.+vig*1.5*dot(c,c)*.64);return bright(texture(src,q+.5).rgb)*v*v*m;}`;
  const DOWN = SCENE + 'uniform vec2 cell;uniform int n;void main(){vec3 s=vec3(0.);for(int y=0;y<n;y++)for(int x=0;x<n;x++)s+=scene((uv+((vec2(x,y)+.5)/float(n)-.5)*cell-.5)*V+vo,25.);o=vec4(s/float(n*n),1.);}';
  const NEAR = 56, FAROUT = 70, RINGS = n => `uniform sampler2D t;uniform vec3 k[${n}];uniform vec2 s;void main(){vec3 a=vec3(0.);for(int i=0;i<${n};i++)a+=texture(t,uv+k[i].xy*s).rgb*k[i].z;o=vec4(a,1.);}`, HALO = RINGS(NEAR), WIDE = RINGS(FAROUT);
  const MELT = 'uniform sampler2D t,t2;uniform vec2 d,d2;uniform float two;vec4 m(sampler2D t,vec2 d){vec4 o=texture(t,uv)*.26;for(int i=0;i<8;i++){float a=float(i)*.7853982;o+=texture(t,uv+vec2(cos(a),sin(a))*d*(i%2==0?1.:1.75))*(i%2==0?.12:.065);}return o;}void main(){o=m(t,d);if(two>.5)o+=m(t2,d2);}';
  const GLOW = 'uniform sampler2D t;uniform vec2 d;void main(){vec3 a=vec3(0.);float s=0.;for(int i=-14;i<=14;i++){float x=float(i)/14.,w=.7*exp(-x*x*12.)+.3*exp(-x*x*2.2);a+=texture(t,uv+d*x).rgb*w;s+=w;}o=vec4(a/s,1.);}';
  // Exposure of the three layers at every pixel: lens, sideways scatter, light from behind, stray light, fog and slow-light losses.
  const EXPOSE = SCENE + `uniform sampler2D halo,glow,tile;uniform mat3 M,H;uniform vec3 scat,fog,loss,rec,recg,hz;uniform float um,soft,haze,uneven,leak,wide,off,num;uniform int taps,marks;uniform vec4 pf,pf2,wob;
float holes(vec2 p){ // distance to the nearest film hole. pf: half size across, along, spacing, from edge. pf2: both sides, phase, none
 if(pf2.z>.5)return 1e5;float a=ax==0?p.y:p.x,c=(ax==0?p.x:p.y)+off;a-=pf2.y;a-=floor(a/pf.z+.5)*pf.z;float e=pf2.x>.5?wide*.5-abs(c):wide*.5+c;vec2 q=abs(vec2(e-pf.w,a))-pf.xy+180.;return length(max(q,0.))+min(max(q.x,q.y),0.)-180.;}
int glyph(int d){return d==0?31599:d==1?11415:d==2?29671:d==3?29647:d==4?23497:d==5?31183:d==6?31215:d==7?29257:d==8?31727:31695;}
float stamp(vec2 q,int d){if(q.x<0.||q.y<0.||q.x>=3.||q.y>=5.)return 0.;ivec2 c=ivec2(q);return float((glyph(d)>>(14-c.y*3-c.x))&1);}
float edge(vec2 p){ // numbers, arrows and ticks the maker flashed on the margin; invented, they mean nothing
 float a=ax==0?-p.y:p.x,c=(ax==0?p.x:p.y)+off,e=wide*.5-abs(c),L=pitch*.5,n=floor(a/L);float t=a-n*L;bool far=c>0.;float u=marks==2?260.:marks==3?95.:170.;
 float z=(far?wide*.5-c:wide*.5+c)-u*1.3;if(far)z=u*5.-z;int k=int(num)+int(n);vec2 q=vec2(t/u-4.,z/u);float r=0.;
 if(far){r=max(stamp(q,(k/10)%10),stamp(q-vec2(4.,0.),k%10));vec2 g=q-vec2(9.5,2.5);r=max(r,step(0.,g.x)*step(abs(g.y),2.-g.x));}
 else{float b=floor(q.x);if(b>=0.&&b<26.&&q.y>1.&&q.y<4.)r=step(.42,rand3(ivec2(int(b),k),17).x)*step(q.y,b<1.||b>24.?4.:3.4);}
 return r;}
void main(){
 vec2 p=(uv-.5)*V+vo,c=p/max(P.x,P.y)*2.;float r2=dot(c,c)*.64,sl=soft*(.0007+.0042*r2)*max(P.x,P.y),fz=max(14.,um*.6);
 vec3 sg=sqrt(sl*sl+scat*scat*.35),e;float mx=max(sg.r,max(sg.g,sg.b));
 if(mx<um*.4)e=M*scene(p,fz);
 else{vec3 a=vec3(0.),s=vec3(0.),k=-.5/(sg*sg+1e-3);for(int i=0;i<taps;i++){float f=(float(i)+.5)/float(taps),t=float(i)*2.3999632,r=sqrt(f)*mx*2.1;vec3 w=exp(r*r*k);a+=(M*scene(p+vec2(cos(t),sin(t))*r,fz))*w;s+=w;}e=a/s;}
 if(haze>0.){float m=1.;if(strp==1)m=gate(p,40.);e=mix(e,M*(texture(glow,uv).rgb*hz)*m,haze*.38*m);}
 e+=H*texture(halo,uv).rgb;
 if(leak>0.){float c=(ax==0?p.x:p.y)+off,d=max(0.,pf2.z>.5?wide*.5-abs(c):holes(p)),b=wide*(.022+.02*wob.x),a=(ax==0?p.y:p.x)/max(P.x,P.y);e+=(M*vec3(.95,.36,.07))*leak*(exp(-d/b)+.16*exp(-d/(b*3.2)))*(c<0.?1.:.3)*(.35+.65*smoothstep(-.7,.9,sin(a*4.+wob.y*6.3)));}
 if(marks>0&&strp==1)e+=M*vec3(.34,.16,.03)/(M[0][0]+M[1][0]+M[2][0])*edge(p)*2.2;
 if(uneven>0.){vec2 z=p/max(P.x,P.y);vec3 n=texture(tile,z*.0046+vec2(.31)).rgb;n=mix(n.ggg,n,.45);e*=exp2(uneven*(.62*n+.4*texture(tile,z*vec2(.013,.0021)+.7).a));}
 e=max(e,0.);e=pow(e+1e-6,rec)*recg*loss+fog;o=vec4(min(e,60000.),1.);}`;
  const AT = `uniform sampler2D tab;vec4 look(float e){return texture(tab,vec2((log2(max(e,1e-6))-(${LO}.))/${HI - LO}.*${(TN - 1) / TN}+${.5 / TN},.5));}`;
  // Statistical solver: how much dye the crystals under this pixel make, drawn from the mean and spread that the loop over crystals has.
  // The noise has the reach of a dye cloud seen through one pixel, and new offsets every 157 pixels so it never repeats.
  const GRAIN = `uniform sampler2D tile;uniform vec2 steps;uniform int seed,bw;
vec4 field(vec2 p,float st,int s){vec2 t=p*st+rand3(ivec2(floor(p/157.)),s).xy*1024.,f=fract(t-.5),q=(1.-f)*(1.-f)+f*f+2.*f*(1.-f)*.7788;return texture(tile,t/1024.)/sqrt(q.x*q.y);}
vec3 dyes(vec3 e,vec2 p){
 vec4 r=look(e.r),g=look(e.g),b=look(e.b),n0=field(p,steps.x,seed),n1=field(p,steps.y,seed+71);if(bw==1){n0=n0.rrrr;n1=n1.rrrr;}
 vec3 m=max(vec3(r.x,g.x,b.x),1e-5),v0=vec3(r.y,g.y,b.y),v1=vec3(r.z,g.z,b.z),v=v0+v1,s2=log(1.+v/(m*m));
 vec3 z=(sqrt(v0)*n0.rgb+sqrt(v1)*n1.rgb)/sqrt(max(v,1e-12));return mix(m*exp(sqrt(s2)*z-.5*s2),max(m+sqrt(v)*z,0.),smoothstep(.15,.6,m));}`;
  const DYES = G + AT + GRAIN + 'uniform sampler2D ex;void main(){o=vec4(dyes(texelFetch(ex,ivec2(gl_FragCoord.xy),0).rgb,gl_FragCoord.xy),1.);}';
  // One crystal, from an integer hash of its cell and number: size, depth, luck. It develops when the photons it caught reach its need.
  // The k-th photon has arrived once -log(u1..uk) is below the expected count, which is exact Poisson arrival without counting.
  const CRYSTAL = `uniform vec4 ca[3],cb[3];uniform float need;uniform uint salt; // ca: cell, number per cell, cloud radius, photons at grey. cb: share, size spread, diameter, tabular
float probit(float u){float t=u-.5,q=t*t;return t*(2.55512-16.23864*q+24.22392*q*q)/(1.-7.11664*q+12.48702*q*q);}
uint name(int l,int c,int i){return salt*4096u+uint(l*1024+c*256+i);}
bool wake(uvec3 h,float e,float sd,out float s){
 float pick=(float(h.z&4095u)+.5)/4096.,f=floor(need),a=need-f;int K=int(f)+(pick<a?1:0);
 float u=(float(h.x>>16)+.5)/65536.;if(K>1)u*=(float(h.x&65535u)+.5)/65536.;if(K>2)u*=(float(h.y>>16)+.5)/65536.;if(K>3)u*=(float(h.y&65535u)+.5)/65536.;if(K>4)u*=a>0.?pick/a:pick;
 s=exp(sd*probit((float(h.z>>20)+.5)/4096.)-.5*sd*sd);return u>exp(-e*s*exp2(-${SLAB}*(float((h.z>>12)&255u)+.5)/256.));}`;
  // Crystal solver: visits every crystal whose dye can reach this pixel.
  const VISIT = G + CRYSTAL + `uniform sampler2D ex;uniform vec2 org;uniform float um;uniform int layers;uniform vec3 home;
float blob(float t){t=clamp(t,-1.,1.);return .5+.75*t-.25*t*t*t;}
void main(){vec3 E=texelFetch(ex,ivec2(gl_FragCoord.xy),0).rgb,x=vec3(0.);vec2 lo=org+(gl_FragCoord.xy-.5)*um,mid=lo+.5*um;
 for(int c=0;c<3;c++){float cell=ca[c].x,R=ca[c].z,sd=cb[c].y,z;int per=int(ca[c].y);bool own=home[c]>.5;
  ivec2 a=own?ivec2(ceil(lo/cell-.5)):ivec2(floor((lo-R)/cell)),b=own?ivec2(ceil((lo+um)/cell-.5))-1:ivec2(floor((lo+um+R)/cell));vec3 s=vec3(0.);
  for(int l=0;l<layers;l++){float e=E[l]*ca[c].w,t=0.;
   for(int y=a.y;y<=b.y;y++)for(int k=a.x;k<=b.x;k++)for(int i=0;i<per;i++){uint id=name(l,c,i);
    if(own){if(wake(pcg3(uvec3(uint(k),uint(y),id)),e,sd,z))t+=z;}
    else{uvec3 h=pcg3(uvec3(uint(k)^0x2545f491u,uint(y),id));vec2 d=(vec2(k,y)+vec2(h.xy)/4294967296.)*cell-mid;if(max(abs(d.x),abs(d.y))>.5*um+R)continue;
     if(wake(pcg3(uvec3(uint(k),uint(y),id)),e,sd,z))t+=z*(blob((.5*um-d.x)/R)-blob((-.5*um-d.x)/R))*(blob((.5*um-d.y)/R)-blob((-.5*um-d.y)/R));}}
   s[l]=t;}
  x+=s*cb[c].x/(own?float((b.x-a.x+1)*(b.y-a.y+1)*per):ca[c].y/(cell*cell)*um*um);}
 o=vec4(layers==1?x.rrr:x,1.);}`;
  const SPREAD = 'uniform sampler2D t;uniform vec2 d;void main(){vec3 a=vec3(0.);float s=0.;for(int i=-3;i<=3;i++){float x=float(i),w=exp(-x*x*.24);a+=texture(t,uv+d*x).rgb*w;s+=w;}o=vec4(a/s,1.);}'; // inhibitor drifting
  const LUT = `uniform sampler2D lut;uniform vec3 lo,sc,ink,wht,ag;uniform float imp;vec3 scan(vec3 x){x=clamp(x/${UP},0.,1.)*${LG - 1}.;float b=min(floor(x.b),${LG - 2}.);vec2 p=vec2((x.r+.5+b*${LG}.)/${LG * LG}.,(x.g+.5)/${LG}.);vec3 v=mix(texture(lut,p).rgb,texture(lut,p+vec2(1./${LG}.,0.)).rgb,x.b-b);
 v=ink+(wht-ink)*pow(clamp((1./(1.+exp2(-v))-lo)*sc,0.,1.),ag);v=clamp(pow(v,vec3(1.-imp))*pow(v.r*v.g*v.b,imp/3.),0.,1.);return mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(.0031308,v));}`;
  const READ = SCENE.replace('uniform sampler2D src;', 'uniform sampler2D src,t,held;') + LUT + `uniform mat3 K;uniform vec2 px,sb;uniform float um,wear,off,wide,weft;uniform int rev,dseed;uniform vec4 pf,pf2;
float holes(vec2 p){if(pf2.z>.5)return 1e5;float a=ax==0?p.y:p.x,c=(ax==0?p.x:p.y)+off;a-=pf2.y;a-=floor(a/pf.z+.5)*pf.z;float e=pf2.x>.5?wide*.5-abs(c):wide*.5+c;vec2 q=abs(vec2(e-pf.w,a))-pf.xy+180.;return length(max(q,0.))+min(max(q.x,q.y),0.)-180.;}
vec3 hurt(vec2 p){ // x: how deep a scratch cuts into the layers, y: scratch on the shiny side, z: dust and hair
 vec3 m=vec3(0.);float a=ax==0?p.y:p.x,c=ax==0?p.x:p.y,S=max(V.x,V.y),blur=um*.9+1.5;
 for(int i=0;i<7;i++){vec3 s=rand3(ivec2(i,3),dseed);if(s.x>wear*1.1)continue;vec3 k=rand3(ivec2(i,4),dseed);float x=(s.y-.5)*1.1*(ax==0?V.x:V.y)+S*.0012*sin(a/S*(5.+20.*k.x)+k.y*6.),w=S*(.00016+.0005*k.z*k.z),r=(1.-smoothstep(w,w+blur,abs(c-x)))*min(1.,w*3./um)*smoothstep(.15,.45,.5+.5*sin(a/S*(3.+9.*k.y)+k.x*30.));if(i<4)m.x=max(m.x,r*(.35+.65*s.z));else m.y=max(m.y,r*.5);}
 float g=S/11.;ivec2 id=ivec2(floor(p/g))+99;vec2 f=p-(vec2(id)-99.)*g;vec3 h=rand3(id,dseed+1),k=rand3(id,dseed+2);
 if(h.x<wear*.6){float r=S*(.0004+.0022*k.x*k.x*k.x);vec2 d=f-g*(.15+.7*h.yz);float t=atan(d.y,d.x);r*=1.+.35*sin(t+k.y*6.)+.25*sin(t*2.+k.z*6.);m.z=(1.-smoothstep(r*.6-blur,r+blur,length(d)))*min(1.,r*1.3/um);}
 if(k.y<wear*.09){vec2 d=f-g*.5;float t=k.z*6.28;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;float l=g*.36,y=d.y-l*.4*sin(d.x/l*(1.5+3.*h.y)+k.x*6.),w=S*.0004;m.z=max(m.z,(1.-smoothstep(w,w+blur,abs(y)))*(1.-smoothstep(l*.8,l,abs(d.x)))*min(.8,w*2.5/um));}
 return m;}
void main(){vec2 p=(uv-.5)*V+vo;
 vec3 c=texture(t,uv).rgb,a=texture(t,uv+vec2(px.x,0.)).rgb+texture(t,uv-vec2(px.x,0.)).rgb+texture(t,uv+vec2(0.,px.y)).rgb+texture(t,uv-vec2(0.,px.y)).rgb,x=c*(1.-4.*sb.x-4.*sb.y)+a*sb.x;
 if(sb.y>.004)x+=(texture(t,uv+px).rgb+texture(t,uv-px).rgb+texture(t,uv+vec2(px.x,-px.y)).rgb+texture(t,uv+vec2(-px.x,px.y)).rgb)*sb.y;else x+=a*sb.y;
 vec3 b=texture(held,uv).rgb;x*=exp(-(K*b));vec3 m=vec3(0.);
 if(wear>0.){m=hurt(p);x*=1.-clamp(m.x*3.-vec3(1.6,.75,0.),0.,1.);} // blue layer on top goes first, then green, then red
 vec3 s=scan(x);
 if(wear>0.){vec3 d=rev==1?vec3(.02):vec3(.95,.95,.92);s=mix(s,d,m.y*.55);s=mix(s,d,m.z*.9);}
 if(strp==1){float d=holes(p),w=um*.8+4.;vec3 l=toLin(s);float rim=smoothstep(0.,w*2.,d);l*=mix(.35,1.,rim);l=mix(vec3(1.,.985,.94),l,smoothstep(-w,w,d));l+=vec3(1.,.93,.78)*(.16*exp(-max(d,0.)/(wide*.011))+.028*exp(-max(d,0.)/(wide*.05)));s=toSrgb(l);} // the lamp straight through a hole, and a little of it spilling in the scanner lens
 o=vec4(s+(rand3(ivec2(gl_FragCoord.xy),dseed+9)-.5)/255.,1.);}`;
  // Microscope, dye view: the clouds round a point, crystal by crystal.
  const EYEPIECE = `uniform sampler2D ex;uniform vec2 V,vo,mid;uniform float um;uniform int layers;uniform vec3 on;
vec3 lit(vec2 p){return texture(ex,(p-vo)/V+.5).rgb;}`;
  const CLOUDS = G + CRYSTAL + EYEPIECE + `uniform vec2 size;void main(){vec2 p=mid+(gl_FragCoord.xy-.5*size)*um;vec3 x=vec3(0.);
 for(int c=0;c<3;c++){float cell=ca[c].x,R=sqrt(ca[c].z*ca[c].z+um*um*.6),z;int per=int(ca[c].y);ivec2 a=ivec2(floor((p-R)/cell)),b=ivec2(floor((p+R)/cell));
  for(int l=0;l<layers;l++){if(on[l]<.5)continue;float t=0.;for(int y=a.y;y<=b.y;y++)for(int k=a.x;k<=b.x;k++)for(int i=0;i<per;i++){uint id=name(l,c,i);uvec3 h=pcg3(uvec3(uint(k)^0x2545f491u,uint(y),id));
    vec2 q=(vec2(k,y)+vec2(h.xy)/4294967296.)*cell,d=(q-p)/R;float r=dot(d,d);if(r>=1.)continue;if(wake(pcg3(uvec3(uint(k),uint(y),id)),lit(q)[l]*ca[c].w,cb[c].y,z)){float s=1.-r;t+=z*s*s*(1.+.35*sin(5.*d.x+float(h.z&15u))*sin(5.*d.y+float((h.z>>4)&15u)));}}
   x[l]+=t*.95493/(R*R)*cb[c].x*cell*cell/ca[c].y;}}
 o=vec4(layers==1?x.rrr:x,1.);}`;
  // Clouds to a picture: the same reading as the photo, or the bare film over a lamp.
  const VIEWDYE = LUT + AT + EYEPIECE + `uniform sampler2D t;uniform mat3 K,film;uniform vec3 base;uniform vec2 size;uniform float soft;uniform int bare,rev;
void main(){vec2 p=mid+(gl_FragCoord.xy-.5*size)*um;vec3 x=texture(t,uv).rgb,e=lit(p),b=vec3(look(e.r).x,look(e.g).x,look(e.b).x);if(layers==1)b=b.rrr;x*=exp(-(K*(b*on)));
 vec3 s;if(bare==1){vec3 a=(1.-exp(-.9*x))/.5934,m=(1.-exp(-.9*b))/.5934;if(rev==1){a=max(1.-a,0.)*on;m=max(1.-m,0.)*on;}s=exp(-2.3026*(film*a+base*(1.-min((a.r+a.g+a.b)/3.,1.))-.45*(film*m).g*vec3(1.)));s=pow(min(s,1.),vec3(.4545));}
 else{x=mix(b*exp(-(K*(b*on))),x,soft);s=scan(mix(vec3(rev==1?1.:0.),x,on));} // near by, single clouds swing far past what the scan can show, so the eyepiece lowers the contrast
 vec2 q=abs((p-vo)/V);float m=step(max(q.x,q.y),.5);o=vec4(s*m,1.);}`;
  const SHAPES = `uniform vec3 z0,z1;uniform vec4 slab;uniform vec2 size;uniform int first; // z0,z1: depth range of layers r,g,b. slab: sine, cosine, spacing, half size
const vec3 INK[3]=vec3[3](vec3(1.,.27,.2),vec3(.27,.93,.47),vec3(.27,.47,1.));
// A flat crystal: three long and three short edges, so anything from a triangle to a hexagon; chunky ones are rounded cubes.
float plate(vec2 p,float r,uvec3 h,float tab){float t=float(h.z&1023u)*.0061359,c=cos(t),s=sin(t);p=mat2(c,-s,s,c)*p;vec3 j=vec3((h.z>>10)&127u,(h.z>>17)&127u,(h.z>>24)&127u)/127.;
 vec3 a=vec3(p.y,-.5*p.y+.8660254*p.x,-.5*p.y-.8660254*p.x);
 if(j.x<tab){float cut=1.+.95*j.y*j.y,r1=r*.93/(1.+.32*(cut-1.));vec3 e=a-r1*(.94+.12*j),f=-a-r1*cut*(.95+.1*j.zxy);return max(max(e.x,max(e.y,e.z)),max(f.x,max(f.y,f.z)));}
 vec2 q=abs(p)*vec2(1.,.9+.2*j.y)-r*.62;return length(max(q,0.))+min(max(q.x,q.y),0.)-r*.24;}`;
  // Crystal and stack views, near enough to see single crystals. Layers are drawn from the top down.
  const PLATES = G + CRYSTAL + EYEPIECE + SHAPES + `void main(){vec2 g=(gl_FragCoord.xy-.5*size)*um;vec3 col=vec3(0.);float T=1.;
 for(int n=0;n<layers&&T>.03;n++){int l=layers==1?0:first==2?2-n:n;if(on[l]<.5)continue;float gap=(float(n)-float(layers-1)*.5)*slab.z;
  for(int c=0;c<3&&T>.03;c++){float cell=ca[c].x,D=cb[c].z,z;int per=int(ca[c].y);float d0=(float(c)/3.)*(z1[l]-z0[l]),d1=d0+(z1[l]-z0[l])/3.;
   float r=D*1.15+um,top=(g.y-(gap+d0)*slab.x)/slab.y,bot=(g.y-(gap+d1)*slab.x)/slab.y;ivec2 a=ivec2(floor((mid+vec2(g.x,bot)-r)/cell)),b=ivec2(floor((mid+vec2(g.x,top)+r)/cell));b.y=min(b.y,a.y+48);
   for(int y=a.y;y<=b.y;y++)for(int k=a.x;k<=b.x;k++)for(int i=0;i<per;i++){uint id=name(l,c,i);uvec3 h=pcg3(uvec3(uint(k)^0x2545f491u,uint(y),id)),w=pcg3(uvec3(uint(k),uint(y),id));
     float dz=float((w.z>>12)&255u)/256.;vec2 q=(vec2(k,y)+vec2(h.xy)/4294967296.)*cell,e=q-mid;if(max(abs(e.x),abs(e.y))>slab.w)continue;
     vec2 d=vec2(g.x-e.x,(g.y-(gap+mix(d0,d1,dz))*slab.x-e.y*slab.y)/max(slab.y,.22));if(dot(d,d)>r*r*1.7)continue;
     bool dev=wake(w,lit(q)[l]*ca[c].w,cb[c].y,z);float R=.5*D*sqrt(z),s=plate(d,R,h,cb[c].w),m=clamp(.5-s/um,0.,1.);if(m<=0.)continue;
     float deep=1.-.35*(float(c)+dz)/3.,rim=smoothstep(-R*.28-um,0.,s),fac=float((h.z>>5)&31u)/31.;vec3 ink=layers==1?vec3(.86,.84,.8):INK[l];
     float inner=cb[c].w>.3?smoothstep(.05,.0,abs(s+R*.42)/R)*.35:0.;
     vec3 k3;float al;if(dev){vec2 f=d/R*4.+float(h.z&63u);float fil=.5+.5*sin(f.x*2.1+2.3*sin(f.y*1.7))*sin(f.y*2.3+1.9*sin(f.x*1.3));k3=ink*(.62+.3*fac+.28*fil)*deep+vec3(.3)*(rim*.6+inner);al=layers>1&&on.r+on.g+on.b>2.?.68:.93;}
     else{k3=mix(vec3(.5,.52,.56),ink,.35)*(.16+.3*rim+inner*.5)*deep;al=.2+.2*rim;}
     col+=T*m*al*k3;T*=1.-m*al;}
  }}
 float v=length(g/(size*um));o=vec4(pow(col+T*vec3(.012,.012,.016),vec3(.72)),1.);}`;
  // The same two views from further away, where crystals are smaller than a pixel: how much of each layer developed.
  const SHEETS = G + AT + GRAIN + EYEPIECE + SHAPES.replace(/float plate[^]*$/, '') + `void main(){vec2 g=(gl_FragCoord.xy-.5*size)*um;vec3 col=vec3(0.);float T=1.;
 for(int n=0;n<layers;n++){int l=layers==1?0:first==2?2-n:n;if(on[l]<.5)continue;float gap=(float(n)-float(layers-1)*.5)*slab.z;vec2 e=vec2(g.x,(g.y-gap*slab.x)/slab.y);vec2 q=abs((mid+e-vo)/V);
  float edge=slab.w-max(abs(e.x),abs(e.y)),in1=clamp(edge/um+.5,0.,1.)*step(max(q.x,q.y),.5);if(in1<=0.)continue;
  float x=dyes(lit(mid+e),gl_FragCoord.xy+float(l)*311.)[l];vec3 ink=layers==1?vec3(.95,.93,.9):INK[l];float al=slab.x>.01?in1*(.3+.62*min(x*1.4,1.)):in1*.72*min(x*1.5,1.);vec3 k=ink*(.05+1.05*x)+vec3(.12)*max(0.,x-.6);if(slab.x>.01)k+=ink*.35*smoothstep(3.,0.,edge/um);
  col+=T*al*k;T*=1.-al;}
 o=vec4(pow(col*1.12+T*vec3(.012,.012,.016),vec3(.72)),1.);}`;

  // ---- engine ----
  const frac = x => x - Math.floor(x), hash = (x, i) => frac(Math.sin(x * 127.1 + i * 311.7 + 3.3) * 43758.5453);
  const SPARE = ['wear', 'leak', 'weave', 'overscan', 'vignette', 'soft', 'haze', 'uneven']; // settings that do not change a table
  function create(g) {
    let tile = null; const tabs = {}; let seen = null;
    const makeTile = () => { const o = { float: true, repeat: true, nearest: true }, a = g.target(1024, 1024, o), b = g.target(1024, 1024, o); tile = g.target(1024, 1024, { float: true, repeat: true });
      g.draw(SEED, a, { seed: 9173 }); g.draw(SMOOTH, b, { t: a, d: [1, 0] }); g.draw(SMOOTH, tile, { t: b, d: [0, 1] }); a.free(); b.free(); };
    const cut = (t, x, y, a, b, args) => { g.gl.enable(g.gl.SCISSOR_TEST); g.gl.scissor(x, y, a, b); try { g.draw(...args); } finally { g.gl.disable(g.gl.SCISSOR_TEST); } }; // one rectangle of a picture
    // Everything worked out on the processor for one setting. The live picture and each other use keep their own copy.
    function prepare(slot, p, um, sg) {
      const T = tabs[slot] || (tabs[slot] = {}), k = JSON.stringify(p, (n, v) => SPARE.includes(n) ? undefined : v), s = [p.stock, p.push, p.crystal, um.toFixed(3), sg].join();
      if (T.k !== k) { T.L = light(p); T.R = reader(p, T.L); if (T.lut) T.lut.free(); T.lut = g.table(LG * LG, LG, T.R.lut); T.k = k; }
      if (T.s !== s) { T.S = statistics(p, um, sg); if (T.tab) T.tab.free(); T.tab = g.table(TN, 1, T.S.t); T.s = s; }
      return T;
    }
    const drop = slot => { const T = tabs[slot]; if (T) { T.lut && T.lut.free(); T.tab && T.tab.free(); delete tabs[slot]; } };
    // Light on the film, shared by both solvers and the microscope.
    // Split in short pieces, for finished photos; `expose` runs them all at once.
    function* exposing(job, p, T, pre, keep) {
      const { src, w, h } = job, L = T.L, s = strip(p, w, h), f = s.f, cine = f.fps > 0, beat = job.full ? job.seed : cine ? Math.floor(job.time * f.fps) * 7919 + 1 : job.seed;
      const V = s.V.slice(), vo = s.vo.slice(), hs = i => hash(beat % 9973, i); if (cine && p.weave > 0) { if (!s.on) { V[0] *= 1 - .012 * p.weave; V[1] *= 1 - .012 * p.weave; } const a = p.weave * Math.min(s.P[0], s.P[1]) * .011; vo[0] += (hs(1) - .5) * a * (s.ax ? 1 : .5); vo[1] += (hs(2) - .5) * a * (s.ax ? .5 : 1); }
      const um = V[0] / w, cell = job.full ? Math.max(60, um * 1.9) : Math.max(78, um * 2.8), dw = Math.max(8, V[0] / cell), dh = Math.max(8, V[1] / cell), needHalo = L.H.some(x => x > 1e-4), needGlow = p.haze > 0; let down = src, halo = src, glow = src;
      const base = { src, V, vo, P: s.P, pitch: s.pitch, ax: s.ax, strp: s.on ? 1 : 0, lamp: 2 ** p.lamp - 1, vig: p.vignette };
      if (needHalo || needGlow) { down = g.scratch(pre + 'down', dw, dh, { float: true }); g.draw(DOWN, down, { ...base, cell: [1 / down.w, 1 / down.h], n: clamp(Math.ceil(cell / um / 2), 1, 8) }); yield; }
      if (needHalo) { const o = { float: true }, wc = Math.max(140, cell * 1.8), fw = Math.max(6, V[0] / wc), fh = Math.max(6, V[1] / wc), far = g.scratch(pre + 'far', fw, fh, o), out = g.scratch(pre + 'wide', fw, fh, o), raw = g.scratch(pre + 'ring', dw, dh, o), um1 = [1 / V[0], 1 / V[1]], by = r => um1.map(x => x * r); halo = g.scratch(pre + 'halo', dw, dh, o);
        g.draw(MELT, far, { t: down, d: by(100), two: 0 }); g.draw(WIDE, out, { t: far, k: L.ring.subarray(NEAR * 3), s: um1 }); yield; g.draw(HALO, raw, { t: down, k: L.ring.subarray(0, NEAR * 3), s: um1 }); yield; g.draw(MELT, halo, { t: raw, t2: out, d: by(48), d2: by(170), two: 1 }); yield; }
      if (needGlow) { const m = Math.max(V[0], V[1]), a = g.scratch(pre + 'glowa', 128 * V[0] / m, down.h, { float: true }); glow = g.scratch(pre + 'glow', 128 * V[0] / m, 128 * V[1] / m, { float: true }); const R = .13 * Math.max(s.P[0], s.P[1]); g.draw(GLOW, a, { t: down, d: [R / V[0], 0] }); g.draw(GLOW, glow, { t: a, d: [0, R / V[1]] }); }
      const q = f.perf, pf = q ? [q[0] / 2, q[1] / 2, q[2] || s.pitch, q[3]] : [1, 1, 1e5, 0], pf2 = [q ? q[4] : 1, q && q[5] ? s.pitch / 2 : 0, q ? 0 : 1, 0];
      const ex = keep || g.scratch(pre + 'ex', w, h, { float: true });
      const u = { ...base, lamp: Math.min(base.lamp, 1.3) /* the guess only magnifies compression blocks in the picture itself; the glow needs all of it */, halo, glow, tile, M: L.M, H: L.H, scat: L.scat, fog: L.fog, loss: L.loss, rec: L.rec, recg: L.recg, hz: p.physics === 'normal' ? [.95, 1, 1.07] : [1.12, 1, .86], um, soft: p.soft, haze: p.haze, uneven: p.uneven + (p.loaded === 'back' ? .3 : 0), leak: p.leak * p.leak * 9, wide: f.wide, off: f.off,
        num: (job.seed % 29) + 4, taps: job.full ? 24 : 9, marks: p.format === 'm120' ? 2 : p.format === 'm16' ? 3 : cine && p.format !== 'c35' ? 0 : 1, pf, pf2, wob: [hs(3), hs(4), 0, 0] };
      const bands = job.full ? Math.ceil(w * h / 4e5) : 1; for (let i = 0; i < bands; i++) { cut(ex, 0, Math.floor(h * i / bands), w, Math.ceil(h / bands), [EXPOSE, ex, u]); if (i < bands - 1) yield; } // a photo in strips, so no draw is long
      return { ex, V, vo, um, s, base, pf, pf2, beat };
    }
    const expose = (...a) => { const it = exposing(...a); let q; while (!(q = it.next()).done); return q.value; };
    function read(job, p, T, X, dye, pre, out) {
      const { w, h } = job, um = X.um, q = clamp(10 / um, 2, 8), cw = Math.max(4, w / q), chh = Math.max(4, h / q), step = Math.max(1, 15 / (um * q)), a = g.scratch(pre + 'held1', cw, h / Math.min(q, 2), { float: true }), held = g.scratch(pre + 'held', cw, chh, { float: true });
      g.draw(SPREAD, a, { t: dye, d: [step / a.w, 0] }); g.draw(SPREAD, held, { t: a, d: [0, step / held.h] });
      const sg = scanBlur(um, job.full), k1 = Math.exp(-.5 / (sg * sg)), k2 = k1 * k1, kn = 1 + 4 * k1 + 4 * k2;
      return [READ, out || g.scratch(pre + 'out', w, h), { ...X.base, t: dye, held, lut: T.lut, ...T.R.fin, K: T.R.K, px: [1 / w, 1 / h], sb: [k1 / kn, k2 / kn], um, wear: p.wear, off: X.s.f.off, wide: X.s.f.wide, rev: T.R.rev ? 1 : 0, dseed: X.beat % 1000003, pf: X.pf, pf2: X.pf2 }];
    }
    const salt = seed => (seed % 1048573) >>> 0, grit = (T, S0) => ({ ca: T.S.cls.flatMap(c => [c.cell, c.per, c.R, c.q]), cb: T.S.cls.flatMap(c => [c.share, c.sd, c.d, c.tab]) });
    const steps = T => T.S.sig.map(s => { return T.um / s; });

    function render(job) {
      const p = full(job.params), slot = job.full ? 'full' : 'live', pre = job.full ? 'full:emul:' : 'emul:'; if (!tile) makeTile();
      const um0 = strip(p, job.w, job.h).um, T = prepare(slot, p, um0, scanBlur(um0, job.full)), X = expose(job, p, T, pre), dye = g.scratch(pre + 'dye', job.w, job.h, { float: true }); T.um = X.um;
      g.draw(DYES, dye, { ex: X.ex, tab: T.tab, tile, steps: steps(T), seed: X.beat % 1000003, bw: S[p.stock].bw ? 1 : 0 });
      const r = read(job, p, T, X, dye, pre); g.draw(...r); if (job.full) { drop('full'); g.freeScratch('full:emul:dye'); g.freeScratch('full:emul:ex'); } return r[1];
    }

    // Draws rows of tiles. Each piece is a fixed number of crystals to visit; the piece shrinks if one takes much longer than asked and
    // grows while there is time left, so no single draw holds the chip for long.
    function* develop(job) {
      const p = full(job.params), pre = 'dev:emul:', { w, h } = job, mine = []; if (!tile) makeTile();
      const own = (a, b, o) => { const t = g.target(a, b, o); mine.push(t); return t; };
      try {
        const T = prepare('dev', p, strip(p, w, h).um), it = exposing({ ...job, full: true }, p, T, pre, own(w, h, { float: true })); let q, seen = 0; while (!(q = it.next()).done) yield Math.min(.02, .001 * ++seen);
        const X = q.value, dye = own(w, h, { float: true }), um = X.um, layers = S[p.stock].bw ? 1 : 3; T.um = um; for (const k of ['down', 'far', 'wide', 'ring', 'glowa', 'glow', 'halo']) g.freeScratch(pre + k); yield .02;
        const home = T.S.cls.map(c => homeOnly(c, um) ? 1 : 0), each = layers * T.S.cls.reduce((a, c, i) => a + c.n * (home[i] ? um * um : (um + 2 * c.R + c.cell) ** 2), 0); // crystals visited per pixel
        const U = { ex: X.ex, org: [X.vo[0] - X.V[0] / 2, X.vo[1] - X.V[1] / 2], um, layers, home, need: need(p.push), salt: salt(job.seed), ...grit(T) }, box = job.region || [0, 0, w, h]; // region: part of the frame, for tests
        let want = 6e6, x = box[0], y = box[1], row = 0, last = performance.now(), done = 0; const total = box[2] * box[3]; job.work = { perPixel: each, crystals: each * total, pieces: 0 };
        while (y < box[1] + box[3]) {
          const area = clamp(want / each, 256, 512 * 512); if (!row) row = Math.min(clamp(Math.round(Math.sqrt(area) / 8) * 8, 16, 512), box[1] + box[3] - y); const wd = Math.min(clamp(Math.round(area / row / 8) * 8, 16, 1024), box[0] + box[2] - x);
          cut(dye, x, y, wd, row, [VISIT, dye, U]); job.work.pieces++; x += wd; done += wd * row; if (x >= box[0] + box[2]) { x = box[0]; y += row; row = 0; }
          const ms = yield .02 + .94 * done / total, now = performance.now(), dt = now - last, goal = ms > 0 ? ms : 40; last = now; if (dt > goal * 4) want = Math.max(1e6, want * .6); else if (dt < goal * 1.5) want = Math.min(4e7, want * 1.3);
        }
        const out = g.scratch('dev:emulout', w, h), r = read({ ...job, full: true }, p, T, X, dye, pre, out); yield .97; const B = 512; for (let v = 0; v < h; v += B) { cut(out, 0, v, w, Math.min(B, h - v), r); yield .97 + .03 * Math.min(1, (v + B) / h); }
        for (const t of mine.splice(0)) t.free(); return out;
      } finally { for (const t of mine) t.free(); drop('dev'); g.freeScratch(pre); }
    }

    function microscope(job, o = {}) {
      const p = full(job.params), pre = 'scope:emul:', w = Math.round(o.w || 800), h = Math.round(o.h || w), st = S[p.stock], layers = st.bw ? 1 : 3; if (!tile) makeTile();
      const T0 = strip(p, job.w, job.h).um, ex = g.scratch(pre + 'ex', job.w, job.h, { float: true });
      let X = seen; const Tj = prepare('scope', p, T0); if (!X || X.job !== job || X.ex !== ex || X.k !== Tj.k + p.overscan) { X = seen = { ...expose({ ...job, full: true }, p, Tj, pre, ex), job, ex, k: Tj.k + p.overscan }; for (const k of ['down', 'far', 'wide', 'ring', 'glowa', 'glow', 'halo']) g.freeScratch(pre + k); }
      const zoom = clamp(o.zoom || 1, .2, 4000), um = Math.max(X.V[0], X.V[1]) / zoom / Math.max(w, h), view = o.view || 'dye', layer = o.layer || 'all', on = ['r', 'g', 'b'].map(l => st.bw || layer === 'all' || layer === l ? 1 : 0), mid = [X.vo[0] + ((o.x ?? .5) - .5) * X.V[0], X.vo[1] + ((o.y ?? .5) - .5) * X.V[1]];
      const wide = um * Math.max(w, h), dep = depthOf(p), order = ['r', 'g', 'b'], out = g.scratch(pre + 'out', w, h), seed = job.seed % 1000003;
      const say = { ...out, umPerPixel: um, layers: order.filter((_, i) => i < layers).map(k => ({ key: st.bw ? 'all' : k, from: st.bw ? 1 : dep[k][0], to: st.bw ? 8 : dep[k][1] })), base: F[p.format].base };
      const eye = { ex: X.ex, V: X.V, vo: X.vo, mid, layers, on, need: need(p.push), salt: salt(job.seed), ...grit(Tj) };
      const spread = u => { // statistics at this magnification, for views too coarse to show single crystals
        const T = prepare('scopefar', p, u); T.um = u; return { tab: T.tab, tile, steps: steps(T), seed, bw: st.bw ? 1 : 0 }; };
      if (view === 'dye') {
        const near = wide / 520 < p.crystal, dw = near ? clamp(Math.round(wide / (.3 * Math.sqrt(p.crystal))), 64, 440) * w / Math.max(w, h) : w, dh = dw * h / w, dye = g.scratch(pre + 'dye', dw, dh, { float: true }), u = um * w / dye.w, f = spread(u);
        if (near) g.draw(CLOUDS, dye, { ...eye, um: u, size: [dye.w, dye.h] }); else g.draw(FAR, dye, { ...eye, ...f, um: u, size: [dye.w, dye.h] });
        g.draw(VIEWDYE, out, { ...eye, t: dye, tab: f.tab, lut: Tj.lut, ...Tj.R.fin, K: Tj.R.K, film: Tj.R.film, base: Tj.R.mask, um, soft: lerp(1, .5, clamp(1 - Math.log2(um / .12) / 5, 0, 1)), size: [w, h], bare: o.negative ? 1 : 0, rev: Tj.R.rev ? 1 : 0 }); return say;
      }
      const tilt = view === 'stack' ? clamp(o.tilt || 0, 0, 1) : 0, a = tilt * 1.4, ease = Math.min(1, tilt * 4), slab = [Math.sin(a), Math.cos(a), Math.max(9, wide * .3), tilt ? wide * lerp(.75, .34, ease) : 1e9];
      const V = { ...eye, um, size: [w, h], z0: order.map(k => dep[k][0]), z1: order.map(k => dep[k][1]), slab, first: dep.b[0] < dep.r[0] ? 2 : 0 };
      if (um < .42 * p.crystal) g.draw(PLATES, out, V); else g.draw(SHEETS, out, { ...V, ...spread(um) }); return say;
    }
    return { render, develop, microscope, reset() { seen = null; } };
  }
  const FAR = G + AT + GRAIN + EYEPIECE + 'uniform vec2 size;void main(){o=vec4(dyes(lit(mid+(gl_FragCoord.xy-.5*size)*um),gl_FragCoord.xy),1.);}';

  IC.engines.emul = { controls, macros, create, count, depth: DEPTH, check: { prove, light: q => light(full(q)), reader: q => { const p = full(q); return reader(p, light(p)); }, chemistry: q => chemistry(full(q)), returned, full, LG, UP } };

  // ---- looks ----
  const add = (id, name, blurb, params, aspect) => IC.looks.push(Object.assign({ id: 'emul-' + id, family: 'emul', name, blurb, params }, aspect ? { aspect } : {}));
  // Nothing on the back of the film: lamps shine through, bounce and come back red.
  add('nightred', 'Red Lamp Night', 'Tungsten film with nothing on its back, so every lamp grows a red ring.', { stock: 'night800', format: 'c35', backing: 'none', balance: 3900, lamp: 5.8, halo: 2.4, turb: 1.4, ev: .3, haze: .06 });
  add('nightfog', 'Fog That Was Not There', 'The same film on a tiny frame: the glow swallows half the street.', { stock: 'night800', format: 'm16', backing: 'none', balance: 4000, lamp: 6.6, halo: 1.7, turb: 1.8, ev: .3, haze: .3, soft: .16 }, '4:3');
  add('nobackday', 'No Backing, Noon', 'Night film in daylight. Clouds and windows bleed warm into the shade.', { stock: 'night800', format: 'c35', backing: 'none', balance: 4600, lamp: 3.6, halo: 1.3, ev: .1 });
  // Loaded backwards.
  add('backwarm', 'Wrong Way Round', 'Loaded backwards: light meets the red layer first and never reaches the blue.', { stock: 'warm200', loaded: 'back', ev: .4, vignette: .3 });
  add('backgreen', 'Backwards at 3900', 'Backwards and two stops thin, then lifted in the scan. Greens win.', { stock: 'day400', loaded: 'back', balance: 3900, tint: .9, ev: -1.6, lift: 2, colour: .7, inhib: 1.3, crystal: 1.3, vignette: .3 });
  add('backneon', 'Backwards Neon', 'Backwards with nothing behind it. Made for coloured signs.', { stock: 'night800', format: 'c35', loaded: 'back', backing: 'none', balance: 4600, ev: .3, lamp: 6, halo: 2.2, inhib: 2, colour: .5, turb: 1.4 });
  // Inverted physics.
  add('blueglow', 'Blue Runs Deep', 'If blue were the long wave: true colours, and halos of blue ice.', { stock: 'night800', format: 'c35', physics: 'mirror', backing: 'none', lamp: 6, halo: 1.6, turb: 1.3, ev: .2, balance: 5600 });
  add('otherworld', 'Other Light', 'Ordinary film meets inverted light: skies burn and fire freezes.', { stock: 'day400', physics: 'swap', ev: .1, colour: .1 });
  add('coldneon', 'Violet Hour', 'Inverted film with no backing on a small frame, drowned in violet.', { stock: 'night800', format: 'm16', physics: 'mirror', backing: 'none', balance: 6200, tint: -.6, lamp: 6.4, halo: 2, turb: 1.8, haze: .2, colour: .2, ev: .2 }, '4:3');
  add('backmirror', 'Bluescale', 'Inverted light into film loaded backwards: a whole world in blue.', { stock: 'cine500', physics: 'mirror', loaded: 'back', ev: .4, vignette: .25 });
  // Daylight, portrait, cinema and slide.
  add('daylight', 'Clear Day 400', 'Ordinary colour film, done crystal by crystal.', { stock: 'day400' });
  add('snapshot', 'Kitchen Drawer 200', 'Warm snapshot film on glossy lab paper.', { stock: 'warm200', read: 'paper', ev: .2, warm: .1 });
  add('portrait', 'Quiet Portrait', 'Fine crystals and gentle contrast on roll film.', { stock: 'port160', format: 'm120', ev: .6, contrast: .86, colour: -.15, balance: 5800 });
  add('cinema', 'Matinee', 'Fine cinema negative with a black back: calm, deep and clean.', { stock: 'cine50', format: 'c35', backing: 'remjet', read: 'paper', contrast: 1.04, ev: -.15, soft: .1 });
  add('evening', 'Evening Interior', 'Tungsten cinema film outside its own light, half corrected.', { stock: 'cine500', format: 'c35', backing: 'remjet', balance: 3800, ev: -.35, contrast: 1.08, soft: .12, haze: .16, vignette: .3 });
  add('slide', 'Light Table', 'Vivid slide film: clean, saturated and strict about exposure.', { stock: 'vivid50', format: 'm120', soft: 0, ev: -.25, contrast: .94, vignette: .05 });
  add('calmslide', 'Afternoon Carousel', 'A gentle slide with warm lights and open shade.', { stock: 'calm100', warm: .08, ev: .1 });
  // Development.
  add('bypass', 'Silver Left In', 'The bleach was skipped, so metal stays under the dye: hard and pale.', { stock: 'cine500', format: 'c35', process: 'bypass', backing: 'remjet', balance: 5000, crystal: 1.3, contrast: 1.3, colour: -.4, ev: -.1 });
  add('pushed', 'Two Stops Pushed', 'Too little light, then a long bath. The crystals come up like gravel.', { stock: 'day400', ev: -1.9, push: 2, lift: -.45, crystal: 1.5, balance: 5000, lamp: 4.5, halo: 1.5, vignette: .3 });
  add('cross', 'Wrong Bath', 'Slide film in negative chemistry: acid light, cyan shade.', { stock: 'vivid50', process: 'cross', vignette: .35, ev: .1 });
  add('expired', 'Glovebox 1994', 'Fogged by thirty summers, and the blue layer went first.', { stock: 'warm200', age: 28, ev: 1.1, uneven: .45, crystal: 1.6, vignette: .3 });
  add('longnight', 'Two Minute Exposure', 'The shutter stayed open and the slow light drifted in colour.', { stock: 'vivid50', secs: 2.1, ev: 1, lamp: 5.5, halo: 2, haze: .12, format: 'm120', balance: 4800 });
  // Silver.
  add('finesilver', 'Fine Grey', 'Small crystals, long tones, a big negative.', { stock: 'silver100', format: 'm120', soft: .02 });
  add('coarsesilver', 'Coal Dust', 'Fast silver pushed until each clump shows.', { stock: 'silver3200', push: 1.2, ev: -.7, crystal: 1.35, vignette: .3, halo: 1.5, lamp: 4 });
  add('ghostsilver', 'Silver Aura', 'Black and white film with no backing. Highlights wear a halo.', { stock: 'silver400', format: 'c35', backing: 'none', lamp: 5, halo: 1.5, turb: 1.4, haze: .14, tone: -.25, vignette: .3 });
  add('blindred', 'Red Goes Black', 'Early silver film sees no red: dark lips and bright skies.', { stock: 'ortho', format: 'm120', ev: .5, soft: .3, haze: .16, tone: .45, vignette: .4, read: 'paper', warm: .15 });
  add('line', 'Pure Line', 'Film for copying print. Almost no greys, only ink and paper.', { stock: 'line', crystal: 1.6, ev: .1 });
  // Film strips.
  add('eight', 'Garden Reel', 'Standard 8 mm with the lamp burning through its holes.', { stock: 'calm100', format: 'r8', overscan: 'on', ev: .2, soft: .3, wear: .5, weave: .6, vignette: .3, warm: .2, leak: .3, lamp: 4, halo: 1.6 }, '4:3');
  add('supereight', 'Super 8 Strip', 'The whole little strip: next frame, edges and drifting gate.', { stock: 'warm200', format: 's8', overscan: 'on', backing: 'none', ev: .2, soft: .22, wear: .35, weave: .5, leak: .35, lamp: 4.6, halo: 1.3, haze: .1 }, '4:3');
  add('eightnight', 'Midnight Reel', 'Super 8 without a backing. Lamps flood out over the film edge.', { stock: 'night800', format: 's8', overscan: 'on', backing: 'none', balance: 4000, ev: .5, soft: .16, wear: .3, weave: .5, lamp: 6.6, halo: 2, turb: 1.6, haze: .12 }, '4:3');
  add('sixteen', 'Field Report 16', 'Sixteen millimetre negative with an honest swarm of grain.', { stock: 'cine500', format: 'm16', balance: 4900, soft: .14, wear: .12, halo: 1.4, weave: .3 }, '4:3');
  add('contact', 'Contact Strip', 'A 35 mm frame with its margins, numbers and holes.', { stock: 'day400', overscan: 'on', lamp: 4.4, halo: 1.6, backing: 'none', leak: .12, wear: .1 });
})();
if (typeof module !== 'undefined') module.exports = IC.engines.emul;
