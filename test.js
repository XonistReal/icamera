// Checks of the circuit-bend simulation: node test.js
'use strict';
const assert = require('assert'), { bend, buildBus, newState, DEF } = require('./js/bend-worker.js'); require('./js/bend.js');
const W = 96, H = 128, E = IC.engines.bend, looks = IC.looks.filter(l => l.family === 'bend');
const make = f => { const a = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { a.set(f(i % W, i / W | 0), i * 4); a[i * 4 + 3] = 255; } return a; };
const flat = (r, g, b) => make(() => [r, g, b]), scene = () => make((x, y) => [x * 2.6, y * 2, (x ^ y) * 2]);
const mean = o => [0, 1, 2].map(c => { let s = 0; for (let i = c; i < o.length; i += 4) s += o[i]; return s / (W * H); });
const near = (a, b, t, m) => a.forEach((x, i) => assert(Math.abs(x - b[i]) <= t, `${m}: ${a} vs ${b}`)), same = (a, b) => Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer)) === 0;

for (const c of [[140, 118, 90], [0, 0, 0], [128, 128, 128], [255, 255, 255], [200, 60, 40]]) near(mean(bend(flat(...c), W, H, {})), c, 5, 'an unbent camera is neutral');

const lut = (...w) => buildBus(w).lut, w = (op, a, b) => ({ op, a, b });
assert.equal(lut()[1234], 1234); assert.equal(lut(w('short', 0, 1))[0b01], 0, 'low wins a short'); assert.equal(lut(w('short', 0, 1))[0b11], 0b11);
assert.equal(lut(w('short', 0, 1), w('short', 1, 2))[0b011], 0, 'three wires on one joint'); assert.equal(lut(w('jumper', 0, 11))[1], 0b100000000001); assert.equal(lut(w('invert', 0, 11))[0], 0b100000000000);
assert.equal(lut(w('jumper', 0, 99))[7], 7, 'a wire to nowhere does nothing');

const P = { wires: [w('short', 8, 11), w('divide', 8, 9), w('cut', 10, 10)], sync: .5, row: .5, loose: .3, burst: .4, clamp: .3 };
assert(same(bend(scene(), W, H, P, { seed: 5 }), bend(scene(), W, H, P, { seed: 5 })), 'same seed, same picture');
assert(!same(bend(scene(), W, H, P, { seed: 5 }), bend(scene(), W, H, P, { seed: 6 })), 'new seed, new picture');

// Memory: mirrored halves match, a leftover frame survives in live view and only there.
{ const o = bend(make(x => [x * 2, x * 2, x * 2]), W, H, { memop: 'mirror', memx: 1 }); for (let y = 4; y < 120; y += 9) for (let x = 4; x < W / 2; x += 5) assert(Math.abs(o[(y * W + x) * 4 + 1] - o[(y * W + W - 1 - x) * 4 + 1]) < 26, 'mirror'); }
{ const s = newState(), p = { stale: .5 }; bend(flat(255, 255, 255), W, H, p, { state: s, live: true, seed: 1, frame: 1 }); const m = mean(bend(flat(0, 0, 0), W, H, p, { state: s, live: true, seed: 2, frame: 2 }))[1]; assert(m > 30 && m < 230, 'older frame shows through: ' + m);
  const kept = s.raw.slice(); bend(scene(), W, H, p, { full: true, seed: 3, prev: s, last: s.last }); assert(same(kept, s.raw), 'a photo leaves the live memory alone'); near(mean(bend(flat(0, 0, 0), W, H, p, { full: true, seed: 3 })), [0, 0, 0], 3, 'no leftovers without a live view'); }

