// Woven threads as a height field: the part of the weave that the level
// (shader.js) and the relief march (core/relief.js) share.
//   cellShift   how far the threads wander from a ruled grid
//   threads     the warp and the weft that cross at a point, their crimp,
//               width and height
//   wovenHeight the height of the cloth for the march, in metres below the
//               highest thread top. Without it a thread on top neither
//               hides nor shadows the one that dives under it, and the
//               cloth reads as a flat print. Not marched: a sheer cloth
//               (its gaps are holes) and a brocade (its motif floats over
//               the ground on its own). preset.relief_march: 0 turns it off.

import { vec2, float, floor, fract, step, sqrt, mix } from 'three/tsl';
import { pick } from '../../core/lod.js';
import { valueNoise } from '../../core/hash.js';

// Positive modulo (WGSL % keeps the sign of x).
const pm = ( x, n ) => x.sub( n.mul( floor( x.div( n ) ) ) );

// Cell coordinates of the weave at p: threads are not ruled lines. A
// smooth domain warp makes each thread wander a little across its
// neighbours, a finer wobble (over one or two threads) keeps borders from
// running straight. Returns the shift, in cells.
export function cellShift( p, u ) {

	const wanderX = valueNoise( vec2( p.x.div( u.warpM ).mul( 0.15 ), p.y.div( u.slubM ) ).add( u.seed ) ).sub( 0.5 );
	const wanderY = valueNoise( vec2( p.y.div( u.weftM ).mul( 0.15 ), p.x.div( u.slubM ) ).add( u.seed.add( 4.4 ) ) ).sub( 0.5 );
	const fineX = valueNoise( vec2( p.x.div( u.warpM ).mul( 0.7 ), p.y.div( u.weftM ).mul( 0.6 ) ).add( 7.7 ) ).sub( 0.5 );
	const fineY = valueNoise( vec2( p.y.div( u.weftM ).mul( 0.7 ), p.x.div( u.warpM ).mul( 0.6 ) ).add( 1.9 ) ).sub( 0.5 );
	return vec2( wanderX.mul( 0.6 ).add( fineX.mul( 0.22 ) ), wanderY.mul( 0.6 ).add( fineY.mul( 0.22 ) ) ).mul( u.irregular );

}

