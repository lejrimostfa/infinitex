// Two stones made of sheets.
//
// mica    a book of muscovite seen on its cleavage face: silver sheets
//         lying flat, each a mirror at its own small tilt, ending in
//         stepped edges (grain_mm: sheet size); where a sheet lifts, the
//         thin air gap between two sheets shows interference colours;
//         hairline cleavage cracks and a few inclusions
// schist  a mica schist cut along its foliation: wavy silver bands of
//         mica (layer_mm), grey quartz lenses between them, and garnets
//         grown across the foliation: dark red rounded crystals of
//         vein_mm, each with a pressure shadow of quartz on two sides
// color = mica, color2 = quartz, color3 = garnet, color4 = dark matter.

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, clamp } from 'three/tsl';
import { fadeIn, fadeOn, gate, surfaceGradient } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { interference } from '../../core/optics.js';
import { thin } from '../../core/states_shape.js';
import { dir2, fbm, scratches } from './common.js';
import { crystals } from './crystals.js';

export function buildMica( p, fp, u ) {

	const g = u.grainM, s = u.seed;
	// Sheets: crystals stretched a little, each a level of the book.
	const q = wrapCoord( p.div( g ) ).add( s.mul( 2.1 ) ).toVar();
	const C = crystals( q, { jitter: 0.9, elong: 0.5, size: 0.45, square: 0.5, branch: true } );
	// Each sheet a mirror at its own tilt: they come in late (4 to 9
	// pixels a sheet), else they sparkle a pixel wide.
	const h = hash3( C.id1.add( 1.3 ) ), w = fadeIn( g, fp, 4.0, 9.0 ).toVar();
	const step0 = mix( float( 0.013 ), thin( C.gap.mul( g ).mul( 0.5 ), float( 3e-5 ), fp ), w ); // 0.013: the share of the steps
	// A lifted sheet: an air film 200 to 900 nm thick, colours.
	// 7 % of the sheets lifted; far, that share with the mean film (0.5).
	const lifted = mix( float( 0.07 ), step( 0.93, h.z ), w );
	const film = mix( vec3( 0.5 ), interference( h.x.mul( 700 ).add( 200 ).add( fbm( p, g.mul( 0.4 ), fp, 3, 3 ).mul( 400 ) ) ), w );
	let color = u.color.mul( h.y.sub( 0.5 ).mul( 0.2 ).mul( w ).add( 1 ) );
	color = mix( color, mix( u.color, film, 0.5 ), lifted.mul( 0.6 ) );
	color = mix( color, u.color4, step0.mul( 0.6 ) );
	const crack = scratches( p, fp, g.mul( 0.8 ), 4e-6, 0.4, 5 );
	color = mix( color, u.color4, crack.mul( 0.5 ) );
	// Each sheet its own small tilt: they flash one by one.
	const slope = h.xy.sub( 0.5 ).mul( 0.12 ).mul( w );
	return { color: clamp( color, 0, 1 ), slope, cavity: step0.max( crack ), rough: u.roughness, s2: w.oneMinus().mul( 0.003 ), metal: float( 0.35 ) };

}

export function buildSchist( p, fp, u ) {

	const L = u.layerM, G = u.veinM, s = u.seed;
	const ax = dir2( u.angle ), ay = vec2( ax.y.negate(), ax.x );
	const tx = p.dot( ax ), ty = p.dot( ay );
	// Foliation: bands that wave and pinch around the garnets.
	const gq = wrapCoord( p.div( G.mul( 4 ) ) ).add( s.mul( 3.7 ) ).toVar();
	// The default dv is not zero: it is normalized below, and a zero
	// vector gave NaN, black pixels wherever the gate was off.
	const GA = gate( fadeOn( G.mul( 4 ), fp, 0.5 ), { d: 1, dv: [ 1, 0 ], id: [ 0, 0 ] }, () => {

		const V = voronoi( gq, 0.7 );
		return { d: V.toSeed.length(), dv: V.toSeed, id: V.id1 };

	}, [ fp, gq ] );
	const hg = hash3( GA.id.add( 2.4 ) );
	const on = step( hg.x, u.quartz.mul( 0.9 ) ); // share of the cells with a garnet
	const R = hg.y.mul( 0.1 ).add( 0.18 ); // garnet radius, cells of 4 vein_mm
	const bend = GA.dv.y.mul( smoothstep( 0.45, R, GA.d ) ).mul( on ).mul( G.mul( 4 ) ).mul( 0.6 );
	const band = ty.add( bend ).add( fbm( vec2( tx.div( 4 ), ty ), L.mul( 3 ), fp, 3, 2 ).sub( 0.5 ).mul( L ) ).div( L );
	const lam = fract( band ), lid = floor( band );
	const isMica = smoothstep( 0.35, 0.45, valueNoise( vec2( lid, s ) ).add( lam.mul( 0.3 ) ) );
	const wB = fadeIn( L, fp, 1.5, 4.0 );
	const sheen = valueNoise( wrapCoord( vec2( tx.div( 1.2e-3 ), ty.div( 2e-4 ) ) ) ).sub( 0.5 ).mul( fadeIn( float( 2e-4 ), fp, 2.0, 5.0 ) );
	let color = mix( u.color2, u.color.mul( sheen.mul( 0.3 ).add( 1 ) ), mix( float( 0.55 ), isMica, wB ) );
	// Garnet: round, dark red, a bright rim of facets; a quartz shadow
	// on the two sides along the foliation.
	const e = R.sub( GA.d ).mul( G.mul( 4 ) );
	// Garnets under about a pixel give way to their share of the rock:
	// cells holding one (0.9 quartz) times pi R^2 (R about 0.23 cells).
	const wG = fadeIn( G.mul( 4 ), fp, 0.5, 2.0 ).toVar();
	const garnet = mix( u.quartz.mul( 0.9 ).mul( 0.167 ), clamp( e.div( fp ).add( 0.5 ), 0, 1 ).mul( on ), wG ).toVar();
	const shadow = smoothstep( R.mul( 2.4 ), R, GA.d ).mul( smoothstep( 0.2, 0.9, GA.dv.normalize().dot( ax ).abs() ) ).mul( on ).mul( garnet.oneMinus() ).mul( wG );
	color = mix( color, u.color2.mul( 1.1 ), shadow.mul( 0.7 ) );
	const facet = mix( float( 0.5 ), hash3( GA.id.add( floor( GA.dv.normalize().mul( 3 ) ) ) ).x, wG ); // far: the mean facet
	color = mix( color, u.color3.mul( facet.mul( 0.4 ).add( 0.8 ) ), garnet );
	const slope = GA.dv.normalize().mul( smoothstep( R.mul( 0.5 ), R, GA.d ) ).mul( garnet ).mul( 0.5 ).mul( wG ).add( vec2( 0, sheen.mul( 0.08 ) ) );
	const rough = mix( u.roughness, float( 0.3 ), garnet ).sub( isMica.mul( wB ).mul( 0.2 ) ).clamp( 0.05, 1 );
	return { color: clamp( color, 0, 1 ), slope, cavity: shadow.mul( 0.2 ), rough, s2: wB.oneMinus().mul( 0.01 ), metal: isMica.mul( wB ).mul( 0.2 ) };

}
