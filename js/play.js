// Playing a look by hand. Turns a finger, the tilt of the phone, the microphone and held keys into numbers for P.play.
// No page parts in here, so it can be tested on its own. The panel is in js/ui.js.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Play = (() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), T = (key, label, params, x = {}) => ({ key, label, params, ...x });
  // Settings that cost too much to change many times a second: they rebuild tables or change the size of the picture.
  const SLOW = { film: ['push', 'age', 'paper', 'tone', 'fade'], emul: ['push', 'age', 'crystal'], tape: ['lines'], digi: ['mp'], bend: [], vbend: ['before', 'after'], chain: [] };
  // Extra things to move, besides the simple knobs of each engine. turn: a colour phase, which goes round and round.
  const MORE = {
    bend: [T('hue', 'Colour phase', { hue: [-180, 180] }, { turn: true }), T('roll', 'Rolling', { roll: [0, .6] })],
    vbend: [T('hue', 'Colour phase', { hue: [-180, 180] }, { turn: true }), T('slant', 'Slant', { hhold: [-.35, .35] }), T('roll', 'Rolling', { vhold: [-.4, .4] }), T('fold', 'Folding', { fold: [0, .8], solar: [0, .7] })],
    tape: [T('hue', 'Colour phase', { hue: [-40, 40] }), T('track', 'Tracking', { tracking: [0, 1], jitter: [0, .7], headsw: [0, .6] }), T('signal', 'Weak signal', { rf: [0, .7] })],
    digi: [T('crush', 'Crushing', { levels: [256, 5], jpeg: [95, 6] }), T('shake', 'Shaking', { shake: [0, 1], comb: [0, 1] })],
    film: [T('leak', 'Light leak', { leak: [0, 1] }), T('place', 'Place of the leak', { leakpos: [0, 1], leak: [.8, .8] }), T('dark', 'Dark corners', { vignette: [0, 1] })],
    emul: [T('leak', 'Claw leak', { leak: [0, 1] }), T('weave', 'Unsteady film', { weave: [0, 1] }), T('dark', 'Dark corners', { vignette: [0, 1] })],
    chain: [],
  };
  const DROP = { bend: ['palette'], vbend: ['wheel'] }; // the same colour phase, without going round

  // What each input moves when nobody has chosen. Same order as SOURCES.
  const SOURCES = [['px', 'Finger sideways'], ['py', 'Finger up and down'], ['tx', 'Tilt sideways'], ['ty', 'Tilt back and forth'], ['bass', 'Bass'], ['loud', 'Loudness'], ['hit', 'Beats']];
  const READY = {
    bend: { px: 'hue', py: 'tear', tx: 'hue', ty: 'melt', bass: 'melt', loud: 'edge', hit: 'tear' }, vbend: { px: 'hue', py: 'layers', tx: 'hue', ty: 'echo', bass: 'slant', loud: 'layers', hit: 'chaos' },
    tape: { px: 'hue', py: 'track', tx: 'warmth', ty: 'glow', bass: 'wear', loud: 'spill', hit: 'track' }, digi: { px: 'warmth', py: 'crush', tx: 'warmth', ty: 'dream', bass: 'contrast', loud: 'noise', hit: 'shake' },
    film: { px: 'warmth', py: 'light', tx: 'place', ty: 'dream', bass: 'light', loud: 'dream', hit: 'leak' }, emul: { px: 'warmth', py: 'light', tx: 'warmth', ty: 'glow', bass: 'light', loud: 'glow', hit: 'leak' },
  };

  // Keys to hold. to: where numbers go while held; run(now, beat): numbers that keep changing; set: switches; still: the picture stops.
  const rnd = n => { let v = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); v ^= v >>> 13; v = Math.imul(v, 0xc2b2ae35); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }, side = b => rnd(b * 7 + 1) * 2 - 1;
  const M = (key, label, x) => ({ key, label, ...x }), FREEZE = x => M('freeze', 'Freeze', { still: true, ...x });
  const MOVES = {
    bend: [M('tear', 'Tear', { to: { sync: .55, hum: .4, loose: .3 }, run: (t, b) => ({ skew: .55 * side(b) }) }), FREEZE(), M('burst', 'Burst', { to: { burst: .85, clamp: .45 }, run: (t, b) => ({ hue: 360 * rnd(b) - 180, stale: .7 * rnd(b + 9) }) }), M('spin', 'Colour spin', { turn: .55, to: { sat: 1.7 } }),
      M('roll', 'Roll', { to: { roll: .75 } }), M('ghost', 'Ghosts', { to: { stale: .85, echo: .8 } }), M('melt', 'Melt', { to: { row: .6, pix: .5, smear: .4 } })],
    vbend: [M('tear', 'Tear', { to: { sync: .45, grip: .08, burst: .6 }, run: (t, b) => ({ hhold: .38 * side(b) }) }), FREEZE(), M('burst', 'Burst', { to: { sat: 3 }, run: (t, b) => ({ fold: .85 * rnd(b), solar: rnd(b + 5) > .55 ? .75 : 0, hue: 360 * rnd(b + 3) - 180 }) }), M('spin', 'Colour spin', { turn: .55, to: { sat: 2.2 } }),
      M('roll', 'Roll', { to: { vhold: .45 } }), M('loop', 'Endless', { to: { loop: .82, zoom: -.35, spin: .2, loophue: 40 } }), M('paint', 'Paint', { to: { tintin: 1, bands: 5 } })],
    tape: [M('tear', 'Tear', { to: { tracking: 1, jitter: .85, headsw: .8 } }), FREEZE({ set: { transport: 1 } }), M('burst', 'Snow', { to: { rf: .75, dropouts: .9 } }), M('spin', 'Colour spin', { to: { sat: 1.6 }, run: t => ({ hue: 40 * Math.sin(t * 5) }) }), M('search', 'Search', { set: { transport: 2 } }), M('back', 'Rewind', { set: { transport: 3 } }), M('crease', 'Crease', { to: { crease: 1, weakc: .6 } })],
    digi: [M('tear', 'Tear', { to: { comb: 1, shake: 1, banding: .7 } }), FREEZE(), M('burst', 'Crush', { to: { levels: 4, jpeg: 4 } }), M('spin', 'Colour spin', { to: { sat: 1.8 }, run: t => ({ temp: .9 * Math.sin(t * 4), tint: .9 * Math.cos(t * 4) }) }), M('neg', 'Negative', { set: { effect: 'negative' } }), M('night', 'Night sight', { set: { effect: 'night' }, to: { iso: 2400 } }), M('flash', 'Flash', { to: { flash: 1 } })],
    film: [M('burn', 'Burn', { to: { leak: 1, ev: 1.5 }, run: t => ({ leakpos: .5 + .5 * Math.sin(t * 1.7) }) }), FREEZE(), M('flicker', 'Flicker', { run: (t, b) => ({ ev: 1.1 * side(b), kelvin: 5500 + 1600 * side(b + 4) }) }), M('sun', 'Into the sun', { to: { haze: 1, halo: 4, soft: .5 } }), M('dusk', 'Dusk', { to: { ev: -1.8, vignette: 1, kelvin: 3600 } }), M('dirt', 'Dirt', { to: { dust: 1, uneven: .7 } }), M('swing', 'Colour swing', { run: t => ({ kelvin: 5600 + 3000 * Math.sin(t * 3) }) })],
    emul: [M('burn', 'Burn', { to: { leak: 1, ev: 1.5 } }), FREEZE(), M('jump', 'Jump', { to: { weave: 1, wear: .7 } }), M('sun', 'Into the sun', { to: { haze: 1, halo: 4, lamp: 8 } }), M('dusk', 'Dusk', { to: { ev: -1.8, vignette: 1, balance: 3600 } }), M('dirt', 'Dirt', { to: { wear: 1, uneven: .7 } })],
  };

  // In a chain the last bent machine is played, or else the last tape, or else the last machine.
  function stepOf(look) {
    if (look.family !== 'chain') return { family: look.family, params: look.params, pre: '' }; const s = look.params.steps; let i = -1;
    for (const f of [['bend', 'vbend'], ['tape'], ['digi', 'film', 'emul']]) { for (let k = s.length - 1; k >= 0 && i < 0; k--) if (f.includes(s[k].family)) i = k; if (i >= 0) break; }
    return { family: s[i].family, params: s[i].params, pre: `${i + 1}.` };
  }
  const control = (f, k) => IC.engines[f].controls.find(c => c.key === k);
  function targets(f) {
    const E = IC.engines[f], out = []; for (const m of [...(E.macros || []), ...(MORE[f] || [])]) {
      if ((DROP[f] || []).includes(m.key)) continue; const params = {}; for (const k in m.params) { const c = control(f, k); if (c && !c.options && !SLOW[f].includes(k)) params[k] = m.params[k]; }
      if (Object.keys(params).length) out.push({ key: m.key, label: m.label, params, turn: !!m.turn });
    } return out;
  }
  const moves = f => MOVES[f] || [];
  // The choices for one engine, with the owner's own on top. 'none' switches an input off; keys is the row of held keys.
  function mapOf(f, own) {
    const t = targets(f), m = {}, o = own && typeof own === 'object' ? own : {}; for (const [s] of SOURCES) m[s] = o[s] === 'none' || t.some(x => x.key === o[s]) ? o[s] : READY[f][s];
    const mv = moves(f), k = Array.isArray(o.keys) ? o.keys : []; m.keys = [0, 1, 2, 3].map(i => mv.some(x => x.key === k[i]) ? k[i] : mv[i].key); return m;
  }
  const round = v => Math.round(v * 1000) / 1000, wrap = v => ((v + 180) % 360 + 360) % 360 - 180;
  // inputs: {px, py, tx, ty} each -1..1, {bass, loud, hit} each 0..1. held: {moveKey: 0..1}. now in seconds; spun: turns of the colour spin so far.
  // Returns numbers for P.play, or null when nothing moves away from the look.
  function values(look, map, inputs, held, now, spun = 0, calm = false) {
    const { family: f, params, pre } = stepOf(look), o = {}, sum = {}, ts = targets(f), base = k => { const c = control(f, k), v = params[k]; return v === undefined ? c.def : v; }, at = k => o[k] === undefined ? base(k) : o[k];
    for (const [s] of SOURCES) if (inputs[s] && map[s] !== 'none') sum[map[s]] = (sum[map[s]] || 0) + inputs[s];
    for (const x of ts) {
      let t = sum[x.key]; if (!t) continue; if (!x.turn) t = clamp(t, -1, 1); if (f === 'emul') t = Math.round(t * 12) / 12; // crystal film works its tables out again, so it moves in steps
      for (const k in x.params) { const [lo, hi] = x.params[k], from = base(k), to = t > 0 ? hi : lo, d = to - from; if (x.turn) { o[k] = wrap(at(k) + t * 180); continue; } if (d * (hi - lo) * t < 0) continue; /* the look is past that end already */ o[k] = k === 'levels' ? at(k) * (to / from) ** Math.abs(t) : at(k) + d * Math.abs(t); }
    }
    const beat = Math.floor(now * (calm ? 2.5 : 8));
    for (const m of moves(f)) {
      const a = held[m.key]; if (!a) continue; const go = { ...(m.to || {}), ...(m.run ? m.run(now, beat) : {}) };
      for (const k in go) { const c = control(f, k); if (!c) continue; o[k] = at(k) + (go[k] - at(k)) * a; } if (m.set && a > .5) for (const k in m.set) o[k] = m.set[k];
    }
    if (spun && control(f, 'hue') && control(f, 'hue').max >= 180) o.hue = wrap(at('hue') + spun * 360);
    const out = {}; let n = 0; for (const k in o) { const c = control(f, k), v = c.options ? o[k] : round(clamp(o[k], c.min, c.max)); if (v === base(k)) continue; out[pre + k] = v; n++; } return n ? out : null;
  }
  const still = (f, held) => moves(f).some(m => m.still && held[m.key] > .5), spins = (f, held) => moves(f).reduce((s, m) => s + (m.turn && held[m.key] ? m.turn * held[m.key] : 0), 0);

  // Which way is up, seen from the phone, out of the two angles it reports. Safe at every angle, unlike the angles themselves.
  // Then: how far it leans sideways and back from where it was held. turn: how far the page is rotated on the phone, in degrees.
  function up(beta, gamma, turn = 0) { const r = Math.PI / 180, b = beta * r, g = gamma * r, a = turn * r, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b); return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), Math.cos(b) * Math.cos(g)]; }
  function lean(u) { return [-Math.asin(clamp(u[0], -1, 1)) * 57.2958, Math.asin(clamp(u[2], -1, 1)) * 57.2958]; } // sideways (right is plus), back
  const reach = (d, full = 32, slack = 1.6) => { const a = Math.abs(d); return a <= slack ? 0 : Math.sign(d) * Math.min(1, (a - slack) / (full - slack)); };
  return { SOURCES, targets, moves, mapOf, values, stepOf, still, spins, up, lean, reach };
})();
if (typeof module !== 'undefined') module.exports = IC.Play;
