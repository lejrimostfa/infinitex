// The baths' mobile: thirty great carved fish hung from the dome on fine
// threads, in a spiral from the oculus down to 7 m over the fountain. Each
// is 1.6 to 3.4 m long, a sculpture in one of four matters:
//   crystal   cut lead crystal: clear, strong bending, colours split at the edges
//   ice       carved ice: milky, bluish, veined with white cracks
//   emerald   a faceted gem: deep green where it is thick
//   amber     warm resin: honey to rust, dark inclusions, a glow inside
// Glass is drawn by what is behind it: the frame already drawn is read
// through the body, bent by its surface (twice: front face and back face),
// three taps for the split colours. Over that, the hall mirrored (the
// probe) by Fresnel, and the glint of the sun.
// The mesh is one carved fish (assets: thermes_cascade_01/fish), drawn by instances.
// Not baked, no shadow cast. The whole turns very slowly.
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cameraWorldMatrix, exp, float, mix, mx_noise_float, mx_worley_noise_float, normalView, positionLocal, positionViewDirection, screenUV, smoothstep, vec3, viewportSharedTexture } from 'three/tsl';
import { HALL, oculi } from './building.js';
import { lighter } from './lighter.js';

const MATTERS = {
	crystal: { tint: [ 0.97, 0.99, 1.0 ], absorb: 0.15, bend: 0.16, split: 0.22, f0: 0.11, flat: true, milk: 0 },
	ice: { tint: [ 0.72, 0.9, 1.0 ], absorb: 0.6, bend: 0.1, split: 0.05, f0: 0.03, flat: false, milk: 0.38 },
	emerald: { tint: [ 0.04, 0.62, 0.3 ], absorb: 2.4, bend: 0.13, split: 0.1, f0: 0.07, flat: true, milk: 0 },
	amber: { tint: [ 1.0, 0.55, 0.1 ], absorb: 1.15, bend: 0.09, split: 0.04, f0: 0.045, flat: false, milk: 0.12 },
};

function glass( m, { probe, toSun } ) {

	const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: true } );
	material.flatShading = m.flat; // a cut stone shows its facets
	const n = normalView, facing = n.dot( positionViewDirection ).abs().clamp( 0.02, 1 ).toVar();
	const fresnel = facing.oneMinus().pow( 5 ).mul( 1 - m.f0 ).add( m.f0 );
	// Bent twice: in by the front face, out by a back face that leans the other way.
	const tap = ( k ) => { const front = n.xy.mul( - m.bend * k ), back = n.xy.mul( m.bend * 0.6 * k ).add( mx_noise_float( positionLocal.mul( 9 ) ).mul( 0.012 ) ); return viewportSharedTexture( screenUV.add( front ) ).rgb.mul( 0.6 ).add( viewportSharedTexture( screenUV.add( back ) ).rgb.mul( 0.4 ) ); };
	const behind = vec3( tap( 1 - m.split ).r, tap( 1 ).g, tap( 1 + m.split ).b );
	// Thick in the middle, thin at the edges: the colour deepens with the path.
	const kept = exp( vec3( ...m.tint ).oneMinus().mul( - m.absorb ).mul( facing.mul( 1.6 ).add( 0.3 ) ) );
	let colour = behind.mul( kept ).mul( 1.15 );
	if ( m === MATTERS.ice ) {

		// Frost and cracks: white veins, a milky body.
		const crack = smoothstep( float( 0.0 ), float( 0.06 ), mx_worley_noise_float( positionLocal.mul( 3.2 ) ).sub( 0.12 ).abs() ).oneMinus(); // (no reversed smoothstep: undefined on Metal)
		colour = mix( colour, vec3( 0.2, 0.3, 0.36 ).add( facing.oneMinus().mul( 0.25 ) ), m.milk ).add( vec3( 0.16, 0.2, 0.22 ).mul( crack ) );

	} else if ( m === MATTERS.amber ) {

		// Inclusions, and the light held inside.
		const speck = smoothstep( float( 0.62 ), float( 0.75 ), mx_noise_float( positionLocal.mul( 11 ) ) );
		colour = colour.mul( speck.mul( 0.7 ).oneMinus() ).add( vec3( 0.5, 0.2, 0.02 ).mul( facing.pow( 2 ) ).mul( 0.5 ) );

	}

	const mirror = positionViewDirection.negate().reflect( n );
	if ( probe ) colour = colour.mul( fresnel.oneMinus() ).add( probe.sample( mirror.transformDirection( cameraWorldMatrix ), float( m.milk * 0.5 + 0.02 ) ).mul( fresnel ).mul( 1.6 ) );
	// The sun's glint, and a second one from the sky.
	const world = mirror.transformDirection( cameraWorldMatrix );
	colour = colour.add( vec3( 1, 0.95, 0.85 ).mul( world.dot( vec3( toSun.x, toSun.y, toSun.z ) ).max( 0 ).pow( m.flat ? 60 : 180 ).mul( m.flat ? 2.5 : 4 ) ) ).add( vec3( 0.5, 0.65, 0.9 ).mul( world.y.max( 0 ).pow( 24 ) ).mul( 0.5 ) );
	material.colorNode = colour;
	return material;

}

