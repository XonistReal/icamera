// Film: photons -> silver crystals -> development -> dye density -> scan. The picture is built by those steps, not graded.
// Stock numbers are plausible values chosen by eye and from general film chemistry; none is a measurement of a real product.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  // cls: crystal size classes [light-catching area, share of density, crystals per square micron].
  // sens: which scene colours (r,g,b) reach each layer. speed: layer speed. gam: layer contrast. halo: light bounced back off the base.
  // inter: inhibitor released by one layer that holds back the others. even: 0 mixed crystal sizes, 1 all alike (steep, short latitude).
  // grey: photons a large crystal catches at mid grey, which decides how much of the curve lies in shadow and in light.
  // white: brightest tone. cast: tint of the image itself, per colour. mosaic: colour comes from a screen of dyed grains.
  // rev: reversal, the film itself is the positive. black: light left in the deepest tone. tone: how strongly the image absorbs r,g,b.
  const FAST = [[1, .33, .4], [.2, .35, 1.6], [.035, .32, 5]], FINE = [[1, .3, 1.4], [.2, .35, 4.5], [.04, .35, 12]], SLIDE = [[1, .4, 1.1], [.32, .35, 3.2], [.1, .25, 7]];
  const mix3 = x => [1 - 2 * x, x, x, x, 1 - 2 * x, x, x, x, 1 - 2 * x], pan = (r, g, b) => [r, g, b, r, g, b, r, g, b], one = [1, 1, 1];
  const S = {
    day400: { name: 'Daylight 400', sens: mix3(.05), halo: [.05, .012, .002], cls: FAST, inter: .15, contrast: .9 },
    soft160: { name: 'Portrait 160', sens: mix3(.055), speed: [1.1, 1, .93], gam: [.96, 1, 1.0], halo: [.03, .008, .001], cls: [[1, .3, .8], [.2, .35, 2.8], [.035, .35, 9]], inter: .09, contrast: .72 },
    gold200: { name: 'Holiday 200', sens: mix3(.045), speed: [1.2, 1.02, .78], gam: [1.03, 1, 1.05], halo: [.05, .013, .002], cls: [[1, .34, .55], [.2, .35, 2.1], [.035, .31, 6]], inter: .18, contrast: .96 },
    cool400: { name: 'Cool 400', sens: [.86, .1, .04, .03, .93, .04, .02, .1, .88], speed: [.88, 1.1, 1.04], gam: [1.14, .96, .92], halo: [.05, .012, .002], cls: FAST, inter: .17, contrast: .95 },
    cine50: { name: 'Cinema daylight 50', sens: mix3(.03), speed: [1.02, 1, .98], halo: [.02, .006, .001], cls: FINE, inter: .2, contrast: .86 },
    tung500: { name: 'Cinema tungsten 500', sens: mix3(.05), halo: [.03, .008, .001], cls: [[1, .36, .34], [.2, .35, 1.5], [.035, .29, 5]], inter: .17, contrast: .84 },
    tung800: { name: 'Tungsten 800, no backing', sens: mix3(.05), halo: [.3, .06, .004], cls: [[1, .4, .22], [.2, .34, 1.2], [.035, .26, 5]], inter: .18, contrast: .92 },
    slide50: { name: 'Vivid slide 50', grey: 14, rev: 1, even: .5, sens: mix3(.015), speed: [1.02, 1, 1.0], halo: [.015, .004, .001], cls: SLIDE, inter: .24, contrast: 1.08 },
    slide64: { name: 'Archive slide 64', grey: 14, rev: 1, even: .45, sens: [.95, .04, .01, .06, .9, .04, .02, .09, .89], speed: [1.12, .97, .87], gam: [1.08, 1.04, .94], halo: [.02, .005, .001], cls: SLIDE, inter: .1, contrast: 1.16 },
    xpro: { name: 'Slide in negative chemistry', grey: 14, even: .35, sens: mix3(.02), speed: [1.0, 1.08, 1.0], gam: [1.42, 1.18, .74], halo: [.03, .01, .002], cls: [[1, .45, .5], [.4, .33, 1.6], [.16, .22, 4]], inter: .16, contrast: 1.02 },
    redscale: { name: 'Loaded backwards', sens: [.7, .25, .05, .3, .6, .1, .2, .5, .3], speed: [2, .46, .05], halo: [.03, .02, .02], cls: FAST, inter: .03, contrast: 1.05, leak: [.5, .8, 1] },
    irc: { name: 'False-colour infrared', grey: 14, rev: 1, even: .3, sens: [.55, 1.4, -.95, .92, .08, 0, 0, .92, .08], speed: [1.3, .92, .92], halo: [.12, .02, .01], cls: SLIDE, inter: .18, contrast: .98 },
    instant: { name: 'Instant print', grey: 14, sens: mix3(.075), speed: [.98, 1.02, .97], gam: [1.06, 1, .86], halo: [.02, .01, .005], cls: [[1, .45, .5], [.35, .35, 1.6], [.12, .2, 4]], inter: .1, even: .3, contrast: .86, black: [.0055, .0065, .0095], spread: 110 },
    bw100: { name: 'Black and white 100', bw: 1, sens: pan(.28, .5, .22), halo: [.025, .025, .025], cls: FINE, inter: 0, contrast: 1.0 },
    bw400: { name: 'Black and white 400', bw: 1, sens: pan(.32, .48, .2), halo: [.04, .04, .04], cls: FAST, inter: 0, contrast: 1.1 },
    bw3200: { name: 'Black and white 3200', bw: 1, sens: pan(.36, .45, .19), halo: [.06, .06, .06], cls: [[1, .5, .12], [.2, .3, .8], [.035, .2, 4]], inter: 0, contrast: 1.02 },
    ortho: { name: 'Blind to red', bw: 1, sens: pan(.03, .5, .47), halo: [.12, .12, .12], cls: [[1, .45, .35], [.2, .33, 1.5], [.045, .22, 5]], inter: 0, contrast: .94 },
    // Two records only: orange-red light, and everything green and blue. Printed as orange-red and blue-green dyes, so there is no true blue, yellow or purple. Dye overlap by eye.
    two: { name: 'Two colour records', sens: [.93, .07, 0, .16, .56, .28, .1, .5, .4], speed: [1.12, 1, .84], gam: [1.04, 1, .86], halo: [.09, .03, .01], cls: FAST, inter: .12, contrast: 1, black: [.012, .008, .007] },
    // Three separate negatives through prism filters, printed with clean dyes one after another: layers keep out of each other's light.
    strip: { name: 'Three separate negatives', sens: [1.26, -.2, -.06, -.09, 1.17, -.08, -.03, -.16, 1.19], speed: [1.06, .98, .94], gam: [1.05, 1, .97], halo: [.05, .03, .02], cls: FINE, inter: .24, contrast: .98 },
    // Starch grains dyed orange, green and violet over one emulsion: about 10 to 15 microns each (published). Impure dyes give the pale colour.
    starch: { name: 'Dyed starch plate', grey: 14, rev: 1, sens: [.74, .24, .02, .13, .72, .15, .05, .23, .72], speed: [1.08, 1, .92], halo: [.12, .08, .04], cls: [[1, .4, .5], [.3, .35, 2], [.08, .25, 6]], inter: .04, contrast: .86, black: [.016, .012, .012], mosaic: 1 },
    postcard: { name: 'Colour postcard stock', rev: 1, sens: [1.16, -.1, -.06, -.02, .84, .18, .02, .06, .92], speed: [1.06, 1.04, .92], gam: [1.05, 1, .84], halo: [.03, .01, .004], cls: FINE, inter: .24, contrast: .82, black: [.02, .022, .034] },
    minilab: { name: 'Lab print 400', sens: mix3(.03), speed: [1.07, .94, 1.03], gam: [1.02, 1.06, 1.0], halo: [.04, .01, .002], cls: FAST, inter: .2, contrast: 1.02 },
    // Cheap fast negative from a single-use camera, printed and scanned in an hour. Tuned to scans of such pictures, which somebody probably adjusted:
    // blacks stay at a dull green, near whites stop short of white. linked: part of the grain is shared by the three layers.
    throw800: { name: 'Throwaway 800', sens: mix3(.05), speed: [1.03, 1, .88], gam: [1.06, 1, 1.05], halo: [.06, .016, .003], cls: [[1, .28, .15], [.2, .4, .22], [.035, .32, .8]], inter: .1, contrast: .88, black: [.0034, .0074, .0052], white: .86, spread: 24, linked: 1 },
    sensor: { name: 'No film, a clean sensor', sens: mix3(.02), halo: [0, 0, 0], cls: FINE, inter: .1, contrast: .92, black: [.0022, .0022, .0024], calm: .12 }, // the same tone steps with the grain all but removed
    xray: { name: 'Double-coated X-ray', bw: 1, even: .35, sens: pan(0, .3, .7), halo: [.42, .42, .42], cls: [[1, .5, .16], [.3, .3, .9], [.08, .2, 4]], inter: 0, contrast: 1.55, spread: 60, cast: [1.12, .99, 1] }, // emulsion on both faces, so light crossing the base prints a second, wider picture; no backing to stop it
    wet: { name: 'Wet plate', bw: 1, grey: 14, sens: pan(0, .14, .86), halo: [.2, .2, .2], cls: FINE, inter: 0, contrast: 1.18, black: [.012, .011, .01], white: .74, cast: [.93, 1, 1.12] }, // sees only blue and violet; the silver is the light tone, on dark metal
    iron: { name: 'Blueprint iron salts', bw: 1, grey: 14, sens: pan(.02, .3, .68), halo: [0, 0, 0], cls: FINE, inter: 0, contrast: 1, black: [.004, .035, .13], cast: [1.75, 1.02, .62] }, // no silver: the shadows are Prussian blue
    irbw: { name: 'Black and white infrared', bw: 1, sens: pan(.35, 1.75, -1.1), halo: [.55, .55, .55], cls: [[1, .45, .25], [.2, .33, 1.2], [.04, .22, 4.4]], inter: 0, contrast: 1.0 },
  };
  for (const k in S) S[k] = Object.assign({ grey: 40, speed: one, gam: one, even: 0, black: [0, 0, 0], leak: [1, .3, .035], spread: 0, calm: 1, linked: 0, white: 1, cast: one, mosaic: 0 }, S[k]);
  // Length of the frame's long side in microns.
  const FORMAT = { s8: 5800, disc: 10600, m16: 10300, half: 24000, f35: 36000, m67: 70000, inst: 79000 };
  const controls = [
    { group: 'Film', key: 'stock', label: 'Film', options: Object.keys(S).map(k => [k, S[k].name]), def: 'day400', help: 'The emulsion: its layers, crystals and colour response.' },
    { group: 'Film', key: 'format', label: 'Film size', options: [['s8', 'Super 8'], ['disc', 'Disc negative'], ['m16', '16 mm'], ['half', 'Half frame'], ['f35', '35 mm'], ['m67', '6x7'], ['inst', 'Instant sheet']], def: 'f35', help: 'Crystals stay the same size, so a smaller frame shows them bigger.' },
    { group: 'Film', key: 'grain', label: 'Crystal size', min: .3, max: 8, step: .05, def: 1, help: 'Bigger crystals means fewer of them, so rougher grain.' },
    { group: 'Film', key: 'halo', label: 'Halation', min: 0, max: 4, step: .05, def: 1, help: 'Light that bounces off the back of the film and glows round highlights.' },
    { group: 'Film', key: 'age', label: 'Years expired', min: 0, max: 40, step: 1, def: 0, help: 'Old film fogs, loses speed and drifts in colour.' },
    { group: 'Light', key: 'ev', label: 'Exposure', min: -3, max: 3, step: .1, def: 0, help: 'Stops of light reaching the film.' },
    { group: 'Light', key: 'kelvin', label: 'Film balance', min: 2800, max: 9000, step: 100, def: 5500, help: 'Light colour the film expects. Low numbers turn daylight blue.' },
    { group: 'Light', key: 'water', label: 'Under water', min: 0, max: 10, step: .1, def: 0, help: 'Metres of clear water the light has crossed. Red goes first.' },
    { group: 'Camera', key: 'soft', label: 'Lens softness', min: 0, max: 1, step: .02, def: .08, help: 'Blur from a simple lens, strongest in the corners.' },
    { group: 'Camera', key: 'haze', label: 'Lens haze', min: 0, max: 1, step: .02, def: 0, help: 'Light scattered inside old or dirty glass.' },
    { group: 'Camera', key: 'fringe', label: 'Colour fringing', min: 0, max: 1, step: .02, def: 0, help: 'The lens focuses red and blue at slightly different sizes.' },
    { group: 'Camera', key: 'vignette', label: 'Dark corners', min: 0, max: 1, step: .02, def: .15, help: 'Less light reaches the edge of the frame.' },
    { group: 'Camera', key: 'leak', label: 'Light leak', min: 0, max: 1, step: .02, def: 0, help: 'Light getting in through the camera back before development.' },
    { group: 'Camera', key: 'leakpos', label: 'Leak place', min: 0, max: 1, step: .01, def: .2, help: 'Where the camera back leaks.' },
    { group: 'Plastic lens', key: 'edge', label: 'Edge softness', min: 0, max: 1, step: .02, def: 0, help: 'One moulded plastic lens bends the plane of focus: sharp in the middle, smeared toward the corners.' },
    { group: 'Plastic lens', key: 'smear', label: 'Smear direction', min: -1, max: 1, step: .05, def: 0, help: 'Which way the edges smear. Left, out from the middle. Right, round in circles.' },
    { group: 'Plastic lens', key: 'barrel', label: 'Bent lines', min: -1, max: 1, step: .05, def: 0, help: 'Straight lines near the edge bend in on the left and bulge out on the right.' },
    { group: 'Plastic lens', key: 'glow', label: 'Plastic glow', min: 0, max: 1, step: .02, def: 0, help: 'Light scattered in the plastic, spilling from bright things into what is next to them.' },
    { group: 'Plastic lens', key: 'corner', label: 'Corner cut', min: 0, max: 1, step: .02, def: 0, help: 'The lens mount gets in the way at the very corners.' },
    { group: 'Plastic lens', key: 'rays', label: 'Sun rays', min: 0, max: 1, step: .02, def: 0, help: 'Pale fans of light when the sun is in the picture or just outside it. Needs a really bright light, and does nothing without one.' },
    { group: 'Flash', key: 'flash', label: 'Little flash', min: 0, max: 1, step: .02, def: 0, help: 'A weak flash beside the lens. It guesses what is near from brightness and place, and lets the rest fall into the dark.' },
    { group: 'Development', key: 'push', label: 'Development', min: -1, max: 3, step: .1, def: 0, help: 'Longer in the developer: crystals wake with fewer photons, more contrast and grain.' },
    { group: 'Development', key: 'colour', label: 'Colour strength', min: -1, max: 1, step: .02, def: 0, help: 'How hard the layers hold each other back. Left, the dyes muddy together. On black and white film it is a filter on the lens: blue on the left, red on the right.' },
    { group: 'Development', key: 'uneven', label: 'Uneven development', min: 0, max: 1, step: .02, def: 0, help: 'Chemistry that did not spread evenly.' },
    { group: 'Print', key: 'paper', label: 'Print contrast', min: .6, max: 1.6, step: .02, def: 1, help: 'Contrast grade of the print.' },
    { group: 'Print', key: 'fade', label: 'Print fading', min: -1, max: 1, step: .02, def: 0, help: 'Dyes bleaching away. Left, years in a sunny window leave blue. Right, years in a dark drawer leave pink.' },
    { group: 'Print', key: 'matte', label: 'Matte blacks', min: -1, max: 1, step: .02, def: 0, help: 'Shadows that never reach black. Left, they stay teal. Right, they stay red-brown.' },
    { group: 'Print', key: 'warm', label: 'Paper warmth', min: 0, max: 1, step: .02, def: 0, help: 'Yellowing of the print base.' },
    { group: 'Print', key: 'tone', label: 'Silver tone', min: -1, max: 1, step: .02, def: 0, help: 'Black and white only: cold blue-black to sepia.' },
    { group: 'Print', key: 'dust', label: 'Dust and scratches', min: 0, max: 1, step: .02, def: 0, help: 'Dirt on the film when it was scanned.' },
  ];
  const macros = [
    { key: 'light', label: 'Light', less: 'Dark', more: 'Bright', params: { ev: [-1.6, 1.6] } },
    { key: 'contrast', label: 'Contrast', less: 'Gentle', more: 'Hard', params: { paper: [.6, 1.55], push: [-.6, 1.3] } },
    { key: 'colour', label: 'Colour', less: 'Muted', more: 'Rich', params: { colour: [-.85, .9] } },
    { key: 'warmth', label: 'Warmth', less: 'Cool', more: 'Warm', params: { kelvin: [3300, 9000], warm: [0, .55], tone: [-1, .9] } },
    { key: 'dream', label: 'Dream', less: 'Crisp', more: 'Dreamy', params: { soft: [0, .9], haze: [0, .75], halo: [0, 3.2], fringe: [0, .4], edge: [0, .6], glow: [0, .8], rays: [0, .9] } },
    { key: 'grain', label: 'Grain', less: 'Smooth', more: 'Gritty', params: { grain: [.3, 7] } },
    { key: 'wear', label: 'Wear', less: 'Fresh', more: 'Battered', params: { age: [0, 20], dust: [0, .8], uneven: [0, .6], leak: [0, .4], vignette: [0, .6], fade: [0, .4], corner: [0, .4] } },
  ];
  const DEF = Object.fromEntries(controls.map(c => [c.key, c.def])), full = p => { const q = { ...DEF, ...p }; if (!S[q.stock]) q.stock = 'day400'; return q; };

  // ---- chemistry (CPU, kept in tables) ----
  const LN = 512, LO = -14, HI = 12, PN = 1024, PR = 1.6, CLUMP = 10; // log2 exposure range; crystals whose dye clouds merge and act as one
  const SPREAD = [[.42, .1], [.67, .22], [1, .36], [1.5, .22], [2.4, .1]]; // crystal sizes within one class
  function atLeast(k, lam) { let t = Math.exp(-lam), s = 0; for (let i = 0; i < k; i++) { s += t; t *= lam / (i + 1); } return Math.max(0, 1 - s); } // Poisson
  const develop = (lam, k) => { const f = Math.floor(k), a = k - f; return a ? atLeast(f, lam) * (1 - a) + atLeast(f + 1, lam) * a : atLeast(f, lam); };
  const kOf = push => Math.max(1, 4 - push); // a crystal needs about 4 photons; longer development wakes it with fewer
  const spread = st => SPREAD.map(([s, w]) => [s ** (1 - st.even), w]);
  const lossOf = (age, l) => age / 40 * [1.5, 1.0, 2.6][l], fogOf = (p, l, area) => Math.min(.5, (.0015 * 2 ** p.push + p.age / 40 * [.16, .2, .36][l]) * (.45 + .55 * area));
  // Chance that a crystal of class c in layer l has developed, at log2 exposure h relative to mid grey.
  const chance = (st, p, l, c, h) => { const a = st.cls[c][0], k = kOf(p.push), lam = st.grey * a * 2 ** (h - lossOf(p.age, l)), f = fogOf(p, l, a); let q = 0; for (const [s, w] of spread(st)) q += w * develop(lam * s, k); return f + (1 - f) * q; };
  function tables(g, p) {
    const st = S[p.stock], dev = new Float32Array(LN * 12), print = new Float32Array(PN * 4), fresh = { ...p, age: 0 };
    for (let l = 0; l < 3; l++) for (let i = 0; i < LN; i++) for (let c = 0; c < 3; c++) dev[(l * LN + i) * 4 + c] = l && (st.bw || !p.age) ? dev[i * 4 + c] : chance(st, p, l, c, LO + (HI - LO) * i / (LN - 1));
    const dens = (q, l, h) => st.cls.reduce((d, c, i) => d + c[1] * chance(st, q, l, i, h), 0);
    const g0 = dens(fresh, 0, 0), slope = (dens(fresh, 0, .585) - dens(fresh, 0, -.585)) / 1.17, base = dens(fresh, 0, -20), top = dens(fresh, 0, 20);
    for (let l = 0; l < 3; l++) {
      const con = 1.3 / Math.max(.03, slope) * st.contrast * p.paper * (1 + .13 * p.push), tone = (d, b) => 1 / (1 + 2 ** (-con * (d - b)));
      // The scan reads bare film as black, full density as white, and is set so mid grey stays put. All layers share one setting, so a
      // layer of the wrong contrast tints shadows and highlights opposite ways. With old film the scanner chases part of the fog.
      const cut = (x, b) => { const lo = tone(base - g0, b); return (x - lo) / (tone(top - g0, b) - lo); }; let b = -6, z = 6; for (let i = 0; i < 40; i++) { const m = (b + z) / 2; if (cut(tone(0, m), m) > .18) b = m; else z = m; }
      const lo = tone(base + .5 * (dens(p, st.bw ? 0 : l, -20) - base) - g0, b), hi = tone(top - g0, b), pivot = Math.log2(1 / tone(0, b) - 1);
      const own = d => 1 / (1 + 2 ** (pivot - con * st.gam[l] * d)); // this layer's contrast, turning about mid grey
      const bk = st.black[l] + (p.matte < 0 ? [-.0116, -.0561, -.0666] : [.034, .0155, .0125])[l] * p.matte, wh = st.white, fk = Math.abs(p.fade), fl = 1 - fk * (st.bw ? [.34, .4, .5] : p.fade < 0 ? [.12, .5, .62] : [.62, .3, .4])[l], fb = .012 * fk, k = st.cast[l] * (st.bw ? 1 + p.tone * [-.16, 0, .3][l] * (p.tone < 0 ? .45 : 1) : 1);
      for (let i = 0; i < PN; i++) { const x = Math.min(1, Math.max(0, (own((i / (PN - 1) * 2 - 1) * PR) - lo) / (hi - lo))) ** k, y0 = bk + (wh - bk) * x, y = fk ? ((y0 + fb) / (1 + fb)) ** fl : y0; print[i * 4 + l] = y <= .0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - .055; }
    }
    return { dev: g.table(LN, 3, dev), print: g.table(PN, 1, print), g0 };
  }
  // Layer exposure from scene light, relative to mid grey. Film balanced for another light sees daylight tinted; the lab corrects only part of it.
  const planck = (um, T) => um ** -5 / (Math.exp(14388 / (um * T)) - 1);
  // Clear water takes light away per metre (published, near 610, 540 and 460 nm).
  const WATER = [.264, .047, .0098];
  function response(st, p) {
    const t = [.61, .54, .46].map(u => planck(u, 5500) / planck(u, p.kelvin)), ev = 2 ** p.ev / .18, w = WATER.map(a => Math.exp(-a * p.water) / Math.exp(-WATER[1] * p.water)); let sens = st.sens;
    if (st.bw && p.colour) { // a filter over the lens, exposure corrected
      const f = (p.colour > 0 ? [1, .3, .04] : [.06, .4, 1]).map(x => 1 + (x - 1) * Math.abs(p.colour)), a = st.sens.slice(0, 3), sum = (q, on) => q.reduce((z, v) => z + (v > 0 === on ? v : 0), 0), b = a.map((v, i) => v > 0 ? v * f[i] : v), k = sum(b, true) / sum(a, true), n = 1 / k; sens = [...b, ...b, ...b].map(v => v > 0 ? v * n : v); }
    return sens.map((v, i) => v * w[i % 3] * st.speed[i / 3 | 0] * (st.bw ? 1 : (t[i / 3 | 0] / t[1]) ** .65) * ev);
  }
  // Light passes the emulsion, reflects inside the 125 um base beyond the critical angle and returns as a ring 2*125*tan(41.8 deg) = 223 um out.
  const ringW = d => d < 223 ? .12 + .88 * Math.exp(-(((d - 223) / 70) ** 2)) : Math.exp(-(d - 223) / 130);
  const RING = (() => { const o = [], R = [[30, 60, 1], [105, 90, 6], [175, 60, 10], [228, 50, 14], [285, 65, 12], [360, 85, 10], [470, 130, 11]]; let s = 0; // radius, width, samples
    R.forEach(([r, w, n], j) => { for (let i = 0; i < n; i++) { const a = 6.2831853 * (i + j * .37) / n, v = ringW(r) * r * w / n; o.push(n > 1 ? r * Math.cos(a) : 0, n > 1 ? r * Math.sin(a) : 0, v); s += v; } });
    for (let i = 2; i < o.length; i += 3) o[i] /= s; return new Float32Array(o); })();

  // ---- shaders ----
  // Phone pictures clip; guess how bright clipped light really was. Generous (k 12) for the glow it causes, mild (k 1) for the picture
  // itself, where the guess would only magnify compression blocks. cut: 0 when copying a finished picture, whose white is only white.
  const LIGHT = 'uniform float cut;vec3 light(vec3 c,float k){c=toLin(c);float m=max(c.r,max(c.g,c.b)),t=max(0.,m-.8)*5.;return c*(1.+k*cut*t*t*t);}';
  const DOWN = IC.GLSL + LIGHT + 'uniform sampler2D t;uniform vec2 cell;uniform int n;void main(){vec3 s=vec3(0.);for(int y=0;y<n;y++)for(int x=0;x<n;x++)s+=light(texture(t,uv+((vec2(x,y)+.5)/float(n)-.5)*cell).rgb,12.);o=vec4(s/float(n*n),1.);}';
  // The bent lines of the plastic lens. Halo, glow and sun maps are bent along with the picture, or the glow would sit beside its lamp.
  const BEND = `uniform vec2 fr;uniform float bend;vec2 bent(vec2 p){vec2 c=(p-.5)*fr;float r2=dot(c,c)*4./dot(fr,fr);
 return .5+(p-.5)*(bend>0.?(1.-bend*r2+3.*bend*bend*r2*r2):(1.-bend*r2)/(1.-bend));}`; // never looks outside the picture
  const DOWNB = DOWN.replace('uniform sampler2D t;', BEND + 'uniform sampler2D t;').replace('texture(t,uv+((vec2(x,y)+.5)/float(n)-.5)*cell)', 'texture(t,bent(uv+((vec2(x,y)+.5)/float(n)-.5)*cell))');
  const HALO = `uniform sampler2D t;uniform vec3 k[${RING.length / 3}];uniform vec2 s;void main(){vec3 a=vec3(0.);for(int i=0;i<${RING.length / 3};i++)a+=texture(t,uv+k[i].xy*s).rgb*k[i].z;o=vec4(a,1.);}`;
  const GLOW = 'uniform sampler2D t;uniform vec2 d;void main(){vec3 a=vec3(0.);float s=0.;for(int i=-14;i<=14;i++){float x=float(i)/14.,w=.75*exp(-x*x*9.)+.25*exp(-x*x*2.5);a+=texture(t,uv+d*x).rgb*w;s+=w;}o=vec4(a/s,1.);}';
  // The same blur, with the guess at clipped light held back: the plastic spills from a window, it does not drown the wall.
  const SPILL = GLOW.replace('texture(t,uv+d*x).rgb*w;', 'hold(texture(t,uv+d*x).rgb)*w;').replace('void main', 'vec3 hold(vec3 c){return c*min(1.,2.4/max(1e-4,max(c.r,max(c.g,c.b))));}void main');
  // For the flash, lamps count as no brighter than paper, or each one would sit in a dark hole with a ring round it.
  const NEAR = SPILL.replace('2.4/', '1./');
  const SEED = IC.GLSL + 'uniform int seed;void main(){ivec2 p=ivec2(gl_FragCoord.xy);o=vec4(gauss3(p,seed),gauss3(p,seed+9).x);}';
  // Periodic blur, sigma 1 texel, scaled back to unit variance (kernel sum of squares is 0.2821 per axis).
  const SMOOTH = 'uniform sampler2D t;uniform ivec2 d;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 a=vec4(0.);for(int i=-4;i<=4;i++)a+=texelFetch(t,(p+d*i)&1023,0)*.398942*exp(-.5*float(i*i));o=a/.53113;}';
  const NOISE = `uniform sampler2D tile;uniform vec4 off;
vec3 cloud(vec2 p,float step,int s,vec2 q){ // unit-variance noise, blob size fixed on the film; plain white once blobs are smaller than a pixel
 if(step>2.4)return gauss3(ivec2(p),s);
 vec2 a=p*step/1024.;return(texture(tile,a+off.xy+q).rgb+texture(tile,vec2(-a.y,a.x)*.937+off.zw+q).brg)*.7071;}`;
  // A soft lens reads the picture many times a dot. Live, a first pass (LIT) makes light of it once; photos save the memory instead.
  const LIT = IC.GLSL + LIGHT + 'uniform sampler2D t;void main(){vec3 c=toLin(texture(t,uv).rgb);float q=max(0.,max(c.r,max(c.g,c.b))-.8)*5.;o=vec4(c,cut*q*q*q);}';
  // The plastic lens, as a pass of its own: bent lines, then a blur that grows toward the corners and is longer one way than the other.
  // wide: corner blur along circles and along radii, in pixels. base: blur that is the same everywhere.
  const LENS = IC.GLSL + LIGHT + BEND + `uniform sampler2D t;uniform vec2 px,wide;uniform float base;uniform int taps;
void main(){vec2 c=(uv-.5)*fr;float r2=dot(c,c)*4./dot(fr,fr);
 vec2 p=bent(uv),n=c/max(length(c),1e-3);float g=pow(r2,.67);vec2 R=sqrt(wide*wide*g*g+base*base);
 if(max(R.x,R.y)<.5){o=vec4(light(texture(t,p).rgb,1.),0.);return;}
 vec3 a=vec3(0.);float s=0.;for(int i=0;i<taps;i++){float f=(float(i)+.5)/float(taps),h=float(i)*2.3999632;vec2 d=vec2(cos(h),sin(h))*sqrt(f)*R;float w=exp(-1.6*f);a+=light(texture(t,p+(vec2(-n.y,n.x)*d.x+n*d.y)*px).rgb,1.)*w;s+=w;}
 o=vec4(a/s,0.);}`;
  // Where the sun is. First a small map of how much of each patch is burnt out, then its middle. A burnt patch that touches the frame
  // means the sun is outside, on that side. It has to be burnt out solidly, as the
  // sun always is: the rim of a cup or a glint is not. A lot of white is an overcast sky or a wall and many scattered lights are lamps, so both
  // count little, and so does white low in the picture, which is more often a shirt. A white window can still pass for the sun. s: x,y place, z strength.
  const BURNT = 'uniform sampler2D t;uniform vec2 lim;void main(){float s=0.;for(int y=0;y<8;y++)for(int x=0;x<8;x++){vec3 c=texture(t,uv+((vec2(x,y)+.5)/8.-.5)/64.).rgb;s+=smoothstep(lim.x,lim.y,min(c.r,min(c.g,c.b)));}o=vec4(s/64.);}';
  const SUN = `uniform sampler2D t,was;uniform float keep;uniform vec2 asp;void main(){float m=0.,q=0.,solid=0.;vec2 c=vec2(0.);vec4 b=vec4(0.);const vec2 d=vec2(1.,-1.)/64.;
 for(int y=0;y<32;y++)for(int x=0;x<32;x++){vec2 p=(vec2(x,y)+.5)/32.;float low=mix(1.,.1,smoothstep(.5,.75,p.y)),w=texture(t,p).r*low;m+=w;solid=max(solid,low*.25*(texture(t,p+d.xx).r+texture(t,p+d.xy).r+texture(t,p+d.yx).r+texture(t,p+d.yy).r));c+=p*w;q+=dot(p*asp,p*asp)*w;b+=w*(1.-smoothstep(vec4(.03),vec4(.09),vec4(p,1.-p)));}
 vec4 s=vec4(.5,-.3,0.,1.);if(m>.01){c/=m;b/=m;float wide=q/m-dot(c*asp,c*asp),a=m/1024.;
  s.xy=vec2(mix(mix(c.x,-.25,clamp((b.x-b.z)*2.5-.5,0.,1.)),1.25,clamp((b.z-b.x)*2.5-.5,0.,1.)),mix(c.y,-.3,clamp(b.y*2.-.5,0.,1.)));
  s.z=smoothstep(.42,.72,solid)*smoothstep(.0004,.003,a)*(1.-.9*smoothstep(.03,.14,a))*(1.-.75*smoothstep(.05,.13,wide)*(1.-smoothstep(.01,.06,a)));}
 if(keep>0.){vec4 w=texelFetch(was,ivec2(0),0);float n=w.z*keep,f=s.z*(1.-keep);if(n+f>1e-4)s.xy=(w.xy*n+s.xy*f)/(n+f);s.z=n+f;}o=s;}`;
  const ROOM = 'uniform sampler2D t;void main(){float s=0.;for(int i=0;i<144;i++)s+=log(dot(min(texture(t,(vec2(i%12,i/12)+.5)/12.).rgb,vec3(1.)),vec3(.2126,.7152,.0722))+.004);o=vec4(exp(s/144.));}';
  const PLUS = `
uniform sampler2D tight,wide,sun,room,lit;uniform float plastic,rays,corner,flash,linked;
// Scratches and mould marks in the plastic each throw the sun into a thin fan. They belong to the lens, so the pattern never changes. White near the sun, spread into colours further out.
vec3 fan(vec2 p){vec4 s=texelFetch(sun,ivec2(0),0);if(s.z<.004)return vec3(0.);float z=min(fr.x,fr.y);vec2 d=(p-s.xy)*fr/z,m=(.5-s.xy)*fr/z;float r=length(d),A=atan(d.y,d.x)*10.1859164+64.,lm=length(m);
 vec3 a=vec3(0.);for(int i=-1;i<=1;i++){float j=floor(A)+float(i);ivec2 id=ivec2(int(j)&63,7);vec3 h=rand3(id,2203),k=rand3(id,91);if(h.z<.3)continue;
  float w=.08+.46*h.y*h.y+.04*r,c=j+.5+(h.x-.5)*.9,sh=(k.x<.5?k.x-1.:k.x)*1.5*w*smoothstep(.15,.8,r),from=.5*h.z*k.x;vec3 q=(A-c-vec3(-sh,0.,sh))/w;float e=r/(.8+1.4*k.y);
  vec3 y=exp(-q*q);a+=mix(vec3(dot(y,vec3(.3333))),y,.85)*(.25+.75*k.z*k.z)*exp(-e*e)*smoothstep(from,from+.35,r);
  float t=(A-j-k.y)/(.06+.03*h.x);a+=.4*h.x*h.z*exp(-t*t-e*e);}
 float face=lm>.02&&r>1e-4?dot(d,m)/(r*lm):1.,way=mix(.55,exp(-(1.-face)*2.6),smoothstep(.1,.6,lm));
 return(a*smoothstep(.03,.4,r)*.27*way+.05*exp(-r*r*3.)+.006)*s.z*rays*1.1;}
// A flash the size of a fingernail. Nobody measured distances: bright and near the middle counts as near. Close things burn warm, far ones get little and it is greenish.
vec3 pop(vec3 x,vec2 p){vec3 n=texture(lit,p).rgb;const vec3 Y=vec3(.2126,.7152,.0722);float il=dot(n,Y),m=texelFetch(room,ivec2(0),0).r,own=dot(x,Y);vec2 c=(p-vec2(.5,.48))*fr/min(fr.x,fr.y)*vec2(1.,.8);
 float place=exp(-dot(c,c)*1.1),near=place*mix(.14,1.,smoothstep(.12,1.5,sqrt(il*min(own+.004,1.))/(m+.015)));
 vec3 f=x/(il*.62+m*.38+.025)*mix(vec3(.8,1.,.93),vec3(1.08,.97,1.03),smoothstep(.02,.5,near))*near*.45;
 return mix(x,x*.16+f,flash);}`;
  const DEVELOP = (lit, plus) => IC.GLSL + LIGHT + NOISE + `
uniform sampler2D src,halo,glow,dev;uniform mat3 M;uniform vec3 hal,leakc,wt,num;uniform vec2 px,shift,steps,fr;uniform vec4 lk,lk2;uniform float soft,haze,fringe,vig,uneven,stain,spread;uniform int taps,seed,bw;${plus ? PLUS : ''}
vec3 pic(vec2 p){${lit ? 'vec4 v=texture(src,p);return v.rgb*(1.+v.a);' : 'return light(texture(src,p).rgb,1.);'}}
vec3 lens(vec2 p){
 vec2 c=(p-.5)*fr;float r2=dot(c,c)*4./dot(fr,fr);vec2 off=c*${plus ? 'pow(r2,.35)' : 'r2'}*fringe*.02/fr;
 float rad=(soft*(.0011+.0062*r2)+spread)*max(fr.x,fr.y); // blur radius in pixels, worst in the corners
 if(rad<.45){if(fringe<=0.)return pic(p);return vec3(pic(p+off).r,pic(p).g,pic(p-off).b);}
 vec3 a=vec3(0.);float s=0.;
 for(int i=0;i<taps;i++){float f=(float(i)+.5)/float(taps),t=float(i)*2.3999632;vec2 d=vec2(cos(t),sin(t))*sqrt(f)*rad*px;float w=exp(-1.6*f);
  vec3 v=pic(p+d);if(fringe>0.){v.r=pic(p+d+off).r;v.b=pic(p+d-off).b;}a+=v*w;s+=w;}
 return a/s;}
float leakAt(vec2 p){ // gaps in the camera back: a soft pool from one edge plus a thin line along the door seam
 vec2 q=lk.x<.5?p:lk.x<1.5?1.-p:lk.x<2.5?p.yx:1.-p.yx;
 float wob=texture(tile,vec2(q.y*.004+lk.y,.3)).a,w=lk.z*(1.+.35*wob),a=(q.y-lk.y)/lk.w;
 float pool=exp(-q.x/w-a*a),seam=exp(-pow((q.x-lk2.x-.02*sin(q.y*3.+lk2.y))/lk2.z,2.))*smoothstep(-.1,.5,q.y*lk2.w+(1.-q.y)*(1.-lk2.w));
 return pool*2.2+seam*.09;}
void main(){
 vec2 p=uv+shift,c=(uv-.5)*fr;float r2=dot(c,c)*4./dot(fr,fr);
 float v=1./(1.+vig*1.7*r2);v*=v;
 vec3 e=lens(p);if(haze>0.)e=mix(e,texture(glow,p).rgb,haze*.42);${plus ? `
 if(flash>0.)e=pop(e,p);if(plastic>0.)e=mix(e,texture(tight,p).rgb*.2+texture(wide,p).rgb*.8,plastic*.6*(1.-.8*flash));v*=exp2(-4.*corner*pow(r2,1.9));` : ''}
 e=max(M*e,0.)*v;${plus ? 'if(rays>0.)e+=max(M*fan(uv),0.);' : ''}
 if(hal.r>0.)e+=dot(texture(halo,p).rgb,vec3(.65,.3,.05))*hal*v;
 if(leakc.r>0.)e+=leakAt(uv)*leakc;
 if(uneven>0.){vec2 z=uv*fr/max(fr.x,fr.y);vec3 n=texture(tile,z*.0045+vec2(.31)).rgb;n=mix(n.ggg,n,stain);e*=exp2(uneven*(.55*n+.45*texture(tile,z*.0045+.31).a-.7*smoothstep(.55,1.,r2)*mix(vec3(.9),vec3(.5,.9,1.1),stain)));}
 vec3 h=(log2(max(e,1e-6))-(${LO}.))/${HI - LO}.*${(LN - 1) / LN}+${.5 / LN};
 vec3 a=texture(dev,vec2(h.r,1./6.)).rgb,b=texture(dev,vec2(h.g,.5)).rgb,d=texture(dev,vec2(h.b,5./6.)).rgb;
 vec3 q0=vec3(a.r,b.r,d.r),q1=vec3(a.g,b.g,d.g),q2=vec3(a.b,b.b,d.b);
 // How many of the crystals under this pixel developed: a binomial draw, through its arcsine transform.
 vec3 n0=cloud(gl_FragCoord.xy,steps.x,seed,vec2(0.)),n1=cloud(gl_FragCoord.xy,steps.y,seed+77,vec2(.37,.61)),n2=n1.gbr*.8+n0.brg*.6;
 if(bw==1){n0=n0.rrr;n1=n1.rrr;n2=n1.rrr*.8+vec3(n0.r)*.6;}
 ${plus ? 'if(linked>0.){n0=n0*.7071+dot(n0,vec3(.2357));n1=n1*.7071+dot(n1,vec3(.2357));n2=n2*.7071+dot(n2,vec3(.2357));}' : ''}vec3 s=.5*num;
 vec3 g0=sin(clamp(asin(sqrt(q0))+n0*s.x,0.,1.5708)),g1=sin(clamp(asin(sqrt(q1))+n1*s.y,0.,1.5708)),g2=sin(clamp(asin(sqrt(q2))+n2*s.z,0.,1.5708));
 o=vec4(g0*g0*wt.x+g1*g1*wt.y+g2*g2*wt.z,1.);}`;
  const DEVELOP_ = [DEVELOP(false), DEVELOP(true), DEVELOP(false, true), DEVELOP(true, true)];
  const SCAN = IC.GLSL + NOISE + `
uniform vec2 scr;
uniform sampler2D t,print;uniform vec2 px,fr;uniform float g0,inter,warm,dust,um,rev;uniform vec2 sb;uniform int dseed;
vec2 dirt(vec2 p){ // x: opaque dust and hairs, y: scratches. Sizes are microns on the film.
 vec2 q=p*fr*um,m=vec2(0.);float L=max(fr.x,fr.y)*um,cell=L/9.;ivec2 id=ivec2(floor(q/cell));vec2 f=q-vec2(id)*cell;
 vec3 h=rand3(id,dseed),k=rand3(id,dseed+1),j=rand3(id,dseed+2);float soft=um*1.1+3.;
 if(h.x<dust*.55){float r=min(4.+34.*k.x*k.x*k.x,cell*.09);vec2 d=f-cell*(.2+.6*h.yz);float a=atan(d.y,d.x);r*=1.+.3*sin(a+k.y*6.)+.22*sin(a*2.+k.z*6.)+.1*sin(a*3.+j.y*6.);m.x=(1.-smoothstep(r*.55-soft,r+soft,length(d)))*min(1.,r/um*.9)*(.45+.5*j.z);}
 if(j.x<dust*.07){float an=j.y*6.283,l=min(cell*.36,900.);vec2 d=f-cell*.5;d=mat2(cos(an),-sin(an),sin(an),cos(an))*d;float y=d.y-l*.35*sin(d.x/l*(1.5+3.*j.z)+k.x*6.);m.x=max(m.x,(1.-smoothstep(6.,6.+soft,abs(y)))*(1.-smoothstep(l*.8,l,abs(d.x)))*min(.7,10./um+.2));}
 bool tall=fr.y>fr.x;float across=tall?q.x:q.y,along=tall?p.y:p.x;
 for(int i=0;i<3;i++){vec3 s=rand3(ivec2(i,3),dseed+5);if(s.x>dust*.7)continue;float x=(.06+.88*s.y)*(tall?fr.x:fr.y)*um+um*.8*sin(along*(3.+9.*s.z)+s.x*40.),w=2.+4.*s.z*s.z;
  m.y=max(m.y,(1.-smoothstep(w,w+soft,abs(across-x)))*smoothstep(.1,.5,sin(along*(4.+11.*s.x/dust)+s.z*30.)*.5+.35)*min(.75,w*2./um+.2));}
 return m;}
void main(){
 vec3 c=texture(t,uv).rgb,a=texture(t,uv+vec2(px.x,0.)).rgb+texture(t,uv-vec2(px.x,0.)).rgb+texture(t,uv+vec2(0.,px.y)).rgb+texture(t,uv-vec2(0.,px.y)).rgb,
 b=texture(t,uv+px).rgb+texture(t,uv-px).rgb+texture(t,uv+vec2(px.x,-px.y)).rgb+texture(t,uv+vec2(-px.x,px.y)).rgb;
 vec3 d=c*(1.-4.*sb.x-4.*sb.y)+a*sb.x+b*sb.y,n=(c+a*.7+b*.5)/5.8; // scanner lens; inhibitor diffuses a little further
 d+=inter*(3.*d-dot(n,vec3(1.)))-g0;
 vec3 x=clamp(d/${PR.toFixed(2)}*.5+.5,0.,1.)*${(PN - 1) / PN}+${.5 / PN};
 vec3 s=vec3(texture(print,vec2(x.r,.5)).r,texture(print,vec2(x.g,.5)).g,texture(print,vec2(x.b,.5)).b);
 if(scr.y>0.){vec3 n=cloud(gl_FragCoord.xy,scr.x,dseed+31,vec2(.13,.71));n-=dot(n,vec3(.3333));s=toSrgb(toLin(s)*max(1.+n*scr.y,.12));} // unequal shares of the three dyed grains under this pixel
 if(dust>0.){vec2 m=dirt(uv);s=mix(s,rev>.5?vec3(.03,.025,.02):vec3(.93,.94,.92),m.x*.9);s=mix(s,rev>.5?s*vec3(.35,.5,.4):vec3(.85,.9,.88),m.y*.42);}
 if(warm>0.)s=toSrgb(toLin(s)*mix(vec3(1.),vec3(1.,.86,.6),warm));
 o=vec4(s+(rand3(ivec2(gl_FragCoord.xy),dseed+9)-.5)/255.,1.);}`;

  const frac = x => x - Math.floor(x), hash = (x, i) => frac(Math.sin(x * 127.1 + i * 311.7 + 3.3) * 43758.5453);
  function create(g) {
    let tile = null, sunWas = null; const tabs = { live: null, full: null };
    const makeTile = () => { const a = g.target(1024, 1024, { float: true, repeat: true, nearest: true }), b = g.target(1024, 1024, { float: true, repeat: true, nearest: true }); tile = g.target(1024, 1024, { float: true, repeat: true });
      g.draw(SEED, a, { seed: 4711 }); g.draw(SMOOTH, b, { t: a, d: [1, 0] }); g.draw(SMOOTH, tile, { t: b, d: [0, 1] }); a.free(); b.free(); };
    function render(job) {
      const p = full(job.params); if (job.finished) p.edge = p.barrel = p.glow = p.corner = p.rays = p.flash = 0; // a copy of a finished picture is not taken through this lens again
      const st = S[p.stock], { src, w, h } = job, L = Math.max(w, h), long = FORMAT[p.format] || FORMAT.f35, um = long / L, pre = job.full ? 'full:film:' : 'film:', slot = job.full ? 'full' : 'live';
      if (!tile) makeTile();
      const key = [p.stock, p.push, p.age, p.paper, p.tone, p.fade, p.matte].join(); if (!tabs[slot] || tabs[slot].key !== key) { const o = tabs[slot]; if (o) { o.dev.free(); o.print.free(); } tabs[slot] = tables(g, p); tabs[slot].key = key; }
      const T = tabs[slot], motion = p.format === 's8' || p.format === 'm16', fps = p.format === 's8' ? 18 : 24;
      const beat = job.full ? job.seed : motion ? Math.floor(job.time * fps) * 7919 + 1 : job.seed, seed = beat & 0x7fffffff;
      const cell = Math.max(70, um * 1.9), F = cell / um, dw = Math.max(8, w / F), dh = Math.max(8, h / F), needHalo = p.halo > 0, needGlow = p.haze > 0;
      let down = src, halo = src, glow = src;
      const plus = !!(p.edge || p.barrel || p.glow || p.corner || p.rays || p.flash || st.linked);
      if (needHalo || needGlow || p.rays > 0 || p.glow > 0 || p.flash > 0) { down = g.scratch(pre + 'down', dw, dh, { float: true }); g.draw(p.barrel ? DOWNB : DOWN, down, { ...(p.barrel && { fr: [w, h], bend: -.2 * p.barrel }), t: src, cut: job.finished ? 0 : 1, cell: [1 / down.w, 1 / down.h], n: Math.min(8, Math.max(1, Math.ceil(F / 2))) }); }
      if (needHalo) { halo = g.scratch(pre + 'halo', dw, dh, { float: true }); g.draw(HALO, halo, { t: down, k: RING, s: [1 / (w * um), 1 / (h * um)] }); }
      if (needGlow) { const gw = 128 * w / L, gh = 128 * h / L, a = g.scratch(pre + 'glowa', gw, down.h, { float: true }); glow = g.scratch(pre + 'glow', gw, gh, { float: true });
        g.draw(GLOW, a, { t: down, d: [.1 * L / w, 0] }); g.draw(GLOW, glow, { t: a, d: [0, .1 * L / h] }); }
      let tight = src, wide = src, sun = src, room = src, near = src;
      if (p.glow > 0) { const k = (key, n) => g.scratch(pre + key, n * w / L, n * h / L, { float: true }); let a = k('tighta', 256); tight = k('tight', 256); g.draw(SPILL, a, { t: down, d: [.045 * L / w, 0] }); g.draw(SPILL, tight, { t: a, d: [0, .045 * L / h] });
        a = k('widea', 128); wide = k('wide', 128); g.draw(GLOW, a, { t: tight, d: [.11 * L / w, 0] }); g.draw(GLOW, wide, { t: a, d: [0, .11 * L / h] }); }
      if (p.flash > 0) { const gw = 128 * w / L, gh = 128 * h / L, a = g.scratch(pre + 'neara', gw, down.h, { float: true }); near = g.scratch(pre + 'near', gw, gh, { float: true }); g.draw(NEAR, a, { t: down, d: [.1 * L / w, 0] }); g.draw(NEAR, near, { t: a, d: [0, .1 * L / h] });
        room = g.scratch(pre + 'room', 1, 1, { float: true }); g.draw(ROOM, room, { t: near }); }
      // The place of the sun follows slowly, so the rays glide instead of jumping. A photo takes it from its own picture.
      if (p.rays > 0) { const a = g.scratch(pre + 'burnt', 64, 64, { float: true }); g.draw(BURNT, a, { t: down, lim: [7, 12] }); const S2 = [0, 1].map(i => g.scratch(pre + 'sun' + i, 1, 1, { float: true })), was = !job.full && S2.includes(sunWas) && sunWas; sun = S2[was === S2[0] ? 1 : 0]; g.draw(SUN, sun, { t: a, was: was || a, keep: was ? .85 : 0, asp: [w / Math.min(w, h), h / Math.min(w, h)] }); if (!job.full) sunWas = sun; } else if (!job.full) sunWas = null;
      // Dye clouds: a few microns across, larger round the big crystals.
      const c0 = 5 * p.grain * (st.cls[0][2] < .3 ? 1.25 : st.cls[0][2] > 1 ? .75 : 1), c1 = c0 * .55, num = st.cls.map((c, i) => { const s = i ? c1 : c0; return st.calm * p.grain * Math.sqrt(CLUMP) / Math.sqrt(c[2] * (um * um + 12.566 * s * s)); });
      const M = response(st, p), ev = 2 ** p.ev / .18, hs = i => hash(Math.round(p.leakpos * 100) + 1, i), dens = g.scratch(pre + 'dens', w, h, { float: true, nearest: false });
      const weave = motion && !job.full ? [(hash(beat % 9973, 1) - .5) * .0022, (hash(beat % 9973, 2) - .5) * .0035] : [0, 0];
      let lens = null; if (plus && (p.edge > 0 || p.barrel || st.spread)) { const G = p.edge * .0095 * L, q = 2 ** (.8 * p.smear); lens = g.scratch(pre + 'lens', w, h, { float: true }); g.draw(LENS, lens, { t: src, cut: job.finished ? 0 : 1, px: [1 / w, 1 / h], fr: [w, h], wide: [G * q, G / q], bend: -.2 * p.barrel, base: st.spread / long * L, taps: job.full ? 44 : 10 }); }
      const spread = lens ? 0 : st.spread / long, lit = !lens && !job.full && (p.soft * .0073 + spread) * L > 1 && g.scratch(pre + 'lit', w, h, { float: true }); if (lit) g.draw(LIT, lit, { t: src, cut: job.finished ? 0 : 1 });
      g.draw(DEVELOP_[(lens || lit ? 1 : 0) + (plus ? 2 : 0)], dens, { src: lens || lit || src, ...(plus && { tight, wide, sun, room, lit: near, plastic: p.glow, rays: p.rays, corner: p.corner, flash: p.flash, linked: st.linked }), cut: job.finished ? 0 : 1, halo, glow, dev: T.dev, tile, M, hal: st.halo.map(x => x * p.halo * ev * (1 - .7 * p.flash)), leakc: st.leak.map(x => x * p.leak * p.leak * 34 * (st.bw ? .45 / x * .6 : 1)), wt: st.cls.map(c => c[1]), num,
        px: [1 / w, 1 / h], shift: weave, steps: [um / c0, um / c1], fr: [w, h], lk: [Math.floor(hs(1) * 4), .15 + .7 * hs(2), .05 + .1 * hs(3), .2 + .4 * hs(4)], lk2: [.12 + .5 * hs(5), hs(6) * 6, .012 + .03 * hs(7), hs(8) > .5 ? 1 : 0],
        soft: p.soft, haze: p.haze, fringe: p.fringe, vig: p.vignette, uneven: p.uneven, stain: st.bw ? Math.max(0, p.tone) : 1, /* silver is grey however it develops; only a toning bath stains it */ spread, taps: job.full ? 48 : lens ? 8 : 14, seed, bw: st.bw ? 1 : 0, off: [1, 2, 3, 4].map(i => hash(seed % 99991, i)) });
      if (job.full) g.freeScratch('full:film:lens');
      // Scanner lens blur, about 8 um or two thirds of a full-size pixel. Preview pixels are bigger, so they get less; otherwise small frames lose their grain live.
      const sg = Math.min(job.full ? .72 : .42, 8.5 / um + .12), k1 = Math.exp(-.5 / (sg * sg)), k2 = k1 * k1, kn = 1 + 4 * k1 + 4 * k2, out = g.scratch(pre + 'out', w, h);
      g.draw(SCAN, out, { t: dens, print: T.print, px: [1 / w, 1 / h], fr: [w, h], g0: T.g0, inter: st.inter + p.colour * (p.colour < 0 ? st.inter + .3 : .4), warm: p.warm, dust: p.dust, um, rev: st.rev ? 1 : 0, sb: [k1 / kn, k2 / kn], tile, off: [1, 2, 3, 4].map(i => hash((job.full ? seed : 77) % 99991, i + 4)), scr: [um / 7, st.mosaic * .75 * Math.sqrt(2 * 113 * p.grain / (um * um + 616))], dseed: (job.full || motion ? seed : 1234) % 1000003 });
      if (job.full) { g.freeScratch('full:film:dens'); g.freeScratch('full:film:lens'); T.dev.free(); T.print.free(); tabs.full = null; }
      return out;
    }
    return { render, reset() { sunWas = null; } };
  }

  // ---- microscope ----
  // Every crystal in a 40 um square, each one catching its own photons. u,v: place on the unprocessed picture.
  function scope(canvas, params, u, v) {
    const p = full(params), st = S[p.stock], W = canvas.width, H = canvas.height, Z = 40, um = (FORMAT[p.format] || FORMAT.f35) / Math.max(W, H), B = 32, span = Math.max(B, 1240 / um);
    const c = document.createElement('canvas'); c.width = c.height = B; const x = c.getContext('2d', { willReadFrequently: true });
    const lin = s => { s /= 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
    const read = (d, i, g) => { const q = [lin(d[i]), lin(d[i + 1]), lin(d[i + 2])], t = Math.max(0, Math.max(...q) - .8) * 5; return q.map(k => k * (1 + g * t * t * t)); };
    const grab = s => { // clamp to the edge like the picture pass does
      const X = Math.min(W - 1, Math.max(0, u * W)), Y = Math.min(H - 1, Math.max(0, v * H)); x.clearRect(0, 0, B, B); x.drawImage(canvas, X - s / 2, Y - s / 2, s, s, 0, 0, B, B); return x.getImageData(0, 0, B, B).data; };
    let d = grab(2), mid = (B / 2 * B + B / 2) * 4; const here = read(d, mid, 1); d = grab(span); let ring = 0, rw = 0;
    for (let i = 0; i < RING.length; i += 3) { const a = Math.round(B / 2 + RING[i] / um / span * B), b = Math.round(B / 2 + RING[i + 1] / um / span * B), j = (Math.min(B - 1, b) * B + Math.min(B - 1, a)) * 4; if (!d[j + 3]) continue; const q = read(d, j, 12); ring += (.65 * q[0] + .3 * q[1] + .05 * q[2]) * RING[i + 2]; rw += RING[i + 2]; }
    ring /= rw || 1;
    const r2 = (((u - .5) * W) ** 2 + ((v - .5) * H) ** 2) * 4 / (W * W + H * H), vig = 1 / (1 + p.vignette * 1.7 * r2) ** 2, M = response(st, p), ev = 2 ** p.ev / .18, layers = st.bw ? 1 : 3, list = [], sp = spread(st), k = kOf(p.push);
    let s = ((u * 9973 | 0) * 7919 + (v * 9973 | 0) + 1) | 0 || 1, total = 0, dev = 0; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let l = 0; l < layers; l++) {
      const e = (Math.max(0, M[l * 3] * here[0] + M[l * 3 + 1] * here[1] + M[l * 3 + 2] * here[2]) + ring * st.halo[l] * p.halo * ev) * vig * 2 ** -lossOf(p.age, l);
      for (const [area, , num] of st.cls) for (let q = Math.round(num * Z * Z / (p.grain * p.grain)); q--;) {
        let r = rnd(), z = 1; for (const [a, w] of sp) { z = a; if ((r -= w) <= 0) break; }
        const lam = st.grey * area * z * e; let n = 0; if (lam > 60) n = 60; else { const t = Math.exp(-lam); let m = rnd(); while (m > t && n < 60) { n++; m *= rnd(); } }
        const need = Math.floor(k) + (rnd() < k % 1 ? 1 : 0), on = n >= need || rnd() < fogOf(p, l, area) ? 1 : 0; total++; dev += on;
        list.push(rnd() * Z, rnd() * Z, .62 * p.grain * Math.sqrt(area * z), rnd() * 6.2831853, l, on);
      }
    }
    return { list: new Float32Array(list), total, dev, L: layers, size: Z };
  }

  IC.engines.film = { controls, macros, create };
  IC.film = { scope };
  const add = (id, name, blurb, params, aspect) => IC.looks.push(Object.assign({ id, family: 'film', name, blurb, params }, aspect ? { aspect } : {}));
  add('film-everyday', 'Everyday 400', 'Ordinary daylight colour film from any corner shop.', { stock: 'day400' });
  add('film-portrait', 'Soft Portrait', 'Gentle contrast and calm skin on a big negative.', { stock: 'soft160', format: 'm67', ev: 0.45, soft: .06, paper: 0.9 });
  add('film-holiday', 'Golden Holiday', 'Warm, rich snapshot film left on a sunny dashboard.', { stock: 'gold200', ev: .2, soft: 0.18, vignette: .22, warm: 0.18 });
  add('film-coolgreen', 'Cool Green 400', 'Green-leaning shadows and crisp, cool light.', { stock: 'cool400', kelvin: 5100 });
  add('film-cinema50', 'Daylight Cinema', 'Slow, fine-grained motion picture negative.', { stock: 'cine50', ev: 0.25, soft: 0.16, vignette: .2, paper: 0.8, kelvin: 4500, haze: 0.12 });
  add('film-night', 'Night Cinema 800', 'Tungsten movie film with no backing, so lights bloom red.', { stock: 'tung800', kelvin: 4300, halo: 0.85, haze: .12, vignette: .2 });
  add('film-tungday', 'Tungsten in Daylight', 'Indoor film shot outside, so everything goes blue.', { stock: 'tung500', kelvin: 2900, ev: .1, halo: 1.5 });
  add('film-pushed', 'Pushed Three Stops', 'Underexposed in the dark, then cooked in the developer.', { stock: 'tung500', kelvin: 4600, ev: -.7, push: 2.6, grain: 1.8, paper: 1.05 });
  add('film-slide', 'Vivid Slide', 'Saturated slide film with deep blacks and little forgiveness.', { stock: 'slide50', ev: -.1, soft: .04 });
  add('film-archive', 'Archive Slide', 'Rich reds and dense shadows from an old projector tray.', { stock: 'slide64', ev: -.15, vignette: .3, warm: .1, dust: .15 });
  add('film-cross', 'Cross Processed', 'Slide film in the wrong chemistry: cyan shadows, yellow light.', { stock: 'xpro', ev: .2, vignette: .4, grain: 1.2, soft: .14 });
  add('film-redscale', 'Redscale', 'Film loaded backwards and exposed through its base.', { stock: 'redscale', ev: .5, vignette: .3, grain: 1.2 });
  add('film-super8', 'Super 8 Reel', 'A tiny home movie frame, warm and swimming with grain.', { stock: 'gold200', format: 's8', soft: .34, vignette: .42, halo: 1.4, dust: .4, warm: .14, haze: .15 }, '4:3');
  add('film-super8bw', 'Silent Reel', 'Black and white home movie, scratched by many screenings.', { stock: 'bw400', format: 's8', soft: .34, vignette: .5, dust: .75, paper: 1.08, tone: .2, haze: .16 }, '4:3');
  add('film-doc16', 'Documentary 16', 'Sixteen millimetre news film with honest, busy grain.', { stock: 'tung500', format: 'm16', kelvin: 4900, soft: .2, vignette: .25, halo: 1.6, dust: .12, haze: .06 }, '4:3');
  add('film-half', 'Half Frame Diary', 'Twice the pictures per roll, half the negative.', { stock: 'day400', format: 'half', grain: 1.25, soft: 0.32, vignette: 0.42, warm: 0.12, ev: 0.35, paper: 0.88 });
  add('film-medium', 'Medium Format', 'A large, smooth negative that holds every tone.', { stock: 'cine50', format: 'm67', soft: 0, vignette: 0.04, paper: 1.06 });
  add('film-party', 'Disposable Party', 'Plastic lens, cheap fast film and hard contrast.', { stock: 'cool400', ev: .35, soft: .42, vignette: .55, grain: 1.4, paper: 1.12, fringe: .35, kelvin: 5800, halo: 1.6 });
  add('film-toy', 'Toy Camera', 'A leaky plastic box with a one-piece lens.', { stock: 'gold200', format: 'm67', soft: .85, vignette: .9, fringe: .7, leak: .5, leakpos: .37, haze: .22, paper: 1.12, ev: .3, grain: 1.6 });
  add('film-leak', 'Broken Back', 'The camera door never closed properly.', { stock: 'day400', leak: .78, leakpos: .12, soft: .16, vignette: .25 });
  add('film-expired', 'Expired Decades Ago', 'Fogged, slow and drifting in colour after years in a drawer.', { stock: 'day400', age: 26, ev: 1.2, grain: 1.5, uneven: .35, vignette: .3, soft: .16, dust: .2 });
  add('film-instant', 'Instant Print', 'Creamy, soft square-sheet colour that develops in your hand.', { stock: 'instant', format: 'inst', soft: .3, vignette: .35, warm: .16, uneven: .16, haze: .14 });
  add('film-coldinstant', 'Cold Instant', 'An instant sheet developed in winter, blue and streaky.', { stock: 'instant', format: 'inst', soft: .36, vignette: .45, kelvin: 4100, uneven: .5, haze: .16, paper: .92 });
  add('film-seventies', 'Seventies Album', 'A print that yellowed behind album plastic.', { stock: 'gold200', age: 9, ev: .5, paper: .88, warm: .42, soft: .26, vignette: .25, grain: 1.2, dust: .1 });
  add('film-fakeir', 'False-Colour Infrared', 'Leaves turn crimson. Infrared is guessed from colour, as phones block it.', { stock: 'irc', soft: .08, halo: 1.2 });
  add('film-irbw', 'White Leaves', 'Glowing foliage and black skies. Infrared is guessed from colour.', { stock: 'irbw', ev: -.4, haze: .2, grain: 1.2 });
  add('film-silver', 'Fine Silver', 'Slow black and white with long, clean tones.', { stock: 'bw100', format: 'm67', soft: .04, tone: -.2 });
  add('film-street', 'Street 400', 'Classic grainy black and white, pushed one stop.', { stock: 'bw400', push: 1, ev: -.4, grain: 1.4, paper: 1.06, vignette: .22 });
  add('film-club', 'Jazz Club 3200', 'Huge crystals for almost no light.', { stock: 'bw3200', push: 1, ev: -.1, grain: 1, vignette: .3, halo: 2, haze: .08 });
  add('film-ortho', 'Blind to Red', 'Early film that cannot see red: dark lips, pale skies.', { stock: 'ortho', format: 'm67', soft: .4, haze: .26, vignette: .5, tone: .45, grain: 1.8, warm: .12 });
  add('film-sepia', 'Attic Portrait', 'Toned silver print with a yellowed base and dust.', { stock: 'ortho', format: 'm67', soft: .6, haze: .35, vignette: .65, tone: 1, warm: .3, paper: .94, uneven: .3, dust: .45, grain: 1.5 });
  // Single-use cameras: one plastic lens, one shutter speed, a roll of fast film and the lab on the corner.
  const plastic = { edge: .2, smear: -.3, barrel: -.15, glow: .1, corner: .12, fringe: .11, vignette: .22 }, film = { stock: 'throw800', ...plastic, paper: 1.14, colour: -.15 };
  add('film-click-lens', 'Plastic Lens, Clean Camera', 'The little throwaway lens on a good digital body: deep sky, sharp middle, soft dark corners.', { stock: 'sensor', ...plastic, glow: .22, paper: 1.08, edge: .22, smear: .3, barrel: -.4, corner: .22, vignette: .32, rays: .36 }, '2:3');
  add('film-click', 'Point and Click', 'Twenty-seven shots, no settings, prints on Thursday.', { ...film, rays: .25, ev: .35 }, '2:3');
  add('film-click-flash', 'Close Enough to Flash', 'Whoever stands near gets all the light. Everyone else is a green dark.', { ...film, flash: 1, ev: .25 }, '2:3');
  add('film-click-sun', 'Straight Into the Sun', 'Shoot toward the light and it breaks into pale fans of colour.', { ...film, rays: 1, glow: .24, haze: .06, ev: .3 }, '2:3');
  add('film-click-warm', 'Warm Summer Prints', 'Peach whites and brown shadows, like a good week kept in an envelope.', { ...film, kelvin: 7200, warm: .2, matte: .5, paper: .9, rays: .4, ev: .4 }, '2:3');
  add('film-click-teal', 'Teal Matinee', 'Matte blacks gone blue-green, with honey in the lamps.', { ...film, matte: -.55, smear: .4, edge: .36, glow: .36, haze: .08, kelvin: 5300, warm: .1, ev: .3, colour: -.05, rays: .4 }, '2:3');
  add('film-click-mono', 'Throwaway Silver', 'The black and white one. Coarse, glowing and always a bit off.', { stock: 'bw400', ...plastic, rays: .4, grain: 1.7, ev: .2, paper: .92, tone: .1, matte: .06 }, '2:3');
  add('film-click-pool', 'Waterproof One', 'A camera in a clear plastic box, at the shallow end.', { ...film, edge: .4, water: 1.3, glow: .28, rays: .6, ev: .5, colour: .1 }, '2:3');
  add('film-click-glovebox', 'Left in the Glovebox', 'Forgotten in a hot car for years, then developed anyway.', { ...film, age: 15, fade: .3, matte: .35, ev: 1, uneven: .3, grain: 1.3, kelvin: 5100, leak: .22, leakpos: .37, rays: .3, paper: .94 }, '2:3');
  // More decades and processes.
  add('film-postcard', 'Seaside Postcard', 'Turquoise water and cream clouds from a rack by the pier.', { stock: 'postcard', format: 'm67', warm: .2, soft: .16, colour: .15, ev: .05, vignette: .06, kelvin: 5200 });
  add('film-noir', 'Noir Push', 'Starved of light and forced in the developer until only black and white are left.', { stock: 'bw400', ev: -.8, push: 2, paper: 1.3, vignette: .55, halo: 3, haze: .14, grain: 1.7, tone: -.35, colour: .3 });
  add('film-pinkalbum', 'Pink Family Album', 'Decades in a drawer took the cyan dye and left rose shadows.', { stock: 'day400', fade: .72, ev: .2, paper: .9, soft: .26, warm: .12, vignette: .2, dust: .14, grain: 1.2 });
  add('film-sunbleached', 'Shop Window', 'A print bleached by years of sun until mostly blue was left.', { stock: 'gold200', fade: -1, ev: -.1, paper: .85, kelvin: 4600, soft: .14, haze: .06, vignette: 0 });
  add('film-underwater', 'Neon Underwater', 'Loud slide film six metres down, where red has nearly gone.', { stock: 'slide50', water: 5, ev: .35, colour: .4, push: .3, paper: .85, haze: .4, soft: .2, halo: 2, grain: 1.6, vignette: .5 });
  add('film-winter', 'Winter Slide', 'Thin cold sun, pale snow and a clean blue in the shade.', { stock: 'slide50', kelvin: 3700, ev: .1, paper: .72, colour: -.3, soft: .06, vignette: .05 });
  add('film-xray', 'Double-Coated X-Ray', 'Hospital film with emulsion on both faces: steep, cold and glowing.', { stock: 'xray', format: 'm67', tone: -1, ev: -.1, vignette: .2, halo: 1.6, grain: 1.6, uneven: .2 });
  add('film-lamplight', 'Lamplight Room', 'Daylight film indoors, so every bulb turns to honey.', { stock: 'gold200', kelvin: 9000, warm: .4, ev: -.1, push: .5, haze: .26, halo: 2, vignette: .4, grain: 1.5, soft: .14, colour: -.1 });
  add('film-drugstore', 'One Hour Lab', 'A glossy nineties print, contrasty and a little magenta.', { stock: 'minilab', ev: .15, paper: 1.12, colour: .2, soft: .1, vignette: .1, grain: 1.1 });
  add('film-tunnel', 'Tunnel Vision', 'A small, bold lens: burning colour in the middle, night at the edges.', { stock: 'slide50', ev: .55, colour: .75, vignette: 1, paper: 1.15, soft: .3, fringe: .45, grain: 1.5, kelvin: 5900 });
  add('film-concert', 'Pushed Concert', 'Stage light on fast tungsten film, pushed hard, reds running.', { stock: 'tung800', ev: -1, push: 2.2, colour: .7, halo: 1.7, haze: .2, kelvin: 4200, vignette: .4, grain: 1.7, paper: 1.05 });
  add('film-wedding', 'Pastel Wedding', 'Portrait film given two stops too much light, all peach and mint.', { stock: 'soft160', format: 'm67', ev: 1.05, paper: .62, colour: .15, haze: .24, soft: .16, vignette: 0, kelvin: 5700, grain: .8 });
  add('film-twocolour', 'Two-Colour Talkie', 'Early colour with only two dyes: salmon skin, teal everything else.', { stock: 'two', soft: .3, haze: .14, vignette: .35, grain: 1.5, colour: .35, dust: .3 }, '4:3');
  add('film-threestrip', 'Three-Strip Epic', 'Three negatives, three clean dyes, and lipstick you can see from the balcony.', { stock: 'strip', ev: .1, soft: .16, haze: .1, colour: .25, vignette: .16, warm: .08 }, '4:3');
  add('film-starch', 'Starch Plate 1908', 'Colour from dyed potato starch: soft, dotted and a little dark.', { stock: 'starch', soft: .4, haze: .16, vignette: .4, warm: .16, ev: -.1 });
  add('film-wetplate', 'Wet Plate', 'Hand-poured silver on dark metal. Blue looks white and red looks black.', { stock: 'wet', format: 'm67', soft: .7, vignette: .7, uneven: 1, tone: -.2, colour: -.7, haze: .1, dust: .7, grain: 1.3, ev: .9, paper: 1.12 });
  add('film-blueprint', 'Blueprint Garden', 'Iron salts instead of silver, washed out to deep Prussian blue.', { stock: 'iron', format: 'm67', soft: .2, uneven: .35, vignette: .05, grain: 1.6, ev: .3 });
  add('film-disc', 'Disc Camera 1983', 'A negative the size of a fingernail, blown up well past its limits.', { stock: 'day400', format: 'disc', grain: 1.3, soft: .3, vignette: .2, colour: -.25, kelvin: 5200, paper: 1.08, fade: .2, ev: .1 });
})();
