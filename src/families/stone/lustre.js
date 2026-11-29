// Three minerals whose look is their lustre.
//
// pyrite    intergrown cubes of pyrite: brassy metal, each cube face a
//           mirror at its own tilt with fine striations (grain_mm: cube
//           size); faces of two crystals meet at a sharp seam
// bismuth   a hopper crystal of bismuth: square terraces stepping down
//           to the middle of each crystal (grain_mm), metal under an
//           oxide film whose thickness grows with depth, so each terrace
//           has its own colour (core/thinfilm.js, as the metal's tint)
// sapphire  a star sapphire, polished: blue, milky with fine rutile
//           needles in three directions at 60 degrees. Each set of needles
//           sends light into a plane across itself, so a six rayed star
//           follows the light over each stone (asterism). A tray of
//           cabochons (grain_mm), each a dome, on velvet (color4)

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, clamp, max, abs, exp } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { viewTangent, upTangent } from '../../core/optics.js';
import { filmReflectance } from '../../core/thinfilm.js';
import { thin } from '../../core/states_shape.js';
import { dir2, fbm, lines } from './common.js';
import { crystals } from './crystals.js';

export function buildPyrite( p, fp, u ) {

	const g = u.grainM, s = u.seed;
	const q = wrapCoord( p.div( g ) ).add( s.mul( 2.7 ) ).toVar();
	const C = crystals( q, { jitter: 0.8, elong: 0.2, size: 0.4, square: 0.95, branch: true } );
	const h = hash3( C.id1.add( 5.1 ) ), w = fadeIn( g, fp, 1.5, 4.0 ).toVar();
	// Striations: along one cube edge, turned 90 degrees on the next face.
	const sd = dir2( h.z.mul( 1.5708 ).floor().mul( 1.5708 ).add( h.y.mul( 0.2 ) ) );
	const stri = lines( p.dot( sd ), g.mul( 0.04 ), g.mul( 0.004 ), fp );
	const seam = thin( C.gap.mul( g ).mul( 0.5 ), float( 2e-5 ), fp ).mul( w );
	const brass = u.color.mul( h.x.sub( 0.5 ).mul( 0.25 ).mul( w ).add( 1 ) ).mul( float( 1 ).sub( stri.mul( 0.1 ) ) );
	const color = mix( brass, u.color4, seam.mul( 0.7 ) );
	const slope = h.xy.sub( 0.5 ).mul( 0.5 ).mul( w ).add( vec2( sd.y.negate(), sd.x ).mul( stri.mul( 0.05 ) ) );
	return { color: clamp( color, 0, 1 ), slope, cavity: seam, rough: u.roughness.add( stri.mul( 0.05 ) ), s2: w.oneMinus().mul( 0.06 ), metal: float( 1 ) };

}

export function buildBismuth( p, fp, u ) {

	const g = u.grainM, s = u.seed;
	const q = wrapCoord( p.div( g ) ).add( s.mul( 1.9 ) ).toVar();
	const C = crystals( q, { jitter: 0.7, elong: 0.1, size: 0.35, square: 1, branch: true } );
	const h = hash3( C.id1.add( 3.3 ) ), w = fadeIn( g, fp, 1.5, 4.0 ).toVar();
	// Terraces: the box distance to the crystal's middle, in steps.
	const m = max( abs( C.loc.x ), abs( C.loc.y ) ); // 0 middle, about 0.5 at the rim
	const n = h.x.mul( 4 ).add( 5 );
	const t = m.mul( n ).mul( 2 ), k = floor( t );
	const wT = fadeIn( g.div( n.mul( 2 ) ), fp, 2.0, 5.0 );
	// A riser is 0.016 n of the face: that share stands for it far off.
	const riser = mix( n.mul( 0.016 ), thin( fract( t ).sub( 0.5 ).abs().oneMinus().sub( 0.5 ).div( n.mul( 2 ) ).mul( g ), g.mul( 0.004 ), fp ), wT );
	// Oxide thickness: deeper terraces had longer to grow.
	// 60 to 400 nm: gold, purple, blue, green. Terraces under a pixel are
	// averaged by the film itself: the thickness spread they hold in a
	// pixel is its blur (core/thinfilm.js), so far the colours wash to the
	// mean of the film instead of one thickness.
	// Each crystal its own film (60 to 300 nm), each terrace a little
	// thicker than the one above: a crystal keeps its colour seen from afar.
	const nm = h.y.mul( 240 ).add( 60 ).add( k.div( n.mul( 2 ) ).mul( 60 ) );
	const blur = mix( float( 70 ), float( 0 ), wT ).mul( w ).add( w.oneMinus().mul( 280 ) ); // path spread 2 n sigma(d): 17 nm within a crystal, 70 nm across crystals
	const film = filmReflectance( mix( float( 180 ), nm, w ), 2.0, 3.0, viewTangent().z.clamp( 0.05, 1 ), blur );
	// The film reflects about 0.1 to 0.3: as a tint of the metal it is
	// brought to a mean of about 1.
	const color = mix( u.color.mul( film.mul( 5.5 ) ), u.color4, riser.mul( 0.6 ) );
	// A terrace face tilts a little inward; the risers are dark steps.
	const slope = C.loc.div( m.max( 1e-3 ) ).mul( 0.04 ).mul( wT );
	return { color: clamp( color, 0, 1 ), slope, cavity: riser, rough: u.roughness, s2: w.oneMinus().mul( 0.01 ), metal: float( 1 ) };

}

