// A walking body for a first-person camera: what the eyes do on top of where
// the feet go. The walker (fps.js) adds it to the camera each frame.
//   steps      the head rises and falls once a step and sways from one foot
//              to the other. The pace follows the ground really covered: a
//              body held by a wall stands still
//   heel       each foot that lands shakes the head: a short dip, damped out
//              in a fifth of a second. This is what gives the body its weight
//   lean       into a side step, and a little into a turn
//   handheld   a slow, uneven drift of the aim, and breathing at rest
//
// createGait( { feel, onStep } ) returns { out, step, reset }.
//   step( dt, speed, strafe, turn )   speed: m/s over the ground. strafe:
//       -1..1, to the right. turn: rad/s, to the left. Fills and returns out
//   out   { right, up, pitch, yaw, roll }: metres in the body's frame and
//         radians, to add to the camera
//   feel  1 as tuned, 0 a steady camera, more for a heavier body
//   onStep( foot, strength )   a heel lands: foot -1 left, 1 right
//
// Event bus: none of its own; the walker passes onStep on as 'footstep'.

const DEG = Math.PI / 180;
// A slow wander between -1 and 1 that never repeats to the eye: three sines out of step.
const drift = ( t, s ) => Math.sin( t * 0.71 + s ) * 0.5 + Math.sin( t * 1.13 + s * 2.1 ) * 0.3 + Math.sin( t * 1.93 + s * 0.7 ) * 0.2;

export function createGait( { feel = 1, onStep = null } = {} ) {

	const out = { right: 0, up: 0, pitch: 0, yaw: 0, roll: 0 };
	let t = 0, phase = 0, going = 0, since = 9, hit = 0, lean = 0, foot = 1;

	return {
		out,
		// The camera was put somewhere: no step in progress, nothing left of the last one.
		reset() { going = 0; lean = 0; since = 9; out.right = out.up = out.pitch = out.yaw = out.roll = 0; },
		step( dt, speed, strafe = 0, turn = 0 ) {

			if ( feel <= 0 ) return out;
			t += dt; since += dt;
			const ease = ( rate ) => 1 - Math.exp( - dt * rate );
			going += ( Math.min( 1, speed / 2.2 ) - going ) * ease( 7 ); // how much it walks, 0 to 1
			const run = Math.min( 1, Math.max( 0, ( speed - 3.6 ) / 3 ) );
			// Steps a second: 1.9 at a stroll, 2.4 at the walk, 3.4 running.
			const before = phase;
			if ( speed > 0.15 ) phase += ( 1.5 + 0.28 * speed ) * dt;
			if ( Math.floor( phase ) !== Math.floor( before ) ) { since = 0; hit = going * ( 1 + 0.9 * run ); foot = - foot; onStep?.( foot, hit ); }
			const p = phase * 2 * Math.PI;
			const shock = hit * Math.exp( - since * 13 ) * Math.sin( since * 46 ); // the heel's shock: 7 Hz, gone in 0.2 s
			const rise = 0.5 - 0.5 * Math.cos( p ); // 0 as a heel lands, 1 over the standing leg
			const sway = Math.sin( p / 2 ); // over one foot, then the other
			// rotation.z turns the head to the left: a step to the right leans the other way.
			lean += ( - strafe * 1.4 * DEG * going + Math.max( - 1, Math.min( 1, turn ) ) * 0.5 * DEG - lean ) * ease( 5 );
			const hand = 0.4 + 0.6 * going, rest = 1 - going;
			out.up = ( ( rise - 0.5 ) * ( 0.032 + 0.034 * run ) * going - shock * 0.011 + Math.sin( t * 1.5 ) * 0.0035 * rest ) * feel;
			out.right = sway * ( 0.02 + 0.012 * run ) * going * feel;
			out.pitch = ( - shock * 0.5 * DEG - Math.cos( p ) * 0.1 * DEG * going + drift( t, 1.3 ) * 0.3 * DEG * hand + Math.sin( t * 1.5 + 0.6 ) * 0.07 * DEG * rest ) * feel;
			out.yaw = ( drift( t * 0.83, 4.1 ) * 0.35 * DEG * hand + sway * 0.12 * DEG * going ) * feel;
			out.roll = ( lean - sway * ( 0.45 + 0.35 * run ) * DEG * going + drift( t * 0.9, 7.7 ) * 0.2 * DEG * hand ) * feel;
			return out;

		},
	};

}
