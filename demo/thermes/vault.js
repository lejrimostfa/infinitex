// The dome's inside: a night sky in mosaic. Lapis tesserae, deeper towards
// the crown, sown with gold stars, a gold ring round each oculus. The gold
// is metal: it takes the hall's reflections and glints as the eye moves.
// The stained glass glows on it (thermes/glass.js halo).
// Tesserae of 2 cm, laid on the dome's own coordinates (uv in metres). As
// in mosaic.js the joints fade to their share of the surface from afar.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { abs, atan, cos, float, floor, fwidth, max, min, mix, mx_cell_noise_float, positionWorld, smoothstep, step, uv, vec2, vec3 } from 'three/tsl';

export const VAULT_ALBEDO = [ 0.06, 0.09, 0.22 ];
const T = 0.02;

// position: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
export function createVault( { halo = null, rings = null, position = positionWorld } = {} ) {

	const material = new THREE.MeshPhysicalNodeMaterial();
	material.name = 'vault mosaic';
	const p = uv(), cell = floor( p.div( T ) ), f = p.div( T ).fract(), q = cell.add( 0.5 ).mul( T );
	const h = mx_cell_noise_float( vec3( cell, 3 ) ), h2 = mx_cell_noise_float( vec3( cell, 11 ) );

	// Stars: one in most squares of 1.1 m, eight points, each its own size.
	const S = 1.1, sc = floor( q.div( S ) ), hs = mx_cell_noise_float( vec3( sc, 5 ) );
	const centre = sc.add( vec2( mx_cell_noise_float( vec3( sc, 7 ) ), mx_cell_noise_float( vec3( sc, 9 ) ) ).mul( 0.6 ).add( 0.2 ) ).mul( S );
	const d = q.sub( centre ), r = d.length(), th = atan( d.y, d.x );
	const reach = mix( float( 0.035 ), float( 0.13 ), abs( cos( th.mul( 4 ) ) ).pow( 6 ) ).mul( hs.mul( 0.9 ).add( 0.55 ) );
	const star = step( r, reach ).mul( step( 0.25, hs ) );
	// A gold ring round each oculus, from the page (distance to the rim, m).
	const ring = rings ? step( rings, 0.16 ).mul( step( 0.03, rings ) ) : float( 0 );
	const gold = max( star, ring ).toVar();

	// Lapis, lighter low down, each tessera its own shade.
	const up = smoothstep( float( 9 ), float( 20 ), position.y );
	const lapis = mix( vec3( 0.06, 0.14, 0.42 ), vec3( 0.015, 0.03, 0.14 ), up ).mul( h.mul( 0.5 ).add( 0.75 ) );
	const tessera = mix( lapis, vec3( 1.0, 0.76, 0.33 ).mul( h2.mul( 0.3 ).add( 0.8 ) ), gold );

	const fp = max( fwidth( p.x ), fwidth( p.y ) ).div( T );
	const e = min( min( f.x, f.x.oneMinus() ), min( f.y, f.y.oneMinus() ) );
	const J = 0.07, w = fp.max( 1e-4 );
	const covered = min( e.add( w.mul( 0.5 ) ), J ).sub( max( e.sub( w.mul( 0.5 ) ), 0 ) ).div( w ).clamp( 0, 1 );
	const far = smoothstep( float( 0.35 ), float( 0.9 ), fp );
	const joint = mix( covered, float( 0.14 ), far );

	material.colorNode = mix( tessera, vec3( 0.2, 0.2, 0.22 ), joint );
	material.metalnessNode = gold.mul( joint.oneMinus() );
	material.roughnessNode = mix( mix( h2.mul( 0.2 ).add( 0.35 ), h.mul( 0.2 ).add( 0.18 ).add( far.mul( 0.2 ) ), gold ), float( 0.9 ), joint );
	material.aoNode = joint.mul( 0.5 ).mul( far.oneMinus() ).oneMinus();
	if ( halo ) material.emissiveNode = halo;
	return material;

}
