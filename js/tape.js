// Analog video: lens -> CCD or tube -> camera electronics -> waveform -> FM carrier on tape -> playback -> TV.
// From the camera socket on, this works on the signal itself, sampled along each line at four times the colour
// carrier (14.318 MHz). Noise, tearing and streaks come from the simulated carrier failing, not from overlays.
// Carrier and colour frequencies are published format figures; noise, wear and levels are tuned by eye.
// Nothing here was measured from a particular machine.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const R = (key, label, def, help, min = 0, max = 1, step = .01) => ({ key, label, min, max, step, def, help });
  // Published: sync tip and peak white carriers, colour-under frequency (MHz, kHz), emphasis time constant and ratio
  // (VHS family 1.3 us and 14 dB, 8 mm 11.6 dB, broadcast 0.6/0.24 us). Reel-to-reel carriers follow what open tape
  // decoders use. Tuned: lines, clip, lo, hi (edges of the replay band in MHz), noise, wobble, colour (bandwidth against VHS).
  const F = (key, label, sync, white, under, lines, tau, ratio, clip, lo, hi, noise, wobble, colour, more = {}) => ({ key, label, sync, white, under, lines, tau, ratio, clip, lo, hi, noise, wobble, colour, ...more });
  const formats = [
    F('vhs', 'VHS', 3.4, 4.4, 629.371, 240, 1.3, 5, 1.6, .8, 6.4, 1, 1, 1),
    F('vhsc', 'VHS-C compact', 3.4, 4.4, 629.371, 235, 1.3, 5, 1.6, .85, 6.2, 1.15, 1.35, 1),
    F('svhs', 'S-VHS', 5.4, 7, 629.371, 400, 1.3, 5, 2.1, 1.1, 9.6, .8, .7, 1),
    F('video8', 'Video8', 4.2, 5.4, 743.444, 250, 1.3, 3.8, 1.8, 1.1, 7.4, 1.05, .9, .95),
    F('hi8', 'Hi8', 5.7, 7.7, 743.444, 400, .47, 3.8, 2.2, 1.3,  10.3, .7, .8, .9),
    F('beta', 'Betamax', 3.6, 4.8, 688.374, 250, 1.3, 4.2, 1.7, .9, 6.6, .85, .8, .95),
    F('umatic', '3/4 inch cassette', 3.8, 5.4, 688.374, 265, .6, 3.5, 1.7, 1, 7.4, .7, .6, .85),
    F('typec', '1 inch broadcast', 7.06, 10, 0, 440, .6, 2.5, 1.5, 2.4, 13.6, .3, .15, .5, { direct: 1 }),
    F('quad', '2 inch studio', 7.06, 10, 0, 420, .6, 2.5, 1.5, 2.4, 13.6, .55, .25, .5, { direct: 1, seg: 16 }),
    F('reel', 'Half-inch reel (B&W)', 3.8, 5.6, 0, 235, .52, 3.2, 1.6, 1.3, 7, 1.5, 1.8, 1, { mono: 1 }),
  ];
  const G = (group, list) => list.map(c => ({ group, ...c }));
  const controls = [
    ...G('Camera', [
      { key: 'sensor', label: 'Pickup', options: [[0, 'CCD chip'], [1, 'Camera tube'], [2, 'Black & white'], [3, 'Infrared night']], def: 0, help: 'What turns light into a signal' },
      R('lines', 'Raster lines', 480, 'Lines across the short side of the picture', 96, 480, 8),
      R('interlace', 'Interlace', .8, 'Odd and even lines from different moments, combing on movement'),
      R('motion', 'Hand movement', 0, 'For photos only: sideways drift during the shot, in raster dots. Live movement is real', 0, 12, .5),
    ]),
    ...G('Lens', [
      R('haze', 'Haze', .45, 'Light scattered in the lens, glowing around everything bright'),
      R('soft', 'Lens softness', .3, 'Blur over the whole picture'),
      R('corner', 'Soft corners', .5, 'Blur that grows toward the corners, as in small zoom lenses'),
      R('vig', 'Dark corners', .25, 'Light falling off toward the edges'),
      R('ca', 'Colour fringing', .3, 'Red and blue focused at slightly different sizes'),
      R('barrel', 'Wide lens', 0, 'Barrel distortion of a screw-on wide lens'),
      R('spot', 'Night lamp', 0, 'Small lamp on the camera lighting only the middle'),
      R('glare', 'Glass glare', 0, 'Light bouncing between the lens and the glass of the tube: a pale veil, a soft ring and a faint upside-down ghost of lamps'),
    ]),
    ...G('Light', [
      R('exposure', 'Exposure', 0, 'Iris offset in stops', -2, 2, .05),
      R('gain', 'Low-light gain', 9, 'How far the camera may turn itself up in the dark, in dB', 0, 24, 1),
      R('noise', 'Sensor noise', .4, 'Grain from the chip, stronger when gain is up', 0, 2),
      R('bloom', 'Bloom', .3, 'Overfull highlights spilling into their neighbours'),
      R('smear', 'Smear', .25, 'Vertical streak through bright lamps on a CCD'),
      R('lag', 'Tube lag', 0, 'Ghost trails left by the last frames'),
      R('halo', 'Dark halo', 0, 'Dark ring a tube draws around bright lights'),
      R('reg', 'Tube alignment', 0, 'Red, green and blue pictures not lined up'),
    ]),
    ...G('Three tubes', [
      R('red', 'Red tube reach', 0, 'Early tubes hardly saw deep red: reds go dull and maroon, oranges and skin turn olive'),
      R('btube', 'Blue tube level', 0, 'A tired blue tube turns everything yellow until a light is strong enough to fill it', -1, 1),
      R('bcurve', 'Blue tube curve', 0, 'Blue answering light on its own curve: above zero the middle tones go yellow, below zero blue', -1, 1),
      R('gcurve', 'Green tube curve', 0, 'Above zero the middle tones go magenta, below zero green', -1, 1),
      R('bblack', 'Blue tube black', 0, 'Dark level of the blue tube: above zero blue shadows, below zero yellow', -1, 1),
      R('gblack', 'Green tube black', 0, 'Dark level of the green tube: above zero green shadows, below zero purple', -1, 1),
      R('gclip', 'Green tube limit', 0, 'Green runs out before red and blue, so bright skies and whites turn pink and lilac'),
      R('breg', 'Blue tube shift', 0, 'The blue picture sits too far right and low: blue on one side of lamps, yellow on the other'),
    ]),
    ...G('Colour', [
      R('wb', 'White balance', .16, 'Below zero cold, above zero warm', -1, 1),
      R('tint', 'Tint', .05, 'Below zero green, above zero magenta', -1, 1),
      R('awb', 'Auto balance', .3, 'Camera chasing neutral, with a slow drift'),
      R('sat', 'Colour', .9, 'Colour strength', 0, 1.8),
      R('hue', 'Colour phase', 0, 'Colour signal phase error, in degrees', -40, 40, 1),
      R('shadow', 'Shadow colour', .1, 'Black balance error: below zero green, above zero blue-violet', -1, 1),
    ]),
    ...G('Picture', [
      R('contrast', 'Contrast', .25, 'Steeper picture curve'),
      R('black', 'Black level', .02, 'Where black is cut off', -.08, .15, .005),
      R('knee', 'Highlight knee', .5, 'Low clips hard, high rolls off'),
      R('detail', 'Edge detail', .45, 'Camera sharpening with thin outlines', 0, 1.5),
      R('outline', 'Outline width', 1, 'How far the outlines of Edge detail reach, in raster dots', 1, 4, 1),
      R('lift', 'Raised blacks', 0, 'Black recorded too high, so shadows are grey instead of black'),
    ]),
    ...G('Tape', [
      { key: 'format', label: 'Tape format', options: formats.map(f => [f.key, f.label]), def: 'vhs', help: 'Sets the real carrier frequencies, and with them the detail, grain and colour of the tape' },
      { key: 'tape', label: 'Tape', options: [[0, 'None (live feed)'], [1, 'Standard play'], [2, 'Long play'], [3, 'Extended play'], [4, 'Digital tape']], def: 1, help: 'Slower tape holds more but is noisier, softer and shakier' },
      R('luma', 'Sharpness limit', 260, 'How much fine detail the format can carry, in TV lines', 60, 460, 5),
      R('bleed', 'Colour bleed', .5, 'Colour is recorded far more coarsely than brightness'),
      R('slip', 'Colour slip', .3, 'Colour arriving late, to the right of its object'),
      R('tapenoise', 'Tape noise', .28, 'Streaky hiss along each line', 0, 1.5),
      R('gens', 'Copies', 1, 'How many times the tape was copied', 1, 5, 1),
      R('compress', 'Digital squeeze', .4, 'Block compression on digital tape'),
    ]),
    ...G('Tape damage', [
      R('rf', 'Weak signal', 0, 'Less signal off the tape: hiss first, then sparkles, then torn whites'),
      R('dropouts', 'Dropouts', .1, 'Missing oxide: short white streaks, or broken blocks on digital tape'),
      R('crease', 'Crease', 0, 'A fold in the tape lifts it off the head: a slanted noisy scar that drifts through'),
      R('blank', 'Blank tape', 0, 'How much of the picture falls on tape that was never recorded'),
      R('hot', 'Recorded too loud', 0, 'Pushes the carrier too far, so hard white edges tear into black'),
      R('weakc', 'Weak colour', 0, 'Colour signal fading, until the set gives up and switches to black and white in patches'),
    ]),
    ...G('Tape deck', [
      { key: 'transport', label: 'Playing', options: [[0, 'Normal'], [1, 'Paused'], [2, 'Fast search'], [3, 'Rewind search']], def: 0, help: 'Paused and searching heads cross from track to track, leaving bars of noise' },
      R('tracking', 'Tracking error', 0, 'Head off its track: a noisy, torn band'),
      R('tear', 'Tracking tear', 0, 'Head half on its track: a band where the colour is gone and the picture slides sideways under black dashes'),
      R('jitter', 'Line wobble', .2, 'Uneven tape speed bending the lines'),
      R('headsw', 'Head switching', .12, 'Torn lines at the bottom of the picture'),
      R('wear', 'Head wear', 0, 'Worn heads lose the highest frequencies: bright areas get noisy and detail fades'),
      R('heads', 'Uneven heads', .1, 'The spinning heads do not match, so their lines differ in level, noise and tint'),
      R('crosstalk', 'Track crosstalk', .15, 'The next track leaks in, most at slow speeds'),
      R('nr', 'Noise reduction', .22, 'The deck wipes small brightness changes, hiss and fine texture alike'),
      R('peak', 'Deck sharpness', .15, 'Boosts edges on playback, with overshoot'),
      R('ring', 'Trailing outlines', 0, 'Analog filters answer late, so a dark line follows to the right of every bright edge'),
      R('clean', 'Noise cleaner', 0, 'Digital box between the machines that averages over dots and frames: dark hair and walls melt into flat patches, outlines stay'),
      R('doc', 'Dropout repair', .4, 'How often a gap is filled with the line before it'),
    ]),
    ...G('Television', [
      R('composite', 'Composite cable', 0, 'Colour and brightness on one wire: rainbows and crawling dots'),
      { key: 'tv', label: 'Colour separation', options: [[0, 'Notch (cheap set)'], [1, 'Line comb']], def: 0, help: 'Works with the composite cable. A notch leaves rainbows, a comb leaves dots along edges' },
      { key: 'std', label: 'Colour system', options: [[0, 'NTSC'], [1, 'PAL']], def: 0, help: 'PAL flips its colour every other line, so colour phase errors turn into weaker colour. The line count stays the same here' },
      R('ghost', 'Antenna ghost', 0, 'Faint delayed second picture'),
      R('scan', 'Scan lines', 0, 'Visible line structure on playback'),
      R('border', 'Picture border', 0, 'A copy that starts late: a dark blue strip at the left and soft edges'),
    ]),
  ];
  const DEF = {}; for (const c of controls) DEF[c.key] = c.def;

  // Lens geometry and area sampling onto the raster, in linear light. Alpha: light beyond white.
  // An 8-bit picture has lost its real highlights, so near-white areas are assumed to be a few times brighter. Mostly judged by brightness, not by one strong colour, so sunlit skin does not light up.
  const LENS = `uniform sampler2D src;uniform vec2 asp,foot,mis,misb;uniform float barrel,ca;uniform int n;
float lin(float c){return c<.04045?c/12.92:pow((c+.055)/1.055,2.4);}
vec2 warp(float s){vec2 d=(uv-.5)*asp;float r=dot(d,d);d*=(1.+barrel*r)/(1.+barrel)*(1.+s*(r-1.)*.5-abs(s)*.5);return d/asp+.5;}
void main(){vec2 a=warp(ca)+mis,b=warp(0.),c=warp(-ca)-mis.yx-misb;vec3 s=vec3(0.);float k=1./float(n);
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
uniform float glare,haze,soft,corner,vig,barrel,gain,noise,expo,bloom,smear,lag,halo,spot,awb,hist,motion;uniform float red;uniform int sensor,seed;
void main(){vec2 d=(uv-.5)*asp;float r2=dot(d,d),r=sqrt(r2);vec2 er=r>1e-4?d/r:vec2(1.,0.);
// Defocus disc, stretched along the circle toward the corners (field curvature and astigmatism).
float rad=soft*2.4+corner*8.5*pow(r,2.3);vec3 s=texture(t,uv).rgb;float w=1.;
for(int i=1;i<16;i++){float a=float(i)*2.39996,q=sqrt(float(i)/15.5)*rad;vec2 e=vec2(cos(a),sin(a))*q;e-=er*dot(e,er)*.45*r2;s+=texture(t,uv+e*px).rgb;w+=1.;}
vec3 c=s/w;vec4 m=texture(mid,uv),v=texture(wide,uv);
c=mix(c,m.rgb*.6+v.rgb*.4,haze*.62);
c*=1./pow(1.+vig*r2*.75,2.);if(barrel>.45)c*=1.-smoothstep(.86,1.02,r)*smoothstep(.45,.8,barrel);
c+=bloom*m.a*(m.rgb/(dot(m.rgb,vec3(.33))+.05))*.9;
// Faceplate reflection: tuned by eye. The ghost comes back through the middle of the lens, upside down and a little larger.
if(glare>0.){vec4 q=texture(mid,.5-(uv-.5)*.82);c+=glare*(v.rgb*.07+v.a*max(v.rgb,0.)*vec3(.2,.16,.17)+m.a*(1.-m.a)*vec3(.16,.11,.12)+q.a*vec3(.020,.045,.042));}
// The colour filters of the tubes overlap, so each sees part of another's light. Greys stay grey. Amounts tuned by eye.
if(red>0.)c=mix(c,c.grr,red*vec3(.55,.11,.09));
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
  const CAMERA = `uniform sampler2D t,prev;uniform float inter,knee,black,contrast,detail,sat,hue,shadow,shift,lift,gclip;uniform vec2 tg,tc,tb;uniform int parity,sensor,tubes,ow;