export async function createMobile( { count = 30, probe = null, toSun = new THREE.Vector3( 0.5, 1, 0.66 ).normalize() } = {} ) {

	const group = new THREE.Group();
	group.name = 'mobile';
	// The carved fish, 1 m long, nose on +z, centred.
	const gltf = await new GLTFLoader().loadAsync( new URL( '../assets/thermes/fish_carved_01.glb', import.meta.url ).href );
	let geometry = null;
	gltf.scene.updateMatrixWorld( true );
	gltf.scene.traverse( ( o ) => { if ( o.isMesh && ! geometry ) geometry = o.geometry.clone().applyMatrix4( o.matrixWorld ); } );
	geometry.computeBoundingBox();
	const size = geometry.boundingBox.getSize( new THREE.Vector3() ), mid = geometry.boundingBox.getCenter( new THREE.Vector3() );
	geometry.translate( - mid.x, - mid.y, - mid.z );
	// Its length is its longest level axis; if that is x, turn it onto z.
	if ( size.x > size.z ) geometry.rotateY( - Math.PI / 2 );
	geometry.scale( 1 / Math.max( size.x, size.z ), 1 / Math.max( size.x, size.z ), 1 / Math.max( size.x, size.z ) );
	// 25 000 triangles a fish, thirty fish: three quarters of a million for the mobile alone. A lighter
	// copy (cells of 1/90 of its length, 2 to 4 cm) keeps the scales and the fins' ribs.
	geometry = lighter( geometry, 90 );

	const { rho, centre } = oculi(), TOP = HALL.crown - 6, FOOT = 8, TURNS = 2.4;
	const names = Object.keys( MATTERS ), per = Math.ceil( count / names.length );
	const meshes = names.map( ( name ) => { const mesh = new THREE.InstancedMesh( geometry, glass( MATTERS[ name ], { probe, toSun } ), per ); mesh.name = 'fish of ' + name; mesh.castShadow = false; mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.userData.noFocus = true; group.add( mesh ); return mesh; } );
	let seed = 11;
	const rnd = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	const m4 = new THREE.Matrix4(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Matrix4(), up = new THREE.Vector3( 0, 1, 0 ), scale = new THREE.Vector3(), threads = [];
	// The spiral's radius at height share v (0 at the foot, 1 at the top): a vase.
	const radius = ( v ) => 2.2 + 6 * Math.pow( Math.sin( Math.min( 1, v * 1.1 ) * Math.PI ), 1.2 ) * ( 1 - 0.4 * v );
	const at = ( v, out, j ) => { const a = v * TURNS * 2 * Math.PI, r = radius( v ) + j[ 0 ]; return out.set( r * Math.sin( a ), FOOT + v * ( TOP - FOOT ) + j[ 1 ], r * Math.cos( a ) ); };
	const total = per * names.length;
	for ( let i = 0; i < total; i ++ ) {

		const v = ( i + 0.5 ) / total, j = [ ( rnd() - 0.5 ) * 1.6, ( rnd() - 0.5 ) * 1.2 ];
		at( v, here, j ); at( v - 0.01, ahead, j ); // they swim down the spiral
		look.lookAt( ahead, here, up ); q.setFromRotationMatrix( look );
		const length = 1.6 + rnd() * 1.8 * ( 1 - 0.35 * v ); // the largest hang low, near the eye
		m4.compose( here, q, scale.setScalar( length ) );
		meshes[ i % names.length ].setMatrixAt( Math.floor( i / names.length ), m4 );
		const rr = Math.hypot( here.x, here.z ), domeY = centre.y + Math.sqrt( Math.max( 0, rho * rho - rr * rr ) );
		if ( rr > HALL.oculus + 0.3 ) threads.push( here.x, here.y + length * 0.3, here.z, here.x, domeY, here.z );

	}

	const lines = new THREE.BufferGeometry();
	lines.setAttribute( 'position', new THREE.Float32BufferAttribute( threads, 3 ) );
	const wire = new THREE.LineSegments( lines, new THREE.LineBasicNodeMaterial( { color: 0x141a2c } ) ); // nearly the dome's own blue: seen only against the light
	wire.frustumCulled = false;
	group.add( wire );

	return { group, meshes, update( t ) { group.rotation.y = t * 0.015; } };

}
