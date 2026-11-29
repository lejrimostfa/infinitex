// Three surfaces whose colour is made by structure, not pigment.
//
// cd            the data side of a compact disc (size_mm across). Pits in a
//               spiral track 1.6 um apart, always under a pixel: a grating
//               whose lines are circles, so the rainbow runs along the
//               radius and turns with the view (first and second orders).
//               Hub, clear ring, data zone, rim; hairline scratches
// privacy       a privacy film over a lit screen: microlouvers feature_mm
//               apart, tall as 0.85 gaps. Head on the picture shows; past 50
//               degrees across the louvers it goes black. Under it a desktop
//               (wallpaper of color and color2, two windows), one per size_mm
// photoelastic  a clear plastic plate with holes, under load, between
//               crossed polarisers with a light behind: stress fringes.
//               Retardation grows around each hole (Kirsch); amount sets
//               the number of fringe orders. Fringes closer than two pixels
//               give way to their mean, a pale grey
// Colours come from core/optics.js (spectral, interference).

import { vec2, vec3, float, floor, fract, clamp, smoothstep, mix, max, dFdx, dFdy } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { valueNoise, wrapCoord } from '../../core/hash.js';
import { spectral, viewTangent, upTangent, interference } from '../../core/optics.js';
import { thin } from '../../core/states_shape.js';
import { scratches } from '../stone/common.js';


export function buildCd( p, fp, u ) {

	const D = u.sizeM, cell = D.mul( 1.06 );
	const c = fract( p.div( cell ) ).sub( 0.5 ).mul( cell ), r = c.length().max( 1e-6 ), g = c.div( r ).toVar();
	const R = r.div( D.mul( 0.5 ) ); // 1 at the rim
	const disc = clamp( float( 1 ).sub( R ).mul( D.mul( 0.5 ) ).div( fp ).add( 0.5 ), 0, 1 );
	const hole = clamp( float( 0.125 ).sub( R ).mul( D.mul( 0.5 ) ).div( fp ).add( 0.5 ), 0, 1 );
	const data = smoothstep( 0.38, 0.4, R ).mul( smoothstep( 0.98, 0.96, R ) );
	// Grating: lambda = d |k . g| / m, k the sum of view and light.
	const V = viewTangent(), L = upTangent();
	const k = vec2( V.x.add( L.x ), V.y.add( L.y ) ).dot( g ).abs();
	const lam = k.mul( 1600 );
	const fire = spectral( lam ).add( spectral( lam.mul( 0.5 ) ).mul( 0.6 ) ).mul( data ).mul( u.amount );
	const silver = vec3( 0.78, 0.8, 0.83 ).mul( mix( float( 0.85 ), float( 1 ), data ) );
	const scr = scratches( p, fp, float( 0.01 ), 1.2e-5, 0.35, 4 ).mul( disc );
	const back = u.color3;
	const color = mix( back, mix( silver, silver.mul( 0.35 ).add( fire.mul( 0.7 ) ), data ), disc.mul( hole.oneMinus() ) ).add( scr.mul( 0.15 ) );
	return { color: clamp( color, 0, 1 ), emissive: fire.mul( disc ).mul( 0.25 ).mul( u.glow ), metal: disc.mul( hole.oneMinus() ).mul( 0.85 ), slope: vec2( 0 ), rough: mix( float( 0.5 ), u.roughness, disc ).add( scr.mul( 0.2 ) ), s2: float( 0 ), cavity: hole.mul( disc ), coat: disc.mul( hole.oneMinus() ), coatRough: float( 0.02 ) };

}

