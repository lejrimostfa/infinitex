# The temple: the baths and the gallery

Two demo pages of infinitex, built by code and lit by the vertex bake (`src/bake/`). A film walks through both: `tests/reels/baths.mjs`, then `tests/reels/gallery.mjs`.

State on 2026-11-28. This file replaces the plan of 2026-11-27, which described a smaller hall.

## The baths (`thermes.html`, `demo/thermes.js`, `demo/thermes/`)

| Part | Size | Notes |
|---|---|---|
| Hall | round, 44 m across | Six basalt columns and four alcoves on the south side, a gallery above. |
| Dome | crown at 44 m | Aventurine glass, sixteen stained glass roses, an open oculus. |
| Aquarium | 168 degrees of the wall, 64 m long, 20 m high | Acrylic pane held in bronze over a marble coping. |
| Tank | 98 m deep behind the glass | A whale of 52 m, five schools, manta rays, kelp, sea grass, corals. |
| Pool | 18 m across | A bronze fountain: veils, rings, foam, mist. |
| Paintings | seven, up to 7 m wide | Linen, impasto, gilded frames, one weak projector each. |
| Mobile | thirty carved fish, 1.6 to 3.4 m | Crystal, ice, emerald, amber, hung under the dome. |

- The whale waits out of sight and sets off when the visitor walks up to the glass.
- What lives in the tank answers it: a shadow on the sand, marine snow dragged along, a bubble trail, fish that dive or rise, kelp laid over.
- Walk it like a first-person game. V boards a mosquito.

## The gallery (`gallery.html`, `demo/gallery.js`, `demo/gallery/room.js`)

| Part | Size | Notes |
|---|---|---|
| Hall | 26 m square, walls 14 m | Marble and basalt. |
| Pyramid | cut off at 36 m | Marble steps 1 m high, a basalt slab on top with a glass slot round it. |
| Sculpture | 34 m tall, 13.5 m wide at its base | An inverted pyramid of twenty-one pieces, its point 2.2 m over the water. |
| Basin | 18 m across, 18 cm of water | Four steps, the last one under water. A mirror. |
| Glass | three windows 5 x 10 m, one 7 x 10.5 m | The low sun throws their image across the hall. |
| Ramp | 1.7 m wide, to a belvedere 30 m up | Three flights on the east wall, then a square spiral up the pyramid. |

## Light

- One sun through the glass, coloured by it. The live light reads the glass's pattern; the bake reads a coarse copy.
- The bake holds the bounce light in the vertices: two layers (day, glow), live gains.
- Weak projectors with their own shadow maps, drawn once: nothing in the halls moves.
- One box-projected reflection probe a room, specular only.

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
