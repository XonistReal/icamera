// A bent security camera: camera head -> signal processor with crossed data, address and table lines -> a small digital recorder
// with a picture memory and effects of its own -> display writing -> composite video out.
// Made after studying a video of such a rig. What that recorder does inside is not published, so the causes named here are our
// reading of what is seen: each step works on numbers the way a fault in that place would, but it is no copy of a real circuit.
// Faults are worked out at the camera's own 540 lines, live and in photos, so both show the same picture.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
(() => {
  const N = (group, key, label, min, max, step, def, help) => ({ group, key, label, min, max, step, def, help }), O = (group, key, label, options, def, help) => ({ group, key, label, options, def, help });
  // Colour tables: where on the scale, then red green blue as sent to the screen. Made up by eye after the clip.
  const TABLES = [
    ['rainbow', 'Rainbow', [0, 255, 96, 255, .1, 255, 60, 150, .17, 250, 50, 20, .27, 255, 150, 0, .36, 60, 190, 20, .44, 0, 150, 10, .55, 30, 225, 90, .64, 60, 225, 255, .75, 40, 90, 255, .86, 130, 50, 245, .94, 225, 60, 255, 1, 255, 96, 255]],
    ['bluewall', 'Blue wall', [0, 0, 20, 190, .1, 0, 50, 215, .24, 0, 110, 200, .36, 30, 160, 170, .46, 140, 190, 120, .54, 255, 205, 80, .575, 90, 40, 210, .6, 0, 60, 20, .67, 40, 70, 10, .73, 150, 50, 50, .82, 235, 65, 130, .92, 255, 110, 195, 1, 250, 70, 235]],
    ['redlime', 'Red and lime', [0, 185, 0, 170, .1, 200, 0, 90, .2, 205, 0, 15, .3, 175, 40, 0, .42, 165, 110, 0, .54, 100, 225, 40, .58, 120, 20, 190, .61, 150, 70, 0, .7, 135, 130, 10, .78, 110, 190, 40, .87, 60, 235, 150, 1, 90, 255, 255]],
    ['violet', 'Violet', [0, 110, 0, 180, .14, 160, 0, 215, .28, 195, 60, 235, .4, 150, 110, 215, .52, 70, 205, 140, .575, 30, 20, 60, .61, 170, 0, 20, .7, 120, 15, 30, .76, 60, 60, 140, .85, 50, 140, 225, 1, 110, 235, 255]],
    ['acid', 'Acid', [0, 110, 0, 24, .1, 200, 6, 30, .18, 150, 30, 0, .24, 0, 70, 10, .34, 10, 170, 10, .46, 30, 250, 30, .57, 150, 255, 90, .61, 200, 120, 250, .65, 250, 80, 0, .84, 250, 120, 0, 1, 224, 10, 10]],
    ['iron', 'Hot iron', [0, 8, 4, 34, .18, 60, 6, 110, .38, 170, 20, 120, .56, 235, 70, 50, .76, 255, 160, 30, .9, 255, 225, 110, 1, 255, 250, 225]],
    ['deep', 'Deep water', [0, 4, 12, 34, .25, 8, 44, 88, .5, 22, 112, 138, .75, 120, 200, 190, 1, 240, 248, 228]],
    ['rose', 'Rose dusk', [0, 26, 16, 52, .25, 88, 40, 104, .48, 196, 84, 124, .7, 248, 158, 130, .86, 255, 212, 176, 1, 255, 244, 226]],
    ['sweets', 'Sweets', [0, 214, 244, 236, .135, 214, 244, 236, .14, 140, 192, 206, .19, 134, 184, 198, .195, 214, 244, 236, .22, 214, 244, 236, .225, 126, 156, 156, .38, 126, 156, 156, .385, 140, 192, 206, .45, 140, 192, 206, .46, 236, 246, 240, .5, 236, 246, 240, .51, 202, 158, 122, .62, 202, 158, 122, .63, 244, 108, 240, .93, 244, 108, 240, .94, 236, 246, 240, 1, 236, 246, 240]],
    ['night', 'Night green', [0, 2, 12, 6, .3, 12, 66, 32, .65, 70, 176, 84, .88, 176, 240, 150, 1, 240, 255, 220]],
    ['cloud', 'Rainbow sky', [0, 4, 3, 6, .5, 8, 6, 10, .52, 230, 40, 210, .57, 100, 0, 245, .62, 236, 10, 60, .67, 250, 40, 10, .71, 250, 220, 0, .76, 30, 170, 20, .81, 0, 130, 60, .85, 20, 190, 235, .89, 210, 240, 250, .93, 60, 90, 240, 1, 130, 0, 245]],
  ];
  const TI = Object.fromEntries(TABLES.map((t, i) => [t[0], i]));
  const DUO = { off: null, amber: [[24, 26, 38], [255, 208, 134]], magenta: [[20, 14, 24], [214, 84, 206], [128, 226, 240], [250, 244, 250]], ice: [[14, 32, 58], [178, 226, 240]], lime: [[8, 20, 12], [172, 250, 70]], bone: [[20, 18, 20], [234, 228, 214]], rose: [[62, 14, 42], [255, 172, 178]], blueprint: [[24, 46, 128], [222, 232, 255]], receipt: [[34, 34, 42], [236, 234, 222]] };
  const FILL = { steel: [46, 100, 132], black: [4, 3, 6], red: [226, 14, 54], pink: [238, 62, 232], lime: [170, 232, 30], night: [10, 14, 62], grey: [92, 88, 96], white: [240, 236, 240], spectrum: [150, 110, 130] };
  const SWAP = { none: 0, near: 1, far: 2, turn: 3, back: 4 }, KIND = { wrap: 0, mirror: 1, clip: 2 }, DITHER = { none: 0, grid: 1, dots: 2, noise: 3, worm: 4, lines: 5 };
  const controls = [
    N('Camera', 'exposure', 'Exposure', -2, 2, .05, -.25, 'How much light the small lens lets through. These cameras ran dark to hold on to the sky.'),
    N('Camera', 'iris', 'Hunting iris', 0, 1, .01, .35, 'An electronic iris that follows the brightness of the scene, a little late and never quite settled.'),
    N('Camera', 'barrel', 'Barrel bend', 0, 1, .01, .3, 'Straight lines bowing outward in the wide little lens.'),
    N('Camera', 'soft', 'Lens softness', 0, 1, .01, .25, 'Blur before the picture becomes numbers.'),
    N('Camera', 'glow', 'Lens glow', 0, 1, .01, .15, 'Bright light spreading inside the lens.'),
    N('Camera', 'fringe', 'Lilac fringe', 0, 1, .01, .45, 'Violet light beside blown skies and lamps.'),
    N('Camera', 'corners', 'Dark corners', 0, 1, .01, .2, 'Light lost toward the corners.'),
    N('Camera', 'grain', 'Sensor noise', 0, 1, .01, .15, 'Restless numbers from a small sensor. Folding turns them into speckle.'),
    N('Camera', 'sharp', 'Outline', 0, 1, .01, .55, 'The hard black and white line such cameras draw along every edge.'),
    N('Camera', 'sat', 'Colour', 0, 4, .01, .6, 'Colour strength. Plain security cameras had little.'),
    N('Camera', 'contrast', 'Contrast', 0, 1, .01, .35, 'Steepness of the tones. The middle stays where it is.'),
    O('Processor', 'path', 'Bent path', [['rgb', 'Each colour'], ['y', 'Brightness']], 'rgb', 'Which numbers run through the crossed wires: red, green and blue one by one, or brightness alone with the colour laid back over it.'),
    N('Processor', 'fold', 'Top bits lost', 0, 4, .01, 0, 'How many of the highest data lines are cut. Values too big for the rest start again from zero, which draws contours.'),
    O('Processor', 'foldkind', 'When full', [['wrap', 'Start again'], ['mirror', 'Turn back'], ['clip', 'Stay white']], 'wrap', 'What happens to a number that no longer fits.'),
    O('Processor', 'swap', 'Crossed lines', [['none', 'None'], ['near', 'Top two'], ['far', 'Top and third'], ['turn', 'All by one'], ['back', 'Top four reversed']], 'none', 'Data lines soldered to the wrong place.'),
    N('Processor', 'flip', 'Inverted lines', 0, 15, 1, 0, 'Which of the top four data lines arrive upside down, counted in binary.'),
    N('Processor', 'stuck', 'Stuck line', 0, 5, 1, 0, 'One data line held at on, counted from the top. Nothing at 0.'),
    N('Processor', 'flat', 'Dead tones', 0, 1, .01, 0, 'Dark tones below this all come out as the same flat grey.'),
    N('Processor', 'weave', 'Woven shadows', 0, 1, .01, 0, 'The position counter leaking on to the data lines, seen as woven colour in dark places.'),
    N('Processor', 'hatch', 'Line hatching', 0, 1, .01, 0, 'Odd lines read slightly high, so every contour breaks into fine lines.'),
    N('Processor', 'mosaic', 'Colour mosaic', 0, 1, .01, 0, 'The red, green and blue dots of the sensor left showing.'),
    N('Processor', 'hue', 'Colour phase', -180, 180, 1, 0, 'Turns all colours round the wheel.'),
    O('Table', 'table', 'Colour table', [['off', 'Off'], ...TABLES.map(t => [t[0], t[1]])], 'off', 'Brightness looked up in a memory full of colours, as a heat camera does.'),
    N('Table', 'tablemix', 'Table strength', 0, 1, .01, 1, 'How much of the table replaces the real colours.'),
    N('Table', 'span', 'Trips through', .2, 5, .01, 1, 'How often the table is run through between black and white.'),
    N('Table', 'start', 'Starting point', 0, 1, .001, 0, 'Where in the table black begins.'),
    N('Table', 'rings', 'Rings', -5, 5, .01, 0, 'The correction for dark corners added to the value until both run over together, which draws rings.'),
    N('Table', 'cycle', 'Cycling', -1, 1, .01, 0, 'Colours moving through the table by themselves.'),
    N('Table', 'step', 'Changing tables', 0, 2, .01, 0, 'How often per second the address of the table jumps to the next one.'),
    N('Memory', 'late', 'Late colours', 0, 1, .01, 0, 'Green and blue read from older pictures, so movement leaves coloured copies. A still photo shifts them a little instead.'),
    N('Memory', 'prism', 'Rainbow slide', 0, 1, .01, 0, 'Blown light held too long. Red, green and blue let go at different lines and leave a rainbow.'),
    N('Memory', 'drag', 'Dragged pixels', 0, 1, .01, 0, 'How far a bright pixel is repeated when its address stops counting.'),
    N('Memory', 'threads', 'How many threads', 0, 1, .01, .5, 'The share of columns or rows with the fault.'),
    N('Memory', 'dragat', 'Held above', .05, 1, .01, .7, 'How bright a pixel must be to be dragged.'),
    O('Memory', 'dragdir', 'Direction', [['down', 'Down'], ['side', 'Sideways']], 'down', 'Which address counter sticks: rows or columns.'),
    N('Memory', 'streak', 'Streaks', 0, 1, .01, 0, 'Pixels read only now and then and repeated in between. Strong edges start afresh.'),
    N('Memory', 'rowbit', 'Row address stuck', 0, 6, 1, 0, 'A line of the row address stuck, which repeats bands of the picture. Higher is coarser.'),
    N('Memory', 'colbit', 'Column address stuck', 0, 6, 1, 0, 'The same for columns.'),
    N('Memory', 'slip', 'Slipping bands', 0, 1, .01, 0, 'Bands of lines read from a little further along.'),
    N('Memory', 'motion', 'Motion errors', 0, 1, .01, 0, 'Blocks moved by the wrong amount, with blue and green scraps where the correction missed.'),
    N('Memory', 'echo', 'Echo', 0, .95, .01, 0, 'How much of the last picture stays.'),
    N('Memory', 'slide', 'Echo slide', -1, 1, .01, .3, 'How far the older picture moves down before it is shown again.'),
    N('Recorder', 'squeeze', 'Squeezing', 0, 1, .01, .35, 'Fine detail thrown away in small blocks to save room.'),
    N('Recorder', 'levels', 'Tones per colour', 2, 64, 1, 64, 'How many steps each colour may have.'),
    O('Recorder', 'dither', 'Dot pattern', [['none', 'None'], ['grid', 'Grid'], ['dots', 'Print dots'], ['noise', 'Dust'], ['worm', 'Worms'], ['lines', 'Lines']], 'none', 'The pattern that hides missing tones.'),
    N('Recorder', 'dot', 'Dot size', 1, 6, 1, 1, 'Size of the dots and steps, in camera pixels.'),
    O('Recorder', 'duo', 'Two colours', [['off', 'Off'], ['amber', 'Amber on navy'], ['magenta', 'Magenta on white'], ['ice', 'Ice'], ['lime', 'Lime'], ['bone', 'Bone on black'], ['rose', 'Rose'], ['blueprint', 'Blueprint'], ['receipt', 'Ink on paper']], 'off', 'The whole picture in one dark and one light colour.'),
    N('Recorder', 'contour', 'Contour lines', 0, 1, .01, 0, 'A line wherever the tone crosses a step.'),
    N('Recorder', 'key', 'Key level', 0, 1, .01, 0, 'Parts darker than this are cut out and filled. Nothing at 0.'),
    O('Recorder', 'keyside', 'Cut out', [['dark', 'Dark parts'], ['bright', 'Bright parts']], 'dark', 'Which side of the key level is filled.'),
    O('Recorder', 'keyfill', 'Filled with', [['steel', 'Steel blue'], ['black', 'Black'], ['red', 'Red'], ['pink', 'Pink'], ['lime', 'Lime'], ['night', 'Night blue'], ['grey', 'Grey'], ['white', 'White'], ['spectrum', 'Rainbow stripes']], 'steel', 'The colour in the cut out parts.'),
    O('Recorder', 'keep', 'The rest', [['picture', 'Picture'], ['white', 'Hard colours']], 'picture', 'What is left where nothing is cut out: the picture, or each colour fully on or off.'),
    O('Display', 'osd', 'Screen writing', [['off', 'Off'], ['corner', 'Date and number'], ['aim', 'Frame and cross']], 'off', 'Camera number, date and counters written over the picture.'),
    N('Display', 'composite', 'Video cable', 0, 1, .01, .25, 'Colour smeared sideways by a thin video cable.'),
    N('Display', 'scan', 'Screen lines', 0, 1, .01, 0, 'Dark gaps between the lines.'),
    O('Display', 'lines', 'Camera lines', [['540', '540'], ['360', '360'], ['240', '240'], ['144', '144']], '540', 'How many lines the camera has. Fewer means bigger pixels.'),
    N('Sound', 'alive', 'Own movement', 0, 1, .01, .3, 'How much the faults drift when no sound is moving them.'),
  ];
  const macros = [
    { key: 'light', label: 'Light', less: 'Dark', more: 'Bright', params: { exposure: [-1.1, .9] } },
    { key: 'colour', label: 'Colour', less: 'Grey', more: 'Loud', params: { sat: [0, 3], tablemix: [.35, 1] } },
    { key: 'wheel', label: 'Colour wheel', less: 'Turn back', more: 'Turn on', params: { hue: [-170, 170], start: [0, 1] } },
    { key: 'bits', label: 'Broken bits', less: 'Mended', more: 'Folded', params: { fold: [0, 1.7], weave: [0, .5], hatch: [0, .3] } },
    { key: 'melt', label: 'Melting', less: 'Solid', more: 'Running', params: { drag: [0, .42], prism: [0, .2], streak: [0, .2], echo: [0, .5] } },
    { key: 'dirt', label: 'Cheapness', less: 'Clean', more: 'Crushed', params: { squeeze: [0, 1], levels: [64, 7], grain: [0, .35], mosaic: [0, .45], motion: [0, .35] } },
    { key: 'edges', label: 'Edges', less: 'Smooth', more: 'Inked', params: { sharp: [0, 1], soft: [.9, 0], contour: [0, .55] } },
  ];
  // What sound moves when a look names nothing else. amt is a share of the knob's whole way.
  const react = [{ from: 'bass', to: 'fold', amt: .12 }, { from: 'mid', to: 'hue', amt: .2 }, { from: 'high', to: 'grain', amt: .25 }, { from: 'level', to: 'glow', amt: .3 }, { from: 'hit', to: 'drag', amt: .2 }];

  const LUM = 'const vec3 Y3=vec3(.299,.587,.114);float Y(vec3 c){return dot(c,Y3);}\n';
  const DOWN = IC.GLSL + LUM + `uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);float b=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec3 c=toLin(texture(t,uv+(vec2(x,y)-1.5)*.25*px).rgb);s+=c;b+=smoothstep(.72,1.,max(c.r,max(c.g,c.b)));}o=vec4(s,b)/16.;}`;
  const BLUR = `uniform sampler2D t;uniform vec2 d;void main(){vec4 s=vec4(0.);float w=0.;for(int i=-7;i<=7;i++){float k=exp(-float(i*i)*.045);s+=k*texture(t,uv+d*float(i));w+=k;}o=s/w;}`;
  // The iris looks at the whole scene and moves toward a middle grey.
  const IRIS = LUM + `uniform sampler2D t,prev;uniform float k;void main(){float s=0.;for(int y=0;y<10;y++)for(int x=0;x<10;x++)s+=Y(min(texture(t,(vec2(x,y)+.5)/10.).rgb,1.));s=clamp(.2/(s/100.+.02),.45,2.4);o=vec4(mix(texture(prev,vec2(.5)).r,s,k));}`;

  const CAM = IC.GLSL + LUM + `uniform sampler2D src,near,iris;uniform float asp,ev,hunt,soft,barrel,glow,fringe,corners,grain,px;uniform int seed;
void main(){
  vec2 A=vec2(asp,1.),d=uv-.5;float r2=dot(d*A,d*A)/(dot(A,A)*.25);
  vec2 c=.5+d*(1.+barrel*.34*r2)/(1.+barrel*.34),k=px*(.45+soft*2.6)/A;
  vec3 L=vec3(0.);float b=0.;
  for(int i=0;i<5;i++){float a=float(i)*2.399963;L+=toLin(texture(src,c+vec2(cos(a),sin(a))*sqrt((float(i)+.3)/5.)*k).rgb);}
  L/=5.;
  vec2 s=d*r2*fringe*.006;L.r=mix(L.r,toLin(texture(src,c+s).rgb).r,.6*min(1.,fringe*4.));L.b=mix(L.b,toLin(texture(src,c-s).rgb).b,.6*min(1.,fringe*4.));
  for(int i=0;i<6;i++){float a=float(i)*1.0472+.3;vec3 v=texture(src,c+vec2(cos(a),sin(a))*px*4.2/A).rgb;b+=smoothstep(.86,.98,min(v.r,min(v.g,v.b)));}
  vec4 n=texture(near,c);
  float own=smoothstep(.5,.95,Y(L)),full_=min(L.r,min(L.g,L.b));
  L=mix(L,n.rgb*1.15,glow*.6)+n.a*glow*.35;
  float gain=ev*mix(1.,texture(iris,vec2(.5)).r,hunt)/pow(1.+corners*.7*r2,2.);
  L*=gain;L+=b/6.*(1.-own)*fringe*vec3(.2,.05,.42);
  vec3 v=pow(max(L,0.),vec3(1./2.2));
  v=1.-pow(max(1.-v*.94,0.),vec3(1.12));                                  // a soft shoulder, then it clips
  ivec2 p=ivec2(gl_FragCoord.xy);vec3 g=gauss3(p,seed);
  v+=(g.x*.7+(g-g.x)*.6)*grain*.075*(1.1-.6*min(Y(v),1.));
  v=mix(vec3(.07,.064,.074),vec3(1.),v);                                  // black is never quite black
  // Alpha: where the sensor was full, whatever the gain made of it.
  o=vec4(v,step(.72,full_+.25*n.a));}`;

  // One number of ten bits on its way through the crossed wires.
  const RAW = IC.GLSL + LUM + `uniform sampler2D cam;uniform ivec2 size;uniform float sharp,sat,contrast,fold,over,flat_,weave,hatch,asp,t;uniform int kind,swap_,flip,stuck,path;
int bit(int c,int n){return (c>>n)&1;}
int trade(int c,int a,int b){int x=bit(c,a)^bit(c,b);return c^((x<<a)|(x<<b));}
float bent(float v){
  v*=exp2(kind==2?fold*.3:fold);
  if(kind==1){v=mod(v,2.);v=v>1.?2.-v:v;}
  int c=kind==0?int(floor(v*1023.+.5))&1023:int(clamp(v,0.,1.)*1023.+.5);
  if(swap_==1)c=trade(c,9,8);else if(swap_==2)c=trade(c,9,7);else if(swap_==3)c=((c<<1)&1023)|(c>>9);else if(swap_==4)c=trade(trade(c,9,6),8,7);
  c^=flip<<6;
  if(stuck>0)c|=1<<(10-stuck);
  return float(c)/1023.;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),m=size-1;
  #define AT(x,y) texelFetch(cam,clamp(p+ivec2(x,y),ivec2(0),m),0).rgb
  vec3 c=AT(0,0),l=(AT(2,0)+AT(-2,0)+AT(0,2)+AT(0,-2)+AT(1,1)+AT(-1,1)+AT(1,-1)+AT(-1,-1))*.125;
  float y0=Y(c),yl=Y(l),e=(y0-yl)*sharp*4.2;
  vec3 s=c+clamp(e,-.5,.5);
  float y=Y(s);s=y+(s-y)*sat;s=mix(s,smoothstep(vec3(-.08),vec3(1.02),s),contrast);
  vec3 x=s;s=clamp(s,0.,1.);y=Y(s);x-=s;x=sign(x)*max(abs(x)-.05,0.)*over;  // what an outline adds beyond black and white runs over too
  vec2 f=vec2(p);
  if(hatch>0.){vec3 h=rand3(ivec2((p.x+int(rand3(ivec2(p.y,3),5).x*9.))/5,p.y),19);s+=x+hatch*(.085*((p.y&1)==0?-1.:1.)+.06*(h.x-.5));}else s+=x;
  vec3 b;
  if(path==0)b=vec3(bent(s.r),bent(s.g),bent(s.b));else{float v=Y(s),w=bent(v);b=w+(s-v)*min(w/max(v,.05),1.6);}
  if(over>0.&&fold==0.)b+=x;
  if(fold>0.)b=mix(b,smoothstep(vec3(.1),vec3(.84),b),contrast); // the recorder's own steep tones, after the fault
  // Dead tones: the lowest codes all read the same.
  float low=mix(y,yl,.35);
  b=mix(b,vec3(.37,.355,.385)+(s-flat_*.5)*(.3+.7*max(flat_-.45,0.)),step(low,flat_)*step(.001,flat_));
  // The counters for row and column cross over to the data: a pattern that leans and wanders, each colour at its own moment.
  float dark=1.-smoothstep(weave*.42-.06,weave*.42+.03,low);
  if(weave>0.&&dark>0.){
    // Long flat patches, each in one colour, cut up by the fine count of the columns.
    vec2 n=vec2(f.x/62.+t*.04,(f.y+2.*sin(f.x*.019+t*.3)+5.*sin(f.y*.061+f.x*.005))/8.),u=fract(n);n-=u;n.x=mod(n.x,4096.);u.x=smoothstep(0.,1.,u.x);ivec2 k=ivec2(n);
    vec3 h=mix(mix(rand3(k,37),rand3(k+ivec2(1,0),37),u.x),mix(rand3(k+ivec2(0,1),37),rand3(k+1,37),u.x),smoothstep(.1,.9,u.y));
    vec3 w=vec3(.16,.15,.2)+vec3(.86,.05,.2)*smoothstep(.54,.68,h.x)+vec3(.05,.45,.13)*smoothstep(.44,.6,h.y)*(1.-smoothstep(.5,.66,h.x))+vec3(.2,.18,.7)*smoothstep(.5,.66,h.z)*(1.-.75*smoothstep(.5,.66,h.x));w*=(.85+.55*rand3(ivec2((p.x+p.y*3)/7,p.y/2),51).x);
    float q=.5+.5*sin(f.x*1.5708+2.2*sin(f.y*.1+f.x*.023+t)+.5*sin(f.y*.41));w=w*(.1+1.15*smoothstep(.25,.85,q))*((p.y&1)==0?1.1:.55)+.14*q;
    vec3 dk=vec3(.1,.09,.12)+y*.5;b=mix(b,mix(dk,dk*.3+w*.66,.35+.65*weave),dark);}
  o=vec4(over>0.&&fold==0.?b:clamp(b,0.,1.),y+2.*texelFetch(cam,p,0).a);}`; // a 2 on top marks a full sensor

  // Dots of the sensor, colour phase, table and key.
  const COL = IC.GLSL + LUM + `uniform sampler2D raw,lut;uniform ivec2 size;uniform float prism,mosaic,hue,mixin,span,start,rings,asp,row,rows,key,ksoft;uniform int seed,table_,kside,keep;uniform vec3 fill;uniform float crush,spec;
int site(ivec2 p){return (p.x&1)+2*(p.y&1);}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),m=size-1;vec4 c0=texelFetch(raw,p,0);float burnt=step(1.5,c0.a);c0.a-=2.*burnt;vec3 c=c0.rgb;
  if(mosaic>0.){
    vec3 s=vec3(0.),w=vec3(0.);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),m);int k=site(q);vec3 f=k==1?vec3(1.,0.,0.):k==2?vec3(0.,0.,1.):vec3(0.,1.,0.);float g=float((2-abs(x))*(2-abs(y)));s+=f*g*texelFetch(raw,q,0).rgb;w+=f*g;}
    vec3 f=site(p)==1?vec3(1.,.12,.12):site(p)==2?vec3(.12,.12,1.):vec3(.12,1.,.12);
    c=mix(c,s/w,min(1.,mosaic*2.));c=mix(c,c*f*(site(p)==1||site(p)==2?1.3:.66),max(0.,mosaic*2.-1.)*.85);}
  if(hue!=0.){float cs=cos(hue),sn=sin(hue);float y=Y(c);vec2 k=vec2((c.b-y)*.564,(c.r-y)*.713);k=mat2(cs,sn,-sn,cs)*k;c=vec3(y+1.403*k.y,y-.344*k.x-.714*k.y,y+1.773*k.x);c=clamp(c,0.,1.);}
  if(table_==1){
    float yc=Y(c);
    if(crush>0.){ivec2 q=(p/8)*8;float b=(Y(texelFetch(raw,min(q+2,m),0).rgb)+Y(texelFetch(raw,min(q+ivec2(6,2),m),0).rgb)+Y(texelFetch(raw,min(q+ivec2(2,6),m),0).rgb)+Y(texelFetch(raw,min(q+6,m),0).rgb))*.25;yc=mix(yc,b,crush*step(abs(b-yc),.07));} // squeezed in blocks before the lookup
    float i=yc*span*.999+start+rings*dot(uv-.5,uv-.5)*2.;
    i=i==1.?1.:fract(i);vec3 q=texture(lut,vec2((i*255.+.5)/256.,(row+.5)/rows)).rgb;c=mix(c,q,mixin);}
  if(key>0.){
    vec3 h=rand3(p,seed)-.5;float k=key,cut=kside==1?1.-key:key;vec3 f_=spec>0.?.52+.43*cos(6.2831853*((uv.x*asp-uv.y*.62)*1.9-spec+vec3(0.,.67,.33))):fill,deep=(c0.rgb-.4)*.7*smoothstep(.55,1.,cut); // when nearly all is cut out, a trace of it stays
    if(keep==1){vec3 h2=rand3(ivec2(p.x/15,9),43)-.5,h3=rand3(ivec2((p.x+int(rand3(ivec2(p.y,1),seed).x*5.))/4,p.y),seed)-.5;
      vec3 on=step(vec3(clamp(k,.2,.85))+(h*.3+h3.x*2.2)*ksoft+h2*ksoft*1.5,vec3(c0.a)+(c0.rgb-Y(c0.rgb))*.25);if(kside==1)on=1.-on;float any=max(on.r,max(on.g,on.b));c=mix(f_+deep,on*vec3(.95,.93,.96),any);}
    else{float on=step(k+h.x*ksoft,c0.a);if(kside==1)on=1.-on;if(spec>0.)f_*=.72+min(c0.a,.6)*.6;c=mix(f_+deep,c,on);}}
  if(prism>0.){c=mix(c,vec3(.96,.94,.97),burnt*.55);c0.a=max(c0.a*.8,burnt);}
  o=vec4(c,c0.a);}`;

  // The picture memory and its address counters.
  const MEM = IC.GLSL + LUM + `uniform sampler2D cur,gre,blu,last,prev;uniform ivec2 size;uniform float prism,drag,threads,at,streak,slip,motion,echo,slide,late,t;uniform vec2 drift;uniform int side,rowbit,colbit,seed,slow;
ivec2 m;vec4 get(sampler2D s,vec2 p){return texelFetch(s,clamp(ivec2(p),ivec2(0),m),0);}
void main(){
  m=size-1;ivec2 p=ivec2(gl_FragCoord.xy);
  if(slip>0.){int b=p.y/(6+int(38.*rand3(ivec2(p.y/48,3),slow).x));vec3 h=rand3(ivec2(b,1),slow);if(h.x<slip*.7)p.x+=int((h.y-.5)*slip*.3*float(size.x));p.x=((p.x%size.x)+size.x)%size.x;}
  if(rowbit>0)p.y&=~(1<<(rowbit-1));if(colbit>0)p.x&=~(1<<(colbit-1));
  vec2 f=vec2(p)+.5,dir=side==1?vec2(1.,0.):vec2(0.,1.);
  float along=side==1?f.x:f.y,len=side==1?float(size.x):float(size.y);int lane=side==1?p.y:p.x;
  vec4 c=get(cur,f);
  if(streak>0.){ // a pixel is read, then repeated; a strong edge makes the counter start again
    vec3 h=rand3(ivec2(lane,11),77);float n=1.+floor(streak*.34*len*h.x*h.x+streak*6.);float u=floor((along+h.y*n)/n)*n-h.y*n;vec2 q=f+dir*(max(u,0.)+.5-along);vec4 s=get(cur,q);s.g=get(cur,q+dir*n*.5*(h.z-.2)).g;s.b=get(cur,q-dir*n*.5*(h.z-.2)).b;
    if(abs(s.a-c.a)<.13+.1*streak)c=vec4(mix(c.rgb,s.rgb,min(1.,streak*3.)),c.a);}
  if(late>0.){c.g=get(gre,f+drift).g;c.b=get(blu,f+drift*2.).b;}
  if(motion>0.){
    ivec2 bl=p/16;vec3 h=rand3(bl,slow);vec2 mv=(h.xy-.5)*vec2(54.,26.)*motion;
    if(h.z<motion*.3)c=get(last,f+mv);
    vec2 cell=(floor(f/vec2(7.,4.))+.5)*vec2(7.,4.);vec3 g=rand3(ivec2(cell),slow);
    float d=abs(get(cur,cell).a-get(last,cell+vec2(5.,2.)+mv*.3).a);
    if(d>mix(.24,.035,motion)&&g.x<.25+.6*motion&&c.a<.7){vec3 k=g.y<.5?vec3(.05,.42,.95):g.y<.82?vec3(.1,.62,.85):g.y<.94?vec3(.1,.62,.2):vec3(.8,.15,.1);c.rgb=mix(c.rgb,k,.85);}}
  if(prism>0.){
    // Blown light is latched and carried along; the three colours let go one after another.
    vec3 h=rand3(ivec2(lane/2,5),9);float L=prism*.42*len*(.97+.06*h.x),st=L/14.,d=1e4;vec2 q;
    if(c.a<at){
      for(int i=0;i<15;i++){float u=(floor(along/st)-float(i))*st;if(u<0.)break;q=f+dir*(u-along);if(get(cur,q).a>=at){d=along-u;break;}}
      if(d<1e4){float a=max(d-st,0.),b=d;for(int i=0;i<4;i++){float n=(a+b)*.5;if(get(cur,f-dir*n).a>=at)b=n;else a=n;}
        float x=b/L;if(x<1.){
          float e=x*6.;vec3 k=mix(vec3(.8,1.,1.),vec3(.1,.95,.85),clamp(e*2.,0.,1.));k=mix(k,vec3(.35,.92,.05),smoothstep(.4,1.,e));k=mix(k,vec3(1.,.62,0.),smoothstep(1.3,2.4,e));k=mix(k,vec3(1.,.35,.75),smoothstep(2.4,3.4,e));k=mix(k,vec3(.72,.28,1.),smoothstep(3.6,4.6,e));k=mix(k,vec3(.1,.3,.95),smoothstep(4.6,5.6,e));
          c.rgb=mix(c.rgb,max(c.rgb*.5,min(k,1.)),.94);}}}}
  if(drag>0.){
    vec3 h=rand3(ivec2(lane,23),41),h2=rand3(ivec2(lane,29),43);
    if(drag>.5&&h2.y<threads*.45&&along<len*h.z)c.rgb*=mix(vec3(1.),vec3(.34,.24,.42)+.3*h,min(1.,drag*3.-1.5)); // some columns never fill from the top
    if(h2.x<threads){
      float mx=drag*drag*.9*len+3.;vec3 L=mx*(.15+.85*h*h),val=vec3(0.),got=vec3(0.);float st=max(1.,mx/16.);
      for(int i=0;i<17;i++){float u=(floor(along/st+h2.y)-h2.y-float(i))*st,d=along-u;if(u<0.)break;if(d<0.)continue;vec3 s=get(cur,f-dir*d).rgb,k=step(at,s)*step(vec3(d),L)*(1.-got);val+=k*s;got+=k;}
      float any=max(got.r,max(got.g,got.b));vec3 v=val*(.75+.25*h2.z);v=max(v,(1.-got)*max(v.r,max(v.g,v.b))*.36*smoothstep(.4,.8,drag)); // long threads come out paler
      c.rgb=max(c.rgb*mix(1.-.65*any,1.,step(at,Y(c.rgb))),v);}}
  if(echo>0.){vec3 b=get(prev,f-vec2(0.,slide*9.)).rgb;c.rgb=mix(c.rgb,max(c.rgb,b*.96),min(1.,echo*1.05));}
  o=c;}`;

  const SMALL = 'uniform sampler2D t;uniform vec2 px;void main(){vec4 s=vec4(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texture(t,uv+(vec2(x,y)-1.5)*.25*px);o=s/16.;}';
  const REC = IC.GLSL + LUM + `uniform sampler2D t,blk;uniform ivec2 size;uniform float squeeze,levels,dot_,contour;uniform int dither,duo,seed;uniform vec3 ink,mid,mid2,paper;uniform float press;
float noise(vec2 p){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);float a=rand3(i,5).x,b=rand3(i+ivec2(1,0),5).x,c=rand3(i+ivec2(0,1),5).x,d=rand3(i+1,5).x;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float grid(ivec2 p){int v=0;for(int i=0;i<3;i++){int x=(p.x>>i)&1,y=(p.y>>i)&1;v=v*4+((x^y)*2+y);}return (float(v)+.5)/64.;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),q=p/int(dot_);vec2 at=(dot_>1.?vec2(q*int(dot_))+dot_*.5:gl_FragCoord.xy)/vec2(size),e=1./vec2(size);
  vec3 c=texture(t,at).rgb;
  if(squeeze>0.){ // detail below a limit is dropped, and colour kept only coarsely
    vec3 b=texture(blk,at).rgb,h=(texture(t,at+vec2(1.5,0.)*e).rgb+texture(t,at-vec2(1.5,0.)*e).rgb+c)/3.;
    vec3 d=mix(c,h,squeeze*.8)-b;float a=abs(Y(d)),k=smoothstep(.0,.02+.1*squeeze,a);vec3 cell=texelFetch(blk,ivec2(at*vec2(textureSize(blk,0))),0).rgb;
    vec3 flat_=mix(b,cell,squeeze*.55);c=mix(c,flat_+mix(d,vec3(Y(d)),squeeze*.35)*k,min(1.,squeeze*1.6));}
  float n=0.;
  if(dither==1)n=grid(q)-.5;else if(dither==2){vec2 r=mat2(.7071,.7071,-.7071,.7071)*vec2(q)*1.05;n=.5*(sin(r.x)*sin(r.y));}
  else if(dither==3)n=rand3(q,seed).x-.5;else if(dither==4){vec2 f=vec2(q);n=(fract(noise(f*.11)*7.+f.y*.27+noise(f*.45)*1.3)-.5)*.7+(rand3(q,seed).x-.5)*.35;}else if(dither==5)n=(float(q.y%4)+.5)/4.-.5;
  if(contour>0.){
    vec3 a=texture(t,at+vec2(dot_,0.)*e).rgb,b=texture(t,at+vec2(0.,dot_)*e).rgb;float y=Y(c)*9.,l=min(1.,abs(floor(y)-floor(Y(a)*9.))+abs(floor(y)-floor(Y(b)*9.)));
    vec3 s=c-Y(c);c=mix(c*(1.-.55*contour),clamp(.8+s*2.2,0.,1.),l*contour);}
  if(duo>0){float y=Y(c),s=max(1.,min(levels,16.)-1.);y=mix(y,smoothstep(.06+.25*press,.84,y),press); // printed hard or soft
   y=dither==0?y:y+n/s;y=levels>16.?clamp(y,0.,1.):clamp(floor(y*s+.5)/s,0.,1.);c=y<.3333?mix(ink,mid,y*3.):y<.6667?mix(mid,mid2,y*3.-1.):mix(mid2,paper,y*3.-2.);if(duo==2&&y>.5&&y<.8&&((q.x+q.y)>>1&1)==0)c=mix(mid,paper,.4);}
  else if(levels<64.){float s=levels-1.;c=clamp(floor(c*s+.5+(dither==0?0.:n))/s,0.,1.);}
  else if(dither>0)c=clamp(c+n*.22,0.,1.);
  o=vec4(c,1.);}`;
  // Out through a thin cable to the screen. Pixels stay visible, with just enough softness not to shimmer.
  const OUT = LUM + `uniform sampler2D t,osd;uniform vec2 size,os;uniform float composite,scan;uniform int write;
void main(){
  vec2 x=uv*size,i=floor(x),f=clamp((x-i-.5)*max(os.x/size.x,1.)+.5,0.,1.);f=mix(x-i,f,.55);vec2 at=(i+f)/size;
  vec2 near=(floor(x-.5)+.5+clamp((fract(x-.5)-.5)*max(os.x/size.x,1.)*.8+.5,0.,1.))/size;
  vec3 c=texture(t,near).rgb;
  if(composite>0.){float d=composite*3.2/size.x;vec3 a=(texture(t,near+vec2(d,0.)).rgb+texture(t,near-vec2(d*.6,0.)).rgb+texture(t,near+vec2(d*2.2,0.)).rgb+c)*.25;c=mix(c,Y(c)+(a-Y(a)),min(1.,composite*1.5));}
  if(write==1){vec4 w=texture(osd,uv);vec4 sh=texture(osd,uv-vec2(1.)/vec2(textureSize(osd,0)));c=mix(c*(1.-.55*sh.r),vec3(.94,.95,.93),w.r*.92);}
  c*=1.-scan*.55*(.5-.5*cos(6.2831853*x.y*.5));
  o=vec4(c,1.);}`;

  // Writing on the screen: our own five by seven letters.
  const FONT = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71222', 8: '75757', 9: '75717', A: '25755', C: '34443', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', M: '57755', N: '65555', O: '25552', P: '65644', R: '65655', S: '34216', T: '72222', X: '55255', Z: '71247', L: '44447', ':': '02020', '/': '11244', '-': '00700', '.': '00002', '+': '02720', ' ': '00000' };
  function writing(kind, w, h, now, n) {
    const d = new Uint8ClampedArray(w * h * 4), s = Math.max(1, Math.round(Math.min(w, h) / 270)), two = v => String(v).padStart(2, '0');
    const box = (x, y, a, b) => { for (let j = Math.max(0, y | 0); j < Math.min(h, y + b); j++) for (let i = Math.max(0, x | 0); i < Math.min(w, x + a); i++) d[(j * w + i) * 4] = 255; };
    const say = (t, x, y, k = s, end = false) => { if (end) x -= t.length * 4 * k; for (const ch of t) { const g = FONT[ch] || FONT[' ']; for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (+g[r] >> (2 - b) & 1) box(x + b * k, y + r * k, k, k); x += 4 * k; } };
    const m = Math.round(Math.min(w, h) * .06), date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, time = `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`, k = s * 2;
    if (kind === 'corner') { say('CAM 04', m, m, k); say(date, m, h - m - 5 * k, k); say(time, w - m, h - m - 5 * k, k, true); }
    else {
      const L = Math.round(Math.min(w, h) * .07), cx = w >> 1, cy = h >> 1, c = Math.round(Math.min(w, h) * .025), q = Math.round(Math.min(w, h) * .09), ix = Math.round(w * .2), iy = Math.round(h * .2);
      for (const [x, y, a, b] of [[ix, iy, 1, 1], [w - ix, iy, -1, 1], [ix, h - iy, 1, -1], [w - ix, h - iy, -1, -1]]) { box(a > 0 ? x : x - L, y, L, s); box(x, b > 0 ? y : y - L, s, L); }
      box(cx - q, cy, q - c, s); box(cx + c, cy, q - c, s); box(cx, cy - q, s, q - c); box(cx, cy + c, s, q - c); box(cx - c, cy - c, 2 * c, s); box(cx - c, cy + c, 2 * c + s, s); box(cx - c, cy - c, s, 2 * c); box(cx + c, cy - c, s, 2 * c);
      say('CAM 04', m, m, k); say(date, w - m, m, k, true); say(time, w - m, m + 8 * k, s, true); for (let i = 0; i < 4; i++) say(two((n * 7 + i * 31) % 100) + ' ' + two((n * 3 + i * 17) % 60), m, h - m - (4 - i) * 8 * s, s);
      say('GAIN ' + two(18 + n % 5) + '  IRIS F1.4', cx - 40 * s, h - m - 5 * s, s); say('CH 1', w - m, h - m - 5 * k, k, true);
    }
    return { width: w, height: h, data: d };
  }

  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), F = { float: true, nearest: true }, L = { float: true }, NE = { nearest: true }, clean = params => { const p = {}; for (const c of controls) { const v = (params || {})[c.key]; p[c.key] = c.options ? c.options.some(o => o[0] === v) ? v : c.def : Number.isFinite(v) ? cl(v, c.min, c.max) : c.def; } return p; };
  const unit = a => a.map(v => v / 255), inks = d => { const a = unit(d[0]), b = unit(d[d.length - 1]), at = (i, t) => d[3] ? unit(d[i]) : a.map((v, k) => v + (b[k] - v) * t); return { ink: a, mid: at(1, 1 / 3), mid2: at(2, 2 / 3), paper: b }; };
  function create(g) {
    let lut = null, osd = null, said = '', n = 0, have = 0, shape = '', had = false;
    const makeLut = () => { const d = new Float32Array(256 * TABLES.length * 4); TABLES.forEach(([, , s], r) => { for (let i = 0; i < 256; i++) { const x = i / 255; let k = 0; while (k + 8 < s.length && s[k + 4] < x) k += 4; const u = cl((x - s[k]) / (s[k + 4] - s[k] || 1), 0, 1), at = (r * 256 + i) * 4; for (let c = 0; c < 3; c++) d[at + c] = (s[k + 1 + c] * (1 - u) + s[k + 5 + c] * u) / 255; d[at + 3] = 1; } }); return g.table(256, TABLES.length, d); };
    function render(job) {
      const p = clean(job.params), full = !!job.full, K = full ? 'full:cctv:' : 'cctv:', sc = (k, w, h, o) => g.scratch(K + k, w, h, o), asp = job.w / job.h, lines = +p.lines, seed = job.seed & 0x3fffffff;
      const H = Math.max(16, Math.round(asp < 1 ? lines / asp : lines)), W = Math.max(16, Math.round(asp < 1 ? lines : lines * asp)), size = [W, H], time = (job.time || 0) % 86400, live = !full;
      if (!lut) lut = makeLut(); if (live && shape !== size + '') { shape = size + ''; have = 0; }
      // Own movement: slow, small and only a matter of the time, so a photo of this moment looks the same.
      const wob = (a, b) => p.alive * Math.sin(time * a + b), phase = p.cycle * time * .6 + wob(.37, 0) * .03 * (p.cycle || p.rings ? 1 : 0), fold = p.fold ? Math.max(0, p.fold + wob(.53, 1) * .07) : 0, rings = p.rings ? p.rings + wob(.29, 2) * .18 : 0;
      const q = Math.sqrt(W * H / 388800), slow = (seed0(job) + Math.floor(time * (.5 + p.alive * 4))) & 0x3fffffff;
      const nw = Math.round(W / 4), nh = Math.round(H / 4), a = sc('a', nw, nh, L), near = sc('near', nw, nh, L);
      g.draw(DOWN, near, { t: job.src, px: [1 / nw, 1 / nh] }); g.draw(BLUR, a, { t: near, d: [1.5 / nw, 0] }); g.draw(BLUR, near, { t: a, d: [0, 1.5 / nh] });
      const ir = [sc('ir0', 1, 1, F), sc('ir1', 1, 1, F)], now = n & 1;
      g.draw(IRIS, ir[now], { t: near, prev: ir[1 - now], k: live && had ? .07 : 1 });
      const cam = sc('cam', W, H, F), raw = sc('raw', W, H, F);
      g.draw(CAM, cam, { src: job.src, near, iris: ir[now], asp, ev: 2 ** (p.exposure + p.iris * p.alive * (.22 * Math.sin(time * .9) * Math.sin(time * .37 + 1))), hunt: p.iris * .8, soft: p.soft, barrel: p.barrel, glow: p.glow, fringe: p.fringe, corners: p.corners, grain: p.grain, px: 1 / H, seed });
      const tab = p.table !== 'off', first = TI[p.table], ways = first < 5 ? 5 : TABLES.length, at = tab ? (first + Math.floor(time * p.step)) % ways : 0; // the five loud tables lie together
      g.draw(RAW, raw, { cam, size, sharp: p.sharp, sat: p.sat, contrast: p.contrast, fold, over: tab || fold > 0 ? 1 : 0, flat_: p.flat, weave: p.weave, hatch: p.hatch, asp, t: p.alive * time, kind: KIND[p.foldkind], swap_: SWAP[p.swap], flip: Math.round(p.flip), stuck: Math.round(p.stuck), path: p.path === 'y' ? 1 : 0 });
      // Older pictures stay in a ring, as long as a delay is asked for.
      const lag = live && p.late > 0 ? Math.ceil(p.late * 3) : 0, M = 7, ring = i => sc('ring' + (((n - i) % M) + M) % M, W, H, NE), cur = lag || (live && p.motion > 0) ? ring(0) : sc('col', W, H, NE);
      g.draw(COL, cur, { raw, lut, size, prism: p.prism, mosaic: p.mosaic, hue: p.hue * Math.PI / 180, mixin: p.tablemix, span: p.span, start: ((p.start + phase) % 1 + 1) % 1, rings, asp, row: at, rows: TABLES.length, key: p.key, ksoft: .03 + p.grain * .22, seed, table_: tab ? 1 : 0, kside: p.keyside === 'bright' ? 1 : 0, keep: p.keep === 'white' ? 1 : 0, fill: unit(FILL[p.keyfill]), spec: p.keyfill === 'spectrum' ? 1 + (time * .25 * p.alive) % 1 : 0, crush: cl(p.squeeze * 2 - 1, 0, 1) });
      const back = i => live && have >= i && i ? ring(i) : cur, ang = (seed0(job) % 628) / 100, off = p.late * 9 * q;
      const mem = { cur, gre: lag ? back(lag) : cur, blu: lag ? back(2 * lag) : cur, last: p.motion > 0 ? back(1) : cur, size, prism: p.prism, drag: p.drag, threads: p.threads, at: p.dragat, streak: p.streak, slip: p.slip, motion: p.motion, echo: p.echo, slide: p.slide, late: p.late, t: time, drift: [Math.cos(ang) * off, Math.sin(ang) * off], side: p.dragdir === 'side' ? 1 : 0, rowbit: Math.round(p.rowbit), colbit: Math.round(p.colbit), seed, slow };
      let m; const fx = p.prism || p.drag || p.streak || p.slip || p.motion || p.late || p.echo || p.rowbit || p.colbit;
      if (!fx) m = cur; else if (!p.echo) { m = sc('m0', W, H, NE); g.draw(MEM, m, { ...mem, prev: cur }); }
      else { const two = [sc('m0', W, H, NE), sc('m1', W, H, NE)], rounds = full ? 24 : 1; for (let i = 0; i < rounds; i++) { const k = (n + i) & 1; m = two[k]; g.draw(MEM, m, { ...mem, prev: i || (live && have) ? two[1 - k] : cur, echo: i || (live && have) ? p.echo : 0 }); } }
      const blk = sc('blk', W / 8, H / 8, {}), blk0 = blk; if (p.squeeze > 0) g.draw(SMALL, blk, { t: m, px: [8 / W, 8 / H] });
      const rec = sc('rec', W, H, {}), d = DUO[p.duo]; g.draw(REC, rec, { t: m, blk: blk0, size, squeeze: p.squeeze, levels: Math.round(p.levels), dot_: Math.round(p.dot), contour: p.contour, dither: DITHER[p.dither], duo: d ? d[3] ? 2 : 1 : 0, press: p.contrast, ...inks(d || DUO.bone), seed });
      if (p.osd !== 'off') { const t = new Date(), key = [p.osd, W, H, Math.floor(t / 1000)].join(); if (key !== said || !osd) { const k = 540 / Math.min(W, H), ww = Math.round(W * k), wh = Math.round(H * k), w = writing(p.osd, ww, wh, t, Math.floor(t / 1000) % 1000); osd = g.upload(new ImageData(w.data, ww, wh), osd); said = key; } }
      // Photos are a whole number of times the camera's size, at least 1440 across.
      const short = Math.min(W, H), by = full ? Math.ceil(1440 / short) : Math.max(1, cl(Math.min(job.w, job.h), 540, 810) / short), out = g.scratch(K + 'out', W * by, H * by);
      g.draw(OUT, out, { t: rec, osd: osd || rec, size, os: [out.w, out.h], composite: p.composite, scan: p.scan, write: p.osd !== 'off' ? 1 : 0 });
      if (live) { n++; have = Math.min(have + 1, 8); had = true; } return out;
    }
    const seed0 = job => job.full ? job.seed & 0xffff : 4177;
    return { render, reset() { have = 0; had = false; } };
  }

  // Surprise me: one of a few kinds of fault that go together, with the details drawn by lot.
  function random(rng = Math.random) {
    const r = (a, b) => a + (b - a) * rng(), one = a => a[Math.min(a.length - 1, Math.floor(rng() * a.length))], p = { exposure: r(-.5, .3), barrel: r(.1, .6), sharp: r(.35, .95), fringe: r(.2, .8), glow: r(0, .4), squeeze: r(0, .6), composite: r(0, .5) }, kind = Math.floor(rng() * 7);
    if (kind === 0) Object.assign(p, { table: one(TABLES)[0], span: r(.8, 1.6), start: rng() < .6 ? 0 : r(0, 1), step: rng() < .3 ? r(.1, .5) : 0, cycle: rng() < .4 ? r(-.2, .2) : 0 });
    if (kind === 1) Object.assign(p, { table: 'rainbow', rings: r(1, 3.2) * one([-1, 1]), span: r(.8, 2), cycle: r(.05, .35) });
    if (kind === 2) Object.assign(p, { fold: r(.4, 2), sat: r(1, 2.6), foldkind: one(['wrap', 'wrap', 'mirror']), flat: rng() < .5 ? r(.2, .42) : 0, hatch: r(0, .7), weave: rng() < .4 ? r(.3, .8) : 0, mosaic: r(0, .5) });
    if (kind === 3) Object.assign(p, { key: r(.35, .6), keyfill: one(Object.keys(FILL)), keep: one(['white', 'picture']), keyside: one(['dark', 'dark', 'bright']), drag: r(.15, .6), threads: r(.3, 1), dragdir: one(['down', 'side']), sat: r(.6, 2) });
    if (kind === 4) Object.assign(p, { prism: r(.3, .9), dragat: r(.6, .85), motion: r(.1, .5), late: r(0, .8), sat: r(.3, 1) });
    if (kind === 5) Object.assign(p, { duo: one(Object.keys(DUO).slice(1)), levels: one([2, 2, 3]), dither: one(['grid', 'dots', 'noise', 'worm', 'lines']), dot: one([1, 2, 2, 3]), glow: r(.2, .7), contrast: r(.3, .8), grain: r(.1, .4) });
    if (kind === 6) Object.assign(p, { streak: r(.2, .45), dragdir: one(['down', 'side']), swap: one(['near', 'far', 'turn', 'back']), sat: r(.8, 2), hue: Math.round(r(-180, 180)), mosaic: r(0, .4) });
    if (rng() < .25) p.dither = one(['worm', 'noise', 'grid']); if (rng() < .2) p.osd = one(['corner', 'aim']); if (rng() < .2) p.contour = r(.2, .6); if (rng() < .15) p.echo = r(.3, .7);
    for (const k in p) { const c = controls.find(c => c.key === k); if (!c.options) p[k] = cl(+(Math.round(p[k] / c.step) * c.step).toFixed(3), c.min, c.max); } return p;
  }
  IC.engines.cctv = { controls, macros, create, random, react, clean };

  const look = (id, name, blurb, params, aspect) => IC.looks.push(Object.assign({ id: 'cctv-' + id, family: 'cctv', name, blurb, params }, aspect ? { aspect } : {}));
  const beat = [{ from: 'bass', to: 'span', amt: .07 }, { from: 'level', to: 'exposure', amt: .06 }, { from: 'hit', to: 'start', amt: .15 }]; // the tables breathe with the sound
  // First the ones from the clip, a to m, then ideas of our own.
  look('plain', 'Car Park Camera', 'The camera before anyone opened it: dim, dull and outlined in black.', { exposure: -.45, sharp: .62, sat: .55, fringe: .6, squeeze: .5, barrel: .4 }, '4:3');
  look('rings', 'Lens Rings', 'Brightness and the lens correction run over together, in rings of colour.', { grain: .03, table: 'rainbow', rings: 1.5, span: 1.8, cycle: .22, sharp: .5, exposure: 0, squeeze: .15, contrast: .2, composite: 0, react: [{ from: 'bass', to: 'rings', amt: .07 }, { from: 'level', to: 'span', amt: .06 }, { from: 'hit', to: 'start', amt: .12 }] });
  look('amber', 'Doorway Glow', 'Amber dust on midnight blue, and whoever stands in the light.', { duo: 'amber', levels: 2, dither: 'grid', dot: 2, glow: .75, grain: .5, contrast: 1, exposure: -.95, sharp: .2, iris: .6, squeeze: 0, composite: 0, react: [{ from: 'bass', to: 'exposure', amt: .12 }, { from: 'high', to: 'grain', amt: .3 }, { from: 'hit', to: 'glow', amt: .3 }] });
  look('bluewall', 'Blue Wall, Pink Sky', 'A table of colours read by brightness, changing its mind every few seconds.', { table: 'bluewall', sharp: .8, exposure: .1, contrast: .5, squeeze: .2, composite: .1, alive: .4, step: .22, react: beat });
  look('redlime', 'Lime and Crimson', 'The same table, one address further on.', { table: 'redlime', sharp: .8, exposure: 0.2, contrast: .4, squeeze: .2, composite: .1, react: beat });
  look('violet', 'Violet Keep', 'Shadows gone violet under a blue and red sky.', { table: 'violet', sharp: .8, exposure: 0.2, contrast: .4, squeeze: .2, composite: .1, react: beat });
  look('topbits', 'Overflowing Sky', 'Skies break into coloured contours while the ground goes flat grey.', { hue: 0, corners: 0, contrast: .9, fold: 1.8, sat: .6, flat: .28, hatch: .3, sharp: .55, exposure: .05, squeeze: .1, mosaic: 0, composite: .15, soft: .5, grain: .03 });
  look('woven', 'Woven Ground', 'The position counter leaks into the shadows and weaves them.', { contrast: .5, corners: 0, mosaic: 0, hatch: .25, fold: 1.7, sat: .25, flat: .5, weave: 1, sharp: .6, exposure: .1, squeeze: 0, composite: .15 });
  look('idol', 'Chrome Portrait', 'A face drawn in nested neon contours, like polished metal.', { fold: 2.2, sat: .45, sharp: .8, soft: .85, exposure: 0, contrast: .85, hatch: .05, squeeze: 0, composite: .1, grain: .02 });
  look('steel', 'Steel and Drips', 'Everything dark is steel blue; bright edges drip red, green and blue.', { key: .56, keyfill: 'steel', keep: 'white', drag: .2, threads: .4, sharp: .8, grain: .55, squeeze: 0, composite: .1, exposure: 0, react: [{ from: 'bass', to: 'drag', amt: .3 }, { from: 'high', to: 'grain', amt: .3 }, { from: 'hit', to: 'key', amt: -.12 }] });
  look('prism', 'Rainbow Doorway', 'Blown light slides down as a rainbow over an almost grey room.', { prism: .4, dragat: .74, motion: .7, late: .35, sat: .45, exposure: -.35, sharp: .4, squeeze: .35, grain: .05, react: [{ from: 'bass', to: 'prism', amt: .35 }, { from: 'high', to: 'motion', amt: .3 }, { from: 'hit', to: 'late', amt: .5 }] });
  look('sweets', 'Pink Posters', 'Flat blocks of pink, tan and pale blue, with white where they meet.', { table: 'sweets', exposure: 0, sharp: .15, soft: .7, grain: 0, squeeze: 1, contrast: .1, composite: 0 });
  look('acid', 'Acid Lawn', 'Poison green ground under an orange sky.', { table: 'acid', sharp: .9, exposure: 0, contrast: .4, squeeze: .1, composite: .15, react: beat });
  look('purple', 'Purple Halftone', 'Magenta, pale blue and black in a grid of dots.', { duo: 'magenta', levels: 4, dither: 'grid', dot: 2, sharp: .5, contrast: .5, exposure: -.3, glow: .25, squeeze: 0, composite: 0 });
  look('inkfield', 'Black Noon', 'The sky runs over into black and the grass turns to gold.', { fold: 1.35, sat: 2.4, sharp: .8, exposure: 0, contrast: 1, hue: 0, squeeze: .2, composite: 0, foldkind: 'mirror', path: 'y' });
  look('infrared', 'Camera Four', 'Grey night sight with a cross, a date and someone watching.', { sat: 0, sharp: .6, exposure: -.35, contrast: .85, glow: .25, osd: 'aim', squeeze: .4, composite: 0, fringe: 0 }, '4:3');
  look('stripes', 'Rainbow Ground', 'Everything dark is cut out and filled with slow slanting rainbow stripes.', { key: .4, keyfill: 'spectrum', sharp: .6, sat: .8, exposure: 0, contrast: .5, grain: .1, squeeze: .2, composite: .1, alive: .6, react: [{ from: 'bass', to: 'key', amt: .12 }, { from: 'level', to: 'glow', amt: .3 }, { from: 'hit', to: 'slip', amt: .25 }] });
  look('spill', 'Spilled Rainbow', 'Light runs sideways out of the sky and across whatever stands in front of it.', { prism: .9, dragdir: 'side', dragat: .62, sat: .5, exposure: .1, sharp: .5, contrast: .6, late: .3, motion: .3, squeeze: .3, grain: .05, react: [{ from: 'bass', to: 'prism', amt: -.3 }, { from: 'high', to: 'motion', amt: .3 }, { from: 'hit', to: 'late', amt: .5 }] });
  look('threads', 'Loose Threads', 'A black figure with coloured threads hanging through it.', { key: .45, keyfill: 'black', drag: .85, threads: .5, dragat: .75, sat: .9, sharp: .6, grain: .25, exposure: .1, contrast: .6, squeeze: 0, composite: 0, react: [{ from: 'bass', to: 'drag', amt: .15 }, { from: 'high', to: 'threads', amt: .4 }, { from: 'hit', to: 'key', amt: .12 }] });
  look('cloud', 'Rainbow Weather', 'Bright parts become drifting rainbow clouds behind a silhouette.', { table: 'cloud', grain: .8, soft: .5, sharp: .15, contrast: .1, exposure: .2, glow: .4, dither: 'worm', squeeze: 0, composite: 0, cycle: 0 });
  look('streaks', 'Red Sky, Pink Stone', 'Stone pulled into pink and green streaks under a flat red sky.', { tablemix: .55, table: 'rose', key: 0.62, keyside: 'bright', keyfill: 'red', streak: .6, dragdir: 'side', mosaic: .55, fold: .7, sat: 1, hue: -50, exposure: .25, sharp: .4, dither: 'worm', squeeze: 0, composite: 0 });
  // In the same spirit, some of them calm.
  look('roseview', 'Rose Dusk', 'Plum shadows, peach light and the soft outline of a small camera.', { table: 'rose', tablemix: .82, sharp: .3, soft: .5, glow: .5, exposure: .1, contrast: .3, squeeze: .25, grain: .2, composite: .2 });
  look('lakeside', 'Night Swim', 'Everything lit from below by a deep blue pool.', { table: 'deep', tablemix: .9, sharp: .35, soft: .45, glow: .6, exposure: .05, contrast: .45, squeeze: .2, grain: .2, scan: .15 });
  look('furnace', 'Warm Bodies', 'A heat camera at a house party.', { table: 'iron', sharp: .4, soft: .5, glow: .35, exposure: .05, contrast: .4, squeeze: .3, composite: .2, osd: 'corner' });
  look('backdoor', 'Back Door, 3 AM', 'Green night sight, a date in the corner and nobody about.', { table: 'night', sharp: .7, glow: .5, exposure: -.15, contrast: .5, grain: .6, squeeze: .5, scan: .35, osd: 'corner', corners: .7 }, '4:3');
  look('lilacfog', 'Lilac Lobby', 'A quiet lobby camera with violet light leaking round the windows.', { fringe: 1, glow: .7, soft: .5, sharp: .4, sat: .75, hue: 14, exposure: .05, contrast: .25, squeeze: .45, composite: .5 });
  look('tickets', 'Ticket Printer', 'Ink on warm paper, line by line.', { duo: 'receipt', levels: 2, dither: 'lines', dot: 1, sharp: .9, contrast: .3, exposure: .15, squeeze: 0, composite: 0, grain: .1 });
  look('plans', 'Night Plans', 'White dust on blueprint blue.', { duo: 'blueprint', levels: 3, dither: 'worm', dot: 2, sharp: .8, glow: .3, contrast: .5, exposure: -.1, squeeze: 0, composite: 0, grain: .2 });
  look('limepress', 'Lime Press', 'Big printed dots in one loud ink.', { duo: 'lime', levels: 2, dither: 'dots', dot: 2, sharp: .6, glow: .25, contrast: .45, exposure: .05, squeeze: 0, composite: 0, grain: .05 });
  look('boneyard', 'Bone Etching', 'Contour lines in bone white on black.', { duo: 'bone', levels: 64, contour: 1, soft: .6, sharp: .3, contrast: .3, exposure: -.5, squeeze: 0, composite: 0, grain: 0 });
  look('latebus', 'Three Late Colours', 'Red is now, green was a moment ago, blue is still on its way.', { late: .8, sat: .9, sharp: .45, glow: .35, exposure: -.1, contrast: .5, squeeze: .35, react: [{ from: 'bass', to: 'late', amt: .2 }, { from: 'level', to: 'glow', amt: .5 }, { from: 'hit', to: 'slip', amt: .3 }] });
  look('satin', 'Satin Folds', 'Tones folded back on themselves until skin looks like cloth.', { fold: .6, foldkind: 'mirror', path: 'y', sat: 1.3, soft: .6, sharp: .3, exposure: .1, hue: -18, glow: .3, squeeze: .15, grain: .1, composite: .3 });
  look('opal', 'Opal Noon', 'A faint rainbow in the glass and the scene still whole beneath it.', { table: 'rainbow', tablemix: .36, rings: 1.2, span: 1.1, cycle: .08, start: .55, soft: .45, sharp: .35, glow: .45, exposure: .15, sat: .8, squeeze: .15 });
  look('crossed', 'Crossed Wires', 'The two top lines swapped: shadows jump ahead of the light.', { swap: 'near', sat: 1.4, sharp: .55, soft: .45, exposure: 0, contrast: .2, squeeze: .1, grain: .1, composite: .25 });
  look('bluescrap', 'Lost Motion', 'Blocks that went the wrong way and blue scraps where they were.', { motion: .5, late: .3, sat: .5, exposure: -.2, sharp: .5, squeeze: 1, contrast: .45 });
  look('melted', 'Melting Statue', 'A violet and blue sky and a figure running down the screen.', { table: 'violet', start: .08, streak: .5, drag: .45, threads: .5, dragat: .8, sharp: .4, exposure: .2, squeeze: 0, composite: .1, dither: 'noise' });
  look('echoes', 'Slow Shutter Hall', 'Lights leave long soft trails falling through an empty hall.', { echo: .74, slide: .35, sat: .8, glow: .4, exposure: -.55, contrast: .8, sharp: .4, squeeze: .4, react: [{ from: 'level', to: 'echo', amt: .2 }, { from: 'bass', to: 'slide', amt: .25 }, { from: 'hit', to: 'exposure', amt: .15 }] });
  look('goldgrid', 'Sensor Dots', 'The red, green and blue dots of the sensor, close enough to count.', { mosaic: 1, lines: '240', sat: 1.6, sharp: .6, exposure: .7, contrast: .4, squeeze: 0, composite: .1, glow: .3 });
  look('ember', 'Ember Silhouette', 'Ink black figures against hot cloud.', { table: 'iron', key: .34, keyfill: 'black', start: 0, span: .95, sharp: .7, dither: 'worm', exposure: -.05, contrast: .55, squeeze: 0, composite: 0, glow: .4, grain: .3 });
})();
