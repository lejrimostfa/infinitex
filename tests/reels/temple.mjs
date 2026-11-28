// The temple's film (tests/reel.mjs): one walk through both rooms.
//   0 to 79 s      the baths: the hall, the dome, the paintings, the whale at the glass (as tests/reels/baths.mjs)
//   79 to 106 s    back round the pool to the vestibule
//   106 to 157 s   the corridor: the worlds are swapped half way, the bronze doors open, the gallery's passage
//   157 to 245 s   the gallery: the floor, then two cuts, half way up the ramp and the belvedere (as tests/reels/gallery.mjs)
// The camera is posed, not walked (window.__ix.filming): its place and its
// head (a heading and a tilt) follow keys. A walking body is added on top
// (thermes/gait.js, at 0.7): steps and a handheld drift, from the speed of the path.
// Render: IX_BASE=... REEL_QUERY=notaa REEL_RATIO=2 node tests/reel.mjs tests/reels/temple.mjs out/temple.mp4
export const url = '/temple.html?fullres&nofly';
export const seconds = Number( process.env.REEL_SECONDS ?? 245 );
export const title = { text: 'Infinitex', sub: 'The temple', seconds: 4 };
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [];

export async function setup( ix ) {

	// The gallery's light is baked behind the baths: wait for it, then take both cameras.
	await new Promise( ( done ) => { const wait = setInterval( () => { if ( ix.lit ) { clearInterval( wait ); done(); } }, 250 ); } );
	ix.filming = true;
	ix.fov.baths = 52; // a longer lens: far things keep their size
	ix.gallery.renderer.setPixelRatio( ix.baths.renderer.getPixelRatio() );
	const { createGait } = await import( '/demo/thermes/gait.js' );
	window.__gait = createGait( { feel: 0.7 } );
	const L = ix.corridor.length;
	// The baths: [ time, x, z, heading, tilt ] in degrees. Heading 0 looks north (the aquarium), 90 west, 180 south.
	window.__baths = [
		[ 0, 0, 30.5, 0, 6 ], [ 9, 0, 17.5, 0, 22 ], [ 13.5, 0, 15, 0, 58 ], [ 18, 2, 14.5, - 25, 50 ], [ 22.5, 6, 11, - 98, 26 ], [ 27.5, 9.5, 9.5, - 117, 36 ],
		[ 31.5, 11, 5, - 62, 16 ], [ 35.5, 11.4, 0, 14, 6 ], [ 40, 11.5, - 6.2, - 8, 10 ], [ 46, 9.5, - 15.5, - 62, 14 ], [ 54, 6, - 18.8, - 62, 20 ], [ 64, 0, - 20, 0, 28 ],
		[ 72, - 5, - 19.3, 60, 22 ], [ 79, - 7, - 17.5, 172, 12 ],
		// Back round the pool, west of it, to the door.
		[ 84.5, - 12, - 8, 156, 8 ], [ 89.5, - 13.6, 2, 176, 10 ], [ 94.5, - 10, 12, 204, 8 ], [ 98.5, - 4.2, 17.4, 222, 6 ], [ 101.5, - 0.6, 21.4, 196, 5 ], [ 104, 0, 26, 180, 6 ], [ 106, 0, 30.3, 180, 7 ], [ 108, 0, 34, 180, 7 ],
	];
	// The corridor: [ time, metres along it ]. It slows before the doors, and again in the gallery's passage.
	window.__corridor = [ [ 104, - 5 ], [ 106, - 0.65 ], [ 110, 7.5 ], [ 136, 67 ], [ 142, 75.5 ], [ 149, 83.3 ], [ 157, L + 8.5 ], [ 162, L + 11.4 ] ];
	// The gallery, in its own frame: three shots, [ time, x, eye height, z, heading, tilt ]. The first goes on from the corridor.
	const T = 157 - 6;
	window.__gallery = [
		[ [ 0, 0, 1.7, 21.5, 0, 3 ], [ 6, 0, 1.7, 14.5, 0, 8 ], [ 11, 0, 1.7, 11.6, 0, 34 ], [ 16, 0, 1.7, 10.4, 0, 66 ], [ 20, 0, 1.7, 10.2, 0, 72 ], [ 25, 0, 1.1, 7.4, 0, 40 ], [ 31, 0.7, 1.1, 2.4, 0, 78 ], [ 36, 0.6, 1.1, 0.9, 0, 86 ], [ 39, 0.6, 1.1, 0.9, 30, 86 ], [ 45, - 6, 1.1, 1, 90, 14 ], [ 49, - 8.6, 1.45, 1.6, 40, 22 ], [ 54, - 10.6, 1.7, 6, - 60, 42 ], [ 56, - 10.8, 1.7, 6.4, - 62, 44 ] ],
		[ [ 56, - 10.38, 20.3, - 7.52, - 140, - 22 ], [ 63, - 10.1, 21.4, - 2.0, - 105, - 4 ], [ 72, - 9.83, 22.5, 3.51, - 80, 26 ] ],
		[ [ 72, 7.96, 29.9, - 0.29, 70, 6 ], [ 79, 7.71, 30.9, - 4.29, 100, - 16 ], [ 84, 7.5, 31.7, - 7.5, 135, - 28 ], [ 90, 7.5, 31.7, - 7.5, 135, 16 ], [ 95, 7.5, 31.7, - 7.5, 136, 18 ] ],
	].map( ( shot ) => shot.map( ( k ) => [ k[ 0 ] + T, ...k.slice( 1 ) ] ) );
	window.__was = null;

}

