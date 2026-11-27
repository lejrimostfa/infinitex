// The baths (docs/thermes.md): a round hall under a dome, a pool, and the
// curved window of an aquarium. First version: the building, its light and
// the camera kit. The infinitex matters, the tank and the whale come next.
// Light: the sun live through the oculi (one shadow map), the sky and every
// bounce baked into the vertices (src/bake), the window's glow baked as its
// own layer and pulsed live. No environment map: it would add unshadowed
// light on top of the bake.
//   ?view=hall | pool | window | alcove | dome   start from a preset camera
//   ?light       the baked light alone, on grey
//   ?nobake      the sun alone
//   ?notaa       no temporal anti-aliasing
//   ?still       the clock stands (for stills and checks)
//   ?notank      the plain glowing pane instead of the tank and the whale
//   ?t=20        start the clock there (the whale is along the glass at 20 s)
// window.__ix: renderer, scene, camera, controls, kit, bake, view( name ), ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import { positionWorld, positionWorldDirection, vec3, mix, smoothstep, float, max } from 'three/tsl';
import './nav.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createVertexBake } from '../src/bake/vertexbake.js';
import { buildBaths, HALL } from './thermes/building.js';
import { createTank } from './thermes/tank.js';

const params = new URLSearchParams( location.search );
const ctx = await createStage( { forceWebGL: false } );
ctx.renderer.toneMappingExposure = 2.4;
const { renderer, scene, camera, controls } = ctx;
ctx.floor.visible = false;
document.getElementById( 'panel' ).style.display = 'none';
camera.far = 200;
camera.fov = 62;
camera.updateProjectionMatrix();
controls.maxDistance = 30;

// The bake is the ambient light: no environment map, no fill light.
scene.environment = null;
for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight && ! o.castShadow ) scene.remove( o );

// The sky seen through the oculi.
const SKY = new THREE.Color( 0.42, 0.62, 1.0 );
{

	const up = max( positionWorldDirection.y, 0 );
	scene.background = null;
	scene.backgroundNode = mix( vec3( 0.75, 0.85, 1.0 ), vec3( SKY.r, SKY.g, SKY.b ), up.pow( 0.5 ) ).mul( 1.6 );

}

// Plain matters for now. `color` is what the bake bounces.
const std = ( r, g, b, roughness ) => new THREE.MeshStandardNodeMaterial( { color: new THREE.Color().setRGB( r, g, b ), roughness } );
const tile = [ 0.08, 0.36, 0.36 ], plaster = [ 0.8, 0.75, 0.66 ];
const matters = {
	floor: std( 0.7, 0.68, 0.64, 0.3 ),
	// Glazed tile up to 3.6 m, a brass line, plaster above.
	wall: std( 0.55, 0.6, 0.55, 0.6 ),
	dome: std( ...plaster, 0.9 ),
	pool: std( 0.1, 0.45, 0.5, 0.35 ),
	columns: std( 0.74, 0.72, 0.68, 0.35 ),
	beam: std( ...plaster, 0.85 ),
};
{

	const y = positionWorld.y, high = smoothstep( float( 3.58 ), float( 3.62 ), y );
	matters.wall.colorNode = mix( vec3( ...tile ), vec3( ...plaster ), high );
	matters.wall.roughnessNode = mix( float( 0.18 ), float( 0.9 ), high );

}

const { parts, pane, water } = buildBaths();
const baked = [];
for ( const [ name, geometry ] of Object.entries( parts ) ) {

	const mesh = new THREE.Mesh( geometry, matters[ name ] );
	mesh.name = name;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.material.shadowSide = THREE.DoubleSide;
	scene.add( mesh );
	baked.push( mesh );

}

// The aquarium's pane: a glowing blue for now, deeper at the bottom.
const GLOW = new THREE.Color( 0.05, 0.32, 0.6 );
const glass = new THREE.MeshBasicNodeMaterial();
glass.colorNode = mix( vec3( 0.01, 0.1, 0.22 ), vec3( 0.1, 0.5, 0.75 ), smoothstep( float( 0.5 ), float( 9 ), positionWorld.y ) ).mul( 0.4 );
const paneMesh = new THREE.Mesh( pane, glass );
paneMesh.name = 'pane';
paneMesh.castShadow = true;
paneMesh.userData.bakeEmission = GLOW.clone().multiplyScalar( 0.45 );
// The pane itself is not drawn: the tank is behind it (thermes/tank.js). It
// stays in the bake, as the emitter of the glow layer.
paneMesh.visible = false;
scene.add( paneMesh );
const tank = params.has( 'notank' ) ? null : await createTank( { scene } );
if ( ! tank ) paneMesh.visible = true;

