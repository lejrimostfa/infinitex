// Living room on a volcano: an 80s room at sunset, a bay window over a
// lava lake, the riveraine (a game character in a knit jacket, built by
// charbuild.js) looking out. Ten matters in one
// game-like scene (demo/roomMatters.js). Geometry from Blender
// (blender/livingroom.py -> demo/assets/livingroom.glb, UVs in metres).
// Light: the low sun through the window (shadows), the lava's glow from
// below (it lights the ceiling), the CRT's glow, a dim sky.
//   ?view=room | window | tv | fruit | rug | chair   start from a preset camera
//   arrows or ZQSD walk, Space and C up and down, a click focuses, F the
//   lens (the camera kit, src/camera, through camerakit.js)
//   ?nogi   no SSGI bounce light; ?notaa  no TRAA (src/camera/post.js)
//   ?nofly  no bee. Without it, a honeybee hovers over the fruit bowl; V or
//           the button at the bottom right flies it (flyer.js, flyhud.js)
//   ?tour   plays the tour at load. Its button (Play the tour) sits above the
//           bee's: a flight round the room, then close shots (tours/room.js)
// window.__ix: renderer, scene, camera, controls, kit, view( name ), setTime( s ), tour, ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready;
// the tour sends 'benchDone' on window at its end (bench.js).

import * as THREE from 'three/webgpu';
import { positionWorldDirection, vec2, vec3, mix, smoothstep, float, pow, max, uv } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './nav.js';
import { createMaterial } from '../src/index.js';
import { setTime } from '../src/core/clock.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { buildCharacter } from './charbuild.js';
import riveraine from './characters/riveraine.js';
import { MATTERS, BY_MESH } from './roomMatters.js';
import { planeCoords } from '../src/core/planecoords.js';
import { createLavaFx } from './lavafx.js';
import { createBee } from './vehicles/bee.js';
import { streamMaterials } from './warmup.js';
import { createFlyer, BEE_FLIGHT } from './flyer.js';
import { addFlyHud } from './flyhud.js';
import { addTour } from './tour.js';
import { TOUR } from './tours/room.js';

const params = new URLSearchParams( location.search );
const ctx = await createStage( { forceWebGL: params.has( 'webgl' ) } );
const { renderer, scene, camera, controls } = ctx;
ctx.floor.visible = false;
document.getElementById( 'panel' ).style.display = 'none';
camera.far = 1500;
camera.updateProjectionMatrix();
controls.maxDistance = 12;

// The sun's direction (three.js axes; the Blender sun sits at x -25, 330 m
// out, 10 m up, so here at z = -330). The sky and the key light share it.
const SUN = new THREE.Vector3( - 25, 10, - 330 );
const sunDir = SUN.clone().normalize();

// Sunset sky: violet overhead, orange at the horizon, a glow around the
// sun, dark ground under the horizon (hidden by the lake anyway).
{

	const d = positionWorldDirection;
	const up = max( d.y, 0 );
	let c = mix( vec3( 1.0, 0.45, 0.18 ), vec3( 0.16, 0.12, 0.3 ), pow( up, 0.45 ) );
	const s = max( d.dot( vec3( sunDir.x, sunDir.y, sunDir.z ) ), 0 );
	c = c.add( vec3( 1.0, 0.55, 0.2 ).mul( pow( s, 24 ).mul( 1.5 ).add( pow( s, 4 ).mul( 0.35 ) ) ) );
	scene.background = null;
	scene.backgroundNode = mix( vec3( 0.08, 0.04, 0.03 ), c, smoothstep( float( - 0.05 ), float( 0.02 ), d.y ) );

}

scene.environmentIntensity = 0.35; // dusk: the HDRI only as a fill
// The sky through the window and the lake under it fill the room: warm
// from above, red from below.
scene.add( new THREE.HemisphereLight( 0xffb27a, 0x7a2a12, 0.7 ) ); // low enough for creases and undersides to stay dark
scene.fog = new THREE.Fog( 0x9a4a2a, 60, 700 ); // haze over the lake

