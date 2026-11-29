# Infinitex: rules for this repository

## Every demo page uses the full lighting pipeline

Decided on 2026-11-18. A new demo page, or a rework of an old one, ships with all of this. A page without it is not finished.

Reference: Ben Houston, "Building the AAA Lighting Pipeline in Three.js" (https://ben3d.ca/blog/building-the-aaa-lighting-pipeline-in-threejs). What we use of it is in `docs/camera.md` (options table) and `docs/references.md` (aquarium mood).

| Stage | How | Where |
|---|---|---|
| Camera | `createDemoKit()`: walk, collisions, lens on damped springs (`focusTime`, `macroTime`), adaptive resolution | `demo/camerakit.js`, `src/camera/` |
| Occlusion | GTAO inside the lighting (`aoLit`, the kit default). Keep it when SSGI is on | `src/camera/post.js` |
| Temporal AA | `taa: true`. It replaces the scene pass's MSAA and averages the AO and SSGI noise | `src/camera/post.js` |
| Bounce light | `gi: true` gives a flat lift (diffuse or frame colour times `post.bounce`). Found 2026-11-19: the SSGI pass we had read `ssgi().rgb`, which is SSGINode's AO texture (white), so it never bounced anything and cost 3 to 5 ms. The lift keeps the tuned look for free. A true bounce must read `getGINode()`, or be baked (the beach's `?bake=` sand probe) | `src/camera/post.js`, `targetpost.js` |
| Sun shadows | cascades that follow the focus (`shadows`, the kit default) | `src/camera/shadows.js` |
| Bloom and grade | `grade: { ... }` on a page that draws its own frame (target mode) | `src/camera/grade.js` |
| Reflections in a box | a cube probe filled once, box-projected, for glass, mirrors or a polished floor | `demo/aquarium/tank.js`, `fillProbe` in `demo/aquarium.js` |
| Water | haze by direction, warm caustics, blue fill, rim light, shafts, marine snow | `src/core/underwater.js`, `shafts.js`, `snow.js` |

Rules that go with it:

- Each stage has a URL flag that turns it off (`?nogi`, `?notaa`, `?nograde`, `?nomood`, `?nomirror`). The cost is measured with the flag, never guessed.
- Measure the GPU cost with batches of draws between two `device.queue.onSubmittedWorkDone()`, several variants round robin, fastest batch. Frame times from `requestAnimationFrame` are useless when another program uses the GPU.
- Check both backends (`?webgl`), run `npm run gate` and `node tests/camera_check.mjs <page>` before a merge.
- After touching the temple's rooms (geometry, a matter's colour, a lamp, the sun), run `node tests/bake_stored.mjs`; if it fails, `node tests/bake_export.mjs` and commit the two `.ixbake` files (docs/thermes.md, Stored light).
- Traps already met are in the header comments of the files above. Read them before changing a stage.
- Prove a stage does something before paying for it: read its target back (`readRenderTargetPixelsAsync`) or diff the frame with its flag off. The beach's SSGI (flat white) and shafts (zero everywhere, `shaftCut` too high) both cost milliseconds for nothing.
- A page that does not need Retina density caps the ratio (`maxPixelRatio`) and turns on `fxaa` (target mode). The beach runs at 1.25.

Not usable yet in three r187, do not build on them: Hi-Z tracing, the coverage cascade, pluggable indirect specular, the reflection probe system, DDGI visibility, bent normals. SSR (`SSRNode`) is in three but not wired here yet.

## Sparse specks must not vanish while still visible

- Holes, pores, pits, fossils, freckles: sparse, high-contrast specks. Their mean is a faint tint, so faded early they leave a surface marked near and clean far.
- Fade them on their cell: `fadeIn( cell, fp, 0.25, 0.75 )` (on a diameter: `0.5, 1.5`). Lower the enclosing `fadeOn` gate the same way.
- An anti-aliased disc under a pixel covers too much. Multiply it by `keepArea( r, fp )`, a band or ellipse by `keepWidth( w, fp )` (core/lod.js).
- A point-sampled speck (hash or noise threshold, no AA) shimmers: stop at `0.4, 1.2`.
- Where the speck fades, add its far mean: (1 - w) x coverage x darkening.
- `grains()` (ground/grains.js) draws a dot of radius `radius - gap`. With `radius <= gap` nothing is drawn near, only a haze far. For a dot: small gap (0.05), radius = gap + dot radius.
- A detail's outer gate must also cover its widest speck, or the speck is cut with the gate.
- Run `node tests/lod_branches.mjs` on the touched modes after any change.
