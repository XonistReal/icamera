# iCamera internals

Plain browser scripts, no build step, no dependencies. Everything hangs off the global `IC`. Load order: see `index.html`. Must run in iPhone Safari (WebGL2, highp) and work from any sub-path (relative URLs only).

## Fixed by the owner: the camera body
The owner said they really like the camera screen as it is. This overrides any other instruction or idea about the body.
- Do not move, remove, restyle or replace: the Film/Tape/Digital/Bent dial, the small Quick/Crystal and Digital/Analog switches, the Photo/Video and Live/After switches, the shutter, the look display, the ribbed wheel, Looks, Adjust, Make, Roll and the four round top buttons.
- The library (looks drawer) is what should change: it looked out of place. It must carry the same metal, leather, amber display and switch styling as the body.
- New features open from existing places (inside Make, Adjust, Settings, Roll, the library or video mode). A small lit mark or counter may appear on the body only while its feature is on; with everything off the body must look the same as in the version before this round.

## Engines
`IC.engines[family]`, family is `film`, `emul`, `tape`, `digi`, `bend`, `vbend` or `cctv`:
- `controls`: `[{key,label,min,max,step,def,help}]` numeric knobs, or `{key,label,options:[[value,label],...],def,help}` for switches. The UI builds knobs from these, so keep them meaningful, physical, plain-worded. Every key is a field of `look.params`; a missing key means `def`.
- GPU engines (`film`, `tape`, `digi`): `create(g)` returns `{render(job), reset()}`. `g` is from `js/gl.js`.
  - `job`: `{src:{tex,w,h}, w, h, params, seed, frame, time, full}`. `src` is the cropped camera picture, 8-bit sRGB-encoded, `w`x`h`, top row first.
  - Returns an image `{tex,w,h}`, sRGB-encoded RGBA8, any size the engine wants (a 480-line camera may return its own raster, neatly scaled up).
  - Scratch image keys start with the family name; when `job.full`, start with `full:` so they are freed. Never let a full job disturb live history. Live must fit ~10 ms on a phone GPU; full may take a second or two. At 6 MP keep at most ~4 float images alive.
  - Grain/noise scale follows physical size, so preview and full photo match in character.
- `bend` is sequential, so it runs in `js/bend-worker.js`. Message in: `{full,buf,w,h,p,seed,frame}`. Out: `{full,buf,w,h}` with `buf` transferred; `{type:'progress',v}` during full; `{type:'error',full,msg}`.

## The analog signal (`tape` and `vbend`)
The tape engine works on a video waveform, not on a filtered picture. Sample along each line at four times the colour carrier (14.318 MHz; about 758 samples on a full-width 4:3 line, scaled to the raster in use).
- `IC.engines.tape.create(g)` returns `render(job)`, `reset()` and also:
  - `render({...job, signal:true})`: same picture at raster size with no enlargement, for feeding another device.
  - `deck(image, job)`: records and plays back an sRGB raster image `{tex,w,h}` through the tape part only (no lens, sensor or camera), returning an sRGB raster image. Must not touch the live history of `render`.
- `IC.engines.tape.formats`: `[{key,label,...published figures}]`, the source of truth for carrier and bandwidth figures.
- `vbend` is analog circuit bending: a picture source (camera, optionally already on tape) goes in as a full composite line WITH sync pulse, blanking and colour burst, through a bent processor, into a monitor that has to find sync and lock colour from that damaged signal, optionally re-recorded with `deck`. Family id `vbend`, file `js/vbend.js`, look ids `vbend-*`, params `{wires:[{a,b,amt}], ...numbers}`.
- `IC.engines.vbend.board = {outs:[{key,label,help}], ins:[{key,label,help}]}`: named circuit points. A wire joins an out to an in; `amt` is -1..1 (negative is inverted). Up to 8 wires. Also `random(rng)` and `wireColor(wire)`.
- The interface shows `bend` and `vbend` together under Bent, as a Digital board and an Analog board.

## Macros: the simple knobs of the look maker
Every engine has `macros: [{key,label,less,more,params:{paramKey:[atLess,atMore],...}}]`, five to seven of them, plain words (for example Glow, Softness, Wear, Colour, Warmth, Chaos). `less` and `more` are one or two word end labels. A macro position t runs -1..1, 0 meaning untouched: each numeric param moves from the starting look's value toward `atMore` for t>0 or `atLess` for t<0, in proportion. Only numeric controls. Any combination must still give a usable picture.

