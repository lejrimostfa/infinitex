// Two additions to the leaf (leaf.js).
//
// fanVeins  ginkgo venation: veins fan out from the base of each leaf
//           (one per 0.3 m, the base under its middle) and fork as they
//           go: past each doubling of the radius a new vein starts between
//           every two. size_mm: their spacing at the rim
// beads     a lotus leaf: water stands on its waxy bumps as beads (beads:
//           how many), round mirrors with a bright rim and a caustic
// Veins thinner than a pixel keep their light (thin).

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, atan, log2, exp2 } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { thin, blobs, dome, lens } from '../../core/states_shape.js';

export function fanVeins( p, fp, u ) {

	const W = float( 0.3 );
	const c = p.sub( p.div( W ).floor().mul( W ) ).sub( vec2( W.mul( 0.5 ), W.mul( - 0.08 ) ) ); // from the base, below the leaf
	const r = c.length().max( 1e-5 ), th = atan( c.x, c.y ); // 0 straight up
	// Vein count doubles every doubling of r past r0.
	const r0 = float( 0.04 ), lev = floor( log2( r.div( r0 ).max( 1 ) ) );
	const N = exp2( lev ).mul( W.mul( 0.5 ).div( u.sizeM ) ).mul( 0.35 ); // veins across the fan at this radius
	const k = th.div( 3.1416 ).mul( N );
	const d = fract( k.add( 0.5 ) ).sub( 0.5 ).abs().div( N ).mul( 3.1416 ).mul( r );
	// The veins born at this level grow in over the first quarter of it.
	const born = smoothstep( 0.2, 0.3, fract( k.mul( 0.5 ).add( 0.25 ) ).sub( 0.5 ).abs() ); // 1 on the veins of this level
	const grow = smoothstep( 0.0, 0.25, log2( r.div( r0 ).max( 1 ) ).sub( lev ) );
	const w = mix( float( 1 ), grow, born.mul( step( 0.5, lev ) ) );
	return thin( d, float( 1e-4 ), fp ).mul( w ).mul( fadeIn( u.sizeM, fp, 1.5, 4.0 ) );

}

export function beads( p, fp, u, L ) {

	const B = blobs( p, fp, u.sizeM.mul( 1.3 ), u.beads.mul( 0.55 ), 6.6, { rMin: 0.1, rMax: 0.34, wobble: 0.04, jitter: 0.8 } );
	const w = fadeIn( B.R.mul( 2 ), fp, 3.0, 8.0 );
	const cov = B.cov.mul( w ).toVar();
	// The bead sits on a cushion of air: its underside mirrors, so the
	// whole bead is bright and silver, darker in the middle where it
	// shows the leaf through itself.
	const rim = smoothstep( 0.55, 0.95, B.rho );
	const seen = L.color.mul( 0.55 ).mul( lens( B, vec2( 0, - 1 ), fp, 1.0 ) );
	const color = mix( L.color, mix( seen, vec3( 0.82, 0.86, 0.9 ), rim.mul( 0.8 ) ), cov );
	return { ...L, color, slope: mix( L.slope, dome( B, fp, 0.6 ), cov ), rough: mix( L.rough, float( 0.03 ), cov ), cavity: L.cavity.mul( cov.oneMinus() ) };

}
