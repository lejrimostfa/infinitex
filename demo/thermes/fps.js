// Walking the baths like a first-person game.
//   look     click the picture to capture the mouse (Esc frees it), then the
//            mouse turns the head. Without capture, drag to look.
//   move     W A S D by key position (Z Q S D on an AZERTY keyboard):
//            forward, strafe left, back, strafe right. Arrow up and down
//            walk too; arrow left and right turn, as in the old games.
//            Shift runs.
//   body     the eyes stay 1.7 m over the floor. The feet stay inside the
//            hall, its alcoves and the vestibule, out of the pool, and
//            round the columns, urns and sculptures: all of them are known
//            circles and strips (thermes/building.js), so the walk slides
//            along them without a physics engine.
// The camera kit keeps the lens, the occlusion and the adaptive resolution;
// its own walk and the orbit controls are switched off by the page.
// controls.target is kept 3 m ahead of the eye: the kit reads its distance.
//
// Event bus: none. update( dt ) once per frame; look( pos, at ) to jump.

import * as THREE from 'three/webgpu';
import { COLUMNS, HALL, NICHES, PIERS, STATUE_BAYS, URNS } from './building.js';

const DEG = Math.PI / 180, EYE = 1.7, BODY = 0.35;

// What stands on the floor: [ x, z, radius ].
export const POSTS = [
	...COLUMNS.map( ( a ) => [ a, HALL.columns, 1.2 ] ), // the base is wider than the shaft
	...URNS.map( ( a ) => [ a, HALL.R - 1.0, 0.62 ] ),
	...PIERS.flatMap( ( a, i ) => [ 0.6, 2.2, 3.4 ].map( ( d ) => [ a + ( i ? 1 : - 1 ) * 1.5 * DEG, HALL.R - d, 1.3 ] ) ), // the piers beside the window
	...[ ...STATUE_BAYS.nereid, ...STATUE_BAYS.dolphins ].map( ( d ) => [ d * DEG, HALL.R + 1.5, 0.8 ] ),
].map( ( [ a, r, radius ] ) => [ r * Math.sin( a ), r * Math.cos( a ), radius + BODY ] );

// Keeps a point of the floor where a body can stand. Changes `p` in place.
function stand( p ) {

	const r = Math.hypot( p.x, p.z );
	// Out of the pool: its curb is 0.5 m wide.
	const rim = HALL.pool + 0.5 + BODY;
	if ( r < rim ) { const s = rim / Math.max( r, 1e-4 ); p.x *= s; p.z *= s; }
	// Inside the wall, or in the strip of a niche.
	const edge = HALL.R - BODY;
	if ( r > edge ) {

		let inNiche = false;
		for ( const n of NICHES ) {

			const out = [ Math.sin( n.at ), Math.cos( n.at ) ], along = p.x * out[ 0 ] + p.z * out[ 1 ], across = p.x * out[ 1 ] - p.z * out[ 0 ];
			const half = HALL.R * Math.sin( n.half ) - BODY, end = HALL.R * Math.cos( n.half ) + n.depth - BODY;
			if ( along > 0 && Math.abs( across ) < half + 0.6 ) {

				// In the opening: stay between its sides and before its back.
				const c = Math.max( - half, Math.min( half, across ) ), l = Math.min( along, end );
				p.x = out[ 0 ] * l + out[ 1 ] * c; p.z = out[ 1 ] * l - out[ 0 ] * c;
				inNiche = true;
				break;

			}

		}

		if ( ! inNiche ) { const s = edge / r; p.x *= s; p.z *= s; }

	}

	for ( const [ x, z, radius ] of POSTS ) {

		const dx = p.x - x, dz = p.z - z, d = Math.hypot( dx, dz );
		if ( d < radius ) { const s = radius / Math.max( d, 1e-4 ); p.x = x + dx * s; p.z = z + dz * s; }

	}

	return p;

}

// `keep( p )`: another room's own rule for where a body can stand (it changes p in place).
// `floorAt( x, z )`: the height of the floor there.
export function createFps( { camera, controls, dom, walkSpeed = 3.2, runSpeed = 7, keep = stand, floorAt = () => 0 } ) {

	let yaw = 0, pitch = 0, dragging = false;
	const keys = new Set(), ahead = new THREE.Vector3();
	const locked = () => document.pointerLockElement === dom;
	const turn = ( dx, dy, gain ) => { yaw -= dx * gain; pitch = Math.max( - 1.45, Math.min( 1.45, pitch - dy * gain ) ); };

	dom.addEventListener( 'click', () => { if ( api.enabled && ! locked() ) dom.requestPointerLock?.(); } );
	dom.addEventListener( 'pointerdown', () => { dragging = true; } );
	addEventListener( 'pointerup', () => { dragging = false; } );
	addEventListener( 'mousemove', ( e ) => { if ( api.enabled && ( locked() || dragging ) ) turn( e.movementX, e.movementY, 0.0022 ); } );
	addEventListener( 'keydown', ( e ) => { if ( ! /INPUT|SELECT|TEXTAREA/.test( e.target.tagName ) ) keys.add( e.code ); } );
	addEventListener( 'keyup', ( e ) => keys.delete( e.code ) );
	addEventListener( 'blur', () => keys.clear() );

	const api = {
		enabled: true,
		// Jump to a place, looking at a point.
		look( pos, at ) {

			camera.position.set( pos[ 0 ], pos[ 1 ], pos[ 2 ] );
			const dx = at[ 0 ] - pos[ 0 ], dy = at[ 1 ] - pos[ 1 ], dz = at[ 2 ] - pos[ 2 ];
			yaw = Math.atan2( - dx, - dz ); pitch = Math.atan2( dy, Math.hypot( dx, dz ) );
			api.update( 0, false );

		},
		// From wherever the camera was left (after a flight): same heading, feet on the floor.
		land() {

			camera.getWorldDirection( ahead );
			yaw = Math.atan2( - ahead.x, - ahead.z ); pitch = Math.asin( Math.max( - 1, Math.min( 1, ahead.y ) ) );
			keep( camera.position );
			camera.position.y = EYE + floorAt( camera.position.x, camera.position.z );

		},
		update( dt, grounded = true ) {

			if ( ! api.enabled ) return;
			dt = Math.min( dt, 0.05 ); // a long frame (a shader compiling) must not throw the walker across the hall
			const k = ( ...codes ) => codes.some( ( c ) => keys.has( c ) ) ? 1 : 0;
			yaw += ( k( 'ArrowLeft' ) - k( 'ArrowRight' ) ) * 2.2 * dt;
			const fwd = k( 'KeyW', 'ArrowUp' ) - k( 'KeyS', 'ArrowDown' ), side = k( 'KeyD' ) - k( 'KeyA' );
			if ( grounded ) {

				const speed = ( k( 'ShiftLeft', 'ShiftRight' ) ? runSpeed : walkSpeed ) * dt / Math.max( 1, Math.hypot( fwd, side ) );
				const s = Math.sin( yaw ), c = Math.cos( yaw );
				camera.position.x += ( - s * fwd + c * side ) * speed;
				camera.position.z += ( - c * fwd - s * side ) * speed;
				keep( camera.position );
				camera.position.y = EYE + floorAt( camera.position.x, camera.position.z );

			}

			camera.rotation.set( pitch, yaw, 0, 'YXZ' );
			camera.getWorldDirection( ahead );
			controls.target.copy( camera.position ).addScaledVector( ahead, 3 );

		},
	};
	return api;

}
