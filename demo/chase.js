// The chase camera of the flyer (flyer.js): it follows behind a vehicle.
// Drag looks around it, the wheel sets the distance. While the mouse aims
// the vehicle (a captured pointer, flyinput.js) a drag does not look: the
// camera stays behind the vehicle as it turns. The view swings back
// behind the vehicle while it moves. A surface between the vehicle and
// the camera pulls the camera in, so it never looks from inside a wall.
// Pointer and wheel events are taken in the capture phase, only while
// the vehicle is flown, before the orbit controls and the walk see them.
// Event bus: none. The flyer calls follow( dt, state ) once per frame.

import * as THREE from 'three/webgpu';

// o: chase, chaseMin, chaseMax, chaseLift (radians above the horizon).
// ahead( from, dir, far ): the flyer's collider ray, vehicle skipped.
export function createChase( { camera, controls, dom, radius, ahead, o, isActive, aiming = () => false } ) {

	let camYaw = 0, camPitch = 0, dist = o.chase, glide = 0, drag = null;
	const dir = new THREE.Vector3(), eye = new THREE.Vector3(), was = new THREE.Vector3(); // was: the eye point of the frame before
	let seen = false; // false until the first frame after boarding

	const own = ( e ) => { if ( ! isActive() ) return false; e.stopImmediatePropagation(); return true; };
	const onPointerDown = ( e ) => { if ( own( e ) && ! aiming() ) drag = { x: e.clientX, y: e.clientY }; };
	const onPointerMove = ( e ) => {

		if ( ! drag || ! own( e ) ) return;
		camYaw -= ( e.clientX - drag.x ) * 0.006;
		camPitch = THREE.MathUtils.clamp( camPitch + ( e.clientY - drag.y ) * 0.006, - 1.2, 1.2 );
		drag.x = e.clientX; drag.y = e.clientY;

	};
	const onPointerUp = ( e ) => { if ( own( e ) ) drag = null; };
	const onWheel = ( e ) => {

		if ( ! own( e ) ) return;
		e.preventDefault();
		dist = THREE.MathUtils.clamp( dist * Math.exp( e.deltaY * 0.0015 ), o.chaseMin, o.chaseMax );

	};
	const opts = { capture: true };
	dom.addEventListener( 'pointerdown', onPointerDown, opts );
	dom.addEventListener( 'pointermove', onPointerMove, opts );
	dom.addEventListener( 'pointerup', onPointerUp, opts );
	dom.addEventListener( 'wheel', onWheel, { capture: true, passive: false } );

	return {

		// On boarding: behind the vehicle, the first second eases in from
		// where the orbit camera was.
		reset() { camYaw = camPitch = 0; dist = o.chase; glide = 1; drag = null; seen = false; },

		// pos: the vehicle, yaw: its heading, aim: its nose angle (the
		// camera sits behind and under a nose that points up), moving:
		// whether it moves.
		follow( dt, pos, yaw, aim, moving ) {

			if ( ! drag && moving ) { const k = 1 - Math.exp( - dt / 1.5 ); camYaw -= camYaw * k; camPitch -= camPitch * k; }
			const a = yaw + Math.PI + camYaw, p = THREE.MathUtils.clamp( o.chaseLift - aim + camPitch, - 1.45, 1.45 );
			dir.set( Math.sin( a ) * Math.cos( p ), Math.sin( p ), Math.cos( a ) * Math.cos( p ) );
			const h = ahead( pos, dir, dist );
			const d = h < dist ? Math.max( radius * 1.2, h * 0.85 ) : dist;
			eye.copy( pos ).addScaledVector( dir, d );
			glide = Math.max( 0, glide - dt );
			// The camera eases to the eye point, which itself moves. A plain
			// lerp trails it by a length that depends on the frame time, so
			// uneven frames shake the view in a climb or a sideways move (the
			// trail is then across the view). Here the easing is solved over
			// the frame for an eye point that moves in a line: the trail is
			// speed x tau whatever the frame time.
			const tau = glide > 0 ? 0.3 : 0.06, keep = Math.exp( - dt / tau ), w = dt > 1e-6 ? ( 1 - keep ) * tau / dt : 1;
			if ( ! seen ) { was.copy( eye ); seen = true; }
			camera.position.multiplyScalar( keep ).addScaledVector( was, w - keep ).addScaledVector( eye, 1 - w );
			was.copy( eye );
			// The smoothed position cuts across the turn: near a surface (a
			// coat) that chord goes through it. Keep the camera on the
			// vehicle's side of the first surface between them.
			eye.subVectors( camera.position, pos );
			const len = eye.length();
			if ( len > 1e-9 ) {

				eye.divideScalar( len );
				const hc = ahead( pos, eye, len );
				if ( hc < len ) camera.position.copy( pos ).addScaledVector( eye, hc * 0.85 );

			}

			camera.lookAt( pos );
			controls.target.copy( pos );

		},

		dispose() {

			dom.removeEventListener( 'pointerdown', onPointerDown, opts );
			dom.removeEventListener( 'pointermove', onPointerMove, opts );
			dom.removeEventListener( 'pointerup', onPointerUp, opts );
			dom.removeEventListener( 'wheel', onWheel, opts );

		},

	};

}
