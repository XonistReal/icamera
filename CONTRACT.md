# iCamera internals

Plain browser scripts, no build step, no dependencies. Everything hangs off the global `IC`. Load order: gl, film, tape, digi, bend, capture, pipeline, ui. Must run in iPhone Safari (WebGL2, highp) and work from any sub-path (relative URLs only).

## Engines
`IC.engines[family]`, family is `bend`, `film`, `tape` or `digi`:
- `controls`: `[{key,label,min,max,step,def,help}]` numeric knobs, or `{key,label,options:[[value,label],...],def,help}` for switches. The UI builds knobs from these, so keep them meaningful, physical, plain-worded. Every key is a field of `look.params`; a missing key means `def`.
- GPU engines (`film`, `tape`, `digi`): `create(g)` returns `{render(job), reset()}`. `g` is from `js/gl.js`.
  - `job`: `{src:{tex,w,h}, w, h, params, seed, frame, time, full}`. `src` is the cropped camera picture, 8-bit sRGB-encoded, `w`x`h`, top row first.
  - Returns an image `{tex,w,h}`, sRGB-encoded RGBA8, any size the engine wants (a 480-line camera may return its own raster, neatly scaled up).
  - Scratch image keys start with the family name; when `job.full`, start with `full:` so they are freed. Never let a full job disturb live history. Live must fit ~10 ms on a phone GPU; full may take a second or two. At 6 MP keep at most ~4 float images alive.
  - Grain/noise scale follows physical size, so preview and full photo match in character.
- `bend` is sequential, so it runs in `js/bend-worker.js`. Message in: `{full,buf,w,h,p,seed,frame}`. Out: `{full,buf,w,h}` with `buf` transferred; `{type:'progress',v}` during full; `{type:'error',full,msg}`.

## Looks
Each engine file pushes to `IC.looks`: `{id, family, name, blurb, params, aspect?}`. `id` is unique and stable, `blurb` is one short plain sentence, `aspect` like `'3:4'` (default) or `'4:3'`. Names are descriptive, never a real product or brand name.

## Pipeline (`js/pipeline.js`)
`const p = IC.Pipeline(canvas)`; `p.setLook(look)`; `p.frame(video,{mirror,raw})` every animation frame; `await p.shoot(source,{mirror,look,tick})` gives a canvas; `p.onerror`; `p.stats.fps`.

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
- `IC.Roll`: IndexedDB. `await add({blob,thumb,original,look,kind:'photo'|'video',w,h})` gives id, `await list()` newest first (without big blobs), `await get(id)`, `await remove(id)`, keeps the newest 80; works in memory if storage is blocked.
- `IC.save(blob,name)`: share sheet, else host download, else `<a download>`; resolves `'shared'|'saved'|'cancelled'|'hold'` where `'hold'` means tell the person to press and hold.
- `IC.Sound`: `play('shutter'|'click'|'dial'|'motor'|'eject')`, synthesised, `enabled`.

## Testing
`node tools/sheet.js --family film --out /tmp/x.png [--ids a,b] [--pics 0,1] [--full]` renders looks over test pictures in Chromium's software renderer and prints milliseconds and page errors. Software rendering is 50x slower than a phone, so judge speed by pass and sample counts.
