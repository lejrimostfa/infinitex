// The last two keys of a tour's flight (tour.js): they bring the camera in
// along the first close shot's `from`, slowing down, and end exactly where
// that shot starts (bench.js, closeUp: `far` out, drifted 1 cm sideways).
// So the flight hands over to the close shots without a jump or a jolt.
//   leadIn( subject, far, T ) -> [ [ T - 3, ...camera, ...look ], [ T, ...camera, ...look ] ]

export function leadIn( { at, from }, far, T ) {

	const l = Math.hypot( ...from ), n = from.map( ( v ) => v / l );
	const sl = Math.hypot( n[ 2 ], n[ 0 ] ) || 1, side = [ n[ 2 ] / sl, 0, - n[ 0 ] / sl ], drift = - 0.5 * 0.07 * 0.3; // closeUp at its first frame
	const key = ( t, d, k ) => [ t, ...at.map( ( v, i ) => v + n[ i ] * d + side[ i ] * drift * k ), ...at.map( ( v, i ) => v + side[ i ] * drift * 0.6 * k ) ];
	return [ key( T - 3, far + 0.3, 0 ), key( T, far, 1 ) ];

}