const key = scene.children.find( ( o ) => o.isDirectionalLight && o.castShadow );
key.color.set( 0xffa060 );
key.intensity = 5;
key.position.copy( sunDir ).multiplyScalar( 20 );
key.target.position.set( 0, 0, 0 );
scene.add( key.target );
Object.assign( key.shadow.camera, { left: - 4, right: 4, top: 4, bottom: - 4, near: 1, far: 40 } );
key.shadow.camera.updateProjectionMatrix();
scene.children.find( ( o ) => o.isDirectionalLight && ! o.castShadow ).intensity = 0.15;

// The lake lights the room from below, through the window: on the
// ceiling, the window head, the figure. A spot from the lake aimed up
// through the opening, with a shadow, so the walls stop it.
const lavaGlow = new THREE.SpotLight( 0xff5a1e, 1400, 0, 0.75, 0.6, 2 );
lavaGlow.position.set( 0, - 4, - 8 );
lavaGlow.target.position.set( 0, 2.6, 0.5 );
lavaGlow.castShadow = true;
lavaGlow.shadow.mapSize.set( 1024, 1024 );
lavaGlow.shadow.bias = - 0.0005;
scene.add( lavaGlow, lavaGlow.target );
const tvGlow = new THREE.PointLight( 0x9fd0ff, 0.6, 3, 2 );
tvGlow.position.set( - 2.2, 0.8, - 0.2 );
scene.add( tvGlow );

// The room. Each ix_<key> slot gets its matter; meshes need tangents for
// the relief.
// The CRT's picture is 0.3 m square (scifi/crt.js): the 0.5 m tube maps
// onto one picture, centred, so the sun is not cut in two (its pixel and
// mask sizes in roomMatters.js are divided by the same 0.6).
const COORDS = { crt: uv().mul( 0.6 ).add( vec2( 0, 0.036 ) ) };
// The rug: one design (rug_mm, pile/knot.js) over the whole 2.6 x 1.8 m
// top, its fringed ends on the short sides. Design y runs along the rug's
// length; design x across, stretched 2.6 / 1.8 (knot_mm in roomMatters.js
// is widened by the same factor, so knots stay square).
function rugCoords( g ) {

	g.computeBoundingBox();
	const a = g.attributes.uv.array;
	let x0 = Infinity, x1 = - Infinity, y0 = Infinity, y1 = - Infinity;
	for ( let i = 0; i < a.length; i += 2 ) {

		x0 = Math.min( x0, a[ i ] ); x1 = Math.max( x1, a[ i ] );
		y0 = Math.min( y0, a[ i + 1 ] ); y1 = Math.max( y1, a[ i + 1 ] );

	}

	const L = x1 - x0, Wd = y1 - y0;
	return vec2( uv().y.sub( y0 ).mul( L / Wd ), uv().x.sub( x0 ) );

}

// The lava lake: 600 x 500 m in two triangles. Seen from a bee a few cm
// over it, the interpolated uv stepped along the screen rows (sawtooth
// cracks): its coordinates come from each pixel's ray instead
// (core/planecoords.js), at the height of its top, with the same offset
// as its uv (read on a top vertex).
let lake = null; // { height, offset } of the lava's top, for its effects below
function lakeCoords( mesh ) {

	room.updateMatrixWorld( true );
	const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal;
	let i = 0;
	while ( i < P.count - 1 && N.getY( i ) < 0.9 ) i ++;
	const w = new THREE.Vector3().fromBufferAttribute( P, i ).applyMatrix4( mesh.matrixWorld );
	lake = { height: w.y, offset: [ U.getX( i ) - w.x, U.getY( i ) - w.z ] };
	return planeCoords( lake );

}

const matters = {};
const matter = ( k ) => matters[ k ] ??= MATTERS[ k ] ? createMaterial( MATTERS[ k ], COORDS[ k ] ? { coords: COORDS[ k ] } : {} ).material : null;
const rock = new THREE.MeshStandardMaterial( { color: 0x1a1512, roughness: 0.95 } );
const gltf = await new GLTFLoader().loadAsync( new URL( './assets/livingroom.glb', import.meta.url ).href );
const room = gltf.scene;
room.traverse( ( o ) => {

	if ( ! o.isMesh ) return;
	const k = BY_MESH[ o.name ] ?? o.material.name.replace( /^ix_/, '' );
	if ( o.geometry.index && o.geometry.attributes.uv ) o.geometry.computeTangents();
	if ( k === 'rug' ) COORDS.rug = rugCoords( o.geometry );
	if ( k === 'lava' ) COORDS.lava = lakeCoords( o );
	o.material = k === 'rock' || k === 'sun' ? rock : matter( k ) ?? rock;
	const outside = k === 'lava' || k === 'rock' || k === 'sun';
	o.castShadow = ! outside;
	o.receiveShadow = ! outside;

} );
scene.add( room );

