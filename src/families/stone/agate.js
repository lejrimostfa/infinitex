// Agate: chalcedony that lined gas cavities of a lava, band after band,
// from the wall toward the centre. A polished slab cut through a mass of
// such cavities:
//   L0 nodules  cavities of layer_mm, the bands follow their wall and turn
//               sharply where two walls meet (fortification agate); a thin
//               dark rind of host rock between them
//   L0 centre   the last space filled with coarser quartz (share `quartz`),
//               colourless crystals of grain_mm that sparkle
//   L1 bands    vein_mm wide on average, in groups of about six, never
//               two alike: each its own tone, sharp on its outer side,
//               graded on the inner one; iron stains a share `layers` of
//               the groups and of the bands (color3)
//   L2 fibres   chalcedony fibres across the bands (20 um), finer banding
// color and color2 = the two chalcedony tones, color3 = iron bands,
// color4 = rind. Light enters the slab: scatter (the SSS material).
// A band near a pixel wide is box filtered, then hands over the mean of
// the palette.

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, clamp } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { thin } from '../../core/states_shape.js';
import { band, fbm } from './common.js';
import { crystals } from './crystals.js';

export function buildAgate( p, fp, u ) {

	const s = u.seed, N = u.layerM, bw = u.veinM, g = u.grainM;
	// Cavity walls: a warped net.
	const warp = vec2( fbm( p, N.mul( 0.8 ), fp, 3, 2 ), fbm( p, N.mul( 0.8 ), fp, 3, 3 ) ).sub( 0.5 ).mul( N ).mul( 0.5 );
	// In a gate: the same cell search costs several ms at the top level of
	// a graph and under one inside a branch (docs/performance.md).
	const nq = wrapCoord( p.add( warp ).div( N ) ).add( s.mul( 3.3 ) ).toVar();
	const V = gate( fadeOn( N, fp, 0.5 ), { id1: [ 0, 0 ], edge: 1, dir: [ 1, 0 ] }, () => {

		const v = voronoi( nq, 0.8 );
		return { id1: v.id1, edge: v.edge, dir: v.dir };

	}, [ fp, nq ] );
	const hc = hash3( V.id1.add( 1.7 ) ).toVar();
	// Depth from the wall, meters. A ripple makes the bands wander.
	// It dies out at the wall, which stays a clean line.
	const e0 = V.edge.mul( N );
	const d = e0.add( fbm( p, N.mul( 0.12 ), fp, 3, 4 ).sub( 0.5 ).mul( N ).mul( 0.03 ).mul( smoothstep( 0.0, 4e-3, e0 ) ) ).max( 0 ).toVar();

	// Bands at two widths: groups of about six (what the eye sees at arm's
	// length), and the single bands inside them. The coordinate is bent so
	// widths vary, then cut in integers; each band is sharp on its outer
	// side and graded into the next on the inner one.
	const t = d.div( bw ).add( hc.x.mul( 40 ) );
	const bent = ( x, f, salt ) => x.add( valueNoise( vec2( x.mul( f ), hc.y.mul( 50 ).add( salt ) ) ).mul( 0.6 / f ) );
	// Near a pixel per band the sharp profile gives way to a straight ramp
	// between neighbours: the band sequence box filtered, which keeps the
	// local mean (a nodule holds a handful of groups, their mean is not 0.5).
	const cut = ( x, salt, sharp ) => {

		const id = floor( x ), f = fract( x ), k = mix( f, smoothstep( 0.72, 1.0, f ), sharp );
		const ha = hash3( vec2( id, hc.x.mul( 91 ).add( salt ) ) ), hb = hash3( vec2( id.add( 1 ), hc.x.mul( 91 ).add( salt ) ) );
		return { tone: mix( ha.x, hb.x, k ), iron: mix( step( ha.y, ironShare ), step( hb.y, ironShare ), k ) };

	};
	const ironShare = u.layers.mul( 0.3 );
	const tg = bent( t.div( 6 ), 0.3, 0 ).toVar(), tt = bent( t, 0.3, 7.7 ).toVar();
	const G6 = bw.mul( 6 );
	const wB = fadeIn( bw, fp, 0.7, 1.6 ).toVar(), wGr = fadeIn( G6, fp, 0.7, 1.6 ).toVar();
	const BA = gate( fadeOn( G6, fp, 0.7 ), { gTone: 0.5, gIron: 0, tone: 0.5, iron: 0, fine: 0 }, () => {

		const G = cut( tg, 0, fadeIn( G6, fp, 2.0, 5.0 ) );
		const F = gate( fadeOn( bw, fp, 0.7 ), { tone: 0.5, iron: 0, fine: 0 }, () => {

			const c = cut( tt, 3.3, fadeIn( bw, fp, 2.0, 5.0 ) );
			// Finer banding inside a band (the iris of thin slices).
			const fi = hash1( vec2( floor( tt.mul( 9 ) ), hc.y.mul( 37 ) ) ).sub( 0.5 ).mul( fadeIn( bw.div( 9 ), fp, 2.0, 5.0 ) );
			return { tone: c.tone, iron: c.iron, fine: fi };

		}, [ fp, tt, hc ] );
		return { gTone: G.tone, gIron: G.iron, tone: F.tone, iron: F.iron, fine: F.fine };

	}, [ fp, tg, tt, hc ] );
	// A group sets the tone, its bands swing around it. Iron stains whole
	// groups, and single bands inside the others.
	const tone = mix( float( 0.5 ), BA.gTone, wGr ).mul( 0.65 ).add( mix( float( 0.5 ), BA.tone, wB ).mul( 0.35 ) );
	const gI = mix( ironShare, BA.gIron, wGr ), bI = mix( ironShare, BA.iron, wB );
	const iron = gI.mul( 0.7 ).add( bI.mul( 0.5 ) ).min( 1 );

	// Centre: quartz that grew last, and the rind against the host rock.
	const core = N.mul( hc.z.mul( 0.14 ).add( 0.3 ) ).mul( float( 1.6 ).sub( u.quartz.mul( 1.3 ) ) );
	// Nodules under a pixel: the walls and centres give way to their share
	// of the slab (the gate above hands out no wall there).
	const wN = fadeIn( N, fp, 0.5, 1.5 );
	const qz = mix( float( 0.04 ), clamp( d.sub( core ).div( fp.max( bw.mul( 0.3 ) ) ).add( 0.5 ), 0, 1 ), wN ).mul( step( 0.001, u.quartz ) ).toVar();
	const rind = thin( d, fbm( p, float( 2e-3 ), fp, 2, 9 ).mul( 5e-4 ).add( 2.5e-4 ), fp ).mul( wN ).toVar();
	const gq = wrapCoord( p.div( g ) ).add( s.mul( 5.9 ) ).toVar();
	const wG = fadeIn( g, fp, 2.0, 6.0 ).toVar();
	const QZ = gate( fadeOn( g, fp, 2.0 ), { seam: 0, gTone: 1, tilt: [ 0, 0 ] }, () => {

		const G = crystals( gq, { elong: 0.9, size: 0.4, square: 0.4 } );
		const hg = hash3( G.id1.add( 2.9 ) );
		return { seam: band( G.gap.mul( g ).mul( 0.5 ), 6e-6, fp ).mul( wG ), gTone: hg.x.sub( 0.5 ).mul( 0.3 ).mul( wG ).add( 1 ), tilt: hg.yz.sub( 0.5 ).mul( 0.16 ).mul( wG ) };

	}, [ fp, gq, wG ] );

	// Fibres run across the bands, along the growth.
	const fq = vec2( p.dot( vec2( V.dir.y.negate(), V.dir.x ) ).div( 2e-5 ), d.div( 3e-4 ) );
	const fib = valueNoise( wrapCoord( fq ) ).sub( 0.5 ).mul( fadeIn( float( 2e-5 ), fp, 2.0, 5.0 ) );

	// Colour.
	const chal = mix( u.color, u.color2, smoothstep( 0.32, 0.68, tone ) );
	let color = mix( chal, u.color3, iron.mul( 0.9 ) );
	color = color.mul( BA.fine.mul( 0.1 ).add( 1 ) ).mul( fib.mul( 0.08 ).add( 1 ) );
	color = color.mul( fbm( p, N.mul( 0.4 ), fp, 2, 6 ).sub( 0.5 ).mul( u.colorVar ).add( 1 ) );
	const quartz = mix( u.color2, vec3( 0.86, 0.87, 0.88 ), 0.5 ).mul( QZ.gTone ).mul( float( 1 ).sub( QZ.seam.mul( 0.3 ) ) );
	color = mix( color, quartz, qz );
	color = mix( color, u.color4, rind );

	const slope = QZ.tilt.mul( qz ).add( vec2( fib, fib.negate() ).mul( 0.01 ) );
	const rough = mix( float( 0.4 ), float( 0.05 ), u.polish ).mul( u.roughness.div( 0.7 ) ).add( rind.mul( 0.25 ) ).clamp( 0.03, 1 );
	return { color: clamp( color, 0, 1 ), slope, cavity: rind.mul( 0.4 ).max( QZ.seam.mul( qz ).mul( 0.3 ) ), rough, s2: u.polish.oneMinus().mul( 0.02 ), inner: rind.oneMinus() };

}
