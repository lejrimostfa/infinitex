// Tooled leather: the decoration a saddler presses into damp vegetable
// tanned leather. tooling: its depth, 0 to 1 (0.35 mm at 1: the leather
// springs back from a deeper strike).
// From the edge of the panel (panel.js) inward:
//   6.5 mm  a creased line: the edge creaser leaves a round groove 1.1 mm
//           wide, dark and glossy
//   8.6 mm  a cut of the swivel knife (a V slit 0.25 mm wide), then a
//           bevel: the beveller crushes the inner side of the cut over
//           2.4 mm, deep at the cut, rising back to the surface
//   12 mm   the basket weave: one stamp of basket_mm by 0.42 basket_mm,
//           struck in rows, each row half a stamp along. A stamp leaves a
//           strand that is proud in its middle and dives at both ends,
//           with five fine ribs along it
// Pressed leather is compressed: its grain is ironed flat, it turns darker
// (burnished) and glossier. `press` says how much, 0 to 1; shader.js uses it
// to flatten the grain, darken the coat and lower the roughness.
// Under 2 pixels per stamp the weave hands over its means: a press of 0.6
// and its slope variance to the roughness.
// No derivative here: it runs inside a gate.

import { vec2, float, floor, fract, mod, cos, sin, smoothstep, step, mix } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { thin } from '../../core/states_shape.js';
import { panelFrame } from './panel.js';

const ANG = 0.62, CA = Math.cos( ANG ), SA = Math.sin( ANG );
const PRESS_MEAN = 0.625; // 1 - mean( A B ), A = cos^2, B = 1 - |t|^3
const S2_WEAVE = 0.5; // mean squared slope of a stamp, per ( depth / stamp width )^2

export function tooling( p, fp, u ) {

	const F = panelFrame( p, u.panelM );
	const H = u.tooling.mul( 3.5e-4 );
	const d = F.dIn;

	// Basket weave, in its own frame turned by ANG.
	const L = u.basketM, W = L.mul( 0.42 );
	const da = vec2( CA, SA ), db = vec2( - SA, CA );
	const yb = p.dot( db ).div( W );
	const x = fract( p.dot( da ).div( L ).add( mod( floor( yb ), 2 ).mul( 0.5 ) ) ).sub( 0.5 ).mul( 6.2832 );
	const t = fract( yb ).mul( 2 ).sub( 1 ), t2 = t.mul( t );
	const A = cos( x ).mul( 0.5 ).add( 0.5 ), B = float( 1 ).sub( t2.mul( t.abs() ) );
	const wW = fadeIn( W, fp, 2.0, 6.0 ), wR = fadeIn( W.mul( 0.2 ), fp, 2.0, 6.0 );
	const field = smoothstep( 0.011, 0.0125, d );
	// Height H ( A B - 1 ): 0 on the crown, -H in the dives and between rows.
	const ribs = sin( t.mul( 15.708 ) ).mul( H.mul( 0.06 ) ).mul( 15.708 * 2 ).div( W ).mul( A ).mul( wR );
	const sWeave = da.mul( sin( x ).mul( - 3.1416 ).div( L ).mul( B ) )
		.add( db.mul( t.mul( t.abs() ).mul( - 6 ).div( W ).mul( A ).add( ribs.div( H.max( 1e-9 ) ) ) ) ).mul( H ).mul( wW ).mul( field );
	const pWeave = mix( float( PRESS_MEAN ), A.mul( B ).oneMinus(), wW ).mul( field );

	// The creased line.
	const rC = float( 5.5e-4 ), xC = d.sub( 6.5e-3 );
	const inC = step( xC.abs(), rC ), wC = fadeIn( rC.mul( 2 ), fp, 2.0, 6.0 );
	const sCrease = F.n.mul( xC.mul( H.mul( 1.6 ) ).div( rC.mul( rC ) ) ).mul( inC ).mul( wC );
	const crease = thin( xC, rC, fp );
	// The cut and its bevel.
	const cK = float( 1.2e-4 ), xK = d.sub( 8.6e-3 ), Wb = float( 2.4e-3 );
	const cut = thin( xK, cK, fp );
	const f = float( 1 ).sub( xK.div( Wb ) ).clamp( 0, 1 ).mul( step( 0, xK ) );
	const sBevel = F.n.mul( f.mul( H.mul( 1.8 ) ).div( Wb ) ).mul( fadeIn( Wb, fp, 2.0, 6.0 ) );

	return {
		slope: sWeave.add( sCrease ).add( sBevel ),
		press: pWeave.max( crease.mul( 0.9 ) ).max( f.mul( 0.85 ) ).mul( u.tooling.min( 1 ) ),
		dark: cut.max( crease.mul( 0.35 ) ).mul( u.tooling.min( 1 ) ),
		s2: wW.oneMinus().mul( field ).mul( S2_WEAVE ).mul( H.div( W ).mul( H.div( W ) ) ),
	};

}
