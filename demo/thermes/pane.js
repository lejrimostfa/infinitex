// The aquarium's window: a wall of cast acrylic 45 cm thick, bonded from
// panels 3.2 m wide. What such a block does to the light:
//   reflection   Fresnel at the air side: 4% face on, a mirror at grazing
//                angles. It mirrors the hall (the probe). A second, fainter
//                reflection comes off the back face, a little displaced.
//   absorption   the block takes red first. Its path grows as the view
//                tilts (thickness / cos of the refracted angle), so the
//                window turns greener and darker towards its ends.
//   dispersion   towards grazing the three colours bend apart: fringes.
//   refraction   the curved wall bends what is behind it, more at its
//                ends; the casting is never flat, so the picture swims a little.
//   haze         the block scatters a little of the hall's light: a milky
//                veil, stronger on a slant.
//   wear         bond lines between panels; fine scratches and hand marks
//                at hand height; a film of algae along the foot.
// The tank behind is read from the frame already drawn (the scene's opaque
// parts), three taps for the dispersion. So the pane draws after them.
// uv in metres: u along the wall, v up from the sill.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { cameraWorldMatrix, dot, exp, float, fwidth, max, min, mix, mx_noise_float, normalView, positionViewDirection, screenUV, smoothstep, uv, vec2, vec3, viewportSharedTexture } from 'three/tsl';

const N = 1.49, THICK = 0.45, PANEL = 3.2;

export function createPane( { probe = null } = {} ) {

	const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false } );
	material.name = 'aquarium acrylic';
	const p = uv();
	const cosV = normalView.dot( positionViewDirection ).abs().clamp( 0.03, 1 ).toVar();
	const cosT = cosV.mul( cosV ).oneMinus().div( N * N ).oneMinus().sqrt(); // inside the block
	const path = float( THICK ).div( cosT ).toVar();
	const grazing = cosV.oneMinus();
	const fresnel = grazing.pow( 5 ).mul( 0.96 ).add( 0.04 ).toVar();

	// Wear. 1 below lo, 0 above hi (no reversed smoothstep: undefined on Metal).
	const below = ( lo, hi, x ) => smoothstep( lo, hi, x ).oneMinus();
	const px = max( fwidth( p.x ), fwidth( p.y ) ).max( 1e-5 ); // a pixel on the pane, m
	// Bond lines: 5 mm wide, between panels.
	const toBond = p.x.div( PANEL ).fract().sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( PANEL ).abs();
	const bond = min( toBond.add( px.mul( 0.5 ) ), 0.0025 ).sub( max( toBond.sub( px.mul( 0.5 ) ), - 0.0025 ) ).div( px ).clamp( 0, 1 );
	// Where hands reach: 0.2 to 1.3 m over the sill (1.1 to 2.2 m from the floor).
	const reach = smoothstep( float( 0.05 ), float( 0.4 ), p.y ).mul( below( float( 0.9 ), float( 1.5 ), p.y ) );
	const smudge = smoothstep( float( 0.15 ), float( 0.55 ), mx_noise_float( vec3( p.mul( 2.3 ), 3 ) ) ).mul( reach ).mul( mx_noise_float( vec3( p.mul( 19 ), 5 ) ).mul( 0.4 ).add( 0.7 ) );
	// Scratches: hairlines every way, seen only up close.
	const line = ( angle, seed ) => {

		const c = Math.cos( angle ), s = Math.sin( angle ), q = vec2( p.x.mul( c ).sub( p.y.mul( s ) ), p.x.mul( s ).add( p.y.mul( c ) ) );
		return below( float( 0.012 ), float( 0.03 ), mx_noise_float( vec3( q.x.mul( 3 ), q.y.mul( 120 ), seed ) ).abs() );

	};
	const scratch = max( line( 0.2, 7 ), max( line( 1.3, 11 ), line( 2.4, 17 ) ) ).mul( reach.mul( 0.8 ).add( 0.2 ) ).mul( below( float( 0.002 ), float( 0.008 ), px ) );
	// Algae on the water side, along the foot.
	const algae = below( float( 0 ), float( 0.7 ), p.y ).mul( mx_noise_float( vec3( p.mul( vec2( 1.2, 3 ) ), 9 ) ).mul( 0.5 ).add( 0.6 ) ).clamp( 0, 1 );

	// What is behind, bent. The wall's curve bends more towards its ends, the
	// casting's waviness swims, and each colour bends by its own amount.
	const wave = vec2( mx_noise_float( vec3( p.mul( 0.5 ), 21 ) ), mx_noise_float( vec3( p.mul( 0.5 ), 27 ) ) ).mul( 0.004 );
	// Kept slight: a slab with parallel faces shifts what is behind it, it hardly turns it. A strong
	// bend that grew towards the wall's ends stretched the picture at the sides of the screen.
	const bend = normalView.xy.mul( - 0.018 ).mul( grazing.mul( 1.2 ).add( 0.3 ) ).add( wave ).add( vec2( bond.mul( 0.004 ), 0 ) );
	const spread = grazing.pow( 2 ).mul( 0.5 ).add( 0.02 );
	// The frame ends at the screen's edge: a tap past it is folded back in (a mirror). Left to the
	// sampler it repeated the edge's last pixel: streaks along the sides of the screen.
	const fold = ( q ) => q.abs().oneMinus().abs().oneMinus();
	const tap = ( k ) => viewportSharedTexture( fold( screenUV.add( bend.mul( spread.mul( k ).add( 1 ) ) ) ) );
	const behind = vec3( tap( - 1 ).r, tap( 0 ).g, tap( 1 ).b );

	// Through the block: red goes first; more so on a slant.
	const kept = exp( vec3( 0.75, 0.16, 0.26 ).mul( path ).negate() );
	const haze = exp( path.mul( - 0.2 ) ).oneMinus().add( smudge.mul( 0.22 ) ).add( algae.mul( 0.3 ) ).add( bond.mul( 0.45 ) ).clamp( 0, 0.9 );
	// The veil: the hall's light scattered in the block, a milky sea green;
	// algae green along the foot.
	const veil = mix( vec3( 0.16, 0.26, 0.27 ), vec3( 0.05, 0.14, 0.06 ), algae.mul( 0.7 ) ).mul( 0.5 );

	let colour = behind.mul( kept ).mul( fresnel.oneMinus() ).mul( haze.oneMinus() ).add( veil.mul( haze ) );
	if ( probe ) {

		const mirror = positionViewDirection.negate().reflect( normalView );
		// The brightest things of the hall (the lit roses of the dome) are held down: their
		// mirror images must not outshine the tank.
		const front = probe.sample( mirror.transformDirection( cameraWorldMatrix ), smudge.mul( 0.3 ).add( 0.06 ) ).toVar();
		const held = ( c ) => c.mul( float( 0.7 ).div( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.7 ) ) ); // keeps the colour
		// Off the back face, through the block twice: tinted, displaced by the waviness.
		const back = probe.sample( mirror.add( vec3( wave.mul( 9 ), 0 ) ).normalize().transformDirection( cameraWorldMatrix ), float( 0.08 ) ).mul( kept ).mul( kept ).mul( 0.3 );
		colour = colour.add( held( front.add( back ) ).mul( fresnel ).mul( scratch.mul( 2.5 ).add( 1 ) ) ).add( front.mul( scratch ).mul( 0.03 ) );

	}

	material.colorNode = colour;
	return material;

}
