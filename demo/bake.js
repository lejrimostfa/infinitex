// Prototype page for the vertex bake (src/bake/vertexbake.js): a hall with
// an oculus, four columns, a red wall and a basin. The sun is live, the sky
// and the bounces are baked into the vertices.
//   ?view=light   the baked light alone, on grey
//   ?nobake       the sun alone, to compare
//   ?samples=N    samples of the final pass (default 64)
// Not a demo page yet: no camera kit, no AO, no probe. It only proves the bake.
// Event bus: none; window.__bake exposes the state for the tests.

import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createVertexBake } from '../src/bake/vertexbake.js';

const params = new URLSearchParams( location.search );
const status = document.querySelector( '#status' );

const renderer = new THREE.WebGPURenderer( { antialias: true } );
await renderer.init();
if ( ! renderer.backend.isWebGPUBackend ) { status.textContent = 'This page needs WebGPU.'; throw new Error( 'WebGPU required' ); }
renderer.setPixelRatio( Math.min( devicePixelRatio, 2 ) );
renderer.setSize( innerWidth, innerHeight );
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.6;
renderer.shadowMap.enabled = true;
document.body.appendChild( renderer.domElement );

const scene = new THREE.Scene();
scene.background = new THREE.Color( 0.02, 0.02, 0.025 );
const camera = new THREE.PerspectiveCamera( 55, innerWidth / innerHeight, 0.1, 100 );
camera.position.set( 6.2, 1.7, 1.2 );
const controls = new OrbitControls( camera, renderer.domElement );
controls.target.set( - 2, 2.8, - 1 );
controls.update();

// The hall: 14 x 9 x 14 m, every face cut in squares of 25 cm so the
// vertices can hold the light.
// ?coarse builds the walls in 2 m squares and leaves the cutting to the bake.
const W = 14, H = 9, STEP = params.has( 'coarse' ) ? 2 : 0.25;
const mat = ( r, g, b, roughness = 0.85 ) => new THREE.MeshStandardNodeMaterial( { color: new THREE.Color().setRGB( r, g, b ), roughness } );
const stone = mat( 0.62, 0.58, 0.5 ), red = mat( 0.6, 0.08, 0.06 ), teal = mat( 0.08, 0.42, 0.4, 0.3 ), marble = mat( 0.7, 0.7, 0.68, 0.25 );
const baked = [];
const add = ( geometry, material, place ) => {

	const mesh = new THREE.Mesh( geometry, material );
	place( mesh );
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.updateMatrixWorld( true );
	scene.add( mesh );
	baked.push( mesh );
	return mesh;

};

const grid = ( w, h ) => new THREE.PlaneGeometry( w, h, Math.round( w / STEP ), Math.round( h / STEP ) );
add( grid( W, W ), marble, ( m ) => m.rotation.x = - Math.PI / 2 );
add( grid( W, H ), stone, ( m ) => m.position.set( 0, H / 2, - W / 2 ) );
add( grid( W, H ), stone, ( m ) => { m.position.set( 0, H / 2, W / 2 ); m.rotation.y = Math.PI; } );
add( grid( W, H ), red, ( m ) => { m.position.set( - W / 2, H / 2, 0 ); m.rotation.y = Math.PI / 2; } );
add( grid( W, H ), stone, ( m ) => { m.position.set( W / 2, H / 2, 0 ); m.rotation.y = - Math.PI / 2; } );

// The ceiling with its oculus: the grid's triangles inside 2 m are left out.
const ceiling = new THREE.PlaneGeometry( W, W, 56, 56 );
{

	const P = ceiling.attributes.position, index = ceiling.index.array, kept = [];
	for ( let t = 0; t < index.length; t += 3 ) {

		const cx = ( P.getX( index[ t ] ) + P.getX( index[ t + 1 ] ) + P.getX( index[ t + 2 ] ) ) / 3, cy = ( P.getY( index[ t ] ) + P.getY( index[ t + 1 ] ) + P.getY( index[ t + 2 ] ) ) / 3;
		if ( Math.hypot( cx, cy ) > 2 ) kept.push( index[ t ], index[ t + 1 ], index[ t + 2 ] );

	}

	ceiling.setIndex( kept );

}

