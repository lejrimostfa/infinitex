// The gaze: a natural zoom on what the visitor stops to look at.
//   targets   things worth a look: { center: Vector3, radius (m), name }.
//             A statue, a painting, a slab on a plinth.
//   when      the screen centre aims at a target, nothing stands in front
//             of it (the kit's BVH collider), it is between near and far,
//             and the walker is still (under `still` m/s). After `dwell`
//             seconds the field of view narrows until the target fills
//             `fill` of the picture's height, never under minShare of the
//             page's own field. A target already filling the picture is
//             not zoomed.
//   ends      the walker moves, or the aim leaves the target (with some
//             slack, since the zoomed picture is all target): the field
//             widens back, faster than it narrowed.
//   easing    the lens's critically damped spring (lens.js): no kick at the
//             start, no overshoot. In log space, as a zoom ring turns.
//   lens      the kit's lens owns camera.fov (its macro field lerps from
//             lens.baseFov). So the gaze writes lens.baseFov, never the
//             camera. Without a macro lens it writes the camera itself.
//   own field ownFov is the page's own field of view. A page that changes it
//             (the temple's corridor) sets gaze.ownFov, not camera.fov, or
//             the two fight and the zoom is lost.
//   mouse     share() is the zoom as a share of the page's field (0.35 to 1):
//             a walker turns the head by that much less, so the aim keeps
//             its feel on screen.
// enabled false (a tour, a benchmark that poses the camera) snaps back to the
// page's own field at once.
//
// Event bus: createGaze returns an EventTarget. It emits CustomEvents:
//   gazeChanged   { target, zoom }   the target looked at changes (null: none),
//                                    zoom the share of the page's field it aims for
// update( dt ) once per frame, after the walker and before the kit.

import * as THREE from 'three/webgpu';
import { damp } from './lens.js';

export function createGaze( { camera, lens = null, macro = true, collider = null, targets = [], near = 0.6, far = 16, still = 0.4, dwell = 0.5, fill = 0.8, minShare = 0.35, inTime = 0.9, outTime = 0.35 } ) {

	const bus = new EventTarget();
	const emit = ( type, detail ) => bus.dispatchEvent( new CustomEvent( type, { detail } ) );
	let own = lens && macro ? lens.baseFov : camera.fov; // the page's own field (ownFov); lens.baseFov becomes the gaze's
	const base = () => own;
	const fwd = new THREE.Vector3(), to = new THREE.Vector3(), was = new THREE.Vector3().copy( camera.position );
	const zoom = { x: 0, v: 0 }; // log of the share of the page's field
	let on = true, held = null, heldFor = 0, speed = 0, sent = null, written = null;
	bus.targets = targets;

	// The target under the aim: the nearest whose disc covers the screen centre.
	// `slack` widens the disc (a target already held keeps the aim longer).
	function aimed() {

		camera.getWorldDirection( fwd );
		let best = null, bestD = Infinity;
		for ( const t of bus.targets ) {

			to.copy( t.center ).sub( camera.position );
			const d = to.length();
			if ( d < near || d > far || d >= bestD ) continue;
			const along = to.dot( fwd );
			if ( along <= 0 ) continue;
			const off = Math.sqrt( Math.max( 0, d * d - along * along ) ); // how far the centre passes from the aim, m
			if ( off > t.radius * ( t === held ? 1.6 : 1 ) ) continue;
			// Seen, not behind a wall: the first surface along the aim is not much nearer than the target's front.
			if ( collider && collider( camera.position, fwd, d ) < along - t.radius * 1.2 ) continue;
			best = t; bestD = d;

		}

		return best;

	}

	bus.share = () => Math.exp( zoom.x );
	// A page that changes its own field (the temple's corridor goes from 62 to 50 degrees) sets it here.
	Object.defineProperty( bus, 'ownFov', { get: () => own, set( v ) { own = v; write(); } } );

	Object.defineProperty( bus, 'enabled', {
		get: () => on,
		set( v ) {

			on = !! v;
			if ( on ) return;
			zoom.x = 0; zoom.v = 0; held = null; heldFor = 0;
			write();

		},
	} );

	function write() {

		const fov = base() * Math.exp( zoom.x );
		if ( fov === written ) return;
		written = fov;
		if ( lens && macro ) { lens.baseFov = fov; return; }
		camera.fov = fov;
		camera.updateProjectionMatrix();

	}

	bus.update = ( dt ) => {

		dt = Math.min( dt, 0.1 );
		if ( dt <= 0 ) return;
		// The walker's speed over the ground, eased: the gait's sway is not a walk.
		const step = Math.hypot( camera.position.x - was.x, camera.position.z - was.z ) / dt;
		was.copy( camera.position );
		speed += ( step - speed ) * ( 1 - Math.exp( - dt * 8 ) );
		if ( ! on ) return;

		const t = speed < still ? aimed() : null;
		if ( t !== held ) { held = t; heldFor = 0; } else heldFor += dt;

		let want = 0; // log share
		if ( held && heldFor >= dwell ) {

			const d = held.center.distanceTo( camera.position );
			const fov = 2 * Math.atan( held.radius / fill / d ) / THREE.MathUtils.DEG2RAD;
			want = Math.log( THREE.MathUtils.clamp( fov / base(), minShare, 1 ) );
			if ( want > Math.log( 0.87 ) ) want = 0; // it fills the picture already

		}

		damp( zoom, want, want < zoom.x ? inTime : outTime, dt );
		if ( want === 0 && zoom.x > - 1e-4 ) { zoom.x = 0; zoom.v = 0; }
		write();

		const target = want < 0 ? held : null;
		if ( target !== sent ) { sent = target; emit( 'gazeChanged', { target, zoom: Math.exp( want ) } ); }

	};

	return bus;

}
