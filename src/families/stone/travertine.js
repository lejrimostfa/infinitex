// Travertine: limestone laid down by hot springs, bed on bed, around gas
// bubbles and plant stems that rotted away. Cut across the beds (vein
// cut, angle_deg along them) it shows:
//   L0 beds     wavy bands a few mm to 3 cm thick (layer_mm), cream to
//               walnut, thin dark laminae between some of them
//   L0 voids    holes stretched along the beds, 2 to 15 mm long, more of
//               them in some beds; `fill` closes a share of them with
//               cement, flush with the honed face
//   L1 pits     pin holes 0.3 to 1.5 mm, same shape
//   L2 calcite  sugary crystals (grain_mm, about 0.15 mm), brighter where
//               they line a hole
// color = cream matrix, color2 = dark beds, color3 = filler, color4 = the
// shade inside a hole. A faded hole hands over its mean cover (COVER).

import { vec2, float, floor, fract, mix, smoothstep, step, clamp } from 'three/tsl';
import { fadeIn, fadeOn, gate, keepArea, surfaceGradient } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { dir2, band, fbm } from './common.js';
import { crystals } from './crystals.js';

// Mean area of one hole in its cell, measured by Monte Carlo.
const COVER = 0.17;

// One hole per Voronoi cell for a share `amount` of the cells, more in
// some beds. q is stretched along the beds by the caller.
function voids( q, fp, cellM, amount, seed ) {

	const V = voronoi( q, 0.85 );
	const h = hash3( V.id1.add( seed ) );
	const r = h.x.mul( 0.22 ).add( 0.14 ); // cells
	const wob = valueNoise( V.toSeed.mul( 6 ).add( h.xy.mul( 30 ) ) ).sub( 0.5 ).mul( 0.6 ).add( 1 );
	const m = r.sub( V.toSeed.length().mul( wob ) ).min( V.edge.sub( 0.03 ) );
	const bed = valueNoise( vec2( V.p1.x.mul( 0.05 ), V.p1.y.mul( 0.33 ) ).add( seed ) );
	const on = step( h.y, amount.mul( bed.mul( 1.6 ).add( 0.2 ) ) );
	// keepArea: a sub-pixel hole darkens its pixel by its own area, no more.
	return { hole: clamp( m.mul( cellM ).div( fp ).add( 0.5 ), 0, 1 ).mul( keepArea( r.mul( cellM ), fp ) ).mul( on ), deep: smoothstep( 0.0, 0.14, m ), plug: h.z };

}

