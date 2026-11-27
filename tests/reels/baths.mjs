// The baths showcase (tests/reel.mjs): a walk from the dark vestibule into
// the hall, the dome, the paintings, the fountain, then up to the aquarium's
// glass, where the whale comes out of the blue.
// The whale waits out of sight until someone walks up to the glass
// (thermes/tank.js). The film sets its place itself, from the moment the
// camera crosses that line (39.7 s), so every render is the same.
// The path keeps to the floor a walker can stand on: round the pool, clear
// of the columns. Under 1.6 m/s everywhere.
export const url = '/thermes.html?fullres&nofly';
export const seconds = Number( process.env.REEL_SECONDS ?? 84 );
export const title = { text: 'Infinitex', sub: 'The baths: a temple, a whale, light baked into the stone', seconds: 4.5 };
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [
	[ 5.5, 10.5, 'A hall 44 m wide under its dome' ],
	[ 11.5, 17, 'Aventurine glass: gold flakes held at five depths' ],
	[ 20, 26, 'Seven impressionist canvases in gilded baroque frames' ],
	[ 27.5, 33, 'Linen weave, impasto, varnish, gold leaf: procedural materials' ],
	[ 35, 40, 'A fountain: veils of water, rings and foam' ],
	[ 42, 48, 'An aquarium wall 64 m long and 20 m high' ],
	[ 51, 58, 'Walk up to the glass, and it comes' ],
	[ 62, 71, 'A whale, 40 m' ],
	[ 76, 82, 'The water throws a moving net of light into the hall' ],
];

export function setup( ix ) {

	// [ time, eye, look at ]. From 47 s to 77 s the camera looks at the whale itself.
	window.__path = [
		[ 0, [ 0, 1.7, 30.5 ], [ 0, 6, 0 ] ],
		[ 9, [ 0, 1.7, 17.5 ], [ 0, 12, - 4 ] ],
		[ 13, [ 0, 1.7, 15 ], [ 0, 36, 0 ] ],
		[ 17, [ 3, 1.7, 14.5 ], [ 10, 30, - 6 ] ],
		[ 21, [ 6, 1.7, 11 ], [ 17.3, 8.3, 13.5 ] ],
		[ 26, [ 9.5, 1.7, 9.5 ], [ 17.3, 8.3, 13.5 ] ],
		[ 30, [ 11, 1.7, 5.5 ], [ 21.5, 9, 4.6 ] ],
		[ 34, [ 11.3, 1.7, 0 ], [ 0, 1.8, 0 ] ],
		[ 40, [ 10, 1.7, - 6.2 ], [ 4, 8, - 30 ] ],
		[ 46, [ 5, 1.7, - 11 ], [ 10, 9, - 30 ] ],
		[ 56, [ 0, 1.7, - 12 ], [ 6, 9, - 30 ] ],
		[ 66, [ - 4, 1.7, - 11.5 ], [ - 6, 9, - 30 ] ],
		[ 74, [ - 7, 1.7, - 12.5 ], [ - 14, 9, - 30 ] ],
		[ 80, [ - 7.5, 1.7, - 13 ], [ 4, 9, 22 ] ],
		[ 86, [ - 8, 1.7, - 13.3 ], [ 6, 9, 22 ] ],
	];

}

export function pose( ix, t ) {

	// A smooth curve through the keys (Catmull-Rom on the eye and on the look-at point).
	const K = window.__path;
	let i = 0;
	while ( i < K.length - 2 && t > K[ i + 1 ][ 0 ] ) i ++;
	const k0 = K[ Math.max( 0, i - 1 ) ], k1 = K[ i ], k2 = K[ i + 1 ], k3 = K[ Math.min( K.length - 1, i + 2 ) ];
	const u = Math.min( 1, Math.max( 0, ( t - k1[ 0 ] ) / ( k2[ 0 ] - k1[ 0 ] ) ) );
	const at = ( j ) => k1[ j ].map( ( _, c ) => {

		const p0 = k0[ j ][ c ], p1 = k1[ j ][ c ], p2 = k2[ j ][ c ], p3 = k3[ j ][ c ];
		// Tangents by time, so the speed is continuous through a key.
		const m1 = ( p2 - p0 ) / Math.max( 1e-6, k2[ 0 ] - k0[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] ), m2 = ( p3 - p1 ) / Math.max( 1e-6, k3[ 0 ] - k1[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] );
		const u2 = u * u, u3 = u2 * u;
		return ( 2 * u3 - 3 * u2 + 1 ) * p1 + ( u3 - 2 * u2 + u ) * m1 + ( - 2 * u3 + 3 * u2 ) * p2 + ( u3 - u2 ) * m2;

	} );
	const eye = at( 1 ), look = at( 2 );
	eye[ 1 ] = 1.7;
	ix.setTime( t );
	if ( ix.tank ) {

		// The whale leaves its hiding place when the camera reaches the glass, at 39.7 s.
		ix.tank.lap = ix.tank.PARK + Math.max( 0, t - 39.7 );
		// The camera follows it while it passes, then turns back to the hall.
		const w = ix.tank.whale.position, x = Math.min( 1, Math.max( 0, ( t - 46 ) / 5 ) ) * Math.min( 1, Math.max( 0, ( 78 - t ) / 5 ) ), k = x * x * ( 3 - 2 * x );
		look[ 0 ] += ( w.x - look[ 0 ] ) * k; look[ 1 ] += ( w.y + 1 - look[ 1 ] ) * k; look[ 2 ] += ( w.z - look[ 2 ] ) * k;

	}

	ix.fps.look( eye, look );

}
