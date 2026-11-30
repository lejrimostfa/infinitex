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
// window.__ix: renderer, scene, camera, controls, kit, bake, view( name ), ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import { positionWorld, positionWorldDirection, vec2, vec3, mix, smoothstep, float, max, min, uniform, atan, fwidth, mx_cell_noise_float, mx_noise_float, step } from 'three/tsl';
import './nav.js';
import { createMaterial } from '../src/index.js';
import { setTime } from '../src/core/clock.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createVertexBake } from '../src/bake/vertexbake.js';
import { fetchBake } from '../src/bake/stored.js';
import { buildBaths, HALL, NICHES, oculi, STATUE_BAYS } from './thermes/building.js';
import { caustic, createTank } from './thermes/tank.js';
import { createPaintings, paintingTargets } from './thermes/paintings.js';
import { createMobile } from './thermes/mobile.js';
import { addBench, along as pathAt, closeUp } from './bench.js';
import { createProbe } from './thermes/probe.js';
import { createStainedGlass } from './thermes/glass.js';
import { PRESETS, cleaned } from './thermes/matters.js';
import { createBenches } from './temple/bench.js';
import { createBeams } from './thermes/beams.js';
import { createDust } from './thermes/dust.js';
import { createSceneDepth } from './thermes/occlusion.js';
import { createStatues, statueTargets } from './thermes/statues.js';
import { createGaze } from '../src/camera/gaze.js';
import { createPane } from './thermes/pane.js';
import { createFps, FPS_LENS, POSTS, stand } from './thermes/fps.js';
import { createMist, createSplash, rippled, streamMaterial } from './thermes/fountain.js';
import { createBee } from './vehicles/bee.js';
import { createBakedAmbient } from '../src/bake/ambient.js';
import { createFlyer } from './flyer.js';
import { addFlyHud } from './flyhud.js';
import { createVault, VAULT_ALBEDO } from './thermes/vault.js';
import { createStarGlass, STARGLASS_ALBEDO } from './thermes/starglass.js';

