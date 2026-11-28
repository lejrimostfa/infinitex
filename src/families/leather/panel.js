// The frame of a tooled leather panel: a square of panel_mm with round
// corners, repeated over the surface. Tooling and seam follow its edge.
//   l      position in the panel, metres from its centre
//   dIn    distance to the edge, metres, growing inward
//   n      unit normal of the edge, pointing inward
//   t      unit tangent, the way a seam runs around the panel
//   along( rr )  metres along a line that keeps its distance to the edge
//          and turns the corners with radius rr; quarter( rr ) is its
//          length from the middle of one side to the middle of the next
// The line is folded on both axes, so `along` grows from the middle of a
// side toward the middle of the next one in every quarter. `turn` is +1
// where that is the way of `t`, -1 where it is the other way.
// No derivative here: it may be called inside a gate.

import { vec2, fract, step, atan } from 'three/tsl';
import { pick } from '../../core/lod.js';

export function panelFrame( p, P ) {

	const R = P.mul( 0.1 ); // corner radius
	const l = fract( p.div( P ) ).sub( 0.5 ).mul( P ).toVar();
	const a = l.abs(), sg = step( 0, l ).mul( 2 ).sub( 1 );
	const h2 = P.mul( 0.5 ).sub( R );
	const qv = a.sub( h2 ).toVar(), qm = qv.max( 0 );
	const out = qm.length();
	const dIn = out.add( qv.x.max( qv.y ).min( 0 ) ).sub( R ).negate().toVar();
	const right = step( qv.y, qv.x ); // nearer the side than the top
	const nOut = pick( step( 0, qv.x.max( qv.y ) ), qm.div( out.max( 1e-7 ) ), vec2( right, right.oneMinus() ) );
	const n = nOut.mul( sg ).negate().toVar();
	const turn = sg.x.mul( sg.y );
	const corner = step( 0, qv.x ).mul( step( 0, qv.y ) );
	const quarter = ( rr ) => h2.mul( 2 ).add( rr.mul( 1.5708 ) );
	const along = ( rr ) => pick( corner, h2.add( rr.mul( atan( qm.y, qm.x.max( 1e-7 ) ) ) ),
		pick( right, a.y.min( h2 ), h2.add( rr.mul( 1.5708 ) ).add( h2.sub( a.x.min( h2 ) ) ) ) );
	return { l, dIn, n, t: vec2( n.y, n.x.negate() ), turn, R, h2, along, quarter };

}
