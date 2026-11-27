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
import { Fn, If, Loop, abs, atan, cos, cross, float, max, mix, normalize, positionWorld, smoothstep, uniformArray, vec3, vec4 } from 'three/tsl';

// Ruby, cobalt, amber, emerald, violet: what each lets through.
const PALETTE = [ [ 0.85, 0.06, 0.08 ], [ 0.06, 0.2, 0.9 ], [ 1.0, 0.62, 0.1 ], [ 0.06, 0.62, 0.25 ], [ 0.5, 0.14, 0.7 ] ];

export function createStainedGlass( { rho, centre, holes } ) {

	const N = holes.length;
	const data = uniformArray( holes.map( ( h ) => new THREE.Vector4( h.c.x, h.c.y, h.c.z, h.r ) ), 'vec4' );
	const palette = uniformArray( PALETTE.map( ( c ) => new THREE.Vector3( ...c ) ), 'vec3' );
	const C = vec3( centre.x, centre.y, centre.z );

	// The rose at offset `d` from the middle of oculus `i` (int): a core,
	// eight petals, a ground, a rim, parted by leads.
	const rose = ( d, h, i ) => {

		const n = normalize( h.xyz.sub( C ) ), e1 = normalize( cross( vec3( 0, 1, 0 ), n ) ), e2 = cross( n, e1 );
		const x = d.dot( e1 ).div( h.w ), y = d.dot( e2 ).div( h.w );
		const r = x.mul( x ).add( y.mul( y ) ).sqrt(), theta = atan( y, x );
		const petalR = abs( cos( theta.mul( 4 ) ) ).mul( 0.42 ).add( 0.3 );
		const core = palette.element( i.mod( 5 ) ), petal = palette.element( i.add( 2 ).mod( 5 ) ), ground = palette.element( i.add( 3 ).mod( 5 ) ), rim = palette.element( 2 );
		const w = 0.035; // half width of a lead, in radii
		const edge = ( at ) => smoothstep( float( w ), float( w * 0.4 ), abs( r.sub( at ) ) );
		let c = mix( ground, petal, smoothstep( petalR.add( 0.01 ), petalR.sub( 0.01 ), r ) );
		c = mix( c, core, smoothstep( float( 0.21 ), float( 0.19 ), r ) );
		c = mix( c, rim, smoothstep( float( 0.85 ), float( 0.87 ), r ) );
		const lead = max( max( edge( float( 0.2 ) ), edge( petalR ) ), edge( float( 0.86 ) ) );
		return c.mul( lead.oneMinus() );

	};

	// rgb: the glass's colour on the ray; w: 1 when the ray goes through an
	// oculus (stained or, for `open` ones, clear), 0 when it meets the dome.
	const through = Fn( ( [ origin, direction ] ) => {

		const oc = origin.sub( C ), b = oc.dot( direction ), c = oc.dot( oc ).sub( rho * rho );
		const t = b.negate().add( b.mul( b ).sub( c ).max( 0 ).sqrt() );
		const Q = origin.add( direction.mul( t ) ).toVar();
		const out = vec4( 1, 1, 1, 0 ).toVar();
		Loop( N, ( { i } ) => {

			const h = data.element( i ).toVar(), d = Q.sub( h.xyz ).toVar();
			If( d.length().lessThan( h.w ), () => { out.assign( vec4( rose( d, h, i ), 1 ) ); } );

		} );
		// The central oculus, open: clear.
		If( Q.sub( vec3( centre.x, centre.y + rho, centre.z ) ).length().lessThan( 1.5 ), () => { out.assign( vec4( 1 ) ); } );
		return out;

	} );
	const tint = ( origin, direction ) => through( origin, direction ).xyz;

	// The discs: one mesh for all, each facing the dome's centre.
	const pos = [], index = [], which = [];
	holes.forEach( ( h, k ) => {

		const n = h.c.clone().sub( centre ).normalize(), e1 = new THREE.Vector3( 0, 1, 0 ).cross( n ).normalize(), e2 = n.clone().cross( e1 );
		const base = pos.length / 3, S = 40, mid = h.c.clone().addScaledVector( n, 0.03 );
		pos.push( ...mid.toArray() ); which.push( k );
		for ( let s = 0; s < S; s ++ ) {

			const a = s / S * 2 * Math.PI, p = mid.clone().addScaledVector( e1, Math.cos( a ) * h.r * 1.04 ).addScaledVector( e2, Math.sin( a ) * h.r * 1.04 );
			pos.push( ...p.toArray() ); which.push( k );
			index.push( base, base + 1 + s, base + 1 + ( s + 1 ) % S );

		}

	} );
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	geometry.setIndex( index );
	const material = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	// Seen from below, a point of a disc is its own exit point: the same
	// lookup, along the ray from the dome's centre.
	material.colorNode = tint( C, normalize( positionWorld.sub( C ) ) ).mul( 1.6 );
	const discs = new THREE.Mesh( geometry, material );
	discs.name = 'stained glass';
	discs.frustumCulled = false;

	return { discs, tint, through };

}