const keys = new Set(E.controls.map(c => c.key));
for (const c of E.controls) { assert(c.label && c.help, c.key); assert.equal(DEF[c.key], c.def, 'default of ' + c.key); if (c.options) assert(c.options.some(o => o[0] === c.def), c.key); }
for (const k in DEF) assert(keys.has(k), 'no control for ' + k);
const ops = new Set(E.wireOps.map(o => o.key)), valid = (p, n) => { for (const x of p.wires) assert(ops.has(x.op) && x.a >= 0 && x.a < 12 && x.b >= 0 && x.b < 12, n); for (const k in p) if (k !== 'wires') { const c = E.controls.find(q => q.key === k); assert(c, `${n}: ${k}`); assert(c.options ? c.options.some(o => o[0] === p[k]) : p[k] >= c.min && p[k] <= c.max, `${n}: ${k}=${p[k]}`); } };
assert(looks.length >= 22); assert.equal(new Set(looks.map(l => l.id)).size, looks.length, 'unique ids');
// A bad number anywhere in the chain leaves a NaN in the line buffers.
const run = (p, n) => { const s = newState(), o = bend(scene(), W, H, p, { seed: 3, state: s }); assert(![...s.sig, ...s.carry].some(Number.isNaN), n + ' NaN'); let lo = 255, hi = 0; for (let i = 0; i < o.length; i++) if (i % 4 < 3) { lo = Math.min(lo, o[i]); hi = Math.max(hi, o[i]); } else assert.equal(o[i], 255); return hi - lo; };
for (const l of looks) { valid(l.params, l.id); assert(l.blurb && l.name); assert(run(l.params, l.id) > 60, l.id + ' is blank'); }
for (const c of E.controls) for (const v of c.options ? c.options.map(o => o[0]) : [c.min, c.max]) run({ [c.key]: v, memx: 2, memy: 3 }, c.key + '=' + v);
let r = 1; for (let i = 0; i < 200; i++) { const p = E.random(() => (r = (r * 16807) % 2147483647) / 2147483647); valid(p, 'random'); if (i < 40) run(p, 'random ' + JSON.stringify(p)); }
// Knobs, simple knobs and looks of all engines agree with each other.
for (const f of ['film', 'emulsion', 'tape', 'vbend', 'digi', 'cctv']) require(`./js/${f}.js`); assert.equal(new Set(IC.looks.map(l => l.id)).size, IC.looks.length, 'unique ids'); assert.equal(new Set(IC.looks.map(l => l.name)).size, IC.looks.length, 'unique names');
for (const f of ['film', 'emul', 'tape', 'vbend', 'digi', 'bend', 'cctv']) {
  const { controls, macros } = IC.engines[f], ctl = Object.fromEntries(controls.map(c => [c.key, c])), order = controls.map(c => c.group);
  assert(controls.every(c => c.group && c.label && c.help), f + ' groups'); assert.equal(order.filter((g, i) => g !== order[i - 1]).length, new Set(order).size, f + ' groups sit together');
  assert(macros.length >= 5 && macros.length <= 7, f + ' macro count');
  for (const m of macros) { assert(m.key && m.label && m.less && m.more, f); for (const k in m.params) { const c = ctl[k], [a, b] = m.params[k]; assert(c && !c.options && a !== b, `${f} ${m.key}: ${k}`); for (const v of [a, b]) assert(v >= c.min && v <= c.max, `${f} ${m.key}: ${k}=${v}`); } }
  for (const l of IC.looks) if (l.family === f) for (const k in l.params) { if (k === 'wires' || k === 'react') continue; const c = ctl[k], v = l.params[k]; assert(c && (c.options ? c.options.some(o => o[0] === v) : v >= c.min && v <= c.max), `${l.id}: ${k}=${v}`); }
}
{ const { outs, ins } = IC.engines.vbend.board, o = new Set(outs.map(p => p.key)), i = new Set(ins.map(p => p.key)), ok = (p, n) => { assert(p.wires.length <= 8, n); for (const x of p.wires) assert(o.has(x.a) && i.has(x.b) && Math.abs(x.amt) <= 1 && x.amt, n + ' wire'); };
  for (const l of IC.looks) if (l.family === 'vbend') ok(l.params, l.id); for (let n = 0; n < 200; n++) ok(IC.engines.vbend.random(() => (r = (r * 16807) % 2147483647) / 2147483647), 'random analog board'); }