// Builds the baths and starts its loop. The page calls it bare; the temple (temple.js) builds both rooms.
//   params   the flags, as a URLSearchParams (default: the page's own)
//   input    the element that takes the mouse for the walk (default: this room's canvas)
//   shell    false when another script owns the page: window.__ix is left alone
//   extra    more of the building, lit and walked as the room is: { parts, use, lamps, lenses, doors, keep } (temple/corridor.js)
//   hold     the returned `live`: { walk, draw, bake } false to stop the walk, the picture or the bake; onFrame( dt ) each frame
// Returns what window.__ix holds.
export async function createBaths( { params = new URLSearchParams( location.search ), input = null, shell = true, extra = null, stored = null } = {} ) {

	// stored: the URL of this room's light baked once (src/bake/stored.js). It is fetched now and used if it
	// is this scene's; otherwise, or with ?livebake, the light is baked here as before.
	const storedFile = stored && ! params.has( 'livebake' ) ? fetchBake( stored ) : null;

	const live = { walk: true, draw: true, bake: true, onFrame: null };

	const ctx = await createStage( { forceWebGL: false } );
	ctx.renderer.toneMappingExposure = 2.6;
	const { renderer, scene, camera, controls } = ctx;
	ctx.floor.visible = false;
	document.getElementById( 'panel' ).style.display = 'none';
	camera.far = 320;
	camera.fov = 62;
	camera.updateProjectionMatrix();
	controls.maxDistance = 60;

	// The bake is the ambient light: no environment map, no fill light.
	scene.environment = null;
	for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight && ! o.castShadow ) scene.remove( o );

	// The sky seen through the oculi.
	const SKY = new THREE.Color( 0.42, 0.62, 1.0 );
	{

		const up = max( positionWorldDirection.y, 0 );
		scene.background = null;
		// Kept low: seen in the pool's mirror through the central oculus, a
		// brighter sky was a blank white disc on the water.
		scene.backgroundNode = mix( vec3( 0.75, 0.85, 1.0 ), vec3( SKY.r, SKY.g, SKY.b ), up.pow( 0.5 ) ).mul( 0.5 );

	}

	// The matters (infinitex presets; ?plain: flat colours, to compare and to
	// measure). `albedo` is the mean colour the bake bounces.
	// Marble carries the building, basalt the columns; gold only on the capitals
	// and the dome's ribs.
	const USE = { floor: 'cream', dado: 'mosaic', wall: 'plaster', upper: 'plaster', dome: 'plaster', pool: 'verde', curb: 'marble', columns: 'basalt', bases: 'marble', capitals: 'gold', architrave: 'marble', cornice: 'marble', galleryFloor: 'marble', balustrade: 'marble', colonnettes: 'basalt', galleryBeam: 'marble', piers: 'basalt', pierTrim: 'marble', skirting: 'basaltSalty', windowSill: 'marble', glazing: 'bronze', benches: 'marble', towels: 'terry', urns: 'bronze', plinths: 'marble', fountain: 'bronze' };
	const made = {};
	const matterOf = ( part ) => {

		// The corridor's matters are its own: the hall's paving and the hall's reflections are not for it.
		const kind = USE[ part ], p = PRESETS[ kind ], key = part.startsWith( 'corridor' ) ? 'corridor:' + kind : kind;
		if ( params.has( 'plain' ) ) return made[ key ] ??= new THREE.MeshStandardNodeMaterial( { color: new THREE.Color().setRGB( ...p.albedo ), roughness: 0.6 } );
		if ( made[ key ] ) return made[ key ];
		const m = p.make ? p.make() : createMaterial( p.preset ).material;
		if ( key === 'cream' && ! params.has( 'nopave' ) ) pave( m );
		if ( params.has( 'noao' ) ) m.aoNode = null;
		return made[ key ] = m;

	};

	// The floor is paved: rings of slabs 0.9 m deep round the pool, their end
	// joints staggered from ring to ring. A joint is a groove 3 mm wide: darker,
	// shadowed, with a rounded lip. Laid over the marble's own nodes.
	function pave( material ) {

		const p = positionWorld.xz, r = p.length(), a = atan( p.x, p.y );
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
		// (the temple's vestibule has none: the corridor goes on). Before, the hall's circle
		// darkened the floor across each opening as if a wall stood there.
		let toWall = float( HALL.R ).sub( r ).max( 0 );
		for ( const n of NICHES ) {

			const side = HALL.R * Math.sin( n.half ), chord = HALL.R * Math.cos( n.half );
			const x = p.x.mul( Math.cos( n.at ) ).sub( p.y.mul( Math.sin( n.at ) ) ), z = p.x.mul( Math.sin( n.at ) ).add( p.y.mul( Math.cos( n.at ) ) );
			let d = float( side ).sub( x.abs() );
			if ( n.name !== 'vestibule' || ! extra ) d = min( d, float( chord + n.depth ).sub( z ) );
			toWall = mix( toWall, d.max( 0 ), step( x.abs(), side ).mul( step( chord, z ) ) );

		}

		const toCurb = r.sub( HALL.pool + 0.5 ).max( 0 );
		contact = contact.mul( toWall.div( 0.5 ).negate().exp().mul( 0.45 ).oneMinus() ).mul( toCurb.div( 0.3 ).negate().exp().mul( 0.5 ).oneMinus() );
		material.colorNode = material.colorNode.mul( tone ).mul( inlay ).mul( joint.mul( 0.6 ).oneMinus() ).mul( contact );
		material.aoNode = ( material.aoNode ?? float( 1 ) ).mul( joint.mul( 0.7 ).oneMinus() ).mul( lip.mul( 0.25 ).oneMinus() );
		material.roughnessNode = mix( material.roughnessNode ?? float( 0.5 ), float( 0.9 ), joint );
		return material;

	}

	const { parts, pane, water, fountain } = buildBaths( { openVestibule: !! extra } );
	const spots = [], lamps = [], unbaked = []; // the projectors and what takes reflections but no baked light (thermes/paintings.js)
	const baked = [];
	if ( extra ) { Object.assign( parts, extra.parts ); Object.assign( USE, extra.use ); lamps.push( ...extra.lamps ); scene.add( extra.lenses, extra.doors.group ); }
	// Two benches between the pool and the tank's glass, 6.5 m from it: each faces the glass (temple/bench.js).
	const benches = createBenches( [ - 16, 16 ].map( ( d ) => { const a = d * Math.PI / 180, out = [ Math.sin( a ), - Math.cos( a ) ]; return { at: [ out[ 0 ] * 15.5, out[ 1 ] * 15.5 ], facing: out }; } ) );
	Object.assign( parts, benches.parts ); Object.assign( USE, { benchBase: 'basalt', benchSeat: 'leatherGreen' } );
	// A warm lamp over each, from 5 m up and a little behind the sitter, as the alcoves have: without it the
	// benches are black shapes against the glass. Baked with the others (the bake's spots, not in the scene).
	for ( const [ x, z ] of benches.places ) {

		const r = Math.hypot( x, z ), from = new THREE.Vector3( x * ( r - 1.6 ) / r, 5, z * ( r - 1.6 ) / r ), aim = new THREE.Vector3( x, 0.46, z ), d = from.distanceTo( aim );
		const light = new THREE.SpotLight( 0xffd9a0, 1.1 * d * d, 0, Math.atan( 1.9 / d ), 0.7, 2 );
		light.position.copy( from ); light.target.position.copy( aim ); light.updateMatrixWorld(); light.target.updateMatrixWorld();
		lamps.push( light );

	}
	if ( params.has( 'clean' ) ) cleaned( USE );
	for ( const [ name, geometry ] of Object.entries( parts ) ) {

		geometry.computeTangents(); // the matters' relief needs them
		const mesh = new THREE.Mesh( geometry, matterOf( name ) );
		mesh.name = name;
		mesh.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS[ USE[ name ] ].albedo );
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.material.shadowSide = THREE.DoubleSide;
		scene.add( mesh );
		baked.push( mesh );

	}

	// The sculptures (thermes/statues.js). ?nostatues: none.
	if ( ! params.has( 'nostatues' ) ) {

		// A statuary marble made for them: white, a faint grey veining and warm
		// clouds from noise on the world position, a soft polish. The infinitex
		// marble laid on world coordinates came out black and streaked here
		// (its relief wants UVs in metres, which a generated mesh does not have).
		const stone = made.statue = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.2 } );
		{

			const p = positionWorld, cloud = mx_noise_float( p.mul( 1.4 ) ).mul( 0.5 ).add( 0.5 );
			const vein = mx_noise_float( vec3( p.x.mul( 3 ).add( mx_noise_float( p.mul( 2 ) ).mul( 1.5 ) ), p.y.mul( 0.8 ), p.z.mul( 3 ) ) ).abs().oneMinus().pow( 14 );
			stone.colorNode = mix( vec3( 0.86, 0.84, 0.8 ), vec3( 0.78, 0.74, 0.68 ), cloud.mul( 0.6 ) ).mul( vein.mul( 0.35 ).oneMinus() );
			stone.roughnessNode = float( 0.34 ).add( cloud.mul( 0.12 ) );

		}

		stone.shadowSide = THREE.DoubleSide;
		const statues = await createStatues( { material: stone } );
		scene.add( statues.group );
		for ( const m of statues.baked ) { m.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS.marble.albedo ); baked.push( m ); }

	}

	// The paintings and their frames (thermes/paintings.js). ?nopaintings: bare walls.
	if ( ! params.has( 'nopaintings' ) ) {

		const paintings = await createPaintings( { live: params.has( 'livespots' ) } );
		scene.add( paintings.group );
		Object.assign( made, paintings.materials );
		for ( const m of paintings.baked ) { m.material.shadowSide = THREE.DoubleSide; baked.push( m ); }
		// A projector in each alcove too, on its statue: the figure throws its shadow on the back wall.
		const D = Math.PI / 180, on = ( a, y, r ) => new THREE.Vector3( r * Math.sin( a * D ), y, r * Math.cos( a * D ) );
		if ( ! params.has( 'nostatues' ) ) for ( const a of [ ...STATUE_BAYS.nereid, ...STATUE_BAYS.dolphins ] ) paintings.projector( on( a, 8.0, HALL.R + 0.35 ), on( a, 2.3, HALL.R + 1.5 ), 2.2, 2.2, 8.5 );
		lamps.push( ...paintings.lights );
		if ( params.has( 'livespots' ) ) spots.push( ...paintings.lights );
		unbaked.push( ...paintings.reflective );

	}

	// The aquarium's pane: a glowing blue for now, deeper at the bottom.
	const GLOW = new THREE.Color( 0.05, 0.32, 0.6 );
	const glass = new THREE.MeshBasicNodeMaterial();
	glass.colorNode = mix( vec3( 0.01, 0.1, 0.22 ), vec3( 0.1, 0.5, 0.75 ), smoothstep( float( 0.5 ), float( 9 ), positionWorld.y ) ).mul( 0.4 );
	const paneMesh = new THREE.Mesh( pane, glass );
	paneMesh.name = 'pane';
	paneMesh.castShadow = true;
	// The pane is four times the size it first had: its light is brought down to keep the hall warm.
	paneMesh.userData.bakeEmission = GLOW.clone().multiplyScalar( 0.2 );
	// The pane itself is not drawn: the tank is behind it (thermes/tank.js). It
	// stays in the bake, as the emitter of the glow layer.
	paneMesh.visible = false;
	scene.add( paneMesh );
	const tank = params.has( 'notank' ) ? null : await createTank( { scene } );
	if ( ! tank ) paneMesh.visible = true;
	if ( tank && params.has( 'whale' ) ) tank.lap = + params.get( 'whale' );

	const waterMesh = new THREE.Mesh( water, new THREE.MeshStandardNodeMaterial( { color: new THREE.Color( 0.01, 0.03, 0.03 ), roughness: 0.03, transparent: true, opacity: 0.6, depthWrite: false } ) );
	waterMesh.name = 'water';
	scene.add( waterMesh );
	// The fountain's water (thermes/fountain.js): rings spread over the pool from
	// where its streams land, with foam there; a rippled disc in each bowl; the
	// falling threads. ?stillwater: a flat pool, no streams.
	const fountainWater = [];
	if ( ! params.has( 'stillwater' ) ) {

		rippled( waterMesh.material, fountain.rings[ 0 ] );
		for ( const b of fountain.basins ) {

			const disc = new THREE.Mesh( new THREE.CircleGeometry( b.r, 48 ).rotateX( - Math.PI / 2 ), rippled( waterMesh.material.clone(), b.ring ) );
			disc.position.y = b.y;
			disc.name = 'basin water';
			scene.add( disc ); fountainWater.push( disc );

		}


	}

	// The sun, through the oculi.
	// 50 degrees up: the light of the roses, 30 m up, lands across the hall.
	const toSun = new THREE.Vector3( 0.5, 1, 0.66 ).normalize();
	const key = scene.children.find( ( o ) => o.isDirectionalLight && o.castShadow );
	key.color.set( 0xfff0dc );
	key.intensity = 6; // low: a patch of coloured light keeps its colour instead of burning to white
	key.position.copy( toSun ).multiplyScalar( 110 ).add( new THREE.Vector3( 0, 20, 0 ) );
	key.target.position.set( 0, 20, 0 );
	scene.add( key.target );
	key.shadow.mapSize.set( 8192, 8192 );
	Object.assign( key.shadow.camera, { left: - 36, right: 36, top: 36, bottom: - 36, near: 40, far: 190 } );
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.bias = - 0.0004; key.shadow.normalBias = 0.03;

	// Stained glass in the small oculi (thermes/glass.js): the discs, and the
	// colour the sun takes through them, live and in the bake. ?noglass: clear.
	const stained = params.has( 'noglass' ) ? null : createStainedGlass( oculi() );
	if ( stained ) {

		scene.add( stained.discs );
		if ( params.has( 'glass' ) ) stained.glow.value = + params.get( 'glass' ); // the discs' brightness (default 13)
		// The dome is a night sky of aventurine glass, flakes of gold and mica
		// held in its depth (thermes/starglass.js); the stained glass glows on it
		// and each oculus has its ring of gold. ?plaster: the plain dome.
		const domeMesh = baked.find( ( m ) => m.name === 'dome' );
		if ( ! params.has( 'plain' ) && ! params.has( 'plaster' ) ) {

			// ?vault=mosaic: the starry mosaic instead of the aventurine glass.
			const mosaicVault = params.get( 'vault' ) === 'mosaic';
			const own = ( mosaicVault ? createVault : createStarGlass )( { halo: stained.halo( positionWorld ).mul( 0.08 ), rings: stained.rimDistance( positionWorld ), ribs: 16, foot: HALL.wall } );
			own.shadowSide = THREE.DoubleSide;
			domeMesh.material = made.vault = own;
			domeMesh.userData.bakeAlbedo = new THREE.Color().setRGB( ...( mosaicVault ? VAULT_ALBEDO : STARGLASS_ALBEDO ) );

		}

		key.colorNode = uniform( key.color.clone().multiplyScalar( key.intensity ) ).mul( stained.sunlight( positionWorld, vec3( toSun.x, toSun.y, toSun.z ), + ( params.get( 'soft' ) ?? 0.025 ) ) );

	}

	// The beams and the dust hide behind the scene by its depth (thermes/occlusion.js), given once the kit exists.
	const sceneDepth = createSceneDepth();
	// The beams in the steam (thermes/beams.js). ?nobeams: none.
	let beams = null;
	if ( stained && ! params.has( 'nobeams' ) && ! params.has( 'light' ) ) {

		const o = oculi();
		beams = createBeams( { holes: o.holes, open: [ { c: new THREE.Vector3( 0, HALL.crown, 0 ), r: HALL.oculus } ], toSun, sceneDepth, through: ( o, d ) => stained.through( o, d, float( 0.015 ) ) } );
		scene.add( beams.mesh );

	}

	// Dust that glitters in the beams (thermes/dust.js). ?nodust: none.
	const dust = stained && ! params.has( 'nodust' ) && ! params.has( 'light' ) ? createDust( { count: 16000, radius: HALL.R - 0.6, height: 38, toSun, sceneDepth, through: ( o, d ) => stained.through( o, d, float( 0.012 ) ) } ) : null;
	if ( dust ) scene.add( dust.mesh );

	const status = document.createElement( 'div' );
	status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
	document.body.appendChild( status );
	if ( ! shell ) status.style.display = 'none'; // the temple says where the light stands

	let lightBee = null; // set with the bee: lights it from the baked light once the bake is done
	const bake = createVertexBake( renderer, {
		meshes: baked, occluders: [ paneMesh ], maxEdge: 1.0, finalSamples: 160, bounces: 6, tint: stained?.tint ?? null, spots: lamps, frameMs: 30,
		layers: [
			{ name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY },
			// The projectors' light, baked: direct, shadowed, with two bounces. ?livespots lights them live instead.
			...( lamps.length && ! params.has( 'livespots' ) ? [ { name: 'lamps', spots: 1, bounces: 2, finalSamples: 96 } ] : [] ),
			// The tank's light comes through moving water: a slow net of light over the hall.
			{ name: 'glow', emission: 1, modulate: params.has( 'nocaustics' ) ? null : caustic( vec3( positionWorld.x, 0, positionWorld.z.add( positionWorld.y.mul( 0.7 ) ) ).mul( 0.8 ) ).mul( 1.1 ).add( 0.3 ) },
		],
		onDone: ( { seconds, stats } ) => { probeDue = 2; lightBee?.(); status.textContent = `${ stats.stored ? 'light from file' : 'baked in ' + seconds.toFixed( 1 ) + ' s' }, ${ stats.records.toLocaleString() } vertices, ${ stats.sceneTriangles.toLocaleString() } triangles`; },
	} );

	if ( params.has( 'light' ) ) {

		const grey = new THREE.MeshBasicNodeMaterial();
		grey.colorNode = bake.node.mul( 0.5 / Math.PI );
		for ( const m of baked ) m.material = grey;
		key.visible = false;

	} else if ( ! params.has( 'nobake' ) ) {

		for ( const material of Object.values( made ) ) bake.applyTo( material );

	}

	if ( params.has( 'nodir' ) ) bake.directional.value = 0;
	if ( ! params.has( 'nobake' ) || params.has( 'light' ) ) { if ( ! bake.useStored( await storedFile ) ) bake.start(); }

	// Reflections: one cube map of the hall, taken when the baked light is in
	// (thermes/probe.js). Specular only, on every matter and on the pool's water.
	// ?noprobe: none.
	let probeDue = 0;
	const probe = params.has( 'noprobe' ) || params.has( 'light' ) ? null : createProbe( renderer, {
		position: new THREE.Vector3( 0, 5, 0 ), min: new THREE.Vector3( - HALL.R, 0, - HALL.R ), max: new THREE.Vector3( HALL.R, HALL.crown, HALL.R ),
	} );
	if ( probe ) for ( const material of [ ...Object.entries( made ).filter( ( [ k ] ) => ! k.startsWith( 'corridor:' ) ).map( ( e ) => e[ 1 ] ), ...unbaked, waterMesh.material, ...fountainWater.map( ( m ) => m.material ) ] ) probe.applyTo( material );

	// The school of glass fish hung under the dome (thermes/mobile.js). ?nomobile: none.
	const mobile = params.has( 'nomobile' ) ? null : await createMobile( { probe, toSun } );
	if ( mobile ) scene.add( mobile.group );

	// The aquarium's pane: thick acrylic (thermes/pane.js). It needs the probe
	// for its reflections. ?nopane: an open hole, as before.
	if ( tank && ! params.has( 'nopane' ) ) { paneMesh.material = createPane( { probe } ); paneMesh.visible = true; paneMesh.castShadow = false; paneMesh.renderOrder = 2; }

	// The fountain's falls and splash (thermes/fountain.js): after the probe, whose light they take.
	if ( ! params.has( 'stillwater' ) ) {

		const streams = new THREE.Mesh( fountain.streams, streamMaterial( probe ) );
		streams.name = 'streams';
		streams.userData.noFocus = true;
		streams.renderOrder = 3; // after the pool's water, which it is seen against
		scene.add( streams, createSplash( fountain.landings ), createMist( fountain.landings ) );

	}

	const VIEWS = {
		// Coming in from the vestibule: the dark passage, then the hall.
		enter: { pos: [ 0, 1.7, 29.5 ], look: [ 0, 7, 0 ] },
		hall: { pos: [ 0, 1.7, 19 ], look: [ 0, 9, - 8 ] },
		pool: { pos: [ 12.5, 1.7, 6 ], look: [ 0, 0.5, - 1 ] },
		window: { pos: [ 2, 1.7, - 12 ], look: [ - 2, 6, - 22 ] },
		graze: { pos: [ 15.5, 1.7, - 12.5 ], look: [ - 4, 6, - 22 ] },
		glass: { pos: [ 0.6, 1.5, - 20.3 ], look: [ - 0.4, 1.8, - 22 ] },
		dome: { pos: [ 0, 1.2, 14 ], look: [ 0, 40, 0 ] },
		stars: { pos: [ 4, 1.7, 6 ], look: [ 11, 32, - 6 ] },
		beam: { pos: [ 8, 1.5, 8 ], look: [ 2, 6, 1 ] },
		gallery: { pos: [ - 6, 1.7, 10 ], look: [ - 19, 15, - 2 ] },
		alcove: { pos: [ 12, 1.7, 9 ], look: [ 18.5, 2.2, 14.5 ] },
		nereid: { pos: [ 6.5, 1.7, 14 ], look: [ 10.3, 3, 21.1 ] },
		dolphins: { pos: [ 14.5, 1.7, 3.5 ], look: [ 23, 2.5, 4.9 ] },
		mosaic: { pos: [ 6, 1.5, 19.6 ], look: [ 7.2, 1.4, 21.4 ] },
		column: { pos: [ 3.4, 1.5, 17.6 ], look: [ 5.2, 1.6, 19.8 ] },
		floor: { pos: [ 9, 0.6, 14 ], look: [ 10, 0, 15.5 ] },
		ground: { pos: [ 11, 0.5, 16 ], look: [ 0, 1, 3 ] },
		fountain: { pos: [ 7.5, 1.7, 9.6 ], look: [ 0, 1.6, 0 ] },
		water: { pos: [ 4.2, 1.2, 9.6 ], look: [ 1.5, - 0.2, 2 ] },
	};

	let fps = null; // the first-person walk, made once the kit exists
	let gaze = null; // its natural zoom
	let touring = false; // the close-up tour holds the camera: the walk lets go
	function view( name ) {

		const v = VIEWS[ name ] ?? VIEWS.hall;
		if ( fps ) { fps.look( v.pos, v.look ); return; }
		camera.position.set( ...v.pos );
		controls.target.set( ...v.look );
		camera.lookAt( ...v.look );

	}

	view( params.get( 'view' ) ?? 'hall' );

	// The camera kit: walk, collisions, lens, adaptive resolution, GTAO inside
	// the lighting (it dims the baked light, not the sun). One static shadow
	// map instead of the cascades: nothing in the hall moves.
	// The look (src/camera/grade.js). ?nograde: the frame as the lights give it.
	//   bloom       only what is brighter than a white wall glows: the roses, the lamps' lenses, the sun's
	//               patches, the caustic lines on the whale
	//   contrast    a firmer curve round a dark pivot: the hall is a dim place with pools of light
	//   split tone  the shadows lean to the tank's deep blue, the highlights to the lamps' gold
	const GRADE = params.has( 'nograde' ) ? null : { water: 0, bloom: 0.5, bloomRadius: 0.85, airThreshold: 0.85, knee: 0.8, contrast: 1.34, pivot: 0.125, airShadows: 0.16, shadowTint: [ 0.14, 0.4, 0.95 ], highlights: 0.42, highlightTint: [ 1, 0.8, 0.5 ], vibrance: 0.3, vignette: 0.46, vignetteFrom: 0.36, vignetteTo: 1.0, vignetteTint: [ 0.4, 0.52, 0.75 ] };
	const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { ...( params.has( 'orbit' ) ? { maxFocus: FPS_LENS.maxFocus } : FPS_LENS ), walk: params.has( 'orbit' ), maxSpeed: 3, sun: key, shadows: false, gi: false, grade: GRADE, adaptiveOptions: { min: 0.5, downMs: 22, upMs: 14, step: 0.125 }, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
	const { adaptive, lens, post } = kit;
	// The overlays (beams, dust) now know what stands in front of them.
	if ( post?.scenePass ) sceneDepth.set( post.scenePass.renderTarget.depthTexture );

	// Walk it like a first-person game (thermes/fps.js): the mouse looks, WASD
	// or ZQSD walks, the arrows walk and turn, Shift runs. ?orbit: the kit's
	// orbit and walk instead.
	if ( ! params.has( 'orbit' ) ) {

		controls.enabled = false;
		fps = createFps( { camera, controls, dom: input ?? renderer.domElement, keep: ( p ) => { if ( ! extra?.keep( p ) ) { stand( p ); benches.keep( p ); } return p; }, feel: params.has( 'steady' ) || matchMedia( '(prefers-reduced-motion: reduce)' ).matches ? 0 : + ( params.get( 'gait' ) ?? 1 ) } );
		view( params.get( 'view' ) ?? 'hall' );
		// The natural zoom on a statue or a painting the visitor stops to look at (src/camera/gaze.js). ?nozoom: none.
		if ( ! params.has( 'nozoom' ) ) gaze = createGaze( { camera, lens, macro: kit.options.macro, collider: kit.collider, targets: [ ...( params.has( 'nostatues' ) ? [] : statueTargets() ), ...( params.has( 'nopaintings' ) ? [] : paintingTargets() ) ] } );

	}

	// Slow speeds, about 0.1, 0.3 and 0.9 m/s (Shift changes gear):
	// seen from 5 cm behind it, more looks supersonic.
	// A bee to fly (V boards it, V again lands): at its scale the mosaic
	// and the towels are landscapes. It waits in the air just inside the door.
	let vehicle = null, beeAmbient = null;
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
		if ( probe ) for ( const m of beeMaterials ) probe.applyTo( m );
		if ( ! params.has( 'nobake' ) && ! params.has( 'light' ) ) lightBee = async () => {

			const ambient = await createBakedAmbient( bake );
			for ( const m of beeMaterials ) ambient.applyTo( m );
			const at = new THREE.Vector3();
			beeAmbient = { ambient, update: () => ambient.update( bee.group.getWorldPosition( at ) ) };

		};
		if ( bake.state === 'done' ) lightBee?.();
		// Back on foot where the flight ended.
		vehicle.addEventListener( 'vehicleLeft', () => fps?.land() );

	}

	// The warm-up only queues its work: the GPU compiles the shaders after it. The page is ready when the
	// GPU has done that work, not before. Otherwise the first seconds of a visit pay for it.
	function settle() {

		const baked = status.textContent, done = () => { status.textContent = baked; api.ready = true; if ( params.has( 'bench' ) ) setTimeout( () => bench.run(), 1500 ); };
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

	const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
	let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now(), frames = 0;
	renderer.setAnimationLoop( ( stamp ) => {

		// The time between two frames is read from the frames' own time stamps (when the screen shows them), not
		// from the moment this code runs: that moment wanders by a few milliseconds, and whatever moves by
		// speed x time (the walker, the bee, its camera) then moved by uneven steps on evenly shown frames.
		const now = stamp ?? performance.now(), dt = Math.max( 0, now - last ) / 1000;
		if ( ! params.has( 'still' ) ) clock += dt;
		last = now;
		// Two frames after the bake, so the vertices' light is on screen first.
		// Nothing in the hall moves: the sun's shadow map is drawn for the first
		// frames, then kept.
		if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) l.shadow.autoUpdate = false; }
		if ( probeDue > 0 && -- probeDue === 0 ) { if ( stained ) stained.seen.value = 1; probe?.capture( scene, [ waterMesh ] ); if ( stained ) stained.seen.value = stained.SEEN; warmUp( new THREE.Vector3( 0, 5, 0 ) ); for ( const [ from, to ] of extra?.warm ?? [] ) warmUp( from, to ); settle(); }
		live.onFrame?.( dt );
		if ( bake.state === 'baking' && live.bake ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`; }
		if ( ! live.draw ) return; // the temple shows the other room: nothing here moves or is drawn
		// The glow breathes with the water, slowly.
		beams?.update( clock );
		mobile?.update( clock );
		beeAmbient?.update();
		dust?.update( clock );
		// The day layer is lifted above what the bake found: the steam of a bath
		// scatters light that the bake, which only knows surfaces, does not see.
		bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 4.2 );
		bake.layers.glow.gain.value = params.has( 'still' ) ? 1 : 0.85 + 0.15 * Math.sin( clock * 0.7 ) * Math.sin( clock * 0.23 + 1 );
		setTime( clock );
		tank?.update( clock, params.has( 'still' ) ? 0 : dt, camera.position );
		vehicle?.update( dt, clock ); // while flown it moves the camera
		if ( fps ) { fps.enabled = ! vehicle?.active && ! touring && live.walk; fps.update( dt ); }
		if ( gaze ) { gaze.enabled = fps.enabled; gaze.update( dt ); fps.turnScale = gaze.share(); }
		kit.update( dt, { move: ! fps && ! vehicle?.active, dist: vehicle?.active ? () => camera.position.distanceTo( controls.target ) : null } );
		stats.beginFrame();
		renderer.setRenderTarget( null );
		renderer.setMRT( null );
		// While the light bakes the hall is drawn one frame in six: the GPU is left to the bake.
		if ( bake.state !== 'baking' || frames % 6 === 0 ) kit.render();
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
	const api = { live, THREE, fps, gaze, bench, tour, vehicle, probe, tank, renderer, scene, camera, controls, kit, lens, post, bake, view, matters: made, HALL, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) && ! params.has( 'light' ) };
	Object.defineProperty( api, 'beeLight', { get: () => beeAmbient?.ambient ?? null } ); // the bee's baked ambient, for checks
	if ( shell ) window.__ix = api;
	// `ready` turns true once the light is baked and the reflections are taken:
	// tests and the perf tool then measure the finished page, not the bake.
	return api;

}
