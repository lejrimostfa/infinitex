// Stained glass in the dome's small oculi: a rose in each, in jewel colours.
// One pattern function serves three uses, so they always agree:
//   discs   the glass seen from the hall, lit by the sky behind it
//   sun     the live sun's colour at a point: the glass its ray came through
//           (light.colorNode), so the patches on the floor carry the rose
//   bake    the same tint on the sun and sky rays of the vertex bake, so the
//           bounce light takes the colours too
// tint( origin, direction ): where the ray from `origin` leaves the dome's
// sphere, which oculus that is, and the glass's colour there. White when
// the ray meets no glass (the central oculus is open).
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { Fn, If, int, abs, atan, cos, cross, float, max, mix, normalize, positionWorld, smoothstep, uniform, uniformArray, vec3, vec4 } from 'three/tsl';

// Garnet, cobalt, amber, sea green and a pale honey: what each lets through.
// Muted on purpose: old glass, not neon.
// Lit glass is never near black: even a deep blue lets a little of every
// colour through.
const PALETTE = [ [ 0.9, 0.26, 0.24 ], [ 0.22, 0.42, 0.9 ], [ 0.98, 0.72, 0.3 ], [ 0.26, 0.7, 0.44 ], [ 0.75, 0.62, 0.5 ] ];

// The discs as the eye sees them, against `glow`, which also sets the halo they throw on the dome. At
// the full glow a disc is a white blot under the bloom: its pattern only shows held down this far.
const SEEN = 0.055; // `seen`: 1 while the reflection probe is taken, so the gold and the pool still mirror the full glow

