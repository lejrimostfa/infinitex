// The gallery of the cascade: the temple's second room. This page is the stage, the camera kit, the
// walk, the benchmarks and the loop. The room itself (its geometry, demo/gallery/room.js; its matters,
// light and look, demo/gallery/world.js) can be built alone, by a game.
// Coloured marbles under a sandstone pyramid, a flooded floor, five stained glass windows, and one
// giant marble sculpture hung upside down from the ceiling: the visitor
// walks under its point.
//
// Light: a low sun through the west windows, coloured by their glass (the
// live light reads the glass's image; the bake reads a coarse copy of it),
// six weak projectors standing in the water that rake the sculpture from
// below, and the vertex bake for everything that bounces.
//
//   ?view=door | steps | under | glass | apse    start from a preset camera
//   ?nobake ?noprobe ?nosculpture ?fullsculpture ?still ?orbit ?dpr= ?fill= (default 4.5)
//   ?matters=grey   the first look: grey marble and basalt
//   ?clean       no marks of water, rain or hands on the matters (thermes/matters.js)
//   ?steady      a steady camera; ?gait=1.5  how much the walking body shows (thermes/gait.js)
//
// window.__ix: renderer, scene, camera, controls, kit, bake, fps, view( name ), setTime( t ), ready, room (gallery/world.js).
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import './nav.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createFps, FPS_LENS } from './thermes/fps.js';
import { createGaze } from '../src/camera/gaze.js';
import { addBench, aim, along as pathAt, closeUp } from './bench.js';
import { buildGalleryRoom } from './gallery/world.js';

