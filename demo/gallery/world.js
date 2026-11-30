// The gallery of the cascade as scene content: the temple's second room (gallery/room.js builds its
// geometry). Coloured marbles under a sandstone pyramid, a flooded floor, five stained glass windows,
// one giant marble sculpture hung upside down from the ceiling. Its light and its look.
// No renderer of its own, no page, no walk, no loop: a page (gallery.js, temple.js) or a game puts
// `group` in its scene, applies `look`, and calls frame() once a frame.
//
// Light: a low sun through the west windows, coloured by their glass, six weak projectors standing in
// the water that rake the sculpture from below, four high in the corners, and the vertex bake for
// everything that bounces (gallery/lights.js).
//
// buildGalleryRoom( { renderer, params, extra, stored, prepare, origin } ): as buildBathsRoom (thermes/room.js).
//   params   ?nobake ?noprobe ?nosculpture ?fullsculpture ?livespots ?livebake ?matters=grey ?clean ?fill= ?glow=
// Returns the room: see the end of this file. Event bus: none; `onLit` is called once the light is in.

import * as THREE from 'three/webgpu';
import { lights, max, mix, mx_noise_float, positionWorldDirection, uniform, vec2, vec3, cameraViewMatrix } from 'three/tsl';
import { createMaterial } from '../../src/index.js';
import { setTime } from '../../src/core/clock.js';
import { createVertexBake } from '../../src/bake/vertexbake.js';
import { fetchBake } from '../../src/bake/stored.js';
import { createDressing, roomFrame } from '../temple/roomkit.js';
import { PRESETS, cleaned } from '../thermes/matters.js';
import { createBenches } from '../temple/bench.js';
import { createShowcase } from '../temple/showcase.js';
import { createProbe } from '../thermes/probe.js';
import { buildGallery, RAMP, ROOM } from './room.js';
import { addSculpture, sculptureSky } from './sculpture.js';
import { addGlass, addProjectors, addSun } from './lights.js';
import { createGalleryWalk } from './walk.js';

// Every file of demo/assets/gallery, resolved by Vite (dev and build).
const FILES = import.meta.glob( '../assets/gallery/*.{glb,jpg}', { query: '?url', import: 'default', eager: true } );
const asset = ( name ) => FILES[ '../assets/gallery/' + name ];

export const GALLERY_VIEWS = {
	door: { pos: [ 0, 1.7, 17 ], look: [ 0, 8, 0 ] },
	steps: { pos: [ 0, 1.7, 11.6 ], look: [ 0, 14, 0 ] },
	under: { pos: [ 0.8, 1.1, 1.4 ], look: [ 0, 30, 0 ] },
	glass: { pos: [ 7, 1.7, 9 ], look: [ - 13, 6.5, 0 ] },
	side: { pos: [ - 9.5, 1.7, 10.5 ], look: [ 2, 14, - 2 ] },
	ramp: { pos: [ RAMP[ 11 ][ 0 ] + 0.3, 21.4, - 2 ], look: [ 0, 21, 0 ] },
	top: { pos: [ RAMP[ 14 ][ 0 ], RAMP[ 14 ][ 1 ] + 1.7, RAMP[ 14 ][ 2 ] ], look: [ 0, 28, 0 ] },
	cabinet: { pos: [ - 9.4, 1.55, 3.1 ], look: [ - 11.2, 1.0, 0.2 ] }, // the minerals under the stained glass
};
// The look (src/camera/grade.js). The page passes it to its kit; ?nograde: none.
//   bloom       the stained glass and the slot of sky round the top glow, as glass does against a dim hall
//   contrast    a firm curve: white marble under raking light must keep its shadows
//   split tone  cool violet in the shadows (the glass's blue fills them), warm in the lit stone
export const GALLERY_GRADE = Object.freeze( { water: 0, bloom: 0.28, bloomRadius: 0.8, airThreshold: 1.6, knee: 0.6, cap: 5, contrast: 1.36, pivot: 0.17, airShadows: 0.18, shadowTint: [ 0.32, 0.4, 0.95 ], highlights: 0.34, highlightTint: [ 1, 0.86, 0.62 ], vibrance: 0.1, vignette: 0.42, vignetteFrom: 0.36, vignetteTo: 1.0, vignetteTint: [ 0.5, 0.55, 0.78 ] } );