## Crystal film (`emul`, file `js/emulsion.js`)
A second film engine that follows light through a real layer stack crystal by crystal. The older `film` engine stays as it is. Look ids `emul-*`. The interface shows both under Film as two benches, Quick (`film`) and Crystal (`emul`), the way Bent shows two boards.
- `create(g).render(job)` is the live and quick path: the same physics solved with statistics (expected count and spread of developed crystals per pixel) instead of a loop over crystals.
- `create(g).develop(job)` is a generator for finished photos: it draws small tiles, `yield`s progress 0..1 after each short piece of GPU work, and returns the image. Every crystal is visited: position, depth, size, photons caught, developed or not. The pipeline drives it, waits on a fence between steps and may abandon it by calling `.return()`; the engine then frees its textures.
- `create(g).microscope(job, {x, y, zoom, view, layer, tilt})` draws a view of the same frame at any magnification up to about 1000x. `view` is `dye`, `crystals` or `stack` (tilted, layers separated by depth); `layer` is `all`, `r`, `g` or `b`. Same seed and position means the same crystals as in `develop`. Returns an image with `umPerPixel` for a scale bar.
- `IC.engines.emul.count(params, w, h)` gives the number of crystals in the frame for the interface.
- `IC.Pipeline#develop(source, {look, seed, onprogress, signal})` returns the finished photo, and `#microscope(source, {...})` a canvas-ready picture.
- Details the pipeline relies on (all optional extras; an engine that ignores them still works):
  - `microscope` options also carry `w`, `h`: the size in pixels of the wanted view (`job.w`, `job.h` stay the size of the whole frame, the same as in `develop`). `x`, `y` are 0..1 across the frame, top left first, and name the middle of the view. `zoom` 1 means the longer side of the frame just fits the longer side of the view. `tilt` is 0 (seen from above) to 1 (seen from the side). It must be quick enough to follow a finger.
  - While a photo develops, live frames, quick photos and microscope views run between two `yield`s. So `develop` keeps its images in its own targets or under scratch keys starting `dev:` (never `full:`, which every photo frees) and sets any graphics state it needs again after each `yield`. Microscope scratch keys start `scope:`. The pipeline frees `dev:` and `scope:` at the end.
  - `yield` returns how many milliseconds may pass until the next `yield` comes back, waiting for live pictures included. An engine that times itself between two pieces and aims for that number keeps the live picture smooth. The graphics share is about 12 ms under a live picture and 60 when nothing else is on screen.
  - The pipeline uses one engine object for the live picture and another for `develop` and `microscope`, so `reset()` never touches a photo in the bath.
- Taking a photo saves the quick version at once, then replaces it with the crystal version when that is done. Closing the app midway leaves the quick version and offers to finish.
- `p.develop` rejects with name `AbortError` when `signal` stops it. `source` may be a function that fetches the picture, so the pipeline can let it go once the graphics chip has it. It stands still while the page is hidden, a photo is taken, a video is recorded or `p.held` is true, runs one piece after each live picture, and starts again once after lost graphics. Losses while the page was in the background do not count: phones do that to every page.
- `p.microscope(source, options)`: hand the picture over once, later calls pass `null`. `p.scopeState()` is `'load'` (picture needed again), `'busy'` or `'ok'`; `p.scopeEnd()` frees it. The view appears on the viewfinder's canvas, so copy it at once.
- Roll entries of crystal film carry `dev: {state, seed, stamp, when, frame:[w,h], n}`. `state` is `'wait'` (unfinished, continues by itself), `'quick'` (left alone until asked) or `'done'`; `n` is the crystal count. The queue in `js/ui.js` holds ids only. `localStorage['icamera-bath']` counts tries, so a photo that kills the page twice waits for a tap. Only one loop runs (`Bath.on`), also in the short rest between two photos. Whether a photo was stopped on purpose is read from its own signal, never from the error's name: storage reports a full phone as `AbortError` too.
- A locked phone stops the page. While somebody waits for a photo to save it, the interface asks for a screen wake lock and says so.

## Sound (`js/audio.js`)
`IC.Audio.open({mic:true})` resolves to a voice: `{stream, setLook(look), set(knobs), level(), bands(), silent, close()}`. Microphone in, the look's own sound chain, a track for the recorder out. `level()` 0..1 and `bands()` `{bass, mid, high, hit}` also drive pictures. `silent` is true when the microphone has delivered only zeros for a second. `IC.Audio.describe(look)` gives the chain chosen for a look as plain data, taken from the look's own settings (tape format and speed, wear, film gauge, bit depth, bends). `IC.Audio.soak(blob or AudioBuffer, look)` renders offline for tests.

