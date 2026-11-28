// Real relief up close: parallax occlusion mapping with self-shadows.
// A bump (normal) map tilts the light but the surface stays flat. Up close
// that shows: canyon floors should slide behind the ridges as the camera
// moves, ridges should hide part of the floor and cast shadows into it.
// So the view ray is marched through the family's height field, and the
// family is drawn where the ray hits it.
//   gate     the march runs only where the relief spans a few pixels
//            (depth / footprint): far views keep the plain bump, free
//   march    `steps` linear steps down to the deepest point (stop at the
//            first one inside), then 6 bisections: no terraces
//   normal   central differences of the height at the hit, one footprint
//            apart: walls become steep where the height drops
//   shadow   a second march from the hit toward the key light; a ridge
//            above the ray darkens the point (soft over 8 percent of H)
// The height callback h(q) returns metres, 0 at the top, negative below,
// never under -H. It must not use screen derivatives: it runs inside a
// loop. Use the footprint passed to the family's height() instead.

import { Vector3 } from 'three';
import { vec2, vec3, vec4, float, Fn, If, Loop, Break, uniform, smoothstep, step, clamp, ceil, fract, mix, dot, screenCoordinate, uv, positionView, tangentView, bitangentView, tangentGeometry, normalViewGeometry, cameraViewMatrix } from 'three/tsl';
import { footprint, withFootprint, perturbNormal } from './lod.js';

// Direction toward the key light, world space. The cube demo light sits at
// (1.5, 2.5, 2.2) aiming at the origin; a game sets its own.
export const reliefLight = uniform( new Vector3( 1.5, 2.5, 2.2 ).normalize() );

// setReliefMarch( false ): no family is marched, whatever its preset says
// (the demos' ?norelief, to measure what the march costs).
let MARCH = true;
export function setReliefMarch( on ) { MARCH = !! on; }

export function reliefMarch( p, fp, h, H, { steps = 40, shadowSteps = 12, refine = 6, stepLen = null, minSteps = 3, secant = false, fade = [ 1.0, 4.0 ], dither = false } = {} ) {

	// Geometry normal: the final normalView depends on this march.
	const N = normalViewGeometry, T = tangentView.normalize();
	// Own bitangent: the shared bitangentView variable, used here and in the
	// normal pass, would be declared twice in the shader.
	const B = N.cross( T ).mul( tangentGeometry.w ).normalize();
	const V = positionView.negate().normalize();
	const vt = vec3( dot( V, T ), dot( V, B ), dot( V, N ).max( 0.08 ) );
	const dir = vt.xy.div( vt.z ).negate(); // surface shift per metre of depth
	const w = smoothstep( fade[ 0 ], fade[ 1 ], H.div( fp ) ).toVar( 'ix_relief_w' );
	const Hs = H.mul( w ).max( 1e-9 ).toVar( 'ix_relief_H' );
	const depthAt = ( q ) => h( q ).negate().mul( w );
	const d2in = ( d ) => step( depthAt( p.add( dir.mul( d ) ) ), d ); // 1 if the ray at depth d is inside

	// Light in the tangent frame. The frame is computed here and passed in,
	// so its variables are declared outside the branch.
	const Lv = cameraViewMatrix.mul( vec4( reliefLight, 0 ) ).xyz.normalize();
	const lt = vec3( dot( Lv, T ), dot( Lv, B ), dot( Lv, N ).max( 0.02 ) );
	const lstep = lt.xy.div( lt.z );

	// x, y: hit point; z: depth of the hit; w: lit share (1 = not shadowed).
	const march = Fn( ( [ dir, lstep ] ) => {

		const res = vec4( p, 0, 1 ).toVar();
		If( w.greaterThan( 0 ), () => {

			// g > 0: the ray at depth d is still above the surface.
			const g = ( d ) => depthAt( p.add( dir.mul( d ) ) ).sub( d );
			// stepLen: as many steps as the ray's travel along the surface
			// needs, so a view from the front pays a few steps only.
			const count = ( travel, lo, hi ) => stepLen ? clamp( ceil( travel.div( stepLen ) ), lo, hi ) : float( hi );
			const n = count( dir.length().mul( Hs ), minSteps, steps ).toVar();
			// Linear search for the first step inside, then bisection between
			// the last step outside and the first inside: no terraces.
			// dither: each pixel starts its steps at its own depth (interleaved
			// gradient noise). With few steps a ray that skims a ridge finds
			// it or misses it by whole rows of pixels, which draws combs along
			// the ridge; the dither turns them into grain one pixel wide. The
			// last step may then stop short of the floor: the floor ends the
			// bracket anyway.
			const phase = dither ? fract( fract( screenCoordinate.x.mul( 0.06711056 ).add( screenCoordinate.y.mul( 0.00583715 ) ) ).mul( 52.9829189 ) ).mul( 0.999 ).add( 0.001 ) : float( 1 );
			const dA = float( 0 ).toVar(), dB = Hs.toVar();
			const gA = ( secant ? g( float( 0 ) ) : Hs ).toVar(), gB = float( 0 ).toVar();
			Loop( steps, ( { i } ) => {

				If( float( i ).greaterThanEqual( n ), () => { Break(); } );
				const d = float( i ).add( phase ).div( n ).mul( Hs );
				const gd = g( d ).toVar();
				If( gd.lessThanEqual( 0 ), () => { // the ray is inside

					dB.assign( d );
					gB.assign( gd );
					Break();

				} );
				dA.assign( d );
				gA.assign( gd );

			} );
			Loop( refine, () => {

				const m = dA.add( dB ).mul( 0.5 );
				const gm = g( m ).toVar();
				const inside = step( gm, 0 );
				dB.assign( mix( dB, m, inside ) );
				gB.assign( mix( gB, gm, inside ) );
				dA.assign( mix( m, dA, inside ) );
				gA.assign( mix( gm, gA, inside ) );

			} );
			// secant: one last straight-line step between the two ends. On a
			// smooth slope it lands far closer than the bracket, so fewer
			// bisections do; at a wall it stays inside the bracket.
			const depth = ( secant ? dA.add( dB.sub( dA ).mul( gA.div( gA.sub( gB ).max( 1e-12 ) ).clamp( 0, 1 ) ) ) : dA.add( dB ).mul( 0.5 ) ).toVar();
			const hit = p.add( dir.mul( depth ) ).toVar();
			// Toward the light: is the terrain ever above the ray?
			const occ = float( 0 ).toVar();
			const n2 = count( lstep.length().mul( depth ), 1, shadowSteps ).toVar();
			Loop( shadowSteps, ( { i } ) => {

				If( float( i ).greaterThanEqual( n2 ), () => { Break(); } );
				const s = float( i ).add( 1 ).div( n2 ).mul( depth );
				const above = depth.sub( s ).sub( depthAt( hit.add( lstep.mul( s ) ) ) );
				occ.assign( occ.max( above.div( Hs.mul( 0.08 ) ) ) );

			} );
			res.assign( vec4( hit, depth, float( 1 ).sub( clamp( occ, 0, 1 ) ) ) );

		} );
		return res;

	} )( dir.toVar( 'ix_relief_dir' ), lstep.toVar( 'ix_relief_lstep' ) ).toVar( 'ix_relief' );

	const hit = march.xy;
	const slopeFn = Fn( () => {

		const sl = vec2( 0 ).toVar();
		If( w.greaterThan( 0 ), () => {

			const e = fp.max( Hs.mul( 0.02 ) );
			const sx = h( hit.add( vec2( e, 0 ) ) ).sub( h( hit.sub( vec2( e, 0 ) ) ) );
			const sy = h( hit.add( vec2( 0, e ) ) ).sub( h( hit.sub( vec2( 0, e ) ) ) );
			sl.assign( vec2( sx, sy ).div( e.mul( 2 ) ).mul( w ) );

		} );
		return sl;

	} );
	// slope(): built only when read (a family with its own normal skips it).
	let slope = null;
	return { p: hit, depth: march.z, shadow: march.w, H: Hs, w, slope: () => slope ??= slopeFn().toVar( 'ix_relief_slope' ) };

}