export function buildSapphire( p, fp, u ) {

	const g = u.grainM, s = u.seed;
	// A tray of cabochons, one per grain_mm, on dark velvet. Each is a dome:
	// its normal leans out by c / R, and the star stands where the half
	// vector meets that normal, so every stone shows its own star.
	const c = fract( p.div( g ) ).sub( 0.5 ).mul( g ), R = g.mul( 0.43 );
	const r = c.length(), inStone = clamp( R.sub( r ).div( fp ).add( 0.5 ), 0, 1 ).toVar();
	const nv = c.div( R ).mul( 0.85 ).mul( inStone );
	const V = viewTangent(), L = upTangent(), H = V.add( L ).normalize();
	const hx = H.x.sub( nv.x ), hy = H.y.sub( nv.y );
	// Body: blue, milky, colour zoning.
	const zone = fbm( p, g.mul( 0.6 ), fp, 3, 2 );
	let body = mix( u.color, u.color2, smoothstep( 0.35, 0.7, zone ).mul( 0.5 ) );
	const silk = valueNoise( wrapCoord( p.div( 4e-4 ) ).add( 7.7 ) ).sub( 0.5 ).mul( fadeIn( float( 4e-4 ), fp, 2.0, 5.0 ) );
	body = body.mul( silk.mul( 0.15 ).add( 1 ) ).mul( mix( float( 0.6 ), float( 1 ), float( 1 ).sub( r.div( R ) ).sqrt() ) );
	// Star: needles in three sets at 60 degrees, each lights a line where
	// the half vector is across it.
	const a0 = u.angle.add( hash3( floor( p.div( g ) ).add( s ) ).x.mul( 1.0472 ) );
	let star = float( 0 );
	for ( let i = 0; i < 3; i ++ ) {

		const d = dir2( a0.add( i * 1.0472 ) );
		star = star.add( exp( hx.mul( d.x ).add( hy.mul( d.y ) ).div( 0.035 ).pow( 2 ).negate() ) );

	}
	const centre = exp( vec2( hx, hy ).length().div( 0.07 ).pow( 2 ).negate() );
	const reach = exp( vec2( hx, hy ).length().div( 0.45 ).pow( 2 ).negate() ); // rays fade far from the centre
	const glow = star.mul( 0.6 ).mul( reach ).add( centre ).mul( u.scatter ).min( 1.5 ).mul( inStone );
	const color = mix( u.color4, body.add( vec3( 0.85, 0.88, 0.95 ).mul( glow ).mul( 0.6 ) ), inStone );
	const slope = nv.negate().mul( 1.2 );
	return { color: clamp( color, 0, 1 ), emissive: vec3( 0.7, 0.75, 0.85 ).mul( glow ).mul( 0.25 ), slope, cavity: inStone.oneMinus().mul( 0.5 ), rough: mix( float( 0.9 ), u.roughness, inStone ), s2: float( 0 ) };

}
