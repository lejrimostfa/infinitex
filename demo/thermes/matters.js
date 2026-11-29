// The temple's matters, shared by its rooms (the baths, the gallery):
// infinitex presets, and `albedo`, the mean colour the light bake bounces.
//
// Event bus: none.

import { createMosaic, MOSAIC_ALBEDO } from './mosaic.js';

export const PRESETS = {
	// Floor: a warm cream marble. Benches and curb: white Carrara.
	cream: { albedo: [ 0.7, 0.62, 0.5 ], preset: { family: 'stone', mode: 'marble', intent: 'cream marble, honed and worn by feet', color: '#e2d3b6', color2: '#c8b48f', vein_color: '#8c6b47', angle_deg: 20, veins: 0.85, vein_mm: 2.4, grain_mm: 0.8, polish: 0.55, scatter: 0.6, pores: 0.4, color_variation: 0.1, roughness: 0.7, seed: 5 } },
	marble: { albedo: [ 0.68, 0.67, 0.64 ], preset: { family: 'stone', mode: 'marble', intent: 'Carrara marble, polished', color: '#d2d0cb', color2: '#acaba9', vein_color: '#4f4e4e', angle_deg: 35, veins: 0.8, vein_mm: 1.6, grain_mm: 0.5, polish: 1, scatter: 0.6, pores: 0.4, color_variation: 0.08, roughness: 0.7, seed: 2 } },
	// Columns: imperial porphyry, deep purple red with pale crystals.
	porphyry: { albedo: [ 0.3, 0.1, 0.12 ], preset: { family: 'stone', mode: 'granite', intent: 'imperial porphyry: a purple ground, small pale crystals', color: '#6a2230', color2: '#d9bdb6', color3: '#55202a', color4: '#3a141c', grain_mm: 2.2, quartz: 0.05, mica: 0.01, pink: 0.86, polish: 0.8, roughness: 0.7, seed: 4 } },
	// Columns: basalt, near black, honed. Fine grained, a few pale crystals.
	basalt: { albedo: [ 0.08, 0.08, 0.085 ], preset: { family: 'stone', mode: 'granite', intent: 'black basalt, honed', color: '#2b2d30', color2: '#4a4c50', color3: '#1d1f22', color4: '#141517', grain_mm: 1.6, quartz: 0.04, mica: 0.01, pink: 0.85, polish: 0.6, roughness: 0.7, seed: 8 } },
	// The basin: a dark green marble with white veins. With still water over
	// it, a mirror, not a swimming pool.
	verde: { albedo: [ 0.05, 0.08, 0.07 ], preset: { family: 'stone', mode: 'marble', intent: 'verde antico, dark green marble, polished', color: '#16241e', color2: '#0c1512', vein_color: '#c9d2c6', angle_deg: 60, veins: 0.9, vein_mm: 2.2, grain_mm: 0.5, polish: 1, scatter: 0.2, pores: 0.3, color_variation: 0.12, roughness: 0.7, seed: 9 } },
	// The gallery's dado and columns: a green marble that reads green from across a room.
	// Verde antico above is for a pool floor seen through water: on a wall its many white
	// veins average to grey. Here the ground is greener and the veins fewer and duller.
	serpentine: { albedo: [ 0.06, 0.13, 0.09 ], preset: { family: 'stone', mode: 'marble', intent: 'serpentine, deep green marble with few pale veins, polished', color: '#1f4a36', color2: '#11301f', vein_color: '#86a892', angle_deg: 60, veins: 0.3, vein_mm: 2.2, grain_mm: 0.5, polish: 1, scatter: 0.2, pores: 0.2, color_variation: 0.2, roughness: 0.7, seed: 9 } },
	// The gallery's roof, cove and ramp: a blond sandstone, sawn and left matt. Its beds run level, as the pyramid's steps do.
	sandstone: { albedo: [ 0.62, 0.52, 0.38 ], preset: { family: 'stone', mode: 'sandstone', intent: 'blond sandstone, sawn, matt, faint level bedding', color: '#e2cfa8', color2: '#b98a52', color3: '#d6c6a4', color4: '#6b5b49', angle_deg: 0, grain_mm: 0.3, layer_mm: 60, layers: 0.35, polish: 0, pores: 0.5, roughness: 0.92, color_variation: 0.14, seed: 5 } },
	plaster: { albedo: [ 0.7, 0.63, 0.5 ], preset: { family: 'stone', mode: 'plaster', intent: 'trowelled lime plaster, warm ivory, old', color: '#e0d2b4', color2: '#bfae8a', trowel: 1, trowel_mm: 180, pores: 0.9, polish: 0, roughness: 0.92, color_variation: 0.14, seed: 7 } },
	// The ring beam: gilded.
	gold: { albedo: [ 0.3, 0.22, 0.08 ], preset: { family: 'metal', metal: 'gold', patina: 0, tarnish: 0.1, hammer_depth: 0.12, roughness: 0.2, scratches: 0.45, seed: 4 } },
	terry: { albedo: [ 0.75, 0.72, 0.66 ], preset: { family: 'pile', mode: 'terry', color: '#ebe5d8', color2: '#bdb5a4', tuft_mm: 2.4, row_mm: 2, plies: 2, twist_mm: 2.2, fiber_um: 16, tuft_depth: 0.7, roughness: 0.9, sheen: 0.35, color_variation: 0.1 } },
	// Urns: old hammered bronze.
	bronze: { albedo: [ 0.2, 0.14, 0.08 ], preset: { family: 'metal', metal: 'bronze' } },
	// The dado: an ancient mosaic (thermes/mosaic.js), not a preset.
	mosaic: { albedo: MOSAIC_ALBEDO, make: createMosaic },
};

