# iCamera

A camera web app with two simulations. Everything runs on the phone; photos are never uploaded.

- **Circuit bent**: photo-electrons, CCD charge transfer, a 12-bit converter and 12 data wires feeding a camera processor. Glitches come from patching the wires or weakening the clocks.
- **Film**: photons caught by silver crystals, development, halation from the film base, colour layers and a scan. The microscope simulates each crystal in a 0.04 mm square.

## Run it

No build step. Serve the folder over HTTPS (or `localhost`), since browsers only allow the camera there. On iPhone, open it in Safari and choose Share, then Add to Home Screen.

`node test.js` checks the engines.

## Limits

- Browsers hand over processed frames, not RAW. The engines undo the display curve and estimate clipped highlights.
- Full photos draw the number of developed crystals per pixel, size class and layer from its statistical distribution (a normal approximation), instead of looping over about 15 billion crystals.
- Film stocks are generic. They are not matched to measurements of any real product.
- Photos are capped at 6 megapixels to stay inside phone memory limits.