// The lake lives: slow glowing bubbles, some bursting into heavy blobs
// that fall back in rings (lavafx.js, src/families/molten/ripples.js).
// ?nolavafx turns it off.
const lavaFx = lake && ! params.has( 'nolavafx' ) ? createLavaFx( {
	scene, height: lake.height, bounds: { minX: - 290, maxX: 290, minZ: - 490, maxZ: - 12 },
	toSurface: ( x, z ) => [ x + lake.offset[ 0 ], z + lake.offset[ 1 ] ],
} ) : null;

// The sun: Blender placed a sphere; the photosphere wants a disc facing
// the eye, same centre and radius (molten/photosphere.js), out of the haze.
const sunBall = room.getObjectByName( 'sun' );
sunBall.geometry.computeBoundingSphere();
const sunR = sunBall.geometry.boundingSphere.radius;
const sunDisc = new THREE.Mesh( new THREE.CircleGeometry( sunR, 128 ), matter( 'sun' ) );
sunDisc.material.fog = false;
sunDisc.position.copy( sunBall.geometry.boundingSphere.center ).applyMatrix4( sunBall.matrixWorld );
sunBall.visible = false;
scene.add( sunDisc );

// The riveraine at the window, back to us, in her knit jacket and leather
// apron (built at the origin, then moved), breathing in her idle loop.
const figure = await buildCharacter( { cfg: riveraine, scene, fuzz: ! params.has( 'nofuzz' ) } );
figure.gltf.scene.position.set( 0.4, 0, - 1.75 );
figure.gltf.scene.rotation.y = Math.PI;
figure.gltf.scene.traverse( ( o ) => { if ( o.isMesh ) { o.castShadow = true; o.receiveShadow = true; } } );

const VIEWS = {
	room: { pos: [ - 0.6, 1.6, 2.3 ], look: [ 0.1, 1.1, - 2.5 ] },
	window: { pos: [ 0.9, 1.55, - 0.4 ], look: [ - 0.3, 1.3, - 3 ] },
	tv: { pos: [ - 1.3, 1.0, 0.4 ], look: [ - 2.4, 0.8, - 0.2 ] },
	fruit: { pos: [ 0.75, 0.85, 0.55 ], look: [ 0.92, 0.58, 0.85 ] },
	rug: { pos: [ - 0.3, 2.3, 1.9 ], look: [ 0.1, 0, - 0.1 ] },
	chair: { pos: [ - 0.2, 1.0, 0.9 ], look: [ 0.9, 0.5, 0 ] },
};
function view( name ) {

	const v = VIEWS[ name ] ?? VIEWS.room;
	camera.position.set( ...v.pos );
	controls.target.set( ...v.look );
	camera.lookAt( ...v.look );

}

view( params.get( 'view' ) ?? 'room' );

// The camera kit and the stats panel, as every demo: walk, collisions,
// lens, adaptive resolution, one pipeline with AO in the lighting then the
// blur, and sun shadows in three slices that follow the focus on the key
// light (src/camera). ?nolit, ?nocsm, ?nodof.
// SSGI bounce light over the GTAO, and TRAA (src/camera/post.js); ?nogi
// no bounce, ?notaa no temporal anti-aliasing.
const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { maxSpeed: 1.5, sun: key, gi: ! params.has( 'nogi' ), taa: ! params.has( 'notaa' ) } } );
const { walk, adaptive, lens, post } = kit;