// Laid stone (core/laying.js), 2026-11-29:
//   travertine   the corridor's walls: Roman travertine in courses of blocks 600 by 300 mm, a third
//                bond, thin lime joints, each block cut from its own place in the stone
//   creamSlabs   the gallery's floor: the cream marble in square slabs of 800 mm, a fine joint
const travertine = { family: 'stone', mode: 'travertine', intent: 'travertine ashlar, a third bond, lime joints', color: '#d9c8a6', color2: '#a8845a', color3: '#cdbb98', color4: '#3a2c1e', angle_deg: 0, layer_mm: 14, layers: 0.6, pores: 0.6, fill: 0.3, grain_mm: 0.15, polish: 0.25, roughness: 0.72, color_variation: 0.12, seed: 7,
	laying: 'bond', lay_bond: 'third', lay_mm: [ 600, 300 ], lay_joint_mm: 5, lay_joint_color: '#b8ad96', lay_recess_mm: 2, lay_round_mm: 3, lay_tone: 0.14, lay_tilt: 0.3 };
Object.assign( PRESETS, {
	travertine: { albedo: [ 0.66, 0.58, 0.44 ], preset: travertine },
	creamSlabs: { albedo: PRESETS.cream.albedo, preset: { ...PRESETS.cream.preset, laying: 'bond', lay_bond: 'stack', lay_mm: [ 800, 800 ], lay_joint_mm: 3, lay_joint_color: '#9c8a6c', lay_recess_mm: 1, lay_round_mm: 1.5, lay_tone: 0.08, lay_tilt: 0.2 } },
} );

// The gallery's cabinet of minerals (temple/showcase.js): one slab of each, cut and polished.
Object.assign( PRESETS, {
	showAgate: { albedo: [ 0.45, 0.47, 0.5 ], preset: { family: 'stone', mode: 'agate', intent: 'blue fortification agate, polished', color: '#4f6688', color2: '#c9ced3', color3: '#a8431f', color4: '#2a2622', layer_mm: 60, vein_mm: 0.8, grain_mm: 1.2, layers: 0.6, quartz: 0.35, scatter: 0.15, polish: 1, roughness: 0.7, seed: 4 } },
	showLabradorite: { albedo: [ 0.1, 0.12, 0.15 ], preset: { family: 'stone', mode: 'labradorite', intent: 'labradorite, polished', color: '#34373c', color4: '#070707', grain_mm: 40, vein_mm: 0.9, layer_mm: 12, schiller: 1.2, polish: 0.9, roughness: 0.7, micro: 0.4, seed: 5 } },
	showBismuth: { albedo: [ 0.35, 0.33, 0.38 ], preset: { family: 'stone', mode: 'bismuth', intent: 'bismuth hopper crystals', grain_mm: 30, color: '#b9b6bd', color4: '#1a1820', roughness: 0.12, polish: 0, micro: 0, seed: 4 } },
	showPyrite: { albedo: [ 0.45, 0.38, 0.2 ], preset: { family: 'stone', mode: 'pyrite', intent: 'intergrown pyrite cubes', grain_mm: 12, color: '#c9b068', color4: '#2a2218', roughness: 0.18, polish: 0, micro: 0, seed: 3 } },
	showSapphire: { albedo: [ 0.08, 0.1, 0.25 ], preset: { family: 'stone', mode: 'sapphire', intent: 'star sapphire cabochons on velvet', grain_mm: 40, color: '#1b2f78', color2: '#4058a8', color4: '#16121a', scatter: 1, roughness: 0.06, polish: 1, seed: 5 } },
	showMica: { albedo: [ 0.6, 0.58, 0.53 ], preset: { family: 'stone', mode: 'mica', intent: 'book of muscovite mica', grain_mm: 9, color: '#b8b2a4', color4: '#3a342c', roughness: 0.12, polish: 1, seed: 1 } },
} );

