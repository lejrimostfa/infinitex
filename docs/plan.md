# Infinitex: procedural materials with near-infinite zoom for three.js

Status: research done 2026-11-12. Phase 1 (core + knit L0 to L3) done 2026-11-13. Phase 2 (fuzz on a skinned mannequin, zoom film) done 2026-11-13. Gate passed on WebGPU and WebGL2. See `README.md`.
State on 2026-12-09: 25 families and 305 presets, public repository, live demo. Phases 3 and 4 have their matters but not their gate. Phase 5 is not started. Phase 6 is half done. See the roadmap (section 5) and the known faults (section 7).
Target: three.js r187+, TSL node materials, WebGPU with WebGL2 fallback.
Working name: `infinitex`. Code lives in this repository.

## 1. Goal

- Fully procedural materials. No photo in the runtime.
- The closer the camera, the more detail appears: wool down to plies and fibers, soil down to sand grains.
- A family of "depth" materials: 2D surfaces that read as having parallax and light inside (holographic or car paint).
- A text prompt, and optionally a photo, calibrates a JSON preset. The game loads only the JSON.
- Usable in any browser game: `createMaterial(preset)` returns a node material.

## 2. Research conclusions

Four parallel literature searches, one per axis. Items marked [U] were not verified by the agents and must be checked before coding.

### 2.1 Infinite zoom: no single paper solves it in real time

The proven recipe has four parts.

1. **Footprint-driven octave stack.** `fp = max(length(dFdx(p)), length(dFdy(p)))`. `nOct = log2(baseWavelength / (2 fp))`. The loop always runs to `Nmax` with per-octave weights, because WGSL forbids derivatives in non-uniform control flow. The last octave fades by `fract(nOct)`, so nothing pops.
2. **Dropped octaves are replaced by their statistics.** This keeps the far view equal to the average of the near view.
   - Slope variance goes into roughness: `alpha^2 += sum(sigma_slope_i^2)` (Toksvig 2005, LEAN, Olano and Baker 2010, LEADR 2013).
   - Value variance goes into the sigma of a colour-ramp LUT `E[ramp(N(mu, sigma))]` (Heitz et al., I3D 2013).
   - Non-zero-mean octaves (ridged, Worley) must add their mean back.
   - Survey: Bruneton and Neyret, TVCG 2012.
3. **Precision.** f32 cannot cover 1 m down to 10 um. WGSL has no f64.
   - Integer cell plus fractional offset, rebased on the CPU in f64.
   - Integer hash pcg3d (Jarzynski and Olano, JCGT 2020). Never `fract(sin(x) * big)`.
4. **Scale-wrapped semantic layers.** 3 to 5 layers (stitch, ply, fiber, fuzz). Only two adjacent layers are live at a time, cross-faded by `log2(fp)`. Same idea as Generative Powers of Ten (CVPR 2024) and Neyret's "Infinite fall" Shadertoy.

Extras:
- Geometric specular anti-aliasing on the final normal (Tokuyoshi and Kaplanyan 2019, 2021). About 10 ALU.
- Phasor noise (Tricard et al. 2019) for oscillating knit and weave patterns.
- Hex tiling (Mikkelsen 2022, Burley 2019 weights) only if an exemplar texture is ever needed at mid scale.
- Neural decoders (Weinreich 2024, NVIDIA NTC 2023) and diffusion (Infinite Texture 2024) are offline or research tier. Not in the runtime path.

Gap: three.js ships `mx_noise_*` and `tsl-textures` exists, but nothing is footprint-aware with roughness compensation. That is the niche.

Budget: about 600 to 900 ALU per pixel at full tier. A quality knob controls `Nmax` and the live layer count.

### 2.2 Wool and knit: geometry down to plies, fibers only statistical

Architecture taken from Montazeri et al. 2020 and 2021 (ply-based woven and knitted models) and Zhu et al. 2023 (surface cloth BSDF with ply detail).

- Yarn model: Zhao, Luan, Bala 2016. Plies twist around the yarn. Fibers are helices with migration. Flyaways come as loops and hairs. Equations [U]: copy them from the paper.
- Knit tile: stitch meshes (Yuksel et al. 2012), periodic yarn tiles (Leaf et al. 2018). In the shader, one stitch is one UV tile with two V-shaped legs.
- Far view: three.js built-in Charlie sheen (`sheen`, `sheenColor`, `sheenRoughness`). Reuse it.
- Fuzz: Lengyel et al. 2001 shells plus fins. Wu and Yuksel 2017 core fibers plus a sparse outer layer.
- Real-time knit on deforming characters, state of the art: Huang et al., TOG 2025.
- Shader to study: Simon Thommes "Knittr" Blender node graph.

