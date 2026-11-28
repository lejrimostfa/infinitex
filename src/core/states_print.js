// Fingerprinted state (core/states.js): the marks fingers leave, a film of
// sebum and sweat printed by the ridges of the skin. fingerprinted_mm:
// spacing of the prints (about 55 mm).
//   L0  each print is an oval of 12 by 18 mm, pressed harder in the
//       middle, patchy; far away only its gloss differs from the matter
//   L1  the ridges, 0.45 mm apart. They turn around a core: a point (a
//       whorl) or a line that runs out of the print (a loop), and they
//       waver a little
//   L2  the film is not continuous: beads of 35 um strung along each ridge
// A print hardly changes the colour. It changes the gloss: matt on a
// mirror, shiny on a matt matter. That is why it shows best at a grazing
// light.

import { vec2, float, mix, smoothstep, step, cos, sin, clamp } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { valueNoise } from './hash.js';
import { grains } from '../families/ground/grains.js';
import { blobs, over, hero } from './states_shape.js';
import { soak } from './states_stain.js';
import { bend } from './states.js';

const RIDGE = 4.5e-4, BEAD = 0.71;

export function buildPrints( nodes, ctx ) {

	const { p, fp, s } = ctx;
	const g = s.printM;
	const A = blobs( p, fp, g, s.fingerprinted.mul( 0.8 ), 3.6, { rMin: 0.1, rMax: 0.15, wobble: 0.1, elong: 0.6 } );
	A.v = A.v.mul( g ).div( A.R ); // in radii, as hero's
	const B = over( A, hero( p, fp, vec2( 0.169, 0.146 ), 0.0085, [ 0.6, 0.2, 0.7 ], 0.1 ) );
	// The print's own frame, along its long axis.
	const a = B.id.y.mul( 6.2832 );
	const q = vec2( B.v.dot( vec2( cos( a ), sin( a ) ) ), B.v.dot( vec2( sin( a ).negate(), cos( a ) ) ) ).toVar();
	// Distance to the core: a point for a whorl, a line that leaves the
	// print for a loop. The ridges are its level lines.
	const pa = q.sub( vec2( 0.1, 0.05 ) ), ba = vec2( - 1.5, mix( float( - 0.5 ), float( 0.5 ), step( 0.5, B.id.z ) ) ).mul( step( 0.35, B.id.x ) );
	const f = pa.sub( ba.mul( clamp( pa.dot( ba ).div( ba.dot( ba ).max( 1e-4 ) ), 0, 1 ) ) ).length()
		.add( valueNoise( q.mul( 2.2 ).add( B.id.xz.mul( 31 ) ) ).sub( 0.5 ).mul( 0.14 ) );
	const period = float( RIDGE ).mul( B.id.z.mul( 0.25 ).add( 0.9 ) );
	const wR = fadeIn( float( RIDGE ), fp, 2.0, 6.0 );
	// Half the print is ridge: under 2 pixels per ridge the film is its mean.
	const ridge = smoothstep( - 0.25, 0.25, cos( f.mul( B.R ).div( period ).mul( 6.2832 ) ) ).sub( 0.5 ).mul( wR ).add( 0.5 );
	// Pressed harder in the middle, and not everywhere.
	const press = smoothstep( 1.0, 0.5, B.rho ).mul( valueNoise( q.mul( 3.1 ).add( 7.7 ) ).mul( 0.5 ).add( 0.6 ) ).min( 1 );
	const film = B.cov.mul( press ).mul( ridge ).mul( s.fingerprinted.min( 1 ) ).toVar();

	// L2 beads along the ridges. They cover 0.71 of their cells (measured):
	// far, the film is that share of itself, so its mean does not move when
	// the beads come into view.
	const wB = fadeIn( float( 3.5e-5 ), fp, 1.5, 4.0 ).toVar();
	const X = gate( fadeOn( float( 3.5e-5 ), fp, 1.5 ).and( film.greaterThan( 0.01 ) ), { bead: BEAD, slope: [ 0, 0 ] }, () => {

		const G = grains( p, float( 3.5e-5 ), fp, 6.3, { gap: 0.03, radius: 0.7, round: 0.5, crown: 0.6, elong: 0, sizeVar: 0.3 } );
		return { bead: mix( float( BEAD ), G.body, wB ), slope: G.grad.mul( G.body ).mul( wB ).mul( film ).mul( 0.2 ) };

	}, [ p, fp, film, wB ] );
	const k = film.mul( X.bead ).toVar();

	nodes.colorNode = soak( nodes.colorNode, k.mul( 0.4 ), 0.8, 1.1 ).add( k.mul( 0.015 ) );
	// Film and bare matter are two lobes. Unresolved, one roughness stands
	// for both: mixed in alpha squared (r^4), as slope variances add.
	const blend = ( r ) => mix( r.pow( 4 ), float( 0.42 ** 4 ), k ).pow( 0.25 );
	nodes.roughnessNode = blend( nodes.roughnessNode );
	if ( nodes.clearcoatRoughnessNode ) nodes.clearcoatRoughnessNode = blend( nodes.clearcoatRoughnessNode );
	if ( nodes.sheenNode ) nodes.sheenNode = nodes.sheenNode.mul( float( 1 ).sub( k.mul( 0.6 ) ) );
	return bend( nodes, ctx, X.slope );

}