vec3 crv(vec3 x){x=max(x,0.);x=mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
// Green and blue tube against the red one: dark level, level and curve, before the common knee.
if(tubes==1){x.gb=tb+(1.-tb)*tg*pow(x.gb,tc);x=max(x,0.);}
vec3 k=.78+.24*(1.-exp(-max(x-.78,0.)/.2));x=mix(min(x,1.),mix(x,k,step(.78,x)),knee);x=(x-black)/(1.-black);vec3 c=clamp(x,0.,1.);x=mix(x,c*c*(3.-2.*c),contrast*.8);if(gclip>0.){float t=1.-.3*gclip,a=t-.14;if(x.g>a)x.g=a+(t-a)*(1.-exp(-(x.g-a)/(t-a)));}return x;}
ivec2 sz;bool other;vec3 at(ivec2 p){p=clamp(p,ivec2(0),sz-1);if(!other||inter<=0.)return crv(texelFetch(t,p,0).rgb);
vec2 q=(vec2(p)+.5+vec2(shift,0.))/vec2(sz);return crv(mix(texelFetch(t,p,0).rgb,texture(prev,q).rgb,inter));}
const vec3 Y=vec3(.299,.587,.114);
void main(){sz=textureSize(t,0);ivec2 p=ivec2(gl_FragCoord.xy);other=((p.y+parity)&1)==1;vec3 c=at(p),u=at(p+ivec2(0,-1)),b=at(p+ivec2(0,1));
// Each field adds neighbouring rows of the chip together, which softens the picture vertically.
vec3 m=c*.6+(u+b)*.2;float y=dot(m,Y);
float h1=dot(at(p-ivec2(ow,0))+at(p+ivec2(ow,0)),Y)*.5,h2=dot(at(p-ivec2(3*ow,0))+at(p+ivec2(3*ow,0)),Y)*.5,v2=dot(at(p-ivec2(0,1+ow))+at(p+ivec2(0,1+ow)),Y)*.5;
float d=(y-h1)*.5+(y-h2)*.65+(y-v2)*.6;d=sign(d)*max(abs(d)-.012,0.);d=d/(1.+abs(d)*3.2);y+=detail*d;
vec2 uvw=vec2(.492*(m.b-dot(m,Y)),.877*(m.r-dot(m,Y)));float cs=cos(hue),sn=sin(hue);uvw=mat2(cs,sn,-sn,cs)*uvw*sat;
// A camera drops colour in near-black and in clipped highlights, where it would be only noise.
uvw*=(tubes==1?smoothstep(-.06,.05,y):smoothstep(.0,.12,y))*(1.-(gclip>0.?.2:.75)*smoothstep(.9,1.06,y));float q=1.-clamp(y,0.,1.);uvw+=shadow*q*q*smoothstep(-.02,.2,y)*vec2(.035,.012*sign(shadow));
if(sensor==2)uvw=vec2(0.);if(sensor==3)uvw=max(y,0.)*vec2(-.17,-.33)*(1.-.7*smoothstep(.72,1.05,y));
y=mix(y,.2+.8*y,lift);o=vec4(clamp(y,-.08,1.12),uvw,1.);}`;

  // ---- The signal, one raster line at a time. dx, stride and widths are in samples at 4x the colour carrier. ----
  const FIELD = 'int fl(int l){return (l>>1)+(l&1);}'; // 227.5 carrier cycles a line and 525 lines: phase flips each field line and each frame

  // Everything that is constant along a line, worked out once per line: four texels across.
  // 0: time shift, carrier level, noise level, colour phase  1: colour level, colour noise, phase drift along the line, level shift
  // 2: dropout start, length, kind, depth  3: crease position, crease depth, crosstalk, repaired or not
  const LINE = IC.GLSL + `uniform float h,scale,r,jit,head,track,trackY,time,drop,rf,crease,heads,weakc,blank,hue,wear,xt,doc,tear;uniform int seed,seg,transport,pal,direct;
float g1(float x,int l,int s){float f=floor(x),k=x-f;k=k*k*(3.-2.*k);return mix(rand3(ivec2(int(f)+4096,l),s).x,rand3(ivec2(int(f)+4097,l),s).x,k)*2.-1.;}
// Time-base error: slow drift, flutter and a little per-line shake, worst at the top where the servo settles.
float servo(float l){return jit*scale*(1.7*g1(l/70.+time*1.3,3,11)+.9*g1(l/11.,5,seed)+.9*(rand3(ivec2(int(l),77),seed).x-.5)+jit*9.*exp(-l/(9.*scale)));}
void main(){int c=int(gl_FragCoord.x),L=int(gl_FragCoord.y);float l=float(L),y=l/h;vec3 q=rand3(ivec2(L,77),seed);
float dx=servo(l),fromB=(h-l)/(9.*scale*(.4+head)),hs=head>0.?1.-smoothstep(.75,1.,fromB):0.;dx+=hs*scale*(9.+34.*(1.-fromB)*(.6+.4*q.y)+4.*g1(l/2.,9,seed));
float td=abs(y-trackY)*(1.+.5*g1(l/3.,8,seed)),tb=track*(1.-smoothstep(.03+.05*track,.05+.1*track,td));dx+=tb*scale*(26.*(y-trackY)/.1+5.*(q.z-.5));
// Half on the track: the carrier is thin but alive in the middle of the band and dies at its rims.
float tu=abs(y-trackY)/.1+.3*(rand3(ivec2(L>>1,79),seed).x-.5)+.16*g1(l/9.,8,seed),tn=tear*(1.-smoothstep(.86,1.08,tu)),rim=smoothstep(.45,1.,tu);dx+=tn*scale*(18.+6.*g1(l/24.,14,seed)+(1.5+7.*rim)*(q.z-.5));
float gone=tear*((1.-smoothstep(.9,1.,tu))*.15+(y>trackY?.72:.5)*exp(-(tu-1.02)*(tu-1.02)/.08));
float level=1.-.85*rf,bad=max(tb,hs*.75),er=(servo(l)-servo(l-2.))*.05;
// Off-speed heads run across tracks. Between tracks there is only guard band or the other head's azimuth.
if(transport>0){float n=transport==1?1.:transport==2?4.:6.5,dir=transport==3?-1.:1.,ph=y*n+(transport==1?.1+.04*sin(time*.9):dir*time*.7+.35),z=abs(fract(ph)-.5)*2.,gap=smoothstep(transport==1?.8:.62,.97,z+.05*g1(l/4.,31,seed));
bad=max(bad,gap);dx+=scale*(transport==1?gap*14.:dir*(fract(ph)-.5)*22.+gap*18.*g1(l/3.,12,seed));er+=transport>1?.5*g1(floor(ph),41,seed>>3):0.;}
if(blank>0.){float e=1.-blank+.05*g1(l/14.,51,7)+.02*g1(time*2.,53,7);float k=smoothstep(e-.012,e+.012,y);bad=max(bad,k);dx+=scale*k*20.*g1(l/5.,52,seed);}
// Two heads take turns by field. A studio drum with four heads writes a band of lines with each.
int f=L&1,hd=seg>0?(((L/2)/seg)&3):f;float hv=seg>0?(hd==0?-.6:hd==1?.35:hd==2?.9:-.25):(f==1?1.:-.35),inBand=seg>0?fract(float(L/2)/float(seg)):0.;
level*=1.-heads*.5*max(hv,0.);er+=heads*hv*(seg>0?.17:.16)+(seg>0?heads*.16*(inBand-.5):0.);float lift=heads*hv*(seg>0?.035:.012);if(seg>0)dx+=heads*scale*1.6*hv*(inBand-.3);
level*=1.-.96*bad;level*=1.-tn*(.45+.1*rim+.2*(q.y-.5));level*=1.-.25*wear*(1.+g1(l/5.,61,seed));
// Long scratches run along the tape, so every track is hit at the same height.
float sc=wear*smoothstep(.93-.12*wear,1.,rand3(ivec2(L/2,63),7).x);level*=1.-.7*sc;
if(c==0)o=vec4(dx*r,level,1.+1.6*bad+.35*wear+.3*heads*hv+tn*(.6+rim),(pal==1&&((L>>1)&1)==1?-1.:1.)*(er*(direct==1?1.:.6)+hue));
else if(c==1){float w=1.-weakc*(.62+.5*g1(l/46.+time*2.1,71,5)+.18*g1(l/5.,72,seed)),k=weakc>0.?smoothstep(.27,.31,w):1.;o=vec4((1.-.72*tn)*k*(1.-.85*bad)*(1.-.15*heads*max(hv,0.)),(1.+1.4*heads*max(hv,0.))/max(w,.3)*(1.+bad*2.),er*.6*heads,lift);}
else if(c==2){vec3 a=rand3(ivec2(L/2,5),seed+9),b=rand3(ivec2(L/2,6),seed+9);float on=step(a.x,drop*drop*.09);o=vec4(a.y,(.006+.14*b.x*b.x)*(.35+.65*on),b.y<.78?1.:0.,on*(.75+.25*b.z));}
else if(c==4)o=vec4(tn,gone,0.,0.);
else{float yc=fract(.31+float(seed%97)*.0103*step(time,-.5)+time*.043),d=(y-yc)/.032;vec3 b=rand3(ivec2(L,91),seed);o=vec4(.5+d*.55+.02*(b.x-.5)+.05*g1(l/3.,92,7),crease*exp(-d*d*.8),xt,step(b.y,doc));}}`;

  // Camera picture onto the line at 4x carrier, by cubic interpolation. For machines that record the whole
  // composite waveform, brightness and the colour carrier are added here and stay together until the TV.
  const ENC = `uniform sampler2D t;uniform float ghost,gx,chroma,pad,cw;uniform int rgb,direct,frame,hold;${FIELD}
