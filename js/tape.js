// Analog video cameras: lens -> CCD or tube -> camera electronics -> tape -> playback.
// Models the causes (light, charge, bandwidth, magnetics). Levels are tuned by eye and
// published format figures, not measured from any particular camera.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const R = (key, label, def, help, min = 0, max = 1, step = .01) => ({ key, label, min, max, step, def, help });
  const controls = [
    { key: 'sensor', label: 'Pickup', options: [[0, 'CCD chip'], [1, 'Camera tube'], [2, 'Black & white'], [3, 'Infrared night']], def: 0, help: 'What turns light into a signal' },
    { key: 'tape', label: 'Tape', options: [[0, 'None (live feed)'], [1, 'Standard play'], [2, 'Long play'], [3, 'Extended play'], [4, 'Digital tape']], def: 1, help: 'Slower tape holds more but is noisier, softer and shakier' },
    R('haze', 'Haze', .45, 'Light scattered in the lens, glowing around everything bright'),
    R('soft', 'Lens softness', .3, 'Blur over the whole picture'),
    R('corner', 'Soft corners', .5, 'Blur that grows toward the corners, as in small zoom lenses'),
    R('vig', 'Dark corners', .25, 'Light falling off toward the edges'),
    R('ca', 'Colour fringing', .3, 'Red and blue focused at slightly different sizes'),
    R('barrel', 'Wide lens', 0, 'Barrel distortion of a screw-on wide lens'),
    R('gain', 'Low-light gain', 9, 'How far the camera may turn itself up in the dark, in dB', 0, 24, 1),
    R('noise', 'Sensor noise', .4, 'Grain from the chip, stronger when gain is up', 0, 2),
    R('exposure', 'Exposure', 0, 'Iris offset in stops', -2, 2, .05),
    R('bloom', 'Bloom', .3, 'Overfull highlights spilling into their neighbours'),
    R('smear', 'Smear', .25, 'Vertical streak through bright lamps on a CCD'),
    R('lag', 'Tube lag', 0, 'Ghost trails left by the last frames'),
    R('halo', 'Dark halo', 0, 'Dark ring a tube draws around bright lights'),
    R('reg', 'Tube alignment', 0, 'Red, green and blue pictures not lined up'),
    R('spot', 'Night lamp', 0, 'Small lamp on the camera lighting only the middle'),
    R('wb', 'White balance', .16, 'Below zero cold, above zero warm', -1, 1),
    R('tint', 'Tint', .05, 'Below zero green, above zero magenta', -1, 1),
    R('awb', 'Auto balance', .3, 'Camera chasing neutral, with a slow drift'),
    R('sat', 'Colour', .9, 'Colour strength', 0, 1.8),
    R('hue', 'Colour phase', 0, 'Colour signal phase error, in degrees', -40, 40, 1),
    R('shadow', 'Shadow colour', .1, 'Black balance error: below zero green, above zero blue-violet', -1, 1),
    R('contrast', 'Contrast', .25, 'Steeper picture curve'),
    R('black', 'Black level', .02, 'Where black is cut off', -.08, .15, .005),
    R('knee', 'Highlight knee', .5, 'Low clips hard, high rolls off'),
    R('detail', 'Edge detail', .45, 'Camera sharpening with thin outlines', 0, 1.5),
    R('lines', 'Raster lines', 480, 'Lines across the short side of the picture', 96, 480, 8),
    R('luma', 'Sharpness limit', 260, 'How much fine detail the format can carry, in TV lines', 60, 460, 5),
    R('bleed', 'Colour bleed', .5, 'Colour is recorded far more coarsely than brightness'),
    R('slip', 'Colour slip', .3, 'Colour arriving late, to the right of its object'),
    R('composite', 'Composite cable', 0, 'Colour and brightness on one wire: rainbows and crawling dots'),
    R('ghost', 'Antenna ghost', 0, 'Faint delayed second picture'),
    R('tapenoise', 'Tape noise', .28, 'Streaky hiss along each line', 0, 1.5),
    R('dropouts', 'Dropouts', .1, 'Missing oxide: short white streaks, or broken blocks on digital tape'),
    R('jitter', 'Line wobble', .2, 'Uneven tape speed bending the lines'),
    R('headsw', 'Head switching', .12, 'Torn lines at the bottom of the picture'),
    R('tracking', 'Tracking error', 0, 'Head off its track: a noisy, torn band'),
    R('gens', 'Copies', 1, 'How many times the tape was copied', 1, 5, 1),
    R('interlace', 'Interlace', .8, 'Odd and even lines from different moments, combing on movement'),
    R('motion', 'Hand movement', 0, 'For photos only: sideways drift during the shot, in raster dots. Live movement is real', 0, 12, .5),
    R('scan', 'Scan lines', 0, 'Visible line structure on playback'),
    R('compress', 'Digital squeeze', .4, 'Block compression on digital tape'),
  ];
  const DEF = {}; for (const c of controls) DEF[c.key] = c.def;

  // Lens geometry and area sampling onto the raster, in linear light. Alpha: light beyond white.
  // An 8-bit picture has lost its real highlights, so near-white areas are assumed to be a few times brighter. Mostly judged by brightness, not by one strong colour, so sunlit skin does not light up.
  const LENS = `uniform sampler2D src;uniform vec2 asp,foot,mis;uniform float barrel,ca;uniform int n;
float lin(float c){return c<.04045?c/12.92:pow((c+.055)/1.055,2.4);}
vec2 warp(float s){vec2 d=(uv-.5)*asp;float r=dot(d,d);d*=(1.+barrel*r)/(1.+barrel)*(1.+s*(r-1.)*.5-abs(s)*.5);return d/asp+.5;}
void main(){vec2 a=warp(ca)+mis,b=warp(0.),c=warp(-ca)-mis.yx;vec3 s=vec3(0.);float k=1./float(n);
for(int y=0;y<n;y++)for(int x=0;x<n;x++){vec2 q=((vec2(x,y)+.5)*k-.5)*foot;s+=vec3(lin(texture(src,a+q).r),lin(texture(src,b+q).g),lin(texture(src,c+q).b));}
s*=k*k;float m=mix(max(s.r,max(s.g,s.b)),dot(s,vec3(.21,.72,.07)),.6),e=smoothstep(.74,1.,m);s*=1.+.6*e*e;o=vec4(s,e*e);}`;
  // The full guess feeds only the glow, bloom and smear; in the picture itself it would punch white dots into skin and teeth.
  const DOWN = 'uniform sampler2D t;uniform vec2 px;vec4 g(vec2 p){vec4 c=texture(t,p);c.rgb*=(1.+2.6*c.a)/(1.+.6*c.a);return c;}void main(){o=.25*(g(uv+px)+g(uv-px)+g(uv+vec2(px.x,-px.y))+g(uv+vec2(-px.x,px.y)));}';
  const BLUR = 'uniform sampler2D t;uniform vec2 d;uniform float sig;void main(){vec4 s=vec4(0.);float w=0.;for(int i=-10;i<=10;i++){float f=float(i),k=exp(-f*f/(2.*sig*sig));s+=k*texture(t,uv+f*d);w+=k;}o=s/w;}';
  // Charge leaking into the column registers while the picture is read out: one value per column.
  // Lamps are guessed as clipped spots in dim surroundings; a flat white sky should not smear.
  const COLUMN = `uniform sampler2D t,wide;void main(){vec3 s=vec3(0.);for(int i=0;i<320;i++){vec2 p=vec2(uv.x,(float(i)+.5)/320.);vec4 c=texture(t,p),w=texture(wide,p);float k=max(0.,1.-1.8*dot(w.rgb,vec3(.3,.6,.1)));s+=2.25*c.rgb*c.a*c.a*k*k*k;}o=vec4(s/320.,1.);}`;
  const METER = 'uniform sampler2D t,prev;uniform float k;void main(){vec3 s=vec3(0.);float w=0.;for(int y=0;y<12;y++)for(int x=0;x<12;x++){vec2 p=(vec2(x,y)+.5)/12.;float q=1.2-length(p-.5);s+=q*min(texture(t,p).rgb,1.);w+=q;}o=vec4(mix(texture(prev,vec2(.5)).rgb,s/w,k),1.);}';

  const PICKUP = IC.GLSL + `uniform sampler2D t,mid,wide,col,meter,prev;uniform vec2 asp,px;uniform vec3 wbg;
uniform float haze,soft,corner,vig,barrel,gain,noise,expo,bloom,smear,lag,halo,spot,awb,hist,motion;uniform int sensor,seed;
void main(){vec2 d=(uv-.5)*asp;float r2=dot(d,d),r=sqrt(r2);vec2 er=r>1e-4?d/r:vec2(1.,0.);
// Defocus disc, stretched along the circle toward the corners (field curvature and astigmatism).
float rad=soft*2.4+corner*8.5*pow(r,2.3);vec3 s=texture(t,uv).rgb;float w=1.;
for(int i=1;i<16;i++){float a=float(i)*2.39996,q=sqrt(float(i)/15.5)*rad;vec2 e=vec2(cos(a),sin(a))*q;e-=er*dot(e,er)*.45*r2;s+=texture(t,uv+e*px).rgb;w+=1.;}
vec3 c=s/w;vec4 m=texture(mid,uv),v=texture(wide,uv);
c=mix(c,m.rgb*.6+v.rgb*.4,haze*.62);
c*=1./pow(1.+vig*r2*.75,2.);if(barrel>.45)c*=1.-smoothstep(.86,1.02,r)*smoothstep(.45,.8,barrel);
c+=bloom*m.a*(m.rgb/(dot(m.rgb,vec3(.33))+.05))*.9;
c*=1.-halo*.75*clamp(v.a*5.-m.a*2.5,0.,.9)*(1.-smoothstep(.35,.8,dot(c,vec3(.33))));
if(motion>0.)for(int i=1;i<=40;i++){float f=float(i);vec4 q=texture(mid,uv+vec2(f,f*.17)*motion*.22*px)*.5+texture(t,uv+vec2(f,f*.17)*motion*.22*px)*.5;c=max(c,q.rgb*q.a*lag*exp(-f*.08)*(1.-f/41.)*.9);}
vec3 sm=texture(col,vec2(uv.x,.5)).rgb;c+=smear*1.6*sm/(1.+9.*dot(sm,vec3(.33)));
if(sensor==3){float ir=max(dot(c,vec3(.62,.5,-.12)),0.);c=vec3(ir);}else if(sensor==2)c=vec3(dot(c,vec3(.34,.56,.10)));
c*=mix(1.,2.3*exp(-r2*4.2)+.05,spot);
// Auto iris and gain: only partly corrects, like an average-reading meter.
vec3 avg=max(texture(meter,vec2(.5)).rgb,1e-4);float la=dot(avg,vec3(.3,.59,.11)),g=clamp(pow(.17/la,.62),.72,max(gain,.72));
if(sensor<2){vec3 z=clamp(la/avg,.6,1.7);c*=mix(vec3(1.),z/dot(z,vec3(.3,.59,.11)),awb*.55)*wbg;}
c*=g*expo;
if(hist>.5&&lag>0.){vec3 p=texture(prev,uv).rgb;float k=lag*mix(.82,.5,smoothstep(0.,.4,dot(p,vec3(.33))));c=mix(c,p,k);c=max(c,p*step(1.1,p)*(.45+.47*lag));}
vec3 n=gauss3(ivec2(gl_FragCoord.xy),seed);float amp=noise*.03*sqrt(max(g,1.));if(sensor>1)n=n.ggg;
c+=n*amp*sqrt(max(c,0.)+.016*max(g,1.));o=vec4(clamp(c,-.1,5.),1.);}`;

  // Camera electronics: picture curve, knee, outline circuit, then brightness and two colour signals.
  const CAMERA = `uniform sampler2D t,prev;uniform float inter,knee,black,contrast,detail,sat,hue,shadow,shift;uniform int parity,sensor;
vec3 crv(vec3 x){x=max(x,0.);x=mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
vec3 k=.78+.24*(1.-exp(-max(x-.78,0.)/.2));x=mix(min(x,1.),mix(x,k,step(.78,x)),knee);x=(x-black)/(1.-black);vec3 c=clamp(x,0.,1.);return mix(x,c*c*(3.-2.*c),contrast*.8);}
ivec2 sz;bool other;vec3 at(ivec2 p){p=clamp(p,ivec2(0),sz-1);if(!other||inter<=0.)return crv(texelFetch(t,p,0).rgb);
vec2 q=(vec2(p)+.5+vec2(shift,0.))/vec2(sz);return crv(mix(texelFetch(t,p,0).rgb,texture(prev,q).rgb,inter));}
const vec3 Y=vec3(.299,.587,.114);
void main(){sz=textureSize(t,0);ivec2 p=ivec2(gl_FragCoord.xy);other=((p.y+parity)&1)==1;vec3 c=at(p),u=at(p+ivec2(0,-1)),b=at(p+ivec2(0,1));
// Each field adds neighbouring rows of the chip together, which softens the picture vertically.
vec3 m=c*.6+(u+b)*.2;float y=dot(m,Y);
float h1=dot(at(p-ivec2(1,0))+at(p+ivec2(1,0)),Y)*.5,h2=dot(at(p-ivec2(3,0))+at(p+ivec2(3,0)),Y)*.5,v2=dot(at(p-ivec2(0,2))+at(p+ivec2(0,2)),Y)*.5;
float d=(y-h1)*.5+(y-h2)*.65+(y-v2)*.6;d=sign(d)*max(abs(d)-.012,0.);d=d/(1.+abs(d)*3.2);y+=detail*d;
vec2 uvw=vec2(.492*(m.b-dot(m,Y)),.877*(m.r-dot(m,Y)));float cs=cos(hue),sn=sin(hue);uvw=mat2(cs,sn,-sn,cs)*uvw*sat;
// A camera drops colour in near-black and in clipped highlights, where it would be only noise.
uvw*=smoothstep(.0,.12,y)*(1.-.75*smoothstep(.9,1.06,y));float q=1.-clamp(y,0.,1.);uvw+=shadow*q*q*smoothstep(-.02,.2,y)*vec2(.035,.012*sign(shadow));
if(sensor==2)uvw=vec2(0.);if(sensor==3)uvw=max(y,0.)*vec2(-.17,-.33)*(1.-.7*smoothstep(.72,1.05,y));
o=vec4(clamp(y,-.08,1.12),uvw,1.);}`;

  // One recording and playback. ky: luma response along the line, kc: colour response.
  // Colour is demodulated from the same wire when composite is up, so fine luma really turns into rainbows.
  const TAPE = IC.GLSL + `uniform sampler2D t;uniform float ky[25],kc[25];uniform float comp,ghost,slip,noise,cnoise,drop,jit,head,track,trackY,scale,time;uniform int seed,frame;
float g1(float x,int l,int s){float f=floor(x),k=x-f;k=k*k*(3.-2.*k);return mix(rand3(ivec2(int(f)+4096,l),s).x,rand3(ivec2(int(f)+4097,l),s).x,k)*2.-1.;}
void main(){vec2 sz=vec2(textureSize(t,0));ivec2 p=ivec2(gl_FragCoord.xy);int L=p.y;float ln=float(L),x=gl_FragCoord.x;vec3 rl=rand3(ivec2(L,77),seed);
// Time-base error: slow drift, flutter and a little per-line shake, worst at the top where the servo settles.
float dx=jit*scale*(1.7*g1(ln/70.+time*1.3,3,11)+.9*g1(ln/11.,5,seed)+.9*(rl.x-.5)+jit*9.*exp(-ln/(9.*scale)));
float fromB=(sz.y-ln)/(9.*scale*(.4+head)),hs=head>0.?1.-smoothstep(.75,1.,fromB):0.;dx+=hs*scale*(9.+34.*(1.-fromB)*(.6+.4*rl.y)+4.*g1(ln/2.,9,seed));
float td=abs(ln/sz.y-trackY)*(1.+.5*g1(ln/3.,8,seed)),tb=track*(1.-smoothstep(.03+.05*track,.05+.1*track,td));dx+=tb*scale*(26.*(ln/sz.y-trackY)/.1+5.*(rl.z-.5));
vec2 base=vec2(x+dx,ln+.5);float yo=0.;vec2 c=vec2(0.);float wc=1.8849556;// 0.3 cycles per raster dot, near 3.58 MHz on a 640-dot line
float ph=float((L+frame)&1)*3.14159265;
for(int i=-12;i<=12;i++){float f=float(i);vec3 a=texture(t,(base+vec2(f,0.))/sz).rgb;
float th=wc*(x+f)+ph;vec2 cr=vec2(sin(th),cos(th));float s=a.x+comp*dot(a.yz,cr)*(1.-.3*comp);yo+=ky[i+12]*s;
vec2 q=texture(t,(base+vec2(f-slip,-1.))/sz).yz;c+=kc[i+12]*mix(q,2.*a.x*cr+a.yz,comp*vec2(.55));}
if(ghost>0.)yo+=ghost*.3*(texture(t,(base-vec2(17.*scale,0.))/sz).x-.35);
// Heads read along the line, so hiss is stretched along it and unrelated from one line to the next.
float X=x/scale;float n=.62*g1(X/1.9,L,seed+1)+.5*g1(X/6.,L,seed+2)+.3*g1(X/34.,L,seed+3)+.08*(rl.y*2.-1.);
float bad=max(tb,hs*.8);yo+=n*(noise*.085*(1.15-.5*clamp(yo,0.,1.))+bad*.25);
int L2=L/2;c+=cnoise*.05*vec2(g1(X/15.,L2,seed+4)+.6*g1(X/60.,L2,seed+5),g1(X/15.,L2,seed+6)+.6*g1(X/60.,L2,seed+7));c*=1.-.8*bad;
yo+=bad*.5*step(.62,g1(X/5.,L,seed+8)+.25*bad);
vec3 dr=rand3(ivec2(L/2,5),seed+9),d2=rand3(ivec2(L/2,6),seed+9);float len=(4.+90.*d2.x*d2.x)*scale,at=dr.y*sz.x,q=x-at;
if(dr.x<drop*drop*.09+bad*.1&&q>0.&&q<len){float k=(1.-q/len)*(.55+.45*d2.z);yo=mix(yo,d2.y<.78?1.02:.04,k);c*=1.-k;}
o=vec4(clamp(yo,-.1,1.15),c,1.);}`;

  // 8x8 cosine blocks as on early digital tape. Colour should use wider blocks; here it shares the 8x8 grid.
  const DCT = IC.GLSL + `uniform sampler2D t;uniform int mode,seed;uniform float q,drop;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),ax=(mode&1)==0?ivec2(1,0):ivec2(0,1);int k=(mode&1)==0?p.x&7:p.y&7;ivec2 b=p-ax*k;vec3 s=vec3(0.);
if(mode<2){for(int i=0;i<8;i++)s+=texelFetch(t,b+ax*i,0).rgb*cos(float((2*i+1)*k)*.19634954);s*=k==0?.35355339:.5;
if(mode==1){ivec2 f=p&7;float w=float(f.x+f.y);vec3 z=q*vec3(.05,.1,.1)*(1.+w*.42);if(w>0.)s=floor(s/z+.5)*z;
vec3 r=rand3(ivec2(p.x>>5,p.y>>3),seed);float rw=rand3(ivec2(p.y>>4,9),seed).x;if(r.x<drop*drop*(.012+.6*step(.9,rw))){s*=w>0.?0.:1.;if(w==0.)s.yz*=.4;}}}
else for(int i=0;i<8;i++)s+=texelFetch(t,b+ax*i,0).rgb*cos(float((2*k+1)*i)*.19634954)*(i==0?.35355339:.5);
o=vec4(s,1.);}`;

  // Playback: smooth scan conversion (Catmull-Rom) and back to red, green, blue.
  const PLAY = IC.GLSL + `uniform sampler2D t;uniform float scan,cell;uniform int seed;
void main(){vec2 sz=vec2(textureSize(t,0)),p=uv*sz-.5,f=fract(p);p=floor(p)+.5;
if(cell>0.)f=mix(f,smoothstep(.2,.8,f),cell);
vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),e=b+c,q=c/e;vec3 s=vec3(0.);
vec2 P[3]=vec2[3](p-1.,p+q,p+2.),W[3]=vec2[3](a,e,d);
for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=texture(t,vec2(P[x].x,P[y].y)/sz).rgb*W[x].x*W[y].y;
float l=s.x*(1.-scan*.42*(.5+.5*cos(6.2831853*uv.y*sz.y))*(1.-.45*s.x));
vec3 r=vec3(l+1.14*s.z,l-.395*s.y-.581*s.z,l+2.032*s.y);r+=(rand3(ivec2(gl_FragCoord.xy),seed)-.5)/255.;o=vec4(clamp(r,0.,1.),1.);}`;

  // Line responses, 25 taps. f: cutoff in cycles per dot.
  function lumaKernel(f, ring) { const k = []; let s = 0; for (let i = -12; i <= 12; i++) { const a = 2 * f * i, v = (i ? Math.sin(Math.PI * a) / (Math.PI * a) : 1) * (.5 + .5 * Math.cos(Math.PI * i / 13)) ** (2.2 - 1.4 * ring); k.push(v); s += v; } return new Float32Array(k.map(v => v / s)); }
  function chromaKernel(sig) { const k = []; let s = 0; for (let i = -12; i <= 12; i++) { const z = i / (i < 0 ? sig * 1.25 : sig * .85), v = Math.exp(-.5 * z * z); k.push(v); s += v; } return new Float32Array(k.map(v => v / s)); }
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));

  function create(g) {
    // Live memory between frames: the last pickup image and the meter. Photos never touch it.
    let flip = 0, have = false, size = '';
    function render(job) {
      const p = { ...DEF, ...job.params }, full = job.full, K = full ? 'full:tape:' : 'tape:', seed = job.seed & 0x3fffffff, sc = (k, w, h, f = true) => g.scratch(K + k, w, h, { float: f });
      for (const c of controls) p[c.key] = Number.isFinite(+p[c.key]) ? +p[c.key] : c.def;
      // Real sets have 480 lines down a 4:3 picture. Here 480 always spans the SHORT side: upright pictures get
      // about 640 lines. That keeps detail the same size on the subject whichever way the phone is held;
      // 480 lines down an upright picture would make every dot a third bigger. Lines always run horizontally.
      const short = Math.min(job.w, job.h), lines = cl(p.lines, 96, 480), scale = lines / 480;
      const w = Math.max(16, Math.round(job.w * lines / short / 8) * 8), h = Math.max(16, Math.round(job.h * lines / short / 8) * 8);
      const diag = Math.hypot(w, h), asp = [2 * w / diag, 2 * h / diag], dig = p.tape === 4, speed = [0, 1, 1.45, 2, 0][p.tape] ?? 1;
      if (!full && size !== w + 'x' + h) { size = w + 'x' + h; have = false; }
      const hist = !full && have;

      const L = sc('lens', w, h), ratio = job.src.w / w;
      g.draw(LENS, L, { src: job.src, asp, foot: [1 / w, 1 / h], mis: [p.reg * 2.6 / w * scale, p.reg * 1.5 / h * scale], barrel: p.barrel * .9, ca: p.ca * .009, n: cl(Math.ceil(ratio * .9), 2, full ? 5 : 2) });
      const mw = Math.ceil(w / 4), mh = Math.ceil(h / 4), a = sc('m0', mw, mh), b = sc('m1', mw, mh), sig = Math.max(1, 3.4 * scale);
      g.draw(DOWN, a, { t: L, px: [1 / w, 1 / h] });
      g.draw(BLUR, b, { t: a, d: [1 / mw, 0], sig }); g.draw(BLUR, a, { t: b, d: [0, 1 / mh], sig });
      const ww = Math.ceil(w / 16 / scale), wh = Math.ceil(h / 16 / scale), c = sc('w0', ww, wh), d = sc('w1', ww, wh);
      g.draw(BLUR, d, { t: a, d: [1 / ww, 0], sig: 3.6 }); g.draw(BLUR, c, { t: d, d: [0, 1 / wh], sig: 3.6 });
      const col = sc('col', w, 1); if (p.smear > 0) g.draw(COLUMN, col, { t: L, wide: c });
      const met = sc('met' + (full ? 0 : flip), 1, 1), metP = sc('met' + (full ? 1 : 1 - flip), 1, 1);
      g.draw(METER, met, { t: c, prev: metP, k: hist ? .07 : 1 });

      // Balance wanders slowly when the camera sets it by itself.
      const T = full ? seed % 1000 : job.time, wb = p.wb + p.awb * .07 * Math.sin(T * .31) , ti = p.tint + p.awb * .05 * Math.sin(T * .19 + 2);
      let wbg = [Math.exp(.34 * wb + .08 * ti), Math.exp(-.02 * wb - .14 * ti), Math.exp(-.5 * wb + .08 * ti)]; const wl = .3 * wbg[0] + .59 * wbg[1] + .11 * wbg[2]; wbg = wbg.map(v => v / wl);
      const cur = sc('ccd' + (full ? 0 : flip), w, h), prev = full ? cur : sc('ccd' + (1 - flip), w, h);
      g.draw(PICKUP, cur, { t: L, mid: a, wide: c, col, meter: met, prev: full ? L : prev, asp, px: [scale / w, scale / h], wbg, haze: p.haze, soft: p.soft, corner: p.corner, vig: p.vig, barrel: p.barrel, gain: 10 ** (p.gain / 20), noise: p.noise, expo: 2 ** p.exposure, bloom: p.bloom, smear: p.smear, lag: p.lag, halo: p.halo, spot: p.spot, awb: p.awb, hist: hist ? 1 : 0, motion: full && p.lag > 0 ? p.motion : 0, sensor: p.sensor, seed });

      let x = sc('y0', w, h), y = sc('y1', w, h);
      g.draw(CAMERA, x, { t: cur, prev: hist ? prev : cur, inter: hist || (full && p.motion > 0) ? p.interlace : 0, shift: full ? p.motion * scale : 0, parity: job.frame & 1, knee: p.knee, black: p.black, contrast: p.contrast, detail: p.detail, sat: p.sat, hue: p.hue * Math.PI / 180, shadow: p.shadow, sensor: p.sensor });

      // Each copy is another full trip through heads, tape and cable, so losses add up by themselves.
      const gens = dig || !p.tape ? 1 : cl(Math.round(p.gens), 1, 5), luma = p.luma * [1, 1, .93, .85, 1][p.tape] / scale;
      const ky = lumaKernel(cl(luma / 960, .04, .49), p.detail > .6 ? .7 : .4), kc = chromaKernel(Math.max(.6, (dig ? 1.4 + p.bleed : 1.2 + 5.2 * p.bleed) * Math.max(scale, .4)));
      const F = full ? seed & 1 : job.frame, tr = full ? .2 + .6 * ((seed * .618034) % 1) : (job.time * .045 + .3) % 1.2 - .1;
      for (let i = 0; i < gens; i++) {
        g.draw(TAPE, y, { t: x, ky, kc, comp: p.composite, ghost: i ? 0 : p.ghost, slip: p.slip * 4 * scale, noise: p.tapenoise * speed, cnoise: p.tapenoise * speed * (p.sensor > 1 ? .25 : 1) * (p.sat > 0 ? 1 : 0), drop: dig ? 0 : p.dropouts * Math.sqrt(speed), jit: p.jitter * speed, head: speed ? p.headsw : 0, track: i || !speed ? 0 : p.tracking, trackY: tr, scale, time: T, seed: (seed + i * 7331) & 0x3fffffff, frame: F });
        [x, y] = [y, x];
      }
      if (dig && p.compress > 0) for (let i = 0; i < 4; i++) { g.draw(DCT, y, { t: x, mode: i, q: p.compress, drop: p.dropouts, seed }); [x, y] = [y, x]; }

      const os = full ? 1440 : cl(short * 1.5, 720, 960), k = os / Math.min(w, h), out = sc('out', w * k, h * k, false);
      g.draw(PLAY, out, { t: x, scan: p.scan, cell: cl((.5 - scale) * 2.2, 0, .85), seed });
      if (!full) { flip = 1 - flip; have = true; }
      return out;
    }
    return { render, reset() { have = false; } };
  }
  IC.engines.tape = { controls, create };

  const look = (id, name, blurb, params, aspect) => IC.looks.push({ id: 'tape-' + id, family: 'tape', name, blurb, params, ...(aspect ? { aspect } : {}) });
  look('home-video', 'Home Video', 'Soft, warm small-tape camcorder on a sunny weekend.', { haze: .6, soft: .42, corner: .75, bloom: .4, wb: .22, tint: .1, sat: .92, luma: 250, contrast: .3, black: .03 });
  look('soft-480', 'Soft 480', 'Tiny zoom lens and 480 lines: milky glow, melted corners, gentle colour.', { haze: .82, soft: .62, corner: 1, vig: .38, ca: .45, bloom: .55, smear: .15, exposure: .12, wb: .06, tint: .14, awb: .2, sat: .86, contrast: .42, black: .045, detail: .6, luma: 240, bleed: .55, shadow: .3, tapenoise: .2, dropouts: 0, jitter: .12, headsw: 0 });
  look('golden-haze', 'Golden Haze', 'Late sun through a cheap zoom, everything glowing.', { haze: .85, soft: .5, corner: .8, wb: .5, awb: 0, bloom: .6, exposure: .22, sat: 1.12, contrast: .45, black: .05, detail: .35, luma: 250, shadow: .25, smear: .15, headsw: 0 });
  look('living-room', 'Living Room', 'Lamp-lit evening with the camera set for daylight.', { wb: .72, awb: 0, tint: .05, haze: .55, soft: .35, corner: .55, gain: 15, noise: .75, sat: .95, bleed: .65, luma: 240, shadow: .1, contrast: .2, vig: .4, headsw: 0 });
  look('birthday-92', 'Birthday Party', 'Bright indoor tape with thick outlines and bleeding colour.', { wb: .3, haze: .4, detail: .85, sat: 1.2, bleed: .8, slip: .6, luma: 240, gain: 12, noise: .55, knee: .2, tapenoise: .4, tape: 2, headsw: .15 });
  look('winter-window', 'Winter Window', 'Cool overcast light, pale colour and a gentle glow.', { wb: -.32, awb: .1, tint: .06, haze: .65, soft: .4, corner: .55, sat: .68, contrast: .1, exposure: .15, detail: .3, shadow: .35, luma: 250, headsw: 0, tapenoise: .22 });
  look('wedding', 'Wedding Video', 'Diffusion glass on the lens and lifted, creamy light.', { haze: 1, soft: .4, corner: .55, bloom: .6, exposure: .42, wb: .22, tint: .12, awb: .1, sat: .82, contrast: .3, black: .05, detail: .3, luma: 330, bleed: .4, tapenoise: .16, dropouts: 0, jitter: .08, headsw: 0, vig: .08, smear: .3 }, '4:3');
  look('beach-holiday', 'Beach Holiday', 'Hard sun, clipped whites and strong blues.', { exposure: .5, knee: 0, sat: 1.45, wb: .02, awb: .1, tint: -.05, haze: .18, soft: .15, corner: .4, vig: .08, detail: .9, contrast: .6, luma: 300, bloom: .45, ca: .5, headsw: 0, shadow: -.1 });
  look('better-tape', 'Good Tape', 'The expensive camcorder: 400 lines, clean colour, still soft at the edges.', { luma: 400, bleed: .3, slip: .1, haze: .35, soft: .15, corner: .35, detail: .4, tapenoise: .14, dropouts: 0, jitter: .06, headsw: 0, noise: .3, sat: 1, contrast: .3, knee: .7 });
  look('night-street', 'Night Street', 'Gain wide open under street lamps, streaks and all.', { gain: 20, noise: 1.2, exposure: -.6, smear: .8, bloom: .8, haze: .65, soft: .35, corner: .6, vig: .5, wb: -.12, tint: .12, awb: 0, sat: 1.1, black: .05, contrast: .5, luma: 240, bleed: .7, shadow: .7, tapenoise: .38, headsw: .12 });
  look('nightshot', 'Infrared Night', 'Green infrared picture lit by a small lamp on the camera.', { sensor: 3, spot: .8, gain: 22, noise: 1.3, haze: .55, soft: .4, corner: .6, bloom: .6, smear: .3, contrast: .35, detail: .5, luma: 270, black: .03, tapenoise: .3, headsw: 0 });
  look('skate', 'Skate Tape', 'Screw-on fisheye with black corners and punchy colour.', { barrel: .85, corner: .75, soft: .15, ca: .8, vig: .2, haze: .3, detail: .75, sat: 1.15, contrast: .45, luma: 380, bleed: .4, tapenoise: .18, noise: .35, wb: -.05, tint: -.1, headsw: 0, smear: .45, motion: 1 }, '4:3');
  look('mini-digital', 'Early Digital Tape', 'Turn-of-the-century digital camcorder: crisp outlines, small blocks, thin colour.', { tape: 4, luma: 440, bleed: .5, slip: 0, detail: 1.25, haze: .16, soft: .1, corner: .3, tapenoise: 0, jitter: 0, headsw: 0, dropouts: 0, compress: .55, noise: .45, sat: .78, wb: -.16, tint: -.06, awb: .1, knee: .1, contrast: .42, smear: .5 });
  look('digital-dusk', 'Digital Dusk', 'Early digital tape in fading light, blue and noisy.', { tape: 4, luma: 420, bleed: .7, slip: 0, detail: .7, haze: .55, soft: .35, corner: .5, tapenoise: 0, jitter: 0, headsw: 0, dropouts: 0, compress: .6, gain: 18, noise: 1, wb: -.3, awb: .1, sat: .85, shadow: .5, smear: .6, bloom: .5, contrast: .3 });
  look('digital-dropout', 'Dirty Digital Tape', 'Clogged heads on digital tape, blocks falling out.', { tape: 4, luma: 440, slip: 0, detail: .8, haze: .3, tapenoise: 0, jitter: 0, headsw: 0, dropouts: .95, compress: .85, sat: 1.05, contrast: .3 });
  look('long-play', 'Six Hour Tape', 'Slowest tape speed, recorded over many times.', { tape: 3, luma: 230, tapenoise: .42, bleed: .8, slip: .6, jitter: .45, dropouts: .3, headsw: .3, sat: .85, haze: .4, wb: .12, detail: .6 });
  look('copy-of-copy', 'Copy of a Copy', 'Four trips through home recorders: smeared, ringing, drifting.', { gens: 4, luma: 240, bleed: .75, slip: .55, tapenoise: .38, jitter: .4, dropouts: .3, headsw: .3, detail: .75, sat: 1.05, contrast: .45, composite: .25, haze: .4, wb: .05 });
  look('bad-tracking', 'Bad Tracking', 'Worn rental tape with a torn noise band.', { tracking: .7, jitter: .6, dropouts: .6, tapenoise: .5, headsw: .55, gens: 2, bleed: .8, slip: .5, luma: 235, sat: 1.1, detail: .7 });
  look('attic-tape', 'Attic Tape', 'Decades in a box: weak colour, wobble and flakes of oxide.', { sat: .5, hue: 9, wb: .25, tint: .1, dropouts: .8, jitter: .5, tapenoise: .48, haze: .55, soft: .45, black: -.01, contrast: .08, headsw: .3, luma: 220, bleed: .85, gens: 2 });
  look('broadcast-tube', 'Studio Tube 1979', 'Three-tube studio camera: velvet tones, trails and dark rings round lights.', { sensor: 1, lag: .5, halo: .55, reg: .4, smear: 0, bloom: .7, haze: .5, soft: .3, corner: .4, knee: .8, wb: .18, sat: 1.05, hue: -4, contrast: .3, luma: 330, tape: 1, tapenoise: .18, composite: .65, bleed: .3, slip: .1, detail: .7, jitter: .05, dropouts: 0, headsw: 0, interlace: .4, motion: 2, noise: .5 }, '4:3');
  look('portable-tube', 'Shoulder Tube 1982', 'Early colour home camera: muddy greens, comet tails, slow picture.', { sensor: 1, lag: .8, halo: .5, reg: .3, smear: 0, bloom: .8, haze: .7, soft: .55, corner: .7, wb: .3, tint: -.25, awb: 0, sat: .72, hue: 6, contrast: .2, shadow: -.4, luma: 230, bleed: .75, slip: .5, tapenoise: .38, noise: .8, detail: .4, jitter: .25, vig: .45, interlace: .4, motion: 3 });
  look('stage-tube', 'Stage Lights', 'Concert on a tube camera, lamps burning trails across the dark.', { sensor: 1, lag: .95, halo: .85, reg: .5, smear: 0, bloom: 1, haze: .6, soft: .35, corner: .5, contrast: .6, black: .06, sat: 1.35, wb: .15, gain: 12, noise: .7, luma: 280, composite: .4, bleed: .55, motion: 8, interlace: 0, headsw: 0, tapenoise: .25 });
  look('antenna', 'Antenna Night', 'Off-air picture with ghosts, rainbows and crawling dots.', { tape: 0, ghost: .6, composite: 1, luma: 380, bleed: .35, slip: .2, tapenoise: .0, noise: .9, detail: .8, sat: 1.15, hue: -8, headsw: 0, dropouts: 0, jitter: .15, scan: .4, haze: .4 }, '4:3');
  look('security', 'Security Camera', 'Black and white shop camera on a worn time-lapse tape.', { sensor: 2, tape: 3, sat: 0, luma: 240, barrel: .4, corner: .7, soft: .4, haze: .4, detail: .85, gain: 18, noise: .8, contrast: .4, tapenoise: .4, jitter: .3, dropouts: .3, headsw: .2, smear: .7, bloom: .5, vig: .4, interlace: 0 }, '4:3');
  look('security-colour', 'Parking Lot', 'Cheap colour security camera, sickly balance and heavy wear.', { tape: 3, luma: 220, barrel: .4, corner: .75, soft: .5, haze: .5, wb: .1, tint: -.4, awb: 0, sat: .6, gain: 18, noise: 1, detail: .9, tapenoise: .42, jitter: .3, bleed: .9, smear: .6, gens: 2, shadow: -.4, vig: .4, headsw: .2, interlace: 0 }, '4:3');
  look('toy-mono', 'Toy Camcorder', 'Tiny black and white picture squeezed onto a music cassette.', { sensor: 2, sat: 0, lines: 120, luma: 88, detail: 1.2, contrast: .75, haze: .5, soft: .2, corner: .3, noise: .9, tapenoise: .45, jitter: .5, dropouts: .3, lag: .55, headsw: 0, interlace: 0, smear: .2, gain: 12, black: .05, bloom: .5, vig: .35, bleed: .3 }, '4:3');
  look('bw-tube', 'Moon Room', 'Old black and white tube: glowing whites, inky rings, long ghosts.', { sensor: 1, sat: 0, lag: .9, halo: .8, smear: 0, bloom: .9, haze: .85, soft: .6, corner: .75, contrast: .55, black: .05, vig: .6, luma: 220, tapenoise: .35, noise: .9, detail: .5, tape: 0, scan: .35, jitter: .15, headsw: 0, motion: 5, interlace: 0, knee: .3, shadow: 0 });
})();