// The bee, hovering over the fruit bowl, facing it from the room's side.
let vehicle = null;
if ( ! params.has( 'nofly' ) ) {

	const bee = createBee();
	scene.add( bee.group );
	vehicle = createFlyer( { vehicle: bee, camera, controls, dom: renderer.domElement, collider: kit.collider,
		home: new THREE.Vector3( 0.78, 0.74, 1.0 ), options: { ...BEE_FLIGHT, chase: 0.065, chaseMax: 1.5 } } );
	vehicle.yaw = Math.atan2( 0.92 - 0.78, 0.85 - 1.0 ); // toward the fruit
	addFlyHud( vehicle, { label: 'the bee' } );

}

const stats = createStats( { renderer, camera, adaptive, post, backend: params.has( 'webgl' ) ? 'WebGL2' : 'WebGPU' } );
let clock = 0, last = performance.now();
let touring = false; // the tour holds the camera: the walk, the controls and the bee let go
renderer.setAnimationLoop( () => {

	const now = performance.now();
	const dt = ( now - last ) / 1000;
	clock += dt;
	last = now;
	setTime( clock );
	lavaFx?.update( dt, clock, camera );
	figure.mixer.setTime( touring ? TOUR.still : clock % figure.clip.duration ); // she holds still for the close shots
	if ( touring && vehicle?.active ) vehicle.leave();
	vehicle?.update( dt, clock ); // while flown, it moves the camera and the walk holds still
	// Flying, the AO and the shadow cascades follow the vehicle (the chase
	// distance), not the autofocus, which hesitates between it and the room.
	kit.update( dt, { move: ! vehicle?.active && ! touring, dist: vehicle?.active ? () => camera.position.distanceTo( controls.target ) : null } );
	sunDisc.lookAt( camera.position );
	stats.beginFrame();
	// The frame draws to the screen. The bee's background compile
	// (warmup.js) leaves its own target and MRT set while it yields, as on
	// the cube wall (app.js).
	renderer.setRenderTarget( null );
	renderer.setMRT( null );
	kit.render();
	stats.endFrame( camera.position.distanceTo( controls.target ) );

} );

// The bee is out of the first view: it would compile on boarding (4 s
// frozen). Its matters compile in the background instead, in the scene
// pass's context, once the loop runs (the pass sets its target up on its
// first render).
if ( vehicle ) {

	// The wings (see-through sheets) and the fur (ribbons shaped by their
	// own shader) mean nothing in the placeholder: they draw nothing until
	// their material is ready. The draw range does not stop the compile.
	const parts = [], late = new Set();
	vehicle.model.group.traverse( ( o ) => {

		if ( ! o.isMesh ) return;
		parts.push( o );
		if ( o.material.transparent || o.geometry.isInstancedBufferGeometry ) { late.add( o ); o.geometry.setDrawRange( 0, 0 ); }

	} );
	const stream = streamMaterials( { renderer, scene, camera, pass: post?.scenePass, meshes: parts, placeholder: new THREE.MeshStandardMaterial( { color: 0x3a3022 } ) } );
	stream.addEventListener( 'materialReady', ( e ) => { if ( late.has( e.detail.mesh ) ) e.detail.mesh.geometry.setDrawRange( 0, Infinity ); } );

}

// The tour (tour.js): a flight round the room, then close shots. The view
// the page had comes back at the end; the coach's card (coach.js) hides
// while it runs, it would cover the close shots. Above the bee's button.
let before = null;
const coach = ( on ) => { const card = document.getElementById( 'ix-coach' ); if ( card ) card.style.visibility = on ? '' : 'hidden'; };
const tour = addTour( { renderer, adaptive, camera, controls, ...TOUR,
	begin() { touring = true; vehicle?.leave(); controls.enabled = false; coach( false ); before = [ camera.position.clone(), controls.target.clone() ]; },
	end() { touring = false; controls.enabled = true; coach( true ); camera.position.copy( before[ 0 ] ); controls.target.copy( before[ 1 ] ); camera.lookAt( controls.target ); },
} );
tour.button.style.bottom = '58px'; // the bee's button is taller than slot 0
tour.panel.style.bottom = '180px'; // the result, above the coach's card
if ( params.has( 'tour' ) ) setTimeout( () => tour.run(), 1500 );

window.__ix = { lavaFx, renderer, scene, camera, controls, kit, walk, vehicle, adaptive, lens, focus: lens, post, view, setTime, matters, tour, ready: true };