vec3 yuv(vec3 c){if(rgb==0)return c;float y=dot(c,vec3(.299,.587,.114));return vec3(y,.492*(c.b-y),.877*(c.r-y));}
void main(){ivec2 sz=textureSize(t,0);int L=int(uv.y*float(sz.y));if(hold==1)L=min(L|1,sz.y-1);float U=(gl_FragCoord.x-pad)/cw,p=clamp(U,0.,1.)*float(sz.x)-.5,f=fract(p);int x=int(floor(p));
vec4 w=vec4(f*(-.5+f*(1.-.5*f)),1.+f*f*(-2.5+1.5*f),f*(.5+f*(2.-1.5*f)),f*f*(-.5+.5*f));vec3 s=vec3(0.);
for(int i=0;i<4;i++)s+=w[i]*yuv(texelFetch(t,ivec2(clamp(x+i-1,0,sz.x-1),L),0).rgb);
if(ghost>0.)s.x+=ghost*.3*(yuv(texture(t,vec2(U-gx,(float(L)+.5)/float(sz.y))).rgb).x-.35);
if(direct==1){int k=(int(gl_FragCoord.x)+2*(fl(L)+frame))&3;s=vec3(s.x+chroma*(k==0?s.z:k==1?s.y:k==2?-s.z:-s.y),0.,0.);}o=vec4(s,1.);}`;

  // Recording: low-pass, boost the highs (emphasis, more for small detail), clip, and turn level into carrier frequency.
  // Out: frequency in cycles per sample from the middle of the band, carrier strength, and tape noise on both axes.
  const REC = IC.GLSL + `uniform sampler2D t,ln;uniform float ka[29],kb[29];uniform float f0,f1,clip,nl,hot,noise,loss,xt,tear;uniform int seed,mono;
void main(){ivec2 sz=textureSize(t,0),p=ivec2(gl_FragCoord.xy);int L=p.y;float w=float(sz.x),x=gl_FragCoord.x/w;vec4 a=texelFetch(ln,ivec2(0,L),0),b=texelFetch(ln,ivec2(1,L),0),d=texelFetch(ln,ivec2(2,L),0),e=texelFetch(ln,ivec2(3,L),0);
float s=0.,hp=0.;for(int i=0;i<17;i++){float v=texelFetch(t,ivec2(clamp(p.x+8-i,0,sz.x-1),L),0).x;s+=ka[i]*v;hp+=kb[i]*v;}
for(int i=17;i<29;i+=2){float k=kb[i]+kb[i+1];hp+=k*texture(t,vec2(gl_FragCoord.x+8.-float(i)-kb[i+1]/k,gl_FragCoord.y)/vec2(sz)).x;} // smooth tail, two samples per read
hp*=(1.+hot*.9)*(1.+nl/(1.+abs(hp)*9.));float y=clamp(s*(1.+.12*hot)+hp+b.w,-.62-.5*hot,clip+hot*1.6);
float A=a.y*exp(-loss*max(y+.4,0.));A*=1.-smoothstep(1.7,2.7,y+.4*hot)*.97;
float q=(x-d.x)/d.y;if(q>0.&&q<1.){float k=d.w*smoothstep(0.,.06,q)*(1.-smoothstep(.55,1.,q));A*=1.-.9*k;y=mix(y,d.z>.5?1.75:-.45,k);}
// Off its track the head loses the carrier for moments; the detector then falls to the bottom of its range, a short black dash.
if(tear>0.){float g=texelFetch(ln,ivec2(4,L),0).y,X=gl_FragCoord.x/7.+rand3(ivec2(L>>1,17),seed).x,i=floor(X),k=X-i,n0=rand3(ivec2(int(i),(L>>1)+900),seed+8).x,n1=rand3(ivec2(int(i)+1,(L>>1)+900),seed+8).x;k=smoothstep(0.,.05,g-mix(n0,n1,smoothstep(.25,.75,k)));A*=1.-.5*k;y=mix(y,-.5,k);}
q=(x-e.x)/.16;A*=1.-.97*e.y*exp(-q*q);
vec3 u=rand3(p,seed);float g=noise*a.z*sqrt(-2.*log(max(u.x,1e-6))),h=6.2831853*u.y;vec2 n=g*vec2(cos(h),sin(h));
// The neighbouring track is another carrier; its phase wanders against ours.
if(xt>0.){float X=gl_FragCoord.x/19.,i=floor(X),k=X-i;k=k*k*(3.-2.*k);float z=9.*mix(rand3(ivec2(int(i),L),seed+5).x,rand3(ivec2(int(i)+1,L),seed+5).x,k);n+=xt*vec2(cos(z),sin(z));}
o=vec4(f0+f1*y,max(A,0.),n);}`;

  // Playback head and FM demodulator. Walks outward from this sample, adding up phase, and filters the carrier through the
  // replay band twice, one sample apart. The phase step between the two is the picture. Where the carrier falls below the
  // noise the phase slips whole turns, which is what sparkles and torn whites are.
  // The colour shares the pass: narrow filter, neighbour-track leak, noise and phase error of the colour-under signal.
  const DEM = IC.GLSL + `uniform sampler2D t,c,ln;uniform float hr[15],hi[15],kc[9];uniform float st,slip,f0,f1,cn,yn,wn;uniform int seed,colour;
vec2 cm(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}vec2 z0=vec2(0.),z1=vec2(0.);
void put(int k,vec4 s,float ph){vec2 v=cm(vec2(cos(ph),sin(ph)),vec2(s.y+s.z,s.w));int m=7-k;if(m>=0&&m<15)z0+=cm(vec2(hr[m],hi[m]),v);m=6-k;if(m>=0&&m<15)z1+=cm(vec2(hr[m],hi[m]),v);}
void main(){ivec2 sz=textureSize(t,0),p=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(t,p,0),m=s;put(0,s,0.);float ph=0.;
for(int k=1;k<8;k++){s=texelFetch(t,ivec2(min(p.x+k,sz.x-1),p.y),0);ph+=6.2831853*s.x;put(k,s,ph);}ph=0.;s=m;
for(int k=1;k<9;k++){ph-=6.2831853*s.x;s=texelFetch(t,ivec2(max(p.x-k,0),p.y),0);put(-k,s,ph);}
vec2 d=cm(z0,vec2(z1.x,-z1.y));float y=(atan(d.y,d.x+1e-9)/6.2831853-f0)/f1,E=length(z0);vec2 u=vec2(0.);y+=.7*(1.-smoothstep(.05,.25,E)); // with no carrier the detector rests somewhere in the greys, tuned

if(yn>0.||colour==1){vec4 a=texelFetch(ln,ivec2(0,p.y),0),b=texelFetch(ln,ivec2(1,p.y),0);
// Uneven oxide makes slow hiss under the FM noise: smooth along the line, unrelated from one line to the next.
float X=gl_FragCoord.x/wn,i=floor(X),k=X-i;k=k*k*(3.-2.*k);vec3 r=mix(rand3(ivec2(int(i),p.y),seed+4),rand3(ivec2(int(i)+1,p.y),seed+4),k)*2.-1.;X=gl_FragCoord.x/(wn*5.);i=floor(X);k=X-i;k=k*k*(3.-2.*k);
r+=vec3(.7,.7,.4)*(mix(rand3(ivec2(int(i),p.y>>1),seed+6),rand3(ivec2(int(i)+1,p.y>>1),seed+6),k)*2.-1.);y+=yn*a.z*r.z*(1.1-.5*clamp(y,0.,1.));
if(colour==1){vec4 e=texelFetch(ln,ivec2(3,p.y),0);vec2 q=1./vec2(sz),g=gl_FragCoord.xy-vec2(slip,0.);
for(int i=0;i<9;i++)u+=kc[i]*texture(c,(g+vec2(float(i-4)*st,0.))*q).yz;
// Colour from the next track arrives with its sign flipping every line, so the one-line comb below removes most of it.
u+=(((p.y>>1)&1)==0?e.z:-e.z)*.8*texture(c,(g+vec2(6.,3.))*q).yz;
u=(u+cn*b.y*r.xy)*b.x;float cs=cos(a.w),sn=sin(a.w);u=mat2(cs,sn,-sn,cs)*u;}}
o=vec4(clamp(y,-1.7,2.9),min(E,4.),u);}`;

  // De-emphasis is one long decaying tail, so it is summed in two passes, eight samples then up to eight groups of eight. The first also repairs dropouts from
  // the line before, and averages each colour line with the one before it, which moves colour down a little every copy.
  const DE1 = `uniform sampler2D t,ln;uniform float a,comb;uniform int colour;void main(){ivec2 sz=textureSize(t,0),p=ivec2(gl_FragCoord.xy);int up=max(p.y-2,p.y&1);float ok=texelFetch(ln,ivec2(3,p.y),0).w,s=0.,k=1.,y0=0.;vec2 c=vec2(0.);
vec4 v=texelFetch(t,p,0);c=v.zw;y0=ok>.5&&v.y<.34?texelFetch(t,ivec2(p.x,up),0).x:v.x;vec2 f=1./vec2(sz);
for(int i=0;i<4;i++){vec2 q=gl_FragCoord.xy-vec2(float(i*2)+a/(1.+a),0.);v=texture(t,q*f);if(ok>.5&&v.y<.34)v.x=texture(t,vec2(q.x,float(up)+.5)*f).x;s+=k*(1.+a)*v.x;k*=a*a;} // two samples per read
if(colour==1)c=mix(c,texelFetch(t,ivec2(p.x,up),0).zw,comb);o=vec4(s,y0,c);}`;
  const DE2 = `uniform sampler2D t,ln;uniform float a,ratio,shift;void main(){vec2 sz=vec2(textureSize(t,0)),p=gl_FragCoord.xy;p.x+=shift*texelFetch(ln,ivec2(0,int(p.y)),0).x;float k=1.,a8=a*a;a8*=a8;a8*=a8;int N=int(clamp(ceil(log(.03)/log(a8)),1.,8.));float n=(1.-a)/(1.-pow(a8,float(N))),s=0.;vec4 m=vec4(0.);
for(int i=0;i<N;i++){vec4 v=texture(t,(p-vec2(float(i*8),0.))/sz);if(i==0)m=v;s+=k*v.x;k*=a8;}o=vec4(clamp(m.y/ratio+(1.-1./ratio)*n*s,-.3,1.5),m.zw,1.);}`;

  // The cable and the set. First pass: colour carrier onto the wire, and what the set takes for colour.
  // A comb subtracts field lines above and below, whose carrier is upside down. Second pass: filters along the line,
  // colour detector locked to the burst, then the deck's noise canceller (coring) and sharpness on the fine detail.
  const TV1 = `uniform sampler2D t;uniform float comp;uniform int direct,comb,frame;${FIELD}ivec2 sz;
