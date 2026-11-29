// Three hand marks on paper (decor/shader.js lays them as dyes).
//
// watercolor  washes of three pigments (size_mm wide). As a wash dries,
//             the water carries pigment to its edge: a dark line there
//             (feature_mm), a paler middle. Where a drop fell back in, a
//             backrun (amount): a pale bloom with a crinkled dark rim.
//             The pigment settles in the hollows of the paper: grain
// graphite    the landscape of landscape.js drawn in pencil: hatching in
//             two directions, pressed harder where the picture is dark.
//             The lead only touches the tops of the paper's tooth, so a
//             stroke is a speckle, and it shines
// marbled     marbled paper: bands of colour floated on a bath (size_mm
//             wide), drawn into arches by a comb (feature_mm between its
//             teeth) pulled twice, the second time across the first
// Cell searches sit in a gate (docs/performance.md, section 12).

import { vec2, vec3, float, floor, fract, step, clamp, smoothstep, mix, dFdx, dFdy } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { blobs, thin } from '../../core/states_shape.js';
import { landscape } from './landscape.js';

export function buildWatercolor( p, fp, u ) {

	const W = u.sizeM, ew = u.featureM;
	const cols = [ u.color, u.color2, u.color3 ];
	// Washes under a pixel hand over their mean density (FAR): without it
	// the far view was bare paper.
	const wW = fadeIn( W, fp, 0.3, 1.0 ), FAR = 0.1;
	const D = gate( fadeOn( W, fp, 0.3 ), { a: FAR, b: FAR, c: FAR }, () => {

		const dens = cols.map( ( _, i ) => {

			const B = blobs( p, fp, W.mul( 1 + 0.35 * i ), float( 0.55 ), 3.3 + i * 4.1, { rMin: 0.28, rMax: 0.55, wobble: 0.5 } );
			const body = B.cov.mul( valueNoise( p.div( W.mul( 0.2 ) ).add( i * 9.1 ) ).mul( 0.25 ).add( 0.5 ) );
			const edge = thin( B.sd.sub( ew ), ew, fp ).mul( 0.7 ).add( smoothstep( ew.mul( 6 ), 0.0, B.sd ).mul( B.cov ).mul( 0.3 ) );
			const K = blobs( p, fp, W.mul( 0.45 ), u.amount.mul( 0.5 ), 14.2 + i * 2.3, { rMin: 0.25, rMax: 0.5, wobble: 1.2 } );
			const bloom = K.cov.mul( B.cov ), rimK = thin( K.sd.sub( ew.mul( 0.7 ) ), ew.mul( 0.7 ), fp ).mul( B.cov );
			return body.mul( bloom.mul( 0.55 ).oneMinus() ).add( edge ).add( rimK.mul( 0.6 ) ).clamp( 0, 1 );

		} );
		return { a: dens[ 0 ], b: dens[ 1 ], c: dens[ 2 ] };

	}, [ p, fp ] );
	const gran = valueNoise( wrapCoord( p.div( 3.5e-4 ) ).add( 1.1 ) ).sub( 0.5 ).mul( 0.5 ).mul( fadeIn( float( 3.5e-4 ), fp, 2.0, 5.0 ) )
		.add( valueNoise( wrapCoord( p.div( 6e-5 ) ).add( 6.6 ) ).sub( 0.5 ).mul( 0.3 ).mul( fadeIn( float( 6e-5 ), fp, 2.0, 5.0 ) ) ).add( 1 );
	let tint = vec3( 1 );
	[ D.a, D.b, D.c ].forEach( ( d, i ) => { tint = tint.mul( mix( vec3( 1 ), cols[ i ], mix( float( FAR ), d, wW ).mul( gran ).mul( 0.85 ).clamp( 0, 1 ) ) ); } );
	return { tint: clamp( tint, 0, 1 ), cover: float( 0 ) };

}

