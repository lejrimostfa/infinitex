// An ancient wall mosaic for the baths' dado: stone and glass tesserae of
// 12 mm in lime mortar, gold ones among them.
// The design, bottom to top (v in metres up the wall, u along it):
//   0.00 - 0.24  a dark porphyry plinth
//   0.24 - 0.50  a running wave, gold on lapis
//   0.50 - 3.00  the field: overlapping scales (ivory, sea green, lapis) with
//                gold outlines
//   3.00 - 3.34  a twisted band, gold and red on ivory
//   3.34 - 3.60  a gold frieze
// Each tessera takes the design's colour at its own middle, then its own
// shade. The mortar joints are filtered over the pixel and fade to their
// share of the surface when a pixel holds several tesserae, so nothing
// crawls from afar (the footprint rules of src/core/lod.js).
// Gold tesserae are metal, each tilted a little: they catch the light one
// by one.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { abs, bitangentView, cos, float, floor, fwidth, max, min, mix, mx_cell_noise_float, normalView, sin, smoothstep, step, tangentView, uv, vec2, vec3 } from 'three/tsl';

export const MOSAIC_ALBEDO = [ 0.3, 0.3, 0.27 ];
const T = 0.012; // tessera, m

export function createMosaic() {

	const material = new THREE.MeshPhysicalNodeMaterial();
	material.name = 'mosaic';
	const p = uv();
	const cell = floor( p.div( T ) ), f = p.div( T ).fract();
	const q = cell.add( 0.5 ).mul( T ); // the tessera's middle, m
	const h = mx_cell_noise_float( vec3( cell, 3 ) ), h2 = mx_cell_noise_float( vec3( cell, 11 ) );

	const ivory = vec3( 0.78, 0.72, 0.58 ), lapis = vec3( 0.04, 0.09, 0.32 ), sea = vec3( 0.07, 0.34, 0.3 ), gold = vec3( 1.0, 0.76, 0.33 ), red = vec3( 0.42, 0.07, 0.06 ), porphyry = vec3( 0.2, 0.06, 0.09 );
	// How big a pixel is. Near, each tessera has one colour, taken at its middle. Once a pixel holds
	// several, a point taken at one tessera's middle is one of many: the picture was sampled, not seen,
	// and its fine lattice beat against the pixels (moire) while each tessera's own shade turned to
	// grain. So from there the design is read where the pixel is, its edges are spread over the
	// pixel, and each tessera's shade and gaps give way to their mean.
	const px = max( fwidth( p.x ), fwidth( p.y ) ), fp = px.div( T ); // pixel, in metres and in tesserae
	const far = smoothstep( float( 0.35 ), float( 0.9 ), fp ).toVar(); // tesserae no longer resolved
	const at = mix( q, p, far ), soft = px.mul( 0.75 ).mul( far ).max( 1e-5 );
	const edge = ( e, v, k = 1 ) => smoothstep( float( e ).sub( soft.mul( k ) ), float( e ).add( soft.mul( k ) ), v ); // 1 where v is over e
	const below = ( e, v, k = 1 ) => edge( e, v, k ).oneMinus();
	const x = at.x, y = at.y;

	// The field: scales in rows half a scale apart.
	const S = 0.2, row = floor( y.sub( 0.5 ).div( S * 0.5 ) );
	const lx = x.div( S ).add( row.mod( 2 ).mul( 0.5 ) ).fract().sub( 0.5 ).mul( S ), ly = y.sub( 0.5 ).sub( row.mul( S * 0.5 ) );
	const r = vec2( lx, ly ).length();
	// The scale under this one shows above its arc: take the nearer middle.
	const rUp = vec2( abs( lx ).sub( S * 0.5 ), ly.sub( S * 0.5 ) ).length();
	const rr = min( r, rUp );
	let field = mix( ivory, sea, edge( 0.034, rr ) );
	field = mix( field, lapis, edge( 0.064, rr ) );
	const outline = edge( 0.088, rr );
	// The wave band.
	const wy = y.sub( 0.37 ).div( 0.09 ), wave = sin( x.mul( 22 ) ).mul( 0.55 ).add( cos( x.mul( 44 ) ).mul( 0.18 ) );
	const waveGold = below( 0.28, abs( wy.sub( wave ) ), 1 / 0.09 );
	// The twisted band: two strands crossing.
	const ty = y.sub( 3.17 ).div( 0.13 ), s1 = abs( ty.sub( sin( x.mul( 16 ) ).mul( 0.7 ) ) ), s2 = abs( ty.add( sin( x.mul( 16 ) ).mul( 0.7 ) ) );
	const strandGold = below( 0.22, s1, 1 / 0.13 ), strandRed = below( 0.22, s2, 1 / 0.13 ).mul( strandGold.oneMinus() );

	const inBand = ( lo, hi ) => edge( lo, y ).mul( below( hi, y ) );
	const isGold = max( max( inBand( 0.5, 3.0 ).mul( outline ), inBand( 0.24, 0.5 ).mul( waveGold ) ), max( inBand( 3.0, 3.34 ).mul( strandGold ), edge( 3.34, y ) ) ).toVar();
	let design = porphyry;
	design = mix( design, lapis, inBand( 0.24, 0.5 ) );
	design = mix( design, field, inBand( 0.5, 3.0 ) );
	design = mix( design, mix( ivory, red, strandRed ), inBand( 3.0, 3.34 ) );
	design = mix( design, gold, isGold );
	// Thin dark lines part the bands.
	const line = ( at ) => below( 0.008, abs( y.sub( at ) ) );
	const rule = max( max( line( 0.24 ), line( 0.5 ) ), max( line( 3.0 ), line( 3.34 ) ) ).mul( float( 0.008 ).div( soft.max( 0.008 ) ) ); // a line thinner than the pixel keeps its share of it
	design = mix( design, vec3( 0.05, 0.04, 0.05 ), rule.mul( isGold.oneMinus() ) );

	// Each tessera its own shade; one in fourteen is missing or stained.
	const shade = mix( h.mul( 0.34 ).add( 0.82 ), float( 0.99 ), far ), lost = mix( step( 0.93, h2 ), float( 0.07 ), far );
	const tessera = mix( design.mul( shade ), vec3( 0.36, 0.33, 0.28 ), lost.mul( 0.7 ) );

	// Mortar: 0.9 mm either side of each edge, filtered over the pixel, then
	// its share of the area (about 15%) once a pixel holds several tesserae.
	const d = min( min( f.x, f.x.oneMinus() ), min( f.y, f.y.oneMinus() ) );
	const J = 0.075, w = fp.max( 1e-4 );
	const covered = min( d.add( w.mul( 0.5 ) ), J ).sub( max( d.sub( w.mul( 0.5 ) ), 0 ) ).div( w ).clamp( 0, 1 );
	const joint = mix( covered, float( 0.15 ), far );
	const mortar = vec3( 0.5, 0.47, 0.41 );

	material.colorNode = mix( tessera, mortar, joint );
	const metal = isGold.mul( lost.oneMinus() ).mul( joint.oneMinus() );
	material.metalnessNode = metal;
	// Glass and stone, a little uneven; gold leaf under glass, brighter.
	// Far off the gold's sparkle widens into a soft sheen.
	material.roughnessNode = mix( mix( mix( h2, float( 0.5 ), far ).mul( 0.25 ).add( 0.3 ), mix( h, float( 0.5 ), far ).mul( 0.2 ).add( 0.16 ).add( far.mul( 0.22 ) ), metal ), float( 0.9 ), joint );
	// Relief. Each tessera is set by hand, a little askew: its face tilts up
	// to about 7 degrees. Its edges are rounded down into the joint, and the
	// mortar sits 1 to 2 mm below. All of it fades out with the tesserae.
	const near = far.oneMinus();
	const tilt = vec2( h.sub( 0.5 ), h2.sub( 0.5 ) ).mul( 0.24 );
	const toEdge = vec2( f.x.sub( 0.5 ), f.y.sub( 0.5 ) );
	const rim = smoothstep( float( 0.3 ), float( 0.5 ), max( abs( toEdge.x ), abs( toEdge.y ) ) );
	const slope = tilt.add( toEdge.mul( rim ).mul( 1.6 ) ).mul( near );
	material.normalNode = normalView.sub( tangentView.mul( slope.x ) ).sub( bitangentView.mul( slope.y ) ).normalize();
	// The joint is a groove: it sees little of the room.
	material.aoNode = joint.mul( 0.65 ).mul( near ).oneMinus();
	return material;

}
