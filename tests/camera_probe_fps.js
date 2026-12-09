// In-page probe of a first-person walk (demo/thermes/fps.js), run by
// tests/camera_check.mjs on a page where it replaces the kit's own walk
// (the gallery, the baths). Frames are driven by hand (dt = 1/60 s).
// From each preset view, W held for 4 s in eight headings:
//   crossed  the exact ray from one eye position to the next (every 6
//            frames, 0.32 m at most) meets a surface
//   jump     the longest move in one frame. A walk covers 0.053 m. The
//            gallery's ramp hands the walker from a flight to the next at a
//            landing (gallery/walk.js), up to 0.41 m to the side: such a
//            frame is left out of `crossed` and `speed`
//   speed    over the ground, never above the walk's own 3.2 m/s plus the
//            sway of the head
//   eye      height over what lies under the eyes (exact ray down)
//   ahead    the closest surface in front of a walker who has stopped

import * as THREE from 'three/webgpu';
import { DT, stats, setup } from './camera_probe_util.js';

const FRAMES = 240, EVERY = 6, STRIDE = 0.12, // m in a frame: twice the walk's
	 DOWN = new THREE.Vector3( 0, - 1, 0 );

export async function fpsCheck( ix ) {

	const c = setup( ix );
	const { camera } = c, { fps } = ix;
	c.pose( 1.0 );
	fps.enabled = true;
	const key = ( type ) => dispatchEvent( new KeyboardEvent( type, { code: 'KeyW' } ) );
	const times = [], crossed = [];
	let walks = 0, far = 0, jump = 0, speed = 0, eyeMin = Infinity, eyeMax = 0, ahead = Infinity, jumpAt = '', low = '', high = '', close = '';
	const views = Object.keys( ix.room.views );
	for ( const name of views ) for ( let h = 0; h < 8; h ++ ) {

		ix.view( name );
		const a = h * Math.PI / 4, p = camera.position.toArray();
		fps.look( p, [ p[ 0 ] + Math.sin( a ), p[ 1 ], p[ 2 ] + Math.cos( a ) ] );
		fps.update( DT ); // the feet find the floor
		const start = camera.position.clone(), last = camera.position.clone();
		let moved = 0, handed = false;
		const was = camera.position.clone();
		key( 'keydown' );
		for ( let i = 1; i <= FRAMES; i ++ ) {

			const t0 = performance.now();
			fps.update( DT );
			times.push( performance.now() - t0 );
			const step = Math.hypot( camera.position.x - was.x, camera.position.z - was.z );
			was.copy( camera.position );
			if ( step > jump ) { jump = step; jumpAt = `${ name } ${ h * 45 } deg`; }
			if ( step > STRIDE ) handed = true;
			if ( i % EVERY ) continue;
			const seg = camera.position.clone().sub( last ), len = seg.length();
			moved = Math.hypot( seg.x, seg.z );
			if ( ! handed ) speed = Math.max( speed, moved / ( EVERY * DT ) );
			if ( len > 1e-6 && ! handed ) { const e = c.exact( last, seg.divideScalar( len ) ); if ( e && e.distance < len ) crossed.push( `${ name } ${ h * 45 } deg: ${ e.name } at ${ last.toArray().map( ( x ) => x.toFixed( 2 ) ) }` ); }
			last.copy( camera.position );
			handed = false;

		}

		key( 'keyup' );
		walks ++;
		far = Math.max( far, Math.hypot( camera.position.x - start.x, camera.position.z - start.z ) );
		const d = c.exact( camera.position, DOWN );
		if ( d ) { const at = `${ name } ${ h * 45 } deg: ${ d.name }`; if ( d.distance < eyeMin ) { eyeMin = d.distance; low = at; } if ( d.distance > eyeMax ) { eyeMax = d.distance; high = at; } }
		camera.updateMatrixWorld();
		if ( moved < 0.01 ) { const f = c.exact( camera.position, c.fwd() ); if ( f && f.distance < ahead ) { ahead = f.distance; close = `${ name } ${ h * 45 } deg: ${ f.name }`; } }

	}

	ix.view( views[ 0 ] );
	return { views: views.length, walks, far, speed, jump, jumpAt, eyeMin, low, eyeMax, high, ahead, close, crossed, ms: stats( times ) };

}