// position: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
export function createStainedGlass( { rho, centre, holes, open = 1.5, position = positionWorld } ) {

	const glow = uniform( 8 ), seen = uniform( SEEN ); // the discs' brightness, against a sunlit wall at about 1

	const N = holes.length;
	const data = uniformArray( holes.map( ( h ) => new THREE.Vector4( h.c.x, h.c.y, h.c.z, h.r ) ), 'vec4' );
	const palette = uniformArray( PALETTE.map( ( c ) => new THREE.Vector3( ...c ) ), 'vec3' );
	const C = vec3( centre.x, centre.y, centre.z );

	// The roses stand on one ring, evenly spaced (building.js oculi()). So the
	// one nearest a point of the dome follows from its angle round the axis:
	// one lookup a pixel, not a loop over all of them. The sun's colour is
	// asked for on every lit pixel of the hall.
	const near = ( Q ) => {

		const v = Q.sub( C ), turn = atan( v.x, v.z ).div( 2 * Math.PI ).add( 1 ).fract(); // 0..1 round the axis
		return [ int( turn.mul( N ).round() ).mod( N ) ];

	};

	// 1 below lo, 0 above hi. (smoothstep with its edges reversed is undefined
	// on Metal: it gave negative light.)
	const below = ( lo, hi, x ) => smoothstep( lo, hi, x ).oneMinus();

	// The rose at offset `d` from the middle of oculus `i` (int): a core,
	// eight petals, a ground, a rim, parted by leads. `soft` (in radii) is
	// how far the image has spread on its way down: the zones run into each
	// other, the leads fill in, and at last only the mean colour is left.
	const rose = ( d, h, i, soft ) => {

		const n = normalize( h.xyz.sub( C ) ), e1 = normalize( cross( vec3( 0, 1, 0 ), n ) ), e2 = cross( n, e1 );
		const x = d.dot( e1 ).div( h.w ), y = d.dot( e2 ).div( h.w );
		const r = x.mul( x ).add( y.mul( y ) ).sqrt(), theta = atan( y, x );
		const petalR = abs( cos( theta.mul( 4 ) ) ).mul( 0.42 ).add( 0.3 );
		const core = palette.element( i.mod( 5 ) ), petal = palette.element( i.add( 2 ).mod( 5 ) ), ground = palette.element( i.add( 3 ).mod( 5 ) ), rim = palette.element( 2 );
		const w = 0.022; // half width of a lead, in radii
		const e = soft.mul( 0.6 ).add( 0.01 ); // half width of a zone's edge
		const edge = ( at ) => below( float( w * 0.4 ), float( w ), abs( r.sub( at ) ) );
		let c = mix( ground, petal, below( petalR.sub( e ), petalR.add( e ), r ) );
		c = mix( c, core, below( float( 0.2 ).sub( e ), float( 0.2 ).add( e ), r ) );
		c = mix( c, rim, smoothstep( float( 0.86 ).sub( e ), float( 0.86 ).add( e ), r ) );
		const lead = max( max( edge( float( 0.2 ) ), edge( petalR ) ), edge( float( 0.86 ) ) ).mul( soft.div( 0.1 ).oneMinus().clamp( 0, 1 ) );
		const mean = core.mul( 0.1 ).add( petal.mul( 0.45 ) ).add( ground.mul( 0.35 ) ).add( rim.mul( 0.1 ) );
		return mix( c.mul( lead.oneMinus() ), mean, smoothstep( float( 0.5 ), float( 1.6 ), soft ) );

	};

	// rgb: the glass's colour on the ray. w: how much of the light gets
	// through there, 1 inside an oculus (stained, or the open central one)
	// and 0 on the dome. `spread` is the blur's growth per metre below the
	// glass: the sun is a disc and the steam scatters, so the image of a
	// window is sharp on a sill and a soft pool of colour on the floor.
	// With a spread the rim fades inwards, so the light is gone before the
	// shadow's hard edge.
	const through = Fn( ( [ origin, direction, spread ] ) => {

		const oc = origin.sub( C ), b = oc.dot( direction ), c = oc.dot( oc ).sub( rho * rho );
		const t = b.negate().add( b.mul( b ).sub( c ).max( 0 ).sqrt() );
		const Q = origin.add( direction.mul( t ) ).toVar();
		const blur = t.mul( spread ).toVar(); // metres
		// The rim fades inwards over the blur, but never more than 70% of the
		// radius: a core of full light is kept.
		const fade = ( radius ) => blur.mul( 1.6 ).min( radius.mul( 0.7 ) ).add( 1e-3 );
		const out = vec4( 1, 1, 1, 0 ).toVar();
		// Only the nearest oculus of each ring can hold the point (see near()).
		for ( const i of near( Q ) ) {

			const h = data.element( i ).toVar(), d = Q.sub( h.xyz ).toVar(), dist = d.length();
			If( dist.lessThan( h.w ), () => {

				const soft = blur.div( h.w );
				out.assign( vec4( rose( d, h, i, soft ), below( h.w.sub( fade( h.w ) ), h.w, dist ) ) );

			} );

		}
		// The central oculus, open: clear.
		const dc = Q.sub( vec3( centre.x, centre.y + rho, centre.z ) ).length();
		If( dc.lessThan( open ), () => { out.assign( vec4( 1, 1, 1, below( float( open ).sub( fade( float( open ) ) ), float( open ), dc ) ) ); } );
		return out;

	} );
	// For the bake's rays and the discs: the glass as it is, no spread.
	const tint = ( origin, direction ) => through( origin, direction, float( 0 ) ).xyz;
	// The live sun at a point: coloured, and soft.
	const sunlight = ( origin, direction, spread = 0.025 ) => { const g = through( origin, direction, float( spread ) ); return g.xyz.mul( g.w ); };

	// The glow each glass throws on the plaster round it: its mean colour,
	// fading over about a metre from the rim. For the dome's emissive.
	const halo = Fn( ( [ point ] ) => {

		const sum = vec3( 0 ).toVar();
		for ( const i of near( point ) ) {

			const h = data.element( i ).toVar(), away = point.sub( h.xyz ).length().sub( h.w ).max( 0 );
			If( away.lessThan( 2.5 ), () => {

				const mean = palette.element( i.mod( 5 ) ).mul( 0.15 ).add( palette.element( i.add( 2 ).mod( 5 ) ).mul( 0.45 ) ).add( palette.element( i.add( 3 ).mod( 5 ) ).mul( 0.4 ) );
				sum.addAssign( mean.mul( away.div( 0.55 ).negate().exp() ) );

			} );

		}
		return sum;

	} );

	// Distance from a point of the dome to the rim of the nearest oculus, m
	// (for a ring of gold round each, thermes/vault.js).
	const rimDistance = Fn( ( [ point ] ) => {

		const best = float( 9 ).toVar();
		for ( const i of near( point ) ) { const h = data.element( i ); best.assign( best.min( point.sub( h.xyz ).length().sub( h.w ) ) ); }
		return best;

	} );

	// The discs: one mesh for all, each facing the dome's centre.
	const pos = [], nor = [], index = [], which = [];
	holes.forEach( ( h, k ) => {

		const n = h.c.clone().sub( centre ).normalize(), e1 = new THREE.Vector3( 0, 1, 0 ).cross( n ).normalize(), e2 = n.clone().cross( e1 );
		const base = pos.length / 3, S = 40, mid = h.c.clone().addScaledVector( n, 0.03 );
		pos.push( ...mid.toArray() ); nor.push( ...n.toArray() ); which.push( k );
		for ( let s = 0; s < S; s ++ ) {

			const a = s / S * 2 * Math.PI, p = mid.clone().addScaledVector( e1, Math.cos( a ) * h.r * 1.04 ).addScaledVector( e2, Math.sin( a ) * h.r * 1.04 );
			pos.push( ...p.toArray() ); nor.push( ...n.toArray() ); which.push( k );
			index.push( base, base + 1 + s, base + 1 + ( s + 1 ) % S );

		}

	} );
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	// Normals, along the winding (a double-sided face seen from the hall turns its own): the screen's
	// ambient occlusion reads them. Without them it took each disc for a pit, and printed it dark.
	geometry.setAttribute( 'normal', new THREE.Float32BufferAttribute( nor, 3 ) );
	geometry.setIndex( index );
	const material = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	// Seen from below, a point of a disc is its own exit point: the same
	// lookup, along the ray from the dome's centre.
	// Backlit by the sky: several times brighter than the plaster round it, or
	// the glass reads as dark paint on the ceiling. A little white is let
	// through, as real glass does, so the deep colours glow instead of going black.
	material.colorNode = tint( C, normalize( position.sub( C ) ) ).mul( glow ).add( glow.mul( 0.07 ) ).mul( seen );
	// It gives its own light: no ambient occlusion on it. (An unlit material still takes the screen's AO, which is
	// one frame late: on a turning camera the glass flashed white and its dark print trailed behind it.)
	material.lights = false;
	const discs = new THREE.Mesh( geometry, material );
	discs.name = 'stained glass';
	discs.frustumCulled = false;

	return { discs, tint, through, sunlight, glow, seen, SEEN, halo, rimDistance };

}
