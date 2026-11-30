// What the whale does to the water of the baths' tank.
//   snow     specks hanging in the water near the glass (marine snow),
//            drifting slowly. Near the whale they are pushed aside and
//            dragged along: the water it moves becomes visible.
//   bubbles  a trail rising from its fins, flukes and blowhole while it
//            swims, each with its own wobble, until the surface.
// Small opaque sprites in the scene itself (not the overlay pass), so the
// acrylic pane refracts and tints them like the rest of the tank.
//
// Event bus: none. update( t, dt, where, heading, swimming ) once per frame.

import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cos, exp, float, hash, instanceIndex, max, sin, smoothstep, uv, vec3 } from 'three/tsl';
import { HALL } from './building.js';
import { fromWhale, time, whaleU } from './tank.js';

// eye: the camera in the room's own frame (temple/roomkit.js roomFrame; default the world's): the specks are placed in it.
export function createWake( { group, from, to, floor, level, snow = 9000, bubbles = 500, eye = cameraPosition } ) {

	const R = HALL.R;
	// The snow.
	{

		const i = float( instanceIndex ), h = ( k ) => hash( i.mul( 5 ).add( k ) );
		const a = h( 0 ).mul( to - from ).add( from ), r = h( 1 ).mul( h( 1 ) ).mul( 30 ).add( R + 0.6 ); // denser near the glass
		const y = h( 2 ).sub( time.mul( h( 3 ).mul( 0.004 ).add( 0.002 ) ) ).fract().mul( level - floor - 1 ).add( floor + 0.6 ); // it sinks
		const sway = vec3( sin( time.mul( 0.13 ).add( h( 1 ).mul( 50 ) ) ), 0, cos( time.mul( 0.1 ).add( h( 2 ).mul( 50 ) ) ) ).mul( 0.5 );
		const rest = vec3( r.mul( sin( a ) ), y, r.mul( cos( a ) ) ).add( sway ).toVar();
		// The whale's bow wave: pushed off its axis, and drawn along its way.
		const off = fromWhale( rest ), d = off.length(), near = smoothstep( float( 4 ), float( 16 ), d ).oneMinus();
		const place = rest.add( off.div( d.max( 0.01 ) ).mul( near.mul( 4.5 ) ) ).add( whaleU.dir.mul( near.mul( near ).mul( 5 ) ) ).toVar();
		const material = new THREE.SpriteNodeMaterial( { alphaTest: 0.5 } );
		material.positionNode = place;
		const size = h( 4 ).mul( 0.03 ).add( 0.018 ), pixel = place.sub( eye ).length().mul( 0.0012 );
		material.scaleNode = max( size, pixel );
		const far = place.xz.length().sub( R ).mul( 0.07 ).negate();
		// Brighter where the whale stirs it up.
		material.colorNode = vec3( 0.32, 0.5, 0.55 ).mul( exp( far ) ).mul( near.mul( 1.6 ).add( 0.55 ) ).mul( size.div( max( size, pixel ) ).max( 0.3 ) );
		material.opacityNode = uv().sub( 0.5 ).length().mul( 2 ).oneMinus();
		const mesh = new THREE.InstancedMesh( new THREE.PlaneGeometry( 1, 1 ), material, snow );
		mesh.name = 'marine snow'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.userData.noFocus = true;
		group.add( mesh );

	}

	// The bubbles: a ring of slots, refilled one after the other.
	const at = new THREE.InstancedBufferAttribute( new Float32Array( bubbles * 4 ), 4 ), born = new Float32Array( bubbles ).fill( - 1e3 ), drift = new Float32Array( bubbles * 2 );
	at.setUsage( THREE.DynamicDrawUsage );
	for ( let k = 0; k < bubbles; k ++ ) at.setXYZW( k, 0, - 100, 0, 0 );
	const geometry = new THREE.PlaneGeometry( 1, 1 );
	geometry.setAttribute( 'at', at );
	const material = new THREE.SpriteNodeMaterial( { alphaTest: 0.5 } );
	const p = attribute( 'at', 'vec4' );
	material.positionNode = p.xyz;
	material.scaleNode = max( p.w, p.xyz.sub( eye ).length().mul( 0.0012 ) );
	// A bubble: a bright rim and a highlight.
	const q = uv().sub( 0.5 ).mul( 2 ), rr = q.length();
	material.colorNode = vec3( 0.35, 0.62, 0.7 ).mul( smoothstep( float( 0.55 ), float( 0.95 ), rr ).mul( 0.9 ).add( 0.25 ) ).mul( exp( p.xz.length().sub( R ).mul( - 0.05 ) ) );
	material.opacityNode = rr.oneMinus().mul( 4 ).clamp( 0, 1 );
	const mesh = new THREE.InstancedMesh( geometry, material, bubbles );
	mesh.name = 'bubbles'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.userData.noFocus = true;
	group.add( mesh );
	let next = 0, owed = 0, seed = 5;
	const rnd = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	const side = new THREE.Vector3(), up = new THREE.Vector3( 0, 1, 0 );

	function update( t, dt, where, heading, swimming ) {

		// Twenty-five a second, from along the body: the flukes, the fins, the blowhole.
		owed += swimming ? dt * 25 : 0;
		side.crossVectors( heading, up ).normalize();
		while ( owed >= 1 ) {

			owed -= 1;
			const k = next; next = ( next + 1 ) % bubbles;
			const along = [ - 22, - 20, 5, 5, 12 ][ Math.floor( rnd() * 5 ) ], across = along === 5 ? ( rnd() < 0.5 ? - 9 : 9 ) : ( rnd() - 0.5 ) * 2;
			at.setXYZW( k, where.x + heading.x * along + side.x * across + ( rnd() - 0.5 ), where.y + ( along === 12 ? 4.2 : 0 ) + ( rnd() - 0.5 ), where.z + heading.z * along + side.z * across + ( rnd() - 0.5 ), 0.05 + rnd() * rnd() * 0.16 );
			born[ k ] = t; drift[ k * 2 ] = rnd() * 6.28; drift[ k * 2 + 1 ] = 0.5 + rnd() * 0.7;

		}

		for ( let k = 0; k < bubbles; k ++ ) {

			const y = at.getY( k );
			if ( y < - 50 ) continue;
			const age = t - born[ k ], ph = drift[ k * 2 ];
			if ( y > level - 0.3 || age > 40 || age < 0 ) { at.setY( k, - 100 ); continue; }
			at.setXYZ( k, at.getX( k ) + Math.sin( t * 2.3 + ph ) * 0.25 * dt, y + drift[ k * 2 + 1 ] * ( 0.6 + at.getW( k ) * 4 ) * dt, at.getZ( k ) + Math.cos( t * 1.9 + ph ) * 0.25 * dt );

		}

		at.needsUpdate = true;

	}

	return { update };

}