float wire(ivec2 p){p=clamp(p,ivec2(0),sz-1);vec3 s=texelFetch(t,p,0).xyz;if(direct==1)return s.x;int k=(p.x+2*(fl(p.y)+frame))&3;return s.x+comp*(k==0?s.z:k==1?s.y:k==2?-s.z:-s.y);}
void main(){sz=textureSize(t,0);ivec2 p=ivec2(gl_FragCoord.xy);float s=wire(p),c=s;if(comb==1)c=.5*s-.25*(wire(p-ivec2(0,2))+wire(p+ivec2(0,2)));o=vec4(s,c,texelFetch(t,p,0).yz);}`;
  const TV2 = `uniform sampler2D t,ln;uniform float ky[25],kc[25],kb[25],kw[25];uniform float comp,trap,nr,peak,nl,tear;uniform int wired,direct,frame;${FIELD}
void main(){ivec2 sz=textureSize(t,0),p=ivec2(gl_FragCoord.xy);float y=0.,lo=0.;vec2 c=vec2(0.),u=vec2(0.);int L2=2*(fl(p.y)+frame);
if(wired==0){for(int i=6;i<19;i++){vec4 v=texelFetch(t,ivec2(clamp(p.x+i-12,0,sz.x-1),p.y),0);y+=ky[i]*v.x;lo+=kw[i]*v.x;u+=kc[i]*v.yz;}
for(int i=0;i<3;i++)for(int j=-1;j<2;j+=2){int A=12+j*(7+2*i),B=A+j;float w=kw[A]+kw[B];vec4 v=texture(t,(gl_FragCoord.xy+vec2(float(j)*(float(7+2*i)+kw[B]/w),0.))/vec2(sz));y+=(ky[A]+ky[B])*v.x;lo+=w*v.x;u+=(kc[A]+kc[B])*v.yz;}} // far taps, two samples per read
else for(int i=0;i<25;i++){int x=p.x+i-12;vec4 v=texelFetch(t,ivec2(clamp(x,0,sz.x-1),p.y),0);y+=ky[i]*v.x;lo+=kw[i]*v.x;
y-=trap*kb[i]*v.y;int k=(x+L2)&3;c+=kc[i]*2.*v.y*(k==0?vec2(0.,1.):k==1?vec2(1.,0.):k==2?vec2(0.,-1.):vec2(-1.,0.));u+=kc[i]*v.zw;}
if(wired==1)u=mix(u,direct==1?c:c+(1.-comp)*u,comp);if(direct==1){vec4 a=texelFetch(ln,ivec2(0,p.y),0),b=texelFetch(ln,ivec2(1,p.y),0);float h=a.w+b.z*(float(p.x)/float(sz.x)-.3)*2.,cs=cos(h),sn=sin(h);u=mat2(cs,sn,-sn,cs)*u*b.x;}
float d=y-lo;d=sign(d)*max(abs(d)-nr*(1.-smoothstep(nr,nr*4.+.001,abs(d))*.7),0.);d*=1.-nl*(1.-smoothstep(0.,.09,abs(d)));d*=1.+peak*1.6/(1.+abs(d)*6.);y=lo+d;if(tear>0.){float k=texelFetch(ln,ivec2(4,p.y),0).x;y=mix(y,mix(max(y,-.02),.46+.48*y,smoothstep(-.13,-.02,y)),k);u+=k*vec2(.012,.012);}o=vec4(clamp(y,-.1,1.15),u,1.);}`;

  // Earlier trips through a deck, in one pass, for the viewfinder: a phone cannot run the whole carrier for every copy at
  // full rate. Same line faults, bandwidth loss, colour lag and hiss as the long way, added up; the last copy and all photos
  // still go through the real carrier. Matched to the long way on test patterns, not derived from it.
  const EARLY = IC.GLSL + `uniform sampler2D t,ln;uniform float sy,sc,slip,down,fine,streak,cn,wn,r,boost;uniform int seed,rgb;
vec3 yuv(vec2 q){vec3 c=texture(t,q).rgb;if(rgb==0)return c;float y=dot(c,vec3(.299,.587,.114));return vec3(y,.492*(c.b-y),.877*(c.r-y));}
void main(){vec2 sz=vec2(gl_FragCoord.xy/uv);int L=int(gl_FragCoord.y);vec4 a=texelFetch(ln,ivec2(0,L),0),b=texelFetch(ln,ivec2(1,L),0),d=texelFetch(ln,ivec2(2,L),0);vec2 e=1./sz,p=uv+vec2(a.x/r*e.x,0.);
float y=0.,w=0.;vec2 u=vec2(0.);for(int i=-3;i<=3;i++){float f=float(i),k=exp(-.5*f*f*.64);k-=boost*(f==0.?0.:.5*exp(-.125*f*f));y+=k*yuv(p+vec2(f*.8*sy*e.x,0.)).x;w+=k;}y/=w;w=0.;
for(int i=-4;i<=4;i++){float f=float(i),k=exp(-.5*f*f*.4556);u+=k*yuv(p+vec2((f*.675*sc-slip)*e.x,-down*e.y)).yz;w+=k;}u/=w;
float X=gl_FragCoord.x*r/wn,i=floor(X),k=X-i;k=k*k*(3.-2.*k);vec3 n=mix(rand3(ivec2(int(i),L),seed+4),rand3(ivec2(int(i)+1,L),seed+4),k)*2.-1.;X/=5.;i=floor(X);k=X-i;k=k*k*(3.-2.*k);
n+=vec3(.7,.7,.4)*(mix(rand3(ivec2(int(i),L>>1),seed+6),rand3(ivec2(int(i)+1,L>>1),seed+6),k)*2.-1.);
y+=streak*a.z*n.z*(1.1-.5*clamp(y,0.,1.))+fine*a.z/max(a.y,.12)*gauss3(ivec2(gl_FragCoord.xy),seed).x;u=(u+cn*b.y*n.xy)*b.x;float cs=cos(a.w),sn=sin(a.w);u=mat2(cs,sn,-sn,cs)*u;
float q=(uv.x-d.x)/d.y;if(q>0.&&q<1.)y=mix(y,d.z>.5?1.:0.,d.w*smoothstep(0.,.06,q)*(1.-smoothstep(.55,1.,q)));o=vec4(clamp(y,-.1,1.15),u,1.);}`;

  // A noise cleaner of the time. Of every two dots on opposite sides it averages the one more like the middle, so flat parts
  // and hair run together while outlines stay; live it also averages with the last frame where nothing moved.
  const CLEAN = `uniform sampler2D t,prev,ln;uniform float amt,s,hist,tear;
void main(){vec2 e=1./vec2(textureSize(t,0));vec3 c=texture(t,uv).xyz;float w=1.;
vec3 b=(texture(t,uv+vec2(1.1,.5)*e).xyz+texture(t,uv-vec2(1.1,.5)*e).xyz+texture(t,uv+vec2(-1.1,1.5)*e).xyz+texture(t,uv-vec2(-1.1,1.5)*e).xyz)*.25,l=b,sum=b; // these four lie so that hiss alternating by line or by pair of lines cancels
float tol=.05+.075*(1.-smoothstep(.2,.6,l.x));
for(int i=0;i<4;i++){float a=float(i)*2.39996+.4,q=(2.+1.1*float(i))*s;vec2 d=vec2(cos(a)*1.25,sin(a))*q;d.y=(floor(abs(d.y))+.5)*(d.y<0.?-1.:1.);d*=e;vec3 A=texture(t,uv+d).xyz,B=texture(t,uv-d).xyz;vec3 k=abs(A.x-l.x)<abs(B.x-l.x)?A:B;float z=(k.x-l.x)/tol,g=exp(-z*z);sum+=k*g;w+=g;}
// A tear comes from the last player, after the cleaner, so it keeps its grit.
float keep=tear>0.?1.-.7*texelFetch(ln,ivec2(4,int(gl_FragCoord.y)),0).x:1.;vec3 r=mix(c,sum/w,amt*keep);if(hist>0.){vec3 h=texture(prev,uv).xyz;float m=max(abs(h.x-b.x),length(h.yz-b.yz)*1.5);r=mix(r,h,hist*keep*(1.-smoothstep(.03,.11,m)));}o=vec4(r,1.);}`;

  // 8x8 cosine blocks as on early digital tape. Colour should use wider blocks; here it shares the 8x8 grid.
  const DCT = IC.GLSL + `uniform sampler2D t;uniform int mode,seed;uniform float q,drop;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),ax=(mode&1)==0?ivec2(1,0):ivec2(0,1);int k=(mode&1)==0?p.x&7:p.y&7;ivec2 b=p-ax*k;vec3 s=vec3(0.);
if(mode<2){for(int i=0;i<8;i++)s+=texelFetch(t,b+ax*i,0).rgb*cos(float((2*i+1)*k)*.19634954);s*=k==0?.35355339:.5;
if(mode==1){ivec2 f=p&7;float w=float(f.x+f.y);vec3 z=q*vec3(.05,.1,.1)*(1.+w*.42);if(w>0.)s=floor(s/z+.5)*z;
vec3 r=rand3(ivec2(p.x>>5,p.y>>3),seed);float rw=rand3(ivec2(p.y>>4,9),seed).x;if(r.x<drop*drop*(.012+.6*step(.9,rw))){s*=w>0.?0.:1.;if(w==0.)s.yz*=.4;}}}
else for(int i=0;i<8;i++)s+=texelFetch(t,b+ax*i,0).rgb*cos(float((2*k+1)*i)*.19634954)*(i==0?.35355339:.5);
o=vec4(s,1.);}`;

  // To the screen: smooth scan conversion (Catmull-Rom) and back to red, green, blue. shift: line timing not yet applied.
  const PLAY = IC.GLSL + `uniform sampler2D t,ln;uniform float scan,cell,shift,pad,cw,border,tear;uniform int seed;