// Simple knobs at both ends, one at a time and together, still leave a picture on every bend look.
const turn = (l, t) => { const p = { ...l.params }; for (const m of E.macros) for (const k in m.params) { const v = t(m), a = p[k] ?? DEF[k]; if (v) p[k] = a + (m.params[k][v > 0 ? 1 : 0] - a) * Math.abs(v); } return p; };
for (const l of looks) { run(turn(l, () => 1), l.id + ' all more'); run(turn(l, () => -1), l.id + ' all less'); }
// Bent security camera: surprises are legal, varied and never leave a knob in the wrong place; sound links point at real knobs; broken values are put right.
{ const E = IC.engines.cctv, ctl = Object.fromEntries(E.controls.map(c => [c.key, c])), fits = (p, n) => { for (const k in p) { const c = ctl[k], v = p[k]; assert(c && (c.options ? c.options.some(o => o[0] === v) : v >= c.min && v <= c.max), `${n}: ${k}=${v}`); } }, seen = new Set();
  const own = IC.looks.filter(l => l.family === 'cctv'), links = (r, n) => { for (const x of r) assert(['bass', 'mid', 'high', 'level', 'hit'].includes(x.from) && ctl[x.to] && !ctl[x.to].options && Math.abs(x.amt) <= 1 && x.amt, `${n}: ${JSON.stringify(x)}`); };
  for (const k of ['stripes', 'spill']) assert(own.some(l => l.id === 'cctv-' + k), k); assert(own.length >= 39 && E.controls.length >= 30); assert.equal(E.macros.length, 7); links(E.react, 'default'); for (const l of own) if (l.params.react) links(l.params.react, l.id);
  for (let i = 0; i < 300; i++) { const p = E.random(() => (r = (r * 16807) % 2147483647) / 2147483647); fits(p, 'random camera'); seen.add(JSON.stringify(p)); } assert(seen.size > 290); for (const v of [0, .5, .999999]) fits(E.random(() => v), 'random at ' + v);
  const c = E.clean({ fold: 99, sat: NaN, table: 'gone', dot: '3' }); fits(c, 'put right'); assert.equal(c.fold, 4); assert.equal(c.sat, ctl.sat.def); assert.equal(c.table, 'off'); assert.equal(Object.keys(c).length, E.controls.length);
  for (const l of own) assert((l.params.step || 0) * 1 <= 2, l.id + ' changes colours too fast to look at'); }
// Crystal film: visiting every crystal agrees with the statistics; the optics and the neutral setting hold.
{ const { check: C, count, controls } = IC.engines.emul, print = (q, rgb) => { const L = C.light(q), X = C.chemistry(q).X, x = [0, 1, 2].map(l => X(L.M[l * 3] * rgb[0] + L.M[l * 3 + 1] * rgb[1] + L.M[l * 3 + 2] * rgb[2])); return C.reader(q).print(x).map(v => v * 255); };
  for (const [q, e, um, n] of [[{}, .25, 12, 34], [{}, 1, 12, 34], [{}, 4, 12, 34], [{ format: 's8' }, 1, 2.2, 60], [{ push: 1.5 }, .5, 5, 45], [{ stock: 'silver3200', crystal: 2 }, 1, 9, 45], [{ stock: 'vivid50' }, 1, 12, 34]]) { const r = C.prove(q, e, um, n), m = `${JSON.stringify(q)} at ${e}: ${r.mean} ${r.sd} against ${r.wantMean} ${r.wantSd}`; assert(Math.abs(r.mean - r.wantMean) < .006, 'mean ' + m); assert(Math.abs(r.sd / r.wantSd - 1) < .09, 'spread ' + m); }
  const n = count({}, 3, 4); assert(n > 1e10 && n < 2e10, 'crystals in a 35 mm frame: ' + n); assert(count({ crystal: 2 }, 3, 4) * 4 - n < 9);
  const none = C.light({ backing: 'none' }), dark = C.light({ backing: 'remjet' }), blue = C.light({ backing: 'none', physics: 'mirror' }); assert(Math.abs(none.radius - 218) < 2, 'ring radius ' + none.radius); assert(none.H[0] > none.H[4] * 3 && none.H[4] > none.H[8] * 5, 'red glows first'); assert(blue.H[8] > blue.H[4] && blue.H[4] > blue.H[0] * 5, 'inverted, blue glows first'); assert(dark.H[0] < none.H[0] / 200, 'carbon backing stops it');
  const back = C.light({ loaded: 'back' }); assert(back.M[0] > back.M[4] && back.M[6] + back.M[7] + back.M[8] < .05 * back.M[0], 'backwards, blue starves');
  for (const c of controls.find(c => c.key === 'stock').options) { let was = -1; for (const s of [-4, -3, -2, -1, 0, 1, 2, 3]) { const v = .18 * 2 ** s, o = print({ stock: c[0] }, [v, v, v]); assert(o.every(x => x >= 0 && x <= 255) && o[1] >= was, `${c[0]} rises at ${s}: ${o}`); was = o[1]; if (c[0] !== 'warm200') assert(Math.max(...o) - Math.min(...o) < 17, `${c[0]} grey at ${s}: ${o}`); } const g = print({ stock: c[0] }, [.18, .18, .18]); assert(Math.abs(g[1] - 118) < 12, c[0] + ' mid grey ' + g); }
  for (const l of IC.looks.filter(l => l.family === 'emul')) { const L = C.light(l.params), R = C.reader(l.params); for (const a of [L.M, L.H, L.ring, L.fog, R.lut, R.K]) assert([...a].every(Number.isFinite), l.id); } }
