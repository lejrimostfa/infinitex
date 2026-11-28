// Height of the yarn for the relief march (core/relief.js), in metres
// below the highest yarn top. Without it the yarn is a picture on a flat
// surface: its normals are round, but no leg hides or shadows the one
// under it, so stitches read as flat petals. With it the view ray is
// marched to the real yarn, and a second march toward the key light gives
// the shadow of each piece on its neighbours.
//   top     the tallest piece an uneven knitter can make (stitch.js
//           jitter: radius +9 percent, arch +0.25), plus the pattern lift
//   floor   where no piece covers, 0.3 yarn radius under the lowest lift
//   gain    preset.parallax scales the whole height (0 = flat)
// The yarn normal stays the closed form of stitch.js and cells.js
// (ownNormal) and the hollows keep the stitch AO (ownAO): the far means of
// stats.js still hold. preset.relief_march: 0 turns the march off.
// Not marched: lace (its eyelets are holes onto a flat backing, and its
// warp reads fifteen cells per sample) and fleece (a pile, no yarn).

import { topHeightLean, wobble } from './stitch.js';
import { patternTop } from './patterns.js';

// Highest and lowest lift of a pattern, in stitch widths per unit of
// preset.relief (patterns.js, cable.js, elements.js).
const LIFTS = {
	rib: ( g ) => [ g.lift, - g.lift - 0.025 ],
	garter: ( g ) => [ g.lift, - g.lift - 0.025 ],
	seed: ( g ) => [ g.lift, - g.lift - 0.025 ],
	cable: ( g ) => [ g.lift * 1.95, - 0.025 ], // front strand at a cross, dome on top
	crochet: () => [ 0.03, - 0.04 ],
};

export function knitHeight( u, p ) {

	const jersey = u.stitch === 'jersey';
	if ( ! jersey && ! LIFTS[ u.stitch ] ) return null;
	const irr = u.irregular;
	const [ up, down ] = jersey ? [ 0, 0 ] : LIFTS[ u.stitch ]( u.pattern );
	// Jersey legs: radius R, arch u.arch. Pattern pieces: up to 1.12 R
	// (purl head), arch up to 0.75 (crochet loop).
	const zYarn = jersey
		? u.R.mul( u.arch.add( irr.mul( 0.25 ) ).add( 1 ) ).mul( irr.mul( 0.09 ).add( 1 ) )
		: u.R.mul( 1.12 ).mul( irr.mul( 0.25 ).add( 1.75 ) ).mul( irr.mul( 0.09 ).add( 1 ) );
	const zTop = zYarn.add( u.relief.mul( up ) );
	const floor = u.R.mul( 0.3 ).sub( u.relief.mul( down ) );
	const k = u.stitchW.mul( u.parallax ); // stitch widths to metres, times the gain
	const H = zTop.add( floor ).mul( k );
	// The row wobble changes over seven stitches, the ray travels a fraction
	// of one: taken once at the pixel, and the stitch level draws with it.
	const wob = wobble( u, p ).toVar( 'ix_knit_wob' );
	const top = jersey ? ( q ) => topHeightLean( u, q.div( u.stitchW ).add( wob ) ) : ( q ) => patternTop( u, q, wob );
	const h = ( q ) => top( q ).max( floor.negate() ).sub( zTop ).mul( k );
	// Cost: each sample reads 6 legs (14 to 20 pieces in a pattern) where a
	// flat stitch reads 24, and the GPU pays every step of a loop even when
	// the ray hits early (measured: the time follows the largest counts).
	// So the budget is fixed and short, 9 samples: the pixel, 4 steps, 2
	// bisections and a secant step, 2 toward the light. Measured on jersey
	// full screen: about twice the flat stitch. The march starts when the
	// relief is 3 pixels deep (a stitch about 7 pixels wide).
	return { H, h, wob, steps: 4, shadowSteps: 2, refine: 2, fade: [ 3.0, 8.0 ], secant: true, dither: true, ownNormal: true, ownAO: true, shadow: 0.7 };

}