export function buildTravertine( p, fp, u ) {

	const s = u.seed, L = u.layerM, g = u.grainM;
	const ax = dir2( u.angle ), ay = vec2( ax.y.negate(), ax.x );
	const tx = p.dot( ax ).toVar(), ty = p.dot( ay );

	// Beds wave: a slow swell and a finer wobble.
	const b = ty.add( fbm( p, L.mul( 8 ), fp, 3, 2 ).sub( 0.5 ).mul( L ).mul( 2.2 ) )
		.add( fbm( p, L.mul( 1.2 ), fp, 2, 3 ).sub( 0.5 ).mul( L ).mul( 0.3 ) ).toVar();
	const beds = fbm( vec2( tx.div( 25 ), b ), L.mul( 2 ), fp, 5, 1 );
	const dark = smoothstep( 0.4, 0.66, beds ).mul( u.layers ).toVar();
	// Thin dark laminae: clay or iron left between two growth pulses.
	const lam = L.mul( 0.18 );
	const lt = b.div( lam ).add( valueNoise( vec2( tx.div( 0.08 ), s ) ).mul( 0.4 ) ).toVar();
	const seam = band( fract( lt ).sub( 0.5 ).mul( lam ), lam.mul( 0.05 ), fp )
		.mul( step( 0.72, hash1( vec2( floor( lt ), s.add( 2.3 ) ) ) ) ).mul( fadeIn( lam, fp, 3.0, 8.0 ) ).mul( u.layers ).toVar();

	// Holes at two sizes. The big ones run 3 to 1 along the beds.
	const H1 = L.mul( 0.4 ), H2 = L.mul( 0.1 );
	const a1 = u.pores.mul( 0.7 ), a2 = u.pores.mul( 0.5 );
	const q1 = wrapCoord( vec2( tx.div( 3.2 ), b ).div( H1 ) ).add( s.mul( 3.1 ) ).toVar();
	const q2 = wrapCoord( vec2( tx.div( 2.0 ), b ).div( H2 ) ).add( s.mul( 7.7 ) ).toVar();
	// A hole is drawn in full while its cell (H1) is over 3/4 of a pixel,
	// gone under 1/4. Until then it is a dark speck, and TRAA averages it.
	// So a wall still shows its holes from 5 to 15 m (1080p). Before, they
	// faded from 3 px to 1 px and were gone at 2.6 m: pitted near, clean far.
	const w1 = fadeIn( H1, fp, 0.25, 0.75 ).toVar(), w2 = fadeIn( H2, fp, 0.25, 0.75 ).toVar();
	const HO = gate( fadeOn( H1, fp, 0.25 ), { hole1: 0, deep1: 0, plug1: 1, hole2: 0, deep2: 0 }, () => {

		const A = voids( q1, fp, H1, a1, 3.3 );
		const B = gate( fadeOn( H2, fp, 0.25 ), { hole: 0, deep: 0 }, () => {

			const v = voids( q2, fp, H2, a2, 8.8 );
			return { hole: v.hole, deep: v.deep };

		}, [ fp, q2 ] );
		return { hole1: A.hole, deep1: A.deep, plug1: A.plug, hole2: B.hole, deep2: B.deep };

	}, [ fp, q1, q2 ] );
	// Filled or open: the share `fill` of the big holes is plugged, the
	// pin holes take the slurry too.
	const filled = step( HO.plug1, u.fill );
	const near1 = HO.hole1.mul( w1 ), near2 = HO.hole2.mul( w2 ).mul( u.fill.oneMinus() );
	const open1 = near1.mul( filled.oneMinus() ).toVar(), plug = near1.mul( filled ).toVar();
	const far1 = a1.mul( COVER ).mul( w1.oneMinus() ), far2 = a2.mul( COVER ).mul( w2.oneMinus() ).mul( u.fill.oneMinus() );
	const open = open1.max( near2 ).add( far1.mul( u.fill.oneMinus() ) ).add( far2 ).min( 1 ).toVar();
	const plugAll = plug.add( far1.mul( u.fill ) );
	const deep = mix( float( 0.6 ), mix( HO.deep2, HO.deep1, step( near2, open1 ) ), w1.max( w2 ) );

	// Colour. Sugary calcite: each crystal its own tone.
	const gq = wrapCoord( p.div( g ) ).add( s.mul( 4.7 ) ).toVar();
	const wG = fadeIn( g, fp, 2.0, 5.0 ).toVar();
	const sug = gate( fadeOn( g, fp, 2.0 ), { v: 0 }, () => ( { v: hash1( crystals( gq, { elong: 0.5, size: 0.35 } ).id1.add( 2.2 ) ).sub( 0.5 ).mul( wG ) } ), [ fp, gq, wG ] ).v.toVar();
	let color = mix( u.color, u.color2, dark.mul( 0.85 ) );
	color = color.mul( fbm( p, float( 0.03 ), fp, 3, 6 ).sub( 0.5 ).mul( u.colorVar ).add( 1 ) ).mul( float( 1 ).sub( seam.mul( 0.3 ) ) );
	color = color.mul( sug.mul( 0.1 ).add( 1 ) );
	const sand = valueNoise( wrapCoord( p.div( 2.5e-4 ) ).add( 4.1 ) ).sub( 0.5 ).mul( fadeIn( float( 2.5e-4 ), fp, 2.0, 5.0 ) );
	color = mix( color, u.color3.mul( sand.mul( 0.2 ).add( 1 ) ), plugAll );
	// Inside a hole: dark with depth, the lining crystals catch the light.
	const inside = mix( color.mul( 0.8 ), u.color4, deep.mul( 0.75 ) ).mul( sug.mul( 0.5 ).add( 1 ) );
	color = mix( color, inside, open );

	// Relief: the holes go down a fraction of their width, the plugs and
	// the soft laminae sit a hair low.
	const depth = open1.mul( HO.deep1 ).mul( H1 ).mul( 0.22 ).add( near2.mul( HO.deep2 ).mul( H2 ).mul( 0.3 ) );
	const height = depth.negate().sub( seam.mul( 2e-5 ) ).sub( plug.mul( 1.2e-5 ) );
	const slope = surfaceGradient( height, p ).add( vec2( sug, sug.negate() ).mul( 0.05 ) );
	const rough = mix( float( 0.62 ), float( 0.14 ), u.polish ).mul( u.roughness.div( 0.7 ) ).add( open.mul( 0.35 ) ).add( plugAll.mul( 0.12 ) ).clamp( 0.04, 1 );
	const s2 = far1.add( far2 ).mul( 0.25 ).add( u.polish.oneMinus().mul( 0.02 ) );
	return { color: clamp( color, 0, 1 ), slope, cavity: open, rough, s2 };

}
