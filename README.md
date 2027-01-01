# iCamera

A camera web app: https://xonistreal.github.io/icamera/

Four kinds of camera, over 300 looks, live in the viewfinder and applied to every photo:

- **Film**: photons caught by silver crystals, development, halation from the film base, colour layers and a scan.
- **Tape**: lens, sensor or tube, interlaced 480-line picture, built into a real video waveform, recorded as FM with colour on its own low carrier, then decoded. Ten analog formats plus digital tape, and a set of early 1980s shop tapes.
- **Digital**: early sensors behind a colour mosaic, cheap processing and real 8x8 block compression.
- **Bent**: a sensor, 12-bit converter, 12 data wires and memory, with faults you patch yourself. A second, analog board bends sync, colour burst and video feedback. A third machine is a bent security camera: folded numbers, colour tables, stuck addresses and lost blocks, made to dance to sound.

Film also has a shelf of disposable cameras: a one-piece plastic lens with soft, dark corners, a small flash, and pale fans of light when the sun is in or near the frame.

Film has a second bench, Crystal: light goes through a real layer stack, billions of crystals catch photons and develop into dye clouds, and glow comes from light bouncing off the back of the film. Photos develop in the background, and a microscope zooms from the whole frame to single crystals. Spectra, crystal sizes and curves are plausible values, not measurements of any product.

Looks can also be chained: two or three machines in a row, each copying or filming the one before. Super 8 thrown on a wall, taped, then rented out for years.

## What else is in the bag

- **Library**: Film, Tape, Digital and Bent, with shelves inside each. Every look is shown on what the camera saw when you opened the library. Search by name or feeling ("warm", "night", "dreamy"). Favourites, Recent and your own looks sit on top, Surprise picks one for you, and holding a look offers more like it.
- **Camera tricks** (in the case behind Adjust): double exposure, long exposure with light trails, light leaks from an opened back, a small flash, and dates or recorder displays from each era. They act where they would in a real camera, so a leak or a film date is developed with the picture.
- **Play live** (in Adjust): push a look around with a finger, by tilting the phone, or with music through the microphone, and hold keys to tear the picture. Photos and videos keep what you did.
- **Rolls**: load 12, 24 or 36 shots on one stock, with the photos hidden until you develop them if you like, and finish with a contact sheet to save or share.
- **Sound** for videos that fits the look: hiss, wobble and a muffled microphone for tape, projector clatter for small film, bent sound for bent looks. Or the plain microphone, or none.

Make your own looks with a few big sliders, by breeding variations, or by mixing two, and share them as links.

Everything runs on the phone. Photos are never uploaded; they stay in the browser's storage until you save them.

No build step: serve the folder over HTTPS. `CONTRACT.md` describes the parts, `node test.js` checks the engines, the library and the live controls.

## Limits

- Browsers hand over processed frames, not RAW, and no control of the lens aperture. Clipped highlights are estimated.
- Some looks, chains above all, can drop to about half the usual frame rate live. The finished photo is not affected.
- Double and long exposure are for photos only.
- The sun rays of the disposable cameras follow burnt-out light. A large white window can set them off too.
- The flash guesses how far away things are from brightness, so an open night sky can glow.
- The security camera looks step and flash with the music. Leave Reacts to sound off if flicker bothers you. They were made after watching a clip; what goes on inside the real machine is our guess.
- Tilt, sound and the camera each ask for permission once, after a tap.
- Looks are tuned by eye, apart from the disposable cameras, whose lens and grain were set against measurements of sample pictures. None is a calibrated copy of a real film stock or camera.
