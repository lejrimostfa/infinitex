# The Baths: plan

A demo page for infinitex (`thermes.html`). A monumental bath hall under a dome, with a giant aquarium behind one wall and a humpback whale in it. Calm, slow, warm light. The camera can go from the whole hall down to the fibres of a towel.

Status: plan, 2026-11-27. Nothing paid has been spent. The vertex bake it relies on is on the branch `vertex-bake` (`src/bake/`).

## Why this scene

- It shows the zoom of infinitex on many families in one walk: glazed tile, wet marble, hammered brass, carved plaster, terry towels, water, whale skin.
- The building is static with one sun. So the bounce light can be baked into the vertices and cost nothing per frame.
- It reuses what exists: the aquarium page (tank, schools, jellies, kelp, coral), the underwater lens, the water surface, the walk collision.

## Layout (metres)

| Part | Size | Notes |
|---|---|---|
| Vestibule | 6 x 4 x 8 | Dark and low. The tour starts here, so the hall opens up. |
| Great hall | round, 26 across | Ambulatory of 12 columns round the pool. |
| Dome | crown at 20 | Central oculus 3 m, then 24 small star oculi in two rings. |
| Pool | 12 across, 1.2 deep | Still water, steps down, brass spouts. |
| Alcoves | 4, each 4 x 3 x 5 | Marble benches, folded towels, a basin. The macro shots happen here. |
| Aquarium window | 22 x 9 | Replaces the north wall. One acrylic pane, bronze frame. |
| Tank | 40 x 14 x 22 | Behind the window. Sand, rock, kelp forest, open water for the whale. |

## Light

- Sun: live, a static shadow map, through the oculi. It turns slowly. A new bake takes about 1 to 4 s, so it reruns each time the sun has moved a few degrees.
- Bounce: baked into the vertices (`src/bake/vertexbake.js`).
- Aquarium glow: baked as a second layer. The window is an emitter. At run time the layer is multiplied by one uniform, so the glow can pulse with the caustics and dim when the whale passes. This needs two additions to the bake: emissive surfaces and named layers.
- Occlusion: GTAO on the indirect light only.
- Reflections: one box-projected probe for the hall, a planar mirror for the pool and the wet floor.
- Steam: lit haze above the pool, sun shafts through it.

## Materials (infinitex families)

| Surface | Family | Close-up |
|---|---|---|
| Zellige walls | ceramic | Hand-cut edges, glaze pits, crazing |
| Marble floor and benches | ground or decor, wet state (`states_drops`) | Veins, water film, drops |
| Brass spouts, frame, lamps | metal | Hammer marks, tarnish |
| Dome plaster, muqarnas band | decor | Tool marks, hairline cracks |
| Towels | pile, knit | Terry loops down to the fibre |
| Pool water | liquid | Meniscus on the steps, caustics |
| Whale skin | organic (preset "Whale, dolphin") | Ridges, scars, barnacle patches |
| Kelp, coral | plant, sealife | Already built |

Every fine pattern follows the footprint rules of `core/lod.js` (fade, gate). Thin lines (tile joints, the window frame) get a pixel-coverage filter so they do not crawl.

## Aquarium

- Reuse `demo/aquarium/` (tank, life) and `demo/sealife/` (fish schools, jellies, kelp, coral, anemones, crab, starfish). All free.
- The whale: a humpback, 13 m. A closed slow loop through the tank. It passes along the glass about once a minute. See the quote below.
- Water mood: `core/underwater.js`, shafts, marine snow. The pane refracts and carries the hall's probe as a faint reflection.
- The whale's shadow and the caustics fall on the hall floor through the window (the aquarium layer above).

## Pipeline checklist (CLAUDE.md of this repo)

Camera kit, GTAO lit, cascades or one static map (to measure), grade, box probe, water. Temporal AA against MSAA is decided by measurement on this page, with a flag for each. Each stage keeps its off flag.

## Phases

| Phase | Work | Cost | Done when |
|---|---|---|---|
| T1 | Bake in the camera kit: AO on the indirect only, emissive surfaces, two layers, more samples | free | `bake_check` passes, test hall lit by sun and by an emissive window |
| T2 | The building by code: hall, dome, oculi, pool, alcoves, window. Baked. | free | walkable, no light leak, 60 fps at 1080p on the M1 Max |
| T3 | Materials pass, alcove macro shots | free | zoom from the hall to the towel fibre without shimmer (`npm run gate`) |
| T4 | Tank with the procedural life, glass, glow layer | free | whale-less aquarium reads well from the hall |
| T5 | The whale: mesh, code rig, swim, skin | paid, see quote | passes the pipeline-3d gate, swims the loop without squeeze |
| T6 | Steam, sound, film (English, title card first, repo link last, slow camera) | free unless music is wanted | film reviewed |

## Risks

- The bake is new. Emissive surfaces and layers are not written yet.
- Steam: GasFX lives in another repository and its fit with the WebGPU kit is not checked.
- Dome and oculi need a dense mesh near the light patches. The vertex count may reach a few hundred thousand. Bake time and the 8 storage buffer limit hold on paper, not yet measured at that size.
- A generated whale can come out with thick fins or a closed mouth line. One redo is in the quote.
