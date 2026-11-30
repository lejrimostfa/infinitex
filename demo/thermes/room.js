// The baths as scene content (docs/thermes.md): the round hall under its dome, the pool and its
// fountain, the curved window of the aquarium with the whale, the statues, the paintings, the
// stained glass, the beams and the dust, the glass fish of the mobile. Its light and its look.
// No renderer of its own, no page, no walk, no loop: a page (thermes.js, temple.js) or a game puts
// `group` in its scene, applies `look`, and calls frame() once a frame.
//
// Light: the sun live through the oculi (one shadow map), the sky and every bounce baked into the
// vertices (src/bake), the window's glow baked as its own layer and pulsed live. No environment map:
// it would add unshadowed light on top of the bake.
//
// buildBathsRoom( { renderer, params, extra, stored, prepare, origin } )
//   renderer  the WebGPU renderer that bakes the light and takes the reflections
//   params    the flags, a URLSearchParams (none for a game): ?nobake ?light ?noprobe ?plain ?clean ?nostatues
//             ?nopaintings ?livespots ?notank ?nopane ?stillwater ?noglass ?plaster ?vault=mosaic ?nobeams ?nodust
//             ?nocaustics ?nodir ?noao ?nopave ?livebake ?still ?fill= ?glass= ?soft= ?whale= (thermes.js says what each does)
//   extra     more of the building, lit as the room is: { parts, use, lamps, lenses, doors, keep, warm } (temple/corridor.js)
//   stored    this room's light baked once: a URL, or a fetched file (src/bake/stored.js). ?livebake ignores it
//   prepare   ( mesh, { name, kind } ) for each mesh, before the bake's light and the probe are given (temple/roomkit.js)
//   origin    where the room stands in the world (Vector3, default 0). Built at 0, then its group is moved there
// Returns the room: see the end of this file. Event bus: none; `onLit` is called once the light is in.

import * as THREE from 'three/webgpu';
import { max, mix, positionWorldDirection, vec3 } from 'three/tsl';
import { createMaterial } from '../../src/index.js';
import { setTime } from '../../src/core/clock.js';
import { createVertexBake } from '../../src/bake/vertexbake.js';
import { fetchBake } from '../../src/bake/stored.js';
import { createDressing, roomFrame } from '../temple/roomkit.js';
import { createBenches } from '../temple/bench.js';
import { buildBaths, HALL } from './building.js';
import { caustic, createTank } from './tank.js';
import { createProbe } from './probe.js';
import { PRESETS, cleaned } from './matters.js';
import { createSceneDepth } from './occlusion.js';
import { stand } from './fps.js';
import { pave } from './pave.js';
import { statueTargets } from './statues.js';
import { paintingTargets } from './paintings.js';
import { BATHS_GRADE, BATHS_VIEWS, addDecor, addSun } from './roomparts.js';