// Builds the gallery and starts its loop. The page calls it bare; the temple (temple.js) builds both rooms.
//   params   the flags, as a URLSearchParams (default: the page's own)
//   input    the element that takes the mouse for the walk (default: this room's canvas)
//   shell    false when another script owns the page: window.__ix is left alone
//   extra    more of the building, lit and walked as the room is: { parts, use, lamps, lenses, doors, keep } (temple/corridor.js)
//   stored   the URL of this room's light baked once (src/bake/stored.js); otherwise, or with ?livebake, it is baked here
//   hold     the returned `live`: { walk, draw, bake } false to stop the walk, the picture or the bake; onFrame( dt ) each frame
// Returns what window.__ix holds.
export async function createGallery( { params = new URLSearchParams( location.search ), input = null, shell = true, extra = null, stored = null } = {} ) {

	let touring = false; // a benchmark or a tour poses the camera: the walker stands by

	const ctx = await createStage( { forceWebGL: false } );
	const { renderer, scene, camera, controls } = ctx;
	ctx.floor.visible = false;
	document.getElementById( 'panel' ).style.display = 'none';
	// The room brings its sun; the bake is the ambient light: no environment map, no fill light.
	scene.environment = null;
	for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight ) scene.remove( o );

	const status = document.createElement( 'div' );
	status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
	document.body.appendChild( status );
	if ( ! shell ) status.style.display = 'none'; // the temple says where the light stands

	// The room (gallery/world.js): its group, its look, its light, its frame().
	const room = await buildGalleryRoom( { renderer, params, extra, stored } );
	scene.add( room.group );
	const { look, bake } = room;
	renderer.toneMappingExposure = look.exposure; // lower than the baths': white marble under projectors
	camera.far = look.far; camera.fov = look.fov; camera.updateProjectionMatrix(); // a longer lens than the baths': what is far keeps its size
	scene.background = null; scene.backgroundNode = look.backgroundNode; scene.fog = look.fog;
	const live = Object.assign( room.live, { walk: true } ); // the room's switches (bake, draw, onFrame), and the walk's

	const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { ...( params.has( 'orbit' ) ? { maxFocus: FPS_LENS.maxFocus } : FPS_LENS ), walk: params.has( 'orbit' ), maxSpeed: 3, sun: room.key, shadows: false, gi: false, grade: look.grade, adaptiveOptions: { min: 0.5, downMs: 22, upMs: 14, step: 0.125 }, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
	const { adaptive, post } = kit;
	// The walk: where a body can stand and how high its floor is are the room's (gallery/walk.js).
	let fps = null;
	function view( name ) { const v = room.views[ name ] ?? room.views.steps; if ( fps ) { room.place( v.pos ); fps.look( v.pos, v.look ); } else { camera.position.set( ...v.pos ); controls.target.set( ...v.look ); } }
	if ( ! params.has( 'orbit' ) ) { controls.enabled = false; fps = createFps( { camera, controls, dom: input ?? renderer.domElement, keep: room.keep, floorAt: room.floorAt, feel: params.has( 'steady' ) || matchMedia( '(prefers-reduced-motion: reduce)' ).matches ? 0 : + ( params.get( 'gait' ) ?? 1 ) } ); }
	// The natural zoom on a slab of the cabinet the visitor stops to look at (src/camera/gaze.js). ?nozoom: none.
	const gaze = fps && ! params.has( 'nozoom' ) ? createGaze( { camera, lens: kit.lens, macro: kit.options.macro, collider: kit.collider, targets: room.targets } ) : null;
	view( params.get( 'view' ) ?? 'steps' );

	// The warm-up only queues its work: the GPU compiles the shaders after it. The page is ready when the
	// GPU has done that work, not before. Otherwise the first seconds of a visit pay for it.
	function settle() {

		const baked = room.status, done = () => { status.textContent = baked; api.ready = true; if ( params.has( 'bench' ) ) setTimeout( () => bench.run(), 1500 ); };
		status.textContent = 'compiling the shaders';
		const queue = renderer.backend.device?.queue;
		if ( queue?.onSubmittedWorkDone ) queue.onSubmittedWorkDone().then( done, done ); else done();

	}

	// Shaders are compiled the first time a thing is drawn. A thing behind the visitor is not drawn, so the
	// first look at it used to stall the page for up to two seconds. Once the light is in, the hall is drawn
	// once in every direction from its middle: the stalls happen here, at load.
	function warmUp( from, to = null ) {

		if ( params.has( 'nowarm' ) ) return;
		const p = camera.position.clone(), q = camera.quaternion.clone();
		camera.position.copy( from );
		if ( to ) { camera.lookAt( to ); camera.updateMatrixWorld(); kit.render(); camera.lookAt( from.x * 2 - to.x, to.y, from.z * 2 - to.z ); camera.updateMatrixWorld(); kit.render(); } // one view and the one behind it
		else for ( const [ x, y, z ] of [ [ 1, 0, 0 ], [ - 1, 0, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ], [ 0.01, 1, 0 ], [ 0.01, - 1, 0 ] ] ) { camera.lookAt( from.x + x, from.y + y, from.z + z ); camera.updateMatrixWorld(); kit.render(); }
		camera.position.copy( p ); camera.quaternion.copy( q ); camera.updateMatrixWorld();

	}

	// The room calls it from its frame() once the light is in and the reflections are taken.
	room.onLit = () => { for ( const [ from, to ] of room.warm ) warmUp( from, to ); settle(); };

	const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
	let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now();
	renderer.setAnimationLoop( ( stamp ) => {

		// The time between two frames is read from the frames' own time stamps (when the screen shows them), not
		// from the moment this code runs: that moment wanders by a few milliseconds, and whatever moves by
		// speed x time (the walker, the bee, its camera) then moved by uneven steps on evenly shown frames.
		const now = stamp ?? performance.now(), dt = Math.max( 0, now - last ) / 1000;
		if ( ! params.has( 'still' ) ) clock += dt;
		last = now;
		// The room's own frame (gallery/world.js): the probe, the bake's step, its clock. False: not drawn.
		const drawn = room.frame( clock, dt, camera );
		if ( bake.state === 'baking' && live.bake ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`;
		if ( ! drawn ) return; // the temple shows the other room: nothing here moves or is drawn
		if ( fps ) { fps.enabled = live.walk && ! touring; fps.update( dt ); }
		if ( gaze ) { gaze.enabled = fps.enabled; gaze.update( dt ); fps.turnScale = gaze.share(); }
		kit.update( dt, { move: ! fps } );
		stats.beginFrame();
		renderer.setRenderTarget( null );
		renderer.setMRT( null );
		// While the light bakes the hall is drawn one frame in six: the GPU is left to the bake.
		if ( bake.state !== 'baking' || room.frames % 6 === 0 ) kit.render();
		stats.endFrame( camera.position.distanceTo( controls.target ) );

	} );

	// The benchmark (bench.js): 40 s, always the same. The floor, under the point, the glass; then two
	// places on the ramp. [ time, x, eye height, z, heading, tilt ], cut between the three runs.
	const WALK = [
		[ [ 0, 0, 1.7, 12, 0, 10 ], [ 5, 0, 1.7, 10.4, 0, 60 ], [ 9, 0, 1.1, 7.4, 0, 40 ], [ 14, 0.7, 1.1, 2.4, 0, 80 ], [ 18, 0.6, 1.1, 0.9, 40, 84 ], [ 23, - 6, 1.1, 1, 90, 14 ], [ 28, - 10.6, 1.7, 6, - 60, 40 ] ],
		[ [ 28, - 10.38, 20.3, - 7.52, - 140, - 20 ], [ 34, - 9.83, 22.5, 3.51, - 80, 20 ] ],
		[ [ 34, 7.96, 29.9, - 0.29, 70, 6 ], [ 40, 7.5, 31.7, - 7.5, 135, - 20 ] ],
	];
	const bench = addBench( { name: 'gallery', seconds: 40, renderer, adaptive,
		begin() { touring = true; },
		end() { touring = false; view( 'steps' ); },
		pose( t ) { const run = WALK.find( ( k ) => t < k[ k.length - 1 ][ 0 ] ) ?? WALK[ WALK.length - 1 ]; aim( camera, controls, ...pathAt( run, t ) ); },
	} );
	// The close-up tour: the camera comes within 7 cm of eight matters. A step's nosing at the water's
	// edge, the wall's marble, its basalt skirting, a pilaster's chamfer, a baluster, the handrail's
	// basalt, a gilded finial, a corner drum.
	const NEAR = [
		{ at: [ 0, - 0.15, 8.8 ], from: [ 0, 1, 0.5 ], near: 0.12 },
		{ at: [ - 13, 1.9, 4.8 ], from: [ 1, 0, 0 ] },
		{ at: [ - 12.83, 0.8, 4.8 ], from: [ 1, 0.15, 0 ] },
		{ at: [ - 12.68, 1.9, 4.0 ], from: [ 1, 0, 0.3 ] },
		{ at: [ 11.07, 2.8, 0.05 ], from: [ - 1, 0.1, 0 ], near: 0.1 },
		{ at: [ 11.03, 3.33, 0.3 ], from: [ - 0.8, 0.6, 0 ] },
		{ at: [ 11.03, 1.42, 10.5 ], from: [ - 1, 0, 0 ], near: 0.1 },
		{ at: [ 12.24, 0.7, 12.24 ], from: [ - 0.707, 0, - 0.707 ] },
	];
	const tour = addBench( { name: 'gallery close-up', seconds: NEAR.length * 5, renderer, adaptive, label: 'Play the close-up tour', slot: 1,
		begin() { touring = true; },
		end() { touring = false; view( 'steps' ); },
		pose( t ) { closeUp( camera, controls, NEAR, t ); },
	} );
	const api = { live, THREE, fps, gaze, bench, tour, probe: room.probe, renderer, scene, camera, controls, kit, post, bake, view, matters: room.made, ROOM: room.ROOM, room, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) };
	if ( shell ) window.__ix = api;
	return api;

}
