# iCamera

A camera web app: https://xonistreal.github.io/icamera/

Four kinds of camera, over 200 looks, live in the viewfinder and applied to every photo:

- **Film**: photons caught by silver crystals, development, halation from the film base, colour layers and a scan.
- **Tape**: lens, sensor or tube, interlaced 480-line picture, built into a real video waveform, recorded as FM with colour on its own low carrier, then decoded. Ten analog formats plus digital tape.
- **Digital**: early sensors behind a colour mosaic, cheap processing and real 8x8 block compression.
- **Bent**: a sensor, 12-bit converter, 12 data wires and memory, with faults you patch yourself. A second, analog board bends sync, colour burst and video feedback.

Film has a second bench, Crystal: light goes through a real layer stack, billions of crystals catch photons and develop into dye clouds, and glow comes from light bouncing off the back of the film. Photos develop in the background, and a microscope zooms from the whole frame to single crystals. Spectra, crystal sizes and curves are plausible values, not measurements of any product.

Make your own looks with a few big sliders, by breeding variations, or by mixing two, and share them as links.

Everything runs on the phone. Photos are never uploaded; they stay in the browser's storage until you save them.

No build step: serve the folder over HTTPS. `CONTRACT.md` describes the parts, `node test.js` checks the circuit engine.

## Limits

- Browsers hand over processed frames, not RAW, and no control of the lens aperture. Clipped highlights are estimated.
- Looks are tuned by eye. None is measured against a real film stock or camera.