export function buildPrivacy( p, fp, u ) {

	const P = u.featureM;
	const V = viewTangent();
	// Louvers along y: the view across them (x) is what they cut.
	const tanX = V.x.abs().div( V.z.max( 0.05 ) );
	const open = float( 1 ).sub( tanX.mul( 0.85 ) ).max( 0 ).toVar(); // share of the gap the eye sees through: black past 50 degrees
	const x = fract( p.x.div( P ) ).sub( 0.5 ).abs();
	const wP = fadeIn( P, fp, 3.0, 7.0 );
	const louver = thin( x.sub( 0.5 ).mul( P ), P.mul( 0.06 ), fp ).mul( wP ).add( wP.oneMinus().mul( 0.12 ) );
	// The screen under it: a desktop, one per size_mm. A soft wallpaper and
	// two windows; every edge is anti-aliased by the footprint.
	const q = fract( p.div( u.sizeM ) ), fq = fp.div( u.sizeM );
	const wall = mix( u.color, u.color2, valueNoise( q.mul( 2.5 ).add( 3.3 ) ) ).mul( valueNoise( q.mul( 6 ).add( 8.1 ) ).mul( 0.3 ).add( 0.75 ) );
	const win = ( lo, hi ) => clamp( q.sub( lo ).min( hi.sub( q ) ).min( 1 ).x.min( q.sub( lo ).min( hi.sub( q ) ).y ).div( fq ).add( 0.5 ), 0, 1 );
	const w1 = win( vec2( 0.12, 0.3 ), vec2( 0.62, 0.82 ) ), w2 = win( vec2( 0.5, 0.12 ), vec2( 0.88, 0.5 ) );
	const bar = win( vec2( 0.12, 0.76 ), vec2( 0.62, 0.82 ) );
	let img = mix( wall, vec3( 0.92, 0.93, 0.95 ), w1 );
	img = mix( img, u.color2.mul( 0.5 ).add( 0.1 ), bar );
	img = mix( img, vec3( 0.16, 0.17, 0.2 ), w2 );
	const light = img.mul( open ).mul( louver.oneMinus() ).mul( u.glow );
	return { color: vec3( 0.015 ), emissive: light, slope: vec2( 0 ), rough: u.roughness, s2: float( 0 ), cavity: float( 0 ), coat: u.coat, coatRough: float( 0.12 ) };

}

export function buildPhotoelastic( p, fp, u ) {

	const C = u.sizeM, a = C.mul( 0.16 );
	const c = fract( p.div( C ).add( vec2( 0, floor( p.x.div( C ) ).mul( 0.5 ) ) ) ).sub( 0.5 ).mul( C );
	const rho = c.length().max( 1e-6 ), cos2 = c.x.mul( c.x ).sub( c.y.mul( c.y ) ).div( rho.mul( rho ) );
	// Plate in tension along x with a hole of radius a: difference of the
	// principal stresses (Kirsch), in units of the far stress.
	const q2 = a.mul( a ).div( rho.mul( rho ) ).min( 1 ), q4 = q2.mul( q2 );
	const dsig = float( 1 ).add( q2.mul( 2 ).mul( cos2 ).negate() ).add( q4.mul( 3 ).mul( cos2 ) ).abs().add( q2.mul( 0.5 ) );
	// A slow bend over the whole plate, so far fringes curve too.
	const bend = valueNoise( wrapCoord( p.div( C.mul( 3 ) ) ) ).mul( 0.8 );
	const ret = dsig.add( bend ).mul( u.amount ).mul( 1400 ).add( 120 ).toVar();
	const step = vec2( dFdx( ret ), dFdy( ret ) ).length(); // nm per pixel
	const fringes = mix( interference( ret ), vec3( 0.5 ), smoothstep( 120, 350, step ) );
	const hole = clamp( a.sub( rho ).div( fp ).add( 0.5 ), 0, 1 );
	const rim = thin( rho.sub( a ), fp.mul( 0.8 ), fp ).mul( 0.6 );
	const light = fringes.mul( hole.oneMinus() ).mul( rim.oneMinus() ).mul( u.glow );
	return { color: vec3( 0.02 ), emissive: light, slope: vec2( 0 ), rough: u.roughness, s2: float( 0 ), cavity: hole, coat: u.coat, coatRough: float( 0.05 ) };

}