Scale hierarchy (worsted wool, about 20 stitches and 28 rows per 10 cm):

| Level | Renders | Size | Fade-in |
|---|---|---|---|
| L0 garment | Charlie sheen over diffuse, wrap or fuzz term, colourwork from the stitch grid | > 5 cm | always on |
| L1 stitch | analytic 2D stitch tile, two legs, yarn height `sqrt(1 - (r/Ry)^2)`, normal, cavity AO, neighbour search over 2 to 4 cells, topmost leg wins | 3 to 5 mm | 2 to 6 px per period |
| L2 ply | 2 to 4 plies, S or Z twist, twisted highlight (Irawan and Marschner 2012) | 0.5 to 1 mm | 2 to 6 px |
| L3 fiber | hashed striations along the fiber helix, Kajiya-Kay or Marschner-lite lobe on the fiber tangent | 20 to 100 um | 2 to 6 px |
| L4 fuzz | 8 to 16 shells with hashed hair coverage, fins at silhouettes | 0.5 to 3 mm long | shells when the garment covers > 100 px |

Below 2 px a level is never dropped. It is replaced by its mean albedo, its normal variance in roughness and its self-shadowing in AO.

At 1080p and 50 degrees FOV, one pixel covers about 17 um at 2 cm. So single fibers resolve only at macro distance.

### 2.3 Holographic depth: layers under a refracting clear coat

- The Unreal demo was not identified for sure. Most likely: Substrate layered car paint with glints in UE 5.7 (free automotive pack, March 2026), or the BMW M8 Substrate reveal (GDC 2023). Flakes sit at several depths under a varnish. The depth is perceived, not raymarched.
- Since the true surface is the flat coat, silhouettes never break.
- Recipe:
  1. Refract V, and L per light, into the coat with Snell (n about 1.5) in tangent space.
  2. 3 to 5 hashed flake layers. Layer i is offset by `d_i * t.xy / |t.z|`. Deep layers move less. That is the hologram cue.
  3. Glints: Deliot and Belcour 2023 (hash-driven, stable cost, no LUT [U]). Fallback Zirr and Kaplanyan 2016. Chermain 2020 needs a LUT dictionary (Unreal uses it).
  4. Light through layers: Beer-Lambert `exp(-sigma d / |t.z|)`, `(1 - F)^2` transmission, upper coverage occludes lower layers.
  5. Optional holo foil: Stam 1999 diffraction grating per flake.
  6. Optional high tier: raymarched emissive slab (8 to 16 steps), interior mapping cells.
- Reuse from three.js: clearcoat, iridescence (Belcour and Barla 2017), anisotropy, sheen, `MeshSSSNodeMaterial` translucency.
- Write ourselves: refraction into the coat. The three.js clearcoat does not refract the base. Pattern: subclass `MeshPhysicalNodeMaterial` with a custom `LightingModel.direct()`, like `MeshSSSNodeMaterial`.

### 2.4 Prompt and photo to parameters

The literature (MATch 2020, DiffMat v2 2023, VLMaterial ICLR 2025, MultiMat ICLR 2026) agrees: fixed procedural families with an exposed parameter set. Free graph or GLSL generation by an LLM is fragile.

Pipeline (authoring machine only):

1. **Classify.** LLM or VLM picks the family and writes a one-line `intent`.
2. **Draft.** Structured output against the family JSON Schema, 5 to 10 presets as few-shot examples.
3. **Measure the photo** (numpy, scikit-image). OKLab k-means palette, FFT or autocorrelation scale, structure-tensor orientation, granulometry. These override the LLM guesses.
4. **Fit.** CMA-ES in normalized log space on the real TSL shader rendered headless (Playwright, WebGPU), 2 to 3 zooms, 3 seeds, 200 to 800 evaluations. Loss: sliced-Wasserstein on VGG features (Heitz et al. 2021), plus OKLab histogram, plus radial power spectrum, plus a small DINOv2 term.
5. **Critique.** VLM picks among the top 4 or flips an enum. At most two rounds.
6. **Save.** JSON with `schema_version`, family, params, seed, `scale_reference`, provenance.

