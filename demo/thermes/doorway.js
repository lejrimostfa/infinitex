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

import { atan, cameraPosition, float, select } from 'three/tsl';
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
