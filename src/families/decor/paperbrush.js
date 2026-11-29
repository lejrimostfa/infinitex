// Two more marks on paper (decor/shader.js lays them as dyes).
//
// drybrush  a brush with little paint dragged over rough paper: the
//           bristles leave streaks along the stroke (feature_mm apart),
//           and the paint only touches the tops of the tooth, more of it
//           where the brush pressed (start of a stroke), less as it ran
//           dry. Strokes of size_mm long in rows, a little turned
// collage   torn pieces of coloured paper glued over each other (size_mm).
//           A torn edge is ragged at two scales and shows a white rim of
//           fibres pulled out of the sheet, on the side that tore from
//           underneath (amount: how wide)
// color, color2, color3: the paints or the papers.

import { vec2, vec3, float, floor, fract, step, clamp, smoothstep, mix, cos, sin } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';

export function buildDrybrush( p, fp, u ) {

	const L = u.sizeM, B = u.featureM, s = u.seed;
	const W = L.mul( 0.22 ); // stroke width
	const row = floor( p.y.div( W ) ), hr = hash3( vec2( row, s ) );
	const a = hr.x.sub( 0.5 ).mul( 0.25 );
	const ca = cos( a ), sa = sin( a );
	const q = vec2( p.x.mul( ca ).add( p.y.mul( sa ) ), p.y.mul( ca ).sub( p.x.mul( sa ) ) );
	const k = floor( q.x.div( L ).add( hr.y.mul( 3 ) ) ), along = fract( q.x.div( L ).add( hr.y.mul( 3 ) ) );
	const h = hash3( vec2( k, row ).add( 2.2 ) );
	const across = fract( q.y.div( W ) ).sub( 0.5 ).abs().mul( 2 ); // 0 middle, 1 edge
	// Paint load: full at the start, dry at the end; a ragged stroke edge.
	const load = smoothstep( 1.0, 0.15, along ).mul( smoothstep( 1.0, 0.75, across.add( valueNoise( q.div( B.mul( 4 ) ) ).mul( 0.2 ) ) ) ).mul( step( 0.25, h.x ) );
	// Bristle streaks: noise stretched along the stroke.
	const wB = fadeIn( B, fp, 2.0, 5.0 );
	const streak = mix( float( 0.5 ), valueNoise( wrapCoord( vec2( q.x.div( B.mul( 40 ) ), q.y.div( B ) ) ).add( h.yz.mul( 9 ) ) ), wB );
	// Tooth of the paper: paint where the tooth stands above 1 - load.
	const wT = fadeIn( float( 2.5e-4 ), fp, 2.0, 5.0 );
	const tooth = smoothstep( 0.18, 0.82, valueNoise( wrapCoord( p.div( 2.5e-4 ) ).add( 3.9 ) ).mul( 0.6 ).add( valueNoise( wrapCoord( p.div( 9e-5 ) ).add( 8.1 ) ).mul( 0.4 ) ) );
	const press = load.mul( streak.mul( 0.9 ).add( 0.55 ) ).clamp( 0, 1 ).toVar();
	const paint = mix( press, smoothstep( - 0.06, 0.06, tooth.sub( press.oneMinus() ) ), wT );
	const col = mix( mix( u.color, u.color2, step( 0.6, h.z ) ), u.color3, step( 0.85, h.z ) );
	return { tint: mix( vec3( 1 ), col, paint.mul( 0.92 ) ), cover: float( 0 ), film: paint.mul( 0.5 ), filmRough: float( 0.45 ) };

}

export function buildCollage( p, fp, u ) {

	const S = u.sizeM, s = u.seed;
	const cols = ( h ) => mix( mix( u.color, u.color2, step( 0.33, h ) ), mix( u.color3, vec3( 0.9, 0.86, 0.74 ), step( 0.85, h ) ), step( 0.66, h ) );
	// Ragged outline: the cell border moved by two octaves of noise.
	const rag = valueNoise( wrapCoord( p.div( S.mul( 0.08 ) ) ).add( 1.3 ) ).sub( 0.5 ).mul( 0.07 )
		.add( valueNoise( wrapCoord( p.div( S.mul( 0.012 ) ) ).add( 5.5 ) ).sub( 0.5 ).mul( 0.02 ).mul( fadeIn( S.mul( 0.012 ), fp, 2.0, 5.0 ) ) );
	const q = wrapCoord( p.div( S ) ).add( s.mul( 2.7 ) ).toVar();
	const V = gate( fadeOn( S, fp, 0.5 ), { id: [ 0, 0 ], id2: [ 0, 0 ], edge: 1 }, () => {

		const v = voronoi( q, 0.9 );
		return { id: v.id1, id2: v.id2, edge: v.edge };

	}, [ fp, q ] );
	const h = hash3( V.id.add( 4.1 ) ), h2 = hash3( V.id2.add( 4.1 ) );
	const e = V.edge.add( rag ).mul( S ); // > 0 inside this piece, meters
	// The piece that lies on top along this border tore with a white rim.
	const onTop = step( h2.y, h.y );
	const rimW = u.amount.mul( 1.2e-3 ).add( 2e-4 );
	const fibres = valueNoise( wrapCoord( p.div( 4e-5 ) ).add( 7.7 ) ).mul( fadeIn( float( 4e-5 ), fp, 2.0, 5.0 ) ).mul( 0.4 ).add( 0.6 );
	const rim = smoothstep( rimW, rimW.mul( 0.2 ), e.abs() ).mul( onTop.mul( step( 0, e ) ).add( onTop.oneMinus().mul( step( e, 0 ) ) ) ).mul( fibres );
	const tone = h.z.sub( 0.5 ).mul( 0.1 ).add( 1 );
	const wP = fadeIn( rimW, fp, 1.0, 3.0 );
	const c = mix( cols( h.x ).mul( tone ), vec3( 0.96, 0.95, 0.92 ), rim.mul( wP ).add( wP.oneMinus().mul( rimW.div( S ).mul( 1.2 ) ) ).min( 1 ) );
	// Pieces under a pixel: the mean of the papers (shares of cols()).
	const mean = u.color.mul( 0.33 ).add( u.color2.mul( 0.33 ) ).add( u.color3.mul( 0.19 ) ).add( vec3( 0.9, 0.86, 0.74 ).mul( 0.15 ) );
	return { tint: clamp( mix( mean, c, fadeIn( S, fp, 0.5, 1.5 ) ), 0, 1 ), cover: float( 0 ), film: float( 0.2 ), filmRough: float( 0.55 ) };

}