export function buildGraphite( p, fp, u ) {

	const L = u.featureM.mul( 1.6 ); // pitch of the hatching
	const q = fract( p.div( u.sizeM.mul( 6 ) ) );
	const img = landscape( q );
	const dark = float( 1 ).sub( img.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).mul( 1.5 ) ).clamp( 0, 1 ).toVar();
	// One set of strokes: rows across direction a, each row a string of
	// strokes with their own pressure; the hand wavers.
	const hatch = ( a, salt, lo ) => {

		const ca = Math.cos( a ), sa = Math.sin( a );
		const x = p.x.mul( ca ).add( p.y.mul( sa ) ), y = p.y.mul( ca ).sub( p.x.mul( sa ) ).add( valueNoise( vec2( x.div( 8e-3 ), salt ) ).sub( 0.5 ).mul( L ).mul( 0.6 ) );
		const row = floor( y.div( L ) ), k = floor( x.div( u.sizeM ).add( hash1( vec2( row, salt ) ).mul( 5 ) ) );
		const h = hash3( wrapCoord( vec2( k, row ) ).add( salt ) );
		const prof = smoothstep( 0.5, 0.2, fract( y.div( L ) ).sub( 0.5 ).abs() );
		// Rows closer than two pixels: the mean of the profile and of the
		// pressure of a stroke (0.7 each).
		const wL = fadeIn( L, fp, 2.0, 5.0 );
		return mix( float( 0.7 ), prof, wL ).mul( mix( float( 0.7 ), h.x.mul( 0.6 ).add( 0.4 ), wL ) ).mul( smoothstep( lo, lo + 0.4, dark ) );

	};
	const press = hatch( 0.6, 1.3, 0.12 ).add( hatch( - 0.5, 5.7, 0.45 ).mul( 0.8 ) ).mul( u.amount.mul( 1.6 ) ).clamp( 0, 1 ).toVar();
	// The tooth of the paper, 0.25 mm: lead on the tops only.
	const wT = fadeIn( float( 2.5e-4 ), fp, 2.0, 5.0 );
	const tooth = valueNoise( wrapCoord( p.div( 2.5e-4 ) ).add( 3.9 ) ).mul( 0.6 ).add( valueNoise( wrapCoord( p.div( 9e-5 ) ).add( 8.1 ) ).mul( 0.4 ) );
	// Lead where the tooth stands above 1 - pressure: the share of paper
	// it marks is the pressure, so the far tone is the pressure itself.
	// (The noise is spread to a nearly even law first.)
	const even = smoothstep( 0.18, 0.82, tooth );
	const dep = mix( press, smoothstep( - 0.07, 0.07, even.sub( press.oneMinus() ) ), wT );
	return { tint: mix( vec3( 1 ), vec3( 0.14, 0.14, 0.15 ), dep.mul( 0.85 ) ), cover: float( 0 ), film: dep.mul( 0.8 ), filmRough: float( 0.36 ) };

}

export function buildMarbled( p, fp, u ) {

	const bw = u.sizeM, cs = u.featureM, s = u.seed;
	// A tooth drags the colour with it, less the farther from its path.
	const pull = ( t, sp ) => {

		const d = fract( t.div( sp ) ).sub( 0.5 ).abs().mul( sp ), lam = sp.mul( 0.18 );
		return lam.div( d.add( lam ) );

	};
	// Undo the second pass (along x, teeth 1.6 comb widths apart in y),
	// then the first (along y).
	const xa = p.x.sub( pull( p.y, cs.mul( 1.6 ) ).mul( cs ).mul( 1.4 ).mul( u.amount.mul( 2 ) ) );
	const ya = p.y.sub( pull( xa, cs ).mul( cs ).mul( 2.2 ).mul( u.amount.mul( 2 ) ) );
	// The bath before the comb: bands that wander.
	const t = ya.div( bw ).add( valueNoise( vec2( xa, ya ).div( bw.mul( 3 ) ).add( s ) ).mul( 1.2 ) ).toVar();
	const ft = dFdx( t ).abs().max( dFdy( t ).abs() ).max( 1e-4 ); // bands per pixel
	const id = floor( t ), f = fract( t );
	const ink = ( i ) => {

		const h = hash1( vec2( i, s.add( 3.3 ) ) );
		return mix( mix( u.color, u.color2, step( 0.3, h ) ), mix( u.color3, vec3( 0.93, 0.9, 0.84 ), step( 0.8, h ) ), step( 0.6, h ) );

	};
	// Near a pixel per band the edge widens to the whole band: the two
	// neighbours box filtered, which keeps the local mean.
	const sharp = mix( ink( id ), ink( id.add( 1 ) ), smoothstep( ft.min( 1 ).oneMinus(), float( 1 ), f ) );
	const mean = u.color.mul( 0.3 ).add( u.color2.mul( 0.3 ) ).add( u.color3.mul( 0.2 ) ).add( vec3( 0.93, 0.9, 0.84 ).mul( 0.2 ) );
	const col = mix( sharp, mean, smoothstep( 1.0, 2.5, ft ) );
	return { tint: clamp( col, 0, 1 ), cover: float( 0 ), film: float( 0.6 ), filmRough: float( 0.4 ) };

}