Rules:
- Never pixel, LPIPS or SSIM loss on stochastic textures. They fit seed phase.
- Discrete params are enumerated outside the optimizer.
- 8 to 20 exposed params per family, physical units in names (`yarn_width_mm`, `grain_d50_mm`, `flake_size_um`).
- A photo has no absolute size. Ask for it.

Gap: commercial tools (Substance Sampler) output pixel maps. Nobody ships text to procedural params.

## 3. Library architecture

The layout as planned in November. The real one is in `README.md` (Project layout). Two differences: granular became `ground`, depthPaint became `scifi`. `authoring/` does not exist yet (phase 5).

```
infinitex/
  src/core/        footprint, octave stack, cell+offset coords, pcg3d, roughness compensation, spec AA
  src/families/    knit, woven, granular, veined, cellular, depthPaint (one TSL graph + schema each)
  src/presets/     JSON presets, few-shot examples for the LLM
  src/index.js     createMaterial(preset), events (materialReady, qualityChanged, lodLayerChanged)
  authoring/       prompt-to-preset CLI, photo stats, CMA-ES fit (Python + Playwright)
  demo/            zoom demo, preset editor with sliders
  tests/           cross-scale consistency, shimmer, perf
```

Rules:
- Fixed-count, branchless loops. No `If().and()` inside `Loop`, which was reported broken in WGSL.
- Derivatives computed once, before any branch.
- Coordinates in rest-pose space or UV with a jacobian, so the pattern sticks to a skinned garment.
- Tangents required (`computeTangents()` or MikkTSpace in the GLB).
- Every family test runs on WebGPU and WebGL2.

## 4. Quality gate (automatic)

- **Cross-scale consistency.** At log2-spaced distances from 1 m to 10 um, compare the shader at 1 spp with a 16 to 64 spp reference downsampled to the same size. Metrics: FLIP (Andersson et al. 2020), per-channel mean and variance, luminance histogram.
- **Temporal shimmer.** FLIP between consecutive frames of a slow dolly.
- **Perf.** GPU frame time at 1080p for 1, 10 and 50 garments, on WebGPU and WebGL2.

## 5. Roadmap

