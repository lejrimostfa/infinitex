// The baths showcase (tests/reel.mjs): a walk from the dark vestibule into
// the hall, the dome and its glass fish, the paintings, then up to the
// aquarium's glass, where the whale comes out of the blue and passes.
// No captions: the title card, the walk, the link.
//
// The camera is driven as a walker is: where the feet are, and where the
// head turns (a heading and a tilt, each eased on its own). Aiming at a
// point that slides through space made the head snap round when the point
// passed overhead.
// The whale waits out of sight until someone walks up to the glass
// (thermes/tank.js). The film sets its place itself, from the moment the
// camera crosses that line (39.7 s), so every render is the same.
// The path keeps to the floor a walker can stand on: round the pool, clear
// of the columns, then along the glass at arm's length. Under 1.6 m/s.
export const url = '/thermes.html?fullres&nofly';
export const seconds = Number( process.env.REEL_SECONDS ?? 86 );
export const title = { text: 'Infinitex', sub: 'The baths', seconds: 4 };
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [];

export function setup( ix ) {

	ix.camera.fov = 52; ix.camera.updateProjectionMatrix(); // a longer lens: far things keep their size
	// [ time, x, z, heading, tilt ] in degrees. Heading 0 looks north (the aquarium), -90 east, 90 west, 180 south.
	window.__path = [
		[ 0, 0, 30.5, 0, 6 ],
		[ 9, 0, 17.5, 0, 22 ],
		[ 13.5, 0, 15, 0, 58 ],
		[ 18, 2, 14.5, - 25, 50 ],
		[ 22.5, 6, 11, - 98, 26 ],
		[ 27.5, 9.5, 9.5, - 117, 36 ],
		[ 31.5, 11, 5, - 62, 16 ],
		[ 35.5, 11.4, 0, 14, 6 ],
		[ 40, 11.5, - 6.2, - 8, 10 ],
		[ 46, 9.5, - 15.5, - 62, 14 ],
		[ 54, 6, - 18.8, - 62, 20 ],
		[ 64, 0, - 20, 0, 28 ],
		[ 72, - 5, - 19.3, 60, 22 ],
		[ 79, - 7, - 17.5, 172, 12 ],
		[ 86, - 7.6, - 16.4, 186, 15 ],
		[ 90, - 7.8, - 16.2, 188, 15 ],
	];

}

export function pose( ix, t ) {

	// A smooth curve through the keys (Catmull-Rom, tangents by time so the speed is continuous).
	const K = window.__path;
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
	const x = at( 1 ), z = at( 2 ), D = Math.PI / 180;
	let heading = at( 3 ) * D, tilt = at( 4 ) * D;
	ix.setTime( t );
	if ( ix.tank ) {

		// The whale leaves its hiding place when the camera reaches the glass, at 39.7 s.
		ix.tank.lap = ix.tank.PARK + Math.max( 0, t - 39.7 );
		// The head follows it while it passes (by its own heading and tilt), then lets go.
		const w = ix.tank.whale.position, dx = w.x - x, dy = w.y + 2 - 1.7, dz = w.z - z;
		const s = Math.min( 1, Math.max( 0, ( t - 47 ) / 6 ) ) * Math.min( 1, Math.max( 0, ( 78 - t ) / 6 ) ), k = s * s * ( 3 - 2 * s );
		let turn = Math.atan2( - dx, - dz ) - heading;
		turn = Math.atan2( Math.sin( turn ), Math.cos( turn ) ); // the short way round
		heading += turn * k;
		tilt += ( Math.min( 0.75, Math.atan2( dy, Math.hypot( dx, dz ) ) ) - tilt ) * k;

	}

	const c = Math.cos( tilt );
	ix.fps.look( [ x, 1.7, z ], [ x - Math.sin( heading ) * c * 10, 1.7 + Math.sin( tilt ) * 10, z - Math.cos( heading ) * c * 10 ] );

}