// Builds a family with relief (preset.relief, or always when the family
// sets reliefDefault). The family exposes height( u, p, fp ) -> { H, h } or
// null when this preset has no relief. It is drawn at the hit point with
// the footprint of the real pixel; its own derivative-based relief is off
// there (the march replaces it). Optional fields next to H and h:
//   steps, shadowSteps, refine   march sizes for this height field
//   stepLen     metres of travel along the surface per step: the step
//               counts then follow the view and light angles (at most
//               steps and shadowSteps)
//   secant      a last straight-line step after the bisections
//   dither      each pixel offsets its steps (few steps without combs)
//   fade        [ lo, hi ]: the march fades in between lo and hi pixels of
//               relief depth (default 1 to 4)
//   ownNormal   the family's normal already has this relief (knit: the
//               yarn cylinders, in closed form), so no slope is added
//   ownAO       the family already darkens its hollows
//   shadow      share of the light a shadowed point loses (default 0.85)
export function buildRelief( impl, uniforms, buildOpts, preset ) {

	const p = ( buildOpts.coords ?? uv() ).toVar( 'ix_relief_p' );
	const fp = footprint( p ).toVar( 'ix_relief_fp' );
	const R = MARCH ? impl.height?.( uniforms, p, fp ) : null;
	if ( ! R ) return impl.build( uniforms, buildOpts );
	const M = reliefMarch( p, fp, R.h, R.H, { steps: preset.relief_steps ?? R.steps ?? 40, shadowSteps: R.shadowSteps ?? 12, refine: R.refine ?? 6, stepLen: R.stepLen ?? null, minSteps: R.minSteps ?? 3, secant: !! R.secant, fade: R.fade ?? [ 1.0, 4.0 ], dither: !! R.dither } );
	// Base normal from the geometry: normalView would loop back through this
	// material's own normalNode, which now depends on the march.
	const baseNormal = buildOpts.baseNormal ?? normalViewGeometry;
	const nodes = withFootprint( fp, () => impl.build( uniforms, { ...buildOpts, baseNormal, coords: M.p, relief: { ...M, field: R } } ) );
	if ( ! R.ownNormal ) nodes.normalNode = perturbNormal( nodes.normalNode, M.slope(), tangentView, bitangentView ).normalize();
	// Shadowed floors lose most of the key light; deep floors see less sky.
	nodes.colorNode = nodes.colorNode.mul( mix( float( 1 ), M.shadow, M.w.mul( R.shadow ?? 0.85 ) ) );
	if ( R.ownAO ) return nodes;
	const ao = float( 1 ).sub( M.depth.div( M.H ).mul( M.w ).mul( 0.6 ) );
	nodes.aoNode = nodes.aoNode ? nodes.aoNode.mul( ao ) : ao;
	return nodes;

}