export function pose( ix, t, dt ) {

	// A smooth curve through keys [ time, ...values ] (Catmull-Rom, tangents by time): the values at t.
	const along = ( K, t ) => {

		let i = 0;
		while ( i < K.length - 2 && t > K[ i + 1 ][ 0 ] ) i ++;
		const k0 = K[ Math.max( 0, i - 1 ) ], k1 = K[ i ], k2 = K[ i + 1 ], k3 = K[ Math.min( K.length - 1, i + 2 ) ];
		const u = Math.min( 1, Math.max( 0, ( t - k1[ 0 ] ) / ( k2[ 0 ] - k1[ 0 ] ) ) ), u2 = u * u, u3 = u2 * u;
		return k1.slice( 1 ).map( ( p1, c ) => {

			const p0 = k0[ c + 1 ], p2 = k2[ c + 1 ], p3 = k3[ c + 1 ];
			const m1 = ( p2 - p0 ) / Math.max( 1e-6, k2[ 0 ] - k0[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] ), m2 = ( p3 - p1 ) / Math.max( 1e-6, k3[ 0 ] - k1[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] );
			return ( 2 * u3 - 3 * u2 + 1 ) * p1 + ( u3 - 2 * u2 + u ) * m1 + ( - 2 * u3 + 3 * u2 ) * p2 + ( u3 - u2 ) * m2;

		} );

	};
	const D = Math.PI / 180, G = ix.shift;
	// Where the eyes are and where the head turns, in the baths' frame until the gallery, then in the gallery's.
	let x, y = 1.7, z, heading, tilt, frame = 'baths';
	if ( t < 105 ) {

		[ x, z, heading, tilt ] = along( window.__baths, t ); heading *= D; tilt *= D;
		// The whale leaves its hiding place when the camera reaches the glass, at 39.7 s. The head follows it while it passes.
		const tank = ix.baths.tank;
		if ( tank ) {

			tank.lap = tank.PARK + Math.max( 0, t - 39.7 );
			const w = tank.whale.position, dx = w.x - x, dy = w.y + 2 - 1.7, dz = w.z - z;
			const s = Math.min( 1, Math.max( 0, ( t - 47 ) / 6 ) ) * Math.min( 1, Math.max( 0, ( 78 - t ) / 6 ) ), k = s * s * ( 3 - 2 * s );
			let turn = Math.atan2( - dx, - dz ) - heading;
			turn = Math.atan2( Math.sin( turn ), Math.cos( turn ) );
			heading += turn * k;
			tilt += ( Math.min( 0.75, Math.atan2( dy, Math.hypot( dx, dz ) ) ) - tilt ) * k;

		}

	} else if ( t < 157 ) {

		// Down the corridor's middle, the head on a point 7 m ahead and a little up the vault.
		const [ s ] = along( window.__corridor, t ), p = ix.corridor.at( s ), q = ix.corridor.at( s + 7 );
		x = p.x; z = p.z; heading = Math.atan2( - ( q.x - p.x ), - ( q.z - p.z ) ); tilt = 7 * D;

	} else {

		frame = 'gallery';
		const K = window.__gallery.find( ( s ) => t < s[ s.length - 1 ][ 0 ] ) ?? window.__gallery[ window.__gallery.length - 1 ];
		[ x, y, z, heading, tilt ] = along( K, t ); heading *= D; tilt = Math.min( 88, tilt ) * D;

	}

	ix.baths.setTime( t ); ix.gallery.setTime( t );
	// The body: steps and a handheld drift from the speed of the path. A cut starts a new walk.
	const was = window.__was, gx = frame === 'gallery' ? x + G.x : x, gz = frame === 'gallery' ? z + G.z : z;
	let roll = 0;
	if ( was && dt > 0 && Math.hypot( gx - was.x, gz - was.z, y - was.y ) < 1.5 ) {

		let turn = heading - was.heading; turn = Math.atan2( Math.sin( turn ), Math.cos( turn ) );
		const g = window.__gait.step( dt, Math.min( 3, Math.hypot( gx - was.x, gz - was.z ) / dt ), 0, turn / dt );
		x += Math.cos( heading ) * g.right; z -= Math.sin( heading ) * g.right; y += g.up; heading += g.yaw; tilt += g.pitch; roll = g.roll;

	} else window.__gait.reset();
	window.__was = { x: gx, y, z: gz, heading };

	// Into the world that is shown, in its own frame.
	const world = ix.world(), api = ix[ world ], ox = world === frame ? 0 : world === 'gallery' ? - G.x : G.x, oz = world === frame ? 0 : world === 'gallery' ? - G.z : G.z, c = Math.cos( tilt );
	api.camera.position.set( x + ox, y, z + oz );
	api.camera.rotation.set( tilt, heading, roll, 'YXZ' );
	api.controls.target.set( x + ox - Math.sin( heading ) * c * 6, y + Math.sin( tilt ) * 6, z + oz - Math.cos( heading ) * c * 6 );

}
