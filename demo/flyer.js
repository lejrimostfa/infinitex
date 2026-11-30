// A tiny vehicle the visitor can fly, shared by the demos: the mosquito of
// the Knit page, the toy helicopter of All matters, more to come.
// One controller, tuned per vehicle (FLYER_DEFAULTS):
//   keys      (flyinput.js, with touch from flytouch.js) as the walk:
//             W / S (Z / S) forward and back along the nose, A / D (Q / D)
//             sideways, Space / C up and down, R / F nose up and down,
//             arrows forward, back and turn, Shift the next top speed
//             (slow, medium, fast), V boards or leaves. The nose keeps
//             its angle when the key is released.
//   mouse     captured on boarding: it turns the view at once (the camera
//             behind), and the body turns to face it with a lag (TURN_LAG),
//             the left button flies forward, the right one back
//   hover     no move key: the speed eases to zero and the vehicle hangs
//             in place (a mosquito, a bee, a helicopter all can)
//   path      forward and back follow the nose (nose down and forward
//             dives); sideways stays level; up and down are straight
//   attitude  a turn banks the body. plane: true (an insect) shows the
//             whole nose angle; plane: false (a helicopter) shows a part
//             of it and dips the nose to fly forward (tilt)
//   idle      'hover' (bobs in place before boarding) or 'landed' (sits
//             still, rotor stopped: the pose gets beat 0)
//   scale     the speed follows the distance to the surface ahead, as the
//             camera walk does (walk.js): across the room at maxSpeed,
//             along a stitch at a crawl. Never closer than the body radius
//   chase     the camera follows behind (chase.js)
//   sway      a living thing never hangs still (the bee: sway 1): while
//             it hovers the body drifts sideways, bobs and rocks a little,
//             in shares of its radius; the drift fades as it gains speed.
//             Only the shown body moves: the path, the collisions and the
//             camera keep the steady position
//   reach     a vehicle with wantsReach (the bee) is told how close the
//             surface under its nose is, 0 to 1: pose( t, flight, beat,
//             { reach } ). It spreads its legs to land
//   bounds    { min, max } (Vector3): a box the vehicle stays in (the toy
//             submarine keeps under the water of its tank)
// While flying, the orbit controls and the camera walk hold still (app.js
// passes move: false to the kit); the lens, AO and shadows keep working.
// vehicle: { group, pose( t, flight, beat ), radius } (demo/vehicles/).
// Event bus: an EventTarget. It emits
//   vehicleBoarded { name }   the camera now follows the vehicle
//   vehicleLeft    { name }   the orbit camera is back, centred on it
//   gearChanged    { name, gear, label }   the top speed changed (0 slow,
//                  1 medium, 2 fast)
// The page's UI (flyhud.js) listens; the loop calls update( dt, t ).

import * as THREE from 'three/webgpu';
import { createChase } from './chase.js';
import { createFlyInput } from './flyinput.js';

export const FLYER_DEFAULTS = Object.freeze( {
	name: 'vehicle', key: 'KeyV', idle: 'hover',
	maxSpeed: 0.5, minSpeed: 0.008, near: 2.5, turnRate: 2.2, pitchRate: 1.1, maxPitch: 1.35, response: 3,
	gears: [ 0.3, 1, 2.5 ], // shares of maxSpeed: slow, medium, fast (Shift cycles)
	chase: 0.03, chaseMin: 0.008, chaseMax: 0.6, chaseLift: 0.3,
	plane: true, bank: 0.7, nose: 0.3, tilt: 0.15, // nose: share of the aim a helicopter body shows
	sway: 0, // hover drift, in shares of the radius (0: a machine)
	bounds: null,
} );

// The bee of the demos (vehicles/bee.js): slow, it is 6.5 mm long; it
// drifts while it hovers.
export const BEE_FLIGHT = Object.freeze( { name: 'bee', maxSpeed: 0.15, minSpeed: 0.003, near: 1.5, turnRate: 2, chase: 0.04, chaseMin: 0.01, chaseMax: 0.8, sway: 1 } );

const MOUSE = 0.0022; // radians a pixel, as the walk (thermes/fps.js)
const TURN_LAG = 0.25; // s: how long the body takes to turn most of the way to where the visitor looks

