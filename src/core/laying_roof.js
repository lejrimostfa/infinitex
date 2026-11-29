// Lapped laying patterns (core/laying.js): pieces that overlap down a
// slope, y pointing up to the ridge. Same frame object as laying_bond.js,
// plus what a lap adds:
//   slope  relief of the lap in the pattern frame (dh/dx, dh/dy)
//   shade  0..1, the shadow the piece above casts under its tail
// Here e is the distance to the gap between two neighbours of one row.
// scales  flat pieces in rows, each row shifted half a piece: slates,
//         shingles; tail 1 rounds the lower edge (fish scale, beaver tail)
// wave    a profile across the slope, in rows: tail 1 is a row of barrel
//         tiles (round covers, sharp valleys), tail 0 a corrugated sheet

import { vec2, float, floor, fract, step, smoothstep, min, sin, cos } from 'three/tsl';
import { pick } from './lod.js';
import { thin } from './states_shape.js';

export function scales( P, o ) {

	const { W, E, T, tail } = o;
	const cy = P.y.div( E ), r = floor( cy ), ly = fract( cy ).mul( E );
	const odd = fract( r.mul( 0.5 ) ).mul( 2 );
	// Row r, and the rows next to it (r - 1 and r + 1 share one shift).
	const ua = P.x.div( W ).add( odd.mul( 0.5 ) ), ub = P.x.div( W ).add( odd.oneMinus().mul( 0.5 ) );
	const la = fract( ua ).sub( 0.5 ).mul( W ), lb = fract( ub ).sub( 0.5 ).mul( W );
	// Lower edge: 0 for a square tail, a half circle for a round one.
	const R = W.mul( 0.5 );
	const sag = ( l ) => R.sub( R.mul( R ).sub( l.mul( l ) ).max( 0 ).sqrt() ).mul( tail );
	const ba = sag( la ), bb = sag( lb );
	// Under the round corners of row r shows the piece of row r - 1.
	const own = step( ba, ly );
	const lx = pick( own, la, lb ), t = pick( own, ly.sub( ba ), ly.add( E ).sub( bb ) ); // height above its own tail
	const up = pick( own, E.sub( ly ).add( bb ), ba.sub( ly ) ); // distance to the tail that covers it
	// The tail is a rounded edge one thickness high. Its slope starts from
	// zero at the edge, and the edge itself is a shadow line that is never
	// thinner than a pixel (thin), so the lap is not a raw step.
	const k = t.div( T ).oneMinus().max( 0 ).mul( smoothstep( 0.0, o.fp.max( T.mul( 0.2 ) ), t ) );
	const line = thin( min( t, up ), T.mul( 0.4 ), o.fp );
	return {
		id: vec2( floor( pick( own, ua, ub ) ), r.sub( own.oneMinus() ) ), loc: vec2( lx, t.sub( E.mul( 0.5 ) ) ), ang: float( 0 ),
		e: R.sub( lx.abs() ), n: vec2( lx.sign().negate(), 0 ), size: min( W, E ), per: float( 1 ).div( W ),
		slope: vec2( 0, k.mul( 1.2 ) ), shade: smoothstep( T.mul( 2.5 ), 0.0, up ).mul( 0.45 ).max( line.mul( 0.6 ) ),
	};

}

export function wave( P, o ) {

	const { W, E, T, tail } = o;
	const s = P.x.div( W ), cy = P.y.div( E ), ly = fract( cy ).mul( E );
	const c = cos( s.mul( Math.PI ) ), sn = sin( s.mul( Math.PI ) );
	// Barrel: T |cos|. Sheet: T / 2 cos of twice the angle. Same pitch.
	// The crease of the valley is softened over a few mm.
	const dBarrel = sn.mul( c.sign() ).mul( smoothstep( 0.0, 0.15, c.abs() ) ).mul( - Math.PI ).mul( T ).div( W );
	const dSheet = sn.mul( c ).mul( - 2 * Math.PI ).mul( T ).mul( 0.5 ).div( W );
	const Tt = T.mul( 0.25 ); // the tail of each row, a quarter of the wave high
	const k = ly.div( Tt ).oneMinus().max( 0 ).mul( smoothstep( 0.0, o.fp.max( Tt.mul( 0.2 ) ), ly ) );
	const line = thin( min( ly, E.sub( ly ) ), Tt.mul( 0.4 ), o.fp );
	const valley = smoothstep( 0.4, 0.0, c.abs() ).mul( tail );
	return {
		id: vec2( floor( s.add( 0.5 ) ), floor( cy ) ), loc: vec2( fract( s.add( 0.5 ) ).sub( 0.5 ).mul( W ), ly.sub( E.mul( 0.5 ) ) ), ang: float( 0 ),
		e: float( 1 ), n: vec2( 0, 0 ), size: min( W, E ), per: float( 0 ),
		slope: vec2( pick( tail, dBarrel, dSheet ), k.mul( 0.8 ) ),
		shade: smoothstep( T.mul( 0.5 ), 0.0, E.sub( ly ) ).mul( 0.4 ).max( line.mul( 0.6 ) ).max( valley.mul( 0.55 ) ),
	};

}
