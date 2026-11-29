// Two plastic sheets that bend light with ridges too fine to see far off.
//
// fresnel     a Fresnel lens sheet (a reading magnifier, a projector
//             screen) laid on a printed grid card. Concentric rings of
//             feature_mm, each a facet whose tilt grows with the radius
//             (focal length size_mm), then a step back down. Seen through
//             it the grid is magnified and broken at every step; the steps
//             are dark rings, the facets glint. One lens per size_mm
// lenticular  a lenticular print: cylindrical lenses of feature_mm along
//             angle_deg over two images cut in strips. Each lens shows the
//             strip under it that its curve points at the eye, so the
//             picture flips from day to night as the view passes 14
//             degrees across the lenses
// The ridges never alias: under two pixels they leave their slope spread
// to the roughness and the image to its view-dependent mean.

import { vec2, vec3, float, floor, fract, clamp, smoothstep, mix, step, atan, max } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { valueNoise } from '../../core/hash.js';
import { viewTangent } from '../../core/optics.js';
import { thin } from '../../core/states_shape.js';
import { landscape } from '../decor/landscape.js';
import { dir2 } from '../stone/common.js';

// A printed card: fine grid, a coarse grid, a few letters' worth of blocks.
function card( q, fp, u ) {

	const g = ( s, w ) => thin( fract( q.x.div( s ) ).sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( s ), w, fp )
		.max( thin( fract( q.y.div( s ) ).sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( s ), w, fp ) );
	const fine = g( float( 5e-3 ), float( 1.5e-4 ) ).mul( fadeIn( float( 5e-3 ), fp, 2.0, 5.0 ).mul( 0.9 ).add( 0.1 ) );
	const coarse = g( float( 0.025 ), float( 4e-4 ) );
	return mix( mix( vec3( 0.93, 0.91, 0.86 ), u.color2, fine.mul( 0.5 ) ), u.color, coarse.mul( 0.9 ) );

}

export function buildFresnel( p, fp, u ) {

	const F = u.sizeM, P = u.featureM;
	// One lens per cell of 1.2 focal lengths.
	const cell = F.mul( 1.2 ), c = fract( p.div( cell ) ).sub( 0.5 ).mul( cell );
	const r = c.length().max( 1e-6 ), rd = c.div( r );
	const t = fract( r.div( P ) ); // 0 at the start of a ring, 1 at its step
	// The facet tilt that sends light to the focus: tan = r / F.
	const tilt = r.div( F ).toVar();
	const wP = fadeIn( P, fp, 2.0, 5.0 ).toVar();
	// A step line is 0.08 of its ring: that share stands for it far off.
	const step0 = mix( float( 0.08 ), thin( t.min( t.oneMinus() ).mul( P ), P.mul( 0.04 ), fp ), wP );
	// The lens is the disc of radius 0.45 F; the sheet around it is flat.
	const RL = F.mul( 0.45 ), inLens = clamp( RL.sub( r ).div( fp ).add( 0.5 ), 0, 1 ).toVar();
	// Seen through it the card is magnified (2.2 at the middle, a little
	// less toward the rim: barrel) and slides against the view.
	const V = viewTangent();
	const M = mix( float( 2.2 ), float( 1.7 ), r.div( RL ).min( 1 ).mul( r.div( RL ).min( 1 ) ) );
	const centre = p.sub( c );
	const through = centre.add( c.div( M ) ).add( vec2( V.x, V.y ).mul( 0.012 ) );
	const seen = mix( card( p, fp, u ), card( through, fp.div( M ), u ), inLens );
	// The rim of the lens and its steps.
	const rim = thin( r.sub( RL ), fp.mul( 0.6 ).max( 2e-4 ), fp );
	const color = seen.mul( float( 1 ).sub( step0.mul( 0.6 ).mul( inLens ) ) ).mul( float( 1 ).sub( rim.mul( 0.5 ) ) ).mul( 0.94 );
	// Each facet tilts outward; the steps are drawn, not lit.
	// The light falls on the facets only (the steps face away), so their
	// tilt stays when the rings are under a pixel: it is the mean normal.
	const slope = rd.mul( tilt ).mul( u.relief ).mul( inLens );
	return { color: clamp( color, 0, 1 ), slope, rough: u.roughness, s2: float( 0 ), cavity: step0.mul( inLens ), coat: u.coat, coatRough: float( 0.03 ) };

}

