// The baths (docs/thermes.md): a round hall under a dome, a pool, and the
// curved window of an aquarium. This page is the stage, the camera kit, the
// walk, the bee, the benchmarks and the loop. The room itself (its matters,
// its light, its look) is built by thermes/room.js, which a game can use alone.
// Light: the sun live through the oculi (one shadow map), the sky and every
// bounce baked into the vertices (src/bake), the window's glow baked as its
// own layer and pulsed live. No environment map: it would add unshadowed
// light on top of the bake.
//   ?view=hall | pool | window | alcove | dome   start from a preset camera
//   ?light       the baked light alone, on grey
//   ?nobake      the sun alone
//   ?orbit       the kit's orbit controls and walk instead of the first-person walk
//   ?nofly       no bee
//   ?steady      a steady camera: no steps, no handheld drift (thermes/gait.js). Also when the system asks for less motion
//   ?gait=1.5    how much the walking body shows (default 1)
//   ?notaa       no temporal anti-aliasing
//   ?soft=0.025  how fast the glass's image blurs below the dome (per metre; 0: sharp)
//   ?nodir       the baked light ignores the matters' relief (flat, as before)
//   ?nobeams     no beams in the air; ?fill=1  the baked day light as computed (default 3.4)
//   ?noprobe     no reflections; ?plain  flat colours instead of the matters
//   ?still       the clock stands (for stills and checks)
//   ?clean       no salt on the skirting, no tracks of damp in the corridor (thermes/matters.js)
//   ?notank      the plain glowing pane instead of the tank and the whale
//   ?t=20        start the clock there
//   ?whale=82    put the whale there on its lap, in seconds (82: the middle of the window)
// Controls: click to capture the mouse, the mouse looks, WASD or ZQSD walks,
// the arrows walk and turn, Shift runs. V boards the bee (flyer.js).
// window.__ix: renderer, scene, camera, controls, kit, bake, view( name ), ready, room (thermes/room.js).
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import './nav.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { addBench, along as pathAt, closeUp } from './bench.js';
import { createFps, FPS_LENS } from './thermes/fps.js';
import { createGaze } from '../src/camera/gaze.js';
import { createBee } from './vehicles/bee.js';
import { createBakedAmbient } from '../src/bake/ambient.js';
import { createFlyer } from './flyer.js';
import { addFlyHud } from './flyhud.js';
import { buildBathsRoom } from './thermes/room.js';
import { compileEverything, drawEverything } from './warmup.js';

