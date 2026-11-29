// Labradorite: a dark plagioclase feldspar in crystals of a few cm. As it
// cooled it split into lamellae 50 to 250 nm thick, parallel to one plane
// that leans a few degrees off the polished face. Light reflected by the
// stack interferes: a flash of one colour (blue, then green, gold, orange
// as the lamellae thicken) inside a narrow cone, dark outside it. Turn
// the slab: a crystal lights up, its neighbour goes out.
//   L0 crystals angular grains of grain_mm, each its own lamella plane
//   L0 zones    growth zones of layer_mm inside a crystal, each one
//               thickness, so one colour: stepped contours
//   L1 twins    albite twins, stripes of vein_mm: every other stripe is
//               the mirror image, so the two sets flash at different angles
//   L2 flaws    cleavage hairlines along the twins, black needles of
//               ilmenite (10 um), a faint seam between crystals
// color = body, color4 = needles. schiller scales the flash.

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, clamp, max } from 'three/tsl';
import { fadeIn, fadeOn, gate } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { spectral, viewTangent, upTangent } from '../../core/optics.js';
import { dir2, band, lines, scratches, fbm } from './common.js';

// Flash of a lamella stack whose mirror direction leans by `tilt`: full
// when the eye looks down that direction, gone 35 degrees away from it.
// A room is lit from many sides, so the cone is tested against the eye
// alone, with a little more when the mirrored ray points up to the lamps.
function flashOf( tilt, V, L ) {

	const g = vec3( tilt, 1 ).normalize();
	const c = V.dot( g );
	const R = g.mul( c.mul( 2 ) ).sub( V );
	return { k: smoothstep( 0.82, 0.975, c ).mul( R.dot( L ).max( 0 ).mul( 0.35 ).add( 0.65 ) ), c: c.clamp( 0, 1 ) };

}

