// Offset print on paper: a picture (the landscape of landscape.js, one per
// size_mm) broken into four screens of dots, cyan, magenta, yellow, black.
//   L0 picture   from afar the dots blend: each ink is its tone
//   L1 screens   one grid of dots per ink (feature_mm apart), turned 15,
//                75, 0 and 45 degrees so they never line up: the rosette.
//                A dot grows with the tone until dots join, then the
//                paper is left in round holes
//   L1 register  each plate sits a little off the others (amount): colour
//                fringes at every edge of the picture
//   L2 ink       a film soaked into the fibres: ragged dot edges
// Inks subtract: the paper shows through the product of their tints.
// A screen finer than two pixels hands over its tone.

import { vec2, vec3, float, fract, cos, sin, clamp, max, mix } from 'three/tsl';
import { fadeIn, fadeOn, gate, surfaceGradient } from '../../core/lod.js';
import { valueNoise, wrapCoord } from '../../core/hash.js';
import { landscape } from './landscape.js';

const INKS = [ [ 15, [ 0.0, 0.48, 0.78 ] ], [ 75, [ 0.82, 0.02, 0.36 ] ], [ 0, [ 0.97, 0.86, 0.02 ] ], [ 45, [ 0.03, 0.03, 0.035 ] ] ];

export function buildHalftone( p, fp, u ) {

	const D = u.sizeM, T = u.featureM;
	const q = fract( p.div( D ) );
	// A white margin around each picture.
	const m = q.x.min( q.x.oneMinus() ).min( q.y.min( q.y.oneMinus() ) );
	const frame = clamp( m.sub( 0.035 ).mul( D ).div( fp ).add( 0.5 ), 0, 1 );
	const img = landscape( q.sub( 0.035 ).div( 0.93 ) );
	// Separation: black takes most of the grey, the three colours the rest.
	const k = float( 1 ).sub( max( img.x, max( img.y, img.z ) ) ).mul( 0.85 );
	const cmy = float( 1 ).sub( img ).sub( k ).div( k.oneMinus().max( 0.05 ) ).clamp( 0, 1 );
	const tones = [ cmy.x, cmy.y, cmy.z, k ].map( ( t, i ) => {

		// Out of register: the plate is read a little to one side.
		const a = i * 2.4 + 0.7, d = vec2( Math.cos( a ), Math.sin( a ) ).mul( u.amount ).mul( 2.5e-4 );
		const tv = t.mul( frame ).toVar();
		return tv.add( d.dot( surfaceGradient( tv, p ) ) ).clamp( 0, 1 ).toVar();

	} );
	const wT = fadeIn( T, fp, 2.0, 5.0 ).toVar();
	const rag = valueNoise( wrapCoord( p.div( 4e-5 ) ).add( 2.2 ) ).sub( 0.5 ).mul( 0.08 ).mul( fadeIn( float( 4e-5 ), fp, 2.0, 5.0 ) );
	const S = gate( fadeOn( T, fp, 2.0 ), { c: 0, m: 0, y: 0, k: 0 }, () => {

		const cov = INKS.map( ( [ deg ], i ) => {

			const a = deg * Math.PI / 180, ca = Math.cos( a ), sa = Math.sin( a );
			const x = vec2( p.x.mul( ca ).add( p.y.mul( sa ) ), p.y.mul( ca ).sub( p.x.mul( sa ) ) ).div( T ).add( i * 0.37 ).mul( 6.2832 );
			const v = cos( x.x ).add( cos( x.y ) ).mul( 0.25 ).add( 0.5 ).add( rag );
			// Threshold that gives the area t (the spot function is not linear).
			const t = tones[ i ], th = t.add( t.mul( t.oneMinus() ).mul( t.mul( 2 ).oneMinus() ).mul( 0.571 ) );
			const g = vec2( sin( x.x ), sin( x.y ) ).length().mul( Math.PI / 2 ).div( T );
			return clamp( v.sub( th.oneMinus() ).div( g.mul( fp ).add( 0.02 ) ).add( 0.5 ), 0, 1 );

		} );
		return { c: cov[ 0 ], m: cov[ 1 ], y: cov[ 2 ], k: cov[ 3 ] };

	}, [ p, fp, ...tones ] );
	let tint = vec3( 1 ), film = float( 0 );
	[ S.c, S.m, S.y, S.k ].forEach( ( near, i ) => {

		const cov = mix( tones[ i ], near, wT );
		tint = tint.mul( mix( vec3( 1 ), vec3( ...INKS[ i ][ 1 ] ), cov.mul( 0.93 ) ) );
		film = film.max( cov );

	} );
	return { tint: clamp( tint, 0, 1 ), cover: float( 0 ), film: film.mul( 0.5 ), filmRough: float( 0.5 ) };

}