// Builds the baths and starts its loop. The page calls it bare; the temple (temple.js) builds both rooms.
//   params   the flags, as a URLSearchParams (default: the page's own)
//   input    the element that takes the mouse for the walk (default: this room's canvas)
//   shell    false when another script owns the page: window.__ix is left alone
//   extra    more of the building, lit and walked as the room is: { parts, use, lamps, lenses, doors, keep } (temple/corridor.js)
//   stored   the URL of this room's light baked once (src/bake/stored.js); otherwise, or with ?livebake, it is baked here
//   hold     the returned `live`: { walk, draw, bake } false to stop the walk, the picture or the bake; onFrame( dt ) each frame
// Returns what window.__ix holds.
export async function createBaths( { params = new URLSearchParams( location.search ), input = null, shell = true, extra = null, stored = null } = {} ) {

	const ctx = await createStage( { forceWebGL: false } );
	const { renderer, scene, camera, controls } = ctx;
	ctx.floor.visible = false;
	document.getElementById( 'panel' ).style.display = 'none';
	controls.maxDistance = 60;
	// The room brings its sun; the bake is the ambient light: no environment map, no fill light.
	scene.environment = null;
	for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight ) scene.remove( o );

	const status = document.createElement( 'div' );
	status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
	document.body.appendChild( status );
	if ( ! shell ) status.style.display = 'none'; // the temple says where the light stands

	// The room (thermes/room.js): its group, its look, its light, its frame().
	const room = await buildBathsRoom( { renderer, params, extra, stored } );
	scene.add( room.group );
	const { look, bake, tank } = room;
	renderer.toneMappingExposure = look.exposure;
	camera.far = look.far; camera.fov = look.fov; camera.updateProjectionMatrix();
	scene.background = null; scene.backgroundNode = look.backgroundNode; scene.fog = look.fog;
	const live = Object.assign( room.live, { walk: true } ); // the room's switches (bake, draw, onFrame), and the walk's

	let fps = null; // the first-person walk, made once the kit exists
	let touring = false; // the close-up tour holds the camera: the walk lets go
	function view( name ) {

		const v = room.views[ name ] ?? room.views.hall;
		if ( fps ) { fps.look( v.pos, v.look ); return; }
		camera.position.set( ...v.pos );
		controls.target.set( ...v.look );
		camera.lookAt( ...v.look );

	}

	view( params.get( 'view' ) ?? 'hall' );

	// The camera kit: walk, collisions, lens, adaptive resolution, GTAO inside
	// the lighting (it dims the baked light, not the sun). One static shadow
	// map instead of the cascades: nothing in the hall moves. The look is the room's (thermes/roomparts.js).
	const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { ...( params.has( 'orbit' ) ? { maxFocus: FPS_LENS.maxFocus } : FPS_LENS ), walk: params.has( 'orbit' ), maxSpeed: 3, sun: room.key, shadows: false, gi: false, grade: look.grade, adaptiveOptions: { min: 0.5, downMs: 22, upMs: 14, step: 0.125 }, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
	const { adaptive, lens, post } = kit;
	// The overlays (beams, dust) now know what stands in front of them.
	if ( post?.scenePass ) room.sceneDepth.set( post.scenePass.renderTarget.depthTexture );

	// Walk it like a first-person game (thermes/fps.js): the mouse looks, WASD
	// or ZQSD walks, the arrows walk and turn, Shift runs. ?orbit: the kit's
	// orbit and walk instead.
	let gaze = null; // the walk's natural zoom
	if ( ! params.has( 'orbit' ) ) {

		controls.enabled = false;
		fps = createFps( { camera, controls, dom: input ?? renderer.domElement, keep: room.keep, feel: params.has( 'steady' ) || matchMedia( '(prefers-reduced-motion: reduce)' ).matches ? 0 : + ( params.get( 'gait' ) ?? 1 ) } );
		view( params.get( 'view' ) ?? 'hall' );
		// The natural zoom on a statue or a painting the visitor stops to look at (src/camera/gaze.js). ?nozoom: none.
		if ( ! params.has( 'nozoom' ) ) gaze = createGaze( { camera, lens, macro: kit.options.macro, collider: kit.collider, targets: room.targets } );

	}

	// Slow speeds, about 0.1, 0.3 and 0.9 m/s (Shift changes gear):
	// seen from 5 cm behind it, more looks supersonic.
	// A bee to fly (V boards it, V again lands): at its scale the mosaic
	// and the towels are landscapes. It waits in the air just inside the door.
	let vehicle = null, beeAmbient = null, beeLighting = null; // beeLighting: the bee's light being read (the warm-up waits for it)
	if ( ! params.has( 'nofly' ) ) {

		const bee = createBee();
		scene.add( bee.group );
		vehicle = createFlyer( { vehicle: bee, camera, controls, dom: input ?? renderer.domElement, collider: kit.collider, // the mouse layer, as the walk's
			home: new THREE.Vector3( 0.5, 1.5, 19.6 ), options: { name: 'bee', sway: 1, maxSpeed: 0.3, minSpeed: 0.003, near: 1.5, turnRate: 1.6, gears: [ 0.3, 1, 3 ], chase: 0.05, chaseMin: 0.01, chaseMax: 1.5 } } );
		addFlyHud( vehicle, { label: 'the bee' } );
		// The bee moves, so it is not baked, and the hall has no other ambient light: it takes the
		// baked light of the surfaces around it, read again as it flies (src/bake/ambient.js), and the
		// hall's reflections. Without them only the sun reached it: a black bee.
		const beeMaterials = new Set();
		bee.group.traverse( ( o ) => { if ( o.isMesh && ! o.material.isMeshBasicNodeMaterial ) beeMaterials.add( o.material ); } );
		if ( room.probe ) for ( const m of beeMaterials ) room.probe.applyTo( m );
		if ( ! params.has( 'nobake' ) && ! params.has( 'light' ) ) {

			const lightBee = async () => {

				const ambient = await createBakedAmbient( bake );
				for ( const m of beeMaterials ) ambient.applyTo( m );
				const at = new THREE.Vector3();
				beeAmbient = { ambient, update: () => ambient.update( bee.group.getWorldPosition( at ) ) };

			};
			// The room calls it once its bake is done (thermes/room.js onBaked). It changes the bee's shaders,
			// so the warm-up waits for it: otherwise the bee's were built again at the first look at it.
			const start = () => { beeLighting = lightBee().catch( ( e ) => console.warn( 'thermes: the bee got no baked light', e ) ).finally( () => { beeLighting = null; } ); };
			room.onBaked = start;
			if ( bake.state === 'done' ) start();

		}
		// Back on foot where the flight ended.
		vehicle.addEventListener( 'vehicleLeft', () => fps?.land() );

	}

	// The warm-up only queues its work: the GPU compiles the shaders after it. The page is ready when the
	// GPU has done that work, not before. Otherwise the first seconds of a visit pay for it.
	function settle() {

		const baked = room.status, done = () => { status.textContent = baked; api.ready = true; if ( params.has( 'bench' ) ) setTimeout( () => bench.run(), 1500 ); };
		status.textContent = 'compiling the shaders';
		const queue = renderer.backend.device?.queue;
		if ( queue?.onSubmittedWorkDone ) queue.onSubmittedWorkDone().then( done, done ); else done();

	}

	// To the screen, as the loop draws: whatever compile or capture ran last left its own target and MRT.
	const draw = () => { renderer.setRenderTarget( null ); renderer.setMRT( null ); kit.render(); };
	// Shaders are compiled the first time a thing is drawn. A thing behind the visitor is not drawn, so the
	// first look at it stalled the page (1.6 s, 12 s with a cold shader cache). Once the light is in and the
	// bee is lit, the whole scene is compiled in the background, then drawn once with the frustum culling
	// off (warmup.js): the stalls happen here, at load. The loop draws it, right after the room's frame.
	// ?nowarm: neither.
	let warmDue = false;
	room.onLit = () => {

		if ( params.has( 'nowarm' ) ) { settle(); return; }
		Promise.resolve( beeLighting ).then( () => compileEverything( { renderer, scene, camera, pass: post?.scenePass } ) )
			.catch( ( e ) => console.warn( 'thermes: the background compile failed, the draw builds it all', e ) )
			.then( () => { warmDue = true; } );

	};

	const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
	let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now();
	renderer.setAnimationLoop( ( stamp ) => {

		// The time between two frames is read from the frames' own time stamps (when the screen shows them), not
		// from the moment this code runs: that moment wanders by a few milliseconds, and whatever moves by
		// speed x time (the walker, the bee, its camera) then moved by uneven steps on evenly shown frames.
		const now = stamp ?? performance.now(), dt = Math.max( 0, now - last ) / 1000;
		if ( ! params.has( 'still' ) ) clock += dt;
		last = now;
		// The room's own frame (thermes/room.js): the probe, the bake's step, what moves. False: not drawn.
		const drawn = room.frame( clock, dt, camera );
		if ( warmDue ) { warmDue = false; drawEverything( scene, draw ); settle(); }
		if ( bake.state === 'baking' && live.bake ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`;
		if ( ! drawn ) return; // the temple shows the other room: nothing here moves or is drawn
		beeAmbient?.update(); // the bee's light, where it flies
		vehicle?.update( dt, clock ); // while flown it moves the camera
		if ( fps ) { fps.enabled = ! vehicle?.active && ! touring && live.walk; fps.update( dt ); }
		if ( gaze ) { gaze.enabled = fps.enabled; gaze.update( dt ); fps.turnScale = gaze.share(); }
		kit.update( dt, { move: ! fps && ! vehicle?.active, dist: vehicle?.active ? () => camera.position.distanceTo( controls.target ) : null } );
		stats.beginFrame();
		renderer.setRenderTarget( null );
		renderer.setMRT( null );
		// While the light bakes the hall is drawn one frame in six: the GPU is left to the bake.
		if ( bake.state !== 'baking' || room.frames % 6 === 0 ) kit.render();
		stats.endFrame( camera.position.distanceTo( controls.target ) );

	} );

	// The benchmark (bench.js): 40 s, always the same. The entrance, the dome, the paintings, then along
	// the glass while the whale passes. [ time, x, z, heading, tilt ]; the whale's place follows the time.
	const WALK = [ [ 0, 0, 19, 0, 10 ], [ 5, 0, 15, 0, 58 ], [ 10, 6, 11, - 98, 26 ], [ 15, 11, 5, - 62, 16 ], [ 20, 11.5, - 6, - 30, 12 ], [ 26, 6, - 18.5, - 40, 22 ], [ 33, - 3, - 19.5, 20, 26 ], [ 40, - 7, - 17, 172, 12 ] ];
	const bench = addBench( { name: 'baths', seconds: 40, renderer, adaptive,
		end() { view( 'hall' ); },
		pose( t ) {

			const [ x, z, heading, tilt ] = pathAt( WALK, t ), D = Math.PI / 180, c = Math.cos( tilt * D );
			if ( tank ) tank.lap = tank.PARK + 1.25 + t; // at the middle of the glass at 28 s
			fps?.look( [ x, 1.7, z ], [ x - Math.sin( heading * D ) * c * 10, 1.7 + Math.sin( tilt * D ) * 10, z - Math.cos( heading * D ) * c * 10 ] );

		},
	} );
	// The close-up tour: the camera comes within 5 to 12 cm of eight matters, one after the other. What
	// infinitex is for: the paving and its joint, the trowelled plaster in a projector's light, the mosaic's
	// tesserae and its gold, the canvas's weave under the paint, the frame's carved gold leaf, the marble
	// coping under the glass, the acrylic's scratches. Also a benchmark: these are the page's dearest pixels.
	const NEAR = [
		{ at: [ 4.5, 0, 13.5 ], from: [ 0.2, 1, 0.35 ], near: 0.1 },
		{ at: [ 19.05, 8, 11.0 ], from: [ - 0.866, 0, - 0.5 ] },
		{ at: [ 16.35, 1.6, 14.72 ], from: [ - 0.743, 0, - 0.669 ], near: 0.05 },
		{ at: [ 16.35, 3.47, 14.72 ], from: [ - 0.743, 0, - 0.669 ], near: 0.05 },
		{ at: [ 17.28, 7.0, 13.5 ], from: [ - 0.788, 0, - 0.616 ], near: 0.06 },
		{ at: [ 15.53, 7.0, 15.2 ], from: [ - 0.715, 0, - 0.699 ], near: 0.1 },
		{ at: [ 0.6, 1.02, - 21.82 ], from: [ 0, 1, 0.7 ], near: 0.1 },
		{ at: [ 0, 1.7, - 22.0 ], from: [ 0, 0, 1 ], near: 0.12 },
	];
	const tour = addBench( { name: 'baths close-up', seconds: NEAR.length * 5, renderer, adaptive, label: 'Play the close-up tour', slot: 1,
		begin() { touring = true; },
		end() { touring = false; view( 'hall' ); },
		pose( t ) { closeUp( camera, controls, NEAR, t ); },
	} );
	const api = { live, THREE, fps, gaze, bench, tour, vehicle, probe: room.probe, tank, renderer, scene, camera, controls, kit, lens, post, bake, view, matters: room.made, HALL: room.HALL, room, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) && ! params.has( 'light' ) };
	Object.defineProperty( api, 'beeLight', { get: () => beeAmbient?.ambient ?? null } ); // the bee's baked ambient, for checks
	if ( shell ) window.__ix = api;
	// `ready` turns true once the light is baked and the reflections are taken:
	// tests and the perf tool then measure the finished page, not the bake.
	return api;

}
