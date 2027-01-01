// Camera tricks: light added or gathered before the engine, and the dates and displays each era left on its pictures.
//
// const T = IC.Tricks(g); job, src and the returned images are the same kind as for an engine. job.look names the look (for the date).
//   T.before(job, src, tricks) -> image of job.w x job.h, or src itself when nothing is on.   T.after(job, image, tricks) -> the same for the finished picture.
//   tricks: { double: {on, mode, share, turn, edge}, long: {on, secs, mode, gain, show}, leak: {on, amount, place, kind, depth, holes, seed}, flash: {on, power, reach, cool, torch}, stamp: {on, era, ...} }
//   Double: job.held (an image) is the first exposure, or T.keep(picture) stores one, T.first says whether there is one, T.drop() forgets it.
//   Long: T.open(tricks.long) opens the shutter, T.feed(job, image) takes every camera picture (any size, the largest gives the photo its detail;
//     `before` feeds by itself when nobody else did), T.progress is 0..1, T.done, T.result(w, h) the picture so far, T.close() ends early and keeps it, T.forget() lets it go.
//   Leak: the pattern stays put while live, is the same in the photo taken then, and moves on after it. `seed` pins one, T.advance() skips one.
//   A trick given as `true`, or as an object without `on`, counts as on. IC.Tricks.active(tricks) leaves out what is off, or gives null.
// IC.Stamp.describe(look) gives the fitting date or display as plain data. IC.Stamp.onto(canvas, stamp, look) writes it on a finished 2D canvas.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v, d, a, b) => (Number.isFinite(+v) && v !== null && v !== '' ? cl(+v, a, b) : d), TAU = Math.PI * 2;
  const R = (key, label, min, max, step, def, help) => ({ key, label, min, max, step, def, help }), O = (key, label, options, def, help) => ({ key, label, options, def, help });
  const controls = {
    double: [
      O('mode', 'Second picture', [['add', 'Adds its light'], ['mask', 'Fills the dark'], ['swap', 'Fills with the first']], 'add', 'Adding is what film does. Fills the dark: the second shows only where the first was dark. Fills with the first: the first shows only where the live picture is dark.'),
      R('share', 'First picture', .1, .9, .05, .5, 'How much of the exposure went to the first picture. The rest goes to the second, so the total stays right.'),
      R('edge', 'Dark enough', 0, 1, .05, .4, 'How dark a part must be to be filled'),
      O('turn', 'First picture turned', [[0, 'Upright'], [1, 'Quarter'], [2, 'Upside down'], [3, 'Three quarters']], 0, 'Turn the camera between the two pictures'),
    ],
    long: [
      O('mode', 'Gathers', [['smooth', 'Everything'], ['trails', 'Light trails']], 'trails', 'Everything blurs water and crowds. Light trails also keeps moving lamps at full strength.'),
      R('secs', 'Seconds open', .5, 15, .5, 4, 'How long the shutter stays open. Put the phone on something steady.'),
      R('gain', 'Extra light', 0, 3, .25, 0, 'Stops of extra brightness, for dark places'),
      O('show', 'While open', [['even', 'Steady picture'], ['build', 'Brightens up']], 'even', 'Brightens up shows the light arriving, from black to finished'),
    ],
    leak: [
      R('amount', 'Light', 0, 1, .05, .5, 'How much light got in'),
      O('kind', 'Way in', [['seam', 'Loose back'], ['felt', 'Worn felt slot'], ['open', 'Back was opened']], 'seam', 'Loose back: glows from the door seam. Felt slot: a streak across the frame. Opened: most of the frame is washed out.'),
      O('place', 'Side', [['any', 'Changes'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']], 'any', 'Which side the light came from'),
      R('depth', 'Through the back', 0, 1, .05, .85, 'Light from behind meets the red layer first, so it burns red and orange. Light from the front stays pale.'),
      R('holes', 'Sprocket shadows', 0, 1, .05, 0, 'Light that came through the holes of the film wound on top'),
    ],
    flash: [
      R('power', 'Power', .1, 1, .05, .7, 'Strength of the flash against the light of the room'),
      R('reach', 'Reach', 0, 1, .05, .4, 'How far back it still lights things. There is no distance meter: near is guessed from brightness and place.'),
      R('cool', 'Cool', 0, 1, .05, .5, 'Flash light is bluer than lamps'),
    ],
  };
  // Only the tricks that are on. true or 'on' means on with the usual settings.
  const live = t => { const o = {}; for (const k of ['double', 'long', 'leak', 'flash', 'stamp']) { const v = t && t[k]; if (v && v !== 'off' && v.on !== false) o[k] = typeof v === 'object' ? { ...v, on: true } : { on: true }; } return o; };
  const defs = k => Object.fromEntries(controls[k].map(c => [c.key, c.def]));
  function tidy(k, v) {
    const o = { on: !!(v && v.on) }; for (const c of controls[k]) { const x = v && v[c.key]; if (c.options) { const m = c.options.find(q => String(q[0]) === String(x)); o[c.key] = m ? m[0] : c.def; } else o[c.key] = num(x, c.def, c.min, c.max); }
    if (k === 'leak' && v && Number.isFinite(v.seed)) o.seed = v.seed | 0; if (k === 'flash') o.torch = !!(v && v.torch); return o;
  }

  // ---------- light ----------
  // Phone pictures arrive with highlights already squeezed below white. `ope` stretches them back (white becomes 5.5 times paper white),
  // `clo` squeezes them again, exactly the other way round: a picture alone passes unchanged, and a lamp stays a lamp in a sum.
  const LIGHT = IC.GLSL + `
vec3 ope(vec3 c){c=toLin(c);vec3 t=max(c-.5,0.)*2.;return min(c,.5)+.5*t/(1.-.9*min(t,1.));}
vec3 clo(vec3 s){s=max(s,0.);vec3 u=max(s-.5,0.)*2.;return min(s,.5)+.5*u/(1.+.9*u);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 fin(vec3 s){vec3 d=rand3(ivec2(gl_FragCoord.xy),91)+rand3(ivec2(gl_FragCoord.xy),17)-1.;return toSrgb(clo(s))+d/255.;}
`;
  const FIT = LIGHT + `uniform sampler2D t;uniform vec2 a,b,px;uniform int turn;void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 p=uv+(vec2(i&1,i>>1)-.5)*px;p=turn==0?p:turn==1?vec2(p.y,1.-p.x):turn==2?1.-p:vec2(1.-p.y,p.x);s+=toLin(texture(t,a+p*b).rgb);}o=vec4(toSrgb(s*.25),1.);}`;
  const COPY = 'uniform sampler2D t;void main(){o=vec4(texture(t,uv).rgb,1.);}';

  // Long exposure. Two float sums, a short one emptied into a long one, so small light added to a big sum is not rounded away.
  const FEED = LIGHT + 'uniform sampler2D t;uniform float k;void main(){o=vec4(ope(texture(t,uv).rgb)*k,k);}';
  const POUR = 'uniform sampler2D t;void main(){o=texture(t,uv);}';
  // Lamps jump between two camera pictures. Three small passes find where each lamp was and is; the last draws it along the way.
  const SPOT = IC.GLSL + `uniform sampler2D t;uniform vec2 px;uniform float gate;void main(){float s=0.,m=0.;vec2 c=vec2(0.);vec3 q=vec3(0.);
for(int y=0;y<6;y++)for(int x=0;x<6;x++){vec2 p=uv+(vec2(x,y)-2.5)/6.*px;vec3 v=toLin(texture(t,p).rgb);float l=max(v.r,max(v.g,v.b)),w=smoothstep(gate*.75,gate,l);c+=p*w;q+=v*w;s+=w;m=max(m,w);}
o=s>0.?vec4(c/s,s/36.,(q.r-q.b)/max(max(q.r,max(q.g,q.b)),1e-4)):vec4(0.);}`;
  const HEART = `uniform sampler2D t;void main(){ivec2 n=textureSize(t,0),p=ivec2(gl_FragCoord.xy);float s=0.,h=0.,m=0.;vec2 c=vec2(0.);ivec2 k=p;
for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 q=p+ivec2(x,y);if(q.x<0||q.y<0||q.x>=n.x||q.y>=n.y)continue;float v=texelFetch(t,q,0).z*(1.-.03*float(x*x+y*y));if(v>m){m=v;k=q;}}
if(m>0.)for(int i=0;i<3;i++){c=vec2(0.);s=h=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 q=k+ivec2(x,y);if(q.x<0||q.y<0||q.x>=n.x||q.y>=n.y)continue;vec4 v=texelFetch(t,q,0);c+=v.xy*v.z;h+=v.w*v.z;s+=v.z;}if(s>0.)k=ivec2(c/s*vec2(n));} // walk to the middle of the nearest lamp
o=s>0.?vec4(c/s,s,h/s):vec4(0.);}`;
  const PATH = `uniform sampler2D a,b;uniform float reach;void main(){ivec2 n=textureSize(a,0),p=ivec2(gl_FragCoord.xy);vec4 A=texelFetch(a,p,0),B=texelFetch(b,p,0);
if(A.z>0.&&B.z>0.&&abs(A.w-B.w)<.6){o=vec4(A.xy,B.xy);return;}float best=reach;o=vec4(-1.);
for(int i=0;i<32;i++){float t=float(i)*.19634954;vec2 d=vec2(cos(t),sin(t));vec4 u=vec4(0.),v=vec4(0.);float x=99.,y=99.;
 for(int j=0;j<=13;j++){float r=float(j);if(x>98.){ivec2 q=p-ivec2(round(d*r));if(q.x>=0&&q.y>=0&&q.x<n.x&&q.y<n.y){vec4 w=texelFetch(a,q,0);if(w.z>0.&&texelFetch(b,q,0).z<=0.){x=r;u=w;}}}
  if(y>98.){ivec2 q=p+ivec2(round(d*r));if(q.x>=0&&q.y>=0&&q.x<n.x&&q.y<n.y){vec4 w=texelFetch(b,q,0);if(w.z>0.&&texelFetch(a,q,0).z<=0.){y=r;v=w;}}}}
 if(x+y<best&&abs(u.w-v.w)<.6){best=x+y;o=vec4(u.xy,v.xy);}}}`;
  const TRAIL = LIGHT + `uniform sampler2D t,was,path;uniform float gate;uniform int on;
vec3 lamp(vec3 c){vec3 l=ope(c);float m=toLin(vec3(max(c.r,max(c.g,c.b)))).x;return l*smoothstep(gate*.55,gate,m);}
void main(){vec3 e=lamp(texture(t,uv).rgb);if(on==1){vec4 q=texelFetch(path,min(ivec2(uv*vec2(textureSize(path,0))),textureSize(path,0)-1),0);if(q.x>=0.){vec2 z=vec2(textureSize(t,0)),d=(q.zw-q.xy)*z,r=(uv-q.xy)*z;float l=dot(d,d);
 if(l>1.){float k=clamp(dot(r,d)/l,0.,1.);vec2 f=r-d*k;float far=float(textureSize(t,0).x)/float(textureSize(path,0).x)*5.;f/=z;if(length(f*z)<far)e=max(e,mix(lamp(texture(was,q.xy+f).rgb),lamp(texture(t,q.zw+f).rgb),k));}}}o=vec4(e,1.);}`;
  const SHUT = LIGHT + 'uniform sampler2D a,b,peak;uniform vec2 px;uniform float k,gain;uniform int trails;void main(){vec4 s=texture(a,uv)+texture(b,uv);vec3 e=s.rgb/max(s.a,1e-4);if(trails==1)e=max(e,texture(peak,uv).rgb);o=vec4(fin(e*gain*k),1.);}';

  // Leak. A small float picture of the light that got in, drawn once per frame of the roll and only looked up after that.
  const LEAK = IC.GLSL + `uniform vec2 fr;uniform vec4 crk[3],felt,flood;uniform vec3 hold,tint;uniform vec2 pit;uniform int side,seed;uniform float holes;
float vn(vec2 p,int s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);ivec2 q=ivec2(i);return mix(mix(rand3(q,s).x,rand3(q+ivec2(1,0),s).x,f.x),mix(rand3(q+ivec2(0,1),s).x,rand3(q+ivec2(1,1),s).x,f.x),f.y)*2.-1.;}
void main(){vec2 p=uv*fr;float q=side==0?p.x:side==1?fr.x-p.x:side==2?p.y:fr.y-p.y,s=side<2?p.y:p.x,len=side<2?fr.y:fr.x; // q: from the leaking edge inward, s: along it
float smoke=.6*vn(vec2(s*2.3,q*1.4),seed)+.4*vn(vec2(s*6.,q*2.6)+9.,seed+5);vec3 e=vec3(0.);
for(int i=0;i<3;i++){vec4 c=crk[i];if(c.w<=0.)continue;float w=c.y*(1.+2.2*q/c.z),a=(s-c.x-(c.x-.5*len)*.35*q)/w,sh=1./(1.+a*a*a*a);
 vec3 r=c.z*hold*(1.+.35*smoke);e+=c.w*sh/(1.+1.2*q/c.z)*(exp(-q/r)+vec3(.045,.008,.002)*exp(-q/(r*3.2)));}
if(felt.z>0.){float d=q-felt.x-(s-.5*len)*felt.w-.012*vn(vec2(s*3.,2.),seed+3);vec3 w=felt.y*hold;e+=felt.z*(exp(-d*d/(w*w))+.3*exp(-abs(d)/(w*3.)))*(.72+.4*vn(vec2(s*2.,7.),seed+11));}
if(flood.x>0.){float d=q+flood.z*(s-.5*len)*(s-.5*len)-flood.w*(s-.5*len)+.07*smoke;vec3 r=flood.y*hold;vec3 x=max(vec3(d),0.)/r;e+=flood.x*exp(-x*x*1.4);}
if(holes>0.){ // rows of holes in the film above: bright windows, sharp near the edge of the film and lost further in
 float b=.09+q*1.3,x=abs(fract(s/pit.x+.31)-.5)*2.,win=(1.-smoothstep(pit.y-b,pit.y+b,x))*(1.-smoothstep(.1-.02,.1+.09,q));e*=mix(1.,.34+1.25*win,holes*exp(-max(q-.06,0.)*7.));}
o=vec4(max(e*tint,0.),1.);}`;

  // Flash. Brightness of the neighbourhood on a small map, and one number for the whole room.
  const SMALL = IC.GLSL + 'uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=toLin(texture(t,uv+(vec2(x,y)-1.5)*.25*px).rgb);o=vec4(s/16.,1.);}';
  const SOFT = 'uniform sampler2D t;uniform vec2 d;void main(){vec4 s=vec4(0.);float n=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);s+=texture(t,uv+d*float(i))*w;n+=w;}o=s/n;}';
  const ROOM = 'uniform sampler2D t;void main(){vec3 c=vec3(0.);float s=0.;for(int i=0;i<64;i++){vec3 v=texture(t,(vec2(i&7,i>>3)+.5)/8.).rgb;c+=v;s+=log(dot(v,vec3(.2126,.7152,.0722))+.004);}o=vec4(c/64.,exp(s/64.));}';
  const FLASH = `uniform sampler2D near,room;uniform vec4 fl;uniform float torch;
vec3 flash(vec3 x){vec3 n=texture(near,uv).rgb;float il=lum(n),m=texture(room,vec2(.5)).a,rel=il/(m+.01);vec2 c=(uv-vec2(.5,.56))*fr*vec2(1.5,uv.y>.56?.8:1.2);
 float place=exp(-dot(c,c)*2.4),bright=smoothstep(.5,2.4,rel)*(1.-.75*smoothstep(.45,.85,il)); // brighter than the room reads as near, except what glows by itself
 float nr=mix(place*(.35+.65*bright),smoothstep(.2,1.4,rel)*(.35+.65*place),torch);nr=mix(nr*nr,sqrt(nr),fl.y);
 vec3 roomc=texture(room,vec2(.5)).rgb;roomc=clamp(lum(roomc)/max(roomc,1e-4),.5,2.6); // the lamps' own colour, which flash light does not have
 vec3 refl=x*mix(vec3(1.),roomc,.7)/(il*.75+m*.25+.03)*.3;float hot=exp(-dot(c,c)*7.);refl=refl*(1.+.25*hot);
 vec3 y=x*mix(1.,mix(.1,.4,fl.y),fl.x)*mix(1.,.45+.55*place,fl.x)+refl*nr*fl.x*2.8*vec3(1.-.1*fl.z,1.,1.+.2*fl.z);
 float l=max(lum(y),1e-5);return y*mix(1.,clamp(pow(l/.2,.28),.35,1.6),fl.x);}
`;
  // Everything in one pass; each part is compiled in only when it is on.
  const MIX = f => LIGHT + 'uniform sampler2D src;uniform vec2 fr;\n' + (f.flash ? FLASH : '') + (f.stamp ? STAMP : '') + (f.double ? 'uniform sampler2D first;uniform float share,edge;uniform int mode;\n' : '') + (f.leak ? 'uniform sampler2D leak;uniform float amt;\n' : '') + `void main(){vec3 e=ope(texture(src,uv).rgb);
${f.flash ? 'e=flash(e);' : ''}
${f.double ? `{vec3 a=ope(texture(first,uv).rgb);if(mode==0)e=a*share+e*(1.-share);else{vec3 d=mode==1?a:e,l=mode==1?e:a;float t=.02+.4*edge*edge+.1*edge,k=1.-smoothstep(t*.35,t*1.6,lum(d));e=d*(1.-.6*k)+l*k;}}` : ''}
${f.leak ? 'e+=texture(leak,uv).rgb*amt;' : ''}
${f.stamp === 'light' ? 'e+=lamps(uv);' : ''}
${f.stamp === 'ink' ? 'o=vec4(ink(fin(e),uv),1.);' : 'o=vec4(fin(e),1.);'}}`;

  // ---------- figures and letters ----------
  // Block letters, 5 by 7, one base-32 digit per row. The figures of a date back are seven separate bars.
  const F5 = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
    0: 'ehhhhhe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', ' ': '0000000', ':': '0cc0cc0', '/': '01248g0', '.': '00000cc', '-': '000e000', "'": '6480000', '#': 'aavavaa',
    '>': '8cefec8', '<': '26eue62', '|': 'rrrrrrr', '*': '0evvve0', '_': 'vvvvvvv' };
  const WIDE = { '=': ['11111111110', '10000000010', '10110110011', '10110110011', '10110110011', '10000000010', '11111111110'] }; // battery, three bars
  const rows = ch => WIDE[ch] || [...(F5[ch] || F5[' '])].map(d => parseInt(d, 32).toString(2).padStart(5, '0')), wide = ch => (WIDE[ch] ? 11 : 5);
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
  // Advance of one character in units of the letter height.
  const step = (it, ch) => (it.style === 'seg' ? (ch === "'" || ch === ':' ? .34 : ch === ' ' ? .5 : .72) : (wide(ch) + 1) / 7 * (it.squeeze || 1)), widthOf = it => [...it.t].reduce((s, c) => s + step(it, c), 0);
  function glyph(x, it, ch, X, Y, h, grow) { // adds the outline of one character to the path of x
    const sk = it.slant || 0, pt = (u, v) => [X + u + (h - v) * sk, Y + v], poly = a => { a.forEach(([u, v], i) => { const p = pt(u, v); i ? x.lineTo(...p) : x.moveTo(...p); }); x.closePath(); };
    if (it.style === 'seg') {
      const w = h * .52, t = h * (it.bar || .13), g = h * .02, m = h / 2;
      const hor = y => poly([[g + t * .5, y], [t + g, y - t / 2], [w - t - g, y - t / 2], [w - t * .5 - g, y], [w - t - g, y + t / 2], [t + g, y + t / 2]]), ver = (u, a, b) => poly([[u, a + g + t * .5 - t * .5], [u + t / 2, a + t * .5 + g], [u + t / 2, b - t * .5 - g], [u, b - g], [u - t / 2, b - t * .5 - g], [u - t / 2, a + t * .5 + g]]);
      if (ch === "'") return poly([[t * .6, 0], [t * 1.7, 0], [t * 1.1, h * .26], [t * .3, h * .26]]); if (ch === ':') { for (const v of [.3, .7]) poly([[t * .5, h * v - t * .6], [t * 1.6, h * v - t * .6], [t * 1.6, h * v + t * .6], [t * .5, h * v + t * .6]]); return; }
      const e = t / 2; for (const s of SEG[ch] || '') s === 'a' ? hor(e) : s === 'g' ? hor(m) : s === 'd' ? hor(h - e) : s === 'f' ? ver(e, e, m) : s === 'e' ? ver(e, m, h - e) : s === 'b' ? ver(w - e, e, m) : ver(w - e, m, h - e); return;
    }
    const r = rows(ch), c = h / 7, q = c * (it.squeeze || 1), on = (i, j) => r[j] && r[j][i] === '1', W = wide(ch), box = (u, v, a, b) => x.rect(X + u - grow, Y + v - grow, a + 2 * grow, b + 2 * grow);
    for (let j = 0; j < 7; j++) for (let i = 0; i < W; i++) {
      if (on(i, j)) { if (it.style === 'dots') box((i + .09) * q, (j + .09) * c, q * .82, c * .82); else { let n = 1; while (on(i + n, j)) n++; box(i * q, j * c, q * n, c); i += n - 1; } continue; }
      // The letter chip fills half a dot where two dots only touch at a corner, which makes slopes smooth.
      if (it.style === 'block') for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (on(i + a, j) && on(i, j + b) && !on(i + a, j + b)) box((i + (a > 0 ? .5 : 0)) * q, (j + (b > 0 ? .5 : 0)) * c, q / 2, c / 2);
    }
  }
  const PAD = .9; // room round each line of text for its glow, in letter heights
  // One line of text into x with its box corner at (0,0). plain: red carries the figure, green its glow, blue its dark edge.
  function line(x, it, h, W, H) {
    const run = (col, grow, dx = 0) => { x.fillStyle = col; x.beginPath(); let X = PAD * h + dx; for (const ch of it.t) { glyph(x, it, ch, X, PAD * h, h, grow); X += step(it, ch) * h; } x.fill(); }, w = widthOf(it) * h;
    x.save(); if (it.rot === 1) { x.translate(0, H); x.rotate(-Math.PI / 2); } else if (it.rot === 3) { x.translate(W, 0); x.rotate(Math.PI / 2); } x.globalCompositeOperation = 'lighter';
    if (it.plate) { x.fillStyle = '#00f'; x.fillRect(PAD * h - h * .3, PAD * h - h * .3, w + h * .45, h * 1.6); } else if (it.edge) run('#00f', h * it.edge);
    if (it.blur) { // shadows of the figures drawn off the page: a sharp core would look printed, not exposed
      const far = 8192, turn = it.rot === 1 ? [0, -far] : it.rot === 3 ? [0, far] : [far, 0]; for (const [col, b] of [['#f00', it.blur], ['#0f0', .34], ['#0f0', .9]]) { x.shadowColor = col; x.shadowBlur = b * h; [x.shadowOffsetX, x.shadowOffsetY] = turn; run(col, 0, -far); } x.shadowColor = 'transparent'; x.shadowBlur = 0;
    } else run('#f00', 0);
    x.restore();
  }

  // ---------- which date or display ----------
  const eras = [
    { key: 'auto', label: 'Fits the look' }, { key: 'none', label: 'None' },
    { key: 'film80', label: '1980s date back' }, { key: 'film90', label: '1990s date back' }, { key: 'camcorder', label: 'Camcorder' }, { key: 'deck', label: 'Video recorder' },
    { key: 'still', label: 'Early digital' }, { key: 'security', label: 'Security camera' }, { key: 'edge', label: 'Film edge print' }, { key: 'slate', label: 'Editing copy' },
  ];
  const BEFORE = { film80: 1, film90: 1, edge: 1, camcorder: 1, security: 1 };
  const orders = [['auto', 'Usual for the era'], ['ymd', 'Year month day'], ['mdy', 'Month day year'], ['dmy', 'Day month year']];
  const stampControls = [
    O('era', 'Style', eras.map(e => [e.key, e.label]), 'auto', 'Fits the look picks what a camera of that kind would have written'),
    O('order', 'Order', orders, 'auto', 'Order of day, month and year'),
    O('clock', 'Time', [['auto', 'Usual for the era'], ['date', 'Date only'], ['time', 'Date and time']], 'auto', 'Whether the time is written too'),
    O('turn', 'Direction', [['auto', 'As the camera was held'], ['up', 'Upright'], ['side', 'Along the side']], 'auto', 'A date back prints along the film, so an upright picture carries it on its side'),
    { ...R('year', 'Year shown', 0, 2099, 1, 0, 'Choose your own year, or 0 for the real one'), free: true },
    O('word', 'Recorder word', [['auto', 'Fits the look'], ['rec', 'Record'], ['play', 'Play'], ['pause', 'Pause'], ['rew', 'Rewind'], ['ff', 'Forward'], ['stop', 'Stop']], 'auto', 'What the recorder says it is doing'),
    O('speed', 'Tape speed', [['auto', 'Fits the look'], ['sp', 'SP'], ['lp', 'LP'], ['ep', 'EP']], 'auto', 'Shown on tape displays'),
  ];
  function describe(look) {
    let l = look || {}, stepNo; if (l.family === 'chain' && l.params && Array.isArray(l.params.steps)) { // the date belongs to the machine that made the first picture, a recorder display to the last tape
      const s = l.params.steps, i = 0; stepNo = i; l = s[i] || {}; if (!l.params) l = { ...l, params: {} }; }
    const p = l.params || {}, id = String(l.id || ''), f = l.family, out = (era, more = {}) => ({ era, stage: era === 'none' ? 'none' : (era === 'camcorder' || era === 'security') && !/^(tape|vbend)$/.test(f) ? 'after' : BEFORE[era] ? 'before' : 'after', label: (eras.find(e => e.key === era) || {}).label, order: 'ymd', turn: 'up', word: 'rec', speed: 'sp', year: 0, ...(stepNo === undefined ? {} : { step: stepNo }), ...more });
    if (f === 'film' || f === 'emul') {
      const fm = p.format || 'f35', cine = { s8: 'SUPER 8', r8: '8 MM', m16: '16 MM', c35: '35 MM' }[fm]; if (cine) return out('edge', { gauge: cine, order: 'ymd' });
      const lies = fm === 'f35'; // a 35 mm still camera held upright turns the film, and the date with it
      return /^(slide64|redscale|xpro|instant|ortho|wet|strip|starch|two|postcard|iron|xray)$/.test(p.stock) || fm === 'inst' || (p.age || 0) > 10 ? out('film80', { turn: lies ? 'side' : 'up' }) : out('film90', { turn: lies ? 'side' : 'up' });
    }
    if (f === 'tape') {
      const speed = ['sp', 'sp', 'lp', 'ep', 'sp'][+p.tape || 0]; if (+p.tape === 0 && p.tape !== undefined) return p.sensor == 1 && !p.ghost ? out('security') : out('deck', { word: 'channel' });
      const tr = [0, 'pause', 'ff', 'rew'][+p.transport || 0]; if (tr) return out('deck', { word: tr, speed }); if (p.blank > 0) return out('deck', { word: 'play', speed });
      if (/security/.test(id) || (p.sensor == 2 && !(p.lines < 400)) || (+p.tape === 3 && p.barrel > .2)) return out('security', { speed, order: 'mdy' });
      if (/^(quad|typec|umatic|reel)$/.test(p.format)) return out('slate'); if (p.gens >= 2 || p.tracking > .3 || p.wear > .4) return out('deck', { word: 'play', speed });
      return out('camcorder', { speed, order: 'mdy', digital: +p.tape === 4 });
    }
    if (f === 'vbend') return out('camcorder', { order: 'mdy' });
    if (f === 'cctv') return out('security', { order: 'mdy', builtin: p.osd === 'corner' || p.osd === 'aim' }); // the recorder writes after the camera, so the text stays unbent
    if (f === 'digi') { if (/nightsight|webcam/.test(id)) return out('security', { order: 'mdy' }); if (/camcorder/.test(id)) return out('camcorder', { order: 'mdy' }); return out('still', { builtin: p.stamp === 'on', mp: +p.mp || 2 }); }
    return out('still', { mp: .5 });
  }
  const firstOf = l => l && (l.family === 'chain' ? ((l.params.steps || [])[0] || {}).family : l.family);
  // The chosen settings on top of what fits the look.
  function settle(stamp, look) {
    const s = stamp || {}, fit = describe(look), era = s.era && s.era !== 'auto' && eras.some(e => e.key === s.era) ? s.era : fit.era, own = era === fit.era, base = own ? fit : { ...fit, order: era === 'camcorder' || era === 'security' ? 'mdy' : 'ymd', turn: 'up', word: era === 'deck' ? 'play' : 'rec', builtin: false }, pick = k => (s[k] && s[k] !== 'auto' ? s[k] : base[k]);
    const video = /^(tape|vbend)$/.test(firstOf(look)), stage = era === 'none' ? 'none' : era === 'camcorder' || era === 'security' ? (video ? 'before' : 'after') : BEFORE[era] ? 'before' : 'after';
    return { ...base, era, stage, order: pick('order'), clock: s.clock || 'auto', turn: pick('turn'), word: pick('word'), speed: pick('speed'), year: cl(Math.round(+s.year || 0), 0, 2099), when: s.when, since: s.since, frame: s.frame };
  }
  const two = n => String(n).padStart(2, '0'), MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
  // What is written, as lines with a place: x, y are 0..1 of the free area inside the margin, h is a share of the short side.
  function lines(s, w, h) {
    const now = s.when ? +new Date(s.when) : Date.now(), d = new Date(now), Y = s.year || d.getFullYear(), M = d.getMonth() + 1, D = d.getDate(), H = d.getHours(), m = two(d.getMinutes()), sec = two(d.getSeconds()), yy = two(Y % 100), time = s.clock === 'time', bare = s.clock === 'date';
    const ord = (y, mo, da, j) => ({ ymd: [y, mo, da], mdy: [mo, da, y], dmy: [da, mo, y] }[s.order] || [y, mo, da]).join(j), run = Math.max(0, s.since ? (now - s.since) / 1000 : (now / 1000 % 2400)), cnt = `${Math.floor(run / 3600)}:${two(Math.floor(run / 60) % 60)}:${two(Math.floor(run) % 60)}`, half = `${H < 12 ? 'AM' : 'PM'} ${H % 12 || 12}:${m}`;
    const tall = h > w; let L = [];
    if (s.era === 'film80' || s.era === 'film90') {
      const old = s.era === 'film80', side = s.turn === 'side' && tall, t = time ? `${two(D)} ${two(H)}:${m}` : ord("'" + yy, String(M).padStart(2, ' '), String(D).padStart(2, ' '), ' ');
      L = [{ t, style: 'seg', h: old ? .038 : .03, bar: old ? .16 : .125, slant: old ? 0 : .1, blur: old ? .085 : .06, light: old ? [9, .42, .03] : [9, .95, .05], x: side ? 0 : old ? .985 : .97, y: side ? .96 : .98, rot: side ? 3 : 0, m: [.065, .06] }]; // camera turned with its grip down: the date corner of the film ends up at the lower left
    } else if (s.era === 'edge') {
      const t = `${s.gauge || 'SUPER 8'}  SAFETY FILM  ${ord(yy, two(M), two(D), ' ')}  > ${100 + (Math.floor(now / 6e4) % 900)}`;
      L = [{ t, style: 'block', h: .019, squeeze: .85, blur: .1, light: [6, 1.9, .16], x: 1, y: .3, rot: 1, m: [.014, .03] }];
    } else if (s.era === 'camcorder') {
      const c = { style: 'block', edge: .13, m: [.075, .06], h: tall ? .042 : .046, squeeze: .92, tint: [.9, .9, .9] }, sq = tall ? .82 : .92, word = { rec: '* REC', play: '> PLAY', pause: '| PAUSE', rew: '<< REW', ff: '>> CUE', stop: 'STOP' }[s.word] || '* REC';
      const day = s.order === 'mdy' ? `${MON[M - 1]}. ${two(D)} ${Y}` : s.order === 'dmy' ? `${two(D)}. ${MON[M - 1]} ${Y}` : `${Y}. ${two(M)}. ${two(D)}`;
      if (word[0] === '*') L.push({ ...c, t: '*', x: 0, y: 0, tint: [.92, .1, .07] }, { ...c, t: 'REC', x: 0, y: 0, dx: 1.05 }); else L.push({ ...c, t: word, x: 0, y: 0 });
      L.push({ ...c, t: cnt, x: 1, y: 0 }, { ...c, t: s.speed.toUpperCase() + ' =', x: 1, y: 0, dy: 1.6 }); if (!bare) L.push({ ...c, t: half, x: 0, y: 1, dy: -1.6, squeeze: sq }); L.push({ ...c, t: day, x: 0, y: 1, squeeze: sq });
    } else if (s.era === 'deck') {
      const c = { style: 'block', m: [.08, .075], h: tall ? .056 : .06, edge: .09, soft: 1, tint: [.93, .95, .93] }, word = { rec: 'REC *', play: 'PLAY >', pause: 'PAUSE |', rew: 'REW <<', ff: 'CUE >>', stop: 'STOP', channel: 'CH 03' }[s.word] || 'PLAY >';
      L = [{ ...c, t: word, x: 0, y: 0, tint: s.word === 'channel' ? [.25, .95, .3] : c.tint }]; if (s.word !== 'channel') L.push({ ...c, t: s.speed.toUpperCase(), x: 0, y: 1 }, { ...c, t: (s.word === 'rew' ? '-' : '') + cnt, x: 1, y: 1 });
    } else if (s.era === 'still') {
      const t = ord(Y > 1999 || !(s.mp > 2.5) ? String(Y) : "'" + yy, two(M), two(D), '/') + (time ? ` ${two(H)}:${m}` : '');
      L = [{ t, style: 'cells', h: s.mp < .7 ? .046 : .037, edge: 0, drop: 1, x: 1, y: 1, m: [.05, .05], tint: s.mp < 1.5 ? [1, .86, .1] : [1, .56, .1] }];
    } else if (s.era === 'security') {
      const c = { style: 'block', edge: .14, h: .04, m: [.06, .055], squeeze: .95, tint: [.88, .88, .88] }; L = [{ ...c, t: 'CAM 03', x: 0, y: 0 }, { ...c, t: ord(yy, two(M), two(D), '-'), x: 0, y: 1 }, { ...c, t: bare ? '' : `${two(H)}:${m}:${sec}`, x: 1, y: 1 }];
      if (s.speed === 'ep') L.push({ ...c, t: 'T-120', x: 1, y: 0 });
    } else if (s.era === 'slate') {
      const c = { style: 'block', plate: 1, h: .036, m: [.09, .07], tint: [.92, .92, .9] }, fr = two(s.frame !== undefined ? s.frame % 24 : Math.floor((now % 1000) / 1000 * 24));
      L = [{ ...c, t: `ROLL ${1 + D % 12}  SC ${M}  TK ${1 + d.getMinutes() % 5}`, x: 0, y: 1, dy: -1.9 }, { ...c, t: ord(yy, two(M), two(D), '/'), x: 0, y: 1 }]; if (!bare) L.push({ ...c, t: `${two(H)}:${m}:${sec}:${fr}`, x: 1, y: 1 });
    }
    const S = Math.min(w, h); return L.filter(i => i.t).map(it => {
      let H0 = it.h * S; const room = (it.rot ? h : w) * (1 - 2 * it.m[1]); H0 = Math.min(H0, room / widthOf(it)); if (it.style === 'cells' || (S < 700 && (it.edge || it.plate))) H0 = Math.max(7, Math.round(H0 / 7) * 7);
      const tw = widthOf(it) * H0, bw = tw + 2 * PAD * H0, bh = (1 + 2 * PAD) * H0, W = it.rot ? bh : bw, B = it.rot ? bw : bh, mx = it.m[0] * S, my = it.m[1] * S, iw = it.rot ? H0 : tw, ih = it.rot ? tw : H0;
      return { ...it, H0, W: Math.ceil(W), B: Math.ceil(B), X: Math.round(mx + (w - 2 * mx - iw) * it.x + (it.dx || 0) * H0 - PAD * H0), Y: Math.round(my + (h - 2 * my - ih) * it.y + (it.dy || 0) * H0 - PAD * H0) };
    });
  }
  const STAMP = `uniform sampler2D ab;uniform vec4 box[8],hue[8];uniform vec2 cut[8];uniform vec2 full,sheet;uniform float soft;uniform int cnt;
vec4 look(vec2 p,out vec3 c){vec2 q=p*full;for(int i=0;i<cnt;i++){vec4 b=box[i];if(q.x>b.x&&q.y>b.y&&q.x<b.z&&q.y<b.w){vec2 z=(q-b.xy+cut[i])/sheet;vec4 t=texture(ab,z);if(soft>0.){vec4 u=vec4(0.);for(int k=0;k<5;k++)u+=texture(ab,z+vec2((float(k)-2.4)*soft,0.)/sheet);t=max(u*.2,t*.35);}
 if(t.r+t.g+t.b>.004){c=hue[i].rgb;return t;}}}c=vec3(0.);return vec4(0.);}
vec3 lamps(vec2 p){vec3 c;vec4 t=look(p,c);return c*(t.r*t.r*.95+t.g*t.g*.05+t.g*.012);} // light through a mask onto the film, with a little spread in the film
vec3 ink(vec3 s,vec2 p){vec3 c;vec4 t=look(p,c);return mix(s*(1.-t.b*.88),c,min(1.,t.r));}
`;
  const AFTER = 'uniform sampler2D src;\n' + STAMP + 'void main(){o=vec4(ink(texture(src,uv).rgb,uv),1.);}';

  // Lays the lines out on one sheet. Drawn again only when the words or the size change.
  function sheetOf(list, W0) {
    const c = document.createElement('canvas'); let y = 0, W = 8; for (const i of list) { i.cy = y; y += i.B + 2; W = Math.max(W, i.W); } c.width = Math.min(W, 4096); c.height = Math.min(Math.max(8, y), 4096); const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    for (const i of list) { x.save(); x.beginPath(); x.rect(0, i.cy, i.W, i.B); x.clip(); x.translate(0, i.cy); shadowed(x, i); x.restore(); } return c;
  }
  // Shadow offsets ignore the drawing matrix, which is what makes `line` able to throw them onto the page.
  function shadowed(x, i) { if (i.drop) { x.save(); x.translate(i.H0 / 7, i.H0 / 7); x.globalCompositeOperation = 'lighter'; x.fillStyle = '#00a'; x.beginPath(); let X = PAD * i.H0; for (const ch of i.t) { glyph(x, i, ch, X, PAD * i.H0, i.H0, 0); X += step(i, ch) * i.H0; } x.fill(); x.restore(); } line(x, i, i.H0, i.W, i.B); }

  IC.Stamp = {
    eras, orders, controls: stampControls, describe, settle,
    // Plain words, for the look display and for tests.
    text(stamp, look, w = 3, h = 4) { return lines(settle(stamp, look), w * 100, h * 100).map(i => i.t); },
    // Onto a finished canvas. Used where the picture is already off the graphics chip (circuit looks).
    onto(canvas, stamp, look) {
      const s = settle(stamp, look); if (s.era === 'none' || s.builtin) return canvas; const x = canvas.getContext('2d');
      for (const i of lines(s, canvas.width, canvas.height)) { i.cy = 0; const c = sheetOf([i]), k = c.getContext('2d'), im = k.getImageData(0, 0, c.width, c.height), d = im.data, t = i.tint || i.light.map(v => Math.min(1, v / 4)), light = !!i.light;
        for (let n = 0; n < d.length; n += 4) { const r = d[n] / 255, g = d[n + 1] / 255, b = d[n + 2] / 255, a = light ? Math.min(1, r + g * .35) : 1 - (1 - r) * (1 - b * .88); for (let j = 0; j < 3; j++) d[n + j] = 255 * Math.min(1, light ? t[j] + r * .25 : t[j] * r / Math.max(a, 1e-3)); d[n + 3] = 255 * a; }
        k.putImageData(im, 0, 0); x.drawImage(c, i.X, i.Y); c.width = c.height = 1; }
      return canvas;
    },
  };

  // ---------- the engine ----------
  IC.Tricks = function (g) {
    const gl = g.gl, box = (key, w, h, opt) => g.scratch(key, w, h, opt), sheets = {}; let kept = null, small = null, smallAt = '', leakAt = '', frameNo = (Math.random() * 1e9) | 0;
    // g.draw always replaces what was there. Gathering light needs to add to it, or keep the brighter.
    function gather(fs, to, u, eq) {
      const p = g.program(fs); gl.useProgram(p.id); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h); let n = 0;
      for (const k in u) { const q = p.u[k], v = u[k]; if (!q) continue; if (q.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(q.loc, n++); } else if (q.type === gl.INT) gl.uniform1i(q.loc, v); else if (q.type === gl.FLOAT) gl.uniform1f(q.loc, v); else gl.uniform2fv(q.loc, v); }
      gl.enable(gl.BLEND); gl.blendEquation(eq); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    }
    const wipe = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };

    // ----- long exposure -----
    let S = null; const freeLong = () => g.freeScratch('tricks:long:');
    const LT = (k, w, h, f = true, n = false) => box('tricks:long:' + k, w, h, { float: f, nearest: n });
    function feed(job, src) {
      if (!S || S.done) return; const t = job.time; if (S.last !== null && t <= S.last) return; // the same moment twice
      const first = S.last === null; let dt = first ? 1 / 30 : t - S.last; S.last = t; const gap = dt > .5; dt = Math.min(dt, .25); if (dt <= 0) return;
      if (S.src && S.w * S.h < src.w * src.h * .8 && S.spent < .2) { S.w = 0; } if (!S.w) { const k = Math.min(1, 1920 / Math.max(src.w, src.h)); S.w = Math.round(src.w * k); S.h = Math.round(src.h * k); S.src = 1; S.spent = 0; S.n = 0; S.flip = 0; S.have = false; wipe(LT('a', S.w, S.h)); wipe(LT('b', S.w, S.h)); if (S.trails) wipe(LT('peak', S.w, S.h)); }
      const { w, h } = S, a = LT('a', w, h), b = LT('b', w, h);
      gather(FEED, a, { t: src, k: dt * 30 }, gl.FUNC_ADD); if (++S.n % 16 === 0) { gather(POUR, b, { t: a }, gl.FUNC_ADD); wipe(a); }
      if (S.trails) {
        const c = 1 / Math.max(w, h) * 160, mw = Math.max(8, Math.round(w * c)), mh = Math.max(8, Math.round(h * c)), f = S.flip, was = LT('was' + (1 - f), w, h, false), now = LT('was' + f, w, h, false), spot = LT('spot', mw, mh, true, true), A = LT('mid' + (1 - f), mw, mh, true, true), B = LT('mid' + f, mw, mh, true, true), path = LT('path', mw, mh, true, true), have = S.have && !gap;
        g.draw(SPOT, spot, { t: src, px: [1 / mw, 1 / mh], gate: GATE }); g.draw(HEART, B, { t: spot }); if (have) g.draw(PATH, path, { a: A, b: B, reach: 15 });
        gather(TRAIL, LT('peak', w, h), { t: src, was: have ? was : src, path: have ? path : spot, gate: GATE, on: have ? 1 : 0 }, gl.MAX); g.draw(COPY, now, { t: src }); S.flip = 1 - f; S.have = true;
      }
      S.spent += dt; if (S.spent >= S.secs - 1e-3) T.close();
    }
    const GATE = .5;
    function resolve(key, w, h, build) { const o = box(key, w, h), k = build && S.show === 'build' && !S.done ? .06 + .94 * T.progress : 1; g.draw(SHUT, o, { a: LT('a', S.w, S.h), b: LT('b', S.w, S.h), peak: S.trails ? LT('peak', S.w, S.h) : LT('a', S.w, S.h), trails: S.trails ? 1 : 0, gain: 2 ** S.gain, k }); return o; }

    // ----- the other tricks -----
    function firstPic(job, pic, turn, K) { // the first exposure, cut to the shape of this picture. A small copy for the viewfinder, the whole one for a photo.
      const own = !pic.tex; if (!own && !turn && Math.abs(pic.w / pic.h / (job.w / job.h) - 1) < .02) return pic;
      const key = [job.w, job.h, turn, kept && kept.n].join(); if (own && !job.full && small && smallAt === key && gl.isTexture(small.tex)) return small;
      const up = own ? g.upload(pic, null) : pic, q = turn & 1, sw = q ? up.h : up.w, sh = q ? up.w : up.h, r = job.w / job.h, f = sw / sh; let bw = 1, bh = 1; if (f > r) bw = r / f; else bh = f / r; const b = q ? [bh, bw] : [bw, bh];
      // Halve until it is near the wanted size, so a big picture does not turn to glitter in a small one.
      let t = up, k = Math.max(b[0] * up.w / (q ? job.h : job.w), b[1] * up.h / (q ? job.w : job.h)); const o = box(K + 'first', job.w, job.h), steps = [];
      while (k > 2.2) { const n = g.target(t.w / 2, t.h / 2); g.draw(FIT, n, { t, a: [0, 0], b: [1, 1], px: [.5 / n.w, .5 / n.h], turn: 0 }); steps.push(n); t = n; k /= 2; }
      const s = Math.max(0, .5 - .5 / k); g.draw(FIT, o, { t, a: [(1 - b[0]) / 2, (1 - b[1]) / 2], b, px: [s / o.w, s / o.h], turn }); for (const n of steps) n.free(); if (own) up.free(); if (own && !job.full) { small = o; smallAt = key; } return o;
    }
    // The photo gets the pattern seen while taking it, and gets it again when it is developed later. The live picture then moves on.
    const seen = new Map(); let used = false;
    function rollSeed(job) {
      if (!job.full) { if (used) { used = false; T.advance(); } return frameNo; } const k = job.seed; if (!seen.has(k)) { seen.set(k, frameNo); if (seen.size > 60) seen.delete(seen.keys().next().value); used = true; } return seen.get(k);
    }
    function leakPic(job, L) {
      const seed = L.seed !== undefined ? L.seed : rollSeed(job), key = JSON.stringify([L, seed, Math.round(job.w / job.h * 100)]), long = Math.max(job.w, job.h), t = box('tricks:leak', job.w / long * 512, job.h / long * 512, { float: true }); if (key === leakAt && t.key === key) return t;
      let z = (seed ^ 0x9e3779b9) >>> 0; const rnd = () => { z = (z + 0x6d2b79f5) >>> 0; let v = Math.imul(z ^ z >>> 15, z | 1); v ^= v + Math.imul(v ^ v >>> 7, v | 61); return ((v ^ v >>> 14) >>> 0) / 4294967296; }; for (let i = 0; i < 4; i++) rnd();
      const S0 = Math.min(job.w, job.h), fr = [job.w / S0, job.h / S0], tall = job.h >= job.w, longs = tall ? [0, 1] : [2, 3], ends = tall ? [2, 3] : [0, 1], at = rnd();
      // The door seam runs along the film, so it leaks at the long sides; the felt slot lies across it. Holes only exist along the film.
      const side = { left: 0, right: 1, top: 2, bottom: 3 }[L.place] ?? (L.kind === 'felt' ? ends : L.kind === 'seam' && L.holes < .3 && rnd() < .25 ? ends : longs)[at < .5 ? 0 : 1], len = side < 2 ? fr[1] : fr[0];
      const crk = new Float32Array(12), n = L.kind === 'seam' ? 1 + Math.floor(rnd() * 2.6) : L.kind === 'open' ? 1 : rnd() < .4 ? 1 : 0; for (let i = 0; i < n; i++) crk.set([len * (.08 + .84 * rnd()), .06 + .3 * rnd() * rnd() * 1.6, .1 + .26 * rnd(), (i ? .5 : 1) * (4 + 5 * rnd())], i * 4);
      const felt = L.kind === 'felt' ? [.05 + .4 * rnd() * rnd(), .012 + .035 * rnd(), 2.6 + 3 * rnd(), (rnd() - .5) * .07] : L.kind === 'seam' && rnd() < .3 ? [.02 + .05 * rnd(), .008, 1.2, (rnd() - .5) * .03] : [0, 1, 0, 0], flood = L.kind === 'open' ? [9 + 6 * rnd(), .55 + .4 * rnd(), .5 * (rnd() - .3), .5 * (rnd() - .5)] : [0, 1, 0, 0];
      // From behind, red light is caught first and the yellow filter stops blue. How far each colour still creeps inside the film follows the same order.
      const d = L.depth, tint = [1, (1 - d) * .95 + d * (.15 + .2 * rnd()), (1 - d) * .9 + d * (.02 + .045 * rnd())], hold = [1, 1 - .34 * d, 1 - .55 * d];
      g.draw(LEAK, t, { fr, crk, felt, flood, hold, tint, pit: [4.75 / 24, .59], side, seed: seed & 0xffffff, holes: side === longs[0] || side === longs[1] ? L.holes : 0 }); t.key = leakAt = key; return t;
    }
    function nearMap(job, src, K) {
      const k = 64 / Math.max(job.w, job.h), w = Math.max(16, job.w * k), h = Math.max(16, job.h * k), mid = box(K + 'near2', 256 * w / 64, 256 * h / 64, { float: true }), a = box(K + 'near0', w, h, { float: true }), b = box(K + 'near1', w, h, { float: true }), room = box(K + 'room', 1, 1, { float: true });
      g.draw(SMALL, mid, { t: src, px: [1 / mid.w, 1 / mid.h] }); g.draw(IC.GLSL + 'uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texture(t,uv+(vec2(x,y)-1.5)*.25*px).rgb;o=vec4(s/16.,1.);}', a, { t: mid, px: [1 / a.w, 1 / a.h] });
      g.draw(ROOM, room, { t: a }); g.draw(SOFT, b, { t: a, d: [1 / a.w, 0] }); g.draw(SOFT, a, { t: b, d: [0, 1 / a.h] }); return { near: a, room };
    }
    function stampU(s, w, h, slot) {
      const list = lines(s, w, h).slice(0, 8), key = JSON.stringify(list), m = sheets[slot] || (sheets[slot] = {}); if (m.key !== key || !m.tex || !gl.isTexture(m.tex.tex)) { const c = sheetOf(list); m.tex = g.upload(c, m.tex && gl.isTexture(m.tex.tex) ? m.tex : null); c.width = c.height = 1; m.key = key; m.list = list; }
      const bx = new Float32Array(32), hue = new Float32Array(32), cut = new Float32Array(16); m.list.forEach((i, n) => { bx.set([i.X, i.Y, i.X + i.W, i.Y + i.B], n * 4); cut.set([0, i.cy], n * 2); hue.set([...(i.light || i.tint), 1], n * 4); });
      return { ab: m.tex, box: bx, hue, cut, full: [w, h], sheet: [m.tex.w, m.tex.h], cnt: m.list.length, soft: m.list.some(i => i.soft) ? Math.min(w, h) / 480 * .8 : 0 };
    }
    const dropSheet = slot => { const m = sheets[slot]; if (m && m.tex) m.tex.free(); delete sheets[slot]; };
    const T = {
      before(job, src, tricks) {
        const t = live(tricks), pic = job.held || (kept && kept.pic), K = job.full ? 'full:tricks:' : 'tricks:', f = {}, u = { src, fr: [job.w / Math.min(job.w, job.h), job.h / Math.min(job.w, job.h)] };
        if (t.long && S) { if (!job.full) feed(job, src); if (S.w) src = u.src = resolve(K + 'long', job.w, job.h, !job.full); }
        if (t.flash) { const F = tidy('flash', t.flash); f.flash = 1; Object.assign(u, nearMap(job, src, K), { fl: [F.power, F.reach, F.cool, 0], torch: F.torch ? 1 : 0 }); }
        if (t.double && pic) { const D = tidy('double', t.double); f.double = 1; Object.assign(u, { first: firstPic(job, pic, +D.turn, K), share: D.share, edge: D.edge, mode: { add: 0, mask: 1, swap: 2 }[D.mode] }); }
        if (t.leak) { const L = tidy('leak', t.leak); if (L.amount > 0) { f.leak = 1; Object.assign(u, { leak: leakPic(job, L), amt: L.amount * L.amount * 1.6 }); } }
        let ink = null; if (t.stamp) { const s = settle(t.stamp, job.look); if (s.stage === 'before' && firstOf(job.look) === 'tape' && s.era !== 'film80' && s.era !== 'film90' && s.era !== 'edge') ink = s; else if (s.stage === 'before') { f.stamp = s.era === 'film80' || s.era === 'film90' || s.era === 'edge' ? 'light' : 'ink'; Object.assign(u, stampU(s, job.w, job.h, job.full ? 'full0' : 'live0')); } }
        if (!Object.keys(f).length) return ink ? { ...src, ink } : src; const o = box(K + 'out', job.w, job.h); delete o.ink; g.draw(MIX(f), o, u); if (job.full) dropSheet('full0'); return ink ? { ...o, ink } : o;
      },
      after(job, image, tricks) {
        const t = live(tricks).stamp; if (!t) return image; const s = settle(t, job.look); if (s.stage !== 'after' || s.builtin) return image;
        const o = box((job.full ? 'full:' : '') + 'tricks:after', image.w, image.h); g.draw(AFTER, o, { src: image, ...stampU(s, image.w, image.h, job.full ? 'full1' : 'live1') }); if (job.full) dropSheet('full1'); return o;
      },
      // The recorder's letters over a picture, wherever that picture is on its way.
      write(image, s, full) { const o = box((full ? 'full:' : '') + 'tricks:ink', image.w, image.h), k = full ? 'full2' : 'live2'; g.draw(AFTER, o, { src: image, ...stampU(s, image.w, image.h, k) }); if (full) dropSheet(k); return o; },
      keep(pic) { // copied, so the caller may let go of its canvas
        const w = pic.videoWidth || pic.width, h = pic.videoHeight || pic.height, k = Math.min(1, Math.min(4096, g.maxSize) / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); T.drop(); kept = { pic: c, n: Math.random() };
      },
      drop() { if (kept) kept.pic.width = kept.pic.height = 1; kept = null; small = null; g.freeScratch('tricks:first'); }, get first() { return kept ? kept.pic : null; },
      open(l) { const L = tidy('long', l); freeLong(); S = { secs: L.secs, trails: L.mode === 'trails', gain: L.gain, show: L.show, last: null, spent: 0, n: 0, w: 0, h: 0, done: false }; }, feed, close() { if (!S) return; S.done = true; for (const k of ['was0', 'was1', 'mid0', 'mid1', 'spot', 'path']) g.freeScratch('tricks:long:' + k); },
      get progress() { return S ? (S.done ? 1 : cl(S.spent / S.secs, 0, 1)) : 0; }, get done() { return !!(S && S.done); }, get gathering() { return !!(S && !S.done); },
      result(w, h) { return S && S.w ? resolve('full:tricks:result', w || S.w, h || S.h, false) : null; },
      get seed() { return frameNo; }, advance() { frameNo = (Math.imul(frameNo, 1103515245) + 12345) & 0x3fffffff; },
      forget() { S = null; freeLong(); },
      // A change of look: gathered light and the first picture stay, only sheets drawn for the old look go.
      reset() { leakAt = ''; for (const k of Object.keys(sheets)) dropSheet(k); },
    };
    return T;
  };
  // A camcorder writes its letters between lens and tape. The tape engine does both in one go, so for a picture marked with letters
  // it is run in two: camera, letters, then the deck. Everything else passes straight through.
  const tape = IC.engines.tape; if (tape && !tape.lettered) {
    const make = tape.create; tape.lettered = true; tape.create = g => { const e = make(g), hand = IC.Tricks(g), render = e.render;
      return { ...e, render(job) { const ink = job.src && job.src.ink; if (!ink) return render(job);
        const cam = render({ ...job, signal: true, params: { ...job.params, tape: 0, luma: 460, bleed: 0, slip: 0, ghost: 0, composite: 0, jitter: 0, scan: 0 } });
        return e.deck(hand.write(cam, ink, job.full), { ...job, grow: !job.signal }); } }; };
  }
  Object.assign(IC.Tricks, {
    controls: { ...controls, stamp: stampControls }, defaults: () => ({ double: { on: false, ...defs('double') }, long: { on: false, ...defs('long') }, leak: { on: false, ...defs('leak') }, flash: { on: false, torch: false, ...defs('flash') }, stamp: { on: false, ...Object.fromEntries(stampControls.map(c => [c.key, c.def])) } }),
    // Only known settings, inside their limits, for saved data.
    clean(t) {
      const o = {}; for (const k in controls) o[k] = tidy(k, t && t[k]); const s = (t && t.stamp) || {}; o.stamp = { on: !!s.on }; for (const c of stampControls) o.stamp[c.key] = c.options ? (c.options.some(q => q[0] === s[c.key]) ? s[c.key] : c.def) : Math.round(num(s[c.key], c.def, c.min, c.max)); for (const k of ['when', 'since']) if (Number.isFinite(s[k])) o.stamp[k] = s[k]; return o;
    },
    active(t) { const o = live(t); return Object.keys(o).length ? o : null; },
  });
})();
