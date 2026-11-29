// Surface states, second layer: what lies on a matter or has happened to
// it, over the family's own result and after applySurface (wet, gloss, wear).
//   dusty    settled dust: haze, specks, lint                (states_soil.js)
//   muddy    splashes of mud, cracked crust, wet halo         (states_soil.js)
//   burnt    scorch halos, charred rings, holes               (states_burnt.js)
//   rusty    rust spots, blistered paint, run-off streaks     (states_rust.js)
//   frosted  hoar on the tops, ice plates and needles         (states_frost.js)
//   bloody   soaked stains with a tide line, beaded drops     (states_drops.js)
//   sweaty   beaded droplets and a thin film                  (states_drops.js)
//   greasy   dark saturated stains, wicked along the threads (states_stain.js)
//   verdigris      green run-off under copper, a crust at the source  (states_verdigris.js)
//   salty          efflorescence: salt bloom, drying fronts, whiskers (states_salt.js)
//   limy           hard water: rings, drips, a chalky crust           (states_lime.js)
//   sooty          soot plumes rising from a flame, matt black fluff  (states_soot.js)
//   streaked       grime, and the tracks the rain washed clean in it  (states_rain.js)
//   fingerprinted  finger marks: ridges, pores, beads of sebum        (states_print.js)
//   scratched      scuffs along one way: parallel scratches, haze     (states_scratch.js)
//   pitted         pitting corrosion: clusters of holes with a halo   (states_pit.js)
//   ringed         dried water: tide lines, the ring of a glass       (states_ring.js)
//   glazed         verglas: clear ice from freezing rain, frozen drops (states_glaze.js)
// The keys are adjectives: plastic, organic and ceramic already use
// `dust` and `frost` for their own matter.
//
// A family opts in with three lines in params.js (STATES_DEFAULTS in its
// defaults, `states: createStatesUniforms()`, applyStatesPreset) and one
// call in its shader, right after applySurface:
//   applyStates( nodes, u.states, { cavity, flatNormal: base, coords: p, fp } );
// Each state compiles only when the preset gives it a non-zero amount (the
// amount is read when the graph is built; set() can then tune it, but a
// state at 0 at build time stays out of the graph).

import { Fn, uniform, float, mix, vec2, vec4, tangentView, bitangentView, tangentLocal, tangentGeometry, normalLocal, modelWorldMatrix, positionWorld, dFdx, dFdy } from 'three/tsl';
import { Color } from 'three';
import { perturbNormal } from './lod.js';
import { buildDust, buildMud } from './states_soil.js';
import { buildBurnt } from './states_burnt.js';
import { buildRustState } from './states_rust.js';
import { buildFrost } from './states_frost.js';
import { buildBlood, buildSweat } from './states_drops.js';
import { buildGrease } from './states_stain.js';
import { buildVerdigris } from './states_verdigris.js';
import { buildSalt } from './states_salt.js';
import { buildLime } from './states_lime.js';
import { buildSoot } from './states_soot.js';
import { rainTracks, buildStreaked } from './states_rain.js';
import { buildPrints } from './states_print.js';
import { buildScratched } from './states_scratch.js';
import { buildPitted } from './states_pit.js';
import { buildRinged } from './states_ring.js';
import { buildGlazed } from './states_glaze.js';

export const STATES_DEFAULTS = {
	dusty: 0, dusty_color: '#8f877c', dusty_um: 40, // mean mote size
	muddy: 0, muddy_color: '#5b4530', muddy_mm: 30, // splash spacing
	burnt: 0, burnt_mm: 60, // spacing of the burn marks
	rusty: 0, rusty_color: '#8a3d12', rusty_mm: 25, // spacing of the rust spots
	frosted: 0, frosted_color: '#eef4fa', frosted_um: 250, // ice crystal size
	bloody: 0, bloody_color: '#5e0b0b', bloody_mm: 10, bloody_age: 0.3, // 0 fresh, 1 dried brown
	sweaty: 0, sweaty_mm: 1.2, // mean droplet diameter
	greasy: 0, greasy_color: '#3b2c18', greasy_mm: 35, // stain spacing
	verdigris: 0, verdigris_color: '#4fa493', verdigris_mm: 45, // spacing of the copper sources
	salty: 0, salty_color: '#f0ede6', salty_um: 60, // salt crystal size
	limy: 0, limy_color: '#e8e4d8', limy_mm: 16, // spacing of the dried drops
	sooty: 0, sooty_color: '#161412', sooty_mm: 70, // spacing of the flames
	streaked: 0, streaked_color: '#4b453c', streaked_mm: 14, // spacing of the rain tracks
	fingerprinted: 0, fingerprinted_mm: 55, // spacing of the prints
	scratched: 0, scratched_mm: 45, scratched_deg: 20, // spacing of the scuffs, the way it rubbed
	pitted: 0, pitted_color: '#6b3d1c', pitted_mm: 18, // spacing of the clusters of pits
	ringed: 0, ringed_color: '#7d5f3a', ringed_mm: 65, // width of a glass foot
	glazed: 0, glazed_mm: 3, // thickness of the ice at its thickest
};