// Slope spread handed to the roughness when the lenses are unresolved.
const S2 = 0.05;

export function buildLenticular( p, fp, u ) {

	const P = u.featureM, d = dir2( u.angle ), n = vec2( d.y.negate(), d.x );
	const x = p.dot( n ).div( P ), t = fract( x ).sub( 0.5 ); // across one lens, -0.5..0.5
	const V = viewTangent();
	const across = V.x.mul( n.x ).add( V.y.mul( n.y ) ).div( V.z.max( 0.2 ) );
	const wP = fadeIn( P, fp, 2.0, 5.0 ).toVar();
	// The lens points the strip under it at the eye: day on one side of
	// the normal, night on the other. Near, its curve tips the choice too.
	// The strips under a lens are sharp: they come in only once a lens is
	// 4 pixels wide, and their edge is never sharper than a pixel.
	const wS = fadeIn( P, fp, 4.0, 9.0 );
	const soft = float( 0.06 ).add( fp.div( P ).mul( 0.35 ).mul( wS ) );
	// The flip is 14 degrees off the normal: head on shows the day.
	const near = smoothstep( soft.negate(), soft, across.add( t.mul( 0.35 ) ).sub( 0.25 ) );
	// Unresolved, a pixel holds whole lenses: the share of the lens that
	// shows the night, the step above spread over the 0.35 of a lens.
	const far = clamp( across.sub( 0.25 ).div( 0.47 ).add( 0.5 ), 0, 1 );
	const pick = mix( far, near, wS );
	const q = fract( p.div( u.sizeM ) );
	const day = landscape( q );
	// Stars: the peaks of a noise, faded in with its cell (they are
	// smaller than a pixel well after the picture is sharp).
	const stars = smoothstep( 0.97, 1.0, valueNoise( q.mul( 160 ) ) ).mul( step( 0.55, q.y ) ).mul( fadeIn( u.sizeM.div( 160 ), fp, 4.0, 10.0 ) );
	const night = landscape( q ).mul( vec3( 0.16, 0.2, 0.42 ) ).add( stars.mul( 0.8 ) );
	const moon = smoothstep( 0.05, 0.045, q.sub( vec2( 0.25, 0.82 ) ).length() );
	const img = mix( day, mix( night, vec3( 0.95, 0.93, 0.8 ), moon ), pick );
	// Each lens a highlight on its crest, a darker groove between two.
	// A regular line under a pixel beats against the pixels: it comes in
	// once it is a pixel wide, its share (0.08) stands for it before.
	const groove = mix( float( 0.08 ), thin( t.abs().sub( 0.5 ).mul( P ), P.mul( 0.04 ), fp ), fadeIn( P.mul( 0.08 ), fp, 1.0, 3.0 ) );
	const color = img.mul( float( 1 ).sub( groove.mul( 0.3 ) ) );
	// Lens caps drawn as a smooth wave of slope 0.45 (a real array has a
	// crease between two lenses: it aliased), from 4 pixels a lens.
	// Unresolved: the spread S2 to the roughness, and the light of the
	// tilted normals (slopeLight: the mean sin^2 of the wave, 0.092).
	const slope = n.mul( t.mul( 6.2832 ).sin().mul( 0.45 ) ).mul( wS ).mul( u.relief );
	return { color: clamp( color, 0, 1 ), emissive: img.mul( 0.08 ), slope, rough: u.roughness, s2: wS.oneMinus().mul( S2 ).mul( u.relief ), slopeLight: wS.oneMinus().mul( 0.092 ).mul( u.relief ), cavity: groove, coat: u.coat, coatRough: float( 0.05 ) };

}
