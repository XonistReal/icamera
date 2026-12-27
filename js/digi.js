// Early consumer digital cameras (about 1996 to 2006), simulated in the order the light and the data travel:
// small lens -> small sensor behind a colour mosaic -> cheap processing -> real 8x8 JPEG at the camera's own pixel count.
// Numbers are plausible for the class of camera, not measurements of any particular one.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const controls = [
    { group: 'Lens', key: 'soft', label: 'Lens softness', min: 0, max: 1, step: .01, def: .2, help: 'Blur of the small lens over the whole picture.' },
    { group: 'Lens', key: 'corner', label: 'Soft corners', min: 0, max: 1, step: .01, def: .3, help: 'Extra blur growing toward the corners.' },
    { group: 'Lens', key: 'haze', label: 'Lens haze', min: 0, max: 1, step: .01, def: .2, help: 'Light scattered inside the lens, glowing around bright things.' },
    { group: 'Lens', key: 'fringe', label: 'Purple fringing', min: 0, max: 1, step: .01, def: .3, help: 'Violet and red light missing focus around bright edges, and colours splitting near the corners.' },
    { group: 'Lens', key: 'vignette', label: 'Dark corners', min: 0, max: 1, step: .01, def: .25, help: 'Light lost toward the corners.' },
    { group: 'Lens', key: 'distort', label: 'Barrel bend', min: 0, max: 1, step: .01, def: .15, help: 'Straight lines bowing outward.' },
    { group: 'Shot', key: 'exposure', label: 'Exposure', min: -2, max: 2, step: .05, def: 0, help: 'Stops brighter or darker before the sensor clips.' },
    { group: 'Shot', key: 'flash', label: 'Flash', min: 0, max: 1, step: .01, def: 0, help: 'On-camera flash. Distance is unknown, so it is a cool light strongest in the middle.' },
    { group: 'Shot', key: 'shake', label: 'Hand shake', min: 0, max: 1, step: .01, def: 0, help: 'Movement during a slow exposure.' },
    { group: 'Shot', key: 'comb', label: 'Interlace', min: 0, max: 1, step: .01, def: 0, help: 'Odd and even rows caught at different moments, as in a video camera, so movement leaves comb edges.' },
    { group: 'Sensor', key: 'mp', label: 'Megapixels', min: .01, max: 6, step: .01, def: 2, help: 'How many photosites the sensor has. 0.3 is 640 by 480.' },
    { group: 'Sensor', key: 'mosaic', label: 'Colour filter', options: [['rgb', 'Red green blue'], ['cmyg', 'Cyan magenta yellow']], def: 'rgb', help: 'The filter over the photosites. The second type gathers more light but gives noisier, less certain colour.' },
    { group: 'Sensor', key: 'iso', label: 'ISO', min: 50, max: 3200, step: 10, def: 100, help: 'Sensor gain. More gain means fewer electrons per tone, so more noise.' },
    { group: 'Sensor', key: 'hot', label: 'Hot pixels', min: 0, max: 1, step: .01, def: .1, help: 'Leaky photosites that always glow.' },
    { group: 'Sensor', key: 'banding', label: 'Line noise', min: 0, max: 1, step: .01, def: .05, help: 'Uneven rows and columns from cheap readout.' },
    { group: 'Sensor', key: 'bloom', label: 'Blooming', min: 0, max: 1, step: .01, def: .2, help: 'Overfull photosites spilling charge up and down their column.' },
    { group: 'Sensor', key: 'smear', label: 'Light smear', min: 0, max: 1, step: .01, def: .1, help: 'Bright lights leaving a line down the whole picture during readout.' },
    { group: 'Colour', key: 'awb', label: 'Auto white balance error', min: 0, max: 1, step: .01, def: .2, help: 'How strongly the camera wrongly pulls the average of the scene to grey.' },
    { group: 'Colour', key: 'temp', label: 'White balance', min: -1, max: 1, step: .01, def: 0, help: 'Blue on the left, amber on the right.' },
    { group: 'Colour', key: 'tint', label: 'Tint', min: -1, max: 1, step: .01, def: 0, help: 'Green on the left, magenta on the right.' },
    { group: 'Colour', key: 'colour', label: 'Colour recipe', options: [['plain', 'Plain'], ['compact', 'Compact'], ['vivid', 'Vivid'], ['phone', 'Early phone'], ['toy', 'Toy']], def: 'compact', help: 'The fixed colour matrix inside the camera.' },
    { group: 'Colour', key: 'contrast', label: 'Contrast', min: 0, max: 1, step: .01, def: .35, help: 'Steepness of the tone curve.' },
    { group: 'Colour', key: 'sat', label: 'Saturation', min: 0, max: 2, step: .01, def: 1, help: 'Colour strength.' },
    { group: 'Colour', key: 'effect', label: 'Effect menu', options: [['off', 'Off'], ['mono', 'Mono'], ['sepia', 'Sepia'], ['cool', 'Cool'], ['night', 'Night sight'], ['negative', 'Negative']], def: 'off', help: 'The effects such cameras offered: brightness is kept and the two colour signals are set to fixed values.' },
    { group: 'Picture file', key: 'nr', label: 'Noise reduction', min: 0, max: 1, step: .01, def: .35, help: 'Smooths colour noise into blotches and fine texture into paint.' },
    { group: 'Picture file', key: 'sharp', label: 'Sharpening', min: 0, max: 3, step: .05, def: .9, help: 'In-camera edge boost with bright and dark halos.' },
    { group: 'Picture file', key: 'jpeg', label: 'JPEG quality', min: 3, max: 98, step: 1, def: 75, help: 'Real 8 by 8 block compression. Low values show squares and ringing.' },
    { group: 'Picture file', key: 'levels', label: 'Tones per colour', min: 2, max: 256, step: 1, def: 256, help: 'How many steps each colour may have. Fewer steps are hidden with a pattern of dots.' },
    { group: 'Picture file', key: 'pixels', label: 'Enlarging', options: [['smooth', 'Smooth'], ['crisp', 'Square pixels']], def: 'smooth', help: 'How a small picture is blown up for the screen.' },
    { group: 'Picture file', key: 'stamp', label: 'Date stamp', options: [['off', 'Off'], ['on', 'On']], def: 'off', help: 'Today\'s date in the corner, written before compression.' },
  ];
  const macros = [
    { key: 'light', label: 'Light', less: 'Dark', more: 'Bright', params: { exposure: [-1.4, 1.15] } },
    { key: 'contrast', label: 'Contrast', less: 'Flat', more: 'Punchy', params: { contrast: [0, .95], sharp: [0, 2.4] } },
    { key: 'colour', label: 'Colour', less: 'Faded', more: 'Loud', params: { sat: [.15, 1.9] } },
    { key: 'warmth', label: 'Warmth', less: 'Cool', more: 'Warm', params: { temp: [-.85, .8] } },
    { key: 'dream', label: 'Dream', less: 'Crisp', more: 'Dreamy', params: { soft: [0, .85], corner: [0, 1], haze: [0, .95], bloom: [0, .6], fringe: [0, .6] } },
    { key: 'noise', label: 'Noise', less: 'Clean', more: 'Noisy', params: { iso: [50, 1800], hot: [0, .6], banding: [0, .35], nr: [.7, .15] } },
    { key: 'cheap', label: 'Cheapness', less: 'Better', more: 'Cheaper', params: { mp: [5, .12], jpeg: [95, 14], distort: [0, .5] } },
  ];
  // Effects menu: [colour kept, fixed blue-difference, fixed red-difference, negative].
  const EFFECT = { off: [1, 0, 0, 0], mono: [0, 0, 0, 0], sepia: [0, -.085, .07, 0], cool: [0, .06, -.05, 0], night: [0, -.13, -.22, 0], negative: [1, 0, 0, 1] };
  // Matrices in linear light, rows sum to 1 so greys stay grey.
  const MATRIX = {
    plain: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    compact: [1.16, -.1, -.06, -.05, 1.12, -.07, 0, -.16, 1.16],
    vivid: [1.22, -.14, -.08, -.1, 1.26, -.16, -.02, -.24, 1.26],
    phone: [.86, .18, -.04, .03, .95, .02, .02, .2, .78],
    toy: [.74, .32, -.06, .12, .78, .1, .06, .3, .64],
  };
  // Standard example tables from the JPEG specification (Annex K), row by row.
  const QY = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
  const QC = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99].concat(Array(32).fill(99));
  const DCT = []; for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) DCT.push((u ? .5 : Math.SQRT1_2 / 2) * Math.cos((2 * x + 1) * u * Math.PI / 16));
  // Points spread like a Gaussian of width 1, equal weight each.
  const spiral = n => { const a = []; for (let i = 0; i < n; i++) { const r = Math.sqrt(-2 * Math.log(1 - (i + .5) / n)), t = i * 2.3999632; a.push(r * Math.cos(t), r * Math.sin(t)); } return a; };
  const S16 = spiral(16), S10 = spiral(10);
  const SEG = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];

  // An 8-bit picture has already clipped its lamps and skies; guess some of the missing light back so they can spill. g: how much; the picture itself gets little, or skin and teeth break into white dots.
  const LIGHT = IC.GLSL + `
uniform float cut; // 0 when copying a finished picture, whose white is only white
vec3 light(vec3 s,float g){vec3 c=toLin(s);float m=mix(max(c.r,max(c.g,c.b)),dot(c,vec3(.2126,.7152,.0722)),.5),k=smoothstep(.83,1.,m);return c*(1.+g*cut*k*k);}
`;
  const DOWN = LIGHT + `uniform sampler2D t;uniform vec2 px;uniform float ev;
void main(){vec3 s=vec3(0.);float a=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec3 c=light(texture(t,uv+(vec2(x,y)-1.5)*.25*px).rgb,5.)*ev;s+=c;a+=max(0.,dot(c,vec3(.3,.5,.2))-1.);}o=vec4(s,a)/16.;}`;
  const BLUR = `uniform sampler2D t;uniform vec2 d,dv;uniform float sg;
void main(){vec3 s=vec3(0.);float a=0.,w=0.,wa=0.;for(int i=-10;i<=10;i++){float f=float(i)*.3,k=exp(-.5*f*f);s+=k*texture(t,uv+d*f*sg).rgb;w+=k;}
if(dv.y>0.)for(int i=-18;i<=18;i++){float e=exp(-abs(float(i))*.15)-.06;a+=e*texture(t,uv+dv*float(i)).a;wa+=e;}
o=vec4(s/w,dv.y>0.?a/wa:texture(t,uv).a);}`;
  // Column totals of overflowing light, and (separately) the scene average for auto white balance.
  const SMEAR = `uniform sampler2D t;void main(){vec3 s=vec3(0.);for(int i=0;i<128;i++){vec4 c=texture(t,vec2(uv.x,(float(i)+.5)/128.));s+=c.rgb*smoothstep(1.8,4.5,c.a);}o=vec4(s/128.,1.);}`;
  const MEAN = `uniform sampler2D t;void main(){vec3 s=vec3(0.);for(int y=0;y<12;y++)for(int x=0;x<12;x++)s+=min(texture(t,(vec2(x,y)+.5)/12.).rgb,1.);o=vec4(s/144.+.004,1.);}`;

  const FILT = `
uniform int cmyg;
int site(ivec2 p){return (p.x&1)+2*(p.y&1);}
vec3 filt(int s){if(cmyg==0)return s==1?vec3(1.,0.,0.):s==2?vec3(0.,0.,1.):vec3(0.,1.,0.);return s==0?vec3(0.,1.,1.):s==1?vec3(1.,0.,1.):s==2?vec3(1.,1.,0.):vec3(0.,1.,0.);}
const vec3 SENS=vec3(.58,1.,.66);
`;
  // Lens and photosites: every output pixel is one photosite behind one filter, so only one number survives.
  // The lens reads the picture up to 32 times a dot. Live, a first pass (LIT) makes light of it once; photos save the memory instead.
  const LIT = LIGHT + 'uniform sampler2D t;void main(){vec3 c=toLin(texture(t,uv).rgb);float m=mix(max(c.r,max(c.g,c.b)),dot(c,vec3(.2126,.7152,.0722)),.5),k=smoothstep(.83,1.,m);o=vec4(c,cut*k*k);}';
  const RAW = lit => LIGHT + FILT + `
uniform sampler2D src,near,wide,smr;uniform vec2 S16[16],S10[10],shake;uniform ivec2 size;uniform int seed;
uniform float asp,ev,soft,corner,aper,haze,fringe,vig,bend,flash,iso,hot,band,bloom,smear,scale;
vec3 pic(vec2 p,float g){${lit ? 'vec4 v=texture(src,p);return v.rgb*(1.+g*v.a);' : 'return light(texture(src,p).rgb,g);'}}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec3 f=filt(site(p));
  vec2 A=vec2(asp,1.),q=(uv-.5)*A;float rc=dot(A,A)*.25,r2=dot(q,q)/rc;
  float k=(1.+bend*r2)/(1.+bend);
  float side=(f.r-f.b)/max(1.,f.r+f.g+f.b);           // red and blue land at slightly different sizes
  vec2 c=.5+(uv-.5)*k*(1.+fringe*.0035*side*r2);
  float sg=sqrt(aper*aper+soft*soft+corner*corner*r2*r2);
  vec3 L=vec3(0.),W=vec3(0.);
  for(int i=0;i<16;i++){float j=(float((i*7)%16)+.5)/16.-.5;L+=pic(c+(S16[i]*sg+shake*j)/A,1.+4.*min(1.,length(shake)*200.));}
  L/=16.;
  if(fringe>0.){for(int i=0;i<10;i++)W+=pic(c+S10[i]*(sg+.0016+.007*fringe)/A,1.+4.*fringe);L=mix(L,W/10.,fringe*vec3(.3,.0,.55));}
  L*=ev;
  vec4 n=texture(near,c);vec3 w=texture(wide,c).rgb;
  L=mix(L,n.rgb*.62+w*.38,haze);
  float fall=1./pow(1.+vig*.75*r2,2.);
  L*=fall;
  // Flash: the exposure drops for the ambient light, then the burst adds its own.
  float beam=exp(-2.1*r2);
  if(flash>0.&&dot(shake,shake)>0.){                  // the burst is far shorter than the shake, so it freezes a second, sharp picture over the smear
    vec3 z=vec3(0.);for(int i=0;i<6;i++)z+=pic(c+S16[i*2]*sg/A,1.);
    L=L*mix(1.,.45,flash)+z/6.*ev*fall*flash*vec3(2.3,2.45,2.8)*beam;
  }else L*=mix(1.,.3,flash)+flash*vec3(3.1,3.3,3.75)*beam;
  float v=dot(L*SENS,f);
  // Spilled charge has no colour of its own; it lands on every filter alike, so it turns slightly violet once
  // white balance lifts red and blue.
  vec3 cs=mix(SENS,vec3(.85),.3);
  v+=bloom*n.a*1.3*dot(f,cs)+smear*dot(texture(smr,vec2(c.x,.5)).rgb*cs,f)*.7;
  if(cmyg==1)v*=.55;
  float well=12000.*100./iso/scale;                   // electrons for full scale at this gain; fewer merged in a shrunken preview, as noise reduction would hide a fully thinned grain
  vec3 g=gauss3(p,seed),h=rand3(p,4177);
  v+=g.x*sqrt(max(v,0.)/well);
  v+=h.x<hot*hot*.0012*scale?h.y*h.y*(.25+iso/1200.)*hot:0.;
  v=min(v,1.);
  v+=g.y*20.*scale/well+band*(iso/400.+.5)*.004*(gauss3(ivec2(p.y,7),seed).x*.6+gauss3(ivec2(p.x,3),991).x);
  o=vec4(floor(v*1023.+.5)/1023.,0.,0.,1.);
}`;
  const RAW_ = [RAW(false), RAW(true)];
  // Bilinear demosaic (colour at sharp edges is a guess, hence the zipper), white balance, matrix, tone curve, date.
  const DEV = IC.GLSL + FILT + `
uniform sampler2D raw,mean;uniform ivec2 size;uniform mat3 M;uniform vec3 wb;uniform vec4 fx;uniform int comb;uniform float awb,contrast,sat,asp,black,dg[8];uniform int stamp;
float bar(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t);}
float digit(vec2 p,int m){float d=9.;vec2 a=vec2(.12,0.),b=vec2(.88,0.);
if((m&1)>0)d=min(d,bar(p,vec2(.14,0.),vec2(.46,0.)));if((m&2)>0)d=min(d,bar(p,vec2(.55,.09),vec2(.55,.41)));if((m&4)>0)d=min(d,bar(p,vec2(.55,.59),vec2(.55,.91)));
if((m&8)>0)d=min(d,bar(p,vec2(.14,1.),vec2(.46,1.)));if((m&16)>0)d=min(d,bar(p,vec2(.05,.59),vec2(.05,.91)));if((m&32)>0)d=min(d,bar(p,vec2(.05,.09),vec2(.05,.41)));if((m&64)>0)d=min(d,bar(p,vec2(.14,.5),vec2(.46,.5)));return d;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec4 s=vec4(0.),n=vec4(0.);
  if((p.y&1)==1)p.x=min(p.x+comb,size.x-2+(p.x&1)); // the second field was caught a moment later, after the camera had moved; whole pairs keep the filter pattern
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 q=p+ivec2(x,y);q=abs(q);q=size-1-abs(size-1-q);
    float w=float((2-abs(x))*(2-abs(y))),v=texelFetch(raw,q,0).r;int k=site(q);if(cmyg==0&&k==3)k=0;
    s[k]+=w*v;n[k]+=w;}
  vec3 c;
  if(cmyg==0){
    // On a green site the plain average would mix in the diagonal greens; the camera keeps the photosite it has.
    if(site(p)==0||site(p)==3){s[0]=texelFetch(raw,p,0).r;n[0]=1.;}
    s/=max(n,vec4(1.));c=s.yxz;
  }else{s/=n*.55;c=vec3(-3.*s.x+3.*s.y+4.*s.z-s.w,2.*s.x-2.*s.y+2.*s.z+3.*s.w,4.*s.x+3.*s.y-3.*s.z-s.w)/7.;}
  c/=SENS;
  vec3 m=texelFetch(mean,ivec2(0),0).rgb,gw=pow(vec3(dot(m,vec3(.3,.5,.2)))/m,vec3(awb*.75));
  gw=clamp(gw,.5,2.)*wb;c*=gw/dot(gw,vec3(.25,.6,.15));
  c=min(c,1.);c=(c-black)/(1.-black);               // white balance happens before the clip, black level after
  c=M*c;c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,sat);
  c=toSrgb(c);vec3 e=c*c*(3.-2.*c);c=clamp(mix(c,e,contrast)*(1.+.07*contrast),0.,1.);
  if(fx.w>.5)c=1.-c;
  if(fx.x<.5){float y=dot(c,vec3(.299,.587,.114));c=clamp(vec3(y+1.402*fx.z,y-.344*fx.y-.714*fx.z,y+1.772*fx.y),0.,1.);} // YCbCr with both colour signals held still
  if(stamp==1){float h=.03*min(1.,asp);vec2 q=(uv-vec2(1.,1.))*vec2(asp,1.)/h+vec2(8.4,2.9);q.x+=(q.y-.5)*.12;
    if(q.x>-.5&&q.x<7.&&q.y>-.8&&q.y<1.8){float d=9.;int i=int(floor(q.x/.82));for(int j=i-1;j<=i+1;j++)if(j>=0&&j<8)d=min(d,digit(q-vec2(float(j)*.82,0.),int(dg[j])));
      float z=1./(h*float(size.y)),a=1.-smoothstep(.075-z*.3,.075+z*.7,d);c=mix(c+vec3(.5,.16,0.)*exp(-d*5.)*.45,vec3(1.,.62,.2),a);c=min(c,1.);}}
  o=vec4(c,1.);
}`;
  // Noise reduction and sharpening, then into one sheet: luma on top, half-size Cb and Cr below (4:2:0).
  const YCC = `
uniform sampler2D t;uniform ivec2 size;uniform vec2 S10[10];uniform float nr,sharp,rad;
float Y(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec2 C(vec3 c){return vec2(dot(c,vec3(-.168736,-.331264,.5)),dot(c,vec3(.5,-.418688,-.081312)));}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec2 px=1./vec2(size);
  if(p.y<size.y){
    vec2 u=(vec2(p)+.5)*px;float y=Y(texture(t,u).rgb),b=0.,s=y,w=1.,r=.02+.09*nr;
    for(int i=0;i<8;i++){float a=float(i)*.7853982;float v=Y(texture(t,u+vec2(cos(a),sin(a))*1.4*px).rgb);b+=v;float d=(v-y)/r,k=nr*exp(-.5*d*d);s+=k*v;w+=k;}
    b/=8.;y=s/w;y+=sharp*clamp(y-b,-.16,.16);o=vec4(clamp(y,0.,1.),0.,0.,1.);
  }else{
    ivec2 h=size/2,q=ivec2(p.x,p.y-size.y);bool cr=q.x>=h.x;if(cr)q.x-=h.x;
    vec2 u=(vec2(q)*2.+1.)*px,c=C(texture(t,u).rgb),s=c;float w=1.,r=.03+.11*nr;
    if(nr>0.)for(int i=0;i<10;i++){vec2 v=C(texture(t,u+S10[i]*rad*px).rgb),d=(v-c)/r;float k=exp(-.5*dot(d,d));s+=k*v;w+=k;}
    s/=w;o=vec4((cr?s.y:s.x)+.5,0.,0.,1.);
  }
}`;
  // JPEG in four passes: rows to frequencies, columns to frequencies and quantised, columns back, rows back.
  // Between the passes one dot holds four neighbours along the row, so a block of eight is two dots wide and most of the reading is saved.
  const ROWF = `uniform sampler2D t;uniform float D[64];
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int h=(p.x&1)*4,b=(p.x>>1)*8;vec4 s=vec4(0.);for(int x=0;x<8;x++)s+=vec4(D[h*8+x],D[h*8+8+x],D[h*8+16+x],D[h*8+24+x])*(texelFetch(t,ivec2(b+x,p.y),0).r*255.-128.);o=s;}`;
  const COLF = `uniform sampler2D t;uniform float D[64],qy[64],qc[64];uniform int H;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int v=p.y&7,b=p.y-v,k=v*8+(p.x&1)*4;vec4 s=vec4(0.);for(int i=0;i<8;i++)s+=D[v*8+i]*texelFetch(t,ivec2(p.x,b+i),0);
vec4 q=p.y<H?vec4(qy[k],qy[k+1],qy[k+2],qy[k+3]):vec4(qc[k],qc[k+1],qc[k+2],qc[k+3]);o=q*floor(s/q+.5);}`;
  const COLI = `uniform sampler2D t;uniform float D[64];
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int y=p.y&7,b=p.y-y;vec4 s=vec4(0.);for(int v=0;v<8;v++)s+=D[v*8+y]*texelFetch(t,ivec2(p.x,b+v),0);o=s;}`;
  const ROWI = `uniform sampler2D t;uniform float D[64];
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int x=p.x&7,b=(p.x>>3)*2;o=vec4((dot(vec4(D[x],D[8+x],D[16+x],D[24+x]),texelFetch(t,ivec2(b,p.y),0))+dot(vec4(D[32+x],D[40+x],D[48+x],D[56+x]),texelFetch(t,ivec2(b+1,p.y),0))+128.)/255.,0.,0.,1.);}`;
  const RGB = `uniform sampler2D t;uniform ivec2 size;uniform float lv;
float bay(ivec2 p){int a=(p.x^p.y)&1,b=p.y&1,c=((p.x^p.y)>>1)&1,d=(p.y>>1)&1;return (float(a*8+b*4+c*2+d)+.5)/16.;} // 4 by 4 dot pattern
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 h=vec2(size/2),S=vec2(size)*vec2(1.,1.5),q=clamp((vec2(p)+.5)*.5,vec2(.5),h-.5);
float y=texelFetch(t,p,0).r,b=texture(t,(q+vec2(0.,size.y))/S).r-.50196,r=texture(t,(q+vec2(h.x,size.y))/S).r-.50196;
o=vec4(y+1.402*r,y-.344136*b-.714136*r,y+1.772*b,1.);if(lv<255.5)o.rgb=floor(clamp(o.rgb,0.,1.)*(lv-1.)+bay(p))/(lv-1.);}`;
  const UP = `uniform sampler2D t;uniform vec2 size,os;uniform int crisp;
void main(){vec2 x=uv*size;
if(crisp==1){vec2 k=max(os/size,vec2(1.)),i=floor(x-.5),f=x-.5-i;f=clamp((f-.5)*k+.5,0.,1.);o=vec4(texture(t,(i+.5+f)/size).rgb,1.);return;}
vec2 i=floor(x-.5)+.5,f=x-i,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=(i+w2/w)/size,a=(i-1.)/size,b=(i+2.)/size;
vec3 c=texture(t,m).rgb*w.x*w.y+texture(t,vec2(m.x,a.y)).rgb*w.x*w0.y+texture(t,vec2(m.x,b.y)).rgb*w.x*w3.y+texture(t,vec2(a.x,m.y)).rgb*w0.x*w.y+texture(t,vec2(b.x,m.y)).rgb*w3.x*w.y;
float n=w.x*w.y+w.x*(w0.y+w3.y)+w.y*(w0.x+w3.x);o=vec4(clamp(c/n,0.,1.),1.);}`;

  const table = (t, quality, k) => { const s = quality < 50 ? 5000 / quality : 200 - 2 * quality; return t.map(v => Math.max(1, Math.min(255, Math.floor((v * s + 50) / 100)) * k)); };
  function create(g) {
    return {
      reset() {},
      render(job) {
        const P = {}; for (const c of controls) P[c.key] = job.params[c.key] ?? c.def;
        const full = job.full, asp = job.w / job.h, K = (full ? 'full:' : '') + 'digi:', r16 = v => Math.max(16, Math.round(v / 16) * 16);
        const cw = Math.sqrt(P.mp * 1e6 * asp), ch = cw / asp, long = Math.max(cw, ch);
        // Live never processes more than 960 photosites along the long side. `scale` then thins the noise, sharpening
        // and compression so the preview resembles the full picture seen small.
        const scale = full ? Math.min(1, g.maxSize / 1.5 / long) : Math.min(1, Math.min(960, Math.max(480, job.w, job.h)) / long);
        const W = r16(cw * scale), H = r16(ch * scale), size = [W, H], sheet = [W, H * 1.5];
        const im = (k, w, h, opt) => g.scratch(K + k, w, h, opt), drop = k => full && g.freeScratch(K + k), F = { float: true };
        const L = Math.max(job.w, job.h), gw = 384 * job.w / L, gh = 384 * job.h / L, ev = 2 ** P.exposure;

        const down = im('down', gw, gh, F), tmp = im('tmp', gw, gh, F), near = im('near', gw, gh, F);
        g.draw(DOWN, down, { t: job.src, cut: job.finished ? 0 : 1, px: [1 / down.w, 1 / down.h], ev });
        g.draw(BLUR, tmp, { t: down, d: [1 / asp, 0], dv: [0, 0], sg: .011 });
        g.draw(BLUR, near, { t: tmp, d: [0, 1], dv: [0, 1.3 / near.h], sg: .011 });
        const w1 = im('wide1', gw / 4, gh / 4, F), wide = im('wide', gw / 4, gh / 4, F);
        g.draw(BLUR, w1, { t: near, d: [1 / asp, 0], dv: [0, 0], sg: .06 });
        g.draw(BLUR, wide, { t: w1, d: [0, 1], dv: [0, 0], sg: .06 });
        const smr = im('smear', down.w, 1, F), mean = im('mean', 1, 1, F);
        if (P.smear > 0) g.draw(SMEAR, smr, { t: down });
        g.draw(MEAN, mean, { t: near });

        const ang = full ? (job.seed % 628) / 100 : .6, sl = P.shake * .022, cmyg = P.mosaic === 'cmyg' ? 1 : 0;
        const raw = im('raw', W, H, { float: true, nearest: true });
        const lit = !full && im('lit', job.w, job.h, F); if (lit) g.draw(LIT, lit, { t: job.src, cut: job.finished ? 0 : 1 });
        g.draw(RAW_[+!!lit], raw, { src: lit || job.src, cut: job.finished ? 0 : 1, near, wide, smr, S16, S10, shake: [Math.cos(ang) * sl, Math.sin(ang) * sl], size, seed: job.seed | 0, cmyg, asp, ev,
          soft: P.soft * .0036, corner: P.corner * .0075, aper: .42 / H, haze: P.haze * .55, fringe: P.fringe, vig: P.vignette, bend: P.distort * .12, flash: P.flash,
          iso: P.iso, hot: P.hot, band: P.banding, bloom: P.bloom, smear: P.smear, scale });
        const now = new Date(), two = n => [SEG[n / 10 | 0], SEG[n % 10]], dg = [...two(now.getFullYear() % 100), 0, ...two(now.getMonth() + 1), 0, ...two(now.getDate())];
        const rgb = im('rgb', W, H);
        g.draw(DEV, rgb, { raw, mean, size, cmyg, M: MATRIX[P.colour] || MATRIX.compact, wb: [2 ** (P.temp * .55 + P.tint * .16), 2 ** (-P.tint * .22), 2 ** (-P.temp * .75 + P.tint * .16)],
          awb: P.awb, contrast: P.contrast, sat: P.sat, asp, black: .003 + P.haze * .022, dg, comb: Math.round(P.comb * .012 * W / 2) * 2, fx: EFFECT[P.effect] || EFFECT.off, stamp: P.stamp === 'on' ? 1 : 0 });
        drop('raw');
        const y1 = im('ycc', ...sheet), quarter = [W / 4, sheet[1]], a = im('dctA', ...quarter, { float: true, nearest: true }), b = im('dctB', ...quarter, { float: true, nearest: true });
        g.draw(YCC, y1, { t: rgb, size, S10, nr: P.nr, sharp: P.sharp * (.35 + .65 * scale), rad: 1 + 6 * P.nr * scale });
        g.draw(ROWF, a, { t: y1, D: DCT });
        g.draw(COLF, b, { t: a, D: DCT, qy: table(QY, P.jpeg, scale), qc: table(QC, P.jpeg, scale), H });
        g.draw(COLI, a, { t: b, D: DCT });
        drop('dctB');
        g.draw(ROWI, y1, { t: a, D: DCT });
        drop('dctA');
        g.draw(RGB, rgb, { t: y1, size, lv: P.levels });
        const short = full ? Math.max(1440, Math.min(W, H)) : Math.min(job.w, job.h), ow = Math.round(asp < 1 ? short : short * asp), oh = Math.round(asp < 1 ? short / asp : short);
        const out = im('out', ow, oh);
        g.draw(UP, out, { t: rgb, size, os: [out.w, out.h], crisp: P.pixels === 'crisp' ? 1 : 0 });
        return out;
      },
    };
  }
  IC.engines.digi = { controls, macros, create };

  const look = (id, name, blurb, params, aspect) => IC.looks.push(Object.assign({ id: 'digi-' + id, family: 'digi', name, blurb, params }, aspect ? { aspect } : {}));
  look('dusk', 'Dusk Compact', 'A hazy 2 megapixel pocket camera held up at the end of the day.', { mp: 2, soft: .48, corner: .8, haze: .78, fringe: .45, vignette: .42, exposure: .12, iso: 200, bloom: .3, smear: .06, awb: .15, temp: -.1, tint: .3, colour: 'compact', contrast: .4, sat: 1.12, nr: .5, sharp: .6, jpeg: 78 });
  look('party', 'Party Flash', 'Hard, cool flash: hot in the middle, dark toward the edges.', { mp: 3.2, soft: .15, corner: .4, haze: .16, fringe: .3, vignette: 0.6, exposure: -0.6, flash: 0.8, iso: 200, bloom: .2, smear: .05, awb: .1, temp: -0.05, tint: .08, colour: 'compact', contrast: 0.62, sat: 1.12, nr: .4, sharp: 1.2, jpeg: 80 });
  look('floppy', 'Floppy Disk', '640 by 480, squeezed small enough to fit twenty on a disk.', { mp: .31, soft: .25, corner: .3, haze: .22, fringe: .3, vignette: .2, exposure: .1, mosaic: 'cmyg', iso: 100, bloom: .4, smear: .3, awb: .35, temp: -.05, tint: -.05, colour: 'compact', contrast: .4, sat: .95, nr: .3, sharp: 1.6, jpeg: 38 });
  look('flipphone', 'Flip Phone', 'A pinhead lens and a VGA sensor from a hinged phone.', { mp: .31, soft: .5, corner: .5, haze: .42, fringe: .25, vignette: .5, exposure: .05, iso: 320, hot: .15, banding: .4, bloom: 0, smear: 0, awb: .3, temp: -.04, tint: -.28, colour: 'phone', contrast: .35, sat: 1.12, nr: .6, sharp: 1.5, jpeg: 45 });
  look('webcamnight', 'Webcam 2 AM', 'A desk webcam straining in the light of a monitor.', { mp: .31, soft: .4, corner: .4, haze: .4, fringe: .2, vignette: .35, exposure: -.55, iso: 1500, hot: .4, banding: .6, bloom: 0, smear: 0, awb: 0, temp: -.55, tint: .05, colour: 'phone', contrast: .3, sat: 1.05, nr: .7, sharp: 1.1, jpeg: 30 }, '4:3');
  look('keychain', 'Keychain Toy', 'A plastic toy with a tenth of a megapixel and no idea about colour.', { mp: .1, soft: .3, corner: .7, haze: .4, fringe: .5, vignette: .7, distort: .6, exposure: .2, iso: 500, hot: .5, banding: .7, bloom: 0, smear: 0, awb: .45, temp: .28, tint: -.5, colour: 'toy', contrast: .7, sat: 1.7, nr: 0, sharp: .8, jpeg: 55, pixels: 'crisp' });
  look('firstmega', 'First Megapixel', 'The late nineties: cool, careful colour and jagged edges.', { mp: 1.2, soft: .12, corner: .3, haze: .15, fringe: .4, vignette: .2, iso: 100, mosaic: 'cmyg', bloom: .3, smear: .08, awb: .35, temp: -0.34, tint: .05, colour: 'compact', contrast: 0.3, sat: 0.7, nr: .2, sharp: 2.2, jpeg: 55 });
  look('holiday', 'Holiday Four', 'Loud skies and glossy greens from a 4 megapixel compact.', { mp: 4, soft: .1, corner: .3, haze: 0.04, fringe: .4, vignette: .2, exposure: 0.15, iso: 80, bloom: .15, awb: .1, temp: 0.08, colour: 'vivid', contrast: 0.55, sat: 1.28, nr: .3, sharp: 1.4, jpeg: 85 });
  look('lastccd', 'Pocket Five', 'A late, well behaved 5 megapixel pocket camera.', { mp: 5, soft: .1, corner: .25, haze: .12, fringe: .2, vignette: .2, distort: .1, iso: 100, bloom: .1, smear: .05, awb: .1, temp: 0, tint: 0.03, colour: 'compact', contrast: 0.36, sat: 0.95, nr: .3, sharp: 1, jpeg: 92 });
  look('earlyslr', 'Early Reflex', 'A bigger sensor and real glass: gentle contrast and little noise.', { mp: 6, soft: .04, corner: .1, haze: .05, fringe: .1, vignette: 0.2, distort: .04, iso: 60, hot: .03, banding: 0, bloom: 0, smear: 0, awb: .05, temp: 0, colour: 'plain', contrast: 0.06, sat: 0.84, nr: .1, sharp: .5, jpeg: 96 });
  look('mirror', 'Mirror Flash', 'Flash bounced straight back, washed cool and soft.', { mp: 2, soft: .35, corner: .5, haze: .6, fringe: .4, vignette: .55, exposure: -.3, flash: .5, iso: 320, bloom: .4, smear: .1, awb: .2, temp: -.2, tint: .14, colour: 'compact', contrast: .45, sat: .85, nr: .5, sharp: .8, jpeg: 72 });
  look('lastbus', 'Last Bus Home', 'A slow handheld exposure with lamps smearing down the frame.', { mp: 2, soft: .25, corner: .5, haze: .5, fringe: .6, vignette: .4, shake: .28, exposure: .5, iso: 640, hot: .5, bloom: .7, smear: .5, awb: .1, temp: .16, colour: 'compact', contrast: .5, sat: 1.1, nr: .7, sharp: .9, jpeg: 74 });
  look('superzoom', 'Long Zoom', 'Too much lens for its size, with violet edges on everything bright.', { mp: 3, soft: .2, corner: .4, haze: 0.2, fringe: 1, vignette: .3, distort: 0, exposure: .15, iso: 100, bloom: .3, smear: .1, awb: .15, colour: 'compact', contrast: .42, sat: 1, nr: .35, sharp: 1.5, jpeg: 82 });
  look('concert', 'Concert Phone', 'A 1.3 megapixel phone at the back of a loud room.', { mp: 1.3, soft: .4, corner: .5, haze: .55, fringe: .4, vignette: .5, shake: .14, exposure: -.25, iso: 1400, hot: .4, banding: .5, bloom: .2, smear: .35, awb: 0, temp: .1, tint: .12, colour: 'compact', contrast: .55, sat: 1.08, nr: .75, sharp: 1.3, jpeg: 50 });
  look('chat', 'Video Chat', 'Quarter resolution, soft and over-squeezed, for a slow line.', { mp: .1, soft: .3, corner: .3, haze: .35, fringe: .1, vignette: .3, exposure: .1, iso: 300, hot: 0, banding: .3, bloom: 0, smear: 0, awb: .25, temp: .1, tint: 0, colour: 'phone', contrast: .25, sat: .95, nr: .6, sharp: .8, jpeg: 22 }, '4:3');
  look('snowblue', 'Blue Winter', 'White balance set wrong, so the whole day went blue.', { mp: 2, soft: .25, corner: .4, haze: .35, fringe: .35, vignette: .3, exposure: .05, iso: 100, bloom: .25, awb: 0, temp: -.8, tint: -.05, colour: 'compact', contrast: .4, sat: .85, nr: .35, sharp: .9, jpeg: 80 });
  look('birthday', 'Birthday Table', 'Warm lamps, a little flash and the date in the corner.', { mp: 2, soft: .22, corner: .4, haze: .3, fringe: .3, vignette: .4, exposure: 0, flash: 0.3, iso: 320, bloom: .25, awb: .05, temp: 0.55, tint: .03, colour: 'compact', contrast: .42, sat: 1.05, nr: .5, sharp: 1.1, jpeg: 76, stamp: 'on' });
  look('whiteout', 'White Summer', 'Sun in a cheap lens, highlights gone and shadows glowing.', { mp: 1.3, soft: .3, corner: .5, haze: 0.92, fringe: .55, vignette: .15, exposure: 0.85, iso: 64, bloom: .5, smear: .12, awb: .2, temp: .08, tint: .1, colour: 'compact', contrast: 0.22, sat: 0.8, nr: .3, sharp: .7, jpeg: 78 });
  look('attachment', 'Sent Too Often', 'Squeezed for email until the blocks showed.', { mp: .48, soft: .2, corner: .3, haze: .2, fringe: .3, vignette: .25, iso: 160, awb: .2, colour: 'compact', contrast: .5, sat: 1.15, nr: .4, sharp: 1.8, jpeg: 9 });
  // More cameras and more menu settings.
  look('clamshell', 'Pink Clamshell', 'A folding phone that smoothed every face and turned the room to rose.', { mp: 1.2, soft: .4, corner: .3, haze: .5, fringe: .15, vignette: .1, exposure: .4, iso: 200, banding: .15, bloom: .1, smear: 0, awb: .1, temp: .04, tint: .62, colour: 'phone', contrast: .3, sat: 1.15, nr: .95, sharp: 1.2, jpeg: 62 });
  look('camcorder', 'Camcorder Still', 'The photo button on a video camera: two half pictures, not quite in step.', { mp: .35, soft: .2, corner: .2, haze: .22, fringe: .2, vignette: .1, exposure: .1, comb: .55, mosaic: 'cmyg', iso: 160, banding: .1, bloom: .5, smear: .55, awb: .25, temp: -.22, tint: -.12, colour: 'compact', contrast: .25, sat: .9, nr: .3, sharp: 2.6, jpeg: 70 }, '4:3');
  look('window', 'Window Seat', 'Flat grey daylight through a smudged pane and a smudged lens.', { mp: 3.2, soft: .3, corner: .45, haze: 1, fringe: .2, vignette: .25, exposure: -.05, iso: 100, bloom: .1, smear: 0, awb: .5, temp: -.24, tint: -.3, colour: 'plain', contrast: 0, sat: .62, nr: .3, sharp: .4, jpeg: 88 });
  look('afterlight', 'After Sunset', 'Ten minutes after the sun went: indigo air and restless grain.', { mp: 2, soft: .2, corner: .4, haze: .4, fringe: .4, vignette: .5, exposure: -.5, iso: 2400, hot: .5, banding: .1, bloom: .3, awb: 0, temp: -.7, tint: .3, colour: 'vivid', contrast: .5, sat: 1.35, nr: .1, sharp: .8, jpeg: 80 });
  look('flowermode', 'Flower Mode', 'The little tulip icon: a sharp middle, melted edges, petals turned up.', { mp: 3, soft: 0, corner: 1, haze: .2, fringe: .7, vignette: .35, distort: .5, exposure: .1, iso: 80, bloom: .1, awb: 0, temp: .05, tint: .4, colour: 'vivid', contrast: .35, sat: 1.45, nr: .3, sharp: 1.4, jpeg: 84 });
  look('sepiamode', 'Sepia Setting', 'Third item in the effects menu, used once on holiday.', { mp: 2, soft: .25, corner: .4, haze: .35, fringe: .2, vignette: .3, exposure: .1, iso: 160, awb: .1, contrast: .45, nr: .4, sharp: 1.3, jpeg: 66, effect: 'sepia' });
  look('nightflash', 'Slow Sync Night', 'The flash freezes a face while the lamps go on moving.', { mp: 3, soft: .15, corner: .3, haze: .3, fringe: .4, vignette: .4, shake: 1, exposure: -.1, flash: .26, iso: 400, hot: .3, bloom: .4, smear: .2, awb: 0, temp: .3, tint: .05, colour: 'compact', contrast: .55, sat: 1.2, nr: .5, sharp: 1, jpeg: 78 });
  look('overcooked', 'Super Vivid', 'Every enhancement switched on at once.', { mp: 4, soft: 0, corner: .2, haze: 0, fringe: .4, vignette: .25, exposure: .1, iso: 100, bloom: .1, awb: 0, temp: .1, tint: .05, colour: 'vivid', contrast: 1, sat: 1.95, nr: .8, sharp: 3, jpeg: 58 });
  look('greytoy', 'Four Greys', 'A toy camera with four shades and a pattern of dots.', { mp: .02, soft: .2, corner: .2, haze: .1, fringe: 0, vignette: .3, distort: .4, exposure: .2, iso: 200, hot: 0, banding: .3, bloom: 0, smear: 0, awb: 0, contrast: .8, nr: 0, sharp: 3, jpeg: 98, effect: 'mono', levels: 4, pixels: 'crisp' });
  look('webalbum', 'Early Web Album', 'Two hundred and sixteen safe colours, dotted to look like more.', { mp: .16, soft: .15, corner: .2, haze: .1, fringe: .2, vignette: .1, exposure: .2, iso: 100, awb: .2, temp: 0, colour: 'compact', contrast: .5, sat: 1.35, nr: .3, sharp: 1.6, jpeg: 90, levels: 6, pixels: 'crisp' }, '4:3');
  look('cereal', 'Cereal Box Camera', 'Free with twelve tokens: no focus, few colours, lots of heart.', { mp: .08, soft: .75, corner: 1, haze: .8, fringe: .4, vignette: .55, distort: .8, exposure: .1, iso: 260, banding: .4, bloom: 0, smear: 0, awb: .2, temp: -.3, tint: .5, colour: 'toy', contrast: .3, sat: 1.05, nr: .3, sharp: .3, jpeg: 44 });
  look('striplight', 'Strip Light', 'Fluorescent tubes, a tired sensor and nobody checking the colour.', { mp: 1.3, soft: .15, corner: .3, haze: .12, fringe: .3, vignette: .3, exposure: -.1, mosaic: 'cmyg', iso: 640, hot: .2, banding: .6, bloom: .2, smear: .3, awb: 0, temp: -.06, tint: -.95, colour: 'compact', contrast: .6, sat: .85, nr: .4, sharp: 1.9, jpeg: 60 });
  look('sunset', 'Sunset Setting', 'The palm tree icon, which made every evening look like the brochure.', { mp: 4, soft: .15, corner: .4, haze: .5, fringe: .3, vignette: .4, exposure: -.2, iso: 100, bloom: .3, smear: .05, awb: 0, temp: .75, tint: .45, colour: 'vivid', contrast: .5, sat: 1.25, nr: .3, sharp: .9, jpeg: 84 });
  look('nightsight', 'Night Sight', 'Two small lamps nobody can see and a picture made of green.', { mp: .35, soft: .3, corner: .5, haze: .55, fringe: 0, vignette: .7, exposure: -.2, flash: .45, iso: 2200, hot: .4, banding: .5, bloom: .5, smear: .4, awb: 0, contrast: .4, nr: .2, sharp: 2, jpeg: 70, effect: 'night' }, '4:3');
})();
