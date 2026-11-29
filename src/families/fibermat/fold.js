// Folds in a sheet (fibermat): a letter or a map folded and opened again.
// folds: how marked they are, fold_mm: the panel size (folds every
// fold_mm along both axes, 0 = none). Each fold is a crease:
//   valley or mountain (alternate along a row, as a map is folded)
//   the sheet bends over 4 mm each side: a soft slope toward the crease
//   at the crease itself the fibres are crushed: a thin line, paler where
//   the coating cracked on a mountain fold, darker in a valley (dirt)
// A crease line thinner than a pixel keeps its light (thin); creases
// closer than two pixels leave only a little slope spread.

import { vec2, float, fract, floor, step, smoothstep, mix } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash1 } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';

export function folds( p, fp, u ) {

	const P = u.foldM.max( 1e-5 ), on = step( 1e-5, u.foldM ).mul( u.folds );
	const axis = ( t, salt ) => {

		const k = t.div( P ), i = floor( k.add( 0.5 ) );
		const d = k.sub( i ).mul( P ); // signed distance to the nearest crease, meters
		const sign = step( 0.5, hash1( vec2( i, salt ) ) ).mul( 2 ).sub( 1 ); // mountain +1, valley -1
		const bend = smoothstep( 4e-3, 0.0, d.abs() ); // the sheet bends toward it
		// A regular line under a pixel beats against the pixels: it comes in
		// once it is a pixel wide (its share of the sheet is negligible).
		return { d, sign, bend, line: thin( d, float( 1e-4 ), fp ).mul( fadeIn( float( 2e-4 ), fp, 1.0, 3.0 ) ) };

	};
	const X = axis( p.x, 3.1 ), Y = axis( p.y, 7.7 );
	const wF = fadeIn( P, fp, 2.0, 5.0 ), wB = fadeIn( float( 8e-3 ), fp, 2.0, 5.0 );
	// Slope toward a valley (down into it), away from a mountain.
	// The slope flips sign at the crease: within a pixel of it, it is the
	// mean of both sides, zero.
	const aa = ( d ) => smoothstep( 0.0, fp.mul( 1.5 ), d.abs() );
	const sx = X.d.sign().mul( X.sign ).mul( X.bend ).mul( aa( X.d ) ).mul( - 0.22 ), sy = Y.d.sign().mul( Y.sign ).mul( Y.bend ).mul( aa( Y.d ) ).mul( - 0.22 );
	const slope = vec2( sx, sy ).mul( wB ).mul( on );
	const pale = X.line.mul( step( 0, X.sign ) ).max( Y.line.mul( step( 0, Y.sign ) ) );
	const dark = X.line.mul( step( X.sign, 0 ) ).max( Y.line.mul( step( Y.sign, 0 ) ) ).add( X.bend.mul( step( X.sign, 0 ) ).max( Y.bend.mul( step( Y.sign, 0 ) ) ).mul( 0.15 ) );
	// Far: the share of the sheet near a crease (line 0.12 mm in fold_mm).
	const tone = mix( float( 1 ), float( 1 ).add( pale.mul( 0.25 ) ).sub( dark.mul( 0.35 ) ), wF ).mul( on ).add( on.oneMinus() );
	return { slope, tone: mix( float( 1 ), tone, on.min( 1 ) ), s2: wB.oneMinus().mul( 0.0005 ).mul( on ), cavity: dark.mul( on ) };

}