void main(){vec2 sz=vec2(textureSize(t,0)),U=vec2(uv.x-.05*border,uv.y),p=U*vec2(cw,sz.y)+vec2(pad-.5,0.)-vec2(0.,.5),f=fract(p);p=floor(p)+.5;
if(cell>0.)f=mix(f,smoothstep(.2,.8,f),cell);if(shift>0.){float x=U.x*cw+pad-.5+texelFetch(ln,ivec2(0,int(clamp(p.y,0.,sz.y-1.))),0).x;f.x=fract(x);p.x=floor(x)+.5;}
vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),e=b+c,q=c/e;vec3 s=vec3(0.);
vec2 m=(p+q)/sz,u=(p-1.)/sz,v=(p+2.)/sz; // the four corners weigh next to nothing and are left out
s=(texture(t,m).rgb*e.x*e.y+texture(t,vec2(u.x,m.y)).rgb*a.x*e.y+texture(t,vec2(v.x,m.y)).rgb*d.x*e.y+texture(t,vec2(m.x,u.y)).rgb*e.x*a.y+texture(t,vec2(m.x,v.y)).rgb*e.x*d.y)/(e.x*e.y+(a.x+d.x)*e.y+e.x*(a.y+d.y));
float l=scan<=0.?s.x:s.x*(1.-scan*.42*(.5+.5*cos(6.2831853*uv.y*sz.y))*(1.-.45*s.x));
vec3 r=vec3(l+1.14*s.z,l-.395*s.y-.581*s.z,l+2.032*s.y);if(border>0.){float k=smoothstep(-.0015,.005,U.x);if(tear>0.)k=mix(k,1.,texelFetch(ln,ivec2(4,int(uv.y*sz.y)),0).x);vec2 e=min(uv,1.-uv);k*=1.-min(border*2.,1.)*.75*(1.-smoothstep(0.,.006,min(e.y,1.-uv.x)));r=mix(vec3(.035,.04,.12),r,k);}
r+=(rand3(ivec2(gl_FragCoord.xy),seed)-.5)/255.;o=vec4(clamp(r,0.,1.),1.);}`;

  const EY = .115, EF = .057; // how much each earlier copy blurs and hisses in the viewfinder, matched to the full way
  const NOISE = .13; // tape hiss against the carrier at full knob, tuned
  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), FS = 14.31818, norm = k => { const s = k.reduce((a, b) => a + b, 0); return new Float32Array(k.map(v => v / s)); };
  const taps = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  // Line responses, 25 taps. f: cutoff in cycles per sample. gauss: sig in samples, tail to the right, centre moved by off.
  const lumaKernel = (f, ring) => norm(taps(25, j => { const i = j - 12, a = 2 * f * i; return (i ? Math.sin(Math.PI * a) / (Math.PI * a) : 1) * (.5 + .5 * Math.cos(Math.PI * i / 13)) ** (2.2 - 1.4 * ring); }));
  // A real filter cannot answer early: its whole undershoot comes after the edge, to the right.
  const trail = (k, a, s) => a <= 0 ? k : norm(k.map((v, i) => { const x = i - 12, w = 1.9 * Math.max(s, .5), m = 5.6 * Math.max(s, .5); return v * (1 + .3 * a) - a * .3 * (Math.exp(-.5 * ((x - m) / w) ** 2) - .4 * Math.exp(-.5 * ((x - m * 1.9) / w) ** 2)) * .4 / w; }));
  const gauss = (n, sig, skew = 0, off = 0) => norm(taps(n, j => { const i = j - (n - 1) / 2 + off, z = i / (sig * (i < 0 ? 1 + skew * 1.25 : 1 - skew * .75)); return Math.exp(-.5 * z * z); }));
  const at = (k, f) => k.reduce((s, v, i) => s + v * Math.cos(2 * Math.PI * f * (i - (k.length - 1) / 2)), 0);
  // Recording filter: 9-tap-side low-pass, then the highs above the emphasis corner, (ratio-1)(1 - decaying tail).
  function recKernels(cut, tau, ratio, extra) {
    const lp = lumaKernel(cl(cut, .06, .49), .5).slice(4, 21), s = lp.reduce((a, b) => a + b, 0), a = Math.exp(-ratio / (tau * FS)), ka = new Float32Array(29), kb = new Float32Array(29); let tail = 0;
    for (let i = 0; i < 17; i++) ka[i] = lp[i] / s;
    for (let i = 0; i < 29; i++) { if (i < 17) tail += ka[i] * (1 - a); kb[i] = (ratio - 1) * (1 + extra) * (ka[i] - tail); tail *= a; }
    const m = kb.reduce((x, y) => x + y, 0) / 29; for (let i = 0; i < 29; i++) kb[i] -= m; return { ka, kb };
  }
  // Replay band around the middle carrier, as 15 complex taps (an inverse Fourier sum with a Hann window).
  const bands = new Map(), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  function band(F, mid, wear) {
    const key = F.key + Math.round(wear * 20); if (bands.has(key)) return bands.get(key);
    const hr = new Float32Array(15), hi = new Float32Array(15), lim = F.hi - wear * (F.hi - F.white) * .8; let g = 0;
    for (let m = -7; m <= 7; m++) { const w = .5 + .5 * Math.cos(Math.PI * m / 8); for (let j = -64; j < 64; j++) { const f = j / 128, abs = mid + f * FS, H = ss(F.lo - .3, F.lo + .5, abs) * (1 - ss(lim - .7, lim + .9, abs)) * Math.exp(-(abs - mid) * (.04 + .12 * wear)); hr[m + 7] += H * w * Math.cos(2 * Math.PI * f * m) / 128; hi[m + 7] += H * w * Math.sin(2 * Math.PI * f * m) / 128; } }
    for (const v of hr) g += v; for (let i = 0; i < 15; i++) { hr[i] /= g; hi[i] /= g; } const r = { hr, hi }; bands.set(key, r); return r;
  }

  // A photo is one frame, so the frames the noise cleaner would have averaged are counted as less noise and less line shake.
  const HOLD = .62, still = p => p.clean > 0 ? Math.sqrt((1 - p.clean * HOLD) / (1 + p.clean * HOLD)) : 1;
  function fill(params) {
    const p = { ...DEF, ...params }; for (const c of controls) if (c.key !== 'format') { const v = +p[c.key]; p[c.key] = c.options ? (c.options.some(o => o[0] === v) ? v : c.def) : Number.isFinite(v) ? cl(v, c.min, c.max) : c.def; }
    p.fmt = formats.find(f => f.key === p.format) || formats[0]; p.dig = p.tape === 4; return p;
  }

  function create(g) {
    // Live memory between frames: the last pickup image and the meter. Photos never touch it.
    let flip = 0, have = false, size = '';
    // Waveform, tape, playback and television. The line has 48 spare samples before the picture and 16 after, as overscan.
    // x: raster image, brightness and colour difference, or sRGB when rgb is set.
    function wire(K, x, w, h, p, job, rgb, end, live) {
      const full = job.full, scale = Math.min(w, h) / 480, F = p.fmt, seed = job.seed & 0x3fffffff, T = full ? seed % 1000 : job.time, frame = full ? seed & 1 : job.frame & 1;
      const cw = Math.round(w * 757 / 640 / 8) * 8, pad = 48, sw = cw + pad + 16, r = cw / w, sc = (k, f = true) => g.scratch(K + k, sw, h, { float: f }), on = p.tape > 0 && !p.dig, direct = on && F.direct ? 1 : 0;
      if (!full && !direct && on && p.gens > 1.5) { x = early(K, x, w, h, p, job, rgb, Math.round(p.gens) - 1); rgb = false; }
      let a = sc('s0'), b = sc('s1'); const swap = () => { [a, b] = [b, a]; }, wired = direct || p.composite > 0, comp = direct ? 1 : p.composite, mono = on && F.mono;
      const speed = [0, 1, 1.45, 2, 0][p.tape] ?? 1, quiet = full ? still(p) : 1, wob = (on ? F.wobble * speed : .6) * quiet, colour = p.sat > 0 && !mono ? 1 : 0, tr = full ? .2 + .6 * ((seed * .618034) % 1) : (job.time * .045 + .3) % 1.2 - .1;
      // Cutoff of the deck in cycles per sample. The knob is in TV lines for VHS; 80 lines are one megahertz.
      const cut = cl(p.luma * (on ? F.lines / 240 * [1, 1, .95, .88][p.tape] : 1) / 960 / scale / r, .035, .49), sig = (1.2 + 5.2 * p.bleed) * Math.max(scale, .4) * r * (on ? F.colour : 1);
      g.draw(ENC, a, { t: x, ghost: p.ghost, gx: 17 * scale / w, chroma: colour, pad, cw, rgb: rgb ? 1 : 0, direct, frame, hold: on && p.transport === 1 ? 1 : 0 });
      const line = g.scratch(K + 'line', 5, h, { float: true, nearest: true }), gens = on ? cl(Math.round(p.gens), 1, 5) : 1, i0 = full || direct ? 0 : gens - 1, xt = on ? p.crosstalk * [0, .35, .7, 1][p.tape] : 0;
      for (let i = i0; i < gens; i++) {
        const last = i === gens - 1, sd = (seed + i * 7331) & 0x3fffffff;
        g.draw(LINE, line, { h, scale, r, jit: p.jitter * wob, head: on ? p.headsw : 0, track: on && last ? p.tracking : 0, tear: on && last ? p.tear : 0, trackY: tr, time: T, drop: on ? p.dropouts * Math.sqrt(speed) : 0, rf: on ? p.rf : 0, crease: on && last ? p.crease : 0, heads: on ? p.heads : 0, weakc: on ? p.weakc : 0, blank: on && last ? p.blank : 0, hue: p.std ? p.hue * Math.PI / 180 : 0, wear: on ? p.wear : 0, xt: direct ? 0 : xt, doc: p.doc, seed: sd, seg: on && F.seg || 0, transport: on && last ? p.transport : 0, pal: p.std, direct });
        if (!on) break;
        const mid = (F.sync + F.white) / 2, f1 = (F.white - F.sync) / 1.4 / FS, f0 = (F.sync - mid) / FS + .4 * f1, tau = F.tau, al = Math.exp(-1 / (tau * FS)), N = band(F, mid, p.wear);
        const { ka, kb } = recKernels(direct ? .42 : Math.min(.49, cut * 1.3), tau, F.ratio, i ? p.peak * .3 : 0), rec = b, dem = sc('s2');
        const sg = Math.max(.6, sig), st = Math.max(1, sg * .675);
        g.draw(REC, rec, { t: a, ln: line, ka, kb, f0, f1, clip: F.clip * 1.4 - .4, nl: direct ? 0 : .35, hot: p.hot, noise: (NOISE * p.tapenoise * speed * F.noise + .004 + .012 * p.rf) * quiet, loss: .12 + p.wear * .4, xt: xt * .08, tear: last ? p.tear : 0, seed: sd });
        g.draw(DEM, dem, { t: rec, c: a, ln: line, hr: N.hr, hi: N.hi, kc: gauss(9, sg / st, .2), st, slip: p.slip * 4 * scale * r, f0, f1, cn: colour * quiet * p.tapenoise * speed * F.noise * .055 * (p.sensor > 1 ? .25 : 1), yn: direct ? 0 : quiet * p.tapenoise * speed * F.noise * .036, wn: Math.max(4, 11 * scale * r), seed: sd, colour: direct ? 0 : colour });
        g.draw(DE1, b, { t: dem, ln: line, a: al, comb: p.std ? .44 : .5, colour: direct ? 0 : colour }); swap();
        g.draw(DE2, b, { t: a, ln: line, a: al, ratio: F.ratio, shift: direct ? 0 : 1 }); swap();
      }
      if (wired) { g.draw(TV1, b, { t: a, comp, direct, comb: p.tv, frame }); swap(); }
      const ring = p.detail > .6 ? .7 : .4, ky = trail(lumaKernel(direct ? Math.min(cut, .4) : cut, ring), on ? p.ring : 0, scale * r), bp = Array.from(gauss(25, 3.2)).map((v, i) => 2 * v * Math.cos(Math.PI / 2 * (i - 12)));
      const kc = gauss(25, wired ? Math.max(2.1, direct || !on ? sig * (direct ? .8 : 1) : 2.1) : on ? .5 : p.dig ? Math.max(.6, (1.4 + p.bleed) * r) : sig, on ? 0 : .2, on ? 0 : -p.slip * 4 * scale * r);
      // A cheap notch misses part of the carrier; what is left crawls as dots. How much is tuned.
      g.draw(TV2, b, { t: a, ln: line, ky, kc, kb: new Float32Array(bp), kw: gauss(25, 4.2 * Math.max(scale, .4)), comp, trap: (p.tv ? 1 : direct ? .85 : .72) * at(ky, .25), nr: on ? p.nr * .05 : 0, nl: on && !direct ? .35 : 0, peak: on ? p.peak : 0, tear: on ? p.tear : 0, wired: wired ? 1 : 0, direct, frame }); swap();
      if (p.dig && p.compress > 0) for (let i = 0; i < 4; i++) { g.draw(DCT, b, { t: a, mode: i, q: p.compress, drop: p.dropouts, seed }); swap(); }
      if (p.clean > 0) {
        const mem = live ? g.scratch(K + 'clean' + flip, sw, h, { float: true }) : b;
        g.draw(CLEAN, mem, { t: a, prev: live ? g.scratch(K + 'clean' + (1 - flip), sw, h, { float: true }) : a, ln: line, tear: on ? p.tear : 0, amt: p.clean, s: Math.max(.5, scale), hist: live && have ? p.clean * HOLD : 0 }); if (live) a = mem; else swap();
      }
      const shift = direct || (!on && p.jitter > 0) ? 1 : 0;
      const out = end ? g.scratch(K + 'sig', end[0], end[1]) : g.scratch(K + 'out', ...((k) => [w * k, h * k])((full ? 1440 : cl(Math.min(job.w, job.h) * 1.5, 720, 960)) / Math.min(w, h)));
      g.draw(PLAY, out, { t: a, ln: line, scan: end ? 0 : p.scan, cell: end ? 0 : cl((.5 - scale) * 2.2, 0, .85), shift, pad, cw, border: p.border, tear: on ? p.tear : 0, seed }); return out;
    }
    // The given number of earlier copies in one pass, onto a w by h raster of brightness and colour difference.
    function early(K, x, w, h, p, job, rgb, n) {
      const scale = Math.min(w, h) / 480, F = p.fmt, r = Math.round(w * 757 / 640 / 8) * 8 / w, speed = [1, 1, 1.45, 2, 1][p.tape] ?? 1, m = Math.sqrt(n), seed = job.seed & 0x3fffffff;
      const line = g.scratch(K + 'eline', 4, h, { float: true, nearest: true }), o = g.scratch(K + 'early', w, h, { float: true }), hiss = p.tapenoise * speed * F.noise;
      const cut = cl(p.luma * F.lines / 240 * [1, 1, .95, .88][p.tape] / 960 / scale / r, .035, .49), sg = Math.max(.6, (1.2 + 5.2 * p.bleed) * Math.max(scale, .4) * r * F.colour);
      g.draw(LINE, line, { h, scale, r, jit: p.jitter * F.wobble * speed * m, head: p.headsw, track: 0, tear: 0, trackY: 0, time: job.time + 40, drop: p.dropouts * Math.sqrt(speed * n), rf: p.rf, crease: 0, heads: p.heads, weakc: p.weakc, blank: 0, hue: p.std ? p.hue * Math.PI / 180 : 0, wear: p.wear, xt: 0, doc: p.doc, seed: (seed + 7331) & 0x3fffffff, seg: F.seg || 0, transport: 0, pal: p.std, direct: 0 });
      g.draw(EARLY, o, { t: x, ln: line, sy: EY * m / (cut * r), sc: sg / r * m * 1.1, slip: (p.slip * 4 + .7) * scale * n, down: n - .5, fine: EF * hiss * m, streak: hiss * .036 * m, cn: (p.sat > 0 && !F.mono ? 1 : 0) * hiss * .046 * m, wn: Math.max(4, 11 * scale * r), r, boost: p.peak * .3, seed, rgb: rgb ? 1 : 0 });
      return o;
    }
    // For another device's viewfinder: a picture straight onto the line raster as brightness and colour difference, one tape copy old.
    function quick(image, job) {
      const p = fill(job.params), short = Math.min(job.w, job.h);
      return early('tape:quick:', image, Math.round(job.w * 480 / short / 8) * 8, Math.round(job.h * 480 / short), p, job, true, 1);
    }
    function render(job) {
      const p = fill(job.params), full = job.full, K = full ? 'full:tape:' : 'tape:', seed = job.seed & 0x3fffffff, sc = (k, w, h, f = true) => g.scratch(K + k, w, h, { float: f });
      // Real sets have 480 lines down a 4:3 picture. Here 480 always spans the SHORT side: upright pictures get
      // about 640 lines. That keeps detail the same size on the subject whichever way the phone is held;
      // 480 lines down an upright picture would make every dot a third bigger. Lines always run horizontally.
      const short = Math.min(job.w, job.h), lines = cl(p.lines, 96, 480), scale = lines / 480;
      const w = Math.max(16, Math.round(job.w * lines / short / 8) * 8), h = Math.max(16, Math.round(job.h * lines / short / 8) * 8);
      const diag = Math.hypot(w, h), asp = [2 * w / diag, 2 * h / diag];
      if (!full && size !== w + 'x' + h) { size = w + 'x' + h; have = false; }
      const hist = !full && have;

      const L = sc('lens', w, h), ratio = job.src.w / w;
      g.draw(LENS, L, { src: job.src, asp, foot: [1 / w, 1 / h], mis: [p.reg * 2.6 / w * scale, p.reg * 1.5 / h * scale], misb: [p.breg * 7 / w * scale, p.breg * 4 / h * scale], barrel: p.barrel * .9, ca: p.ca * .009, n: cl(Math.ceil(ratio * .9), 2, full ? 5 : 2) });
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
      g.draw(PICKUP, cur, { t: L, mid: a, wide: c, col, meter: met, prev: full ? L : prev, asp, px: [scale / w, scale / h], wbg, glare: p.glare, haze: p.haze, soft: p.soft, corner: p.corner, vig: p.vig, barrel: p.barrel, gain: 10 ** (p.gain / 20), noise: full ? p.noise * still(p) : p.noise, expo: 2 ** p.exposure, bloom: p.bloom, smear: p.smear, lag: p.lag, halo: p.halo, spot: p.spot, awb: p.awb, hist: hist ? 1 : 0, motion: full && p.lag > 0 ? p.motion : 0, red: p.sensor < 2 ? p.red : 0, sensor: p.sensor, seed });
      const x = sc('y0', w, h), pal = p.std === 1, on = p.tape > 0 && !p.dig;
      // PAL: a phase error cancels between lines and only costs strength. On tape the line comb does that by itself.
      g.draw(CAMERA, x, { t: cur, prev: hist ? prev : cur, inter: hist || (full && p.motion > 0) ? p.interlace : 0, shift: full ? p.motion * scale : 0, parity: job.frame & 1, knee: p.knee, black: p.black, contrast: p.contrast, detail: p.detail, sat: pal && !on ? p.sat * Math.cos(p.hue * Math.PI / 180) : p.sat, hue: pal ? 0 : p.hue * Math.PI / 180, shadow: p.shadow, sensor: p.sensor, tubes: p.sensor < 2 && (p.btube || p.bcurve || p.gcurve || p.bblack || p.gblack) ? 1 : 0, tg: [1, 1 + p.btube * .45], tc: [2 ** p.gcurve, 2 ** p.bcurve], tb: [p.gblack * .12, p.bblack * .12], gclip: p.sensor < 2 ? p.gclip : 0, ow: Math.round(p.outline), lift: p.lift });
      const out = wire(K, x, w, h, p, job, false, job.signal ? [w, h] : null, !full);
      if (!full) { flip = 1 - flip; have = true; }
      return out;
    }
    // A raster picture recorded and played back, with no camera in front. Uses its own images, so render() is undisturbed.
    // job.grow: the last device, so the picture comes back enlarged for the screen as from render().
    function deck(image, job) {
      const p = fill(job.params), short = Math.min(image.w, image.h), k = short > 576 ? 480 / short : 1;
      return wire((job.full ? 'full:' : '') + 'tape:deck:', image, Math.max(16, Math.round(image.w * k / 8) * 8), Math.max(16, Math.round(image.h * k)), p, job, true, job.grow ? null : [image.w, image.h]);
    }
    return { render, deck, quick, reset() { have = false; } };
  }
  // Simple knobs. Each pair is [at the low end, at the high end].
  const macros = [
    { key: 'glow', label: 'Glow', less: 'Clear', more: 'Dreamy', params: { haze: [0, 1], bloom: [.05, .9], exposure: [-.1, .3], halo: [0, .4] } },
    { key: 'softness', label: 'Softness', less: 'Crisp', more: 'Melted', params: { soft: [0, .85], corner: [.05, 1], luma: [380, 185], detail: [.8, .25], peak: [.5, 0] } },
    { key: 'wear', label: 'Tape wear', less: 'Fresh', more: 'Worn out', params: { tapenoise: [.02, .6], dropouts: [0, .75], jitter: [0, .55], wear: [0, .3], rf: [0, .1], crease: [0, .5], heads: [0, .45], headsw: [0, .4] } },
    { key: 'colour', label: 'Colour', less: 'Faded', more: 'Loud', params: { sat: [.15, 1.6] } },
    { key: 'warmth', label: 'Warmth', less: 'Cold', more: 'Warm', params: { wb: [-.6, .75], shadow: [.5, -.05] } },
    { key: 'spill', label: 'Colour spill', less: 'Tidy', more: 'Runny', params: { bleed: [.1, 1], slip: [0, .9], composite: [0, .9], crosstalk: [0, .7] } },
    { key: 'night', label: 'Low light', less: 'Clean', more: 'Grainy', params: { noise: [0, 1.7], gain: [6, 22], smear: [0, .8] } },
  ];
  IC.engines.tape = { controls, create, formats, macros };

  const look = (id, name, blurb, params, aspect) => IC.looks.push({ id: 'tape-' + id, family: 'tape', name, blurb, params, ...(aspect ? { aspect } : {}) });
  look('home-video', 'Home Video', 'Soft, warm small-tape camcorder on a sunny weekend.', { haze: .6, soft: .42, corner: .75, bloom: .4, wb: .22, tint: .1, sat: .92, luma: 250, contrast: .3, black: .03 });
  look('soft-480', 'Soft 480', 'Tiny zoom lens and 480 lines: milky glow, melted corners, gentle colour.', { haze: .82, soft: .62, corner: 1, vig: .38, ca: .45, bloom: .55, smear: .15, exposure: .12, wb: .06, tint: .14, awb: .2, sat: .86, contrast: .42, black: .045, detail: .6, luma: 240, bleed: .55, shadow: .3, tapenoise: .2, dropouts: 0, jitter: .12, headsw: 0 });
  look('golden-haze', 'Golden Haze', 'Late sun through a cheap zoom, everything glowing.', { haze: .85, soft: .5, corner: .8, wb: .5, awb: 0, bloom: .6, exposure: .22, sat: 1.12, contrast: .45, black: .05, detail: .35, luma: 250, shadow: .25, smear: .15, headsw: 0 });
  look('living-room', 'Living Room', 'Lamp-lit evening with the camera set for daylight.', { wb: .72, awb: 0, tint: .05, haze: .55, soft: .35, corner: .55, gain: 15, noise: .75, sat: .95, bleed: .65, luma: 240, shadow: .1, contrast: .2, vig: .4, headsw: 0 });
  look('birthday-92', 'Birthday Party', 'Bright indoor tape with thick outlines and bleeding colour.', { wb: .3, haze: .4, detail: .85, sat: 1.2, bleed: .8, slip: .6, luma: 240, gain: 12, noise: .55, knee: .2, tapenoise: .4, tape: 2, headsw: .15 });
  look('winter-window', 'Winter Window', 'Cool overcast light, pale colour and a gentle glow.', { wb: -.32, awb: .1, tint: .06, haze: .65, soft: .4, corner: .55, sat: .68, contrast: .1, exposure: .15, detail: .3, shadow: .35, luma: 250, headsw: 0, tapenoise: .22 });
  look('wedding', 'Wedding Video', 'Diffusion glass on the lens and lifted, creamy light.', { haze: 1, soft: .4, corner: .55, bloom: .6, exposure: .42, wb: .22, tint: .12, awb: .1, sat: .82, contrast: .3, black: .05, detail: .3, format: 'svhs', luma: 200, bleed: .4, tapenoise: .16, dropouts: 0, jitter: .08, headsw: 0, vig: .08, smear: .3 }, '4:3');
  look('beach-holiday', 'Beach Holiday', 'Hard sun, clipped whites and strong blues.', { exposure: .5, knee: 0, sat: 1.45, wb: .02, awb: .1, tint: -.05, haze: .18, soft: .15, corner: .4, vig: .08, detail: .9, contrast: .6, format: 'hi8', luma: 200, bloom: .45, ca: .5, headsw: 0, shadow: -.1 });
  look('better-tape', 'Good Tape', 'The expensive camcorder: 400 lines, clean colour, still soft at the edges.', { format: 'hi8', luma: 250, bleed: .3, slip: .1, haze: .35, soft: .15, corner: .35, detail: .4, tapenoise: .14, dropouts: 0, jitter: .06, headsw: 0, noise: .3, sat: 1, contrast: .3, knee: .7 });
  look('night-street', 'Night Street', 'Gain wide open under street lamps, streaks and all.', { gain: 20, noise: 1.2, exposure: -.6, smear: .8, bloom: .8, haze: .65, soft: .35, corner: .6, vig: .5, wb: -.12, tint: .12, awb: 0, sat: 1.1, black: .05, contrast: .5, luma: 240, bleed: .7, shadow: .7, tapenoise: .38, headsw: .12 });
  look('nightshot', 'Infrared Night', 'Green infrared picture lit by a small lamp on the camera.', { sensor: 3, spot: .8, gain: 22, noise: 1.3, haze: .55, soft: .4, corner: .6, bloom: .6, smear: .3, contrast: .35, detail: .5, luma: 270, black: .03, tapenoise: .3, headsw: 0 });
  look('skate', 'Skate Tape', 'Screw-on fisheye with black corners and punchy colour.', { barrel: .85, corner: .75, soft: .15, ca: .8, vig: .2, haze: .3, detail: .75, sat: 1.15, contrast: .45, format: 'hi8', luma: 240, bleed: .4, tapenoise: .18, noise: .35, wb: -.05, tint: -.1, headsw: 0, smear: .45, motion: 1 }, '4:3');
  look('mini-digital', 'Early Digital Tape', 'Turn-of-the-century digital camcorder: crisp outlines, small blocks, thin colour.', { tape: 4, luma: 440, bleed: .5, slip: 0, detail: 1.25, haze: .16, soft: .1, corner: .3, tapenoise: 0, jitter: 0, headsw: 0, dropouts: 0, compress: .55, noise: .45, sat: .78, wb: -.16, tint: -.06, awb: .1, knee: .1, contrast: .42, smear: .5 });
  look('digital-dusk', 'Digital Dusk', 'Early digital tape in fading light, blue and noisy.', { tape: 4, luma: 420, bleed: .7, slip: 0, detail: .7, haze: .55, soft: .35, corner: .5, tapenoise: 0, jitter: 0, headsw: 0, dropouts: 0, compress: .6, gain: 18, noise: 1, wb: -.3, awb: .1, sat: .85, shadow: .5, smear: .6, bloom: .5, contrast: .3 });
  look('digital-dropout', 'Dirty Digital Tape', 'Clogged heads on digital tape, blocks falling out.', { tape: 4, luma: 440, slip: 0, detail: .8, haze: .3, tapenoise: 0, jitter: 0, headsw: 0, dropouts: .95, compress: .85, sat: 1.05, contrast: .3 });
  look('long-play', 'Six Hour Tape', 'Slowest tape speed, recorded over many times.', { tape: 3, luma: 230, tapenoise: .42, bleed: .8, slip: .6, jitter: .45, dropouts: .3, headsw: .3, sat: .85, haze: .4, wb: .12, detail: .6 });
  look('copy-of-copy', 'Copy of a Copy', 'Four trips through home recorders: smeared, ringing, drifting.', { gens: 4, luma: 240, bleed: .75, slip: .55, tapenoise: .38, jitter: .4, dropouts: .3, headsw: .3, detail: .75, sat: 1.05, contrast: .45, composite: .25, haze: .4, wb: .05 });
  look('bad-tracking', 'Bad Tracking', 'Worn rental tape with a torn noise band.', { tracking: .7, jitter: .6, dropouts: .6, tapenoise: .5, headsw: .55, gens: 2, bleed: .8, slip: .5, luma: 235, sat: 1.1, detail: .7 });
  look('attic-tape', 'Attic Tape', 'Decades in a box: weak colour, wobble and flakes of oxide.', { sat: .5, hue: 9, wb: .25, tint: .1, dropouts: .8, jitter: .5, tapenoise: .48, haze: .55, soft: .45, black: -.01, contrast: .08, headsw: .3, luma: 220, bleed: .85, gens: 2 });
  look('broadcast-tube', 'Studio Tube 1979', 'Three-tube studio camera: velvet tones, trails and dark rings round lights.', { sensor: 1, lag: .5, halo: .55, reg: .4, smear: 0, bloom: .7, haze: .5, soft: .3, corner: .4, knee: .8, wb: .18, sat: 1.05, hue: -4, contrast: .3, format: 'umatic', luma: 300, tape: 1, tapenoise: .18, composite: .65, bleed: .3, slip: .1, detail: .7, jitter: .05, dropouts: 0, headsw: 0, interlace: .4, motion: 2, noise: .5 }, '4:3');
  look('portable-tube', 'Shoulder Tube 1982', 'Early colour home camera: muddy greens, comet tails, slow picture.', { sensor: 1, lag: .8, halo: .5, reg: .3, smear: 0, bloom: .8, haze: .7, soft: .55, corner: .7, wb: .3, tint: -.25, awb: 0, sat: .72, hue: 6, contrast: .2, shadow: -.4, luma: 230, bleed: .75, slip: .5, tapenoise: .38, noise: .8, detail: .4, jitter: .25, vig: .45, interlace: .4, motion: 3 });
  look('stage-tube', 'Stage Lights', 'Concert on a tube camera, lamps burning trails across the dark.', { sensor: 1, lag: .95, halo: .85, reg: .5, smear: 0, bloom: 1, haze: .6, soft: .35, corner: .5, contrast: .6, black: .06, sat: 1.35, wb: .15, gain: 12, noise: .7, luma: 280, composite: .4, bleed: .55, motion: 8, interlace: 0, headsw: 0, tapenoise: .25 });
  look('antenna', 'Antenna Night', 'Off-air picture with ghosts, rainbows and crawling dots.', { tape: 0, ghost: .6, composite: 1, luma: 380, bleed: .35, slip: .2, tapenoise: .0, noise: .9, detail: .8, sat: 1.15, hue: -8, headsw: 0, dropouts: 0, jitter: .15, scan: .4, haze: .4 }, '4:3');
  look('security', 'Security Camera', 'Black and white shop camera on a worn time-lapse tape.', { sensor: 2, tape: 3, sat: 0, luma: 240, barrel: .4, corner: .7, soft: .4, haze: .4, detail: .85, gain: 18, noise: .8, contrast: .4, tapenoise: .4, jitter: .3, dropouts: .3, headsw: .2, smear: .7, bloom: .5, vig: .4, interlace: 0 }, '4:3');
  look('security-colour', 'Parking Lot', 'Cheap colour security camera, sickly balance and heavy wear.', { tape: 3, luma: 220, barrel: .4, corner: .75, soft: .5, haze: .5, wb: .1, tint: -.4, awb: 0, sat: .6, gain: 18, noise: 1, detail: .9, tapenoise: .42, jitter: .3, bleed: .9, smear: .6, gens: 2, shadow: -.4, vig: .4, headsw: .2, interlace: 0 }, '4:3');
  look('toy-mono', 'Toy Camcorder', 'Tiny black and white picture squeezed onto a music cassette.', { sensor: 2, sat: 0, lines: 120, luma: 88, detail: 1.2, contrast: .75, haze: .5, soft: .2, corner: .3, noise: .9, tapenoise: .45, jitter: .5, dropouts: .3, lag: .55, headsw: 0, interlace: 0, smear: .2, gain: 12, black: .05, bloom: .5, vig: .35, bleed: .3 }, '4:3');
  look('bw-tube', 'Moon Room', 'Old black and white tube: glowing whites, inky rings, long ghosts.', { sensor: 1, sat: 0, lag: .9, halo: .8, smear: 0, bloom: .9, haze: .85, soft: .6, corner: .75, contrast: .55, black: .05, vig: .6, luma: 220, tapenoise: .35, noise: .9, detail: .5, tape: 0, scan: .35, jitter: .15, headsw: 0, motion: 5, interlace: 0, knee: .3, shadow: 0 });

  // Looks led by the format. Each sets causes: which carrier, how much of it came back, and what the deck did with it.
  look('hi8-daylight', 'Hi8 Daylight', 'High-band small tape on a clear day: fine detail, soft glow, light grain.', { format: 'hi8', luma: 255, haze: .45, soft: .22, corner: .6, vig: .15, bloom: .4, wb: .08, tint: .06, sat: 1.02, contrast: .32, detail: .5, bleed: .42, slip: .2, tapenoise: .3, dropouts: .12, jitter: .12, headsw: .1, peak: .3, shadow: .15 });
  look('hi8-night', 'Hi8 Night', 'High-band tape after dark, gain up, sparkle in the blacks and lamps swimming in haze.', { format: 'hi8', luma: 240, haze: .75, soft: .4, corner: .75, bloom: .8, smear: .6, gain: 20, noise: 1.05, exposure: -.3, wb: .18, awb: .05, tint: .14, sat: 1.05, contrast: .4, black: .05, shadow: .55, tapenoise: .6, rf: .22, dropouts: .3, bleed: .6, headsw: .15, vig: .4, peak: .25 });
  look('eight-86', 'Small Tape 1986', 'First-years 8 mm tape: butter-soft, brown-gold and gently streaked.', { format: 'video8', luma: 220, haze: .72, soft: .5, corner: .9, vig: .4, ca: .4, bloom: .5, wb: .34, tint: .08, awb: .05, sat: .84, contrast: .3, black: .04, shadow: .22, detail: .7, bleed: .65, slip: .45, tapenoise: .5, dropouts: .28, jitter: .28, headsw: .18, heads: .2, noise: .6 });
  look('eight-pool', 'Summer 1989', 'Faded 8 mm holiday, milky blues and pale skin.', { format: 'video8', luma: 235, haze: .8, soft: .42, corner: .85, exposure: .3, bloom: .55, wb: -.05, tint: .2, awb: .1, sat: .74, contrast: .16, black: 0, shadow: .45, detail: .45, bleed: .55, tapenoise: .42, dropouts: .2, jitter: .2, heads: .15, headsw: .1 });
  look('beta-news', 'Evening News 1983', 'Small-cassette home recording of a bulletin, warm studio light and firm colour.', { format: 'beta', luma: 250, sensor: 1, lag: .25, halo: .3, reg: .2, smear: 0, haze: .42, soft: .25, corner: .35, wb: .2, tint: .1, sat: 1.12, contrast: .36, black: .03, detail: .8, composite: .55, bleed: .5, slip: .3, tapenoise: .34, dropouts: .15, jitter: .15, headsw: .12, interlace: .4, motion: 1 }, '4:3');
  look('beta-93', 'Late Film Off Air', 'Recorded from the aerial at night: ghost, rainbows and a deep velvet black.', { format: 'beta', luma: 235, haze: .5, soft: .38, corner: .5, ghost: .35, composite: .85, wb: .1, sat: .95, contrast: .5, black: .055, shadow: .4, bleed: .6, slip: .35, tapenoise: .42, dropouts: .25, jitter: .22, headsw: .15, vig: .35, detail: .5 }, '4:3');
  look('umatic-news', 'News Report', 'Three-quarter-inch field tape: solid colour, hard outlines, a flicker of heads.', { format: 'umatic', luma: 262, sensor: 1, lag: .35, halo: .45, reg: .3, smear: 0, haze: .3, soft: .16, corner: .3, exposure: .1, wb: .05, tint: -.08, awb: .05, sat: 1.05, contrast: .5, black: .02, detail: 1.05, composite: .8, bleed: .4, slip: .5, tapenoise: .42, dropouts: .35, jitter: .1, headsw: .16, heads: .4, noise: .7, interlace: .4, motion: 2 }, '4:3');
  look('umatic-art', 'Gallery Tape', 'Third-generation art-school cassette: burnt colour, soft ringing, red running.', { format: 'umatic', luma: 235, gens: 3, sensor: 1, lag: .6, halo: .5, reg: .5, smear: 0, haze: .6, soft: .4, corner: .5, wb: .16, tint: .22, awb: 0, sat: 1.35, contrast: .5, black: .05, detail: .6, composite: .6, bleed: .7, slip: .6, tapenoise: .32, dropouts: .3, jitter: .15, heads: .3, headsw: .15, interlace: .3, motion: 3 });
  look('vhs-first', 'Fresh Cassette', 'First recording on a new tape: full colour, mild hiss, rounded edges.', { luma: 245, haze: .4, soft: .28, corner: .5, wb: .14, sat: 1.05, contrast: .34, black: .025, detail: .6, bleed: .5, slip: .3, tapenoise: .3, dropouts: .05, jitter: .15, headsw: .12, peak: .3, nr: .45 });
  look('vhs-ep', 'Slow Speed', 'Eight hours on one tape: narrow tracks, crawling streaks, colour leaking in from next door.', { tape: 3, luma: 225, crosstalk: .7, haze: .48, soft: .36, corner: .55, wb: .16, sat: 1, contrast: .3, black: .02, bleed: .75, slip: .5, tapenoise: .55, dropouts: .3, jitter: .4, headsw: .3, heads: .35, detail: .7, nr: .15 });
  look('vhs-rental', 'Rental Tape', 'Played three hundred times: scratched, chewed at the edges, whites sparkling.', { luma: 235, gens: 2, wear: .6, dropouts: .62, doc: .55, tapenoise: .5, rf: .15, jitter: .32, headsw: .4, heads: .3, sat: 1.18, wb: .12, contrast: .48, black: .04, haze: .35, soft: .3, corner: .4, bleed: .7, slip: .45, detail: .6 }, '4:3');
  look('compact-crease', 'Creased Camcorder Tape', 'Compact cassette that got chewed once. The scar keeps coming back.', { format: 'vhsc', crease: .85, luma: 235, haze: .58, soft: .4, corner: .7, wb: .24, tint: .1, sat: .92, contrast: .28, black: .03, bleed: .6, slip: .4, tapenoise: .45, dropouts: .45, jitter: .4, headsw: .25, wear: .2, bloom: .45 });
  look('compact-garden', 'Garden Party', 'Compact camcorder in dappled light, peachy and out of breath.', { format: 'vhsc', luma: 230, haze: .78, soft: .5, corner: .9, ca: .5, bloom: .6, exposure: .2, wb: .3, tint: .16, awb: .15, sat: .98, contrast: .36, black: .045, bleed: .6, slip: .35, tapenoise: .36, dropouts: .15, jitter: .3, headsw: .14, detail: .55, shadow: .2 });
  look('svhs-concert', 'Concert Tape', 'High-band cassette from the third row: hot lamps, black hall, singed edges.', { format: 'svhs', luma: 235, hot: .35, haze: .6, soft: .25, corner: .5, bloom: .9, smear: .7, gain: 16, noise: .9, exposure: -.2, wb: .22, awb: 0, tint: .16, sat: 1.35, contrast: .62, black: .06, shadow: .5, bleed: .6, slip: .3, tapenoise: .5, rf: .1, dropouts: .2, jitter: .12, headsw: .15, detail: .7, peak: .4 });
  look('quad-1968', 'Studio 1968', 'Two-inch studio tape: four heads, four slightly different bands of colour.', { format: 'quad', sensor: 1, lag: .45, halo: .6, reg: .55, smear: 0, luma: 235, haze: .5, soft: .3, corner: .4, bloom: .6, wb: .2, tint: -.06, awb: 0, sat: 1.22, contrast: .36, black: .03, knee: .8, heads: .5, tapenoise: .5, dropouts: .3, jitter: .1, headsw: 0, detail: .8, bleed: .45, slip: 0, noise: .8, interlace: .3, motion: 2 }, '4:3');
  look('inch-1981', 'Music Show 1981', 'One-inch broadcast tape: glossy, saturated, dots creeping along every edge.', { format: 'typec', tv: 1, sensor: 1, lag: .5, halo: .6, reg: .25, smear: 0, bloom: .8, luma: 245, haze: .55, soft: .2, corner: .3, wb: .1, tint: .14, awb: 0, sat: 1.4, contrast: .52, black: .04, detail: .75, bleed: .4, slip: 0, tapenoise: .25, dropouts: .05, jitter: .03, headsw: 0, heads: .1, noise: .45, interlace: .3, motion: 5 }, '4:3');
  look('reel-1970', 'Reel to Reel 1970', 'Half-inch black and white portable: wavering lines, bright trails, chalky grey.', { format: 'reel', sensor: 1, sat: 0, lag: .8, halo: .75, reg: 0, smear: 0, bloom: .8, luma: 225, haze: .65, soft: .5, corner: .75, vig: .5, contrast: .38, black: .02, tapenoise: .5, dropouts: .45, jitter: .5, headsw: .5, heads: .4, noise: 1, detail: .7, interlace: 0, motion: 4, wear: .25, shadow: 0 }, '4:3');
  look('reel-protest', 'Street Reel', 'Second copy of a street documentary, contrast gone hard and whites breaking up.', { format: 'reel', sensor: 1, sat: 0, gens: 2, lag: .6, halo: .7, smear: 0, luma: 235, haze: .4, soft: .35, corner: .6, vig: .45, contrast: .8, black: .07, exposure: .2, hot: .55, rf: .2, tapenoise: .5, dropouts: .55, jitter: .4, headsw: .5, heads: .3, noise: 1, detail: 1, interlace: 0, motion: 3, shadow: 0 }, '4:3');
  look('paused', 'Paused Tape', 'One field held by a parked head: doubled lines and a trembling bar.', { transport: 1, luma: 230, haze: .5, soft: .35, corner: .55, wb: .18, sat: .95, contrast: .32, bleed: .65, slip: .4, tapenoise: .5, dropouts: .2, jitter: .3, headsw: .25, heads: .4, wear: .2, detail: .6 });
  look('search', 'Fast Search', 'Picture search: heads racing across tracks, bars of snow between slices.', { transport: 2, luma: 225, haze: .45, soft: .35, corner: .5, wb: .1, sat: .95, contrast: .35, bleed: .7, slip: .4, tapenoise: .5, dropouts: .3, jitter: .4, headsw: .35, detail: .6 });
  look('rewind', 'Rewind', 'Rewinding with the picture on: slanted slices, white noise bars, colour dropping out.', { transport: 3, weakc: .45, luma: 215, haze: .42, soft: .32, corner: .5, wb: -.05, sat: .9, contrast: .42, bleed: .75, slip: .5, tapenoise: .6, dropouts: .4, jitter: .55, headsw: .4, heads: .3, detail: .7 });
  look('tape-ends', 'End of the Recording', 'The recording runs out halfway down and blank tape hisses below.', { blank: .3, luma: 235, haze: .55, soft: .4, corner: .65, wb: .24, sat: .92, contrast: .28, bleed: .6, slip: .4, tapenoise: .45, dropouts: .3, jitter: .35, headsw: .2, rf: .1 });
  look('colour-killer', 'Lost Colour', 'Colour signal so faint the set keeps giving up on it.', { weakc: .78, luma: 230, haze: .55, soft: .4, corner: .65, wb: .2, sat: 1.15, contrast: .3, bleed: .75, slip: .5, tapenoise: .5, dropouts: .3, jitter: .3, headsw: .25, crosstalk: .5, gens: 2 });
  look('weak-tape', 'Fading Signal', 'So little left on the tape that bright edges tear and everything sparkles.', { rf: .62, hot: .35, wear: .4, luma: 235, haze: .5, soft: .35, corner: .6, wb: .06, tint: .1, sat: .85, contrast: .4, black: .04, bleed: .7, slip: .5, tapenoise: .5, dropouts: .4, jitter: .35, headsw: .3, heads: .4, doc: .2 });
  look('europe-91', 'Holiday Abroad', 'European colour system on 8 mm: steady hues, gentle fade, soft sea light.', { format: 'video8', std: 1, hue: 24, luma: 245, haze: .68, soft: .4, corner: .75, exposure: .15, wb: -.04, tint: .04, sat: 1.05, contrast: .3, black: .03, shadow: .25, bleed: .5, tapenoise: .34, dropouts: .12, jitter: .15, headsw: .1, detail: .5, bloom: .45 });
  // One early 1980s tape in four states: a three-tube shop camera, copied over and over, cleaned by a noise reducer. The grey
  // drift, blacks, detail and outlines were fitted to measurements of such a recording; the exact machines are not known.
  const store = { sensor: 1, lag: .35, halo: .15, reg: .15, smear: 0, interlace: 0, haze: .26, soft: .55, corner: .45, vig: .12, ca: .2, glare: .3, bloom: .45, exposure: .4, gain: 14, noise: .5, red: .62, btube: -.37, bcurve: .33, bblack: .6, gblack: -.15, gclip: .11, breg: .65, wb: 0, tint: .03, awb: .35, sat: .93, shadow: 0, contrast: .3, black: .02, knee: .45, detail: .7, outline: 2, lift: .3, luma: 112, bleed: .6, slip: .5, tapenoise: .14, gens: 3, dropouts: 0, jitter: .015, headsw: 0, heads: 0, crosstalk: .1, nr: .4, peak: .05, ring: .45, clean: 1, border: .45 };
  look('department-store', 'Department Store 1981', 'Early 80s shop tape: yellow walls, olive skin, soft glowing whites and hair like brush strokes.', store, '4:3');
  look('lilac-street', 'Lilac Street 1981', 'The same camera outdoors, where green gives up first and a pale sky turns lilac.', { ...store, red: .7, btube: .15, bcurve: .18, bblack: .25, gblack: -.3, gcurve: .08, gclip: .8, tint: .05, wb: 0, awb: 0, breg: .3, exposure: .15, sat: 1.05, lift: .35, vig: .25, contrast: .4, glare: .35 }, '4:3');
  look('violet-copy', 'Violet Copy', 'Two copies further on: everything melted, shadows violet, sunlight orange.', { ...store, red: .35, soft: 1, corner: .6, haze: .35, luma: 75, bleed: .9, slip: .7, gens: 5, btube: -.25, bcurve: .3, bblack: .95, gblack: -.7, gcurve: .05, gclip: .25, wb: .12, awb: 0, sat: 1.3, lift: .4, contrast: .2, exposure: .05, detail: .35, outline: 3, glare: .5, breg: .8, jitter: .06 }, '4:3');
  look('torn-store', 'Torn Department Tape', 'The shop tape with a tracking tear: a washed lilac band full of black dashes, sliding sideways.', { ...store, tear: 1 }, '4:3');
})();
