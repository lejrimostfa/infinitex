// Where a body can stand in the gallery (gallery/world.js), in the room's own frame: in the room, off
// the columns and the lamps, in the temple's corridor, or on the ramp. For a first-person walk
// (thermes/fps.js: keep, floorAt).
//   keep( p )        moves p (Vector3, the feet) to where it can be. Returns p
//   floorAt( x, z )  the eye's floor there, smoothed: the steps are taken smoothly, the eye does not jump 15 cm at each
//   place( pos )     a walker put at [ x, eye y, z ] (a preset view): on the ramp if it is high, else on the floor
// The ramp climbs over itself, so it is walked as a line: how far along it the walker is (`along`, m),
// and how far off its middle. It is entered and left by its foot.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { CUT, floorAt as floorOf, halfAt, RAMP, RAMP_POSTS, RAMP_WIDTH, ROOM } from './room.js';

// extra: the temple's corridor (its keep), or null. posts: [ x, z, radius ] to walk round (the lamps).
export function createGalleryWalk( { extra = null, showcase, benches, posts } ) {

	const { X, Z } = ROOM;
	const RP = RAMP.map( ( p ) => new THREE.Vector3( ...p ) ), RL = [ 0 ];
	for ( let k = 1; k < RP.length; k ++ ) RL.push( RL[ k - 1 ] + Math.hypot( RP[ k ].x - RP[ k - 1 ].x, RP[ k ].z - RP[ k - 1 ].z ) );
	let along = - 1, eyeFloor = 0; // along < 0: on the floor
	// The flights lie over one another, so a place on the plan does not say which flight it is.
	// The walker is on one flight at a time (`flightOn`). Past its end he is put on the next one,
	// at the landing, and held there (`held`) until he walks into a flight again: the one he was
	// put on. So turning round at a landing carries on up (or down), as on a real stair.
	let flightOn = 0, held = false;
	const onRamp = ( p ) => {

		const project = ( k ) => { const a = RP[ k ], b = RP[ k + 1 ], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot( dx, dz ); return { a, b, dx, dz, l, t: ( ( p.x - a.x ) * dx + ( p.z - a.z ) * dz ) / ( l * l ), off: ( ( p.x - a.x ) * dz - ( p.z - a.z ) * dx ) / l }; };
		let q = project( flightOn );
		if ( held ) { if ( q.t > 0.002 && q.t < 0.998 ) held = false; }
		else if ( q.t > 1 && flightOn < RP.length - 2 ) { flightOn ++; held = true; q = project( flightOn ); }
		else if ( q.t < 0 && flightOn > 0 ) { flightOn --; held = true; q = project( flightOn ); }
		else if ( q.t < 0 && flightOn === 0 ) { along = - 1; return 0; } // stepped off its foot
		const t = Math.max( 0, Math.min( 1, q.t ) ), side = Math.max( - RAMP_WIDTH / 2 + 0.45, Math.min( RAMP_WIDTH / 2 - 0.45, q.off ) );
		p.x = q.a.x + q.dx * t + q.dz / q.l * side; p.z = q.a.z + q.dz * t - q.dx / q.l * side;
		along = RL[ flightOn ] + t * q.l;
		const y = q.a.y + ( q.b.y - q.a.y ) * t;
		// The pyramid's corners are cut off: the eyes stay 7 cm inside, or they look through the stone. The push
		// goes across the flight, never back along it: else a walker along the wall could not reach the landing.
		const over = y < ROOM.H ? 0 : Math.abs( p.x ) + Math.abs( p.z ) - halfAt( Math.ceil( y + 1.7 ) ) * ( 2 - CUT ) + 0.1;
		if ( over > 0 ) { const across = Math.abs( q.dx ) > Math.abs( q.dz ) ? 'z' : 'x'; p[ across ] -= Math.sign( p[ across ] ) * over; }
		return y;

	};
	let rampY = 0;
	const keep = ( p ) => {

		if ( along >= 0 ) { rampY = onRamp( p ); return p; }
		if ( extra?.keep( p ) ) return p; // in the temple's corridor
		// Its foot: a strip 1 m long before its first step.
		if ( Math.abs( p.x - RP[ 0 ].x ) < RAMP_WIDTH / 2 && p.z < RP[ 0 ].z && p.z > RP[ 0 ].z - 1 ) { along = 0.05; flightOn = 0; held = false; rampY = onRamp( p ); return p; }
		// The doorway, 2.5 m wide. Past the wall's line and past the doorway's side at once: the smaller push
		// wins. Else a body that brushed the passage's side was sent back into the room, up to 6 m in a frame.
		const inDoor = Math.abs( p.x ) - 1.25 < Math.max( 0, p.z - ( Z - 0.75 ) );
		p.z = Math.max( - Z + 0.75, Math.min( inDoor ? Z + 9.4 : Z - 0.75, p.z ) );
		p.x = Math.max( - X + 0.75, Math.min( X - 0.75, p.x ) );
		if ( p.z > Z - 0.75 ) p.x = Math.max( - 1.25, Math.min( 1.25, p.x ) );
		// The lowest flight's side: its balustrade. Under the others one walks freely, round their columns.
		if ( p.x > RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4 && p.z < RP[ 0 ].z - 1 && p.z > - 10.5 ) p.x = RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4;
		for ( const [ x, z, r ] of [ ...posts, ...RAMP_POSTS.map( ( q ) => [ q[ 0 ], q[ 1 ], 0.65 ] ), [ - X, - Z, 1.5 ], [ X, - Z, 1.5 ], [ X, Z, 1.5 ], [ - X, Z, 1.5 ] ] ) { const dx = p.x - x, dz = p.z - z, d = Math.hypot( dx, dz ); if ( d < r ) { const s = r / Math.max( d, 1e-4 ); p.x = x + dx * s; p.z = z + dz * s; } }
		showcase.keep( p );
		return benches.keep( p );

	};
	const floorAt = ( x, z ) => { const y = along >= 0 ? rampY : Math.abs( z ) > Z ? 0 : floorOf( x, z ); eyeFloor += ( y - eyeFloor ) * ( along >= 0 ? 1 : 0.18 ); return eyeFloor; };
	const place = ( pos ) => {

		along = - 1;
		if ( pos[ 1 ] > 3 ) { along = 1e3; let best = 1e9; RP.forEach( ( q, k ) => { const d = q.distanceTo( new THREE.Vector3( pos[ 0 ], pos[ 1 ] - 1.7, pos[ 2 ] ) ); if ( d < best ) { best = d; along = RL[ k ]; flightOn = Math.min( k, RP.length - 2 ); held = false; } } ); }
		eyeFloor = along >= 0 ? pos[ 1 ] - 1.7 : floorOf( pos[ 0 ], pos[ 2 ] ); rampY = eyeFloor;

	};
	return { keep, floorAt, place };

}
