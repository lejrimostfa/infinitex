// Life in the baths' tank: schools of fish and a kelp forest, shaded as the
// tank shades everything (tank.js tankMaterial: light from above, caustics,
// haze by water path).
//   fish   one mesh per school, instanced. A fish is a small body by code
//          (a flattened spindle and a forked tail). Each keeps a slot on
//          the school's loop, with its own offset across and up; the loop
//          is an ellipse in the open water. The tail beats in the vertex
//          stage, each fish at its own phase.
//   kelp   tall blades rooted in the sand, in groves at both ends of the
//          tank: instanced ribbons that sway, more at the top.
// In three a positionNode runs after the instance's matrix: positionLocal is
// then already placed in the tank. So every shape term reads the mesh's own
// vertex (positionGeometry), and a fish's sideways beat is given along its
// own side axis, sent per instance.
// Positions are a function of time only: the same frame for the same clock.
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { attribute, float, hash, instanceIndex, positionGeometry, positionLocal, sin, vec3 } from 'three/tsl';

// A fish, nose on +z, `length` long.
function fishGeometry( length ) {

	const body = new THREE.SphereGeometry( 0.5, 14, 10 );
	body.scale( 0.16 * length, 0.3 * length, 0.78 * length );
	// The tail: a forked fin behind, flat.
	const L = length, tail = new THREE.BufferGeometry();
	tail.setAttribute( 'position', new THREE.Float32BufferAttribute( [ 0, 0, - 0.3 * L, 0, 0.2 * L, - 0.62 * L, 0, 0.03 * L, - 0.5 * L, 0, 0, - 0.3 * L, 0, - 0.03 * L, - 0.5 * L, 0, - 0.2 * L, - 0.62 * L, 0, 0, - 0.3 * L, 0, 0.03 * L, - 0.5 * L, 0, - 0.03 * L, - 0.5 * L ], 3 ) );
	tail.setAttribute( 'normal', new THREE.Float32BufferAttribute( new Array( 9 ).fill( [ 1, 0, 0 ] ).flat(), 3 ) );
	tail.setAttribute( 'uv', new THREE.Float32BufferAttribute( new Array( 18 ).fill( 0 ), 2 ) );
	const b = body.toNonIndexed();
	const g = new THREE.BufferGeometry();
	for ( const name of [ 'position', 'normal', 'uv' ] ) g.setAttribute( name, new THREE.Float32BufferAttribute( [ ...b.attributes[ name ].array, ...tail.attributes[ name ].array ], name === 'uv' ? 2 : 3 ) );
	return g;

}