export async function buildGalleryRoom( { renderer, params = new URLSearchParams(), extra = null, stored = null, prepare = null, origin = null } = {} ) {

	const storedFile = stored && ! params.has( 'livebake' ) ? ( typeof stored === 'string' ? fetchBake( stored ) : stored ) : null;
	const F = roomFrame( origin ), dressing = createDressing( prepare );
	const group = new THREE.Group();
	group.name = 'gallery';
	// The caller's switches, as the baths' (thermes/room.js): bake, draw, onFrame( dt ).
	const live = { bake: true, draw: true, onFrame: null };
	// A little haze: the top of the sculpture, 40 m up, stands back.
	const fog = new THREE.FogExp2( new THREE.Color( 0.09, 0.1, 0.13 ), 0.013 );
	const SKY = new THREE.Color( 0.42, 0.62, 1.0 );
	const backgroundNode = mix( vec3( 0.8, 0.86, 1.0 ), vec3( SKY.r, SKY.g, SKY.b ), max( positionWorldDirection.y, 0 ).pow( 0.5 ) ).mul( 0.6 );
	// The sun: the stage's shadow casting light as the page had it (src/camera/stage.js, demo/scene.js).
	const key = new THREE.DirectionalLight( 0xfff1e0, 2.2 );
	key.castShadow = true;
	group.add( key );

	const loader = new THREE.TextureLoader();
	const image = async ( name ) => { const t = await loader.loadAsync( asset( name ) ); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
	const [ glassBay, glassApse ] = await Promise.all( [ image( 'glass_bay.jpg' ), image( 'glass_apse.jpg' ) ] );

	// The matters. Everything here is two sided: the mouldings turn every way.
	// Palace marbles: cream walls over a dado of green serpentine, porphyry pilasters, green
	// columns in the corners, a mosaic frieze level with the gilded capitals, and above it
	// everything in one matt blond sandstone: the cove, the pyramid, the ramp and its beams.
	// The openings keep their frames of white marble. Bronze for the handrail.
	const USE = { floor: 'creamSlabs', steps: 'marble', basin: 'basalt', walls: 'cream', pyramid: 'sandstoneRain', hanger: 'basalt', ramp: 'sandstone', handrail: 'bronze', finials: 'gold', skirting: 'serpentine', cove: 'sandstone', pilasters: 'porphyry', capitals: 'gold', frames: 'marble', linings: 'basalt', beams: 'sandstone', columns: 'serpentinePrints', drums: 'basaltLimy', corridor: 'basalt', frieze: 'mosaic' };
	// ?matters=grey   the room as it was first built: grey marble on nearly every surface, basalt for the rest.
	const LOOKS = { grey: { walls: 'marble', pyramid: 'marble', ramp: 'marble', handrail: 'basalt', skirting: 'basalt', cove: 'marble', pilasters: 'marble', beams: 'marble', columns: 'basalt', drums: 'basalt', frieze: 'marble' } };
	Object.assign( USE, LOOKS[ params.get( 'matters' ) ] ?? {} );
	const made = {};
	// `slot`: the corridor's matters are its own instances, without the room's reflections.
	const matterOf = ( key, slot = key ) => made[ slot ] ??= ( () => { const m = PRESETS[ key ].make ? PRESETS[ key ].make() : createMaterial( PRESETS[ key ].preset ).material; m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; return m; } )();

	const { parts, water, glass } = buildGallery( { openCorridor: !! extra } );
	// With the temple's corridor the room's own passage is walked through: the corridor's plaster goes on to the room, not a dark throat.
	if ( extra ) { Object.assign( parts, extra.parts ); Object.assign( USE, extra.use, { corridor: 'travertineDamp' } ); group.add( dressing.kind( extra.lenses, 'corridor' ), dressing.kind( extra.doors.group, 'corridor' ) ); }
	// Two benches on the door's side, either side of it: they face the great window across the water (temple/bench.js).
	const benches = createBenches( [ - 5.5, 5.5 ].map( ( x ) => ( { at: [ x, 11.5 ], facing: [ 0, - 1 ] } ) ) );
	Object.assign( parts, benches.parts ); Object.assign( USE, { benchBase: 'basalt', benchSeat: 'leatherCognac' } );
	// A cabinet of minerals under the stained glass (temple/showcase.js).
	const showcase = createShowcase();
	Object.assign( parts, showcase.parts ); Object.assign( USE, showcase.use );
	if ( params.has( 'clean' ) ) cleaned( USE );
	const baked = [];
	for ( const [ name, geometry ] of Object.entries( parts ) ) {

		geometry.computeTangents();
		const mesh = new THREE.Mesh( geometry, matterOf( USE[ name ], name.startsWith( 'corridor' ) ? 'corridor:' + USE[ name ] : USE[ name ] ) );
		mesh.name = name;
		mesh.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS[ USE[ name ] ].albedo );
		mesh.castShadow = mesh.receiveShadow = true;
		group.add( mesh ); baked.push( mesh );

	}

	// The sculpture (gallery/sculpture.js). ?nosculpture: none. Its meshes are added after the parts.
	const before = group.children.length;
	const sculptureStone = params.has( 'nosculpture' ) ? null : await addSculpture( { group, params, position: F.position, asset } );
	for ( const o of group.children.slice( before ) ) dressing.kind( o, 'sculpture' );
	if ( sculptureStone ) dressing.want( sculptureStone, sculptureSky );

	// The glass and the sun (gallery/lights.js).
	const { glassMeshes, lanternGlass } = addGlass( { group, glass, glassBay, glassApse } );
	for ( const m of [ ...glassMeshes, lanternGlass ] ) dressing.kind( m, 'glass' );
	const { toSun, tint } = addSun( { group, key, glassBay, position: F.position } );

	// The water: a dark mirror, barely moving.
	const clockU = uniform( 0 );
	const waterMaterial = new THREE.MeshStandardNodeMaterial( { color: new THREE.Color( 0.012, 0.02, 0.022 ), roughness: 0.02, transparent: true, opacity: 0.78, depthWrite: false } );
	{

		const w = ( s, k ) => mx_noise_float( vec3( F.position.x.mul( s ), F.position.z.mul( s ), clockU.mul( k ) ) );
		const tilt = vec2( w( 0.7, 0.25 ).add( w( 2.3, 0.5 ).mul( 0.4 ) ), w( 0.7, 0.21 ).add( w( 2.1, 0.45 ).mul( 0.4 ) ).mul( - 1 ) ).mul( 0.012 );
		waterMaterial.normalNode = vec3( tilt.x, 1, tilt.y ).normalize().transformDirection( cameraViewMatrix );

	}
	const waterMesh = new THREE.Mesh( water, waterMaterial );
	waterMesh.name = 'water'; waterMesh.receiveShadow = true;
	group.add( dressing.kind( waterMesh, 'water' ) );

	// The projectors (gallery/lights.js).
	const before2 = group.children.length;
	const { spots, housing, posts } = addProjectors( { group } );
	for ( const o of group.children.slice( before2 ) ) dressing.kind( o, 'projector' );

	let probeDue = 0, captureDue = false, status = ''; // captureDue: the probe's pipelines are ready (probe.prepare)
	const bake = createVertexBake( renderer, {
		meshes: baked, occluders: [ glassMeshes[ glassMeshes.length - 1 ], lanternGlass ], maxEdge: 1.0, finalSamples: 128, bounces: 5, tint, spots: extra ? [ ...spots, ...extra.lamps ] : spots, frameMs: 30,
		layers: [ { name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY }, { name: 'glow', emission: 1 },
			// The projectors on the hall itself are baked: live, ten of them cost 40 ms a frame at 1080p.
			...( params.has( 'livespots' ) ? [] : [ { name: 'lamps', spots: 1, bounces: 2, finalSamples: 96 } ] ) ],
		onDone: ( { seconds, stats } ) => { probeDue = 2; status = `${ stats.stored ? 'light from file' : 'baked in ' + seconds.toFixed( 1 ) + ' s' }, ${ stats.records.toLocaleString() } vertices`; },
	} );
	const baking = ! params.has( 'nobake' );
	if ( baking ) {

		for ( const [ key, m ] of Object.entries( made ) ) {

			dressing.want( m, ( x ) => bake.applyTo( x ) );
			// The corridor's metals (its bronze bowls) get no probe: the bake is their reflection, or they are black.
			if ( key.startsWith( 'corridor:' ) && PRESETS[ key.slice( 9 ) ]?.preset?.family === 'metal' ) dressing.want( m, ( x ) => bake.reflectTo( x ) );

		}
		if ( ! bake.useStored( await storedFile ) ) bake.start();

	}
	// Reflections (thermes/probe.js). Its box is in the world.
	const { X, Z, H, basin } = ROOM;
	const probe = params.has( 'noprobe' ) ? null : createProbe( renderer, { position: F.point( new THREE.Vector3( 0, 2.2, 6 ) ), min: F.point( new THREE.Vector3( - X, - basin.depth, - Z ) ), max: F.point( new THREE.Vector3( X, H + 6, Z ) ) } );
	if ( probe ) for ( const m of [ ...Object.entries( made ).filter( ( [ k ] ) => ! k.startsWith( 'corridor:' ) ).map( ( e ) => e[ 1 ] ), waterMaterial, housing, ...( sculptureStone ? [ sculptureStone ] : [] ) ] ) dressing.want( m, ( x ) => probe.applyTo( x ) );
	// Live, the projectors light the sculpture only (it is not baked). Everything else takes the sun alone.
	if ( ! params.has( 'livespots' ) ) for ( const m of [ ...Object.values( made ), waterMaterial ] ) dressing.want( m, ( x ) => { x.lightsNode = lights( [ key ] ); } );
	dressing.dress( group );

	// The walk's rules (gallery/walk.js), in the room's frame; the room gives them for world points.
	const walk = createGalleryWalk( { extra, showcase, benches, posts } );
	const views = Object.fromEntries( Object.entries( GALLERY_VIEWS ).map( ( [ k, v ] ) => [ k, { pos: F.point( new THREE.Vector3( ...v.pos ) ).toArray(), look: F.point( new THREE.Vector3( ...v.look ) ).toArray() } ] ) );
	const warm = [ [ F.point( new THREE.Vector3( 2, 6, 3 ) ), null ], [ F.point( new THREE.Vector3( - 9, 22, 0 ) ), null ], ...( extra?.warm ?? [] ).map( ( [ a, b ] ) => [ F.point( a ), b ? F.point( b ) : null ] ) ];
	group.position.copy( F.origin );

	let frames = 0, whenLit = null;
	const lit = new Promise( ( done ) => { whenLit = done; } );
	const rootOf = ( o ) => { while ( o.parent ) o = o.parent; return o; };
	const room = {
		targets: showcase.targets.map( ( t ) => ( { ...t, center: F.point( t.center ) } ) ),
		group, key, toSun, bake, probe, benches, showcase, made, baked, views, warm, live, ROOM, space: F,
		water: waterMesh, sculpture: sculptureStone,
		look: { exposure: 2.2, fov: 50, far: 200, backgroundNode, fog, grade: params.has( 'nograde' ) ? null : { ...GALLERY_GRADE } },
		// Where a body can stand, for a first-person walk (thermes/fps.js keep and floorAt), in world points.
		keep: F.keep( walk.keep ), floorAt: F.floor( walk.floorAt ),
		place: ( pos ) => walk.place( [ pos[ 0 ] - F.origin.x, pos[ 1 ] - F.origin.y, pos[ 2 ] - F.origin.z ] ),
		get status() { return status; },
		lit: ! baking, whenLit: baking ? lit : Promise.resolve(), onLit: null,
		get frames() { return frames; },
		// Once a frame, before the walk and the render (as the baths'). scene: what the probe draws.
		frame( clock, dt, camera = null, scene = null ) {

			// Nothing here moves: the shadow maps are drawn for the first frames, then kept.
			if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) if ( l.castShadow ) l.shadow.autoUpdate = false; }
			// The probe compiles in the background first (thermes/probe.js prepare), then captures in a frame of its own.
			if ( probeDue > 0 && -- probeDue === 0 ) {

				const ready = () => { captureDue = true; };
				if ( probe ) Promise.resolve().then( () => probe.prepare( scene ?? rootOf( group ), [ waterMesh ] ) ).catch( ( e ) => console.warn( 'gallery: the probe compile failed, the capture builds it', e ) ).then( ready );
				else ready();

			}
			if ( captureDue ) { captureDue = false; probe?.capture( scene ?? rootOf( group ), [ waterMesh ] ); room.lit = true; room.onLit?.(); whenLit(); }
			live.onFrame?.( dt );
			if ( bake.state === 'baking' && live.bake ) bake.step();
			if ( ! live.draw ) return false; // the temple shows the other room: nothing here moves
			bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 4.5 );
			bake.layers.glow.gain.value = + ( params.get( 'glow' ) ?? 1 ); // the lantern and the north window
			clockU.value = clock;
			setTime( clock );
			return true;

		},
	};
	return room;

}