const KEYS = [ 'dusty', 'muddy', 'burnt', 'rusty', 'frosted', 'bloody', 'sweaty', 'greasy', 'verdigris', 'salty', 'limy', 'sooty', 'streaked', 'fingerprinted', 'scratched', 'pitted', 'ringed', 'glazed' ];
const COLORS = { dusty_color: 'dustColor', muddy_color: 'mudColor', rusty_color: 'rustColor', frosted_color: 'frostColor', bloody_color: 'bloodColor', greasy_color: 'greaseColor',
	verdigris_color: 'verdigrisColor', salty_color: 'saltColor', limy_color: 'limeColor', sooty_color: 'sootColor', streaked_color: 'grimeColor', pitted_color: 'pitColor', ringed_color: 'ringColor' };
const SIZES = { dusty_um: [ 'dustM', 1e-6 ], muddy_mm: [ 'mudM', 1e-3 ], burnt_mm: [ 'burntM', 1e-3 ], rusty_mm: [ 'rustM', 1e-3 ],
	frosted_um: [ 'frostM', 1e-6 ], bloody_mm: [ 'bloodM', 1e-3 ], sweaty_mm: [ 'sweatM', 1e-3 ], greasy_mm: [ 'greaseM', 1e-3 ],
	verdigris_mm: [ 'verdigrisM', 1e-3 ], salty_um: [ 'saltM', 1e-6 ], limy_mm: [ 'limeM', 1e-3 ], sooty_mm: [ 'sootM', 1e-3 ], streaked_mm: [ 'streakM', 1e-3 ], fingerprinted_mm: [ 'printM', 1e-3 ],
	scratched_mm: [ 'scratchM', 1e-3 ], pitted_mm: [ 'pitM', 1e-3 ], ringed_mm: [ 'ringM', 1e-3 ], glazed_mm: [ 'glazeM', 1e-3 ] };

// True when a state is on at build time (its amount uniform above 0). A
// family reads it to choose a build, as woven does around its weave gate.
export const anyState = ( s ) => KEYS.some( ( k ) => s[ k ]?.value > 0 );

export function createStatesUniforms() {

	const s = { seed: uniform( 1 ), bloodAge: uniform( 0.3 ), scratchAngle: uniform( 0.35 ) };
	for ( const k of KEYS ) s[ k ] = uniform( 0 );
	for ( const k in COLORS ) s[ COLORS[ k ] ] = uniform( new Color() );
	for ( const k in SIZES ) s[ SIZES[ k ][ 0 ] ] = uniform( 1e-3 );
	return s;

}

export function applyStatesPreset( s, p ) {

	s.seed.value = p.seed ?? 1;
	s.bloodAge.value = p.bloody_age ?? 0.3;
	s.scratchAngle.value = ( p.scratched_deg ?? STATES_DEFAULTS.scratched_deg ) * Math.PI / 180;
	for ( const k of KEYS ) s[ k ].value = p[ k ] ?? 0;
	for ( const k in COLORS ) s[ COLORS[ k ] ].value.set( p[ k ] ?? STATES_DEFAULTS[ k ] );
	for ( const k in SIZES ) s[ SIZES[ k ][ 0 ] ].value = ( p[ k ] ?? STATES_DEFAULTS[ k ] ) * SIZES[ k ][ 1 ];

}

