# The temple: the baths and the gallery

Two demo pages of infinitex, built by code and lit by the vertex bake (`src/bake/`). A film walks through both: `tests/reels/baths.mjs`, then `tests/reels/gallery.mjs`.

State on 2026-11-28. This file replaces the plan of 2026-11-27, which described a smaller hall.

## The baths (`thermes.html`, `demo/thermes.js`, `demo/thermes/room.js`, `demo/thermes/`)

| Part | Size | Notes |
|---|---|---|
| Hall | round, 44 m across | Six basalt columns and four alcoves on the south side, a gallery above. |
| Dome | crown at 44 m | Aventurine glass, sixteen stained glass roses, an open oculus. |
| Aquarium | 168 degrees of the wall, 64 m long, 20 m high | Acrylic pane held in bronze over a marble coping. |
| Tank | 98 m deep behind the glass | A whale of 52 m, five schools, manta rays, kelp, sea grass, corals. |
| Pool | 18 m across | A bronze fountain: veils, rings, foam, mist. |
| Paintings | seven, up to 7 m wide | Linen, impasto, gilded frames, one weak projector each. |
| Mobile | thirty carved fish, 1.6 to 3.4 m | Crystal, ice, emerald, amber, hung under the dome. |
| Benches | two, 2.4 m long | Between the pool and the tank's glass, facing it. Bottle green tooled leather, a saddle stitch along each panel, on a basalt plinth (`demo/temple/bench.js`). A baked lamp over each. |

