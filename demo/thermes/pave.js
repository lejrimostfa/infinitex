// Two matters of the baths drawn on the room's own positions (thermes/room.js):
//   pave( material, position, { openVestibule } )   the hall's floor: rings of slabs round the pool, an inlay, contact shadows
//   statueMarble( position )     the sculptures' statuary marble
// `position`: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { atan, float, fwidth, max, min, mix, mx_cell_noise_float, mx_noise_float, positionWorld, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { HALL, NICHES } from './building.js';
import { POSTS } from './fps.js';

// The floor is paved: rings of slabs 0.9 m deep round the pool, their end
// joints staggered from ring to ring. A joint is a groove 3 mm wide: darker,
// shadowed, with a rounded lip. Laid over the marble's own nodes.
export function pave( material, position = positionWorld, { openVestibule = false } = {} ) {

	const p = position.xz, r = p.length(), a = atan( p.x, p.y );
	const RING = 0.9, ring = r.div( RING ).floor();
	const toRing = r.div( RING ).fract().sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( RING ); // metres from the nearest ring joint
	const slabs = ring.add( 8 ).mul( 5 ).floor(); // slabs in this ring, about 1.1 m long
	const along = a.div( 2 * Math.PI ).mul( slabs ).add( ring.mul( 0.37 ) );
	const toEnd = along.fract().sub( 0.5 ).abs().oneMinus().sub( 0.5 ).mul( r.mul( 2 * Math.PI ).div( slabs ) );
	const d = min( toRing.abs(), toEnd.abs() );
	const w = fwidth( r ).max( 1e-4 );
	// The share of the pixel the groove covers (a box filter one pixel wide):
	// from afar a joint fades to a faint line, it does not thicken.
	const J = 0.0015;
	const joint = min( d.add( w.mul( 0.5 ) ), J ).sub( max( d.sub( w.mul( 0.5 ) ), - J ) ).div( w ).clamp( 0, 1 );
	const lip = smoothstep( float( 0.0015 ), float( 0.012 ), d ).oneMinus().mul( smoothstep( float( 0.004 ), float( 0.012 ), w ).oneMinus() );
	// Each slab its own cut of the stone: a little lighter or darker.
	const tone = mx_cell_noise_float( vec3( ring, along.floor(), 5 ) ).mul( 0.16 ).add( 0.92 );
	// Inlay: a radiating pattern of two marbles, 24 rays crossed by bands 3.6 m
	// deep, the dark stone a grey green (as the pool's).
	const ray = a.div( 2 * Math.PI ).mul( 24 ).floor(), band = r.sub( HALL.pool + 0.5 ).div( 3.6 ).floor();
	// The inlay stays in the hall: in a niche its rays would split the floor down the middle.
	const dark = ray.add( band ).mod( 2 ).abs().mul( step( r, HALL.R ) );
	const inlay = mix( vec3( 1 ), vec3( 0.2, 0.25, 0.23 ), dark );
	// Contact shadows. The baked light is held by vertices 60 cm apart: it
	// cannot keep the dark ring where a column or a statue meets the floor.
	// These stand at known places, so the ring is added here: darkest at the
	// foot, gone 1.2 m out.
	let contact = float( 1 );
	for ( const [ x, z, reach ] of POSTS ) {

		const out = p.sub( vec2( x, z ) ).length().sub( reach - 0.35 ).max( 0 ); // metres from the foot
		contact = contact.mul( out.div( 0.45 ).negate().exp().mul( 0.62 ).oneMinus() );

	}

	// And along the foot of the wall and of the pool's curb. In a niche, and in
	// the hall in front of one, the wall is the niche's: its sides, its back
	// (an open vestibule, the temple's, has none: the corridor goes on). Before, the hall's circle
	// darkened the floor across each opening as if a wall stood there.
	let toWall = float( HALL.R ).sub( r ).max( 0 );
	for ( const n of NICHES ) {

		const side = HALL.R * Math.sin( n.half ), chord = HALL.R * Math.cos( n.half );
		const x = p.x.mul( Math.cos( n.at ) ).sub( p.y.mul( Math.sin( n.at ) ) ), z = p.x.mul( Math.sin( n.at ) ).add( p.y.mul( Math.cos( n.at ) ) );
		let d = float( side ).sub( x.abs() );
		if ( n.name !== 'vestibule' || ! openVestibule ) d = min( d, float( chord + n.depth ).sub( z ) );
		toWall = mix( toWall, d.max( 0 ), step( x.abs(), side ).mul( step( chord, z ) ) );

	}

	const toCurb = r.sub( HALL.pool + 0.5 ).max( 0 );
	contact = contact.mul( toWall.div( 0.5 ).negate().exp().mul( 0.45 ).oneMinus() ).mul( toCurb.div( 0.3 ).negate().exp().mul( 0.5 ).oneMinus() );
	material.colorNode = material.colorNode.mul( tone ).mul( inlay ).mul( joint.mul( 0.6 ).oneMinus() ).mul( contact );
	material.aoNode = ( material.aoNode ?? float( 1 ) ).mul( joint.mul( 0.7 ).oneMinus() ).mul( lip.mul( 0.25 ).oneMinus() );
	material.roughnessNode = mix( material.roughnessNode ?? float( 0.5 ), float( 0.9 ), joint );
	return material;

}

// A statuary marble made for the sculptures: white, a faint grey veining and
// warm clouds from noise on the position, a soft polish. The infinitex marble
// laid on world coordinates came out black and streaked here (its relief
// wants UVs in metres, which a generated mesh does not have).
export function statueMarble( position = positionWorld ) {

	const stone = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.2 } );
	const p = position, cloud = mx_noise_float( p.mul( 1.4 ) ).mul( 0.5 ).add( 0.5 );
	const vein = mx_noise_float( vec3( p.x.mul( 3 ).add( mx_noise_float( p.mul( 2 ) ).mul( 1.5 ) ), p.y.mul( 0.8 ), p.z.mul( 3 ) ) ).abs().oneMinus().pow( 14 );
	stone.colorNode = mix( vec3( 0.86, 0.84, 0.8 ), vec3( 0.78, 0.74, 0.68 ), cloud.mul( 0.6 ) ).mul( vein.mul( 0.35 ).oneMinus() );
	stone.roughnessNode = float( 0.34 ).add( cloud.mul( 0.12 ) );
	stone.shadowSide = THREE.DoubleSide;
	return stone;

}