const waterMesh = new THREE.Mesh( water, new THREE.MeshStandardNodeMaterial( { color: new THREE.Color( 0.2, 0.55, 0.55 ), roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false } ) );
waterMesh.name = 'water';
scene.add( waterMesh );

// The sun, through the oculi.
const toSun = new THREE.Vector3( 0.32, 1, 0.42 ).normalize();
const key = scene.children.find( ( o ) => o.isDirectionalLight && o.castShadow );
key.color.set( 0xfff0dc );
key.intensity = 14;
key.position.copy( toSun ).multiplyScalar( 60 ).add( new THREE.Vector3( 0, 8, 0 ) );
key.target.position.set( 0, 8, 0 );
scene.add( key.target );
key.shadow.mapSize.set( 8192, 8192 );
Object.assign( key.shadow.camera, { left: - 20, right: 20, top: 20, bottom: - 20, near: 20, far: 110 } );
key.shadow.camera.updateProjectionMatrix();
key.shadow.bias = - 0.0004; key.shadow.normalBias = 0.03;

const status = document.createElement( 'div' );
status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
document.body.appendChild( status );

const bake = createVertexBake( renderer, {
	meshes: baked, occluders: [ paneMesh ], maxEdge: 0.6, finalSamples: 256,
	layers: [
		{ name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY },
		{ name: 'glow', emission: 1 },
	],
	onDone: ( { seconds, stats } ) => { status.textContent = `baked in ${ seconds.toFixed( 1 ) } s, ${ stats.records.toLocaleString() } vertices, ${ stats.sceneTriangles.toLocaleString() } triangles`; },
} );

if ( params.has( 'light' ) ) {

	const grey = new THREE.MeshBasicNodeMaterial();
	grey.colorNode = bake.node.mul( 0.5 / Math.PI );
	for ( const m of baked ) m.material = grey;
	key.visible = false;

} else if ( ! params.has( 'nobake' ) ) {

	for ( const material of Object.values( matters ) ) bake.applyTo( material );

}

if ( ! params.has( 'nobake' ) || params.has( 'light' ) ) bake.start();

const VIEWS = {
	hall: { pos: [ 0.5, 1.7, 11.5 ], look: [ 0, 5.5, - 6 ] },
	pool: { pos: [ 7.5, 1.7, 3 ], look: [ 0, 0.2, - 1 ] },
	window: { pos: [ 1, 1.7, - 5.5 ], look: [ - 2, 4, - 13 ] },
	alcove: { pos: [ 7.2, 1.6, 7.6 ], look: [ 10.6, 1.4, 10.4 ] },
	dome: { pos: [ 0, 1.2, 9 ], look: [ 0, 19, 0 ] },
};
function view( name ) {

	const v = VIEWS[ name ] ?? VIEWS.hall;
	camera.position.set( ...v.pos );
	controls.target.set( ...v.look );
	camera.lookAt( ...v.look );

}

view( params.get( 'view' ) ?? 'hall' );

// The camera kit: walk, collisions, lens, adaptive resolution, GTAO inside
// the lighting (it dims the baked light, not the sun). One static shadow
// map instead of the cascades: nothing in the hall moves.
const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { maxSpeed: 3, sun: key, shadows: false, gi: false, taa: ! params.has( 'notaa' ) } } );
const { adaptive, lens, post } = kit;

const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now();
renderer.setAnimationLoop( () => {

	const now = performance.now(), dt = ( now - last ) / 1000;
	if ( ! params.has( 'still' ) ) clock += dt;
	last = now;
	if ( bake.state === 'baking' ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`; }
	// The glow breathes with the water, slowly.
	bake.layers.glow.gain.value = params.has( 'still' ) ? 1 : 0.85 + 0.15 * Math.sin( clock * 0.7 ) * Math.sin( clock * 0.23 + 1 );
	tank?.update( clock, params.has( 'still' ) ? 0 : dt );
	kit.update( dt, {} );
	stats.beginFrame();
	renderer.setRenderTarget( null );
	renderer.setMRT( null );
	kit.render();
	stats.endFrame( camera.position.distanceTo( controls.target ) );

} );

window.__ix = { tank, renderer, scene, camera, controls, kit, lens, post, bake, view, matters, HALL, ready: true };
