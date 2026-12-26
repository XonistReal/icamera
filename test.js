const assert = require('assert'), { bend, film, buildBus } = require('./engine.js');
const W = 200, H = 200, flat = (r, g, b) => { const a = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < a.length; i += 4) { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255; } return a; };
const mean = o => [0, 1, 2].map(c => { let s = 0; for (let i = c; i < o.length; i += 4) s += o[i]; return s / (W * H); });
const near = (a, b, t, m) => a.forEach((x, i) => assert(Math.abs(x - b[i]) <= t, `${m}: ${a} vs ${b}`));
near(mean(bend(flat(140, 118, 90), W, H, { wires: [] })), [140, 118, 90], 3, 'an unbent camera is neutral');
const lut = w => buildBus(w).lut;
assert.equal(lut([])[1234], 1234);
assert.equal(lut([{ op: 'short', a: 0, b: 1 }])[0b01], 0, 'low wins a short');
assert.equal(lut([{ op: 'short', a: 0, b: 1 }])[0b11], 0b11);
assert.equal(lut([{ op: 'jumper', a: 0, b: 11 }])[1], 0b100000000001);
assert.equal(lut([{ op: 'invert', a: 0, b: 11 }])[0], 0b100000000000);
for (const stock of ['day400', 'fine50', 'bw3200']) {
  near(mean(film(flat(0, 0, 0), W, H, { stock })), [0, 0, 0], 2, stock + ' black');
  near(mean(film(flat(118, 118, 118), W, H, { stock })), [118, 118, 118], 8, stock + ' grey');
  near(mean(film(flat(255, 255, 255), W, H, { stock })), [255, 255, 255], 2, stock + ' white');
}
console.log('ok');
