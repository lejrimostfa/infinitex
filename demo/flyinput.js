// The flyer's controls (flyer.js): keyboard, mouse and touch in one reading.
// The same habits as the camera walk: the mouse aims, W A S D move.
//   keys    read by physical key, so AZERTY and QWERTY both work:
//             W / S (Z / S)      forward, back, along the nose
//             A / D (Q / D)      sideways left, right
//             Space / C          up, down
//             R / F              nose up, down (the mouse does it too)
//             arrows             forward, back, turn left, right
//             Shift              next top speed (slow, medium, fast,
//                                then slow again): calls gear()
//           The toggle key (V) boards or leaves.
//   mouse   boarding captures the pointer at once (V and the Fly button
//           are user gestures, which the browser asks for), as a
//           Doom-like does; after Esc a click captures it again.
//           Captured, a move turns the vehicle and raises or
//           dips its nose, the left button held flies forward and the
//           right one back: it can be flown with the mouse alone. Esc
//           frees the pointer. A pointer the flyer captured itself is
//           freed when the vehicle is left; one the walk held before
//           boarding is kept, so the walk goes on.
//   touch   input.touch: { throttle, strafe, lift, turn, nose },
//           analog values from -1 to 1 that a touch pad writes
//           (flytouch.js).
// read() sums them and clamps: { throttle, strafe, lift, turn, nose, look }.
// nose > 0 raises the nose, turn > 0 turns left, strafe > 0 moves right.
// look: { x, y }, the captured mouse's move since the last read, in pixels.
// The flyer makes this before its chase camera: the buttons are read in the
// capture phase before the chase camera takes the pointer events.
// Event bus: none. Listens to window keydown, keyup, blur, pointerup and
// mousemove, and to dom's click, pointerdown, pointerup and contextmenu; calls toggle()
// on the toggle key.

const KEYS = {
	up: [ 'Space' ], down: [ 'KeyC' ], noseUp: [ 'KeyR' ], noseDown: [ 'KeyF' ], left: [ 'ArrowLeft' ], right: [ 'ArrowRight' ],
	fwd: [ 'ArrowUp', 'KeyW' ], back: [ 'ArrowDown', 'KeyS' ], strafeL: [ 'KeyA' ], strafeR: [ 'KeyD' ]
};
const FLIGHT_KEYS = new Set( Object.values( KEYS ).flat() );
const clamp = ( x ) => Math.max( - 1, Math.min( 1, x ) );
const BIT = [ 1, 0, 2 ]; // mouse button -> bit: left 1, right 2

// key: the toggle key code. isActive(): whether the vehicle is flown.
// gear(): the next top speed (Shift, while flown). dom: the element that
// takes the mouse (the page's canvas, or the layer over it).
export function createFlyInput( { key, toggle, isActive, gear, dom = null } ) {

	const down = new Set();
	const held = ( k ) => KEYS[ k ].some( ( c ) => down.has( c ) ) ? 1 : 0;
	const typing = ( e ) => /INPUT|SELECT|TEXTAREA/.test( e.target?.tagName ?? '' );
	const look = { x: 0, y: 0 };
	let buttons = 0, mine = false; // mine: the flyer asked for the capture (not the walk)
	const onKeyDown = ( e ) => {

		if ( typing( e ) || e.ctrlKey || e.metaKey ) return;
		if ( e.code === key && ! e.repeat ) { toggle(); return; }
		if ( ( e.code === 'ShiftLeft' || e.code === 'ShiftRight' ) && ! e.repeat && isActive() ) { gear(); return; }
		if ( isActive() && FLIGHT_KEYS.has( e.code ) ) e.preventDefault();
		down.add( e.code );

	};
	const onKeyUp = ( e ) => down.delete( e.code );
	const onBlur = () => { down.clear(); buttons = 0; };
	addEventListener( 'keydown', onKeyDown );
	addEventListener( 'keyup', onKeyUp );
	addEventListener( 'blur', onBlur );

	// The mouse: captured on a click while flown.
	const locked = () => !! dom && document.pointerLockElement === dom;
	const capture = () => {

		if ( ! dom || locked() || ! dom.requestPointerLock ) return;
		mine = true;
		try { dom.requestPointerLock()?.catch?.( () => { mine = false; } ); } catch { mine = false; } // refused: no gesture, or a touch device

	};
	const onClick = () => { if ( isActive() ) capture(); };
	const onPointerDown = ( e ) => { if ( isActive() && locked() ) buttons |= BIT[ e.button ] ?? 0; };
	const onPointerUp = ( e ) => { buttons &= ~ ( BIT[ e.button ] ?? 0 ); };
	const onMove = ( e ) => { if ( isActive() && locked() ) { look.x += e.movementX; look.y += e.movementY; } };
	const onMenu = ( e ) => { if ( isActive() ) e.preventDefault(); };
	const onLock = () => { if ( ! locked() ) { buttons = 0; mine = false; } };
	if ( dom ) {

		dom.addEventListener( 'click', onClick );
		dom.addEventListener( 'pointerdown', onPointerDown, { capture: true } );
		dom.addEventListener( 'pointerup', onPointerUp, { capture: true } ); // the chase camera stops it there
		addEventListener( 'pointerup', onPointerUp );
		addEventListener( 'mousemove', onMove );
		dom.addEventListener( 'contextmenu', onMenu );
		document.addEventListener( 'pointerlockchange', onLock );

	}

	const touch = { throttle: 0, strafe: 0, lift: 0, turn: 0, nose: 0 };
	return {

		touch,
		// Whether the mouse aims the vehicle now (the chase camera's drag then waits).
		get aiming() { return locked(); },
		read() {

			const mouse = locked() ? ( buttons & 1 ) - ( ( buttons & 2 ) >> 1 ) : 0;
			const out = {
				throttle: clamp( held( 'fwd' ) - held( 'back' ) + mouse + touch.throttle ),
				strafe: clamp( held( 'strafeR' ) - held( 'strafeL' ) + touch.strafe ),
				lift: clamp( held( 'up' ) - held( 'down' ) + touch.lift ),
				turn: clamp( held( 'left' ) - held( 'right' ) + touch.turn ),
				nose: clamp( held( 'noseUp' ) - held( 'noseDown' ) + touch.nose ),
				look: { x: look.x, y: look.y },
			};
			look.x = look.y = 0;
			return out;

		},
		// On boarding: the mouse aims at once.
		capture,
		// On leaving: a capture the flyer made is given back.
		release() { if ( mine && locked() ) document.exitPointerLock?.(); mine = false; buttons = 0; },
		clear() { down.clear(); buttons = 0; look.x = look.y = 0; Object.assign( touch, { throttle: 0, strafe: 0, lift: 0, turn: 0, nose: 0 } ); },
		dispose() {

			removeEventListener( 'keydown', onKeyDown );
			removeEventListener( 'keyup', onKeyUp );
			removeEventListener( 'blur', onBlur );
			if ( dom ) {

				dom.removeEventListener( 'click', onClick );
				dom.removeEventListener( 'pointerdown', onPointerDown, { capture: true } );
				dom.removeEventListener( 'pointerup', onPointerUp, { capture: true } );
				removeEventListener( 'pointerup', onPointerUp );
				removeEventListener( 'mousemove', onMove );
				dom.removeEventListener( 'contextmenu', onMenu );
				document.removeEventListener( 'pointerlockchange', onLock );

			}

		},

	};

}