// The two threads that cross at p: warp column i and weft row j, their
// crimp, width and height (thread radii; a gap is far below). Shared by
// the weave level and by the relief march (height.js), which reads it
// several times per pixel: no screen derivatives here.
export function threads( p, u, cx, cy, i, j ) {

	const fx = fract( cx ), fy = fract( cy );
	const herringOn = step( 0.5, u.herring );
	const warpUp = ( ii, jj ) => {

		const flip = float( 1 ).sub( pm( floor( ii.div( u.herring.max( 1 ) ) ), float( 2 ) ).mul( 2 ) );
		const sh = u.shift.mul( pick( herringOn, flip, float( 1 ) ) );
		return step( pm( ii.mul( sh ).add( jj ), u.repeat ), u.up.sub( 0.5 ) );

	};

	// Each thread has a height: round across its width, and a crimp along
	// its length that goes up where it is on top and down where it passes
	// under (a smooth curve between cell centres). The highest thread is
	// the one seen: the crossings come out round, as in real cloth.
	const amp = u.flatten.mul( 0.5 ).add( 0.3 ); // crimp, in thread radii
	const crimp = ( a0, a1, f ) => {

		const t = f.mul( f ).mul( float( 3 ).sub( f.mul( 2 ) ) );
		return { z: mix( a0, a1, t ), dz: a1.sub( a0 ).mul( f.mul( float( 1 ).sub( f ) ).mul( 6 ) ) };

	};
	// Warp column i, along y: crimp from the cells below and above the centre.
	const ky = floor( cy.sub( 0.5 ) ), tfy = fract( cy.sub( 0.5 ) );
	const cw = crimp( warpUp( i, ky ).mul( 2 ).sub( 1 ), warpUp( i, ky.add( 1 ) ).mul( 2 ).sub( 1 ), tfy );
	// Weft row j, along x: it is up where the warp is down.
	const kx = floor( cx.sub( 0.5 ) ), tfx = fract( cx.sub( 0.5 ) );
	const cf = crimp( float( 1 ).sub( warpUp( kx, j ).mul( 2 ) ), float( 1 ).sub( warpUp( kx.add( 1 ), j ).mul( 2 ) ), tfx );
	// Slubs: each thread swells and thins along its length.
	const slW = valueNoise( vec2( p.y.div( u.slubM ), i.mul( 1.37 ).add( u.seed ) ) ).sub( 0.5 ).mul( u.slub ).mul( 1.6 ).add( 1 );
	const slF = valueNoise( vec2( p.x.div( u.slubM ), j.mul( 1.37 ).add( 7919 ).add( u.seed ) ) ).sub( 0.5 ).mul( u.slub ).mul( 1.6 ).add( 1 );
	// Hairy edges: the width wavers over a few fiber widths.
	// Two octaves: a slow waver and frayed fiber ends.
	const fray = ( t, id ) => valueNoise( vec2( t.div( u.fiberM.mul( 12 ) ), id ) ).sub( 0.5 ).mul( 0.3 )
		.add( valueNoise( vec2( t.div( u.fiberM.mul( 2.5 ) ), id.add( 0.5 ) ) ).sub( 0.5 ).mul( 0.22 ) ).mul( u.irregular ).mul( u.fray ).add( 1 );
	const edgeW = fray( p.y, i.mul( 3.1 ) );
	const edgeF = fray( p.x, j.mul( 3.1 ).add( 50 ) );
	const fillW = u.warpFill.mul( slW ).mul( edgeW ).clamp( 0.03, 1.08 ), fillF = u.fill.mul( slF ).mul( edgeF ).clamp( 0.3, 1.08 );
	const xw = fx.mul( 2 ).sub( 1 ).div( fillW ), xf = fy.mul( 2 ).sub( 1 ).div( fillF );
	// Section profile: round for a yarn, flat on top for a slat or a ribbon.
	const round = ( x ) => mix( float( 1 ), sqrt( float( 1 ).sub( x.clamp( - 0.98, 0.98 ).pow( 2 ) ) ), u.flatten.mul( 0.85 ).add( 0.15 ) );
	// Heights in thread radii; a gap (outside the width) is far below.
	const hW = cw.z.mul( amp ).add( round( xw ) ).sub( step( 1, xw.abs() ).mul( 9 ) );
	const hF = cf.z.mul( amp ).add( round( xf ) ).sub( step( 1, xf.abs() ).mul( 9 ) );
	return { fx, fy, cw, cf, slW, slF, fillW, fillF, xw, xf, hW, hF, amp };

}

export function wovenHeight( u, p ) {

	if ( u.sheerOn || u.brocadeOn ) return null;
	// The shift moves over several threads, the ray travels about one:
	// taken once at the pixel, and the weave level draws with the same.
	const shift = cellShift( p, u ).toVar( 'ix_woven_shift' );
	const amp = u.flatten.mul( 0.5 ).add( 0.3 );
	// Thread radius in metres (the one of the slope along the thread in
	// shader.js), from the finer of the two threads.
	const rM = u.warpM.min( u.weftM ).mul( u.fill ).mul( u.flatten.mul( 0.5 ).add( 0.15 ) ).mul( 0.5 );
	// Top: a float at its highest, amp + 1 radii. Floor: a gap between
	// threads, half a radius under a thread that is fully down.
	const top = amp.add( 1 ), low = amp.add( 0.5 );
	const H = top.add( low ).mul( rM );
	const h = ( q ) => {

		const cx = q.x.div( u.warpM ).add( shift.x ), cy = q.y.div( u.weftM ).add( shift.y );
		const T = threads( q, u, cx, cy, floor( cx ), floor( cy ) );
		return T.hW.max( T.hF ).max( low.negate() ).sub( top ).mul( rM );

	};
	// Same short budget as the knit (knit/height.js): 9 samples.
	return { H, h, shift, steps: 4, shadowSteps: 2, refine: 2, fade: [ 3.0, 8.0 ], secant: true, dither: true, ownNormal: true, ownAO: true, shadow: 0.7 };

}