add( ceiling, stone, ( m ) => { m.position.y = H; m.rotation.x = Math.PI / 2; } );

for ( const [ x, z ] of [ [ - 3.5, - 3.5 ], [ 3.5, - 3.5 ], [ - 3.5, 3.5 ], [ 3.5, 3.5 ] ] ) add( new THREE.CylinderGeometry( 0.45, 0.45, H, 32, 36, true ), stone, ( m ) => m.position.set( x, H / 2, z ) );
// The basin: a low teal block in the middle.
add( new THREE.BoxGeometry( 4, 0.5, 4, 16, 2, 16 ), teal, ( m ) => m.position.set( 0, 0.25, 0 ) );

// The sun, through the oculus.
const toSun = new THREE.Vector3( 0.35, 1, 0.25 ).normalize();
const sun = new THREE.DirectionalLight( 0xfff1dd, 12 );
sun.position.copy( toSun ).multiplyScalar( 30 );
sun.castShadow = true;
sun.shadow.mapSize.setScalar( 4096 );
Object.assign( sun.shadow.camera, { left: - 12, right: 12, top: 12, bottom: - 12, near: 1, far: 60 } );
sun.shadow.bias = - 0.0005; sun.shadow.normalBias = 0.03;
for ( const m of baked ) m.material.shadowSide = THREE.DoubleSide;
scene.add( sun );

// ?window puts a glowing pane in the stone wall at -z (an aquarium's blue).
// It is baked as its own layer and pulses live.
let pane = null;
if ( params.has( 'window' ) ) {

	const glass = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 0.1, 0.45, 0.8 ) } );
	pane = new THREE.Mesh( new THREE.PlaneGeometry( 9, 4 ), glass );
	pane.position.set( 0, 3.5, - W / 2 + 0.02 );
	pane.userData.bakeEmission = new THREE.Color( 0.1, 0.45, 0.8 ).multiplyScalar( 6 );
	pane.updateMatrixWorld( true );
	scene.add( pane );

}

const sky = new THREE.Color( 0.35, 0.5, 0.8 ).multiplyScalar( 0.6 );
const bake = createVertexBake( renderer, {
	meshes: baked, occluders: pane ? [ pane ] : [],
	layers: [
		{ name: 'day', sun: { direction: toSun, color: sun.color.clone().multiplyScalar( sun.intensity ) }, sky },
		...( pane ? [ { name: 'glow', emission: 1 } ] : [] ),
	],
	finalSamples: + ( params.get( 'samples' ) ?? 128 ), maxEdge: + ( params.get( 'edge' ) ?? 0.3 ),
	onDone: ( { seconds, stats } ) => { status.textContent = `Baked in ${ seconds.toFixed( 2 ) } s: ${ stats.records.toLocaleString() } vertices, ${ stats.sceneTriangles.toLocaleString() } triangles (prepare ${ stats.prepareSeconds.toFixed( 2 ) } s, shader ${ stats.compileSeconds.toFixed( 2 ) } s)`; },
} );

if ( params.get( 'view' ) === 'light' ) {

	// Irradiance on a grey surface: E albedo / pi.
	const grey = new THREE.MeshBasicNodeMaterial();
	grey.colorNode = bake.node.mul( 0.5 / Math.PI );
	for ( const m of baked ) m.material = grey;
	sun.visible = false;

} else if ( ! params.has( 'nobake' ) ) {

	for ( const material of new Set( baked.map( ( m ) => m.material ) ) ) bake.applyTo( material );

}

if ( ! params.has( 'nobake' ) || params.get( 'view' ) === 'light' ) bake.start();

addEventListener( 'resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize( innerWidth, innerHeight ); } );

let frames = 0;
renderer.setAnimationLoop( () => {

	if ( bake.state === 'baking' ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `Baking the light: ${ Math.floor( bake.progress * 100 ) }%`; }
	if ( bake.layers.glow && ! params.has( 'still' ) ) bake.layers.glow.gain.value = 0.75 + 0.25 * Math.sin( performance.now() / 700 );
	controls.update();
	renderer.render( scene, camera );
	frames ++;

} );

window.__bake = { bake, renderer, scene, camera, get frames() { return frames; } };
