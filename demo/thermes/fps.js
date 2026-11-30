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
//            along them without a physics engine. It has weight: it takes
//            a tenth of a second to start and to stop, its head rises and
//            sways with its steps, and the aim drifts as a camera held in
//            the hand does (thermes/gait.js). `feel` 0 switches that off.
//            A jump to a pose (look) holds the camera steady until the
//            visitor moves: a film or a benchmark that poses it each frame
//            gets no step and no drift.
// The camera kit keeps the lens, the occlusion and the adaptive resolution;
// its own walk and the orbit controls are switched off by the page.
// controls.target is kept 3 m ahead of the eye: the kit reads its distance.
// That target says nothing of what is looked at, so the lens takes FPS_LENS
// (below) from the page: it focuses on what the screen centre aims at.
//
// Event bus: 'footstep' on window as a heel lands, detail { foot: -1 left | 1 right, strength }.
// update( dt ) once per frame; look( pos, at ) to jump. turnScale: the mouse gain's share (a zoom lowers it).

import * as THREE from 'three/webgpu';
import { COLUMNS, HALL, NICHES, PIERS, STATUE_BAYS, URNS } from './building.js';
import { createGait } from './gait.js';

const DEG = Math.PI / 180, EYE = 1.7, BODY = 0.35;

// The kit's lens options for a room walked in the first person (src/camera/lens.js).
//   maxFocus   farther than any wall of the hall (44 m across) or the gallery's apex (66 m)
//   focusArea  a tight autofocus area: what the eye looks at, not a wall at the side of the frame
//   idleFocus  the sky through an oculus: focus far, not on the walker's 3 m target
export const FPS_LENS = Object.freeze( { maxFocus: 150, focusArea: 0.04, idleFocus: 60 } );

// What stands on the floor: [ x, z, radius ].
export const POSTS = [
	...COLUMNS.map( ( a ) => [ a, HALL.columns, 1.2 ] ), // the base is wider than the shaft
	...URNS.map( ( a ) => [ a, HALL.R - 1.0, 0.62 ] ),
	...PIERS.flatMap( ( a, i ) => [ 0.6, 2.2, 3.4 ].map( ( d ) => [ a + ( i ? 1 : - 1 ) * 1.5 * DEG, HALL.R - d, 1.3 ] ) ), // the piers beside the window
	...[ ...STATUE_BAYS.nereid, ...STATUE_BAYS.dolphins ].map( ( d ) => [ d * DEG, HALL.R + 1.5, 0.8 ] ),
].map( ( [ a, r, radius ] ) => [ r * Math.sin( a ), r * Math.cos( a ), radius + BODY ] );

