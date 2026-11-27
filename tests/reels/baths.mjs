// The baths showcase (tests/reel.mjs): a walk from the dark vestibule into
// the hall, the dome, an alcove and its mosaic, the fountain, then the whale
// passing the aquarium window.
// The page's clock is set from the film's time: the whale is at the middle
// of the window at 42 s (its loop puts it there at clock 22.5).
// The path keeps to the floor a walker can stand on: round the pool, clear
// of the columns. Under 1.5 m/s everywhere.
export const url = '/thermes.html?fullres&nofly';
export const seconds = Number( process.env.REEL_SECONDS ?? 63 );
export const title = { text: 'Infinitex', sub: 'The baths: a temple, a whale, light baked into the stone', seconds: 4.5 };
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [
	[ 5.5, 10.5, 'A hall 44 m wide under its dome' ],
	[ 11.5, 17.5, 'Aventurine glass: gold flakes held at five depths' ],
	[ 18.5, 24, 'Basalt, marble and mosaic, lit by baked bounce light' ],
	[ 26, 31, 'A fountain: veils of water, rings and foam' ],
	[ 34, 40, 'Behind 45 cm of acrylic' ],
	[ 41, 49, 'A humpback whale, 17 m' ],
];

export function setup( ix ) {

	// [ time, eye, look at ]
	window.__path = [
		[ 0, [ 0, 1.7, 30.5 ], [ 0, 6, 0 ] ],
		[ 9, [ 0, 1.7, 17.5 ], [ 0, 12, - 4 ] ],
		[ 13, [ 0, 1.7, 15 ], [ 0, 36, 0 ] ],
		[ 17, [ 3, 1.7, 14.5 ], [ 10, 30, - 6 ] ],
		[ 20.5, [ 9, 1.7, 13.5 ], [ 11.7, 3.2, 20.3 ] ],
		[ 25, [ 12.5, 1.7, 10.5 ], [ 19, 2.5, 11 ] ],
		[ 29, [ 9.8, 1.7, 6.5 ], [ 0, 1.8, 0 ] ],
		[ 31.5, [ 11.2, 1.7, - 2 ], [ 2, 3, - 8 ] ],
		[ 34.5, [ 6.5, 1.7, - 10 ], [ 6, 6, - 22 ] ],
		[ 42, [ 0, 1.7, - 13.5 ], [ 0, 6.5, - 24 ] ],
		[ 52, [ - 3, 1.7, - 12.5 ], [ - 9, 6, - 23 ] ],
		[ 60, [ - 11, 1.7, - 4 ], [ 2, 7, - 22 ] ],
		[ 64, [ - 11.5, 1.7, - 3 ], [ 2, 7.5, - 22 ] ],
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
	const eye = at( 1 );
	eye[ 1 ] = 1.7;
	ix.setTime( t - 19.5 ); // the whale at the middle of the window at 42 s
	ix.fps.look( eye, at( 2 ) );

}