| Phase | Content | Done when |
|---|---|---|
| 0 Research | this document | done |
| 1 Core + knit pilot | core LOD module, L0 to L3 knit levels, zoom demo from 1 m to the fiber | done: meanShift 2.7 % max, shimmer 1.52 max, 3.6 ms at 1080p |
| 2 Fuzz + look | L4 shells on a skinned mannequin, tapered fibers with cuticle scales, zoom film recorder | done: sheen ratio 0.99 to 1.00, meanShift 2.8 % max, shimmer 1.38 max, both backends. Fins skipped: slab shells already hold at silhouettes |
| 2b Look + game texture | organic knit, yarn parallax, anchored fuzz, SSAO, stats panel; knit from a game character's atlas (riveraine) | done: gate passes, stretch within 10 % after relaxation |
| 2c Far light in any sky | the HDRI sky and the cavity occlusion (2026-11-15) broke the far wool: the light of faded slopes was a constant tuned for one sky. Now measured in the real light (`core/slopelight.js`), cavity faded to its own mean | done 2026-11-15: meanShift 2.0 % max on both backends, 3.1 % max in the room sky |
| 3 Granular | soil to pebbles to sand grains, glints | same gate. Matters done: the `ground` family, ten presets (soil, sand, gravel, mud, snow, frost, ice, salt, dust, pancake ice). Gate NOT passed, measured 2026-12-09 at ten heights, same on both backends. Mean shift, limit 5 %: soil up to 68 % (6 cm), sand up to 58 % (3 to 12 cm, under 5.3 % elsewhere), gravel up to 10 %. Shimmer, limit 1.6: soil 1.97, the two others pass |
| 4 Depth paint | refracted flake layers, glints, thin film, holo foil | same gate. Matters done: the `scifi` family, fourteen presets (car paint, opal, hologram, iridescent foil, liquid crystals, screens, lenses). Gate NOT passed, same measure. Car paint: mean shift up to 38 % (4 mm), shimmer 8.1 at 50 cm. Foil: 21 %, 2.5. Hologram: passes down to 4 mm, then shimmer 5.8 at 1 mm. Flakes and foils glitter by nature, so first decide which shimmer limit suits them |
| 5 Authoring | schemas, prompt-to-preset CLI, photo stats, CMA-ES fit | a prompt gives a usable preset. Not started. What exists is by hand: the family template and check (`docs/authoring.md`) and the Claude Code skill `infinitex-material` |
| 6 Package | npm package, docs, public demo | install in a fresh three.js project in under 5 minutes. Half done: MIT licence, public repository, live demo, docs, package exports and four commands (`infinitex-check`, `-new-family`, `-perf`, `-seams`). Left: `private: true` at 0.1.0 in `package.json`, so no npm release, and the 5 minute install is not timed |
| 7 Tiny vehicles | one flyer per demo page, built in code from the library's own matters (`demo/flyer.js`, `demo/vehicles/`): a mosquito on Knit, a bee in Room, a toy helicopter in All matters, a toy submarine in Water. Then a touch joystick for phones | 2026-11-28: a new bee (Infinitex cuticle and veined wings, 14 000 hairs, jointed legs, hover drift) replaces the mosquito on Knit and in the Temple. Mosquito, toy helicopter, bee and toy submarine done 2026-11-16: Z / S set the nose angle, Space flies along it, hover with no key, stop at the body radius, 120 fps. Touch controls done the same day: a stick for the nose and the turn, held buttons for forward, back and faster (`demo/flytouch.js`). The 1 to 3 s freeze near the glass cubes is fixed (warmup.js) |
| 8 Matter physics (idea) | Break, tear and friction that match the look. [morphoGen](https://github.com/jdirr/morphoGen) is the offline oracle: same microstructure as a family (Voronoi grains, fibres, woven textile, foams, granular), then its FE or FFT solvers (phase-field fracture, cohesive zones, damage, contact and friction). Results are baked into small JSON laws per preset: stress-strain curve, toughness, friction coefficient, crack path statistics. At runtime Infinitex only reads the laws: crack masks that follow the grain boundaries in TSL, tear lines along the knit, friction for `core/laying.js` joints and vehicles | one family (stone or knit) breaks along a crack pattern whose statistics match the morphoGen run, and its friction comes from the baked law |

Done outside the phases, each with its own document:

- The camera kit, `infinitex/camera` (`docs/camera.md`), and the lighting pipeline every demo page uses (`CLAUDE.md`).
- Surface states, laying (bonds and joints), pixel art, relief, water (`README.md`).
- The places: living room, aquarium, paper beach, and the temple with its baked light (`docs/thermes.md`).
- The performance tools, `infinitex/perf` (`docs/performance.md`), and the coordinates that run over edges (`docs/edges.md`).
- December: your own picture on the LCD and CRT screens (`image_map`), pixel art with a fixed texel in metres (`pixel_world`) and ordered dither (`pixel_bayer`).

## 6. Open checks before coding

- Zhao 2016 fiber equations, from the paper.
- Whether Deliot and Belcour 2023 needs a LUT.
- TSL `fwidth`, `dFdx`, `dFdy` and the `Loop` behaviour in r187, on both backends.
- Licences of Infinigen, VLMaterial, Chermain and Deliot code. Reimplement from papers in any case.
- morphoGen is GPL-3.0 and Infinitex is MIT. So morphoGen stays an external tool: never a dependency of the package, never copied code. Its output data (JSON laws, masks) is fine. Its mechanics are claimed by its docs, not yet tested here.

## 7. Known faults (2026-12-09)

- **Gate of `ground` and `scifi`**: the numbers are in phases 3 and 4. They come from `bin/infinitex-check.mjs` on a small wrapper of each family, because the built-in families have no `index.js` of their own. The wrapper leaves out the displaced vertices.
- **`tests/rooms_check.mjs` fails on the baths**, on 4eefcc3 too. The variants that differ change from one run to the next, by the same amount (27 % of the pixels in the `hall` view). So the baths seem to settle in one of two pictures at load. Cause not searched.
- **Small side jumps of the first-person walk**: 0.41 m at a landing of the gallery's ramp (`demo/gallery/walk.js`), 0.63 m in the baths from the `mosaic` view at 45 degrees (`demo/thermes/fps.js`, probably the side of a niche). `camera_check.mjs` allows 0.5 m, so `thermes.html` fails it. It is not in the default pages.
- **Tests need a Chromium**: the Playwright cache, or `IX_CHROMIUM` with the path of an installed Chrome.
