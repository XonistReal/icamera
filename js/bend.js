// Circuit-bent camera: knobs, soldering tools and looks. The simulation is in bend-worker.js.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
{
  const k = (group, key, label, min, max, step, def, help) => ({ group, key, label, min, max, step, def, help });
  const s = (group, key, label, options, def, help) => ({ group, key, label, options, def, help });
  const LINES = [[0, 'Good'], [1, 'Halves'], [2, 'Quarters'], [3, 'Eighths'], [4, '16ths'], [5, '32nds'], [6, '64ths']];
  const controls = [
    k('Sensor', 'gain', 'Sensor gain', -2, 4, .1, 0, 'Turns the sensor signal up before it is measured, in stops. More gain pushes more of the scene through the bent wires.'),
    k('Sensor', 'offset', 'Sensor offset', -1, 1, .02, 0, 'Shifts every reading up or down before the converter. Slides colour bands across the picture.'),
    k('Sensor', 'sub', 'Substrate voltage', 0, 1, .01, 0, 'Lowers how much light each pixel can hold. Bright areas overflow and spill up and down.'),
    k('Sensor', 'smear', 'Light leak while shifting', 0, 1, .01, 0, 'Bright lights leak into their whole column, leaving vertical beams.'),
    k('Sensor', 'heat', 'Hot amplifier', 0, 1, .01, 0, 'The output amplifier runs hot and glows into one corner, with extra noise.'),
    k('Clocks', 'row', 'Weak row clock', 0, 1, .01, 0, 'Rows do not shift down fully, so light drags into curtains.'),
    k('Clocks', 'pix', 'Weak pixel clock', 0, 1, .01, 0, 'Pixels do not shift sideways fully, so detail smears to the right.'),
    k('Clocks', 'reset', 'Stuck reset gate', 0, 1, .01, 0, 'The output is not emptied between pixels, so light piles up along the line.'),
    s('Clocks', 'vclk', 'Row clock speed', [[.5, 'Half'], [1, 'Normal'], [2, 'Double'], [3, 'Triple'], [4, 'Four times']], 1, 'Rows are read slower or faster than the picture is built, so it stretches or repeats.'),
    s('Clocks', 'hclk', 'Pixel clock speed', [[.5, 'Half'], [1, 'Normal'], [2, 'Double'], [3, 'Triple'], [4, 'Four times']], 1, 'The same, across each line.'),
    s('Clocks', 'phase', 'Colour clock phase', [[0, 'Right'], [1, 'One pixel late'], [2, 'One row late'], [3, 'Both late']], 0, 'The processor loses track of which pixel is red, green or blue.'),
    k('Timing', 'sync', 'Line sync slip', 0, 1, .01, 0, 'Lines start at the wrong moment and the picture tears sideways.'),
    k('Timing', 'skew', 'Line length error', -2, 2, .05, 0, 'Each line is a little too long or short, so the picture leans and wraps.'),
    k('Timing', 'roll', 'Frame sync roll', 0, 1, .01, 0, 'The frame start is missed and the picture rolls.'),
    k('Analog', 'echo', 'Cable echo', 0, 1, .01, 0, 'The signal bounces back along a loose ribbon cable and leaves a second, shifted picture.'),
    k('Analog', 'edge', 'Edge booster', 0, 1, .01, 0, 'The sharpening circuit is overdriven, so outlines overshoot.'),
    k('Analog', 'sag', 'Reference sag', 0, 1, .01, 0, 'Bright parts drain the converter reference and pull down the rest of the line.'),
    k('Analog', 'hum', 'Dying battery', 0, 1, .01, 0, 'Supply ripple makes soft bars that bend the lines and roll through the live picture.'),
    k('Analog', 'clamp', 'Black level drift', 0, 1, .01, 0, 'Each line forgets where black is, giving uneven horizontal bands.'),
    s('Data', 'over', 'Converter overflow', [[0, 'Clips'], [1, 'Wraps round']], 0, 'When the reading is too bright it starts again from black, making rings.'),
    k('Data', 'loose', 'Loose joint', 0, 1, .01, 0, 'The soldered wires only touch part of the time, so bands of the picture come out normal.'),
    s('Memory', 'memop', 'Address fault', [['stuck', 'Stuck low'], ['swap', 'Flipped'], ['mirror', 'Counts backwards'], ['cross', 'Crossed']], 'stuck', 'What happens to the bent memory address wire: blocks repeat, trade places, mirror, or follow the other direction.'),
    s('Memory', 'memx', 'Column address wire', LINES, 0, 'Which column wire is bent. Sets the block width.'),
    s('Memory', 'memy', 'Row address wire', LINES, 0, 'Which row wire is bent. Sets the block height.'),
    k('Memory', 'burst', 'Misplaced bursts', 0, 1, .01, 0, 'Chunks of the picture are written to the wrong place.'),
    k('Memory', 'stale', 'Leftover memory', 0, .95, .01, 0, 'Some chunks are not rewritten, so older frames show through when things move.'),
    k('Processor', 'wbr', 'Red register', -3, 3, .1, 0, 'Bends the red white balance value, in stops.'),
    k('Processor', 'wbg', 'Green register', -3, 3, .1, 0, 'Bends the green value, in stops.'),
    k('Processor', 'wbb', 'Blue register', -3, 3, .1, 0, 'Bends the blue white balance value, in stops.'),
    k('Processor', 'hue', 'Colour phase', -180, 180, 1, 0, 'Turns every colour round the wheel, as when the colour reference is late.'),
    k('Processor', 'sat', 'Colour level', 0, 2.5, .05, 1, 'Strength of the colour signal. Zero is black and white.'),
    k('Processor', 'black', 'Black register', 0, 1, .01, 0, 'Readings below this are treated as black.'),
    s('Processor', 'tone', 'Gamma table', [['normal', 'Normal'], ['negative', 'Backwards'], ['fold', 'Folded'], ['fold2', 'Folded twice']], 'normal', 'The brightness table is read with bent address wires, which turns the picture negative or solarises it.'),
    s('Processor', 'tonech', 'Table fault on', [['all', 'All colours'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']], 'all', 'Which colour goes through the bent table.'),
  ];
  const wireOps = [
    { key: 'short', label: 'Short', color: '#ff5470', help: 'Touches two data wires together. Whichever pulls low wins, on both.' },
    { key: 'jumper', label: 'Jumper', color: '#54e0c7', help: 'Sends one sensor wire into a different processor pin.' },
    { key: 'invert', label: 'Invert', color: '#ffd84a', help: 'Like a jumper, with the signal flipped.' },
    { key: 'divide', label: 'Divide', color: '#7db4ff', help: 'A flip-flop that changes state each time the wire goes high.' },
    { key: 'cut', label: 'Cut', color: '#ffffff', help: 'Disconnects a processor pin. It floats and picks up its neighbour.' },
  ];
  // Wires in short form: "s8-11" shorts 8 and 11, j jumper, i invert, d divide, c cut. Wire 11 carries the biggest step.
  const OP = { s: 'short', j: 'jumper', i: 'invert', d: 'divide', c: 'cut' };
  const wires = t => t ? t.split(' ').map(w => { const [a, b = a] = w.slice(1).split('-').map(Number); return { op: OP[w[0]], a, b }; }) : [];

  // Random but restrained: a wire recipe, one structural fault, one colour fault.
  function random(rng = Math.random) {
    const r = (a, b, st = .01) => +(Math.round((a + rng() * (b - a)) / st) * st).toFixed(2), pick = a => a[Math.floor(rng() * a.length)], p = { wires: [] }, n = 1 + (rng() < .45) + (rng() < .1);
    for (let i = 0; i < n; i++) { const op = pick(['short', 'short', 'short', 'short', 'jumper', 'jumper', 'invert', 'divide']), b = 9 + Math.floor(rng() * 3); let a = op === 'divide' ? 9 + Math.floor(rng() * 2) : 7 + Math.floor(rng() * 4); if (a === b) a = b - 1 - Math.floor(rng() * 2); p.wires.push({ op, a, b }); }
    const S = [() => { p.row = r(.45, .95); }, () => { p.sync = r(.1, .5); }, () => { p.reset = r(.2, .6); }, () => { p.memop = pick(['stuck', 'swap', 'mirror', 'cross']); p[pick(['memx', 'memy'])] = 1 + Math.floor(rng() * 4); }, () => { p.sag = r(.3, .8); }, () => { p.echo = r(.3, .8); }, () => { p.edge = r(.2, .7); }, () => { p.hum = r(.3, .8); }, () => { p.burst = r(.2, .6); }, () => { p.sub = r(.4, .8); }, () => { p.clamp = r(.2, .6); }];
    if (rng() < .75) pick(S)(); if (rng() < .25) pick(S)(); if (rng() < .35) p.loose = r(.2, .6);
    if (rng() < .5) p.hue = r(-180, 180, 1); if (rng() < .3) p.sat = r(0, 1.6, .05); if (rng() < .4) p.gain = r(-.5, 1.2, .1); if (rng() < .3) p.black = r(.05, .3); if (p.wires.some(w => w.op === 'invert' && w.b > 8)) p.black = r(.2, .4); if (rng() < .12) p.tone = pick(['negative', 'fold']);
    return p;
  }
  const macros = [
    { key: 'light', label: 'Light', less: 'Dark', more: 'Bright', params: { gain: [-1.1, 1.3] } },
    { key: 'colour', label: 'Colour', less: 'Grey', more: 'Loud', params: { sat: [0, 2.1] } },
    { key: 'palette', label: 'Palette', less: 'Turn back', more: 'Turn on', params: { hue: [-120, 120] } },
    { key: 'melt', label: 'Melt', less: 'Solid', more: 'Running', params: { row: [0, .5], pix: [0, .4], smear: [0, .3] } },
    { key: 'tear', label: 'Tear', less: 'Steady', more: 'Torn', params: { sync: [0, .28], hum: [0, .4], clamp: [0, .12], skew: [0, .15] } },
    { key: 'edge', label: 'Ghosts', less: 'Clean', more: 'Haunted', params: { echo: [0, .7], edge: [0, .35] } },
    { key: 'chaos', label: 'Chaos', less: 'Tame', more: 'Wild', params: { burst: [0, .45], stale: [0, .3], heat: [0, .3], sag: [0, .2] } },
  ];
  IC.engines.bend = { controls, macros, wireOps, random, workerURL: 'js/bend-worker.js' };
  const L = (id, name, blurb, w, params, aspect) => IC.looks.push({ id: 'bend-' + id, family: 'bend', name, blurb, params: { wires: wires(w), ...params }, ...(aspect && { aspect }) });

  // Bends in the data wires
  L('oil-sky', 'Oil Sky', 'Skies turn into slicks of rainbow contour.', 's8-11 j8-10', { sat: 1.2 });
  L('contour-map', 'Contour Map', 'Every step of brightness gets its own colour.', 'j8-11 j9-10', { black: .12, gain: -.3 });
  L('neon-idol', 'Neon Idol', 'Flat black figures against acid green and white hot light.', 's10-11 s9-10', { gain: 1.4, wbg: .7, black: .1 });
  L('stained-glass', 'Stained Glass', 'Deep jewel colours with black gaps between.', 's9-10', { sat: 1.3 });
  L('oxide', 'Oxide', 'Dark verdigris greens with rust showing through.', 's8-11', { sag: .55, sat: 1.3 });
  L('sulphur', 'Sulphur', 'Violet and yellow, dusted with noise.', 's6-9', { hue: -100, sat: 1.6, gain: .6, black: .08 });
  L('reef', 'Reef', 'A negative reef of green and blue.', 'j7-11', { tone: 'negative', gain: -.1 });
  L('sun-rings', 'Sun Rings', 'Bright light wraps round into haloes.', '', { gain: 1.6, over: 1, hue: 20 });
  L('blue-hour', 'Blue Hour', 'Only the blue register still answers.', 's9-10', { wbr: -3, wbg: -3, wbb: 1, gain: .3 });
  L('ember', 'Ember', 'Black shadows with coals in the highlights.', 's9-10', { wbr: .9, wbg: -1.1, wbb: -3, black: .06, gain: .8 });
  L('red-room', 'Red Room', 'Everything reads red, in hard steps.', 's8-9', { wbg: -3, wbb: -3, gain: -.2 });
  L('phosphor', 'Phosphor', 'Green glow in torn black lines.', 'j8-9', { wbr: -3, wbb: -3, clamp: .3, edge: .15 });
  L('silver-short', 'Silver Short', 'Almost no colour, just broken steps of grey.', 's8-10', { sat: .1, gain: .7, black: .04 });
  // Clocks and charge
  L('curtain', 'Curtain', 'Light drags down in long crimson threads.', 's9-11', { row: .9, gain: 1, wbg: -1.8, wbb: -2.6, black: .15 });
  L('melt', 'Melt', 'Colours run down the frame like wet paint.', 's8-10', { row: .5, reset: .2 });
  L('acid-rain', 'Acid Rain', 'Toxic green falling in streaks.', 's9-10', { row: .8, wbg: .8, wbr: -1.4, wbb: -2, black: .08 });
  L('midnight', 'Midnight Curtain', 'Blue threads, with clear bands where the joint lets go.', 's9-10 s7-11', { row: .52, loose: .5, hue: -104, black: .15 });
  L('overflow', 'Overflow', 'Highlights spill up and down the frame.', '', { sub: .14, smear: .25 });
  L('two-up', 'Twice Over', 'The counters run double speed and the scene repeats.', 's8-10', { vclk: 2, hclk: 2 });
  L('wrong-pixel', 'Wrong Pixel', 'Red and blue have changed places.', '', { phase: 3 });
  // Timing and analog
  L('lost-sync', 'Lost Sync', 'Lines let go and the picture tears.', 's8-11', { sync: .4 });
  L('lean', 'Long Lines', 'The picture leans over and wraps round.', '', { skew: 1, hue: -30, echo: .15 });
  L('echo', 'Ribbon Echo', 'Ghost copies trail to the right.', 'j9-8', { echo: .7 });
  L('ink-line', 'Ink Line', 'Overdriven edges on near black.', 's10-9', { edge: .8, sat: .15, black: .08 });
  L('weather', 'Scan Weather', 'Drifting bands of coloured static over black.', 'j8-10', { clamp: .45, hum: .6, loose: .23, sat: .4, black: .1 });
  L('low-battery', 'Low Battery', 'Tired and humming, still readable.', '', { hum: .5, clamp: .15, sat: .8 });
  L('hot-chip', 'Hot Chip', 'A violet glow creeps in from one corner.', '', { heat: .65, gain: .2 });
  // Memory
  L('kaleido', 'Kaleidoscope', 'Memory counts backwards and mirrors the scene.', '', { memop: 'mirror', memx: 1 });
  L('checker', 'Crossed Address', 'Tiles of the picture turn up in the wrong places.', 's8-10', { memop: 'cross', memx: 3, memy: 3 });
  L('shutters', 'Shutters', 'Narrow strips of the scene trade places.', '', { memop: 'swap', memx: 5 });
  L('late-pages', 'Late Pages', 'Chunks of the frame land in the wrong place.', '', { burst: .5, stale: .3 });
  L('loose-joint', 'Loose Joint', 'Mostly normal, until the wire touches.', 's8-10', { loose: .55 });
  // Gamma table
  L('solar', 'Solar Plate', 'Bright and dark trade places at the middle.', '', { tone: 'fold', sat: 1.6 });
  L('dark-slide', 'Dark Slide', 'A cold negative with ink black light.', 's7-9', { tone: 'negative', sat: .7, gain: .3 });
  // Softer palettes
  L('lemon-lilac', 'Lemon and Lilac', 'Blue folds back on itself: butter skies, lilac shadows.', '', { tone: 'fold', tonech: 'blue', sat: .6, gain: .4, hue: -10 });
  L('jade', 'Copper and Jade', 'Red folds instead, so warm things cool and shadows rust.', '', { tone: 'fold', tonech: 'red', sat: .7, gain: .1, edge: .1 });
  L('rose-quartz', 'Rose Quartz', 'One gentle jumper: dusty pinks, soft edges, faint contours.', 'j9-8', { pix: .5, sat: .6, hue: -15, gain: .2 });
  L('soft-rain', 'Soft Rain', 'Pale blue light running down a window.', '', { row: .22, hue: -150, sat: .6, gain: .2 });
  L('peach-drift', 'Peach Drift', 'Pixels leave a little of themselves behind and the scene drifts right.', '', { pix: .9, hue: 25, sat: .8, gain: .1, echo: .25 });
  L('hydrangea', 'Hydrangea', 'Highlights wrap round once into mauve and periwinkle.', '', { over: 1, gain: .8, sat: .5, hue: -70 });
  L('ultraviolet', 'Ultraviolet', 'A sticking reset gate and a colour clock turned to violet.', '', { reset: .55, hue: -60, sat: 1.3, black: .05 });
  L('amber', 'Amber Monitor', 'Every colour lands on one warm channel, with a tired hum.', '', { phase: 2, hue: 78, clamp: .12, hum: .25, edge: .2 });
  // Print and paper
  L('litho', 'Litho Stone', 'Brightness folded twice, leaving silver outlines and terracotta.', '', { tone: 'fold2', sat: .3 });
  L('paperback', 'Paperback Cover', 'A few flat inks on cheap paper.', 's8-9', { sat: .75, gain: .3, edge: .15 });
  L('woodcut', 'Woodcut', 'Three wires tied together carve the scene into ink and paper.', 's9-10 s10-11', { sat: .1, gain: 1.2, black: .05, clamp: .1 });
  L('bubblegum', 'Bubblegum', 'The top wire hangs loose and highlights pop pink.', 'c11', { gain: .5, black: .08, sat: .8, hue: -10 });
  // Woven and folded
  L('loom', 'Loom', 'A flip-flop threads the picture into coloured yarn.', 'd9-10', { sat: .5, gain: .3 });
  L('sunset-weave', 'Sunset Weave', 'The same trick on the biggest wire: orange, magenta and gold stripes.', 'd10-11', { sat: 1, black: .12, hue: 10 });
  L('folded-paper', 'Folded Paper', 'Rows and columns both count backwards, like an ink blot.', '', { memop: 'mirror', memx: 2, memy: 1, hue: -150, sat: .6 });
  L('low-tide', 'Low Tide', 'Bright light drains the line behind it, leaving sea green on black.', '', { sag: .7, row: .1, hue: 160, sat: .9, gain: .7 });
}
