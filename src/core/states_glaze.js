// Glazed state (core/states.js): verglas, the clear ice that freezing rain
// leaves on everything. glazed_mm: thickness of the coat at its thickest.
//   L0  a glassy coat: the matter seen through clear ice, darker and
//       more saturated as when wet, its small relief drowned; the coat
//       swells in lumps a few cm wide. On a wall the water ran before it
//       froze: thicker ridges down the face, a bead at the foot of each
//   L1  frozen drops on the coat (2 to 6 mm), little lenses
//   L2  air in the ice: specks of bubbles (0.1 to 0.3 mm), white and
//       sharp, more of them where the coat is thick
// The surface of the ice is a mirror: roughness 0.04 and a clear coat.

import { vec2, vec3, float, mix, smoothstep } from 'three/tsl';
import { fadeIn } from './lod.js';
import { valueNoise, wrapCoord } from './hash.js';
import { fbm } from '../families/ground/grains.js';
import { blobs, dome, lens } from './states_shape.js';
import { flowFrame, runs } from './states_flow.js';
import { soak } from './states_stain.js';
import { lay, bend } from './states.js';

export function buildGlazed( nodes, ctx ) {

	const { p, fp, s, down } = ctx;
	const T = s.glazeM, amt = s.glazed;
	const F = flowFrame( down );
	// Coat thickness: lumps, more on tops (cavity 0), ridges down a wall.
	const lump = fbm( p.div( 0.04 ).add( s.seed.mul( 2.1 ) ), 3 ).mul( 0.6 ).add( 0.4 );
	const R = runs( p, fp, F, T.mul( 4 ), T.mul( 40 ), amt.mul( 0.6 ), 7.3, { width: [ 0.25, 0.5 ], soft: 0.5, meander: 0.4, power: 0.6, flare: 0.4 } );
	const thick = lump.mul( mix( float( 1 ), float( 0.5 ), F.steep ) ).add( R.k.mul( F.steep ).mul( 0.9 ) ).mul( amt.min( 1 ) ).min( 1 ).toVar();
	const cov = smoothstep( 0.05, 0.25, thick ).mul( amt.min( 1 ) ).toVar();
	// The matter under clear ice: wet look, a touch of blue with depth.
	const under = soak( nodes.colorNode, float( 1 ), 0.72, 1.25 ).mul( mix( vec3( 1 ), vec3( 0.9, 0.97, 1.05 ), thick ) );
	// Bubbles: white specks, full while their cell is over 1.2 px, gone
	// under 0.4 px. The threshold is not anti-aliased, so they stop a bit
	// earlier than an AA speck would. Far, their mean takes over.
	const bq = wrapCoord( p.div( 2.2e-4 ) ).add( 3.7 );
	const wB = fadeIn( float( 2.2e-4 ), fp, 0.4, 1.2 ).toVar();
	const bub = smoothstep( 0.93, 0.97, valueNoise( bq ) ).mul( thick ).mul( wB );
	const meanBub = thick.mul( 0.01 ).mul( wB.oneMinus() );
	const color = mix( under, vec3( 0.9, 0.93, 0.95 ), bub.add( meanBub ).min( 1 ) );
	// The coat surface: smooth swells; its normal ignores the matter's.
	const slope = vec2( fbm( p.div( 0.012 ).add( 1.1 ), 2 ), fbm( p.div( 0.012 ).add( 7.7 ), 2 ) ).sub( 0.5 ).mul( 0.06 ).mul( cov );
	lay( nodes, ctx, { cov, color, rough: float( 0.04 ), slope, hide: 0.85, sheen: 0 } );
	nodes.clearcoatNode = ( nodes.clearcoatNode ?? float( 0 ) ).max( cov );
	nodes.clearcoatRoughnessNode = mix( nodes.clearcoatRoughnessNode ?? float( 0.1 ), float( 0.02 ), cov );

	// Frozen drops on top: lenses.
	const D = blobs( p, fp, T.mul( 3 ), amt.mul( 0.45 ).mul( cov ), 4.4, { rMin: 0.12, rMax: 0.3, wobble: 0.08, jitter: 0.8 } );
	// A drop is a low lens on a mirror: its rim would sparkle a pixel wide,
	// so it comes in late (8 pixels across) and stays flat (k 0.25).
	const dl = D.cov.mul( fadeIn( D.R.mul( 2 ), fp, 4.0, 10.0 ) );
	nodes.colorNode = mix( nodes.colorNode, nodes.colorNode.mul( lens( D, down, fp, 0.8 ) ), dl );
	bend( nodes, ctx, dome( D, fp, 0.25 ).mul( fadeIn( D.R.mul( 2 ), fp, 4.0, 10.0 ) ) );
	return nodes;

}
