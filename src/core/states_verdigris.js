// Verdigris state (core/states.js): what a copper or bronze fitting leaves
// on the matter around it. verdigris_mm: spacing of the sources (45 mm).
// Rain dissolves the green copper salts of the fitting and carries them
// down; they dry in the pores of the wall below.
//   L0  the sources (a nail head, a rivet, 2 to 6 mm), a green run-off
//       under each one, 4 to 9 cm long, widening and fading as it goes;
//       on a face turned up the water pools instead: a pale halo around
//       the source, closed by a drying line
//   L1  the run-off dried from its edges: a deeper line along each side,
//       fine rivulets inside; the stain sinks into the grooves
//   L2  the crust at the source: round lumps of 0.3 mm (the salts grow
//       in grape-like clusters), brown copper oxide at the heart, pale
//       powder of 25 um on top
// The stain is a dye in the matter: it tints, it does not cover. Only the
// crust is a layer (lay): matt, and no metal shows through it.

import { vec2, vec3, float, mix, smoothstep, step } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { valueNoise } from './hash.js';
import { grains, fbm } from '../families/ground/grains.js';
import { blobs, over, hero } from './states_shape.js';
import { streaks } from './states_flow.js';
import { lay } from './states.js';

// Mean share of the gaps between the lumps (measured: the lumps cover
// 0.71 of their cells): the far crust keeps it.
const PIT = 0.29;

export function buildVerdigris( nodes, ctx ) {

	const { p, fp, s, down, cavity } = ctx;
	const g = s.verdigrisM, share = s.verdigris.mul( 0.7 ), vc = s.verdigrisColor;
	const B = over( blobs( p, fp, g, share, 6.4, { rMin: 0.035, rMax: 0.1, wobble: 0.5 } ), hero( p, fp, vec2( 0.1665, 0.1445 ), 0.0035, [ 0.4, 0.6, 0.5 ], 0.5 ) );
	const cov = B.cov.toVar(), rho = B.rho.toVar();
	const run = streaks( p, g, share, 6.4, down, { len: [ 1.0, 2.0 ], width: [ 0.04, 0.12 ], striae: 0.5, fp, neck: 0.3, wander: 0.25 } ).mul( cov.oneMinus() ).toVar();
	const steep = smoothstep( 0.15, 0.6, down.length() );
	// The pool on a face turned up: out to 3.5 R, ragged, with its drying
	// line just inside the edge. On a wall the water left, a thin ring stays.
	const reach = mix( float( 3.5 ), float( 0.9 ), steep );
	const out = B.sd.negate().div( B.R.mul( reach ) ).add( fbm( p.div( g.mul( 0.08 ) ).add( 2.6 ), 2 ).sub( 0.5 ).mul( 0.5 ) ).toVar();
	const pool = smoothstep( 1.0, 0.75, out ).mul( step( 0, B.sd.negate() ) ).mul( mix( float( 1 ), float( 0.4 ), steep ) ).toVar();
	const tide = smoothstep( 0.6, 0.85, out ).mul( pool );
	// The run-off dried from its edges: the band where it is weak.
	const rim = smoothstep( 0.04, 0.18, run ).mul( smoothstep( 0.5, 0.22, run ) );
	const rivulets = valueNoise( p.div( vec2( 2.5e-4, 2.5e-4 ) ).add( 9.1 ) ).sub( 0.5 ).mul( fadeIn( float( 5e-4 ), fp, 2.0, 6.0 ) );
	const k = run.mul( 0.9 ).add( rim.mul( 0.35 ) ).max( pool.mul( 0.4 ).add( tide.mul( 0.35 ) ) )
		.mul( cavity.mul( 0.5 ).add( 0.85 ) ).mul( rivulets.mul( 0.5 ).add( 1 ) ).clamp( 0, 1 ).toVar();
	// A dye: pale where it is thin, the full green where it is deep.
	const dye = mix( nodes.colorNode.mul( vc.mul( 0.9 ).add( 0.45 ) ), nodes.colorNode.mul( 0.25 ).add( vc.mul( 0.7 ) ), k );
	nodes.colorNode = mix( nodes.colorNode, dye, k.mul( 1.6 ).min( 1 ) );
	nodes.roughnessNode = mix( nodes.roughnessNode, float( 0.75 ), k.mul( 0.6 ) );
	if ( nodes.clearcoatNode ) nodes.clearcoatNode = nodes.clearcoatNode.mul( k.mul( 0.8 ).oneMinus() );

	// The crust, gated on its cover and on the fade of its lumps.
	const C = gate( cov.greaterThan( 0 ).and( fadeOn( float( 3e-4 ), fp, 1.5 ) ), { tone: 0.5, pit: PIT, slope: [ 0, 0 ] }, () => {

		const wL = fadeIn( float( 3e-4 ), fp, 1.5, 4.0 ), wP = fadeIn( float( 2.5e-5 ), fp, 2.0, 6.0 );
		const L = grains( p, float( 3e-4 ), fp, 4.7, { gap: 0.03, radius: 0.7, round: 0.8, crown: 0.6, elong: 0, sizeVar: 0.3 } );
		const P = grains( p, float( 2.5e-5 ), fp, 8.9, { gap: 0.12, radius: 0.42, round: 0.4, crown: 0.5 } );
		// Zero-mean tones, so the far crust keeps its colour.
		const tone = L.id.y.sub( 0.5 ).mul( 0.6 ).mul( wL ).add( P.id.x.sub( 0.5 ).mul( 0.5 ).mul( wP ) ).add( 0.5 );
		return { tone, pit: mix( float( PIT ), L.body.oneMinus(), wL ), slope: L.grad.mul( wL ).mul( 0.28 ).add( P.grad.mul( P.body ).mul( wP ).mul( 0.25 ) ) };

	}, [ p, fp, cov ] );
	// Brown oxide at the heart, green around it, pale powder on the tops.
	const deep = vc.mul( vec3( 0.45, 0.6, 0.6 ) ), pale = vc.mul( 0.5 ).add( vec3( 0.42, 0.5, 0.47 ) );
	let col = mix( deep, pale, C.tone );
	col = mix( col, vec3( 0.2, 0.11, 0.06 ), smoothstep( 0.45, 0.1, rho ).mul( 0.8 ) );
	col = col.mul( float( 1 ).sub( C.pit.mul( 0.4 ) ) );
	// The crust swells: a rounded shoulder at its edge.
	const slope = C.slope.add( B.rad.mul( smoothstep( 0.6, 1.0, rho ) ).mul( 0.35 ) ).mul( cov );
	return lay( nodes, ctx, { cov, color: col, rough: float( 0.93 ), slope, hide: float( 0.85 ) } );

}
