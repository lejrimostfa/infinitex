// The dome's inside in aventurine glass: a deep blue glass with flakes of
// gold and mica held in its thickness, like stars in a night sky.
//   surface   softly polished glass: a sheen of the hall's light, no image
//   body      blue, darker towards the crown, with faint clouds inside
//   flakes    five layers, from 3 cm to 70 cm under the surface. The look
//             up of a layer is made where the view ray reaches that depth,
//             so the layers slide against each other as the eye moves:
//             that is what puts them inside the glass and not on it.
//             Deeper layers are dimmer and bluer (the glass absorbs).
//   glint     each flake is a tiny mirror with its own tilt. It is dim
//             until it faces the eye, then flashes: walking under the dome
//             makes the sky twinkle.
// A layer is a grid of cells in space, one flake a cell, cut by the surface
// at that depth: no pole, no seam, flakes of every apparent size.
// Sizes are those of a dome seen from 20 to 40 m (flakes of 2 to 10 cm), not
// of a jewel. A flake under a pixel is drawn a pixel wide and dimmed by as much.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { atan, cameraPosition, exp, float, fwidth, length, max, mix, mx_cell_noise_float, mx_noise_float, normalWorldGeometry, normalize, positionWorld, smoothstep, step, vec3 } from 'three/tsl';

export const STARGLASS_ALBEDO = [ 0.03, 0.05, 0.16 ];
// depth m, cell m, flake radius as a share of the cell, brightness
const LAYERS = [ [ 0.05, 0.3, 0.07, 1.0 ], [ 0.16, 0.44, 0.08, 0.9 ], [ 0.36, 0.62, 0.085, 0.8 ], [ 0.7, 0.9, 0.09, 0.7 ], [ 1.1, 1.3, 0.1, 0.6 ] ];

// position: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
export function createStarGlass( { halo = null, rings = null, ribs = 0, foot = 22, position = positionWorld } = {} ) {

	const material = new THREE.MeshPhysicalNodeMaterial();
	material.name = 'aventurine glass';
	const N = normalWorldGeometry, toEye = normalize( cameraPosition.sub( positionWorld ) ); // a difference: the same in any frame
	// Into the glass along the view ray (bent a little towards the normal,
	// as glass does), `depth` metres under the surface.
	const cosine = max( N.dot( toEye ), 0.25 );
	const into = normalize( toEye.negate().sub( N.mul( 0.45 ) ) );
	const under = ( depth ) => position.add( into.mul( float( depth ).div( cosine ) ) );

	const gold = vec3( 1.0, 0.78, 0.38 ), mica = vec3( 0.75, 0.88, 1.0 );
	let stars = vec3( 0 );
	LAYERS.forEach( ( [ depth, cell, share, gain ], k ) => {

		const g = under( depth ).div( cell ).add( k * 13.7 );
		const c = g.floor(), f = g.fract();
		const h = ( s ) => mx_cell_noise_float( c.add( s * 7.31 + k * 3.1 ) );
		const d = length( f.sub( vec3( h( 1 ), h( 2 ), h( 3 ) ).mul( 0.6 ).add( 0.2 ) ) ); // in cells
		const r = float( share ).mul( h( 4 ).mul( 0.9 ).add( 0.4 ) );
		const w = fwidth( d ).max( 1e-4 );
		const drawn = max( r, w.mul( 0.7 ) );
		const flake = smoothstep( drawn.mul( 0.35 ), drawn, d ).oneMinus().mul( r.div( drawn ).pow( 2 ) ); // 1 inside, 0 outside
		// Its own tilt: bright when its mirror faces the eye.
		const tilt = normalize( N.add( vec3( h( 5 ), h( 6 ), h( 7 ) ).sub( 0.5 ).mul( 1.1 ) ) );
		const glint = max( tilt.dot( toEye ), 0 ).pow( 22 ).mul( 5 ).add( 0.1 );
		const colour = mix( gold, mica, step( 0.62, h( 8 ) ) );
		// The glass over it takes red first.
		const through = exp( vec3( 2.2, 1.3, 0.4 ).mul( - depth ) );
		stars = stars.add( colour.mul( through ).mul( flake ).mul( glint ).mul( gain ) );

	} );

	// The body: blue, deeper at the crown, with clouds seen 30 cm inside.
	const up = smoothstep( float( foot ), float( foot * 2 ), position.y );
	const cloud = mx_noise_float( under( 0.3 ).mul( 0.35 ) ).mul( 0.5 ).add( 0.5 );
	const body = mix( vec3( 0.03, 0.08, 0.3 ), vec3( 0.008, 0.015, 0.09 ), up ).mul( cloud.mul( 0.8 ).add( 0.6 ) );
	// A gold ring round each oculus, set on the surface.
	let ring = rings ? step( rings, 0.2 ).mul( step( 0.04, rings ) ) : float( 0 );
	// Gilded ribs up the dome, one between each pair of roses, and a band at its foot.
	if ( ribs > 0 ) {

		const turn = atan( position.x, position.z ).div( 2 * Math.PI ).mul( ribs ).add( 0.5 ).fract().sub( 0.5 ).abs(); // 0 on a rib
		const across = turn.mul( position.xz.length().mul( 2 * Math.PI / ribs ) ); // metres
		ring = max( ring, max( step( across, 0.11 ), step( position.y, foot + 0.5 ) ) );

	}

	material.colorNode = mix( body, vec3( 1.0, 0.76, 0.33 ), ring );
	material.metalnessNode = ring;
	// A soft polish, not a mirror. As a mirror the dome showed a second image
	// of every rose beside it, and that image slid as the eye moved: it read
	// as the glass lagging behind the camera. (The probe is projected on the
	// hall's box, so on a dome the image was also in the wrong place.)
	material.roughnessNode = mix( float( 0.42 ), float( 0.3 ), ring );
	material.clearcoatNode = float( 0.25 );
	material.clearcoatRoughnessNode = float( 0.35 );
	// The flakes light themselves: their mirrors return the hall's light.
	const light = stars.mul( ring.oneMinus() ).mul( 0.5 );
	material.emissiveNode = halo ? light.add( halo ) : light;
	return material;

}
