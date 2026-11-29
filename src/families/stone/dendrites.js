// Manganese dendrites: water carrying manganese seeps from a joint into
// the bedding plane and leaves black oxide trees, a few mm to 2 cm tall,
// that branch like ferns (they are a diffusion pattern, never a fossil).
//   joints  straight hairlines every 1.6 layer_mm, across the beds
//   trees   rooted on a joint, on both sides, one per 0.55 of the tallest
//           height (0.35 layer_mm); seven levels of branches, each shorter
//           and thinner, from 0.3 mm at the foot; a brown stain along
//           the joint, where the water stood
// A tree is a folded segment: at each level the frame moves halfway up the
// branch, mirrors across it and turns, so one distance test draws every
// branch of that level. A branch thinner than a pixel is dimmed by its
// true width (thin, core/states_shape.js), so its mean cover is kept.
// Compiled only when the preset has dendrites > 0.

import { vec2, float, floor, fract, cos, sin, step, max, smoothstep } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';
import { dir2, fbm } from './common.js';

const LEVELS = 7;

// Cover of one tree. P: meters, root at the origin, growing along +y.
function tree( P, H, h, fp ) {

	let q = P, len = H.mul( 0.42 ), w = float( 1.5e-4 ), cov = float( 0 );
	for ( let i = 0; i < LEVELS; i ++ ) {

		const d = vec2( q.x, q.y.sub( q.y.clamp( 0, len ) ) ).length();
		cov = max( cov, thin( d, w, fp ) );
		// Next level: halfway up, lean a little, mirror, turn 25 to 45 degrees.
		const lean = h.x.sub( 0.5 ).mul( 0.5 / ( i + 1 ) );
		const a = h.y.mul( 0.3 ).add( 0.45 + 0.03 * i );
		const m = vec2( q.x.add( lean.mul( len ) ).abs(), q.y.sub( len.mul( 0.5 ) ) );
		const c = cos( a ), s = sin( a );
		q = vec2( m.x.mul( c ).sub( m.y.mul( s ) ), m.x.mul( s ).add( m.y.mul( c ) ) ).toVar();
		len = len.mul( h.z.mul( 0.1 ).add( 0.7 ) );
		w = w.mul( 0.74 );

	}

	return cov;

}

export function dendrites( p, fp, u ) {

	if ( ! ( u.dendrites.value > 0 ) ) return { cov: float( 0 ), crack: float( 0 ), stain: float( 0 ) };
	const s = u.seed, J = u.layerM.mul( 1.6 ), Hm = u.layerM.mul( 0.35 );
	const cd = dir2( u.angle.add( 1.25 ) ), cn = vec2( cd.y.negate(), cd.x );
	// Joint rows, each a little off straight.
	const x = p.dot( cd ).toVar();
	const r = p.dot( cn ).add( fbm( p, J.mul( 0.7 ), fp, 2, 12 ).sub( 0.5 ).mul( J ).mul( 0.12 ) ).div( J ).add( 0.47 );
	const ji = floor( r );
	const y = fract( r ).sub( 0.5 ).mul( J ).toVar(); // signed distance to the joint
	const ya = y.abs().toVar(), sd = step( 0, y );
	const crack = thin( ya, float( 3e-5 ), fp );
	// The trees wander: a warp a tenth of their height.
	const wq = wrapCoord( p.div( Hm.mul( 0.25 ) ) );
	const warp = vec2( valueNoise( wq.add( 3.1 ) ), valueNoise( wq.add( 8.6 ) ) ).sub( 0.5 ).mul( Hm ).mul( 0.1 ).toVar();
	const cell = Hm.mul( 0.55 ), ci = floor( x.div( cell ) ).toVar();
	const T = gate( ya.lessThan( Hm.mul( 1.5 ) ).and( fadeOn( 2e-4, fp, 0.5 ) ), { cov: 0 }, () => {

		let cov = float( 0 );
		for ( let o = - 1; o <= 1; o ++ ) {

			const id = ci.add( o );
			const h = hash3( vec2( id, ji.mul( 2 ).add( sd ) ).add( s.mul( 1.3 ) ) );
			const k = hash3( vec2( id.add( 31.7 ), ji.mul( 2 ).add( sd ) ) );
			const H = Hm.mul( k.x.mul( 0.75 ).add( 0.25 ) );
			const P = vec2( x.sub( id.add( 0.5 ).add( k.y.sub( 0.5 ).mul( 0.6 ) ).mul( cell ) ), ya ).add( warp );
			cov = max( cov, tree( P, H, h, fp ).mul( step( k.z, u.dendrites ) ) );

		}

		return { cov };

	}, [ fp, x, ya, ci, warp ] );
	const stain = smoothstep( Hm.mul( 0.35 ), 0.0, ya ).mul( valueNoise( wrapCoord( p.div( Hm.mul( 0.4 ) ) ).add( 5.5 ) ) ).mul( 0.3 ).mul( u.dendrites );
	// The trees fade with the footprint as their gate does (same 0.5 px).
	return { cov: T.cov.mul( fadeIn( float( 2e-4 ), fp, 0.5, 1.5 ) ).max( crack.mul( 0.6 ) ), crack, stain };

}
