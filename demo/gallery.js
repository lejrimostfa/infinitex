// The gallery of the cascade: the temple's second room (demo/gallery/room.js).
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
// window.__ix: renderer, scene, camera, controls, kit, bake, fps, view( name ), setTime( t ), ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { float, floor, lights, max, mix, mx_noise_float, normalWorld, positionWorld, positionWorldDirection, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import './nav.js';
import { createMaterial } from '../src/index.js';
import { setTime } from '../src/core/clock.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createVertexBake } from '../src/bake/vertexbake.js';
import { fetchBake } from '../src/bake/stored.js';
import { PRESETS, cleaned } from './thermes/matters.js';
import { createBenches } from './temple/bench.js';
import { createShowcase } from './temple/showcase.js';
import { createGaze } from '../src/camera/gaze.js';
import { createProbe } from './thermes/probe.js';
import { createFps, FPS_LENS } from './thermes/fps.js';
import { lighter } from './thermes/lighter.js';
import { addBench, aim, along as pathAt, closeUp } from './bench.js';
import { APSE, basinK, BAYS, buildGallery, floorAt, halfAt, RAMP, RAMP_POSTS, RAMP_WIDTH, ROOM } from './gallery/room.js';

// Builds the gallery and starts its loop. The page calls it bare; the temple (temple.js) builds both rooms.
//   params   the flags, as a URLSearchParams (default: the page's own)
//   input    the element that takes the mouse for the walk (default: this room's canvas)
//   shell    false when another script owns the page: window.__ix is left alone
//   extra    more of the building, lit and walked as the room is: { parts, use, lamps, lenses, doors, keep } (temple/corridor.js)
//   hold     the returned `live`: { walk, draw, bake } false to stop the walk, the picture or the bake; onFrame( dt ) each frame
// Returns what window.__ix holds.
export async function createGallery( { params = new URLSearchParams( location.search ), input = null, shell = true, extra = null, stored = null } = {} ) {

	// stored: the URL of this room's light baked once (src/bake/stored.js). It is fetched now and used if it
	// is this scene's; otherwise, or with ?livebake, the light is baked here as before.
	const storedFile = stored && ! params.has( 'livebake' ) ? fetchBake( stored ) : null;

	const live = { walk: true, draw: true, bake: true, onFrame: null };
	let touring = false; // a benchmark or a tour poses the camera: the walker stands by

	const ctx = await createStage( { forceWebGL: false } );
	ctx.renderer.toneMappingExposure = 2.2; // lower than the baths': white marble under projectors
	const { renderer, scene, camera, controls } = ctx;
	ctx.floor.visible = false;
	document.getElementById( 'panel' ).style.display = 'none';
	camera.far = 200; camera.fov = 50; camera.updateProjectionMatrix(); // a longer lens than the baths': what is far keeps its size
	// A little haze: the top of the sculpture, 40 m up, stands back.
	scene.fog = new THREE.FogExp2( new THREE.Color( 0.09, 0.1, 0.13 ), 0.013 );
	scene.environment = null;
	for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight && ! o.castShadow ) scene.remove( o );
	const SKY = new THREE.Color( 0.42, 0.62, 1.0 );
	scene.background = null;
	scene.backgroundNode = mix( vec3( 0.8, 0.86, 1.0 ), vec3( SKY.r, SKY.g, SKY.b ), max( positionWorldDirection.y, 0 ).pow( 0.5 ) ).mul( 0.6 );

	const { X, Z, H, basin } = ROOM;
	// Every file of demo/assets/gallery, resolved by Vite (dev and build).
	const FILES = import.meta.glob( './assets/gallery/*.{glb,jpg}', { query: '?url', import: 'default', eager: true } );
	const asset = ( name ) => FILES[ './assets/gallery/' + name ];
	const loader = new THREE.TextureLoader();
	const image = async ( name ) => { const t = await loader.loadAsync( asset( name ) ); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
	const [ glassBay, glassApse ] = await Promise.all( [ image( 'glass_bay.jpg' ), image( 'glass_apse.jpg' ) ] );
	// Where the window sits inside its image: [ u0, v0, width, height ] (the rest is black).
	const BAY_UV = [ 137 / 1024, 7 / 1536, 749 / 1024, 1518 / 1536 ], APSE_UV = [ 8 / 1024, 8 / 1536, 1005 / 1024, 1515 / 1536 ];
	const within = ( t, q, r ) => texture( t, vec2( q.x.mul( r[ 2 ] ).add( r[ 0 ] ), q.y.mul( r[ 3 ] ).add( r[ 1 ] ) ) );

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
	if ( extra ) { Object.assign( parts, extra.parts ); Object.assign( USE, extra.use, { corridor: 'travertineDamp' } ); scene.add( extra.lenses, extra.doors.group ); }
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
		scene.add( mesh ); baked.push( mesh );

	}

	// The sculpture: an inverted pyramid 34 m tall, 13 m wide where it hangs from the top's slab,
	// down to one dolphin over the water. Three groups carved apart (assets: thermes_cascade_01,
	// 300 000 triangles each) are used twenty-one times, in rings hung one inside the other
	// and leaning to the axis. Their figures stay life size: the mass comes from their number.
	const TIP = basin.water + 2.2;
	let sculptureStone = null;
	if ( ! params.has( 'nosculpture' ) ) {

		// Six million triangles: far too many for the light bake (it returns nothing past about
		// half a million). So the sculpture is not baked: the projectors and the sun light it, and a soft
		// light from the room stands for what the bake would have gathered (dimmed in the hollows by
		// the screen's ambient occlusion, as baked light is).
		const stone = sculptureStone = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.3 } );
		stone.setupLightMap = () => new THREE.IrradianceNode( mix( vec3( 0.2, 0.19, 0.2 ), vec3( 0.5, 0.55, 0.66 ), normalWorld.y.mul( 0.5 ).add( 0.5 ) ).mul( 0.45 ) );
		const p = positionWorld, cloud = mx_noise_float( p.mul( 0.7 ) ).mul( 0.5 ).add( 0.5 );
		const vein = mx_noise_float( vec3( p.x.mul( 1.6 ).add( mx_noise_float( p.mul( 1.1 ) ).mul( 1.5 ) ), p.y.mul( 0.5 ), p.z.mul( 1.6 ) ) ).abs().oneMinus().pow( 16 );
		stone.colorNode = mix( vec3( 0.8, 0.78, 0.74 ), vec3( 0.7, 0.67, 0.62 ), cloud.mul( 0.6 ) ).mul( vein.mul( 0.3 ).oneMinus() );
		stone.shadowSide = THREE.DoubleSide;
		const gltfLoader = new GLTFLoader();
		// A model brought to height 1, its base's middle at the origin, the plain slab it stands on cut off
		// (`keep`: the share of its height that is kept, from its base). Returns its geometries.
		const model = async ( file, keep ) => {

			const gltf = await gltfLoader.loadAsync( asset( file ) ), out = [];
			gltf.scene.updateMatrixWorld( true );
			const box = new THREE.Box3().setFromObject( gltf.scene ), size = box.getSize( new THREE.Vector3() ), mid = box.getCenter( new THREE.Vector3() );
			const unit = new THREE.Matrix4().makeScale( 1 / size.y, 1 / size.y, 1 / size.y ).multiply( new THREE.Matrix4().makeTranslation( - mid.x, - box.min.y, - mid.z ) );
			gltf.scene.traverse( ( o ) => {

				if ( ! o.isMesh ) return;
				const g = o.geometry.clone().applyMatrix4( new THREE.Matrix4().multiplyMatrices( unit, o.matrixWorld ) );
				if ( g.index && ( keep[ 0 ] > 0 || keep[ 1 ] < 1 ) ) {

					const P = g.attributes.position, I = g.index.array, kept = [];
					for ( let t = 0; t < I.length; t += 3 ) { const h = ( P.getY( I[ t ] ) + P.getY( I[ t + 1 ] ) + P.getY( I[ t + 2 ] ) ) / 3; if ( h >= keep[ 0 ] && h <= keep[ 1 ] ) kept.push( I[ t ], I[ t + 1 ], I[ t + 2 ] ); }
					g.setIndex( kept );

				}

				g.computeVertexNormals();
				out.push( g );

			} );
			return out;

		};
		// Lighter copies (thermes/lighter.js): cells of 1/170 of a piece's height, about 7 cm on a piece 12 m
		// tall. Twenty pieces at full weight are six million triangles: 42 ms a frame, against 10 ms for
		// the empty hall. ?fullsculpture keeps every piece whole (the films use it).
		const light = ( geometries ) => geometries.map( ( g ) => lighter( g, 170 ) );
		const [ coneFull, columnFull, spireFull ] = await Promise.all( [ model( 'cascade_01.glb', [ 0, 1 ] ), model( 'cascade_column_01.glb', [ 0.05, 0.95 ] ), model( 'cascade_spire_01.glb', [ 0.07, 1 ] ) ] );
		// Every piece but the point is a lighter copy: the point is the one the visitor walks under.
		const full = params.has( 'fullsculpture' ), cone = full ? coneFull : light( coneFull ), column = full ? columnFull : light( columnFull ), spire = full ? spireFull : light( spireFull );
		// One piece, hung by its base at ( r, angle ) round the axis and height `top`, `tall` long,
		// turned on itself, widened, and leaning so that its point swings towards the axis.
		const hang = ( geometries, { top, tall, r = 0, angle = 0, turn = 0, widen = 1, lean = 0 } ) => {

			const radial = new THREE.Vector3( Math.sin( angle ), 0, Math.cos( angle ) ), tangent = new THREE.Vector3( radial.z, 0, - radial.x );
			let tilt = new THREE.Quaternion().setFromAxisAngle( tangent, lean );
			if ( new THREE.Vector3( 0, - 1, 0 ).applyQuaternion( tilt ).dot( radial ) > 0 ) tilt = new THREE.Quaternion().setFromAxisAngle( tangent, - lean );
			const m = new THREE.Matrix4().makeTranslation( radial.x * r, top, radial.z * r ).multiply( new THREE.Matrix4().makeRotationFromQuaternion( tilt ) ).multiply( new THREE.Matrix4().makeRotationY( turn ) ).multiply( new THREE.Matrix4().makeRotationX( Math.PI ) ).multiply( new THREE.Matrix4().makeScale( tall * widen, tall, tall * widen ) );
			for ( const g of geometries ) {

				const mesh = new THREE.Mesh( g, stone );
				mesh.name = 'cascade';
				mesh.matrixAutoUpdate = false; mesh.matrix.copy( m );
				mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
				scene.add( mesh );

			}

		};
		const TOP = ROOM.top - 0.3, D = Math.PI / 180;
		// Its outline is a straight-sided pyramid: 6.5 m of half width under the slab, nothing at the point.
		// Each ring of pieces is hung where that outline has the room for it, and leans to the axis;
		// one ring starts between the pieces of the ring above, so the mass has no waist.
		const ring = ( g, n, at, o ) => { for ( let k = 0; k < n; k ++ ) hang( g, { ...o, angle: ( at + 360 / n * k ) * D, turn: ( o.turn ?? 0 ) + 1.3 * k } ); };
		hang( cone, { top: TOP, tall: 13.5, widen: 1.1 } );
		ring( cone, 4, 45, { top: TOP, tall: 12.5, r: 3.0, lean: 13 * D, turn: 0.7 } );
		ring( cone, 4, 0, { top: 31.5, tall: 11.5, r: 2.5, lean: 11 * D, turn: 2.9 } );
		hang( column, { top: 28, tall: 14.5, turn: 2.1, widen: 1.25 } );
		ring( spire, 4, 45, { top: 27.5, tall: 12, r: 2.7, lean: 12 * D, widen: 1.25, turn: 0.4 } );
		ring( cone, 3, 20, { top: 22.5, tall: 10, r: 1.2, lean: 6 * D, turn: 1.1 } );
		ring( spire, 3, 80, { top: 18, tall: 10.5, r: 1.2, lean: 6 * D, widen: 1.2, turn: 3.3 } );
		// The point: one spire, down to the dolphin.
		hang( spireFull, { top: TIP + 13.2, tall: 13.2, turn: 4.2, widen: 1.45 } );

	}

	// The glass. Seen from the hall it is lit from behind by the sky.
	const lit = ( t, r, glow ) => { const m = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } ); m.colorNode = within( t, vec2( positionWorld.z, 0 ), r ).rgb.mul( 0 ); return Object.assign( m, { glow } ); };
	const glassMeshes = [];
	let lanternGlass = null;
	{

		const uvNode = ( await import( 'three/tsl' ) ).uv;
		const bayMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
		bayMaterial.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
		bayMaterial.colorNode = within( glassBay, uvNode(), BAY_UV ).rgb.mul( 2.4 );
		for ( const g of glass.bays ) { const m = new THREE.Mesh( g, bayMaterial ); m.name = 'glass'; m.castShadow = false; m.userData.noFocus = true; scene.add( m ); glassMeshes.push( m ); }
		const apseMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
		apseMaterial.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
		apseMaterial.colorNode = within( glassApse, uvNode(), APSE_UV ).rgb.mul( 2.2 );
		const apse = new THREE.Mesh( glass.apse, apseMaterial );
		apse.name = 'apse glass';
		// No sun on the north side: this window only glows. In the bake it is an emitter, and it closes the wall.
		apse.userData.bakeEmission = new THREE.Color( 0.2, 0.32, 0.5 ).multiplyScalar( 1.4 );
		apse.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
		apse.castShadow = true;
		scene.add( apse ); glassMeshes.push( apse );
		// The glass slot round the pyramid's top: bright sky. An emitter in the bake.
		const capMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide, color: new THREE.Color( 1.9, 2.1, 2.5 ), fog: false } );
		capMaterial.lights = false;
		const cap = new THREE.Mesh( glass.cap, capMaterial );
		cap.name = 'top glass'; cap.castShadow = false;
		cap.userData.bakeEmission = new THREE.Color( 9, 10, 12 ); cap.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
		scene.add( cap ); lanternGlass = cap;
		void lit;

	}

	// The sun: low in the west, a little from the south, so the windows' images run long across the water.
	const toSun = new THREE.Vector3( - 0.9, 0.41, 0.15 ).normalize(); // 24 degrees up
	const key = scene.children.find( ( o ) => o.isDirectionalLight && o.castShadow );
	key.color.set( 0xfff2e0 ); key.intensity = 6;
	key.position.copy( toSun ).multiplyScalar( 70 ).add( new THREE.Vector3( 0, 7, 0 ) );
	key.target.position.set( 0, 7, 0 ); scene.add( key.target );
	key.shadow.mapSize.set( 4096, 4096 );
	Object.assign( key.shadow.camera, { left: - 22, right: 22, top: 26, bottom: - 14, near: 20, far: 130 } );
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.bias = - 0.0005; key.shadow.normalBias = 0.03;
	// Which pane of which window a ray towards the sun leaves by: ( u, v ) over that window, and whether it is in one.
	const through = ( origin, direction ) => {

		const t = origin.x.add( X ).div( direction.x.negate().max( 1e-4 ) ), hit = origin.add( direction.mul( t ) );
		const c = hit.z.div( 8 ).round().clamp( - 1, 1 ).mul( 8 ), b = BAYS[ 0 ], h = b.spring + b.rise - b.sill;
		const q = vec2( hit.z.sub( c ).add( b.half ).div( 2 * b.half ), hit.y.sub( b.sill ).div( h ) );
		const inside = q.x.greaterThan( 0 ).and( q.x.lessThan( 1 ) ).and( q.y.greaterThan( 0 ) ).and( q.y.lessThan( 1 ) ).and( direction.x.lessThan( 0 ) );
		return { q, inside, t };

	};
	// Live: the glass's own image, softer the further the light has travelled.
	{

		const { q, inside, t } = through( positionWorld, vec3( toSun.x, toSun.y, toSun.z ) );
		const colour = within( glassBay, q, BAY_UV ).level( t.mul( 0.24 ).clamp( 0, 5.6 ) ).rgb; // a sharp image at the sill, a pool of colour across the hall
		key.colorNode = uniform( key.color.clone().multiplyScalar( key.intensity ) ).mul( inside.select( colour.mul( 1.25 ), vec3( 0 ) ) );

	}

	// For the bake: the image reduced to 8 by 16 colours.
	const GW = 8, GH = 16, coarse = ( () => {

		const c = document.createElement( 'canvas' ); c.width = GW; c.height = GH;
		const g = c.getContext( '2d' ), im = glassBay.image;
		g.drawImage( im, BAY_UV[ 0 ] * im.width, ( 1 - BAY_UV[ 1 ] - BAY_UV[ 3 ] ) * im.height, BAY_UV[ 2 ] * im.width, BAY_UV[ 3 ] * im.height, 0, 0, GW, GH );
		const d = g.getImageData( 0, 0, GW, GH ).data, out = [];
		for ( let j = GH - 1; j >= 0; j -- ) for ( let i = 0; i < GW; i ++ ) { const k = ( j * GW + i ) * 4; out.push( new THREE.Color().setRGB( d[ k ] / 255, d[ k + 1 ] / 255, d[ k + 2 ] / 255, THREE.SRGBColorSpace ) ); }
		return uniformArray( out.map( ( x ) => new THREE.Vector3( x.r, x.g, x.b ) ), 'vec3' );

	} )();
	const tint = ( origin, direction ) => { const { q, inside } = through( origin, direction ); const i = floor( q.x.clamp( 0, 0.999 ).mul( GW ) ).add( floor( q.y.clamp( 0, 0.999 ).mul( GH ) ).mul( GW ) ); return inside.select( coarse.element( i.toInt() ).mul( 1.5 ), vec3( 1 ) ); };

	// The water: a dark mirror, barely moving.
	const clockU = uniform( 0 );
	const waterMaterial = new THREE.MeshStandardNodeMaterial( { color: new THREE.Color( 0.012, 0.02, 0.022 ), roughness: 0.02, transparent: true, opacity: 0.78, depthWrite: false } );
	{

		const w = ( s, k ) => mx_noise_float( vec3( positionWorld.x.mul( s ), positionWorld.z.mul( s ), clockU.mul( k ) ) );
		const tilt = vec2( w( 0.7, 0.25 ).add( w( 2.3, 0.5 ).mul( 0.4 ) ), w( 0.7, 0.21 ).add( w( 2.1, 0.45 ).mul( 0.4 ) ).mul( - 1 ) ).mul( 0.012 );
		waterMaterial.normalNode = vec3( tilt.x, 1, tilt.y ).normalize().transformDirection( ( await import( 'three/tsl' ) ).cameraViewMatrix );

	}

	const waterMesh = new THREE.Mesh( water, waterMaterial );
	waterMesh.name = 'water'; waterMesh.receiveShadow = true;
	scene.add( waterMesh );

	// Six weak projectors standing in the water round the sculpture, raking it from below.
	const spots = [], housing = new THREE.MeshStandardNodeMaterial( { color: 0x6b4a26, metalness: 0.85, roughness: 0.4 } ), lens = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 4, 3.2, 2.1 ) } );
	lens.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
	const POSTS = [];
	for ( let i = 0; i < 6; i ++ ) {

		// Three aim at the lowest group, three at the middle one: the light climbs the sculpture and dies.
		const a = i * Math.PI / 3 + 0.5, from = new THREE.Vector3( 6.4 * Math.sin( a ), - 0.22, 6.4 * Math.cos( a ) ), to = new THREE.Vector3( 0, i % 2 ? 6 : 16, 0 ), d = from.distanceTo( to ), aim = to.clone().sub( from ).normalize();
		const light = new THREE.SpotLight( i % 2 ? 0xffe2b8 : 0xfff0dc, ( i % 2 ? 0.6 : 0.4 ) * d * d, 0, i % 2 ? 0.5 : 0.3, 0.7, 2 );
		light.position.copy( from ).addScaledVector( aim, 0.2 ); light.target.position.copy( to );
		light.castShadow = i % 2 === 1; // every other one: live shadows on the sculpture are the page's dearest thing
		light.shadow.mapSize.set( 1024, 1024 ); light.shadow.camera.near = 0.5; light.shadow.camera.far = 46; light.shadow.bias = - 0.0008; light.shadow.normalBias = 0.03;
		const can = new THREE.Mesh( new THREE.CylinderGeometry( 0.16, 0.13, 0.36, 20 ).rotateX( Math.PI / 2 ), housing ), glassDisc = new THREE.Mesh( new THREE.CircleGeometry( 0.14, 20 ), lens ), foot = new THREE.Mesh( new THREE.CylinderGeometry( 0.2, 0.26, 0.34, 20 ), housing );
		can.position.copy( from ); can.lookAt( to ); glassDisc.position.copy( from ).addScaledVector( aim, 0.185 ); glassDisc.lookAt( to ); foot.position.set( from.x, - basin.depth + 0.17, from.z );
		for ( const m of [ can, glassDisc, foot ] ) m.castShadow = false;
		scene.add( light, light.target, can, glassDisc, foot ); spots.push( light ); POSTS.push( [ from.x, from.z, 0.6 ] );

	}

	// Four cool projectors high in the pyramid's corners rake the sculpture's flanks from above.
	for ( let k = 0; k < 4; k ++ ) {

		const a = ( 45 + 90 * k ) * Math.PI / 180, r = halfAt( 32 ) * Math.SQRT2 * 0.86, from = new THREE.Vector3( r * Math.sin( a ), 32, r * Math.cos( a ) ), to = new THREE.Vector3( - 2.5 * Math.sin( a ), 15, - 2.5 * Math.cos( a ) ), d = from.distanceTo( to );
		const light = new THREE.SpotLight( 0xdfeaff, 0.8 * d * d, 0, 0.36, 0.6, 2 );
		light.position.copy( from ); light.target.position.copy( to );
		light.castShadow = k % 2 === 0;
		light.shadow.mapSize.set( 1024, 1024 ); light.shadow.camera.near = 1; light.shadow.camera.far = 40; light.shadow.bias = - 0.0008; light.shadow.normalBias = 0.04;
		scene.add( light, light.target ); spots.push( light );

	}

	const status = document.createElement( 'div' );
	status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
	document.body.appendChild( status );
	if ( ! shell ) status.style.display = 'none'; // the temple says where the light stands

	let probeDue = 0;
	const bake = createVertexBake( renderer, {
		meshes: baked, occluders: [ glassMeshes[ glassMeshes.length - 1 ], lanternGlass ], maxEdge: 1.0, finalSamples: 128, bounces: 5, tint, spots: extra ? [ ...spots, ...extra.lamps ] : spots, frameMs: 30,
		layers: [ { name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY }, { name: 'glow', emission: 1 },
			// The projectors on the hall itself are baked: live, ten of them cost 40 ms a frame at 1080p.
			...( params.has( 'livespots' ) ? [] : [ { name: 'lamps', spots: 1, bounces: 2, finalSamples: 96 } ] ) ],
		onDone: ( { seconds, stats } ) => { probeDue = 2; status.textContent = `${ stats.stored ? 'light from file' : 'baked in ' + seconds.toFixed( 1 ) + ' s' }, ${ stats.records.toLocaleString() } vertices`; },
	} );
	if ( ! params.has( 'nobake' ) ) { for ( const m of Object.values( made ) ) bake.applyTo( m ); if ( ! bake.useStored( await storedFile ) ) bake.start(); }
	const probe = params.has( 'noprobe' ) ? null : createProbe( renderer, { position: new THREE.Vector3( 0, 2.2, 6 ), min: new THREE.Vector3( - X, - basin.depth, - Z ), max: new THREE.Vector3( X, H + 6, Z ) } );
	if ( probe ) for ( const m of [ ...Object.entries( made ).filter( ( [ k ] ) => ! k.startsWith( 'corridor:' ) ).map( ( e ) => e[ 1 ] ), waterMaterial, housing, ...( sculptureStone ? [ sculptureStone ] : [] ) ] ) probe.applyTo( m );
	// Live, the projectors light the sculpture only (it is not baked). Everything else takes the sun alone.
	if ( ! params.has( 'livespots' ) ) for ( const m of [ ...Object.values( made ), waterMaterial ] ) m.lightsNode = lights( [ key ] );

	const VIEWS = {
		door: { pos: [ 0, 1.7, 17 ], look: [ 0, 8, 0 ] },
		steps: { pos: [ 0, 1.7, 11.6 ], look: [ 0, 14, 0 ] },
		under: { pos: [ 0.8, 1.1, 1.4 ], look: [ 0, 30, 0 ] },
		glass: { pos: [ 7, 1.7, 9 ], look: [ - 13, 6.5, 0 ] },
		side: { pos: [ - 9.5, 1.7, 10.5 ], look: [ 2, 14, - 2 ] },
		ramp: { pos: [ RAMP[ 11 ][ 0 ] + 0.3, 21.4, - 2 ], look: [ 0, 21, 0 ] },
		top: { pos: [ RAMP[ 14 ][ 0 ], RAMP[ 14 ][ 1 ] + 1.7, RAMP[ 14 ][ 2 ] ], look: [ 0, 28, 0 ] },
		cabinet: { pos: [ - 9.4, 1.55, 3.1 ], look: [ - 11.2, 1.0, 0.2 ] }, // the minerals under the stained glass
	};
	// The look (src/camera/grade.js). ?nograde: the frame as the lights give it.
	//   bloom       the stained glass and the slot of sky round the top glow, as glass does against a dim hall
	//   contrast    a firm curve: white marble under raking light must keep its shadows
	//   split tone  cool violet in the shadows (the glass's blue fills them), warm in the lit stone
	const GRADE = params.has( 'nograde' ) ? null : { water: 0, bloom: 0.28, bloomRadius: 0.8, airThreshold: 1.6, knee: 0.6, cap: 5, contrast: 1.36, pivot: 0.17, airShadows: 0.18, shadowTint: [ 0.32, 0.4, 0.95 ], highlights: 0.34, highlightTint: [ 1, 0.86, 0.62 ], vibrance: 0.1, vignette: 0.42, vignetteFrom: 0.36, vignetteTo: 1.0, vignetteTint: [ 0.5, 0.55, 0.78 ] };
	const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { ...( params.has( 'orbit' ) ? { maxFocus: FPS_LENS.maxFocus } : FPS_LENS ), walk: params.has( 'orbit' ), maxSpeed: 3, sun: key, shadows: false, gi: false, grade: GRADE, adaptiveOptions: { min: 0.5, downMs: 22, upMs: 14, step: 0.125 }, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
	const { adaptive, lens: kitLens, post } = kit;
	// Where a body can stand: in the room, off the columns and the lamps, in the corridor, or on the ramp.
	// The ramp climbs over itself, so it is walked as a line: how far along it the walker is (`along`, m),
	// and how far off its middle. It is entered and left by its foot.
	const RP = RAMP.map( ( p ) => new THREE.Vector3( ...p ) ), RL = [ 0 ];
	for ( let k = 1; k < RP.length; k ++ ) RL.push( RL[ k - 1 ] + Math.hypot( RP[ k ].x - RP[ k - 1 ].x, RP[ k ].z - RP[ k - 1 ].z ) );
	let along = - 1, eyeFloor = 0; // along < 0: on the floor
	// The flights lie over one another, so a place on the plan does not say which flight it is.
	// The walker is on one flight at a time (`flightOn`). Past its end he is put on the next one,
	// at the landing, and held there (`held`) until he walks into a flight again: the one he was
	// put on. So turning round at a landing carries on up (or down), as on a real stair.
	let flightOn = 0, held = false;
	const onRamp = ( p ) => {

		const project = ( k ) => { const a = RP[ k ], b = RP[ k + 1 ], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot( dx, dz ); return { a, b, dx, dz, l, t: ( ( p.x - a.x ) * dx + ( p.z - a.z ) * dz ) / ( l * l ), off: ( ( p.x - a.x ) * dz - ( p.z - a.z ) * dx ) / l }; };
		let q = project( flightOn );
		if ( held ) { if ( q.t > 0.002 && q.t < 0.998 ) held = false; }
		else if ( q.t > 1 && flightOn < RP.length - 2 ) { flightOn ++; held = true; q = project( flightOn ); }
		else if ( q.t < 0 && flightOn > 0 ) { flightOn --; held = true; q = project( flightOn ); }
		else if ( q.t < 0 && flightOn === 0 ) { along = - 1; return 0; } // stepped off its foot
		const t = Math.max( 0, Math.min( 1, q.t ) ), side = Math.max( - RAMP_WIDTH / 2 + 0.45, Math.min( RAMP_WIDTH / 2 - 0.45, q.off ) );
		p.x = q.a.x + q.dx * t + q.dz / q.l * side; p.z = q.a.z + q.dz * t - q.dx / q.l * side;
		along = RL[ flightOn ] + t * q.l;
		return q.a.y + ( q.b.y - q.a.y ) * t;

	};
	let rampY = 0;
	const keep = ( p ) => {

		if ( along >= 0 ) { rampY = onRamp( p ); return p; }
		if ( extra?.keep( p ) ) return p; // in the temple's corridor
		// Its foot: a strip 1 m long before its first step.
		if ( Math.abs( p.x - RP[ 0 ].x ) < RAMP_WIDTH / 2 && p.z < RP[ 0 ].z && p.z > RP[ 0 ].z - 1 ) { along = 0.05; flightOn = 0; held = false; rampY = onRamp( p ); return p; }
		const inDoor = Math.abs( p.x ) < 1.25;
		p.z = Math.max( - Z + 0.75, Math.min( inDoor ? Z + 9.4 : Z - 0.75, p.z ) );
		p.x = Math.max( - X + 0.75, Math.min( X - 0.75, p.x ) );
		if ( p.z > Z - 0.75 ) p.x = Math.max( - 1.25, Math.min( 1.25, p.x ) );
		// The first flight's side: a low wall along it.
		// The lowest flight's side: its balustrade. Under the others one walks freely, round their columns.
		if ( p.x > RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4 && p.z < RP[ 0 ].z - 1 && p.z > - 10.5 ) p.x = RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4;
		for ( const [ x, z, r ] of [ ...POSTS, ...RAMP_POSTS.map( ( q ) => [ q[ 0 ], q[ 1 ], 0.65 ] ), [ - X, - Z, 1.5 ], [ X, - Z, 1.5 ], [ X, Z, 1.5 ], [ - X, Z, 1.5 ] ] ) { const dx = p.x - x, dz = p.z - z, d = Math.hypot( dx, dz ); if ( d < r ) { const s = r / Math.max( d, 1e-4 ); p.x = x + dx * s; p.z = z + dz * s; } }
		showcase.keep( p );
		return benches.keep( p );

	};
	// The steps are taken smoothly: the eye does not jump 15 cm at each.
	const smoothFloor = ( x, z ) => { const y = along >= 0 ? rampY : Math.abs( z ) > Z ? 0 : floorAt( x, z ); eyeFloor += ( y - eyeFloor ) * ( along >= 0 ? 1 : 0.18 ); return eyeFloor; };
	let fps = null;
	function view( name ) { const v = VIEWS[ name ] ?? VIEWS.steps; if ( fps ) { along = - 1; if ( v.pos[ 1 ] > 3 ) { along = 1e3; let best = 1e9; RP.forEach( ( q, k ) => { const d = q.distanceTo( new THREE.Vector3( v.pos[ 0 ], v.pos[ 1 ] - 1.7, v.pos[ 2 ] ) ); if ( d < best ) { best = d; along = RL[ k ]; flightOn = Math.min( k, RP.length - 2 ); held = false; } } ); } eyeFloor = along >= 0 ? v.pos[ 1 ] - 1.7 : floorAt( v.pos[ 0 ], v.pos[ 2 ] ); rampY = eyeFloor; fps.look( v.pos, v.look ); } else { camera.position.set( ...v.pos ); controls.target.set( ...v.look ); } }
	if ( ! params.has( 'orbit' ) ) { controls.enabled = false; fps = createFps( { camera, controls, dom: input ?? renderer.domElement, keep, floorAt: smoothFloor, feel: params.has( 'steady' ) || matchMedia( '(prefers-reduced-motion: reduce)' ).matches ? 0 : + ( params.get( 'gait' ) ?? 1 ) } ); }
	// The natural zoom on a slab of the cabinet the visitor stops to look at (src/camera/gaze.js). ?nozoom: none.
	const gaze = fps && ! params.has( 'nozoom' ) ? createGaze( { camera, lens: kit.lens, macro: kit.options.macro, collider: kit.collider, targets: showcase.targets } ) : null;
	view( params.get( 'view' ) ?? 'steps' );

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
		// Nothing here moves: the shadow maps are drawn for the first frames, then kept.
		if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) if ( l.castShadow ) l.shadow.autoUpdate = false; }
		if ( probeDue > 0 && -- probeDue === 0 ) { probe?.capture( scene, [ waterMesh ] ); warmUp( new THREE.Vector3( 2, 6, 3 ) ); warmUp( new THREE.Vector3( - 9, 22, 0 ) ); for ( const [ from, to ] of extra?.warm ?? [] ) warmUp( from, to ); settle(); }
		live.onFrame?.( dt );
		if ( bake.state === 'baking' && live.bake ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`; }
		if ( ! live.draw ) return; // the temple shows the other room: nothing here moves or is drawn
		bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 4.5 );
		bake.layers.glow.gain.value = + ( params.get( 'glow' ) ?? 1 ); // the lantern and the north window
		clockU.value = clock;
		setTime( clock );
		if ( fps ) { fps.enabled = live.walk && ! touring; fps.update( dt ); }
		if ( gaze ) { gaze.enabled = fps.enabled; gaze.update( dt ); fps.turnScale = gaze.share(); }
		kit.update( dt, { move: ! fps } );
		stats.beginFrame();
		renderer.setRenderTarget( null );
		renderer.setMRT( null );
		// While the light bakes the hall is drawn one frame in six: the GPU is left to the bake.
		if ( bake.state !== 'baking' || frames % 6 === 0 ) kit.render();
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
	void basinK; void APSE; void normalWorld; void float; void kitLens; void halfAt; void H;
	const api = { live, THREE, fps, gaze, bench, tour, probe, renderer, scene, camera, controls, kit, post, bake, view, matters: made, ROOM, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) };
	if ( shell ) window.__ix = api;
	return api;

}