// The drawing helper silently skips uniform kinds it does not know, so no shader may use one.
for (const f of ['film', 'emulsion', 'tape', 'vbend', 'digi', 'bend', 'cctv', 'pipeline']) { const m = require('fs').readFileSync(`${__dirname}/js/${f}.js`, 'utf8').match(/uniform (ivec[34]|uvec\d|bvec\d|mat[24]) \w+/); assert(!m, `${f}: ${m}`); }
// The library knows every look: a real shelf, three to eight tags that agree with the measured pictures, and a search that finds them.
if (require('fs').existsSync(`${__dirname}/js/chain.js`)) require('./js/chain.js'); require('./js/library.js');
{ const { Library: L, looks: all } = IC, by = new Map(all.map(l => [l.id, l])), first = (q, n = 12) => L.search(q, all).slice(0, n).map(r => r.look);
  for (const l of all) { const o = L.of(l), s = L.shelves[o.cat].find(s => s.key === o.shelf); assert(l.family === 'chain' || o.known, `${l.id} has no line in library.js`); assert(s, `${l.id}: no shelf ${o.cat} ${o.shelf}`); assert(o.tags.length >= 3 && o.tags.length <= 8 && new Set(o.tags).size === o.tags.length, `${l.id}: ${o.tags}`); for (const t of o.tags) assert(L.say(t), t); }
  for (const id of L.ids()) assert(by.has(id), `library.js still lists ${id}`);
  for (const [a, b, i] of [['bright', 'dark', 0], ['warm', 'cold', 2], ['vivid', 'faded', 3], ['crisp', 'soft', 6]]) { const mean = t => { const v = all.map(l => L.of(l)).filter(o => o.sign && o.tags.includes(t)).map(o => o.sign[i]); assert(v.length > 3, t); return v.reduce((x, y) => x + y) / v.length; }; assert(mean(a) > mean(b) + .15, `${a} and ${b} look alike`); for (const l of all) assert(!(L.of(l).tags.includes(a) && L.of(l).tags.includes(b)), `${l.id} is both ${a} and ${b}`); }
  for (const l of all) assert(first(l.name, 3).includes(l), `searching "${l.name}" does not find it`); for (const t of L.feelings) assert(L.search(t, all).length > 3, `few looks for ${t}`);
  assert.deepEqual(first('wram').map(l => l.id), first('warm').map(l => l.id)); assert(L.search('wram', all).read === 'warm'); assert.equal(L.search('zzzzqq', all).length, 0); assert(first('black and white').every(l => L.of(l).tags.includes('black-and-white')));
  for (const q of ['80s tape', 'soft', 'glow', 'yellow', 'department store', 'vhs yellow']) assert(first(q, 40).some(l => l.id === 'tape-department-store'), `searching "${q}" does not find the shop tape`);
  for (const l of all) { const n = L.like(l, all, 12); assert(n.length === 12 && !n.includes(l), l.id); } assert(new Set(L.like(by.get('film-redscale'), all, 12).map(L.category)).size > 1, 'neighbours stay in one category');
  const big = Array.from({ length: 1100 }, (_, i) => ({ ...all[i % all.length], id: 'x' + i })), t = Date.now(); L.search('warm night', big); L.search('nostalgc', big); assert(Date.now() - t < 1500, 'search is slow'); }
// Disposable cameras: the new controls do nothing until asked, older looks never ask, and people find the shelf.
{ const c = Object.fromEntries(IC.engines.film.controls.map(c => [c.key, c])), mine = ['edge', 'smear', 'barrel', 'glow', 'corner', 'rays', 'flash', 'matte'], film = IC.looks.filter(l => l.family === 'film'), click = film.filter(l => l.id.startsWith('film-click')); for (const k of mine) assert.equal(c[k].def, 0, k);
  assert.equal(click.length, 9); for (const l of film) if (!click.includes(l)) assert(!mine.some(k => k in l.params) && !['throw800', 'sensor'].includes(l.params.stock), `${l.id} changed`); for (const l of click) { assert.equal(l.aspect, '2:3'); assert.equal(IC.Library.of(l).shelf, 'click'); assert(l.params.edge > 0); }
  for (const q of ['disposable camera', 'throwaway', 'point and shoot', 'click', 'single use', 'drugstore']) assert(IC.Library.search(q, IC.looks).slice(0, 4).some(r => click.includes(r.look)), `searching "${q}" misses the disposable cameras`); }
