// Retroreflective sheeting: road signs, the bands of a work jacket. Under
// a clear film, an array of cube corners: three mirrors at right angles
// send any ray back where it came from, so the sheet blazes for whoever
// holds the lamp and is dull for everyone else.
//   L0 seal    the film is welded to its backing along a diamond grid
//              (size_mm): the welds are dead lines, no prisms under them
//   L1 prisms  triangles of feature_mm, each one cube corner. Its three
//              faces meet at the middle: three kites, three lines to the
//              corners, each face a slightly different return
//   L2 flaws   a prism in ten returns less (a dent, a bubble)
// A game has no lamp at the eye, so the return is assumed (glow): full
// when the sheet is seen within 25 degrees of its normal, gone at 55.
// color = the film. Prisms under a pixel hand over their mean return.

import { vec2, float, floor, fract, step, smoothstep, mix, min, max } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash1, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';
import { viewTangent } from '../../core/optics.js';

// Mean return of a field of prisms: faces, lines and flaws together.
const MEAN = 0.72;

export function buildRetro( p, fp, u ) {

	const C = u.sizeM, T = u.featureM;
	// Welds: a square grid turned 45 degrees.
	const d1 = p.x.add( p.y ).mul( 0.7071 ), d2 = p.x.sub( p.y ).mul( 0.7071 );
	const cell = ( x ) => fract( x.div( C ) ).sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( C ); // distance to the nearest line
	const weld = thin( min( cell( d1 ), cell( d2 ) ), C.mul( 0.035 ), fp ).mul( fadeIn( C, fp, 1.5, 4.0 ) ).add( fadeIn( C, fp, 1.5, 4.0 ).oneMinus().mul( 0.14 ) ).toVar();

	// Cube corners on a triangular lattice.
	const wT = fadeIn( T, fp, 2.0, 5.0 ).toVar();
	const q = vec2( p.x.sub( p.y.mul( 0.57735 ) ), p.y.mul( 1.1547 ) ).div( T ).toVar();
	const P = gate( fadeOn( T, fp, 2.0 ), { face: MEAN, line: 0, flaw: 0 }, () => {

		const f = fract( q ), up = step( 1, f.x.add( f.y ) );
		// Barycentric coordinates in the triangle the pixel is in.
		const a = mix( f.x, float( 1 ).sub( f.x ), up ), b = mix( f.y, float( 1 ).sub( f.y ), up ), c = float( 1 ).sub( a ).sub( b );
		const lo = min( a, min( b, c ) ), hi = max( a, max( b, c ) ), mid = a.add( b ).add( c ).sub( lo ).sub( hi );
		// The face under the pixel is the one nearest its edge of the triangle.
		const face = step( a, lo ).mul( 0.78 ).add( step( b, lo ).mul( step( lo, a.sub( 1e-5 ) ) ).mul( 0.9 ) ).max( step( c, lo ).mul( 1.0 ) ).max( 0.78 );
		const line = thin( mid.sub( lo ).mul( T ).mul( 0.5 ), T.mul( 0.02 ), fp ).max( thin( lo.mul( T ).mul( 0.866 ), T.mul( 0.02 ), fp ) );
		return { face, line, flaw: step( 0.9, hash1( wrapCoord( floor( q ) ).add( up.mul( 0.5 ) ) ) ) };

	}, [ fp, q ] );
	const ret = mix( float( MEAN ), P.face.mul( P.line.mul( 0.8 ).oneMinus() ).mul( P.flaw.mul( 0.7 ).oneMinus() ), wT ).mul( weld.oneMinus() );
	// The return falls with the angle of entrance.
	const cone = smoothstep( 0.57, 0.9, viewTangent().z );
	const tone = valueNoise( wrapCoord( p.div( C.mul( 2.3 ) ) ).add( 4.4 ) ).mul( 0.1 ).add( 0.95 );
	const color = u.color.mul( mix( float( 0.55 ), float( 0.4 ), weld ) ).mul( tone );
	return {
		color, emissive: u.color.mul( ret ).mul( cone ).mul( u.glow ).mul( 0.9 ),
		slope: vec2( 0 ), rough: mix( float( 0.5 ), float( 0.7 ), weld ), s2: float( 0 ), cavity: weld.mul( 0.3 ),
		coat: u.coat.mul( weld.mul( 0.5 ).oneMinus() ), coatRough: float( 0.08 ),
	};

}