export function createFlyer( { vehicle, camera, controls, dom, collider = null, home, options = {} } ) {

	const o = { ...FLYER_DEFAULTS, ...options };
	const bus = new EventTarget();
	const emit = ( type, extra = {} ) => bus.dispatchEvent( new CustomEvent( type, { detail: { name: o.name, ...extra } } ) );
	const { group } = vehicle;
	const pos = home.clone(), vel = new THREE.Vector3();
	// view: where the visitor looks (the mouse, the turn keys), the camera's at once. The flight goes
	// that way; the body turns toward it with a lag (TURN_LAG), as a living thing would.
	let viewYaw = 0, viewAim = 0;
	let yaw = 0, aim = 0, pitch = 0, roll = 0, active = false, gear = 1, calm = 1, reach = 0; // aim: the nose angle the keys set, radians up; gear: the top speed, medium to start

	// The kit's BVH collider (collide.js), set here or later by app.js.
	bus.collider = collider ?? null;
	const ahead = ( from, d, far ) => bus.collider ? bus.collider( from, d, far, group ) : Infinity;
	// Keys, mouse and touch (flyinput.js); input.touch is written by flytouch.js.
	// Made before the chase camera: it reads the mouse buttons before the camera takes the pointer events.
	const input = createFlyInput( { key: o.key, toggle: () => active ? leave() : board(), isActive: () => active, gear: () => nextGear(), dom } );
	bus.input = input;
	const chase = createChase( { camera, controls, dom, radius: vehicle.radius, ahead, o, isActive: () => active, aiming: () => input.aiming } );

	const GEARS = [ 'slow', 'medium', 'fast' ];
	function nextGear() {

		gear = ( gear + 1 ) % o.gears.length;
		emit( 'gearChanged', { gear, label: GEARS[ gear ] } );

	}

	function board() {

		if ( active || ( bus.canBoard && ! bus.canBoard() ) ) return;
		active = true;
		viewYaw = yaw; viewAim = aim; // the view starts behind the body
		input.clear();
		input.capture(); // the mouse aims at once, no click needed
		chase.reset();
		controls.enabled = false;
		emit( 'vehicleBoarded' );

	}

	function leave() {

		if ( ! active ) return;
		active = false;
		input.release();
		vel.set( 0, 0, 0 );
		home.copy( pos );
		controls.target.copy( pos );
		controls.enabled = true;
		emit( 'vehicleLeft' );

	}

	const last = new THREE.Vector3( 0, 0, 1 ), from = new THREE.Vector3();
	const fwd = new THREE.Vector3(), side = new THREE.Vector3(), dir = new THREE.Vector3(), want = new THREE.Vector3(), step = new THREE.Vector3();

	// One frame of flight. Returns how fast it goes, 0 to 1.
	function fly( dt ) {

		const { throttle, strafe, lift, turn, nose, look } = input.read();
		// The captured mouse aims as the walk's does: right turns right, down dips the nose.
		viewYaw += turn * o.turnRate * dt - look.x * MOUSE;
		viewAim = THREE.MathUtils.clamp( viewAim + nose * o.pitchRate * dt - look.y * MOUSE, - o.maxPitch, o.maxPitch );
		// The body follows the view, solved over the frame so the lag does not depend on the frame time.
		const follow = 1 - Math.exp( - dt / TURN_LAG );
		yaw += Math.atan2( Math.sin( viewYaw - yaw ), Math.cos( viewYaw - yaw ) ) * follow;
		aim += ( viewAim - aim ) * follow;
		// Forward goes where the visitor looks (Z flies toward the view), the body catching up.
		fwd.set( Math.sin( viewYaw ) * Math.cos( viewAim ), Math.sin( viewAim ), Math.cos( viewYaw ) * Math.cos( viewAim ) );
		side.set( - Math.cos( viewYaw ), 0, Math.sin( viewYaw ) ); // the view's right, level

		// The wanted move, then its speed: the room ahead sets the top speed,
		// as the walk does; the gear (Shift) scales it.
		want.copy( fwd ).multiplyScalar( throttle ).addScaledVector( side, strafe );
		want.y += lift;
		if ( want.lengthSq() > 1 ) want.normalize();
		let top = 0;
		if ( want.lengthSq() > 1e-6 ) {

			const room = ahead( pos, dir.copy( want ).normalize(), o.maxSpeed * 4 );
			top = THREE.MathUtils.clamp( ( room - vehicle.radius ) * o.near, o.minSpeed, o.maxSpeed ) * o.gears[ gear ];

		}

		want.multiplyScalar( top );
		vel.lerp( want, 1 - Math.exp( - dt * o.response ) ); // no key: eases to a hover

		// Never closer than the body radius; the part of the speed into the
		// surface is dropped, so the vehicle slides along it. The ray starts
		// a few radii behind: a surface that moves into the vehicle (an
		// animated arm) is still seen, and pushes it back out instead of
		// swallowing it. Hovering, the last direction keeps that watch.
		step.copy( vel ).multiplyScalar( dt );
		let len = step.length();
		if ( len > 1e-9 ) dir.copy( step ).divideScalar( len ); else { dir.copy( last ); len = 0; }
		last.copy( dir );
		const back = vehicle.radius * 4;
		let h = ahead( from.copy( pos ).addScaledVector( dir, - back ), dir, len + back + vehicle.radius * 2 ) - back;
		// A face seen from its back (a leaf, a pane being left behind) does
		// not push: the ray then starts at the vehicle, as before.
		if ( h < 0 && bus.collider?.normal && bus.collider.normal.dot( dir ) > 0 ) h = ahead( pos, dir, len + vehicle.radius * 2 );
		const free = h - vehicle.radius;
		if ( free < len ) {

			step.copy( dir ).multiplyScalar( free ); // negative: pushed back out
			vel.addScaledVector( dir, - Math.max( 0, vel.dot( dir ) ) );

		}

		if ( len > 0 || free < 0 ) pos.add( step );

		if ( o.bounds ) {

			// Out of the box: back in, and the speed out of it is dropped.
			const before = dir.copy( pos );
			pos.clamp( o.bounds.min, o.bounds.max );
			if ( before.x !== pos.x ) vel.x = 0;
			if ( before.y !== pos.y ) vel.y = 0;
			if ( before.z !== pos.z ) vel.z = 0;

		}

		// Attitude: banked in turns, the nose angle in full (plane) or in
		// part with a dip to fly forward (helicopter). rotation.x > 0 is nose down.
		const speed = vel.length(), share = Math.min( 1, speed / ( o.maxSpeed * 0.5 ) );
		const k = 1 - Math.exp( - dt * 5 );
		const forward = vel.dot( fwd ) / o.maxSpeed * o.tilt * ( o.plane ? 1 - share : 1 );
		roll += ( ( strafe * 0.6 - turn ) * o.bank * Math.max( share, 0.3 ) - roll ) * k; // into the turn, and toward a sideways move
		pitch += ( - aim * ( o.plane ? 1 : o.nose ) + forward - pitch ) * k;
		// How close the surface under the nose is: 1 at two radii, 0 at ten.
		if ( vehicle.wantsReach ) reach = 1 - THREE.MathUtils.smoothstep( ahead( pos, fwd, vehicle.radius * 12 ), vehicle.radius * 2, vehicle.radius * 10 );
		return share;

	}

	bus.update = ( dt, t ) => {

		dt = Math.min( dt, 0.1 );
		let flight = 0;
		if ( active ) {

			flight = fly( dt );
			chase.follow( dt, pos, viewYaw, viewAim, vel.lengthSq() > 1e-6 ); // the camera looks where the visitor does

		} else { pos.copy( home ); reach = 0; }

		group.position.copy( pos );
		const hovering = active || o.idle === 'hover';
		let rock = 0, nod = 0, veer = 0;
		if ( o.sway > 0 && hovering ) {

			// Two slow sines each way: it never repeats to the eye.
			calm += ( ( 1 - flight ) * ( 1 - 0.6 * reach ) - calm ) * ( 1 - Math.exp( - dt * 2 ) );
			const r = vehicle.radius * o.sway, c = Math.cos( yaw ), s = Math.sin( yaw );
			const sideways = Math.sin( t * 0.95 ) * 0.5 * calm, along = Math.sin( t * 0.61 + 0.7 ) * 0.22 * calm;
			group.position.x += ( - c * sideways + s * along ) * r;
			group.position.z += ( s * sideways + c * along ) * r;
			group.position.y += ( Math.sin( t * 1.9 ) * 0.3 + Math.sin( t * 3.1 + 1.3 ) * 0.1 ) * ( 0.35 + 0.65 * calm ) * r;
			rock = Math.sin( t * 0.95 ) * 0.07 * calm + Math.sin( t * 2.3 ) * 0.012;
			nod = Math.sin( t * 1.9 + 0.9 ) * 0.035 * calm;
			veer = Math.sin( t * 0.95 + 0.5 ) * 0.06 * calm;

		} else if ( ! active && hovering ) group.position.y += Math.sin( t * 2.3 ) * vehicle.radius * 0.4; // a hover bob
		group.rotation.set( pitch + nod, yaw + veer, roll + rock, 'YXZ' );
		vehicle.pose( t, flight, hovering ? 1 : 0, { reach } );

	};

	bus.board = board;
	bus.canBoard = null; // a page's own rule: () => false keeps the vehicle on the ground (temple.js: not from the other room)
	bus.nextGear = nextGear;
	Object.defineProperty( bus, 'gear', { get: () => GEARS[ gear ] } );
	bus.leave = leave;
	bus.dispose = () => {

		input.dispose();
		chase.dispose();

	};
	bus.model = vehicle;
	Object.defineProperty( bus, 'active', { get: () => active } );
	Object.defineProperty( bus, 'position', { get: () => pos } );
	// Setting the heading or the nose sets the view too (a page turning its vehicle, a film).
	Object.defineProperty( bus, 'yaw', { get: () => yaw, set: ( v ) => { yaw = viewYaw = v; } } );
	Object.defineProperty( bus, 'aim', { get: () => aim, set: ( v ) => { aim = viewAim = v; } } );
	Object.defineProperty( bus, 'view', { get: () => ( { yaw: viewYaw, aim: viewAim } ) } );
	return bus;

}