// Playing live: every choice exists, stays inside the limits, and slow settings are never touched.
{ const Y = require('./js/play.js'), calm = { px: 0, py: 0, tx: 0, ty: 0, bass: 0, loud: 0, hit: 0 }; for (const f of ['film', 'emul', 'tape', 'digi', 'bend', 'vbend', 'cctv']) {
  const T = Y.targets(f), M = Y.moves(f), map = Y.mapOf(f), ctl = Object.fromEntries(IC.engines[f].controls.map(c => [c.key, c])); assert(T.length > 4 && M.length > 4, f); assert.equal(new Set(T.map(t => t.key)).size, T.length, f); for (const [s] of Y.SOURCES) assert(T.some(t => t.key === map[s]), `${f} ${s}`); for (const k of map.keys) assert(M.some(m => m.key === k), k);
  for (const m of M) for (const k of [...Object.keys(m.to || {}), ...Object.keys(m.set || {}), ...Object.keys(m.run ? m.run(1, 2) : {})]) { assert(ctl[k], `${f} ${m.key} moves ${k}`); if (m.set && k in m.set) assert(ctl[k].options.some(o => o[0] === m.set[k]), `${f} ${k}`); }
  for (const l of IC.looks.filter(l => l.family === f)) { assert.equal(Y.values(l, map, calm, {}, 0), null, 'nothing touched, nothing moved'); for (const s of [-1, 1]) for (const m of [null, ...M]) { const v = Y.values(l, map, { px: s, py: s, tx: -s, ty: s, bass: 1, loud: 1, hit: 1 }, m ? { [m.key]: 1 } : {}, 3.3, .3) || {}; for (const k in v) { const c = ctl[k]; assert(c.options ? c.options.some(o => o[0] === v[k]) : v[k] >= c.min && v[k] <= c.max, `${l.id} ${k} ${v[k]}`); assert(!['push', 'paper', 'crystal', 'mp', 'lines', 'before', 'after'].includes(k), k); } } } }
  assert.equal(Y.mapOf('film', { px: 'no such thing', keys: [9] }).px, 'warmth'); assert(Math.abs(Y.lean(Y.up(90, 0))[0]) < 1e-6); assert(Y.lean(Y.up(0, 20))[0] > 19, 'right side down is plus'); const [a, b] = Y.up(0, -90, 90); assert(Math.abs(a) < 1e-6 && b > .99, 'turned sideways, up is up'); }
// Sound: a fifth of the looks and every chain pass a voice at a sane level, and an echo played live is not wiped by every move of the hand.
{ require('./js/audio.js'); const A = IC.Audio, sr = 48000, x = new Float32Array(sr).map((_, i) => .3 * Math.sin(i * .03) * (Math.floor(i / 6000) % 2)), rms = (y, a = 0) => { let e = 0; for (let i = a; i < y.length; i++) e += y[i] * y[i]; return Math.sqrt(e / (y.length - a)); };
  for (const l of IC.looks.filter((l, i) => i % 5 === 0 || l.family === 'chain')) { const y = A.render(x, sr, l); assert(y.every(v => Math.abs(v) < .9), l.id + ' sound too loud or broken'); assert(rms(y) > .008, l.id + ' sound is gone'); }
  const l = IC.looks.find(l => l.id === 'vbend-lagoon'), k = v => ({ ...l, params: { ...l.params, loop: .9, hue: v } }), tail = new Float32Array(1.6 * sr); tail.set(x.subarray(0, sr * .5)); const at = [...Array(8)].map((_, i) => [.6 + i * .1, k(40 + i % 2)]);
  const still = rms(A.render(tail, sr, k(40), { machine: 0 }), sr), moved = rms(A.render(tail, sr, k(40), { machine: 0, at }), sr); assert(moved > still * .5, `echo lost while playing: ${moved} of ${still}`); }
console.log(`ok, ${looks.length} bend looks, ${IC.looks.length} in all`);
