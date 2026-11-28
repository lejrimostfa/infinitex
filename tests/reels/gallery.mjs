// The gallery showcase (tests/reel.mjs): out of the dark corridor into the
// hall, up the sculpture with the eyes, down the steps into the water and
// under its point, across to the stained glass, then two views from the
// ramp: half way up, and from the belvedere 30 m up.
// It follows the baths' film (tests/reels/baths.mjs): no title card, the link at the end.
//
// Three shots, cut. In each the camera is driven as a walker is: where the
// eye is, a heading and a tilt, each eased on its own. The page's own
// walker is switched off (it would put the eye back on the floor).
// Under 1.6 m/s everywhere.
export const url = '/gallery.html?fullres&nodof&fullsculpture';
export const seconds = Number( process.env.REEL_SECONDS ?? 94 );
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [];

export function setup( ix ) {

	ix.fps.enabled = false;
	// Each shot: [ time, x, eye height, z, heading, tilt ] in degrees. Heading 0 looks north, -90 east, 90 west, 180 south.
	window.__shots = [
		// The floor: the corridor, the hall, the steps, under the point, the glass.
		[ [ 0, 0, 1.7, 21.5, 0, 3 ], [ 6, 0, 1.7, 14.5, 0, 8 ], [ 11, 0, 1.7, 11.6, 0, 34 ], [ 16, 0, 1.7, 10.4, 0, 66 ], [ 20, 0, 1.7, 10.2, 0, 72 ], [ 25, 0, 1.1, 7.4, 0, 40 ], [ 31, 0.7, 1.1, 2.4, 0, 78 ], [ 36, 0.6, 1.1, 0.9, 0, 86 ], [ 39, 0.6, 1.1, 0.9, 30, 86 ], [ 45, - 6, 1.1, 1, 90, 14 ], [ 49, - 8.6, 1.45, 1.6, 40, 22 ], [ 54, - 10.6, 1.7, 6, - 60, 42 ], [ 56, - 10.8, 1.7, 6.4, - 62, 44 ] ],
		// Half way up, on the west face: the void below, then the middle of the sculpture at eye level.
		[ [ 56, - 10.38, 20.3, - 7.52, - 140, - 22 ], [ 63, - 10.1, 21.4, - 2.0, - 105, - 4 ], [ 72, - 9.83, 22.5, 3.51, - 80, 26 ] ],
		// The last flight and the belvedere: down the sculpture to the water, then up to the lantern.
		[ [ 72, 7.96, 29.9, - 0.29, 70, 6 ], [ 79, 7.71, 30.9, - 4.29, 100, - 16 ], [ 84, 7.5, 31.7, - 7.5, 135, - 28 ], [ 90, 7.5, 31.7, - 7.5, 135, 16 ], [ 95, 7.5, 31.7, - 7.5, 136, 18 ] ],
	];

}

export function pose( ix, t ) {

	// The shot this frame is in, then a smooth curve through its keys (Catmull-Rom, tangents by time).
	const K = window.__shots.find( ( s ) => t < s[ s.length - 1 ][ 0 ] ) ?? window.__shots[ window.__shots.length - 1 ];
	let i = 0;
	while ( i < K.length - 2 && t > K[ i + 1 ][ 0 ] ) i ++;
	const k0 = K[ Math.max( 0, i - 1 ) ], k1 = K[ i ], k2 = K[ i + 1 ], k3 = K[ Math.min( K.length - 1, i + 2 ) ];
	const u = Math.min( 1, Math.max( 0, ( t - k1[ 0 ] ) / ( k2[ 0 ] - k1[ 0 ] ) ) );
	const at = ( c ) => {

		const p0 = k0[ c ], p1 = k1[ c ], p2 = k2[ c ], p3 = k3[ c ];
		const m1 = ( p2 - p0 ) / Math.max( 1e-6, k2[ 0 ] - k0[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] ), m2 = ( p3 - p1 ) / Math.max( 1e-6, k3[ 0 ] - k1[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] );
		const u2 = u * u, u3 = u2 * u;
		return ( 2 * u3 - 3 * u2 + 1 ) * p1 + ( u3 - 2 * u2 + u ) * m1 + ( - 2 * u3 + 3 * u2 ) * p2 + ( u3 - u2 ) * m2;

	};
	const x = at( 1 ), y = at( 2 ), z = at( 3 ), D = Math.PI / 180, heading = at( 4 ) * D, tilt = Math.min( 88, at( 5 ) ) * D, c = Math.cos( tilt );
	ix.setTime( t );
	ix.camera.position.set( x, y, z );
	ix.camera.rotation.set( tilt, heading, 0, 'YXZ' );
	ix.controls.target.set( x - Math.sin( heading ) * c * 6, y + Math.sin( tilt ) * 6, z - Math.cos( heading ) * c * 6 );

}
