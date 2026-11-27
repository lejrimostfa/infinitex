// The baths' mobile: a school of blown glass fish hung from the dome on fine
// threads, in a spiral from the oculus down to 6 m over the fountain.
// About 600 fish, one mesh drawn by instances. The spiral swells in the
// middle like a vase and turns very slowly as a whole.
// The glass is art glass, coloured in the mass: it shines by what it
// mirrors (the hall's probe) and by the sun where the oculus's shaft crosses
// the school, and its thin edges glow a little.
// Not baked, no shadow cast (the sun's shadow map is drawn once, and these turn).
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute, normalView, positionViewDirection } from 'three/tsl';
import { HALL, oculi } from './building.js';

// One fish, 1 m long, nose on +z: a tapered body, a tail fin, a dorsal fin.
function fish() {

	const body = new THREE.SphereGeometry( 0.5, 20, 12 ), P = body.attributes.position;
	for ( let i = 0; i < P.count; i ++ ) {

		const z = P.getZ( i ), u = z + 0.5; // 0 at the tail, 1 at the nose
		const girth = Math.pow( Math.sin( Math.min( 1, u * 1.08 ) * Math.PI ), 0.7 ) * 0.9 + 0.1;
		P.setXYZ( i, P.getX( i ) * 0.28 * girth, P.getY( i ) * 0.62 * girth, z * 0.8 + 0.1 );

	}

	body.computeVertexNormals();
	const fin = ( points ) => { const s = new THREE.Shape( points.map( ( [ z, y ] ) => new THREE.Vector2( z, y ) ) ), g = new THREE.ExtrudeGeometry( s, { depth: 0.012, bevelEnabled: false } ); g.translate( 0, 0, - 0.006 ); g.rotateY( - Math.PI / 2 ); return g.toNonIndexed(); };
	const tail = fin( [ [ - 0.28, 0 ], [ - 0.5, 0.24 ], [ - 0.44, 0 ], [ - 0.5, - 0.24 ] ] ), dorsal = fin( [ [ 0.18, 0.26 ], [ - 0.1, 0.42 ], [ - 0.16, 0.24 ] ] );
	const parts = [ body.toNonIndexed(), tail, dorsal ];
	for ( const g of parts ) { g.deleteAttribute( 'uv' ); g.computeVertexNormals(); }
	return mergeGeometries( parts );

}

const PALETTE = [ [ 0.1, 0.42, 0.75 ], [ 0.08, 0.6, 0.5 ], [ 0.85, 0.55, 0.12 ], [ 0.7, 0.12, 0.16 ], [ 0.45, 0.2, 0.62 ], [ 0.78, 0.82, 0.85 ] ];

export function createMobile( { count = 620, probe = null } = {} ) {

	const group = new THREE.Group();
	group.name = 'mobile';
	const { rho, centre } = oculi(), TOP = HALL.crown - 3, FOOT = 7.5, TURNS = 3.2, ARMS = 3;
	const material = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 } );
	// Thin edges glow: light gathered in the glass leaves by them.
	const rim = normalView.dot( positionViewDirection ).abs().oneMinus().pow( 2.5 );
	// Each fish's own glass colour (an instanced attribute): its body, and the light it lets out.
	const tint = attribute( 'tint', 'vec3' );
	material.colorNode = tint;
	material.emissiveNode = tint.mul( rim.mul( 0.8 ).add( 0.2 ) );
	if ( probe ) probe.applyTo( material );
	const mesh = new THREE.InstancedMesh( fish(), material, count );
	mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
	let seed = 11;
	const rnd = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	const m4 = new THREE.Matrix4(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Matrix4(), up = new THREE.Vector3( 0, 1, 0 ), scale = new THREE.Vector3(), tints = new Float32Array( count * 3 ), threads = [];
	// The spiral's radius at height share v (0 at the foot, 1 at the top): a vase.
	const radius = ( v ) => 1.6 + 5.4 * Math.pow( Math.sin( Math.min( 1, v * 1.15 ) * Math.PI ), 1.3 ) * ( 1 - 0.45 * v );
	const at = ( v, arm, out, jitter ) => { const a = v * TURNS * 2 * Math.PI + arm * 2 * Math.PI / ARMS, r = radius( v ) + jitter[ 0 ]; return out.set( r * Math.sin( a ), FOOT + v * ( TOP - FOOT ) + jitter[ 1 ], r * Math.cos( a ) ); };
	for ( let i = 0; i < count; i ++ ) {

		const v = Math.pow( rnd(), 0.85 ), arm = i % ARMS, jitter = [ ( rnd() - 0.5 ) * 0.8, ( rnd() - 0.5 ) * 0.7 ];
		at( v, arm, here, jitter ); at( v - 0.004, arm, ahead, jitter ); // they swim down the spiral
		look.lookAt( ahead, here, up ); q.setFromRotationMatrix( look );
		const size = 0.5 + rnd() * rnd() * 0.75;
		m4.compose( here, q, scale.setScalar( size ) );
		mesh.setMatrixAt( i, m4 );
		const c = PALETTE[ Math.floor( rnd() * PALETTE.length ) ];
		tints.set( c, i * 3 );
		// Its thread, up to the dome.
		const rr = Math.hypot( here.x, here.z ), domeY = centre.y + Math.sqrt( Math.max( 0, rho * rho - rr * rr ) );
		if ( rr > HALL.oculus + 0.2 && i % 2 === 0 ) threads.push( here.x, here.y + size * 0.3, here.z, here.x, domeY, here.z );

	}

	mesh.geometry.setAttribute( 'tint', new THREE.InstancedBufferAttribute( tints, 3 ) );
	group.add( mesh );
	const lines = new THREE.BufferGeometry();
	lines.setAttribute( 'position', new THREE.Float32BufferAttribute( threads, 3 ) );
	const wire = new THREE.LineSegments( lines, new THREE.LineBasicNodeMaterial( { color: 0x141a2c } ) ); // nearly the dome's own blue: seen only against the light
	wire.frustumCulled = false;
	group.add( wire );

	return { group, mesh, update( t ) { group.rotation.y = t * 0.02; } };

}
