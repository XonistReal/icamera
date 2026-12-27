// Analog circuit bending: camera -> full composite video line (sync, burst, picture) -> bent processor -> a monitor
// that has to find sync, black and colour again in whatever is left. Nothing is overlaid: tearing, rolling and
// colour swings come out of the sync separator, clamp and burst detector reading a damaged signal.
// Published figures: four samples per colour cycle at 14.318 MHz, 910 samples a line with 758 of picture, sync at
// -40 IRE, burst 40 IRE peak to peak. Loop speeds, separator margins and all bend strengths are tuned by eye.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const k = (group, key, label, min, max, step, def, help) => ({ group, key, label, min, max, step, def, help });
  const s = (group, key, label, options, def, help) => ({ group, key, label, options, def, help });
  const formats = () => { const f = IC.engines.tape && IC.engines.tape.formats; return f && f.length ? f.map((x, i) => [x.key ?? i, x.label]) : [['vhs', 'VHS'], ['hi8', 'Hi8'], ['beta', 'Betamax']]; };
  const controls = [
    k('Enhancer', 'edge', 'Enhancer', 0, 1, .01, 0, 'Boosts fast changes in brightness, so outlines overshoot and glow.'),
    k('Enhancer', 'ring', 'Enhancer feedback', 0, 1, .01, 0, 'Feeds the enhancer into itself. Edges ring like a bell, and near the top it sings by itself along every line.'),
    k('Enhancer', 'pitch', 'Ringing pitch', .1, 1.7, .01, .5, 'How fast the ringing swings. Near the top it reaches the colour frequency and turns into colour.'),
    k('Brightness', 'gain', 'Video gain', -1, 2, .05, 0, 'Turns the brightness signal up before everything else, in stops.'),
    k('Brightness', 'bias', 'Bias', -.5, .5, .01, 0, 'Slides the whole picture up or down on the transistor.'),
    k('Brightness', 'clip', 'Diode clip', 0, 1, .01, 0, 'Two diodes squash the brightness flat at top and bottom.'),
    k('Brightness', 'fold', 'Wave folder', 0, 1, .01, 0, 'Brightness that goes past the rail comes back down, again and again.'),
    k('Brightness', 'solar', 'Solarise', 0, 1, .01, 0, 'The bright half of the picture turns negative.'),
    k('Colour', 'sat', 'Colour gain', 0, 4, .05, 1, 'Turns the colour signal up until the amplifier overloads.'),
    k('Colour', 'hue', 'Colour phase', -180, 180, 1, 0, 'Turns every colour round the wheel.'),
    k('Colour', 'burst', 'Burst level', 0, 2, .01, 1, 'Strength of the colour reference. Weak burst makes the set turn colour up, then lose it.'),
    k('Colour', 'tintin', 'Colouriser', 0, 1, .01, 0, 'Gives each brightness step its own colour.'),
    k('Colour', 'bands', 'Colouriser steps', 2, 9, 1, 5, 'How many steps of brightness the colouriser can tell apart.'),
    k('Colour', 'spread', 'Colouriser spread', -1.5, 1.5, .01, .6, 'How far round the colour wheel the steps reach.'),
    k('Colour', 'start', 'Colouriser start', -180, 180, 1, 0, 'Which colour the darkest step gets.'),
    k('Keyer', 'key', 'Keyer', 0, 1, .01, 0, 'Cuts out everything brighter than the threshold and fills it with something else.'),
    k('Keyer', 'level', 'Key threshold', -.2, 1.2, .01, .5, 'The brightness at which the keyer switches.'),
    s('Keyer', 'fill', 'Key fill', [[0, 'Flat colour'], [1, 'Late copy'], [2, 'Last frame'], [3, 'Negative'], [4, 'Black']], 0, 'What shows through the key.'),
    k('Keyer', 'fillhue', 'Fill colour', -180, 180, 1, 0, 'Colour of the flat fill.'),
    k('Dirty mixer', 'mix', 'Dirty mix', 0, 1, .01, 0, 'Joins two signals with plain wire. Both bring their own sync, and near the middle they fight.'),
    s('Dirty mixer', 'mixwith', 'Mix with', [[0, 'Late copy'], [1, 'Last frame']], 0, 'The second signal.'),
    k('Dirty mixer', 'late', 'Copy lateness', -1, 1, .01, .1, 'How far the second signal is out of step along the line.'),
    k('Dirty mixer', 'latev', 'Copy height', -1, 1, .01, 0, 'How far the second signal is out of step down the picture.'),
    k('Feedback', 'loop', 'Feedback', 0, 1, .01, 0, 'The picture goes back in and round again. Always held below runaway.'),
    k('Feedback', 'zoom', 'Loop zoom', -1, 1, .01, 0, 'Each trip round makes the picture a little bigger or smaller.'),
    k('Feedback', 'shiftx', 'Loop drift sideways', -1, 1, .01, 0, 'Each trip round moves the picture sideways.'),
    k('Feedback', 'shifty', 'Loop drift up and down', -1, 1, .01, 0, 'Each trip round moves the picture up or down.'),
    k('Feedback', 'spin', 'Loop turn', -1, 1, .01, 0, 'Each trip round turns the picture a little.'),
    k('Feedback', 'loophue', 'Loop colour turn', -180, 180, 1, 0, 'Each trip round shifts the colours.'),
    k('Sync', 'sync', 'Sync level', 0, 1.5, .01, 1, 'Depth of the sync pulses. When weak, dark parts of the picture get mistaken for sync and lines hook sideways.'),
    k('Sync', 'hhold', 'Horizontal hold', -1, 1, .01, 0, 'Detunes the line oscillator. It leans first, then lets go.'),
    k('Sync', 'vhold', 'Vertical hold', -1, 1, .01, 0, 'Detunes the frame oscillator until the picture rolls.'),
    k('Sync', 'grip', 'Line lock', 0, 1, .01, .4, 'Low is a slow, heavy flywheel with long bends. High grabs every line and shakes.'),
    k('Sync', 'restore', 'Black restore', 0, 1, .01, .7, 'How firmly the set finds black again on every line. Low lets hum and bends shade the picture.'),
    k('Oscillators', 'oscs', 'Slow oscillator', .02, 6, .01, .3, 'Swings per second.'),
    k('Oscillators', 'oscl', 'Line oscillator', .25, 40, .01, 3, 'Swings along each line. Off a whole number it makes slanted bars.'),
    k('Oscillators', 'delay', 'Delay', .1, 12, .05, 1.5, 'Length of the short delay, in millionths of a second. A whole picture line is about 53.'),
    k('Tape', 'before', 'Tape before', 0, 1, .01, 0, 'The camera picture comes off a tape before it is bent. Higher is more worn.'),
    k('Tape', 'after', 'Tape after', 0, 1, .01, 0, 'The bent picture is recorded again. Higher is more worn.'),
    s('Tape', 'format', 'Tape format', formats(), formats()[0][0], 'Which kind of tape is used before or after.'),
    s('Monitor', 'tube', 'Screen', [[0, 'Colour'], [1, 'Green'], [2, 'Amber'], [3, 'Blue white'], [4, 'Grey']], 0, 'Colour of the screen phosphor.'),
    k('Monitor', 'soft', 'Softness', 0, 1, .01, .3, 'Less detail gets through to the screen.'),
    k('Monitor', 'glow', 'Glow', 0, 1, .01, .3, 'Bright parts overdrive the screen and spread.'),
    k('Monitor', 'scan', 'Scan lines', 0, 1, .01, .15, 'Gaps between the lines the beam draws.'),
    k('Monitor', 'gap', 'Line spacing', 1, 8, 1, 1, 'Draw only every second, third or later line, so single lines can be seen bending.'),
    k('Monitor', 'bright', 'Screen brightness', .4, 2, .01, 1, 'Final brightness.'),
  ];
  const DEF = {}; for (const c of controls) DEF[c.key] = c.def;
  const P = (key, label, help, color) => ({ key, label, help, ...(color && { color }) });
  const outs = [
    P('luma', 'Brightness', 'The brightness signal.', '#f4f1e4'), P('chroma', 'Colour', 'The colour signal, riding on its carrier.', '#ff6fa3'), P('comp', 'Whole video', 'Brightness, colour and sync together.', '#ffd257'), P('line', 'Last line', 'Brightness from one line above.', '#cfd6dc'),
    P('late', 'Delayed', 'Brightness a few millionths of a second late. Set by Delay.', '#9fc3ff'), P('edges', 'Edges', 'Only the fast changes in brightness.', '#ffffff'), P('sync', 'Sync pulses', 'The pulses that start every line and frame.', '#ff5b4a'), P('sub', 'Colour carrier', 'The steady tone colour is measured against.', '#c78bff'),
    P('avg', 'Average light', 'How bright the whole picture is.', '#ffb27a'), P('last', 'Last frame', 'What came out one frame ago: a feedback loop.', '#54e0c7'), P('hum', 'Mains hum', 'A slow wave crawling up the picture.', '#8a6a4f'), P('slow', 'Slow oscillator', 'A slow swing in time.', '#7be07b'),
    P('fast', 'Line oscillator', 'A tone locked near the line rate: bars and slants.', '#3fa9ff'), P('field', 'Frame ramp', 'A steady slope from top to bottom.', '#b8c94b'), P('noise', 'Noise', 'Hiss from an open input.', '#8d949b'), P('ramp', 'Line ramp', 'A steady slope from left to right.', '#5fd0ff'),
  ];
  const ins = [
    P('luma', 'Brightness amp', 'Added to the picture brightness. Sync is put back afterwards.'), P('chroma', 'Colour amp', 'Pushes the colour stage off balance, so the signal comes out coloured.'), P('comp', 'Video out', 'Straight onto the output, sync and all.'), P('sync', 'Sync separator', 'Confuses the part that finds each line, so lines slide.'),
    P('hdef', 'Sideways coil', 'Bends the beam left and right.'), P('vdef', 'Up and down coil', 'Bends the beam up and down.'), P('phase', 'Colour phase', 'Turns the colours round the wheel.'), P('clamp', 'Black clamp', 'Moves what the screen thinks is black.'),
    P('gain', 'Gain', 'Turns the whole signal up and down, sync too.'), P('key', 'Keyer', 'Pushes the keyer over its threshold.'), P('red', 'Red gun', 'Straight onto the red gun.'), P('green', 'Green gun', 'Straight onto the green gun.'), P('blue', 'Blue gun', 'Straight onto the blue gun.'),
  ];
  const OI = {}, II = {}; outs.forEach((o, i) => { OI[o.key] = i; }); ins.forEach((o, i) => { II[o.key] = i; });

  // Camera picture to brightness and two colour signals on the line raster.
  const SRC = `uniform sampler2D t;uniform vec2 foot;uniform int n,yuv,rgb;void main(){vec3 c=vec3(0.);float q=1./float(n);for(int y=0;y<n;y++)for(int x=0;x<n;x++)c+=texture(t,uv+((vec2(x,y)+.5)*q-.5)*foot).rgb;
c*=q*q;if(yuv+rgb>0){o=vec4(c,1.);return;}float y=dot(c,vec3(.299,.587,.114));o=vec4(y,.492*(c.b-y),.877*(c.r-y),1.);}`;
  // Average light going in (red) and coming out (green). A limiter on the feedback path uses both, so a loop breathes instead of sticking at white or black.
  const METER = 'uniform sampler2D t,prev,last;uniform vec4 act;uniform float k;void main(){vec2 s=vec2(0.);for(int i=0;i<100;i++){vec2 p=(vec2(i%10,i/10)+.5)*.1;s+=vec2(texture(t,p).r,dot(clamp(texture(last,act.xy+p*act.zw).rgb,0.,1.),vec3(.3,.59,.11)));}s*=.01;vec2 q=texture(prev,vec2(.5)).rg;o=vec4(mix(q.r,s.r,k),k<1.?mix(q.g,s.g,.3):s.r,0.,1.);}';
  // Line layout, in samples: G=(sync width, burst start, burst length, picture start), H=(picture width, line length, picture lines, all lines).
  const LAY = IC.GLSL + `uniform vec4 G,H;uniform int frame;
float car(float x,float L,float a){return sin(1.5707963*mod(x+mod(H.y*L,4.)+2.*float(frame&1),4.)+a);}
float gate(float x,float L){return L<H.z&&L>=0.?smoothstep(G.w-1.,G.w+2.,x)*(1.-smoothstep(G.w+H.x-3.,G.w+H.x,x)):0.;}
float pulse(float x,float L){float v=L-H.z;return v>=3.&&v<7.?1.-smoothstep(H.y*.93,H.y*.93+3.,x)*(1.-smoothstep(H.y-3.,H.y,x)):smoothstep(-2.,1.,x)*(1.-smoothstep(G.x-1.,G.x+2.,x))+smoothstep(H.y-2.,H.y+1.,x);}
`;
  // The encoder: brightness with sync in red, colour on its carrier with burst in green.
  const WAVE = LAY + `uniform sampler2D t;uniform float sync,burst;
void main(){float x=floor(gl_FragCoord.x),L=floor(gl_FragCoord.y),g=gate(x,L);float y=0.,c=0.;
if(g>0.){vec2 q=vec2((x-G.w+.5)/H.x,(L+.5)/H.z),d=vec2(1./H.x,0.);y=.6*texture(t,q).r+.2*(texture(t,q+d).r+texture(t,q-d).r);
vec2 a=texture(t,q).yz*.22;a+=.2*(texture(t,q+1.6*d).yz+texture(t,q-1.6*d).yz)+.13*(texture(t,q+3.7*d).yz+texture(t,q-3.7*d).yz)+.06*(texture(t,q+6.*d).yz+texture(t,q-6.*d).yz);
c=(a.x*car(x,L,0.)+a.y*car(x,L,1.5707963))*g;y*=g;}
y-=.4*sync*pulse(x,L);float b=x-G.y;if(b>=0.&&b<G.z&&(L<H.z||L>=H.z+7.))c-=.2*burst*car(x,L,0.)*smoothstep(0.,3.,b+.5)*smoothstep(0.,3.,G.z-b-.5);
o=vec4(y,c,g,1.);}`;

  // Every solder point, worked out at one moment of the signal. Coupling capacitors take the average out of the picture signals.
  const POINTS = LAY + `uniform sampler2D W,last,met;uniform vec4 M[52],use[4],loopA,loopB;uniform float dl,rs,rl,time,have;uniform int seed;
vec4 wv(float x,float L){if(x<0.){x+=H.y;L-=1.;}else if(x>=H.y){x-=H.y;L+=1.;}L=mod(L,H.w);return texture(W,vec2((x+.5)/H.y,(L+.5)/H.w));}
// One trip round the loop: the last picture out, put back a little moved, turned and recoloured.
vec3 loopRGB(float x,float L){if(have<.5)return vec3(0.);vec2 a=vec2(loopB.w,1.),q=(vec2((x-G.w+.5)/H.x,(L+.5)/H.z)-.5)*a;q=mat2(loopA.x,loopA.y,-loopA.y,loopA.x)*q/a+.5+loopA.zw;
if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return vec3(0.);return clamp(texture(last,vec2((G.w+q.x*H.x)/H.y,q.y*H.z/H.w)).rgb,0.,1.);}
vec2 loopYC(float x,float L){vec3 r=loopRGB(x,L);float y=dot(r,vec3(.299,.587,.114));vec2 a=vec2(.492*(r.b-y),.877*(r.r-y)),me=texture(met,vec2(.5)).rg;float lim=(1.-.8*smoothstep(.62+.3*me.r,.72+.3*me.r,me.g))*(.25+.75*smoothstep(.1,.45,me.g/max(me.r,.02)));y*=lim;a*=lim;a=mat2(loopB.x,loopB.y,-loopB.y,loopB.x)*a;return vec2(y,a.x*car(x,L,0.)+a.y*car(x,L,1.5707963));}
vec4 p0,p1,p2,p3;vec2 lp;
void points(float x,float L,vec4 w){lp=vec2(0.);float g=w.z;
p0=vec4(w.x-.38*g,w.y*2.,w.x+w.y-.3*g,use[0].w>0.?wv(x,L-1.).x-.38*g:0.);
p1=vec4(use[1].x>0.?wv(x-dl,L).x-.38*g:0.,use[1].y>0.?2.2*(w.x-wv(x-3.,L).x):0.,pulse(x,L),.5*car(x,L,0.));
if(use[2].y>0.)lp=loopYC(x,L);float f=L/H.w,l=x/H.y;
p2=vec4(texture(met,vec2(.5)).r*2.-.8,lp.x+lp.y-.12*g,.8*sin(6.2831853*(f+time*.23))+.25*sin(12.566371*(f+time*.23)+1.),sin(6.2831853*rs*(time+f*.0166)));
float r=rand3(ivec2(int(x),int(L)),seed).x-.5,r2=rand3(ivec2(int(x)/9,int(L)),seed^77).x-.5;
p3=vec4(sin(6.2831853*(rl*l+fract(rl)*L+time*.37)),2.*L/H.z-1.,1.1*r+.9*r2,2.*(x-G.w)/H.x-1.);}
float pin(int i){i*=4;return dot(M[i],p0)+dot(M[i+1],p1)+dot(M[i+2],p2)+dot(M[i+3],p3);}
`;
  // The keyer leaks a little of the live picture, so a loop through it cannot lock on black.
  // The bent processor. Red: video out. Green: what the sync separator hears. Blue: colour phase push. Alpha: black push.
  const BEND = POINTS + `uniform vec4 enh,lum,tin,keyA,mixA;uniform vec2 mixB;uniform float sat,loop,fbw;uniform int fill,mixwith;
float fold(float v){v=abs(mod(v+1.,4.)-2.)-1.;return -v;}
float rail(float v){return v>1.1?1.1+.45*(1.-exp((1.1-v)/.45)):v<-.45?-.45-.35*(1.-exp((v+.45)/.35)):v;}
void main(){float x=floor(gl_FragCoord.x),L=floor(gl_FragCoord.y);vec4 w=wv(x,L);float g=w.z;points(x,L,w);float y=w.x,c=w.y;
if(g>0.){if(enh.x>0.){float a=y-.5*(wv(x-2.,L).x+wv(x+2.,L).x),b=y-.5*(wv(x-6.,L).x+wv(x+6.,L).x),v=y-wv(x,L-2.).x;float e=a*1.4+b*1.2+v*.5;y+=enh.x*2.6*e/(1.+.9*abs(e));}
if(enh.y>0.){float a=0.,pr=w.x,ph=enh.z*(1.+.12*(w.x-.4)),r=mix(.72,.985,sqrt(enh.y));for(int i=1;i<=14;i++){float t=float(i)*2.,q=wv(x-t,L).x;a+=(pr-q)*exp2(log2(r)*t)*cos(ph*(t-1.))*max(1.-t/30.,0.);pr=q;}
float t=x-G.w,sing=smoothstep(.55,1.,enh.y);a+=sing*.3*sin(enh.z*t+4.*w.x)*exp2(-t*.004*(1.2-enh.y));y+=1.5*enh.y*tanh(a*1.6);}
y=(y+pin(0)*1.6)*lum.x+lum.y;
if(lum.z>0.){float a=(y-.45)*(1.+4.*lum.z);y=mix(y,.45+.42*tanh(a*1.1),min(lum.z*2.,1.));}
if(lum.w>0.)y=mix(y,.5+.5*fold((y*2.-1.)*(1.+2.2*lum.w)),min(lum.w*3.,1.));
if(enh.w>0.)y=mix(y,1.-abs(2.*y-1.),enh.w);
y*=g;}
float ca=pin(1);c=c*(1.+1.5*clamp(ca,-1.2,2.))+.3*ca*car(x,L,2.2);if(g>0.)c*=sat;c=c/(1.+max(abs(c)-.35,0.)*1.1);
if(tin.x>0.&&g>0.){float n=tin.y,q=clamp(y,0.,.999)*n,f=fract(q),st=(floor(q)+smoothstep(.86,1.,f))/max(n-1.,1.);c=mix(c,.34*car(x,L,tin.w+6.2831853*tin.z*st)*smoothstep(-.05,.12,y),tin.x);y=mix(y,.1+.8*st,.45*tin.x);}
if(keyA.x>0.){float q=y+pin(9),m=keyA.x*smoothstep(-.03,.03,q-keyA.y);if(m>0.){vec2 z=vec2(.45*g,.36*car(x,L,keyA.z)*g);
if(fill==1){vec4 b=wv(x-mixB.x,L-mixB.y);z=b.xy;}else if(fill==2){z=loopYC(x,L);z.x=max(z.x,.25*y);}else if(fill==3)z=vec2(1.-y,-c);else if(fill==4)z=vec2(0.);y=mix(y,z.x,m);c=mix(c,z.y,m);}}
if(loop>0.&&g>0.){vec2 z=loopYC(x,L);y=mix(y,max(y*(1.-.25*loop),z.x*(.72+.25*loop)),min(1.,loop*4.));float m=smoothstep(-.08,.08,z.x*(.72+.25*loop)-y+.02);c=mix(c,z.y*.98,m*min(1.,loop*4.)*g);}
float v=(y+c)*(fbw<1.?mix(1.,fbw,g*smoothstep(.12,.35,texture(met,vec2(.5)).g)):1.)+pin(2)*.8; // room for a wired loop, given back when the picture goes dark
if(mixA.x>0.){float a=mixA.x,z;if(mixwith==1){vec2 q=loopYC(x,L);z=q.x+q.y-.4*pulse(x,L);}else{vec4 b=wv(x-mixB.x,L-mixB.y);z=b.x+b.y;}v=v*(1.-a)+z*a*1.15;}
v*=exp2(1.5*clamp(pin(8),-1.4,1.1));v=rail(v);o=vec4(v,v+pin(3)*.9,pin(6)*3.1415927,pin(7)*.55);}`;

  // The beam coils are slow, so what reaches them is averaged over a small area.
  const DEFL = POINTS + `void main(){vec2 s=vec2(0.),p=uv*H.yw;for(int i=0;i<6;i++){vec2 e=(vec2(i%3,i/3)-vec2(1.,.5))*vec2(5.,3.);float x=floor(p.x+e.x),L=floor(p.y+e.y);points(x,L,wv(x,L));s+=vec2(pin(4),pin(5));}o=vec4(s/6.,0.,1.);}`;
  const SMOOTH = 'uniform sampler2D t;uniform vec2 d;void main(){o=vec4(0.);float w=0.;for(int i=-5;i<=5;i++){float f=float(i),q=exp(-f*f*.09);o+=q*texture(t,uv+f*d);w+=q;}o/=w;}';

  // Sync separator, one dot per line: sits on the lowest level it sees and slices just above it. Finds the first falling edge near where one is due.
  const LINE = `uniform vec4 G,H;`;
  const SYNC = LINE + `uniform sampler2D B;float at(float x,float L){if(x<0.){x+=H.y;L-=1.;}return texture(B,vec2((x+.5)/H.y,(mod(L,H.w)+.5)/H.w)).g;}
void main(){float L=floor(gl_FragCoord.y),tip=9.,tp=9.;for(int i=0;i<48;i++){float x=(float(i)+.5)*H.y/48.;tip=min(tip,.5*(at(x,L)+at(x+2.,L)));tp=min(tp,at(x,L-1.));}
tip=mix(tip,max(tip,tp),.5);float cut=tip+.17,low=0.;for(int i=0;i<48;i++)low+=step(at((float(i)+.5)*H.y/48.,L),cut);
float e=0.,ok=0.,a=at(-72.,L);for(int i=1;i<=72;i++){float x=-72.+2.*float(i),b=at(x,L);if(a>=cut&&b<cut&&at(x+5.,L)<cut&&at(x+11.,L)<cut){e=x-2.+2.*(a-cut)/max(a-b,1e-4);ok=1.;break;}a=b;}
o=vec4(e,ok,low/48.,tip);}`;
  // The line oscillator: a flywheel run from the top of the frame, nudged by each edge it is given. Bends carry over from line to line because the flywheel has weight.
  const PLL = LINE + `uniform sampler2D S,prev;uniform float hh,grip,have;void main(){int L=int(gl_FragCoord.y),T=int(H.w);float f=0.,p=have>.5?texelFetch(prev,ivec2(0,T-1),0).x:0.,kp=mix(.05,.5,grip*grip),ki=kp*kp*.16;
for(int i=0;i<=L;i++){vec4 s=texelFetch(S,ivec2(0,i),0);float e=s.x-p;e-=H.y*floor(e/H.y+.5);float on=s.y*step(s.z,.6)*(1.-smoothstep(H.y*.16,H.y*.2,abs(e)));p+=hh*abs(hh)*22.+f+kp*e*on;f=clamp(f+ki*e*on,-2.5,2.5)*mix(.985,1.,on);}
o=vec4(p-H.y*floor(p/H.y+.5),f,0.,1.);}`;
  // Vertical oscillator, one dot: takes the longest low stretch for the frame pulse if it is clear enough.
  const VERT = LINE + `uniform sampler2D S,prev;uniform float vh,have,start,quick;void main(){int T=int(H.w);float best=0.,at=0.;for(int i=0;i<T;i++){float z=(texelFetch(S,ivec2(0,i),0).z+texelFetch(S,ivec2(0,(i+1)%T),0).z+texelFetch(S,ivec2(0,(i+2)%T),0).z)/3.;if(z>best+.02){best=z;at=float(i);}}
float sure=smoothstep(.5,.8,best),p=have>.5?texelFetch(prev,ivec2(0),0).x:start,e=at-(H.z+3.)-p;e-=H.w*floor(e/H.w+.5);
float hold=step(abs(vh)*1.6+.1,sure);p+=mix(vh*abs(vh)*22.+(1.-sure)*2.,e*mix(.5,1.,quick),hold);if(have<.5&&hold>.5)p=at-(H.z+3.);o=vec4(mod(p,H.w),sure,hold,1.);}`;
  // Black clamp and colour lock, one dot per line, read where the oscillator THINKS the back porch is.
  const BURST = LINE + `uniform sampler2D B,L0;uniform int frame;void main(){float L=floor(gl_FragCoord.y);vec2 b=vec2(0.);float k=0.,w=0.;
for(int j=0;j<7;j++){float l=L-float(j),p=texelFetch(L0,ivec2(0,int(mod(l,H.w))),0).x,x0=floor(p+G.y+2.),q=exp(-float(j)*.35);vec2 a=vec2(0.);float m=0.;
for(int i=0;i<32;i++){float x=x0+float(i),r=l;float z=floor(x/H.y);x-=z*H.y;r=mod(r+z,H.w);float v=texelFetch(B,ivec2(int(x),int(r)),0).r;int h=(int(x)+int(H.y)*int(r)+2*(frame&1))&3;a+=v*vec2(h==1?1.:h==3?-1.:0.,h==0?1.:h==2?-1.:0.);m+=v;}
b+=q*a/16.;if(j<3)k+=m/32.*(j==0?.6:.2);w+=q;}o=vec4(b/w,k,1.);}`;

  // The set: subtract black, notch out the carrier for brightness, multiply by the recovered carrier for colour.
  const DECODE = POINTS + `uniform sampler2D B,U,L0;uniform float hue,wide,trap,restore;uniform vec3 guns;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float x=floor(gl_FragCoord.x),L=floor(gl_FragCoord.y);int n=int(H.y),T=int(H.w);float ph=texelFetch(L0,ivec2(0,p.y),0).x;int l=x<ph-H.y*.1?(p.y+T-1)%T:p.y;
vec4 u=texelFetch(U,ivec2(0,l),0),me=texelFetch(B,p,0);vec2 c=vec2(0.);float y=0.,yw=0.;
for(int i=-8;i<=8;i++){int q=p.x+i,r=p.y;if(q<0){q+=n;r=(r+T-1)%T;}else if(q>=n){q-=n;r=(r+1)%T;}float v=texelFetch(B,ivec2(q,r),0).r,f=float(i);int h=(q+n*r+2*(frame&1))&3;
c+=v*(.5+.5*cos(f*.349))*vec2(h==1?1.:h==3?-1.:0.,h==0?1.:h==2?-1.:0.);
float k=exp(-f*f/wide);y+=k*v;yw+=k;}
// The trap: whatever of the carrier the brightness filter let through is rebuilt from the colour detector and taken away.
c*=2./9.;int h0=(p.x+n*p.y+2*(frame&1))&3;y=y/yw-trap*(h0==0?c.y:h0==1?c.x:h0==2?-c.y:-c.x)-u.z*restore-me.a;
// Automatic colour gain follows the burst; with no burst left the colour killer shuts colour off.
float am=length(u.xy);vec2 b=am>1e-4?-u.xy/am:vec2(1.,0.);c=vec2(c.x*b.x+c.y*b.y,c.y*b.x-c.x*b.y)*clamp(.2/max(am,.01),.45,2.6)*smoothstep(.012,.04,am);
float a=hue+me.b,cs=cos(a),sn=sin(a);c=vec2(c.x*cs-c.y*sn,c.x*sn+c.y*cs);c/=1.+max(length(c)-.4,0.)*1.2;
vec3 z=vec3(y+1.14*c.y,y-.395*c.x-.581*c.y,y+2.032*c.x);
if(dot(guns,guns)>0.){points(x,L,wv(x,L));z+=vec3(pin(10),pin(11),pin(12))*.7;}
o=vec4(clamp(z,-.2,1.7),1.);}`;
  const DOWN = 'uniform sampler2D t;uniform vec2 px;void main(){vec3 c=.25*(texture(t,uv+px).rgb+texture(t,uv-px).rgb+texture(t,uv+vec2(px.x,-px.y)).rgb+texture(t,uv+vec2(-px.x,px.y)).rgb);o=vec4(max(c,0.)*smoothstep(.25,1.1,max(c.r,max(c.g,c.b))),1.);}';
  // The tube face. Each spot of glass looks up which moment of which line the beam was on.
  const SCREEN = LINE + IC.GLSL + `uniform sampler2D D,L0,V,F,Q;uniform vec2 defl;uniform float glow,scan,gap,bright,wide,vert;uniform int tube,seed;uniform bool flat_;
vec2 where(float n,float hd){float L=mod(n,H.w),x=G.w+uv.x*H.x+texelFetch(L0,ivec2(0,int(L)),0).x+hd;float z=floor(x/H.y);return vec2((x-z*H.y)/H.y,(mod(L+z,H.w)+.5)/H.w);}
void main(){vec3 c,b;float s,f;
if(flat_){vec2 sz=vec2(textureSize(D,0));s=uv.y*sz.y-.5;f=fract(s);c=texture(D,vec2(uv.x,uv.y)).rgb;b=texture(Q,uv).rgb;c*=mix(1.,.55+.45*cos(6.2831853*f),scan);}
else{float v0=floor(texelFetch(V,ivec2(0),0).x+.5);vec2 d=vec2(0.);if(defl.x+defl.y>0.){vec2 e=vec2((G.w+uv.x*H.x)/H.y,mod(uv.y*H.z+v0,H.w)/H.w);d=texture(F,e).xy;d=vec2(d.x*H.x*.22,d.y*H.z*.2);}
s=(uv.y*H.z+d.y)/gap-.5;float n=floor(s);f=s-n;vec2 a=where((n+.5)*gap-.5+v0,d.x),e=where((n+1.5)*gap-.5+v0,d.x);vec3 p=texture(D,a).rgb,q=texture(D,e).rgb;
// Beam: a round spot that gets fatter when driven hard.
float lp=dot(max(p,0.),vec3(.33)),lq=dot(max(q,0.),vec3(.33)),wp=mix(5.5,1.6,clamp(lp,0.,1.)),wq=mix(5.5,1.6,clamp(lq,0.,1.));if(gap>1.5){wp*=3.;wq*=3.;}
vec3 lin=mix(p,q,f),beam=(p*exp(-f*f*wp)+q*exp(-(1.-f)*(1.-f)*wq))*(gap>1.5?1.25:1.1);c=mix(lin,beam,scan);if((s<-1.||s>H.z/gap)&&abs(d.y)>1.)c*=0.;b=texture(Q,a).rgb;}
c=max(c,0.)*bright;c+=b*glow*(.95-.5*min(c,1.));
if(tube>0){float y=dot(c,vec3(.299,.587,.114));vec3 k=tube==1?vec3(.2,1.,.38):tube==2?vec3(1.,.62,.12):tube==3?vec3(.66,.84,1.):vec3(1.);c=y*k+max(y-.75,0.)*.9*(1.-k);}
c=mix(c,1.-exp(-(c-.8)/.35)*.2,step(.8,c));c+=(rand3(ivec2(gl_FragCoord.xy),seed)-.5)/255.;o=vec4(clamp(c,0.,1.),1.);}`;

  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), rad = d => d * Math.PI / 180;
  function create(g) {
    let flip = 0, have = false, size = '', lastTime = 0, lastAt = 0, lastP = null, tape = null;
    // The same wires and nearly the same knobs: a look played live moves a little between the last frame and the photo.
    const alike = (a, b) => a && (a === b || (JSON.stringify(a.wires) === JSON.stringify(b.wires) && controls.every(c => { const x = a[c.key] ?? c.def, y = b[c.key] ?? c.def; return c.options ? x === y : Math.abs(x - y) <= .15 * (c.max - c.min); })));
    const deck = () => tape || (tape = IC.engines.tape && IC.engines.tape.create(g));
    // Settings handed to the tape engine; only wear and format change, the rest stays at its defaults. No lens or camera settings: this is the deck alone.
    const tapeParams = (p, a) => ({ format: p.format, tapenoise: .1 + .6 * a, dropouts: .55 * a, jitter: .08 + .4 * a, headsw: .35 * a, bleed: .4 + .4 * a, rf: .35 * a * a, tracking: Math.max(0, a - .75) * 1.6 });
    function render(job) {
      const p = { ...DEF, ...job.params }, full = job.full, K = full ? 'full:vbend:' : 'vbend:', seed = job.seed & 0x3fffffff, sc = (n, w, h, o) => g.scratch(K + n, w, h, o || { float: true });
      for (const c of controls) if (!c.options) p[c.key] = Number.isFinite(+p[c.key]) ? cl(+p[c.key], c.min, c.max) : c.def;
      // Same rule as the tape engine: 480 lines across the short side, whichever way the phone is held.
      const short = Math.min(job.w, job.h), h = Math.max(16, Math.round(job.h * 480 / short)), act = Math.max(16, Math.round(job.w * 480 / short * 758 / 640)), q = Math.max(.5, act / 758);
      const sw = Math.round(67 * q), b0 = sw + Math.round(8 * q), a0 = b0 + 36 + Math.round(12 * q); let N = a0 + act + Math.round(22 * q); N += (6 - N % 4) % 4; // half a colour cycle left over per line, as in the real system
      const T = h + 24, G = [sw, b0, 36, a0], H = [act, N, h, T], lay = { G, H };
      if (!full && size !== N + 'x' + T) { size = N + 'x' + T; have = false; }
      // A photo has no history of its own. It borrows the moment of the oscillators from a live view of the same look, never its picture.
      const now = performance.now(), warm = full && have && alike(lastP, job.params) && now - lastAt < 4000 && size === N + 'x' + T;
      const time = (full ? warm ? lastTime : (seed % 997) * .11 : job.time) % 4096;

      const wires = (Array.isArray(p.wires) ? p.wires : []).slice(0, 8), M = new Float32Array(13 * 16), use = new Float32Array(16); let onKey = false, coils = [0, 0], fb = 0; const guns = [0, 0, 0];
      for (const w of wires) { const a = OI[w.a], b = II[w.b], v = cl(+w.amt || 0, -1, 1); if (a === undefined || b === undefined || !v) continue; M[b * 16 + a] += v; use[a] = 1; if (w.b === 'key') onKey = true; if (w.b === 'hdef') coils[0] = 1; if (w.b === 'vdef') coils[1] = 1; if (b >= 10) guns[b - 10] = 1; if (w.a === 'last' && (w.b === 'comp' || w.b === 'luma')) fb += Math.abs(v); }
      const keyAmt = onKey ? Math.max(p.key, .85) : p.key, needs = use[9] || p.loop > 0 || keyAmt > 0 && +p.fill === 2 || p.mix > 0 && +p.mixwith === 1;

      // Tape before: photos go through the whole deck. The viewfinder uses the tape engine's one-pass stand-in, because a full deck in front of the bender is more than a phone can draw in time.
      let src = job.src, yuv = 0; const rw = Math.round(act * 640 / 758 / 8) * 8;
      if (p.before > 0 && deck()) {
        const j = { ...job, params: tapeParams(p, p.before) };
        if (!full && tape.quick) { src = tape.quick(src, j); yuv = 1; }
        else if (tape.deck) { const cam = sc('cam', rw, h, {}); g.draw(SRC, cam, { t: src, foot: [1 / rw, 1 / h], n: cl(Math.ceil(src.w / rw), 1, 5), rgb: 1, yuv: 0 }); src = tape.deck(cam, j); }
      }
      const Y = sc('src', act, h); g.draw(SRC, Y, { t: src, foot: [1 / act, 1 / h], n: cl(Math.ceil(src.w / act), 1, 5), yuv, rgb: 0 });
      const wave = sc('wave', N, T), bent = sc('bent', N, T), sep = sc('sep', 1, T, { float: true, nearest: true }), col = sc('col', 1, T, { float: true, nearest: true }), coil = sc('coil', N / 3, T / 3), coil2 = sc('coil2', N / 3, T / 3);
      const pair = n => [sc(n + '0', ...sizes[n]), sc(n + '1', ...sizes[n])], NE = { float: true, nearest: true }, sizes = { pic: [N, T], osc: [1, T, NE], ver: [1, 1, NE], met: [1, 1, NE] };
      const pic = pair('pic'), osc = pair('osc'), ver = pair('ver'), met = pair('met');
      let f = full ? 0 : flip, on = full ? false : have;
      let wide = 1.6 + 22 * p.soft * p.soft, trap = 0, tw = 0; for (let i = -8; i <= 8; i++) { const e = Math.exp(-i * i / wide); tw += e; trap += e * Math.cos(Math.PI / 2 * i); } trap /= tw;
      const zoom = 1 + p.zoom * -.07, turn = p.spin * .09, rounds = full ? needs ? 9 : 2 : 1, late = p.late * act * .5 + p.late * 9 * Math.sin(time * .7), latev = p.latev * h * .5;
      for (let i = 0; i < rounds; i++) {
        const t = time + (i - rounds + 1) / 30, fr = full ? i : job.frame & 1023, sd = (seed + i * 7919) & 0x3fffffff, A = f, Z = 1 - f, was = on ? 1 : 0, live = warm && !i;
        g.draw(METER, met[A], { t: Y, prev: met[Z], last: pic[Z], act: [a0 / N, 0, act / N, h / T], k: on ? .12 : 1 });
        g.draw(WAVE, wave, { ...lay, t: Y, frame: fr, sync: p.sync, burst: p.burst });
        const pts = { ...lay, W: wave, last: pic[Z], met: met[A], M, use, frame: fr, seed: sd, time: t, have: was, dl: p.delay * 14.318 * q, rs: p.oscs, rl: p.oscl, loopA: [Math.cos(turn) * zoom, Math.sin(turn) * zoom, p.shiftx * -.05, p.shifty * -.05], loopB: [Math.cos(rad(p.loophue)), Math.sin(rad(p.loophue)), 0, job.w / job.h] };
        g.draw(BEND, bent, { ...pts, enh: [p.edge, p.ring, p.pitch, p.solar], lum: [2 ** p.gain, p.bias, p.clip, p.fold], tin: [p.tintin, p.bands, p.spread, rad(p.start)], keyA: [keyAmt, p.level, rad(p.fillhue), 0], mixA: [p.mix, 0, 0, 0], mixB: [late, latev], sat: p.sat, loop: p.loop, fbw: 1 - .55 * Math.min(1, fb), fill: +p.fill, mixwith: +p.mixwith });
        g.draw(SYNC, sep, { ...lay, B: bent });
        const keep = live && !on;
        g.draw(PLL, osc[A], { ...lay, S: sep, prev: keep ? g.scratch('vbend:osc' + (1 - flip), 1, T, NE) : osc[Z], hh: p.hhold, grip: p.grip, have: keep ? 1 : was });
        g.draw(VERT, ver[A], { ...lay, S: sep, prev: keep ? g.scratch('vbend:ver' + (1 - flip), 1, 1, NE) : ver[Z], vh: p.vhold, have: keep ? 1 : was, start: Math.abs(p.vhold) > .3 ? (.12 + .3 * ((seed * .618034) % 1)) * T : 0, quick: full ? 1 : 0 });
        g.draw(BURST, col, { ...lay, B: bent, L0: osc[A], frame: fr });
        g.draw(DECODE, pic[A], { ...pts, B: bent, U: col, L0: osc[A], hue: rad(p.hue), wide, trap, restore: p.restore, guns });
        if (i === rounds - 1 && coils[0] + coils[1]) { g.draw(DEFL, coil, pts); g.draw(SMOOTH, coil2, { t: coil, d: [1.2 / coil.w, 0] }); g.draw(SMOOTH, coil, { t: coil2, d: [0, .8 / coil.h] }); }
        f = 1 - f; on = true;
      }
      const last = 1 - f, D = pic[last], qw = Math.ceil(N / 4), qh = Math.ceil(T / 4), q0 = sc('q0', qw, qh), q1 = sc('q1', qw, qh);
      const glow = (t, w, hh) => { g.draw(DOWN, q0, { t, px: [1 / w, 1 / hh] }); g.draw(SMOOTH, q1, { t: q0, d: [1.3 / qw, 0] }); g.draw(SMOOTH, q0, { t: q1, d: [0, 1.3 / qh] }); };
      glow(D, N, T);
      const os = full ? 1440 : cl(short * 1.5, 720, 960), kk = os / Math.min(job.w, job.h), out = sc('out', job.w * kk, job.h * kk, {}), face = { ...lay, D, L0: osc[last], V: ver[last], F: coil, Q: q0, defl: coils, glow: p.glow, scan: p.scan, gap: Math.round(p.gap), bright: p.bright, tube: +p.tube, seed, flat_: 0 };
      if (p.after > 0 && deck() && (tape.deck || full)) {
        const small = sc('small', rw, h, {}); g.draw(SCREEN, small, { ...face, scan: p.gap > 1 ? p.scan : 0 });
        const job2 = { ...job, src: small, w: small.w, h: small.h, params: tapeParams(p, p.after) }, back = tape.deck ? tape.deck(small, job2) : small;
        g.draw(SCREEN, out, { ...face, D: back, flat_: 1, glow: 0, bright: 1, tube: 0, scan: p.gap > 1 ? 0 : p.scan * .7 });
      } else g.draw(SCREEN, out, face);
      if (!full) { flip = f; have = true; lastTime = job.time; lastAt = now; lastP = job.params; }
      return out;
    }
    return { render, reset() { have = false; tape && tape.reset && tape.reset(); } };
  }
  // Simple knobs. Each stops short of losing the picture.
  const macros = [
    { key: 'glow', label: 'Glow', less: 'Crisp', more: 'Dreamy', params: { glow: [0, 1], soft: [.05, .7], clip: [0, .3] } },
    { key: 'edges', label: 'Edges', less: 'Smooth', more: 'Electric', params: { edge: [0, .9], ring: [0, .35] } },
    { key: 'colour', label: 'Colour', less: 'Grey', more: 'Loud', params: { sat: [0, 3] } },
    { key: 'wheel', label: 'Colour wheel', less: 'Turn back', more: 'Turn on', params: { hue: [-170, 170], start: [-170, 170] } },
    { key: 'layers', label: 'Layers', less: 'Natural', more: 'Painted', params: { tintin: [0, .95], fold: [0, .3] } },
    { key: 'echo', label: 'Echo', less: 'None', more: 'Endless', params: { loop: [0, .7], zoom: [0, -.4] } },
    { key: 'chaos', label: 'Chaos', less: 'Steady', more: 'Falling apart', params: { sync: [1, .3], burst: [1, .35], restore: [.9, .4], hhold: [0, .15], mix: [0, .14] } },
  ];
  // Random boards start from a working idea and add a stray wire, like someone poking at a bench with one clip lead.
  function random(rng = Math.random) {
    const r = (a, b) => +(a + rng() * (b - a)).toFixed(2), pick = a => a[Math.floor(rng() * a.length)], pm = (a, b) => rng() < .5 ? -r(a, b) : r(a, b), W = (a, b, amt) => ({ a, b, amt });
    const p = { wires: [], glow: r(.2, .8), scan: r(.05, .4), soft: r(.2, .55), hue: Math.round(r(-60, 60)), sat: r(.8, 1.7) }, w = p.wires;
    const ideas = [
      () => { Object.assign(p, { tintin: r(.55, 1), bands: Math.round(r(3, 8)), spread: pm(.2, 1), start: Math.round(r(-180, 180)) }); },
      () => { w.push(W('luma', 'phase', pm(.4, 1))); if (rng() < .5) p.fold = r(.15, .55); },
      () => { w.push(W('luma', 'sync', r(.5, 1))); Object.assign(p, { sync: r(.28, .5), grip: r(.08, .6), hhold: pm(0, .2) }); },
      () => { w.push(W('luma', 'hdef', pm(.15, .5))); p.scan = r(.2, .6); },
      () => { w.push(W('luma', 'vdef', -r(.15, .45))); Object.assign(p, { gap: Math.round(r(3, 6)), scan: 1, bright: 1.6, tube: pick([0, 1, 2, 3]) }); },
      () => { Object.assign(p, { ring: r(.4, .95), pitch: rng() < .4 ? r(1.3, 1.65) : r(.2, 1), edge: r(0, .4) }); },
      () => { w.push(W('edges', 'luma', r(.4, 1)), W('luma', 'luma', -r(.2, .55)), W('edges', 'chroma', pm(.4, 1))); Object.assign(p, { bias: -r(.05, .25), edge: r(.2, .7), glow: r(.6, 1), bright: 1.3 }); },
      () => { Object.assign(p, { mix: r(.3, .55), late: pm(.05, .4), latev: pm(0, .2) }); },
      () => { Object.assign(p, { loop: r(.5, .9), zoom: pm(.1, .9), spin: pm(0, .6), shiftx: pm(0, .25), loophue: Math.round(pm(5, 50)) }); },
      () => { Object.assign(p, { key: r(.7, 1), level: r(.45, .7), fill: pick([0, 1, 2, 2, 3]), fillhue: Math.round(r(-180, 180)), late: pm(.1, .3), zoom: pm(.2, .8), loophue: Math.round(pm(10, 40)) }); },
      () => { p.oscl = +(Math.round(r(1, 12)) + pick([-.004, .003, .008, 0])).toFixed(3); w.push(W('fast', pick(['phase', 'phase', 'gain', 'hdef', 'chroma']), r(.2, .6))); if (w[0].b === 'hdef') w[0].amt = r(.05, .16); },
      () => { p.delay = r(1, 4); const a = r(.5, 1); w.push(W('late', 'red', a), W('luma', 'red', -a), W('late', 'blue', -a), W('luma', 'blue', a)); },
      () => { p.solar = r(.6, 1); },
    ];
    const a = Math.floor(rng() * ideas.length); ideas[a](); if (rng() < .55) { const b = Math.floor(rng() * ideas.length); if (b !== a && w.length < 4) ideas[b](); }
    const stray = [['hum', 'clamp', .12, .35], ['hum', 'hdef', .04, .12], ['slow', 'phase', .1, .3], ['slow', 'gain', .06, .15], ['noise', 'comp', .06, .18], ['edges', 'chroma', .2, .5], ['ramp', 'phase', .15, .5], ['field', 'phase', .15, .6], ['line', 'luma', -.4, -.2], ['avg', 'gain', -.3, -.1], ['edges', 'blue', .3, .7], ['late', 'phase', .1, .3], ['last', 'phase', .15, .5]];
    for (let i = rng() < .4 ? 2 : 1; i--;) { const q = pick(stray); if (w.length < 6 && !w.some(x => x.a === q[0] && x.b === q[1])) w.push(W(q[0], q[1], r(q[2], q[3]))); }
    return p;
  }
  IC.engines.vbend = { controls, macros, create, random, board: { outs, ins }, wireColor: w => (outs[OI[w && w.a]] || {}).color || '#ffffff' };

  // "luma>hdef:.4 last>comp:.7"
  const wires = t => t ? t.split(' ').map(w => { const [a, b, amt] = w.split(/[>:]/); return { a, b, amt: +amt }; }) : [];
  const L = (id, name, blurb, w, params, aspect) => IC.looks.push({ id: 'vbend-' + id, family: 'vbend', name, blurb, params: { wires: wires(w), ...params }, ...(aspect && { aspect }) });
  // Still pretty
  L('sweet', 'Sweet Enhancer', 'Outlines sparkle, colour runs rich, everything still pretty.', 'edges>chroma:.35', { edge: .42, ring: .12, pitch: .7, sat: 1.45, glow: .6, soft: .35 });
  L('guns', 'Three Guns', 'Red and blue land beside the picture instead of on it.', 'late>red:1 luma>red:-1 late>blue:-.8 luma>blue:.8', { delay: 1.9, sat: .6, glow: .5, edge: .15 });
  L('velvet', 'Velvet Set', 'Warm, heavy and glowing, with a slow breath in the light.', 'slow>gain:.12 luma>phase:-.12', { hue: 5, sat: 1.4, clip: .35, glow: .9, soft: .6, scan: .35, oscs: .25 });
  // Brightness turned into colour
  L('strata', 'Strata', 'Brightness cut into plum, rust and gold layers.', '', { tintin: .85, bands: 5, spread: .32, start: 60, edge: .15, glow: .4 });
  L('lagoon', 'Lagoon', 'Blue depths rising to pale turquoise.', '', { tintin: .8, bands: 6, spread: -.3, start: 10, glow: .5, soft: .45 });
  L('atlas', 'Atlas', 'A map of the light, every height its own colour.', 'slow>phase:.15', { tintin: 1, bands: 7, spread: 1.05, start: 20, clip: .2, soft: .5, glow: .3 });
  L('copper', 'Copper Plate', 'Verdigris shadows, polished copper lights.', 'edges>luma:.3', { tintin: .8, bands: 2, spread: -.46, start: -68, gain: -.05, glow: .45, soft: .4 });
  L('swirl', 'Phase Swirl', 'Brightness turns the colour wheel.', 'luma>phase:-.9 slow>phase:.25', { sat: 1.7, hue: -25, oscs: .15, glow: .35 });
  L('oil', 'Oil Fold', 'Brightness folds over on itself in slick bands.', 'luma>phase:1 luma>chroma:.6', { fold: .6, sat: 1.3, soft: .5, glow: .4, hue: -25 });
  // Edges and ringing
  L('neon', 'Neon Outline', 'Only the edges are left, lit like glass tubing.', 'edges>luma:1 luma>luma:-.6 edges>chroma:1 edges>phase:.35 comp>phase:.4', { edge: .75, bias: -.36, sat: 1.1, glow: 1, bright: 1.6, delay: 1 });
  L('blueprint', 'Blueprint', 'White drafting lines on deep blue paper.', 'edges>luma:1 luma>luma:-.55', { edge: .6, bias: -.2, tintin: .9, bands: 2, spread: .05, start: -8, glow: .35, bright: 1.3 });
  L('ghosts', 'Ringing Ghosts', 'Every edge repeats to the right until it dies.', '', { ring: .62, pitch: .24, edge: .15, sat: .8, soft: .3 });
  L('sing', 'Singing Enhancer', 'Feedback reaches the colour band and paints combs of rainbow.', '', { ring: .95, pitch: 1.5, edge: .2, soft: .5, sat: 1.1, glow: .35 });
  L('ink', 'Ink Wash', 'Clipped to paper white and ink, with ringing brush lines.', 'edges>luma:.5', { sat: 0, clip: .75, ring: .4, pitch: .6, gain: .2, tube: 4, glow: .25 });
  L('silver', 'Folded Silver', 'Grey tones folded into liquid metal.', 'edges>luma:.35', { fold: .85, gain: .15, sat: 0, tube: 3, soft: .6, glow: .7 });
  // Sync
  L('melt', 'Melted Sync', 'Dark parts pass for sync and drag their lines sideways.', 'luma>sync:.9', { sync: .34, sat: 1.2 });
  L('hooks', 'Long Hooks', 'A heavy flywheel leans the whole picture.', 'luma>sync:.9 hum>sync:.3 hum>hdef:.1', { sync: .3, grip: .1, hhold: .22, sat: 1.2, hue: -12, glow: .4 });
  L('slip', 'Lost Line Hold', 'The line oscillator lets go and the picture slides off in ribbons.', 'luma>sync:.5', { sync: .32, hhold: -.44, grip: .2, sat: 1.1, hue: 20, glow: .4, scan: .25 });
  L('roll', 'Vertical Hold', 'The frame will not stay put.', 'hum>clamp:.15', { vhold: .7, sat: .9, glow: .4, scan: .3 });
  L('torn', 'Dirty Mixer', 'Two signals on one wire, fighting over sync.', '', { mix: .5, late: .16, latev: .1, grip: .6 });
  L('burst', 'Failing Burst', 'The colour reference drowns, and hue staggers line by line.', 'noise>comp:.35', { burst: .16, sat: .9, sync: .8, scan: .3, soft: .4 });
  // Hum and oscillators
  L('humbars', 'Hum Bars', 'Bad earth: dark bars crawl up and bend the sides.', 'hum>clamp:.4 hum>hdef:.12', { sat: .85, glow: .4, scan: .3, restore: .4 });
  L('slant', 'Candy Slant', 'Leaning ribbons of changing colour.', 'fast>phase:.7', { oscl: 1.996, sat: 1.7, glow: .4 });
  L('blinds', 'Blinds', 'A tone on the gain turns the scene into lit slats.', 'fast>gain:.8', { oscl: 14, sat: 1.2, glow: .7, bright: 1.2, hue: -20 });
  // Beam coils
  L('wobble', 'Ripple Coil', 'Brightness pushes the beam sideways.', 'luma>hdef:.4 slow>hdef:.05', { sat: 1.3, glow: .4, scan: .3 });
  L('water', 'Under Water', 'A slow tone on the coil makes the lines swim.', 'fast>hdef:.16 slow>phase:.1', { oscl: 1.014, tintin: .35, bands: 6, spread: -.25, start: 0, soft: .5, glow: .6 });
  L('relief', 'Scan Relief', 'Scan lines climb wherever the picture is bright.', 'luma>vdef:-.45', { gap: 5, scan: 1, tube: 3, glow: .5, bright: 1.6, soft: .4 });
  L('dunes', 'Amber Dunes', 'Scan lines heaped into glowing amber hills.', 'luma>vdef:-.3 slow>vdef:.04 field>hdef:.1', { gap: 4, scan: 1, tube: 2, glow: .8, bright: 1.7, soft: .7 });
  L('phosphor', 'Green Phosphor', 'A lab screen with a hot trace.', 'edges>luma:.6', { tube: 1, gap: 2, scan: .8, glow: .8, gain: .1, bright: 1.3 });
  // Keyer
  L('planes', 'Keyed Planes', 'Bright parts become flat sheets of colour.', '', { key: 1, level: .6, fill: 0, fillhue: -10, edge: .25, sat: 1.3 });
  L('window', 'Echo Window', 'Bright parts open onto the last frame, and the one before.', '', { key: .9, level: .62, fill: 2, zoom: .9, loophue: 25, sat: 1.3, glow: .4 });
  L('split', 'Late Shadow', 'Dark parts open onto a late, badly keyed copy.', 'luma>key:-1', { level: -.1, fill: 1, late: .28, sat: 1.4, hue: 25, edge: .2, glow: .4 });
  L('night', 'Solar Night', 'Lamps go black, middle tones glow.', '', { solar: .9, hue: 150, sat: 1.3, glow: .5, scan: .25 });
  L('negative', 'Bent Negative', 'Brightness upside down, colour left alone.', 'luma>luma:-1', { gain: .35, bias: .1, sat: 1.2, glow: .4 });
  // Feedback
  L('trails', 'Slow Trails', 'Light hangs in the air and drifts away.', '', { loop: .85, zoom: .25, shifty: .1, loophue: 12, glow: .5 });
  L('tunnel', 'Tunnel', 'The picture falls into itself, turning colour as it goes.', '', { loop: 1, zoom: -.9, spin: .35, loophue: 32, sat: 1.2, glow: .4 });
  L('comet', 'Comet Tails', 'Everything bright leaves a tail to the side.', 'last>sync:.3', { loop: .55, shiftx: .3, loophue: -14, gain: -.2, clip: .3, sat: 1.2, glow: .6 });
  // Tape
  L('rerecord', 'Bent and Taped', 'Enhanced too far, then recorded again on a tired tape.', 'luma>phase:.2', { before: .3, after: .6, edge: .6, ring: .35, sat: 1.6 });
  L('smallgauge', 'Small Gauge Bend', 'Metal tape into a colouriser, dusky and fine grained.', 'edges>chroma:.3', { before: .35, format: 'hi8', tintin: .6, bands: 6, spread: .4, start: 30, glow: .5, soft: .35 });
  L('seasick', 'Seasick Copy', 'Torn sync, taped over and played back worn.', 'luma>sync:.8 hum>hdef:.12', { after: .75, sync: .36, sat: 1.3, hue: 18 });
})();