const BUILDERS = { dusty: buildDust, muddy: buildMud, burnt: buildBurnt, rusty: buildRustState, frosted: buildFrost, bloody: buildBlood, sweaty: buildSweat, greasy: buildGrease,
	verdigris: buildVerdigris, salty: buildSalt, limy: buildLime, sooty: buildSoot, streaked: buildStreaked, fingerprinted: buildPrints,
	scratched: buildScratched, pitted: buildPitted, ringed: buildRinged, glazed: buildGlazed };

// Lays one covering layer L over the nodes:
//   cov    0..1, where the layer hides the matter
//   color, rough   what the layer shows there (color may be left out
//          when the state already wrote nodes.colorNode itself)
//   slope  its own relief (dh/du, dh/dv, already weighted by cov)
//   hide   how much of the matter's relief the layer buries (0..1)
//   sheen  how much fibre sheen survives under it (default 0)
// A layer kills metalness and the clear coat where it lies.
export function lay( nodes, ctx, L ) {

	const c = L.cov;
	if ( L.color ) nodes.colorNode = mix( nodes.colorNode, L.color, c );
	nodes.roughnessNode = mix( nodes.roughnessNode, L.rough, c );
	if ( nodes.metalnessNode ) nodes.metalnessNode = nodes.metalnessNode.mul( c.oneMinus() );
	if ( nodes.clearcoatNode ) nodes.clearcoatNode = nodes.clearcoatNode.mul( c.oneMinus() );
	if ( nodes.sheenNode ) nodes.sheenNode = nodes.sheenNode.mul( mix( float( 1 ), float( L.sheen ?? 0 ), c ) );
	bend( nodes, ctx, L.slope, c.mul( L.hide ?? 0 ) );
	return nodes;

}

// Adds a slope to the current normal; `hide` first pulls it toward the
// flat normal (a layer that buries the relief beneath).
export function bend( nodes, ctx, slope, hide = float( 0 ) ) {

	const n = mix( nodes.normalNode, ctx.flatNormal, hide ).normalize();
	nodes.normalNode = perturbNormal( n, slope, tangentView, bitangentView );
	return nodes;

}

// World down in surface coordinates: runs and drips follow it. Its length
// is the sine of the slope: 0 on a face turned up, 1 on a wall.
// With tangents it is worked out per vertex from the mesh's own frame (and
// follows a skinned mesh). three's tangentWorld and bitangentWorld are not
// used: read from a state they follow the camera, not the world (a floor
// seen from above got the streaks of a wall). Without tangents it comes
// from screen derivatives: how world height changes along the surface
// coordinates. So it is taken here, outside any gate.
const worldDown = ( p ) => Fn( ( builder ) => {

	if ( builder.geometry.hasAttribute( 'tangent' ) ) {

		const t = modelWorldMatrix.mul( vec4( tangentLocal, 0 ) ).xyz.normalize();
		const n = modelWorldMatrix.mul( vec4( normalLocal, 0 ) ).xyz.normalize();
		// y of the bitangent n x t, with the handedness of the uv map.
		const by = n.z.mul( t.x ).sub( n.x.mul( t.z ) ).mul( tangentGeometry.w );
		return vec2( t.y, by ).negate().toVarying( 'v_ixDown' );

	}

	const px = dFdx( p ), py = dFdy( p ), yx = dFdx( positionWorld.y ), yy = dFdy( positionWorld.y );
	const det = px.x.mul( py.y ).sub( px.y.mul( py.x ) );
	const inv = det.sign().div( det.abs().max( 1e-20 ) );
	return vec2( yx.mul( py.y ).sub( yy.mul( px.y ) ), yy.mul( px.x ).sub( yx.mul( py.x ) ) ).mul( inv ).negate();

} )();

// nodes: the family's nodes after applySurface. cavity: 0 on the tops,
// 1 in the grooves. coords, fp: the family's surface meters and footprint.
export function applyStates( nodes, s, { cavity, flatNormal, coords, fp } ) {

	const down = worldDown( coords ).toVar();
	const ctx = { p: coords, fp, cavity: cavity ?? float( 0 ), flatNormal, down, s };
	// The rain is worked out first: the dust is washed by it too.
	if ( s.streaked.value > 0 ) ctx.rain = rainTracks( ctx );
	for ( const k of KEYS ) if ( s[ k ].value > 0 ) BUILDERS[ k ]( nodes, ctx );
	return nodes;

}
