// Contact sheet of looks over test pictures. --develop makes crystal film the long way. Pictures come from $PICS (a folder), not the repo.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] || '').startsWith('--') || !process.argv[i + 1] ? true : process.argv[i + 1]; };
const ROOT = path.join(__dirname, '..'), PICS = process.env.PICS, fam = arg('family', ''), ids = arg('ids', ''), dev = !!arg('develop', false), full = dev || !!arg('full', false), frames = +arg('frames', 3), W = +arg('width', full ? 900 : 300);
const T = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  let pics = fs.readdirSync(PICS).filter(f => /\.(png|jpe?g)$/.test(f)).sort(); if (arg('pics')) pics = String(arg('pics')).split(',').map(i => pics[+i]);
  const js = ['gl', 'film', 'emulsion', 'tape', 'vbend', 'digi', 'bend', 'pipeline'].filter(f => fs.existsSync(`${ROOT}/js/${f}.js`));
  const srv = http.createServer((q, r) => { const u = decodeURI(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<canvas id=c></canvas>' + js.map(f => `<script src="/js/${f}.js"></script>`).join('')); }
    const f = u.startsWith('/pics/') ? path.join(PICS, path.basename(u)) : path.join(ROOT, path.normalize(u)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  await new Promise(k => srv.listen(0, k)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); }); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await p.goto(`http://localhost:${srv.address().port}/`);
  const r = await p.evaluate(async ({ pics, fam, ids, full, dev, frames, W }) => {
    const looks = IC.looks.filter(l => (!fam || l.family === fam) && (!ids || ids.split(',').includes(l.id))), pipe = IC.Pipeline(document.getElementById('c')), log = [], cells = []; pipe.onerror = e => log.push('ERR ' + e.message);
    const im = []; for (const f of pics) { const i = new Image(); i.src = '/pics/' + f; await i.decode(); const c = document.createElement('canvas'), k = full ? 2400 / Math.max(i.width, i.height) : Math.min(1, 1400 / Math.max(i.width, i.height)); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); im.push(c); }
    for (const l of looks) for (const s of im) { const t = performance.now(); let c; try { pipe.setLook(l); if (dev && l.family === 'emul') c = await pipe.develop(s, { look: l, seed: 12345 }); else if (full) c = await pipe.shoot(s, { seed: 12345 }); else { for (let i = 0; i < frames; i++) { pipe.frame(s); await new Promise(r => setTimeout(r, l.family === 'bend' ? 250 : 0)); } c = pipe.canvas; } } catch (e) { log.push(l.id + ': ' + e.message); continue; }
      const h = Math.round(W * c.height / c.width), k = document.createElement('canvas'); k.width = W; k.height = h; const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, h); cells.push([l.name, k]); log.push(`${l.id} ${c.width}x${c.height} ${Math.round(performance.now() - t)}ms`); }
    const n = Math.min(cells.length, Math.max(im.length > 1 ? im.length * Math.max(1, Math.floor(6 / im.length)) : 6, 1)), H = Math.max(...cells.map(c => c[1].height)) + 22, o = document.createElement('canvas'); o.width = n * (W + 6); o.height = Math.ceil(cells.length / n) * H; const x = o.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, o.width, o.height); x.fillStyle = '#fff'; x.font = '15px sans-serif';
    cells.forEach(([t, k], i) => { const X = (i % n) * (W + 6), Y = (i / n | 0) * H; x.fillText(t, X + 4, Y + 16); x.drawImage(k, X, Y + 22); }); return { log, url: o.toDataURL('image/png') };
  }, { pics, fam, ids, full, dev, frames, W }).catch(e => ({ log: ['FAILED ' + e.message] }));
  console.log(r.log.join('\n')); if (r.url) fs.writeFileSync(arg('out', 'sheet.png'), Buffer.from(r.url.split(',')[1], 'base64')); await b.close(); srv.close(); process.exit(bad || r.log.some(l => /ERR|FAILED|: /.test(l)) ? 1 : 0);
})();