## Before and after the engine (`js/tricks.js`)
`IC.Tricks(g)` has `before(job, src, tricks)` (light reaching the camera: double exposure, long exposure, light leaks, flash) and `after(job, image, tricks)`, with `reset()`. `IC.Stamp` draws dates and recorder displays by era. A film date is light added before the film engine; a camcorder display is added to the video before tape; a digital date is written on the finished file. `tricks` is plain data: `{double, long, leak, flash, stamp}`, all off by default.

## Chains
A chain is a look `{family:'chain', params:{steps:[{family, id, params}, ...]}}`, two or three steps, each step photographing or copying the picture of the step before it. The first step has its camera; later steps get a finished picture, so their lens and camera faults are left out unless the look is about them, and a tape step uses `deck`. `IC.Chain.clean(params)` validates. Crystal film steps use the quick solver inside a chain. Pipeline, small pictures, sharing and saving treat a chain like any look.

## Playing a look live
`P.play = {paramKey: value, ...}` on the pipeline overrides numbers of the current look for the coming frames and for a photo taken now; `P.playing()` returns the look with these values baked in, clamped to the controls.

The panel is opened with Play live in Adjust (`openJam`), never from the body. `js/play.js` (`IC.Play`) is the part without a page: `targets(family)` what can be moved, `moves(family)` the keys to hold, `mapOf(family, own)` the ready-made choices with the owner's on top, `values(look, map, inputs, held, now, spun, calm)` the numbers for `P.play`, `up`/`lean`/`reach` for the tilt. In a chain the most bent step is played.
- `SLOW` lists settings that rebuild tables or resize the picture. They must never be moved live. Crystal film moves in twelve steps because every change works its light tables out again.
- `jamTick()` runs once per screen refresh before the frame is drawn. For a camera picture `P.frame` ignores the played numbers when it decides whether to draw, so playing never draws more often than the camera delivers.
- Freeze feeds a copy of one camera picture, about 30 times a second; the shutter develops that copy. Not during a long exposure.
- Tilt and microphone are off at first. `jamRest()` lets go of both when the panel closes or the page is hidden, `jamWake()` takes them back. The security camera shows its microphone as one wide key, Reacts to sound, also offered first in Adjust, where one tap opens the panel with the microphone on (a refusal is said aloud and switches the key off again; the line under the key says when nothing is heard). Choices are kept in `S.jam`: `map[family]`, `tilt`, `mic`, `spring`, `tiltby`, `micby`.

## Rolls of film
- `S.film = {id, look, of, n, blind, time}` is the roll in the camera, `{}` when none; `loaded` is its look with `roll: true`, and `base()` returns it, so nothing else can be chosen. `stuck()` says so and is asked by everything that changes the look. Adjust opens only the accessories.
- Every picture taken carries `roll: {id, n, of}` in the camera roll. Those are never cleared away and do not count towards the 80; `IC.Roll.stored(id)` is false when the phone had no room. Videos, imports and redeveloped pictures are not on the roll; a double exposure is one frame.
- `S.rolls = [{id, look, of, n, time, picks}]` are the finished rolls. Written before the developing starts, and found again from the pictures if lost (`known`). After a restart `squareUp` gives back the frame of a picture that never got stored.
- `hidden(m)`: pictures of a loaded roll with "See photos after developing". Anything that shows pictures must ask it.
- `js/rolls.js` (`IC.Contact`): `draw({roll, frames, width, per})` gives `{canvas, cells}`; film strips, cassette card, index print or circuit board by category. `mark` draws the pencil. The sheet on screen uses the small pictures and is drawn again when crystal film finishes; the large one is prepared ahead because phones share only straight from a tap.

## Accessories, dates and the needle (`js/ui.js`)
- Tricks live in `S.tricks` (cleaned by `IC.Tricks.clean`), all off at first, and are set in the case behind Adjust (`openKit`). `fit()` puts the ones that are on into `pipe.tricks`, null when none. An accessory that is on shows one lit mark (`#marks`) in the viewfinder; nothing is ever added to the body. The marks stand at the middle of the right edge, clear of the corners where dates and recorder displays are.
- A photo keeps `tricks` (with leak seed, time and seconds open) and, for a double exposure, `held`, the first picture. Everything that develops it again must pass both. Photos from before with `dev.stamp` get the 1980s date (`tricksOf`). The light of a long exposure is already in the original.
- `S.hear` is `'look'`, `'plain'` or `'none'`; `S.tones[lookId]` holds the sound knobs of a look. `Ear` listens only in video mode with nothing open, and is shut otherwise: `listen()` also lets go of the microphone when it is no longer wanted.
- A chain being built is a `guest` look with `was`, the kind it came from. It is tried out, then kept or turned away; it is never stored unasked.
- A shared chain carries its machines in the place of the wires: nested codes with `! * $` for `~ , :`, joined by `;`.