export async function buildBathsRoom( { renderer, params = new URLSearchParams(), extra = null, stored = null, prepare = null, origin = null } = {} ) {

	const storedFile = stored && ! params.has( 'livebake' ) ? ( typeof stored === 'string' ? fetchBake( stored ) : stored ) : null;
	const F = roomFrame( origin ), dressing = createDressing( prepare );
	const group = new THREE.Group();
	group.name = 'baths';
	// The caller's switches: bake false holds the bake, draw false skips what moves (the room is not shown),
	// onFrame( dt ) runs each frame after the probe and before the bake's step (the temple's hand-over).
	const live = { bake: true, draw: true, onFrame: null };

	// The sky seen through the oculi. Kept low: seen in the pool's mirror through the central oculus, a
	// brighter sky was a blank white disc on the water.
	const SKY = new THREE.Color( 0.42, 0.62, 1.0 );
	const backgroundNode = mix( vec3( 0.75, 0.85, 1.0 ), vec3( SKY.r, SKY.g, SKY.b ), max( positionWorldDirection.y, 0 ).pow( 0.5 ) ).mul( 0.5 );
	// The sun: the stage's shadow casting light as the page had it (src/camera/stage.js, demo/scene.js).
	const key = new THREE.DirectionalLight( 0xfff1e0, 2.2 );
	key.castShadow = true;
	group.add( key );

	// The matters (infinitex presets; ?plain: flat colours, to compare and to measure). `albedo` is the
	// mean colour the bake bounces. Marble carries the building, basalt the columns; gold only on the
	// capitals and the dome's ribs.
	const USE = { floor: 'cream', dado: 'mosaic', wall: 'plaster', upper: 'plaster', dome: 'plaster', pool: 'verde', curb: 'marble', columns: 'basalt', bases: 'marble', capitals: 'gold', architrave: 'marble', cornice: 'marble', galleryFloor: 'marble', balustrade: 'marble', colonnettes: 'basalt', galleryBeam: 'marble', piers: 'basalt', pierTrim: 'marble', skirting: 'basaltSalty', windowSill: 'marble', glazing: 'bronze', benches: 'marble', towels: 'terry', urns: 'bronze', plinths: 'marble', fountain: 'bronze' };
	const made = {};
	const matterOf = ( part ) => {

		// The corridor's matters are its own: the hall's paving and the hall's reflections are not for it.
		const kind = USE[ part ], p = PRESETS[ kind ], key = part.startsWith( 'corridor' ) ? 'corridor:' + kind : kind;
		if ( params.has( 'plain' ) ) return made[ key ] ??= new THREE.MeshStandardNodeMaterial( { color: new THREE.Color().setRGB( ...p.albedo ), roughness: 0.6 } );
		if ( made[ key ] ) return made[ key ];
		const m = p.make ? p.make() : createMaterial( p.preset ).material;
		if ( key === 'cream' && ! params.has( 'nopave' ) ) pave( m, F.position, { openVestibule: !! extra } );
		if ( params.has( 'noao' ) ) m.aoNode = null;
		return made[ key ] = m;

	};

	const { parts, pane, water, fountain } = buildBaths( { openVestibule: !! extra } );
	const spots = [], lamps = [], unbaked = [], baked = []; // the projectors, what takes reflections but no baked light (thermes/paintings.js)
	if ( extra ) { Object.assign( parts, extra.parts ); Object.assign( USE, extra.use ); lamps.push( ...extra.lamps ); group.add( dressing.kind( extra.lenses, 'corridor' ), dressing.kind( extra.doors.group, 'corridor' ) ); }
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
		group.add( mesh );
		baked.push( mesh );

	}

	// The statues, the paintings, the pane, the tank, the pool's water and the fountain's bowls (thermes/roomparts.js).
	const decor = await addDecor( { group, params, F, dressing, made, baked, lamps, spots, unbaked, pane, water, fountain } );
	const { paneMesh, tank, waterMesh, fountainWater } = decor;
	// The sun, the stained glass, the dome, the beams and the dust (thermes/roomparts.js).
	const sceneDepth = createSceneDepth(); // given the scene's depth by the page once its post exists (thermes/occlusion.js)
	const toSun = new THREE.Vector3( 0.5, 1, 0.66 ).normalize();
	const { stained, beams, dust } = addSun( { group, params, F, dressing, key, toSun, sceneDepth, made, baked } );

	let probeDue = 0, captureDue = false, status = ''; // captureDue: the probe's pipelines are ready (probe.prepare)
	const bake = createVertexBake( renderer, {
		meshes: baked, occluders: [ paneMesh ], maxEdge: 1.0, finalSamples: 160, bounces: 6, tint: stained?.tint ?? null, spots: lamps, frameMs: 30,
		layers: [
			{ name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY },
			// The projectors' light, baked: direct, shadowed, with two bounces. ?livespots lights them live instead.
			...( lamps.length && ! params.has( 'livespots' ) ? [ { name: 'lamps', spots: 1, bounces: 2, finalSamples: 96 } ] : [] ),
			// The tank's light comes through moving water: a slow net of light over the hall.
			{ name: 'glow', emission: 1, modulate: params.has( 'nocaustics' ) ? null : caustic( vec3( F.position.x, 0, F.position.z.add( F.position.y.mul( 0.7 ) ) ).mul( 0.8 ) ).mul( 1.1 ).add( 0.3 ) },
		],
		onDone: ( { seconds, stats } ) => { probeDue = 2; status = `${ stats.stored ? 'light from file' : 'baked in ' + seconds.toFixed( 1 ) + ' s' }, ${ stats.records.toLocaleString() } vertices, ${ stats.sceneTriangles.toLocaleString() } triangles`; room.onBaked?.(); },
	} );

	if ( params.has( 'light' ) ) {

		const grey = new THREE.MeshBasicNodeMaterial();
		grey.colorNode = bake.node.mul( 0.5 / Math.PI );
		for ( const m of baked ) m.material = grey;
		key.visible = false;

	} else if ( ! params.has( 'nobake' ) ) for ( const [ key, material ] of Object.entries( made ) ) {

		dressing.want( material, ( m ) => bake.applyTo( m ) );
		// The corridor's metals (its bronze bowls) get no probe: the bake is their reflection, or they are black.
		if ( key.startsWith( 'corridor:' ) && PRESETS[ key.slice( 9 ) ]?.preset?.family === 'metal' ) dressing.want( material, ( m ) => bake.reflectTo( m ) );

	}

	if ( params.has( 'nodir' ) ) bake.directional.value = 0;
	const baking = ! params.has( 'nobake' ) || params.has( 'light' );
	if ( baking ) { if ( ! bake.useStored( await storedFile ) ) bake.start(); }

	// Reflections: one cube map of the hall, taken when the baked light is in (thermes/probe.js).
	// Specular only, on every matter and on the pool's water. ?noprobe: none. Its box is in the world.
	const probe = params.has( 'noprobe' ) || params.has( 'light' ) ? null : createProbe( renderer, {
		position: F.point( new THREE.Vector3( 0, 5, 0 ) ), min: F.point( new THREE.Vector3( - HALL.R, 0, - HALL.R ) ), max: F.point( new THREE.Vector3( HALL.R, HALL.crown, HALL.R ) ),
	} );
	if ( probe ) for ( const material of [ ...Object.entries( made ).filter( ( [ k ] ) => ! k.startsWith( 'corridor:' ) ).map( ( e ) => e[ 1 ] ), ...unbaked, waterMesh.material, ...fountainWater.map( ( m ) => m.material ) ] ) dressing.want( material, ( m ) => probe.applyTo( m ) );
	// What needs the probe: the glass fish, the pane, the fountain's falls (thermes/roomparts.js).
	const { mobile } = await decor.afterProbe( probe, toSun );
	dressing.dress( group );

	const views = Object.fromEntries( Object.entries( BATHS_VIEWS ).map( ( [ k, v ] ) => [ k, { pos: F.point( new THREE.Vector3( ...v.pos ) ).toArray(), look: F.point( new THREE.Vector3( ...v.look ) ).toArray() } ] ) );
	// What the walk's natural zoom settles on (src/camera/gaze.js), in the world.
	const targets = [ ...( params.has( 'nostatues' ) ? [] : statueTargets() ), ...( params.has( 'nopaintings' ) ? [] : paintingTargets() ) ].map( ( t ) => ( { ...t, center: F.point( t.center ) } ) );
	const warm = [ [ F.point( new THREE.Vector3( 0, 5, 0 ) ), null ], ...( extra?.warm ?? [] ).map( ( [ a, b ] ) => [ F.point( a ), b ? F.point( b ) : null ] ) ];
	group.position.copy( F.origin );

	let frames = 0, whenLit = null;
	const lit = new Promise( ( done ) => { whenLit = done; } );
	const eye = new THREE.Vector3(), rootOf = ( o ) => { while ( o.parent ) o = o.parent; return o; };
	const room = {
		targets, group, key, toSun, bake, probe, tank, stained, mobile, beams, dust, benches, sceneDepth, made, baked, views, warm, live, HALL, space: F,
		water: waterMesh, pane: paneMesh,
		look: { exposure: 2.6, fov: 62, far: 320, backgroundNode, fog: null, grade: params.has( 'nograde' ) ? null : { ...BATHS_GRADE } },
		// Where a body can stand (thermes/fps.js stand, the benches, the corridor): moves a world point in place.
		keep: F.keep( ( p ) => { if ( ! extra?.keep( p ) ) { stand( p ); benches.keep( p ); } return p; } ),
		// The floor is level: 0 in the room's frame (a walk's floorAt, as the gallery's). place( pos ): nothing to set.
		floorAt: F.floor( () => 0 ), place: () => {},
		// What the light says once it is in: 'light from file, ...' or 'baked in ... s, ...'.
		get status() { return status; },
		// True once the light is baked and the reflections taken (at once with ?nobake). `whenLit` resolves then.
		lit: ! baking, whenLit: baking ? lit : Promise.resolve(), onLit: null,
		// Called once the bake is done (stored or live), two frames before the probe: the page lights its bee then.
		onBaked: null,
		get frames() { return frames; },
		// Once a frame, before the walk and the render. camera: the one drawn (the whale wakes when it comes to the
		// glass). scene: what the probe draws (default: the scene the group is in).
		frame( clock, dt, camera = null, scene = null ) {

			// Two frames after the bake, so the vertices' light is on screen first. Nothing in the hall moves:
			// the sun's shadow map is drawn for the first frames, then kept.
			if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) l.shadow.autoUpdate = false; }
			// The probe compiles in the background first (thermes/probe.js prepare), then captures in a frame of its own.
			if ( probeDue > 0 && -- probeDue === 0 ) {

				const ready = () => { captureDue = true; };
				if ( probe ) Promise.resolve().then( () => probe.prepare( scene ?? rootOf( group ), [ waterMesh ] ) ).catch( ( e ) => console.warn( 'thermes: the probe compile failed, the capture builds it', e ) ).then( ready );
				else ready();

			}
			if ( captureDue ) {

				captureDue = false;
				// The probe sees the roses at their full glow: the gold and the pool mirror it.
				if ( stained ) stained.seen.value = 1;
				probe?.capture( scene ?? rootOf( group ), [ waterMesh ] );
				if ( stained ) stained.seen.value = stained.SEEN;
				room.lit = true; room.onLit?.(); whenLit();

			}
			live.onFrame?.( dt );
			if ( bake.state === 'baking' && live.bake ) bake.step();
			if ( ! live.draw ) return false; // the temple shows the other room: nothing here moves
			beams?.update( clock );
			mobile?.update( clock );
			dust?.update( clock );
			// The day layer is lifted above what the bake found: the steam of a bath scatters light that the
			// bake, which only knows surfaces, does not see. The glow breathes with the water, slowly.
			bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 4.2 );
			bake.layers.glow.gain.value = params.has( 'still' ) ? 1 : 0.85 + 0.15 * Math.sin( clock * 0.7 ) * Math.sin( clock * 0.23 + 1 );
			setTime( clock );
			tank?.update( clock, params.has( 'still' ) ? 0 : dt, camera ? eye.copy( camera.position ).sub( F.origin ) : null );
			return true;

		},
	};
	return room;

}
