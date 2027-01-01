// Chains: one device's picture handed to the next. Shoot on small film, copy to tape, run it through a bent board.
// Each step is one of the other engines. What happens between two steps lives here: a camera pointed at a glowing screen,
// or a projector lighting film for a video camera. Tuned by eye; line, field and shutter times are the real ones.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const R = (group, key, label, def, help) => ({ group, key, label, min: 0, max: 1, step: .01, def, help });
  const controls = [
    { group: 'Screen', key: 'via', label: 'Video to camera', options: [['auto', 'Filmed off a screen'], ['direct', 'Straight copy']], def: 'auto', help: 'How a film or still camera gets to see video: pointed at a glowing screen, or fed the clean picture.' },
    R('Screen', 'lines', 'Screen lines', .5, 'The beam draws the picture in lines, thin where it is dark and fat where it is bright.'),
    R('Screen', 'flicker', 'Rolling band', .25, 'Shutter and screen run at different speeds, so part of the height is drawn once more than the rest.'),
    R('Screen', 'glow', 'Glass glow', .35, 'Light spreading inside the thick front glass of the tube.'),
    R('Screen', 'room', 'Room light', .15, 'The room shining on the glass, which lifts the blacks.'),
    R('Screen', 'aim', 'Crooked aim', 0, 'The camera is not square to the screen, and the edge of the tube comes into view.'),
    R('Projector', 'gate', 'Projector', .35, 'Film to video goes through a projector: warm lamp, brighter middle, flicker and a picture that will not sit still.'),
    R('Copying', 'lens', 'Lens of the copy camera', 0, 'How much blur, haze and dark corners the later cameras add. At zero only the first camera has a lens.'),
  ];
  const macros = [
    { key: 'glow', label: 'Glow', less: 'Clear', more: 'Glowing', params: { glow: [0, 1], room: [0, .4] } },
    { key: 'lines', label: 'Screen lines', less: 'Hidden', more: 'Strong', params: { lines: [0, 1] } },
    { key: 'flicker', label: 'Flicker', less: 'Steady', more: 'Rolling', params: { flicker: [0, .9], gate: [0, .9] } },
    { key: 'aim', label: 'Aim', less: 'Square', more: 'Crooked', params: { aim: [0, .9] } },
    { key: 'lens', label: 'Copy lens', less: 'Clean', more: 'Cheap', params: { lens: [0, 1] } },
  ];
  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), plain = o => !!o && typeof o === 'object' && !Array.isArray(o), FAMS = ['film', 'emul', 'tape', 'vbend', 'digi', 'bend', 'cctv'], MAX = 3;
  const wiring = {
    bend: w => (IC.engines.bend.wireOps || []).some(o => o.key === w.op) && [w.a, w.b].every(n => Number.isInteger(n) && n >= 0 && n < 12) && { op: w.op, a: w.a, b: w.b },
    vbend: w => { const B = IC.engines.vbend.board, amt = Number(w.amt); return B.outs.some(o => o.key === w.a) && B.ins.some(o => o.key === w.b) && Number.isFinite(amt) && amt !== 0 && { a: w.a, b: w.b, amt: cl(amt, -1, 1) }; },
  };
  function tidy(list, from) { const o = {}; for (const c of list) { const v = from[c.key]; if (c.options ? c.options.some(x => x[0] === v) : Number.isFinite(v)) o[c.key] = c.options ? v : cl(v, c.min, c.max); } return o; }
  // Only known steps, settings and wires, inside their limits. A step without settings takes those of the look it names.
  // Null when fewer than two steps are left.
  function clean(params) {
    if (!plain(params) || !Array.isArray(params.steps)) return null; const steps = [];
    for (const s of params.steps) {
      if (steps.length === MAX) break; if (!plain(s)) continue; const known = IC.looks.find(l => l.id === s.id && l.family !== 'chain'), fam = s.family || (known && known.family), E = IC.engines[fam]; if (!FAMS.includes(fam) || !E) continue;
      const from = plain(s.params) ? s.params : known && known.family === fam ? known.params : {}, p = tidy(E.controls, from); if (wiring[fam]) p.wires = (Array.isArray(from.wires) ? from.wires : []).map(w => plain(w) && wiring[fam](w)).filter(Boolean).slice(0, fam === 'bend' ? 12 : 8);
      if (fam === 'cctv' && IC.Play && from.react !== undefined) p.react = IC.Play.links(from.react);
      steps.push({ family: fam, id: typeof s.id === 'string' ? s.id.slice(0, 60) : '', params: p });
    }
    return steps.length < 2 ? null : { steps, ...tidy(controls, params) };
  }

  // ---- between the steps ----
  const isVideo = f => f === 'tape' || f === 'vbend' || f === 'cctv', isFilm = f => f === 'film' || f === 'emul';
  // screen: a camera pointed at a picture tube. gate: film projected into a video camera. direct: the plain picture.
  function link(steps, i, o) {
    const a = steps[i - 1].family, b = steps[i].family; if (isFilm(a)) return isVideo(b) && o.gate > 0 ? 'gate' : 'direct';
    return isFilm(b) || b === 'digi' ? (o.via === 'direct' ? 'direct' : 'screen') : 'direct';
  }
  // Settings that belong to a camera's own lens, light and hands. A copy has none of them unless the chain asks.
  const LENS = { film: { soft: 1, haze: 1, fringe: 1, vignette: 1, leak: 1, water: 1 }, emul: { soft: 1, haze: 1, vignette: 1 }, digi: { soft: 1, corner: 1, haze: 1, fringe: 1, vignette: 1, distort: 1, shake: 1, flash: 0 }, cctv: { iris: 1, barrel: 1, soft: 1, glow: 1, fringe: 1, corners: 1 } };
  function copying(step, o, kind) {
    const L = LENS[step.family]; if (!L) return step.params; const p = { ...step.params }; for (const k in L) { const c = IC.engines[step.family].controls.find(c => c.key === k); p[k] = (p[k] ?? c.def) * L[k] * o.lens; }
    if (step.family === 'emul') p.lamp = Math.min(p.lamp ?? 3, kind === 'screen' ? 1 : 0); return p; // white in a copy is only white, not a lamp cut off by the phone
  }
  // Average over the area of one new dot; smooth (Catmull-Rom) when the picture has to grow instead.
  const SIZE = IC.GLSL + `uniform sampler2D t;uniform vec2 foot;uniform int n,up;
void main(){if(up==1){vec2 sz=vec2(textureSize(t,0)),p=uv*sz-.5,f=fract(p);p=floor(p)+.5;vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),e=b+c,q=c/e;vec2 P[3]=vec2[3](p-1.,p+q,p+2.),W[3]=vec2[3](a,e,d);vec3 s=vec3(0.);
for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=texture(t,vec2(P[x].x,P[y].y)/sz).rgb*W[x].x*W[y].y;o=vec4(clamp(s,0.,1.),1.);return;}
vec3 s=vec3(0.);for(int y=0;y<n;y++)for(int x=0;x<n;x++)s+=toLin(texture(t,uv+((vec2(x,y)+.5)/float(n)-.5)*foot).rgb);o=vec4(toSrgb(s/float(n*n)),1.);}`;
  // Film in a projector, seen by a video camera: each frame sits a little differently, the lamp is warm and strongest in the
  // middle, and the camera clips light and dark sooner than film does.
  const GATE = IC.GLSL + `uniform sampler2D t;uniform vec2 foot,sit,asp;uniform float gate,lamp;uniform int n;
void main(){vec2 u=(uv-.5)*(1.-.016*gate)+.5+sit,d=(uv-.5)*asp;vec3 s=vec3(0.);for(int y=0;y<n;y++)for(int x=0;x<n;x++)s+=toLin(texture(t,u+((vec2(x,y)+.5)/float(n)-.5)*foot).rgb);
s*=lamp*mix(vec3(1.),vec3(1.09,1.,.84)*(1.26-.62*dot(d,d)),gate)/float(n*n);s=max(s-.006*gate,0.);s=toSrgb(s);s=mix(s,s*s*(3.-2.*s),.22*gate);o=vec4(s,1.);}`;
  const DOWN = IC.GLSL + 'uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=toLin(texture(t,uv+(vec2(x,y)-1.5)*.25*px).rgb);o=vec4(s/16.,1.);}';
  const BLUR = 'uniform sampler2D t;uniform vec2 d;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-9;i<=9;i++){float f=float(i)/9.,k=exp(-f*f*3.);s+=k*texture(t,uv+d*f).rgb;w+=k;}o=vec4(s/w,1.);}';
  const SCREEN = IC.GLSL + `uniform sampler2D t,g;uniform vec2 rz,asp;uniform vec4 pose,shut;uniform float lines,glow,room,aim;uniform int seed;
vec3 row(float x,float y){return toLin(texture(t,vec2(x,(y+.5)/rz.y)).rgb);}
float edge(vec2 p){vec2 q=abs(p-.5)-.465;return length(max(q,0.))-.035;} // rounded corners of the tube
float drawn(float a,float y){return floor(a+shut.y-y)-floor(a-y);} // times the beam passed this height while the shutter was open
void main(){vec2 q=(uv-.5)*asp;float c=cos(pose.x),s=sin(pose.x);q=mat2(c,s,-s,c)*q;q*=(1.+dot(q,pose.yz))*pose.w;q*=1.+.05*aim*dot(q,q);
vec2 p=q/asp+.5;float y=p.y*rz.y-.5,i=floor(y),f=y-i;vec3 flat_=mix(row(p.x,i),row(p.x,i+1.),smoothstep(0.,1.,f)),v=vec3(0.);
if(lines>0.){float n=max(drawn(shut.x,p.y),1.),A=floor(shut.x-p.y),e=ceil(n*.5),z=floor(n*.5);for(int k=-1;k<3;k++){vec3 r=row(p.x,i+float(k)),w=sqrt(pow(.27+.2*sqrt(r),vec3(2.))+shut.w),d=vec3(f-float(k))/w;
float own=mod(i+float(k)+A,2.)<.5?e:z;v+=r*mix(1.,2.*own/n,.7)*exp(-.5*d*d)/(w*2.5066);}v=mix(flat_,v,lines);}else v=flat_; // the spot grows with the beam current; each pass draws every other line
if(shut.z>0.){float n=0.;for(int k=0;k<5;k++)n+=drawn(shut.x,p.y+float(k-2)*.012);v*=mix(1.,n/(5.*shut.y),shut.z);}
vec3 b=texture(g,p).rgb;float in_=1.-smoothstep(-.002,.004,edge(p));v=mix(v,b,.42*glow)+b*.16*glow;
v+=room*(vec3(.022,.024,.027)+vec3(.05,.055,.065)*smoothstep(.55,.1,length((p-vec2(.28,.2))*vec2(1.,1.5)))); // a window or lamp somewhere behind the camera
v=mix(b*.035+vec3(.006,.006,.007),v*vec3(.96,1.,1.07),in_);o=vec4(toSrgb(v)+(rand3(ivec2(gl_FragCoord.xy),seed)-.5)/255.,1.);}`;

  const frac = x => x - Math.floor(x), hash = (n, i) => frac(Math.sin((n % 9973) * 12.9898 + i * 78.233) * 43758.5453), r8 = v => Math.max(16, Math.round(v / 8) * 8), DEF = Object.fromEntries(controls.map(c => [c.key, c.def]));
  // Runs steps on one graphics helper. Every place in the chain has engines and scratch images of its own, so two tape decks
  // never share a history. Photos use names starting `full:`, let go as soon as the next step has its picture.
  function runner(g) {
    const slots = [{}, {}, {}], fam = ['', '', ''];
    function scoped(i) {
      const at = k => k.startsWith('full:') ? `full:ch${i}:${k.slice(5)}` : `ch${i}:${k}`, used = new Map();
      return { ...g, used, scratch(k, ...a) { const t = g.scratch(at(k), ...a); used.set(at(k), t); return t; }, freeScratch(k = '') { g.freeScratch(at(k)); for (const x of used.keys()) if (x.startsWith(at(k))) used.delete(x); } };
    }
    const slot = (i, f) => slots[i][f] || (slots[i][f] = (() => { const s = scoped(i); return { g: s, e: IC.engines[f].create(s) }; })());
    // How big a picture a step wants to be given or to work at. Tape and boards sample 480 lines; twice that is plenty for them.
    function want(steps, i, { full, long, px }) {
      const last = i === steps.length - 1, next = !last && steps[i + 1].family, one = steps[i].family === 'bend';
      if (!full) return { long: one ? 640 : isVideo(next) ? Math.min(long, 800) : next === 'bend' ? 720 : long, px: one ? 4e5 : 4e6 };
      return { long: isVideo(next) ? 1440 : last && !(one && i) ? long : Math.min(long, 2400), px: last && !(one && i) ? px : Math.min(px, 3.6e6) };
    }
    const fit = (r, w) => { let L = w.long, s = r < 1 ? r : 1 / r; if (L * L * s > w.px) L = Math.sqrt(w.px / s); return r < 1 ? [r8(L * r), r8(L)] : [r8(L), r8(L / r)]; };
    // The picture of step i-1 made ready for step i.
    function between(steps, i, t, c) {
      const o = c.o, kind = link(steps, i, o), step = steps[i], f = step.family, key = `${c.full ? 'full:' : ''}link${i}:`, k = (n, w, h, x) => g.scratch(key + n, w, h, x); let w, h, r = c.w / c.h;
      if (f === 'tape') { const s = cl(step.params.lines || 480, 96, 480); w = r8(r < 1 ? s : s * r); h = r8(r < 1 ? s / r : s); } // straight onto the raster the deck records
      else if (f === 'vbend') { const s = c.full ? 960 : 600; w = r8(r < 1 ? s : s * r); h = r8(r < 1 ? s / r : s); }
      else [w, h] = fit(r, f === 'bend' ? want(steps, i, c) : { long: Math.min(c.long, 2400), px: 4e6 });
      const n = m => cl(Math.ceil(Math.max(t.w / w, t.h / h) * m), 1, 6), foot = [1 / w, 1 / h];
      if (kind === 'gate') {
        const fps = 18, beat = c.full ? c.seed : Math.floor(c.time * fps), a = o.gate, out = k('', w, h); // projectors for home film show 18 pictures a second
        g.draw(GATE, out, { t, foot, n: n(1), gate: a, asp: [Math.min(1, r), Math.min(1, 1 / r)].map(v => v * 1.2), sit: [(hash(beat, 1) - .5) * .005 * a, (hash(beat, 2) - .5) * .009 * a], lamp: 1 + (hash(beat, 3) - .5) * .16 * a }); return out;
      }
      if (kind === 'screen') {
        const d = Math.hypot(w, h), asp = [2 * w / d, 2 * h / d], gw = r < 1 ? 96 * r : 96, gh = r < 1 ? 96 : 96 / r, q = { float: true }, a = k('a', gw, gh, q), b = k('b', gw, gh, q), out = k('', w, h);
        g.draw(DOWN, a, { t, px: [1 / a.w, 1 / a.h] }); g.draw(BLUR, b, { t: a, d: [.09 * d / w, 0] }); g.draw(BLUR, a, { t: b, d: [0, .09 * d / h] });
        // A monitor shows any picture on about 480 lines. Lines thinner than the camera can hold melt together.
        const raster = steps[i - 1].family === 'tape' ? t.h : steps[i - 1].family === 'vbend' ? 0 : Math.round(r < 1 ? 480 / r : 480), rows = raster || t.h, sharp = raster ? cl((2 * h / rows - 1.25) / 1.1, 0, 1) : 0;
        // The shutter of a film camera is open about half of each frame, a still camera about 1/40 s; the screen draws 59.94 fields a second.
        const fps = f === 'digi' ? 30 : step.params.format === 's8' ? 18 : 24, open = (f === 'digi' ? .025 : .5 / fps) * 59.94, when = c.full ? c.seed * .137 % 10 : Math.floor(c.time * fps) / fps, m = o.aim, s = i => hash(77, i) - .5;
        g.draw(SCREEN, out, { t, g: a, rz: [t.w, rows], asp, pose: [.075 * m * (1 + .4 * s(1)), -.075 * m, .05 * m, .97 + .2 * m], shut: [when * 59.94 % 2 + 2, open, o.flicker, (.35 * rows / h) ** 2], lines: o.lines * sharp, glow: o.glow, room: o.room, aim: m, seed: c.seed }); return out;
      }
      const k0 = w / t.w; if (f !== 'tape' && f !== 'bend' && k0 > .62 && k0 < 1.3) return t; // near enough: the next engine samples it itself
      const out = k('', w, h); g.draw(SIZE, out, { t, foot, n: n(1), up: k0 > 1.02 ? 1 : 0 }); return out;
    }
    // One step on the graphics chip. `t` is the camera picture for the first step, else what `between` returned.
    function step(steps, i, t, c) {
      const s = steps[i], f = s.family, last = i === steps.length - 1, L = slot(i, f); if (fam[i] !== f) { if (fam[i] && slots[i][fam[i]]) slots[i][fam[i]].g.freeScratch(''); fam[i] = f; if (L.e.reset) L.e.reset(); }
      const kind = i && link(steps, i, c.o), size = i ? fit(c.w / c.h, want(steps, i, c)) : [t.w, t.h], job = { src: t, w: size[0], h: size[1], params: i ? copying(s, c.o, kind) : s.params, seed: (c.seed + i * 104729) & 0x7fffffff, frame: c.frame, time: c.time, full: c.full, finished: i > 0 };
      const raster = !last && (isVideo(steps[i + 1].family) || link(steps, i + 1, c.o) === 'screen'); // the next step reads the lines themselves
      return f !== 'tape' ? L.e.render(job) : i ? L.e.deck(t, { ...job, grow: !raster }) : L.e.render(raster ? { ...job, signal: true } : job);
    }
    // After a photo step: everything of that step goes, except its picture. After `between`, that goes too.
    const thin = (i, keep) => { for (const s of Object.values(slots[i])) for (const [k, t] of s.g.used) if (k.startsWith('full:') && t !== keep) { g.freeScratch(k); s.g.used.delete(k); } };
    const drop = i => { g.freeScratch(`full:ch${i}:`); for (const s of Object.values(slots[i])) for (const k of s.g.used.keys()) if (k.startsWith('full:')) s.g.used.delete(k); };
    return { want, fit, between, step, thin, drop, reset() { for (const s of slots) for (const f in s) s[f].e.reset && s[f].e.reset(); }, end() { for (const [i, s] of slots.entries()) { for (const f in s) { s[f].g.freeScratch(''); s[f].e.reset && s[f].e.reset(); } g.freeScratch(`link${i}:`); } } };
  }
  // Which of the numbers above do anything for these steps, so the maker can leave out the rest.
  function knobs(params) {
    const p = clean(params); if (!p) return []; const o = { ...DEF, ...p }, kinds = p.steps.slice(1).map((_, i) => link(p.steps, i + 1, { ...o, via: 'auto', gate: 1 })), scr = kinds.includes('screen'), cam = p.steps.slice(1).some(s => LENS[s.family]);
    return controls.filter(c => c.group === 'Screen' ? scr && (c.key === 'via' || o.via !== 'direct') : c.group === 'Projector' ? kinds.includes('gate') : cam);
  }
  const names = params => ((params && params.steps) || []).map(s => { const l = IC.looks.find(l => l.id === s.id); return l ? l.name : (IC.engines[s.family] || {}).label || s.family; });
  // Stand-alone engine for chains without a circuit step. The pipeline drives the runner itself, circuit steps included.
  function create(g) { const r = runner(g); return { reset: r.reset, render(job) { const steps = job.params.steps, c = { ...job, o: { ...DEF, ...job.params }, long: Math.max(job.w, job.h), px: job.w * job.h }; let t = job.src; for (let i = 0; i < steps.length; i++) { if (steps[i].family === 'bend') throw new Error('A circuit step needs the pipeline'); if (i) t = r.between(steps, i, t, c); t = r.step(steps, i, t, c); } return t; } }; }
  IC.Chain = { MAX, clean, runner, knobs, names, link: (p, i) => link(p.steps, i, { ...DEF, ...p }), DEF };
  IC.engines.chain = { controls, macros, create };

  // ---- ready chains ----
  // Steps name existing looks; the object after a name changes some of its settings.
  const add = (id, home, name, blurb, steps, params = {}, aspect) => { const p = clean({ ...params, steps: steps.map(([id, more]) => { const l = IC.looks.find(l => l.id === id); return l && { family: l.family, id, params: { ...l.params, ...more } }; }) }); if (p && p.steps.length === steps.length) IC.looks.push({ id: 'chain-' + id, family: 'chain', home, name, blurb, params: p, ...(aspect ? { aspect } : {}) }); };
  add('reel-rental', 'tape', 'Home Movie on Rental Tape', 'Super 8 thrown on a wall, taped, then rented out for years.', [['film-super8'], ['tape-vhs-rental']], { gate: .7 }, '4:3');
  add('news-film', 'tape', 'News Film on Air', 'Shot on 16 mm, rushed to the station and caught on a weak antenna.', [['film-doc16', { dust: .3 }], ['tape-umatic-news'], ['tape-antenna']], { gate: .3 }, '4:3');
  add('fifth-copy', 'tape', 'Fifth Copy', 'A copy lent to a friend, who copied it for a friend.', [['tape-home-video'], ['tape-copy-of-copy', { gens: 2, tapenoise: .16 }], ['tape-vhs-ep', { gens: 2, tapenoise: .14 }]]);
  add('webcam-tape', 'tape', 'Webcam on Old Tape', 'A tiny video call picture saved on a cassette from the attic.', [['digi-chat'], ['tape-attic-tape', { gens: 1 }]], {}, '4:3');
  add('strip-tape', 'tape', 'Reel Transfer', 'The whole little film strip, holes and all, copied to the first home tape.', [['emul-supereight'], ['tape-vhs-first']], { gate: .55 }, '4:3');
  add('screen-reel', 'film', 'Filmed Off the Television', 'A small film camera pointed at the living room set.', [['tape-home-video'], ['film-super8', { soft: .2 }]], { lines: .7, flicker: .55, glow: .5, room: .2, aim: .25, lens: .5 });
  add('air-print', 'film', 'Live Show Kept on Film', 'Before studios had tape, they filmed the monitor.', [['tape-bw-tube'], ['film-doc16', { stock: 'bw400', dust: .35, paper: 1.12 }]], { lines: .85, flicker: .2, glow: .45, room: 0, lens: .2 }, '4:3');
  add('album-copy', 'film', 'Copy of the Album Print', 'A faded print, photographed again on newer film.', [['film-pinkalbum'], ['film-everyday', { paper: 1.16, colour: .15 }]], { lens: .4 });
  add('screen-still', 'digi', 'Small Camera at the Screen', 'A paused home video, photographed with an early still camera.', [['tape-birthday-92'], ['digi-firstmega', { mp: 3.2, exposure: .1, sharp: 1.6 }]], { lines: .75, flicker: .35, glow: .4, room: .5, aim: .8, lens: .7 });
  add('print-mail', 'digi', 'Print Sent by Mail', 'A lab print scanned small and squeezed to fit an old mailbox.', [['film-drugstore'], ['digi-attachment', { jpeg: 16, sat: .9, contrast: .3 }]], { lens: .4 });
  add('bent-snap', 'digi', 'Phone at the Bent Set', 'A bent picture glowing in the dark, caught on a folding phone.', [['vbend-swirl'], ['digi-flipphone', { mp: .6, exposure: .2 }]], { glow: .7, flicker: .4, room: .1, aim: .55, lens: .8 });
  add('taped-bent-filmed', 'bend', 'Taped, Bent, Filmed', 'Old tape through a colouriser, then filmed off the tube.', [['tape-long-play'], ['vbend-strata'], ['film-doc16', { halo: 2.4 }]], { flicker: .3, glow: .7, room: 0, lens: .5 });
  add('chip-tape', 'bend', 'Short Circuit on Tape', 'A camera chip dripping its charge, kept on a slow cassette.', [['bend-soft-rain'], ['tape-vhs-ep']]);
  add('slide-bent-taped', 'bend', 'Slide Through the Board', 'A vivid slide read by a bent chip and saved on tape.', [['film-slide'], ['bend-rose-quartz'], ['tape-eight-86']]);
})();
if (typeof module !== 'undefined') module.exports = IC.Chain;