// Keeps a point of the floor where a body can stand. Changes `p` in place.
export function stand( p ) {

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
export function createFps( { camera, controls, dom, walkSpeed = 3.2, runSpeed = 7, keep = stand, floorAt = () => 0, feel = 1 } ) {

	let yaw = 0, pitch = 0, dragging = false, steady = true, yawWas = 0, pitchWas = 0;
	const keys = new Set(), ahead = new THREE.Vector3(), vel = new THREE.Vector2(), off = new THREE.Vector3(); // off: what the gait added to the eyes' place last frame
	const gait = createGait( { feel, onStep: ( foot, strength ) => dispatchEvent( new CustomEvent( 'footstep', { detail: { foot, strength } } ) ) } );
	const still = () => { gait.reset(); off.set( 0, 0, 0 ); vel.set( 0, 0 ); };
	const locked = () => document.pointerLockElement === dom;
	const turn = ( dx, dy, gain ) => { yaw -= dx * gain; pitch = Math.max( - 1.45, Math.min( 1.45, pitch - dy * gain ) ); };

	dom.addEventListener( 'click', () => { if ( api.enabled && ! locked() ) dom.requestPointerLock?.(); } );
	dom.addEventListener( 'pointerdown', () => { dragging = true; } );
	addEventListener( 'pointerup', () => { dragging = false; } );
	addEventListener( 'mousemove', ( e ) => { if ( api.enabled && ( locked() || dragging ) ) turn( e.movementX, e.movementY, 0.0022 * api.turnScale ); } );
	addEventListener( 'keydown', ( e ) => { if ( ! /INPUT|SELECT|TEXTAREA/.test( e.target.tagName ) ) keys.add( e.code ); } );
	addEventListener( 'keyup', ( e ) => keys.delete( e.code ) );
	addEventListener( 'blur', () => keys.clear() );

	const api = {
		enabled: true,
		turnScale: 1, // the head turns slower under a narrow field (src/camera/gaze.js sets it)
		// Jump to a place, looking at a point.
		look( pos, at ) {

			camera.position.set( pos[ 0 ], pos[ 1 ], pos[ 2 ] );
			const dx = at[ 0 ] - pos[ 0 ], dy = at[ 1 ] - pos[ 1 ], dz = at[ 2 ] - pos[ 2 ];
			yaw = yawWas = Math.atan2( - dx, - dz ); pitch = pitchWas = Math.atan2( dy, Math.hypot( dx, dz ) );
			still(); steady = true;
			api.update( 0, false );

		},
		// What another walker needs to go on from here (the temple swaps worlds half way down its corridor):
		// the eyes' own place, the head, the speed. adopt() takes it, moved by `shift`.
		state() { return { x: camera.position.x - off.x, y: camera.position.y - off.y, z: camera.position.z - off.z, yaw, pitch, vx: vel.x, vz: vel.y }; },
		adopt( s, shift = null ) {

			camera.position.set( s.x - ( shift?.x ?? 0 ), s.y - ( shift?.y ?? 0 ), s.z - ( shift?.z ?? 0 ) );
			yaw = yawWas = s.yaw; pitch = pitchWas = s.pitch; vel.set( s.vx, s.vz ); off.set( 0, 0, 0 ); steady = false;
			camera.rotation.set( pitch, yaw, 0, 'YXZ' );

		},
		// From wherever the camera was left (after a flight): same heading, feet on the floor.
		land() {

			camera.getWorldDirection( ahead );
			yaw = yawWas = Math.atan2( - ahead.x, - ahead.z ); pitch = pitchWas = Math.asin( Math.max( - 1, Math.min( 1, ahead.y ) ) );
			still();
			keep( camera.position );
			camera.position.y = EYE + floorAt( camera.position.x, camera.position.z );

		},
		update( dt, grounded = true ) {

			if ( ! api.enabled ) return;
			dt = Math.min( dt, 0.05 ); // a long frame (a shader compiling) must not throw the walker across the hall
			const k = ( ...codes ) => codes.some( ( c ) => keys.has( c ) ) ? 1 : 0;
			yaw += ( k( 'ArrowLeft' ) - k( 'ArrowRight' ) ) * 2.2 * api.turnScale * dt;
			const fwd = k( 'KeyW', 'ArrowUp' ) - k( 'KeyS', 'ArrowDown' ), side = k( 'KeyD' ) - k( 'KeyA' );
			const turned = dt > 0 ? ( yaw - yawWas ) / dt : 0;
			if ( fwd || side || yaw !== yawWas || pitch !== pitchWas ) steady = false; // the visitor moves: the body is theirs again
			yawWas = yaw; pitchWas = pitch;
			camera.position.sub( off ); off.set( 0, 0, 0 ); // back to the eyes' own place
			const s = Math.sin( yaw ), c = Math.cos( yaw );
			let pace = 0;
			if ( grounded && dt > 0 ) {

				// It starts and stops in a tenth of a second: a body, not a cursor.
				const top = ( k( 'ShiftLeft', 'ShiftRight' ) ? runSpeed : walkSpeed ) / Math.max( 1, Math.hypot( fwd, side ) ), gain = 1 - Math.exp( - dt * 11 );
				vel.x += ( ( - s * fwd + c * side ) * top - vel.x ) * gain;
				vel.y += ( ( - c * fwd - s * side ) * top - vel.y ) * gain;
				const x = camera.position.x, z = camera.position.z;
				camera.position.x += vel.x * dt;
				camera.position.z += vel.y * dt;
				keep( camera.position );
				// The steps follow the ground really covered: a body a wall holds does not bob. (The wish to
				// move is kept whole: a room's own rule, as the gallery's ramp, counts on a full stride.)
				pace = Math.hypot( camera.position.x - x, camera.position.z - z ) / dt;
				camera.position.y = EYE + floorAt( camera.position.x, camera.position.z );

			}

			camera.rotation.set( pitch, yaw, 0, 'YXZ' );
			if ( ! steady && grounded && dt > 0 ) {

				const g = gait.step( dt, pace, ( vel.x * c - vel.y * s ) / walkSpeed, turned );
				off.set( c * g.right, g.up, - s * g.right );
				camera.position.add( off );
				camera.rotation.set( pitch + g.pitch, yaw + g.yaw, g.roll, 'YXZ' );

			}

			camera.getWorldDirection( ahead );
			controls.target.copy( camera.position ).addScaledVector( ahead, 3 );

		},
	};
	return api;

}
