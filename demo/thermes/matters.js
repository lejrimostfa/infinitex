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
