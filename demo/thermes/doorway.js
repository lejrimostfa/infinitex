// The beams and the dust are overlays: drawn over the finished frame, with
// no depth test (thermes/beams.js). Seen from the vestibule they showed
// through its walls. Reading the scene's depth in the overlay pass hid
// everything, so the test is geometric instead:
// from outside the hall's wall, a point inside is seen only if the line
// from the eye to it crosses the wall's cylinder inside the door's opening.
// From inside the hall everything is seen (a column in front of a beam
// does not hide it: a known limit).
//
// Event bus: none.

import { atan, cameraPosition, float, select, smoothstep } from 'three/tsl';
import { HALL } from './building.js';

const DOOR = { half: 6 * Math.PI / 180, height: 4.5 };

// 1 where `point` (world) may be drawn, 0 where the hall's wall hides it.
export function seenThroughDoor( point ) {

	const c = cameraPosition, d = point.sub( c );
	const a = d.x.mul( d.x ).add( d.z.mul( d.z ) ).max( 1e-6 ), b = c.x.mul( d.x ).add( c.z.mul( d.z ) ), k = c.x.mul( c.x ).add( c.z.mul( c.z ) ).sub( HALL.R * HALL.R );
	const t = b.negate().sub( b.mul( b ).sub( a.mul( k ) ).max( 0 ).sqrt() ).div( a ).clamp( 0, 1 );
	const x = c.x.add( d.x.mul( t ) ), z = c.z.add( d.z.mul( t ) ), y = c.y.add( d.y.mul( t ) );
	const inDoor = atan( x, z ).abs().lessThan( DOOR.half ).and( y.lessThan( DOOR.height ) );
	return select( k.lessThan( 0 ), float( 1 ), select( inDoor, float( 1 ), float( 0 ) ) );

}

// The same overlays also drew over the floor (a beam's tube runs on under
// it, down to the pool's bottom) and over the columns in front of them.
// Both are known shapes, so both are tested by hand.

// 1 above the ground, fading to 0 over `soft` metres as the point reaches
// it: the paving outside the pool, the water inside.
export function aboveGround( point, soft = 0.35 ) {

	const ground = select( point.xz.length().lessThan( HALL.pool ), float( - 0.18 ), float( 0 ) );
	return smoothstep( float( 0 ), float( soft ), point.y.sub( ground ) );

}

// 0 where one of the twelve columns stands between the eye and `point`.
// For each column: the nearest approach of the sight line to its axis, in
// plan, if that happens between the eye and the point and below its top.
export function clearOfColumns( point ) {

	const c = cameraPosition, d = point.sub( c );
	const len2 = d.x.mul( d.x ).add( d.z.mul( d.z ) ).max( 1e-6 );
	let clear = float( 1 );
	for ( let k = 0; k < 12; k ++ ) {

		const a = ( 15 + 30 * k ) * Math.PI / 180, x = HALL.columns * Math.sin( a ), z = HALL.columns * Math.cos( a );
		const t = float( x ).sub( c.x ).mul( d.x ).add( float( z ).sub( c.z ).mul( d.z ) ).div( len2 );
		const px = c.x.add( d.x.mul( t ) ).sub( x ), pz = c.z.add( d.z.mul( t ) ).sub( z ), y = c.y.add( d.y.mul( t ) );
		const dist = px.mul( px ).add( pz.mul( pz ) ).sqrt();
		// Hidden only if the column is nearer than the point (t under 1) and the line passes below its capital.
		const within = t.greaterThan( 0.02 ).and( t.lessThan( 0.98 ) ).and( y.lessThan( 8.4 ) ).and( y.greaterThan( 0 ) );
		clear = clear.mul( select( within, smoothstep( float( 0.42 ), float( 0.5 ), dist ), float( 1 ) ) );

	}

	return clear;

}