export function createSealife( { group, tankMaterial, time, centre, floorAt, spans } ) {

	const schools = [];
	const m4 = new THREE.Matrix4(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Matrix4(), up = new THREE.Vector3( 0, 1, 0 ), one = new THREE.Vector3( 1, 1, 1 ), side = new THREE.Vector3();

	// loop: [ centre x offset, y, z offset, radius x, radius z ]; arc: share of the loop the school fills.
	function school( { count, length, colour, colour2, loop, period, arc, spread, seed, beat } ) {

		const tint = hash( float( instanceIndex ).add( seed ) );
		// Darker on the back, pale on the belly (countershading), a sheen that varies from fish to fish.
		const base = vec3( ...colour ).mul( tint.mul( 0.5 ).add( 0.75 ) ).mul( positionGeometry.y.div( length * 0.15 ).clamp( - 1, 1 ).mul( 0.3 ).add( 0.85 ) ).add( vec3( ...colour2 ).mul( tint.mul( 0.25 ) ) );
		const material = tankMaterial( base, { caustics: 0.6, side: THREE.DoubleSide } );
		// The beat: the body swings sideways, more towards the tail.
		const back = positionGeometry.z.div( length ).negate().add( 0.3 ).clamp( 0, 1 );
		const swing = sin( time.mul( beat ).add( tint.mul( 40 ) ).add( positionGeometry.z.mul( 5 / length ) ) ).mul( back.mul( back ) ).mul( length * 0.16 );
		material.positionNode = positionLocal.add( attribute( 'side', 'vec3' ).mul( swing ) );
		const geometry = fishGeometry( length ), sides = new THREE.InstancedBufferAttribute( new Float32Array( count * 3 ), 3 );
		geometry.setAttribute( 'side', sides );
		const mesh = new THREE.InstancedMesh( geometry, material, count );
		mesh.frustumCulled = false;
		group.add( mesh );
		let k = seed * 7919 + 13;
		const rnd = () => ( k = ( k * 16807 ) % 2147483647 ) / 2147483647;
		const fish = Array.from( { length: count }, () => ( { slot: ( rnd() - 0.5 ) * arc, side: ( rnd() - 0.5 ) * 2 * spread[ 0 ], rise: ( rnd() - 0.5 ) * 2 * spread[ 1 ], size: 0.75 + rnd() * 0.5, drift: rnd() * 6.28 } ) );
		const at = ( u, f, t, out ) => {

			const w = u * 2 * Math.PI, wob = Math.sin( t * 0.3 + f.drift );
			const rx = loop[ 3 ] + f.side * ( 1 + 0.2 * wob ), rz = loop[ 4 ] + f.side * ( 1 + 0.2 * wob );
			return out.set( centre.x + loop[ 0 ] + Math.cos( w ) * rx, loop[ 1 ] + f.rise + Math.sin( w * 2 + f.drift ) * 0.5 + wob * 0.25, centre.z + loop[ 2 ] + Math.sin( w ) * rz );

		};
		schools.push( ( t ) => {

			fish.forEach( ( f, i ) => {

				const u = t / period + f.slot;
				at( u, f, t, here ); at( u + 0.004, f, t, ahead );
				look.lookAt( ahead, here, up ); // the nose on +z towards `ahead`
				q.setFromRotationMatrix( look );
				m4.compose( here, q, one.setScalar( f.size ) );
				mesh.setMatrixAt( i, m4 );
				side.set( 1, 0, 0 ).applyQuaternion( q );
				sides.setXYZ( i, side.x, side.y, side.z );

			} );
			mesh.instanceMatrix.needsUpdate = true;
			sides.needsUpdate = true;

		} );

	}

	// Small silver fish, a big loose school in the open water near the glass.
	school( { count: 260, length: 0.42, colour: [ 0.55, 0.62, 0.66 ], colour2: [ 0.3, 0.35, 0.4 ], loop: [ - 2, 5.2, 3.5, 8.5, 3.6 ], period: 46, arc: 0.22, spread: [ 1.1, 1.3 ], seed: 3, beat: 9 } );
	// Golden fish, low over the rocks, slower, the other way round.
	school( { count: 110, length: 0.3, colour: [ 0.95, 0.62, 0.12 ], colour2: [ 0.3, 0.1, 0 ], loop: [ 5, 0.2, - 1, 6, 4.5 ], period: - 64, arc: 0.3, spread: [ 1.4, 0.9 ], seed: 7, beat: 11 } );
	// Blue fish, a tight ball that turns in a small circle high up.
	school( { count: 90, length: 0.24, colour: [ 0.15, 0.4, 0.95 ], colour2: [ 0.1, 0.2, 0.3 ], loop: [ - 7, 7.8, 1, 2.6, 2.2 ], period: 30, arc: 0.9, spread: [ 0.8, 0.9 ], seed: 11, beat: 13 } );
	// A few large hunters, far out, patrolling the whole tank.
	school( { count: 9, length: 1.6, colour: [ 0.3, 0.36, 0.42 ], colour2: [ 0.2, 0.2, 0.2 ], loop: [ 0, 3.4, - 2, 15, 8 ], period: - 88, arc: 0.5, spread: [ 1.5, 1.8 ], seed: 17, beat: 5 } );

	// Kelp: blades up to 9 m, in two groves.
	{

		// A blade 1 m tall (scaled per plant), rooted at y = 0, narrowing to a point.
		const blade = new THREE.PlaneGeometry( 0.26, 1, 1, 18 );
		blade.translate( 0, 0.5, 0 );
		{ const P = blade.attributes.position; for ( let i = 0; i < P.count; i ++ ) P.setX( i, P.getX( i ) * ( 1 - 0.85 * P.getY( i ) ) ); }
		const id = float( instanceIndex ), h = positionGeometry.y; // 0 at the root, 1 at the tip
		const green = vec3( 0.1, 0.15, 0.035 ).mul( hash( id.add( 3 ) ).mul( 0.6 ).add( 0.7 ) ).mul( h.mul( 0.7 ).add( 0.5 ) );
		const material = tankMaterial( green, { caustics: 0.5, side: THREE.DoubleSide } );
		// A slow sway that grows up the blade (up to about 0.9 m at the tip),
		// each blade at its own phase, and a ripple running along it.
		const phase = hash( id ).mul( 40 );
		const sway = sin( time.mul( 0.45 ).add( phase ) ).mul( h.mul( h ) ).mul( 0.9 ).add( sin( time.mul( 0.9 ).add( h.mul( 9 ) ).add( phase ) ).mul( h ).mul( 0.12 ) );
		material.positionNode = positionLocal.add( vec3( sway, 0, sway.mul( 0.6 ) ) );
		const COUNT = 420, mesh = new THREE.InstancedMesh( blade, material, COUNT );
		mesh.frustumCulled = false;
		let k = 4242;
		const rnd = () => ( k = ( k * 16807 ) % 2147483647 ) / 2147483647;
		const e = new THREE.Euler();
		for ( let i = 0; i < COUNT; i ++ ) {

			const s = spans[ i % spans.length ], a = s.a + ( rnd() - 0.5 ) * s.width, r = s.r + ( rnd() - 0.5 ) * s.depth;
			const x = r * Math.sin( a ), z = r * Math.cos( a ), tall = 5 + rnd() * rnd() * 11;
			m4.compose( here.set( x, floorAt( x, z ) - 0.1, z ), q.setFromEuler( e.set( 0, rnd() * Math.PI, 0 ) ), one.set( 0.7 + rnd() * 0.8, tall, 1 ) );
			mesh.setMatrixAt( i, m4 );

		}

		group.add( mesh );

	}

	return { update( t ) { for ( const s of schools ) s( t ); } };

}