// The benches' cushions (temple/bench.js): tooled leather, a saddle stitch along each panel of 300 mm.
// Bottle green in the baths, cognac in the gallery.
const tooled = { family: 'leather', grain_mm: 1.2, grain_depth: 0.55, crack_amount: 0.04, tooling: 0.85, panel_mm: 300, basket_mm: 9, seam: 1, stitch_mm: 4.5, thread_mm: 0.9, thread_color: '#e2d4ab', roughness: 0.4, gloss: 0.35, wear: 0.3 };
Object.assign( PRESETS, {
	leatherGreen: { albedo: [ 0.07, 0.16, 0.1 ], preset: { ...tooled, intent: 'bottle green tooled leather, saddle stitched', color: '#2a5540', underlayer_color: '#8a8f6a', seed: 3 } },
	leatherCognac: { albedo: [ 0.4, 0.2, 0.08 ], preset: { ...tooled, intent: 'cognac tooled leather, saddle stitched', color: '#a8612c', underlayer_color: '#c79a66', seed: 5 } },
} );

// Worn copies: the same matters where water, salt, rain and hands have left their marks (the
// surface states of core/states.js). They are detail for a visitor who comes close: from across
// a room nothing changes. Each mark is put where it shows, pale on dark or dark on pale. Tried
// and dropped, 2026-11-28: lime on white marble and salt on ivory plaster (lost in their own
// colour), prints on the baths' black columns (too dark there to see a gloss), soot in the
// corridor (its plumes rise from places the shader picks, not from the lamps).
//   basaltSalty       the baths' skirting, by the sea tank: salt bloom on the black stone
//   basaltLimy        the gallery's column bases, at the water's edge: rings and trails of lime
//   plasterDamp       the tracks damp has washed down a plaster wall (no longer used by the corridor)
//   travertineDamp    the corridor, under ground: the same tracks down its travertine walls
//   sandstoneRain     the gallery's pyramid: the tracks of the rain let in by the glass slot at its top (seen from the ramp)
//   serpentinePrints  the gallery's green columns, at hand height: finger marks, seen by their gloss
const worn = ( base, marks ) => ( { albedo: PRESETS[ base ].albedo, preset: { ...PRESETS[ base ].preset, ...marks } } );
Object.assign( PRESETS, {
	basaltSalty: worn( 'basalt', { salty: 0.55 } ),
	basaltLimy: worn( 'basalt', { limy: 0.85 } ),
	plasterDamp: worn( 'plaster', { streaked: 0.6 } ),
	travertineDamp: worn( 'travertine', { streaked: 0.6 } ),
	sandstoneRain: worn( 'sandstone', { streaked: 0.6 } ),
	serpentinePrints: worn( 'serpentine', { fingerprinted: 0.6, fingerprinted_mm: 130 } ),
} );

// ?clean: each worn copy back to its bare matter (to compare, and to measure what the marks cost).
export const CLEAN = { basaltSalty: 'basalt', basaltLimy: 'basalt', plasterDamp: 'plaster', travertineDamp: 'travertine', sandstoneRain: 'sandstone', serpentinePrints: 'serpentine' };
export const cleaned = ( use ) => { for ( const k of Object.keys( use ) ) use[ k ] = CLEAN[ use[ k ] ] ?? use[ k ]; return use; };
