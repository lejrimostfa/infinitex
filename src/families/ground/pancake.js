// Pancake ice: on a cold sea with a swell, frazil crystals clump into
// round plates that knock against each other, so every rim is pushed up
// into a raised, slushy collar. grain_mm: plate size (30 to 300 mm).
//   L0 plates   round plates of grain_mm, sizes uneven, each a little
//               tilted on the swell; dark water between them, glossy, with
//               slush floating in it
//   L1 rims     a collar of 0.12 of the radius, white, raised: its slope
//               faces outward and catches the light
//   L2 frazil   the plate top is a felt of ice needles (crack_mm long),
//               grey white, matt; scattered brine-stained patches
// color = top, color2 = rim, color3 = water.

import { vec2, vec3, float, mix, smoothstep, clamp } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { fbm, fibres } from './grains.js';

// Share of the sea under plates: a first guess, set by the check below.
const COVER = 0.62;

export function buildPancake( p, fp, u ) {

	const G = u.grainM, s = u.seed;
	const warp = vec2( valueNoise( wrapCoord( p.div( G.mul( 0.7 ) ) ).add( 2.2 ) ), valueNoise( wrapCoord( p.div( G.mul( 0.7 ) ) ).add( 6.6 ) ) ).sub( 0.5 ).mul( 0.25 );
	const V = voronoi( wrapCoord( p.div( G ) ).add( warp ).add( s.mul( 3.3 ) ), 0.45 );
	const h = hash3( V.id1.add( 1.9 ) );
	const R = h.x.mul( 0.1 ).add( 0.42 ); // radius, cells: crowded, the cell border keeps a gap
	const wob = valueNoise( V.toSeed.normalize().mul( 3 ).add( h.yz.mul( 30 ) ) ).sub( 0.5 ).mul( 0.08 );
	const d = V.toSeed.length().add( wob );
	const e = R.sub( d ).min( V.edge.sub( 0.04 ) ).mul( G ); // > 0 on the plate, meters
	const plate = clamp( e.div( fp ).add( 0.5 ), 0, 1 ).toVar();
	const rw = G.mul( R ).mul( 0.12 );
	const rim = smoothstep( rw, rw.mul( 0.2 ), e ).mul( plate ).toVar();
	const wP = fadeIn( G, fp, 1.0, 3.0 );
	// The top: frazil felt and brine patches.
	const N = fibres( p, u.crackM, u.crackM.mul( 0.08 ), float( 0.5 ), fp, 4.1, 0.2 );
	const brine = smoothstep( 0.55, 0.8, fbm( p.div( G.mul( 0.3 ) ).add( h.xy.mul( 9 ) ), 3 ) ).mul( 0.25 );
	const top = u.color.mul( h.z.sub( 0.5 ).mul( 0.12 ).add( 1 ) ).mul( N.fiber.mul( 0.05 ).add( 0.975 ) ).mul( float( 1 ).sub( brine ) );
	const slush = smoothstep( 0.55, 0.8, fbm( p.div( G.mul( 0.25 ) ).add( 4.4 ), 3 ) ).mul( 0.5 );
	const water = mix( u.color3, u.color2.mul( 0.7 ), slush );
	let color = mix( water, mix( top, u.color2, rim.mul( 0.8 ) ), plate );
	// Far: the share of the sea the plates cover (COVER).
	color = mix( mix( u.color3, u.color, COVER ), color, wP );
	// Slopes: each plate tilts on the swell, the rim leans outward.
	const out = V.toSeed.div( V.toSeed.length().max( 1e-4 ) );
	const slope = h.xy.sub( 0.5 ).mul( 0.08 ).mul( plate ).add( out.mul( rim ).mul( 0.6 ) ).add( N.slope.mul( plate ).mul( 0.3 ) ).mul( wP ).mul( u.relief );
	const rough = mix( float( 0.05 ), u.roughness, plate.max( slush ) );
	return {
		color: clamp( color, 0, 1 ), slope, cavity: plate.oneMinus().mul( 0.5 ), rough, s2: wP.oneMinus().mul( 0.02 ),
		coat: plate.oneMinus().mul( wP ).add( wP.oneMinus().mul( 0.45 ) ), coatRough: float( 0.03 ),
	};

}