- Marks for a visitor who comes close (the surface states, `demo/thermes/matters.js`): salt on the baths' black skirting, tracks of damp down the corridor's plaster, lime on the gallery's column bases, tracks of rain on its pyramid, finger marks on its green columns. Nothing changes from across a room; `?clean` shows the bare matters.
- The whale waits out of sight and sets off when the visitor walks up to the glass.
- What lives in the tank answers it: a shadow on the sand, marine snow dragged along, a bubble trail, fish that dive or rise, kelp laid over.
- Walk it like a first-person game. V boards a bee.
- The walker has a body (`demo/thermes/gait.js`): it takes a tenth of a second to start and stop, the head rises and sways with each step, each heel that lands shakes it, it leans into a side step, and the aim drifts as a camera held in the hand does. `?steady` switches it off (so does the system's reduced motion setting), `?gait=1.5` makes it heavier. A film or a benchmark that poses the camera gets none of it. Event `footstep` on window.

## The gallery (`gallery.html`, `demo/gallery.js`, `demo/gallery/world.js`, `demo/gallery/room.js`)

| Part | Size | Notes |
|---|---|---|
| Hall | 26 m square, walls 14 m | Cream marble walls over a dado of green serpentine, porphyry pilasters, green columns in the corners, a mosaic frieze level with the gilded capitals. `?matters=grey` shows the first look, grey marble and basalt. |
| Pyramid | cut off at 36 m | Steps 1 m high of matt blond sandstone, as the cove and the ramp are. A basalt slab on top with a glass slot round it. |
| Sculpture | 34 m tall, 13.5 m wide at its base | An inverted pyramid of twenty-one pieces, its point 2.2 m over the water. |
| Basin | 18 m across, 18 cm of water | Four steps, the last one under water. A mirror. |
| Glass | three windows 5 x 10 m, one 7 x 10.5 m | The low sun throws their image across the hall. |
| Ramp | 1.7 m wide, to a belvedere 30 m up | Three flights on the east wall, then a square spiral up the pyramid. |
| Benches | two, 2.4 m long | On the door's side, facing the great window across the water. Cognac tooled leather on basalt. |

## Light

- One sun through the glass, coloured by it. The live light reads the glass's pattern; the bake reads a coarse copy.
- The bake holds the bounce light in the vertices: two layers (day, glow), live gains.
- Weak projectors with their own shadow maps, drawn once: nothing in the halls moves.
- One box-projected reflection probe a room, specular only.

- The projectors (eleven in the baths, ten in the gallery) are baked too (`spots` in `src/bake/vertexbake.js`, a layer `lamps`): live, each cost about 3 ms a frame at 1080p. In the gallery they stay live on the sculpture alone, which is not baked. `?livespots` lights them live everywhere, to compare.
- A grade on both pages (`src/camera/grade.js`, now also in the kit's own post chain): bloom, a firmer contrast, cool shadows and warm highlights, a vignette. `?nograde` shows the frame without it.

## Stored light (the temple walk)

The temple does not bake its light on each visit: it loads it. `node tests/bake_export.mjs` bakes both worlds once (about three minutes) and writes `demo/assets/bake/temple-baths.ixbake` (8.8 MB) and `temple-gallery.ixbake` (6.2 MB): half floats, gzipped (`src/bake/stored.js`). Measured on an M1 Max: the baths ready after 11 s instead of about 45 s, the gallery lit and its doors open after 27 s instead of about 180 s. The picture is the same as a live bake (mean difference 1 to 6 levels out of 255 on three views).

- Each file carries a key: the records, the triangles with their colours and emission, the lamps, the sun, the passes, rounded to 1 mm. A temple that no longer matches its file refuses it, says so in the console and bakes live, as before. So a stale file costs time, never a wrong light, except for what the key cannot see: the stained glass's image (`tint`). Change it, export again.
- `node tests/bake_stored.mjs` fails when a file was refused: run it after touching the rooms, and export again if it fails.
- Each export adds the files' size to the git history: export when the rooms change, not on every commit.
- `?livebake` bakes on the visitor's GPU as before. The rooms alone (`thermes.html`, `gallery.html`) always bake live.

## Room builders (a room in a game's scene)

Each room is built by a function that makes its content only: no renderer of its own, no page, no walk, no loop. The pages (`thermes.js`, `gallery.js`, and so `temple.js`) are the stage, the kit, the walk, the bee, the benchmarks and the loop around it. A game uses the builders with its own renderer, post, walk and loop.

```js
const room = await buildBathsRoom( { renderer, params, extra, stored, prepare, origin } );   // demo/thermes/room.js
const room = await buildGalleryRoom( { renderer, params, extra, stored, prepare, origin } ); // demo/gallery/world.js
scene.add( room.group );            // everything of the room, its lights and their targets included
// apply room.look: { exposure, fov, far, backgroundNode, fog, grade } (grade: for createPost, null with ?nograde)
room.onLit = () => { /* warm up (demo/warmup.js compileEverything, then drawEverything in the next frame), then settle */ };
// each frame, before the walk and the render:
room.frame( clock, dt, camera, scene ); // false: room.live.draw is off
```

- `params` keeps the pages' flags (`?nobake`, `?noprobe`, `?nostatues`, `?clean`, `?livebake`, ...); a game passes none.
- `extra`: the corridor (`demo/temple/corridor.js`), built in the room's own frame. `stored`: the URL of the room's `.ixbake`.
- `origin`: where the room stands in the world (the game puts the gallery at `GALLERY_AT`). The room is built and its light keyed at its own origin (the key hashes the vertices as `src/bake/records.js` reads them, by `matrixWorld`), then its group is moved there. Its shaders read the room's own positions (`roomFrame` in `demo/temple/roomkit.js`: `positionWorld` minus the origin, the camera likewise). The probe's box, the views (`room.views`), the warm-up points (`room.warm`), the walk's rules (`room.keep`, `room.floorAt`, `room.place`) are in the world.
- `prepare( mesh, { name, kind } )`: called once for each mesh, after the bake has read the meshes and before the bake's light and the probe are given. It may give the mesh a material of its own. The builder then gives the bake, the probe and the lights to the materials the meshes really carry. A copy made with `material.clone()` drops what infinitex keeps as the material's own functions (its micro shadows, its slope light): copy with `cloneMatter` (`demo/temple/roomkit.js`). Kinds: `part`, `corridor`, `statue`, `painting`, `pane`, `tank`, `water`, `basin`, `glass`, `air`, `mobile`, `fountain`, `sculpture`, `projector`.
- `room.live`: `{ bake, draw, onFrame }`. `bake` false holds the bake; `draw` false skips what moves; `onFrame( dt )` runs after the probe, before the bake's step. `room.lit` turns true and `room.whenLit` resolves when the light is in and the probe is taken.
- Warm-up: compile the whole scene in the background, the frustum culling off (`compileEverything` in `demo/warmup.js`), then draw it once, culling off, in a frame of its own (`drawEverything`). A pass node (the kit's scene pass) draws once per frame: six views drawn in one frame reached it once, so a turn at the start built the rest on the spot (1.6 s, 12 s with a cold shader cache). `room.warm` keeps view points for a page that draws them one frame each.
- The probe draws the scene the group is in. A game that shows one room at a time shows that room alone while it is lit.
- `rooms.html` (`demo/rooms.js`) is a game's use of them, minus the game: one renderer, both rooms, the gallery at `GALLERY_AT`. `node tests/rooms_check.mjs` checks that the gallery draws the same there as at the origin, and that a hook that copies every material changes nothing.

## Benchmark

Two buttons on each page (`demo/bench.js`), each a camera path that never changes, at pixel ratio 1:

- `Play the benchmark`: a walk of 40 s through the room.
- `Play the close-up tour`: the camera within 5 to 12 cm of eight matters, 5 s each.

The result: mean and median images a second, the slowest 1%, the worst frame and when the three longest frames came. `node tests/bench.mjs [base] [width] [height] [query]` runs the walk of both pages and prints one line each. `?bench` starts it once the page is ready.

Frame times are useless when another program uses the GPU (a second tab with the demo is enough: numbers fell from 70 to 17 images a second). Close everything else, or compare two runs made back to back.

Measured on an M1 Max at 1920 x 1080, the walk, before and after the projectors were baked: baths 55 to 66-73 images a second, gallery 30 to 55-64. Load: baths 79 to 40-51 s, gallery 57 to 25-33 s (while the light bakes the hall is drawn one frame in six).

## Resolution

The adaptive resolution (`src/camera/adaptive.js`) aims at 45 images a second on these pages, in steps of 0.125, down to half the screen's lines (`adaptiveOptions` of the kit).

## Limits found

- The bake returns nothing past about half a million triangles. The gallery's sculpture (6.3 million) is not baked: it has projectors and an ambient term of its own.
- The sculpture at full weight costs 42 ms a frame (1280 x 720), 10 ms for the empty hall. The page uses lighter copies of twenty pieces: 18 ms. `?fullsculpture` keeps them whole.
- Editing a file while a film records reloads the page and kills the recording.
- A page with a long bake needs the recorder's wait raised (`tests/reel.mjs`, 7 minutes).

## Assets

Generated models and images, in `demo/assets/thermes/` and `demo/assets/gallery/`: only what the pages load. Their sources are kept out of this repository.

## Not done

- The two rooms are two pages. The corridor does not join them yet.
- Chamfers and transition bands are on the gallery and round the aquarium, not yet on every edge of the baths.
- The sculpture's figures are soft from very close: the limit of the generated models.

## New matters in the rooms (2026-11-29)

- The corridor's walls are travertine ashlar: blocks of 600 by 300 mm in a third bond with lime joints (core/laying.js), the damp tracks kept on them (`travertineDamp`, `?clean` gives `travertine`).
- The gallery's floor is the cream marble laid in square slabs of 800 mm with a fine joint (`creamSlabs`).
- A cabinet of minerals stands under the gallery's stained glass (temple/showcase.js): six basalt plinths carrying a polished slab each, agate, labradorite, bismuth, pyrite, star sapphire cabochons and mica, leaning toward the room. `gallery.html?view=cabinet` frames it. A walker goes round the plinths.
- Both rooms' light was baked again for these changes (tests/bake_export.mjs); tests/bake_stored.mjs passes.

The living room (demo/roomMatters.js `BY_MESH`) lays its floor in herringbone oak and quilts the armchair's seat and back in its cognac leather. The paper beach is unchanged: its props are folded for real (geometry and painted shading), so the folds of the paper matter would draw creases that are not there.

## Natural zoom on the works (2026-11-30)

Stop in front of a statue, a painting or a slab of the mineral cabinet and look at it: after half a second the camera narrows its field until the work fills most of the picture. Walk or look away and it widens back. The mouse turns slower while zoomed. Code in `src/camera/gaze.js`, targets in `thermes/statues.js` (`statueTargets`), `thermes/paintings.js` (`paintingTargets`) and `temple/showcase.js` (`targets`). `?nozoom` turns it off. Measured in temple.html: the nereid from 13 m goes from 62 to 22 degrees in about 2 s, a slab from 2.4 m from 50 to 24 degrees.
