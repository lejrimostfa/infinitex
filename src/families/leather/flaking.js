// Faux leather flaking (shader.js): the PU coat peels off in patches and
// shows its woven backing; the torn coat edge is lifted.
// Returns { peel, lip, sB, backing }: where the coat is gone, its lifted
// edge, the slope and the colour of the backing.
// Skipped when flaking is off: peel and lip are zero, so the backing is
// never seen.
// No derivative here: fp is taken by shader.js before the gate.

import { vec2, vec3, float, floor, fract, clamp, smoothstep, step, mix } from 'three/tsl';
import { fadeIn, gate, pick } from '../../core/lod.js';
import { valueNoise } from '../../core/hash.js';

export function flaking( p, fp, u ) {

	return gate( u.flaking.greaterThanEqual( 0.001 ), { peel: 0, lip: 0, sB: [ 0, 0 ], backing: [ 0, 0, 0 ] }, () => {

		const fq2 = p.div( u.crackM.mul( 2.5 ) ).add( 5.1 );
		const pn = valueNoise( fq2 ).mul( 0.7 ).add( valueNoise( fq2.mul( 4.3 ) ).mul( 0.3 ) );
		const pth = float( 1 ).sub( u.flaking.mul( 0.45 ) );
		const on = step( 0.001, u.flaking );
		// Antialiased border: the noise changes by about 1 per noise cell.
		const pxN = u.crackM.mul( 2.5 ).div( fp ).mul( 0.6 );
		const peel = clamp( pn.sub( pth ).mul( pxN ).add( 0.5 ), 0, 1 ).mul( on ).toVar();
		const lip = float( 1 ).sub( smoothstep( 0.0, 0.03, pth.sub( pn ) ) ).mul( float( 1 ).sub( peel ) ).mul( on );
		const bq = p.div( 4.5e-4 );
		const bfx = fract( bq.x ).sub( 0.5 ), bfy = fract( bq.y ).sub( 0.5 );
		const warpUp = step( 0.5, fract( floor( bq.x ).add( floor( bq.y ) ).mul( 0.5 ) ) );
		const wB = fadeIn( float( 4.5e-4 ), fp, 2.0, 5.0 );
		const sB = vec2( pick( warpUp, bfx.mul( - 1.2 ), float( 0 ) ), pick( warpUp, float( 0 ), bfy.mul( - 1.2 ) ) ).mul( wB );
		const backing = vec3( 0.55, 0.5, 0.42 ).mul( mix( float( 0.85 ), float( 1 ).sub( pick( warpUp, bfx.abs(), bfy.abs() ).mul( 0.6 ) ), wB ) );
		return { peel, lip, sB, backing };

	}, [ p, fp ] );

}
