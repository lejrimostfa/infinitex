// Birch bark: a thin white skin of cork that peels in horizontal strips.
// angle_deg: the trunk axis (lenticels lie across it).
//   L0 skin     chalky white with a pink tan where the outer layers are
//               gone; dark patches where the bark thickened into fissures
//               (old trunk, the base); size_mm: the lenticel spacing
//   L1 lenticels dark dashes across the trunk, 2 to 15 mm long, 0.5 to 1.5
//               mm high, some joined; under each a little ridge
//   L1 peeling  strips that curl off: their edge is a thin dark line (the
//               shadow under the lifted skin) and inside it the fresh layer,
//               salmon pink and smoother
//   L2 papery   the skin is a stack of sheets: fine bands across the trunk,
//               a chalky white powder (betulin) on top
// color = skin, color2 = fresh layer, color3 = lenticels and fissures.

import { vec2, float, floor, fract, mix, smoothstep, step, clamp } from 'three/tsl';
import { fadeIn, surfaceGradient } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';
import { dir2, fbm } from './common.js';

export function buildBirch( p, fp, u ) {

	const L = u.sizeM, s = u.seed;
	const ax = dir2( u.angle ), ay = vec2( ax.y.negate(), ax.x );
	const along = p.dot( ax ).toVar(), across = p.dot( ay ).toVar(); // along: up the trunk
	// Lenticels: rows up the trunk, each a dash across it.
	const row = floor( along.div( L ) ), fr = fract( along.div( L ) ).sub( 0.5 ).mul( L );
	const hr = hash3( vec2( row, s ) );
	const lenW = hr.x.mul( 0.7 ).add( 0.25 ).mul( L ).mul( 1.6 );
	const col = floor( across.div( lenW.mul( 1.8 ) ).add( hr.y.mul( 5 ) ) ), hc = hash3( vec2( col, row ).add( 3.3 ) );
	const cx = fract( across.div( lenW.mul( 1.8 ) ).add( hr.y.mul( 5 ) ) ).sub( 0.5 ).mul( 1.8 ); // -0.9..0.9 lens widths
	const len = hc.x.mul( 0.5 ).add( 0.35 );
	const hgt = hc.y.mul( 4e-4 ).add( 2.5e-4 ).mul( float( 1 ).sub( cx.div( len ).pow( 2 ) ).max( 0 ).sqrt() );
	// Ends and strip edges are anti-aliased by the footprint, not cut.
	const aaE = ( d ) => clamp( d.div( fp ).add( 0.5 ), 0, 1 );
	const dash = thin( fr.add( hc.z.sub( 0.5 ).mul( L ).mul( 0.4 ) ), hgt, fp ).mul( aaE( len.sub( cx.abs() ).mul( lenW ) ) ).mul( step( 0.15, hc.z ) ).toVar();
	const wL = fadeIn( L, fp, 1.5, 4.0 );
	// Old bark: dark fissured patches.
	const old = smoothstep( 0.62, 0.8, fbm( vec2( along.div( 2.5 ), across ), float( 0.08 ), fp, 3, 4 ) ).toVar();
	// Peeling strips: bands across the trunk, a share of them lifted.
	const sw = L.mul( 2.6 ), sr = floor( along.div( sw ) ), hs = hash3( vec2( sr, s.add( 7.1 ) ) );
	const sy = fract( along.div( sw ) ).sub( 0.5 ).mul( sw );
	const extent = valueNoise( wrapCoord( vec2( across.div( L.mul( 6 ) ), sr ) ) ).sub( hs.x.mul( 0.5 ).add( 0.35 ) );
	const strip = step( 0.55, hs.y ).mul( aaE( extent.mul( L ).mul( 6 ) ) ).mul( aaE( sw.mul( 0.3 ).sub( sy.abs() ) ) ).toVar();
	const edge = thin( sy.abs().sub( sw.mul( 0.3 ) ), float( 1.5e-4 ), fp ).mul( step( 0.55, hs.y ) ).mul( aaE( extent.mul( L ).mul( 6 ) ) )
		.max( thin( extent.mul( L ).mul( 6 ), float( 1.5e-4 ), fp ).mul( step( 0.55, hs.y ) ).mul( aaE( sw.mul( 0.3 ).sub( sy.abs() ) ) ) );
	// Papery bands and the chalk.
	const sheets = valueNoise( wrapCoord( vec2( across.div( 0.02 ), along.div( 3e-4 ) ) ) ).sub( 0.5 ).mul( fadeIn( float( 3e-4 ), fp, 2.0, 5.0 ) );
	const chalk = valueNoise( wrapCoord( p.div( 1.2e-4 ) ) ).sub( 0.5 ).mul( fadeIn( float( 1.2e-4 ), fp, 2.0, 5.0 ) );
	let color = u.color.mul( fbm( p, float( 0.03 ), fp, 3, 2 ).sub( 0.5 ).mul( u.colorVar ).add( 1 ) ).mul( sheets.mul( 0.08 ).add( chalk.mul( 0.06 ) ).add( 1 ) );
	color = mix( color, u.color2, strip.mul( 0.85 ) );
	color = mix( color, u.color3, dash.mul( wL ).add( wL.oneMinus().mul( 0.06 ) ).mul( 0.9 ) );
	color = mix( color, u.color3.mul( 1.4 ), old.mul( 0.7 ) );
	color = mix( color, u.color3.mul( 0.5 ), edge.mul( 0.8 ) );
	// Relief: a ridge under each lenticel, the lifted edge, deep fissures.
	const h = dash.mul( 1.5e-4 ).add( strip.mul( - 6e-5 ) ).sub( old.mul( fbm( p, float( 0.015 ), fp, 3, 6 ) ).mul( 2e-3 ) );
	const slope = surfaceGradient( h, p ).mul( u.ridges.mul( 2 ) );
	const rough = mix( u.roughness, float( 0.55 ), strip ).add( old.mul( 0.1 ) ).min( 1 );
	return { color: clamp( color, 0, 1 ), slope, cavity: dash.max( edge ).max( old.mul( 0.6 ) ), rough, s2: wL.oneMinus().mul( 0.003 ) };

}