export function buildLabradorite( p, fp, u ) {

	const s = u.seed, C = u.grainM, T = u.veinM, Z = u.layerM;
	const V = viewTangent(), L = upTangent();
	// In a gate: the same cell search costs several ms at the top level of
	// a graph and under one inside a branch (docs/performance.md).
	const xq = wrapCoord( p.div( C ) ).add( s.mul( 2.9 ) ).toVar();
	const X = gate( fadeOn( C, fp, 0.5 ), { id1: [ 0, 0 ], edge: 1 }, () => {

		const v = voronoi( xq, 0.9 );
		return { id1: v.id1, edge: v.edge };

	}, [ fp, xq ] );
	const h = hash3( X.id1.add( 3.3 ) ).toVar(), k = hash3( X.id1.add( 8.1 ) ).toVar();
	const wC = fadeIn( C, fp, 1.5, 4.0 );

	// Twins: stripes along one direction per crystal, widths uneven.
	const td = dir2( h.x.mul( 3.1416 ) ), tn = vec2( td.y.negate(), td.x );
	const ts = p.dot( tn ).div( T ).add( h.y.mul( 20 ) );
	const tw = ts.add( valueNoise( vec2( ts.mul( 0.35 ), h.z.mul( 30 ) ) ).mul( 1.8 ) ).toVar();
	const wT = fadeIn( T, fp, 1.5, 4.0 ).toVar();
	const TW = gate( fadeOn( T, fp, 1.5 ), { side: 0.5 }, () => {

		const id = floor( tw ), f = fract( tw ).sub( 0.5 );
		const here = step( 0.5, hash1( vec2( id, h.z.mul( 71 ) ) ) ), next = step( 0.5, hash1( vec2( id.add( f.sign() ), h.z.mul( 71 ) ) ) );
		// Distance to the nearest stripe border, in pixels: a soft edge.
		const e = clamp( float( 0.5 ).sub( f.abs() ).mul( T ).div( fp ).add( 0.5 ), 0, 1 );
		return { side: mix( next, here, e ) };

	}, [ fp, tw, h ] );
	const side = mix( float( 0.5 ), TW.side, wT ).toVar();

	// The lamella plane and its mirror image across the twin plane.
	// Up to 50 degrees off the face: from any one side about a third of
	// the crystals are inside their cone.
	const tiltA = dir2( k.x.mul( 6.2832 ) ).mul( k.y.mul( 1.1 ).add( 0.05 ) );
	const tiltB = tiltA.sub( tn.mul( tiltA.dot( tn ).mul( 2 ) ) );
	const fa = flashOf( tiltA, V, L ), fb = flashOf( tiltB, V, L );
	const flash = mix( fa.k, fb.k, side );
	const cosT = mix( fa.c, fb.c, side );

	// Growth zones: stepped contours of lamella thickness inside a crystal.
	const zn = fbm( p.add( h.xy.mul( 3 ) ), Z.mul( 2.5 ), fp, 3, 4 ).mul( 4 ).add( k.z.mul( 2 ) );
	const zi = floor( zn ), zf = fract( zn );
	const thick = mix( hash1( vec2( zi, k.z.mul( 13 ) ) ), hash1( vec2( zi.add( 1 ), k.z.mul( 13 ) ) ), smoothstep( 0.42, 0.58, zf ) );
	// 2 n d cos(theta): blue stacks are the most common, gold the thickest.
	const lambda = mix( float( 458 ), float( 590 ), thick.pow( 2.5 ) ).mul( mix( float( 1 ), cosT, 0.25 ) );
	const hue = spectral( lambda ).mul( 0.85 ).add( spectral( lambda.add( 26 ) ).mul( 0.2 ) );
	// The stack is never perfect: the flash is clouded at 2 mm and at 60 um.
	const cloud = fbm( p, float( 2e-3 ), fp, 3, 8 ).sub( 0.5 ).mul( 0.5 ).add( valueNoise( wrapCoord( p.div( 6e-5 ) ) ).sub( 0.5 ).mul( 0.3 ).mul( fadeIn( float( 6e-5 ), fp, 2.0, 5.0 ) ) ).add( 1 );
	const dull = step( 0.15, h.z ); // a few crystals carry no lamellae
	const fireNear = hue.mul( flash ).mul( dull ).mul( cloud ).mul( 0.8 );

	// Flaws. Cleavage hairlines along the twins, needles, crystal seams.
	const FL = gate( fadeOn( 2.4e-4, fp, 2.0 ), { clv: 0, ndl: 0 }, () => ( {
		clv: lines( p.dot( tn ), float( 2.4e-4 ), 2.5e-6, fp ).mul( smoothstep( 0.62, 0.75, valueNoise( wrapCoord( p.div( 9e-4 ) ).add( h.xy.mul( 30 ) ) ) ) ),
		ndl: scratches( p, fp, float( 6e-4 ), 6e-6, 0.4, 5 ).max( scratches( p, fp, float( 2e-4 ), 2.5e-6, 0.3, 9 ) ),
	} ), [ fp, h ] );
	const seam = band( X.edge.mul( C ), 2e-5, fp ).mul( fadeIn( float( 2e-4 ), fp, 1.0, 3.0 ) ).mul( wC );

	// Needles and cracks break the stack: no flash on them.
	const fire = mix( vec3( 0.03, 0.07, 0.13 ), fireNear, wC ).mul( u.schiller ).mul( float( 1 ).sub( FL.ndl.mul( 0.9 ) ) ).mul( float( 1 ).sub( FL.clv.mul( 0.5 ) ) ).mul( float( 1 ).sub( seam.mul( 0.7 ) ) );

	// Colour: the flash replaces the body where it shines.
	const tone = h.y.sub( 0.5 ).mul( 0.25 ).mul( wC ).add( side.sub( 0.5 ).mul( 0.1 ) ).add( 1 );
	let body = u.color.mul( tone ).mul( fbm( p, float( 6e-3 ), fp, 3, 6 ).sub( 0.5 ).mul( u.colorVar ).add( 1 ) );
	body = body.mul( float( 1 ).sub( seam.mul( 0.4 ) ) ).mul( float( 1 ).add( FL.clv.mul( 0.5 ) ) );
	body = mix( body, u.color4, FL.ndl.mul( 0.8 ) );
	const lit = max( fire.x, max( fire.y, fire.z ) );
	const color = body.mul( float( 1 ).sub( lit.mul( 0.8 ) ) ).add( fire.mul( 0.9 ) );

	const rough = mix( float( 0.4 ), float( 0.05 ), u.polish ).mul( u.roughness.div( 0.7 ) ).add( FL.clv.mul( 0.1 ) ).clamp( 0.03, 1 );
	const slope = vec2( side.sub( 0.5 ), 0 ).mul( 0.004 ).mul( wT );
	// The stack mirrors the room in its own colour, like a tinted metal.
	return { color: clamp( color, 0, 1 ), emissive: fire.mul( 0.15 ), metal: lit.mul( 0.35 ).min( 1 ), slope, cavity: seam.mul( 0.3 ), rough, s2: u.polish.oneMinus().mul( 0.02 ) };

}
