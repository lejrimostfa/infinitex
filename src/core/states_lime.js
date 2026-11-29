// Limy state (core/states.js): hard water that dried on the matter and
// left its lime. limy_mm: spacing of the dried drops (about 16 mm).
//   L0  each drop left a ring: the water carried its lime to the edge as
//       it dried. Small drops and wide puddles, whose rings cross; fainter
//       rings inside where the edge paused, a thin haze in the middle. On
//       a wall the drops ran: pale trails with a deposit along both edges
//       and a bead of lime where each one stopped
//   L1  the ring is a crust of lumps (0.15 mm), thick in places, broken
//       in others
//   L2  calcite crystals of 18 um, a few facets glint
// Lime is matt and white: it kills the gloss of what it covers.

import { vec2, float, mix, smoothstep, step } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { valueNoise } from './hash.js';
import { grains } from '../families/ground/grains.js';
import { blobs, over, hero, thin, veil } from './states_shape.js';
import { flowFrame, runs } from './states_flow.js';
import { lay } from './states.js';

// The rings of one generation of drops: the edge, two pauses inside, and
// the haze. Returns the deposit 0..1.
export function rings( B, fp ) {

	const wR = B.R.mul( 0.03 ).max( 1.2e-4 );
	const edge = thin( B.sd.sub( wR ), wR, fp );
	const in1 = thin( B.sd.sub( B.R.mul( B.id.y.mul( 0.2 ).add( 0.25 ) ) ), wR.mul( 0.5 ), fp ).mul( 0.3 );
	const in2 = thin( B.sd.sub( B.R.mul( B.id.z.mul( 0.2 ).add( 0.55 ) ) ), wR.mul( 0.4 ), fp ).mul( 0.2 );
	return edge.max( in1 ).max( in2 ).max( B.cov.mul( 0.06 ) );

}

export function buildLime( nodes, ctx ) {

	const { p, fp, s, down } = ctx;
	const g = s.limeM, amt = s.limy;
	const F = flowFrame( down );
	const A = over( blobs( p, fp, g, amt.mul( 0.4 ), 5.2, { rMin: 0.14, rMax: 0.46, wobble: 0.1 } ), hero( p, fp, vec2( 0.1705, 0.1505 ), 0.009, [ 0.5, 0.4, 0.6 ], 0.12 ) );
	const P = blobs( p, fp, g.mul( 3.1 ), amt.mul( 0.3 ), 9.6, { rMin: 0.2, rMax: 0.48, wobble: 0.3 } );
	// Drops do not stay on a wall: fewer rings there, trails instead.
	const still = mix( float( 1 ), float( 0.3 ), F.steep );
	const R = runs( p, fp, F, g.mul( 0.9 ), g.mul( 7 ), amt.mul( 0.5 ), 3.3, { width: [ 0.1, 0.24 ], soft: 0.25, meander: 0.7, power: 0.25, flare: - 0.3 } );
	// A trail: lime along both edges, more of it toward the end, a bead.
	const trail = R.k.mul( smoothstep( 0.5, 0.92, R.side ).mul( 0.8 ).add( 0.12 ) ).mul( R.u.mul( 0.6 ).add( 0.4 ) )
		.max( R.k.mul( smoothstep( 0.8, 0.97, R.u ) ) );
	// The crust is thick in places and broken in others.
	const broken = smoothstep( 0.15, 0.7, valueNoise( p.div( g.mul( 0.13 ) ).add( 6.6 ) ) ).mul( 0.8 ).add( 0.2 );
	const den = rings( A, fp ).max( rings( P, fp ).mul( 0.8 ) ).mul( still ).max( trail ).mul( broken ).mul( amt.min( 1 ) ).clamp( 0, 1 ).toVar();

	const w1 = fadeIn( float( 1.5e-4 ), fp, 1.5, 4.0 ).toVar(), share = den.mul( 1.2 ).min( 1 ).toVar();
	const X = gate( fadeOn( float( 1.5e-4 ), fp, 1.5 ).and( den.greaterThan( 0.01 ) ), { lump: 0, facet: 0, tone: 0, slope: [ 0, 0 ] }, () => {

		const L = grains( p, float( 1.5e-4 ), fp, 2.4, { gap: 0.03, radius: 0.7, round: 0.6, crown: 0.5, elong: 0, sizeVar: 0.3 } );
		const lump = L.body.mul( step( L.id.x, share ) ).mul( w1 ).toVar();
		const C = grains( p, float( 1.8e-5 ), fp, 7.7, { gap: 0.1, radius: 0.44, round: 0.15, crown: 0.0, tilt: 0.4 } );
		const wC = fadeIn( float( 1.8e-5 ), fp, 2.0, 6.0 );
		return {
			lump, facet: C.body.mul( step( 0.7, C.id.z ) ).mul( wC ).mul( lump ),
			tone: L.id.y.sub( 0.5 ).mul( lump ).add( C.id.y.sub( 0.5 ).mul( 0.5 ).mul( wC ).mul( lump ) ),
			slope: L.grad.mul( lump ).mul( 0.3 ).add( C.grad.mul( C.body ).mul( wC ).mul( lump ).mul( 0.3 ) ),
		};

	}, [ p, fp, den, w1, share ] );
	// Far, the crust is a veil of its mean cover; it thins as the lumps
	// (0.71 of their cells, measured) come into view.
	const haze = veil( den.mul( 0.8 ), share.mul( 0.71 ).mul( w1 ) );
	const cov = haze.add( haze.oneMinus().mul( X.lump ) ).min( 1 ).toVar();
	const color = s.limeColor.mul( X.tone.mul( 0.2 ).add( 0.95 ) );
	const rough = mix( float( 0.85 ), float( 0.45 ), X.facet );
	return lay( nodes, ctx, { cov, color, rough, slope: X.slope, hide: float( 0.4 ) } );

}