## The library (`js/library.js`)
`IC.Library.shelves` is `{film:[{key,label,blurb}], tape:[...], digi:[...], bent:[...]}`. `IC.Library.of(look)` gives `{shelf, tags:[...]}` for built-in and own looks (own looks inherit from their starting look). `search(text, looks)` ranks looks by name, blurb, tags and everyday words with small typos allowed; `like(look, looks, n)` finds neighbours. New looks need an entry; `test.js` checks that every look has a shelf.

## Bent security camera (`cctv`, file `js/cctv.js`)
A third bent engine, on the GPU: security camera head -> its signal processor with bent data, address and table lines -> a small digital recorder with a frame memory and its own effects -> on-screen display -> composite out. Look ids `cctv-*`.
- `create(g).render(job)` and `reset()` as every engine; a photo repeats the few memory rounds it needs, so it matches the live picture.
- `controls` with groups Camera, Processor, Table, Memory, Recorder, Display, Sound; `macros`; `random(rng)` for Surprise me.
- `react`: default links for sound, `[{from:'bass'|'mid'|'high'|'level'|'hit', to:paramKey, amt}]`, per look in `params.react` or the engine default. Play live uses them when its microphone is on. Without a microphone the look must be complete and still move by itself a little.
- It belongs to the Bent position. The body keeps its two-way Digital/Analog switch: the Digital side covers both `bend` and `cctv`, the wheel runs through both, and the library has its own shelves for it. Adjust shows the board that fits the look.
- In the interface (`js/ui.js`): `sideOf(f)` is the side of the Bent switch, `S.chip` the machine last used on the Digital side (`bend` or `cctv`), `S.kind` the real family. `onWheel()` gives both families.
- `params.react` is not a knob. `IC.Play.links(list)` is the only reader: known sources, numeric settings that exist, `amt` -1..1 of the whole range, no doubles, 8 at most. Saved looks, links and chains all pass through it. In a shared link it stands where the wires are: `bass.fold.500` with thousandths, `-` for an empty list, nothing for the engine's own.
- In Play live the sound sources of this family start on `look` (Fits the look), which means those links. Any other choice replaces them. Table step counts presses in `Jam.steps`; it steps the two-colour print or the fill colour where those hide the table. The steps are forgotten when the look or the panel changes.
- The look moves by itself, so a photo needs the moment: `P.moment(look)` gives `{at: {time, frame, seed}, params}` of the picture last drawn, null for other families. `shoot` uses `look.at`, and the roll keeps it. The low 16 bits of the live seed never change, because the engine picks faulty columns and lost blocks from them.
- The swatches in Adjust come from the engine's own table texture, see `tablesOf` in `js/ui.js`. An engine may list `tables: [{key, colors}]` instead.

## Plastic lens, sun and little flash (in `film`)
Controls `edge`, `smear`, `barrel`, `glow`, `corner`, `rays` (group Plastic lens), `flash` (group Flash) and `matte` (group Print). All zero by default. With all of them at zero and a stock without `linked`, the old shaders and passes run untouched, so older looks stay the same to the pixel.
- Bends and the blur toward the corners are one extra pass (`LENS`: 10 reads a dot live, 44 in a photo). The rest sits in a second version of the develop shader. Spill and flash read small blurred maps.
- Target figures, measured on pictures from such a lens and from a single-use film camera: corner blur 0.2 to 0.3 % of the long side from dark to light, red about 1 and blue about 1.2 thousandths apart near the corner, bends +8 % at the corner for the lens alone, corners about 2.4 stops down. The scans were probably adjusted by their authors, so tone and colour are a likeness, not a calibration.
- `rays` looks for a solidly burnt-out patch and keeps its place in a 1x1 image (`film:sun0/1`) that follows slowly while live; a photo finds it in its own picture. The pattern is fixed, because it belongs to the lens. A burnt patch at the frame edge puts the sun outside. A big white window can still be taken for the sun.
- `flash` guesses nearness from brightness and place. There is no distance, so near things are not blurred either.
- `job.finished` (a later step of a chain) switches all of it off.
- The stock `sensor` is a clean digital camera: same tone steps, grain nearly removed. The microscope still draws crystals for it.

## Looks
Each engine file pushes to `IC.looks`: `{id, family, name, blurb, params, aspect?}`. `id` is unique and stable, `blurb` is one short plain sentence, `aspect` like `'3:4'` (default) or `'4:3'`. Names are descriptive, never a real product or brand name.

## Pipeline (`js/pipeline.js`)
`const p = IC.Pipeline(canvas)`; `p.setLook(look)`; `p.frame(video,{mirror,raw})` every animation frame; `await p.shoot(source,{mirror,look,tick})` gives a canvas; `p.onerror`; `p.stats.fps`.

## Saved and shared looks
- Settings live in `localStorage.icamera2`: `mine` holds the owner's looks `{id:'my-*',family,name,params,...}`, `tweaks` holds changed settings by look id. Changing a control's key or meaning breaks looks people have saved, so add new controls with a `def` that changes nothing.
- A shared look is `#look=1~family~from~aspect~key:value,...~wires~name`. `tidy` and `goodWires` in `js/ui.js` let only known settings through, inside their limits, for links and for saved data alike. Links carry exact numbers, not rounded to the step of a knob.
- Small pictures (Breed, Mix, the looks drawer) use `shoot` on the viewfinder's own canvas, so they wait for photos and recording.

## Speed rules
The first version ran at 10 frames a second or less on a real phone. Do not bring these back:
- The live stream is about 1920x1440. Never run the viewfinder from a 12 megapixel stream.
- `p.frame` skips camera pictures it has already drawn, so it may be called on every refresh.
- Never read pixels back synchronously while live (`getImageData`, `readPixels` into memory). Circuit frames go through a pixel buffer and a fence.
- Preview size follows how long the graphics chip takes. `p.lock(true)` holds it steady while recording; `p.lock(false)` after.
- `p.stats` has `fps`, `cost` (ms of graphics time) and `long` (preview size). The interface has a small optional frame rate readout.
- A measurement taken across a pause (drawer open, photo developing, app in the background) says nothing about the look; `gauge()` throws it away. Counting it once pushed the preview down to 480 for good.
- `IC.Camera.hiRes = true` makes `still()` briefly switch the stream to full size where the browser has no still capture. Sharper, slightly slower. The interface offers it as a photo size switch, off by default.

## When things go wrong
- `shoot()` waits up to 8 s for lost graphics to return, and tries once more after a loss, a memory error or a worker failure. After a graphics memory failure later photos are 3 MP. It rejects only when the second try fails too.
- The circuit worker is replaced if it throws, fails to load or stays silent for 10 s. In a sandboxed frame it is started from a copy of its text.
- After a context loss every engine is created again with a new `g`, so engines must not keep graphics objects outside `create`.
- Preview size also holds still while `IC.Recorder.recording`.

## Capture (`js/capture.js`)
- `IC.Camera`: `await start({facing:'environment'|'user',deviceId})` (rejects with `.code` `'denied'|'none'|'unavailable'`), `stop()`, `video` (HTMLVideoElement), `running`, `facing`, `mirror`, `lenses` `[{id,label,active}]` (rear lenses ordered wide to tele, labels `0.5`, `1`, `tele`), `torch` (null when unsupported, else boolean), `await setTorch(b)`, `zoom` (null or `{min,max,value}`), `await setZoom(n)`, `await still()` gives the best full-size canvas or video source, `onchange` callback.
- `IC.nativeShot(front)`: opens the phone's own camera via a file input; resolves with a canvas (EXIF-upright, max 6 MP working size) or null if cancelled. Must be called synchronously in a tap. `IC.pickPhoto()`: same, from the library.
- `IC.Recorder`: `supported`, `start(canvas,{mic})`, `await stop()` gives `{blob,type,ms}`, `recording`.
- `IC.Roll`: IndexedDB. `await add({blob,thumb,original,look,kind:'photo'|'video',w,h,dev})` gives id, `await update(id,{blob,thumb,w,h,dev})` swaps parts in place (false when the entry is gone), `await list()` newest first (without big blobs), `await get(id)`, `await remove(id)`, keeps the newest 80 single pictures, and all pictures on rolls; works in memory if storage is blocked.
- `IC.save(blob,name)`: share sheet, else host download, else `<a download>`; resolves `'shared'|'saved'|'cancelled'|'hold'` where `'hold'` means tell the person to press and hold.
- `IC.saveMany([{blob,name}])`: several files in one share sheet.
- `IC.Sound`: `play('shutter'|'click'|'dial'|'motor'|'eject'|'wind'|'rewind')`, synthesised, `enabled`.

## Testing
`node tools/sheet.js --family film --out /tmp/x.png [--ids a,b] [--pics 0,1] [--full] [--develop]` renders looks over test pictures in Chromium's software renderer and prints milliseconds and page errors. Software rendering is 50x slower than a phone, so judge speed by pass and sample counts.
