// The gallery of the cascade: the temple's second room (demo/gallery/room.js).
// Marble and basalt, a flooded floor, five stained glass windows, and one
// giant marble sculpture hung upside down from the ceiling: the visitor
// walks under its point.
//
// Light: a low sun through the west windows, coloured by their glass (the
// live light reads the glass's image; the bake reads a coarse copy of it),
// six weak projectors standing in the water that rake the sculpture from
// below, and the vertex bake for everything that bounces.
//
//   ?view=door | steps | under | glass | apse    start from a preset camera
//   ?nobake ?noprobe ?nosculpture ?still ?orbit ?dpr= ?fill= (default 2.6)
//
// window.__ix: renderer, scene, camera, controls, kit, bake, fps, view( name ), setTime( t ), ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { float, floor, max, mix, mx_noise_float, normalWorld, positionWorld, positionWorldDirection, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import './nav.js';
import { createMaterial } from '../src/index.js';
import { setTime } from '../src/core/clock.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createVertexBake } from '../src/bake/vertexbake.js';
import { PRESETS } from './thermes/matters.js';
import { createProbe } from './thermes/probe.js';
import { createFps } from './thermes/fps.js';
import { APSE, basinK, BAYS, buildGallery, floorAt, halfAt, RAMP, RAMP_WIDTH, ROOM } from './gallery/room.js';

const params = new URLSearchParams( location.search );
const ctx = await createStage( { forceWebGL: false } );
ctx.renderer.toneMappingExposure = 3;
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
const asset = ( name ) => new URL( './assets/gallery/' + name, import.meta.url ).href;
const loader = new THREE.TextureLoader();
const image = async ( name ) => { const t = await loader.loadAsync( asset( name ) ); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const [ glassBay, glassApse ] = await Promise.all( [ image( 'glass_bay.jpg' ), image( 'glass_apse.jpg' ) ] );
// Where the window sits inside its image: [ u0, v0, width, height ] (the rest is black).
const BAY_UV = [ 137 / 1024, 7 / 1536, 749 / 1024, 1518 / 1536 ], APSE_UV = [ 8 / 1024, 8 / 1536, 1005 / 1024, 1515 / 1536 ];
const within = ( t, q, r ) => texture( t, vec2( q.x.mul( r[ 2 ] ).add( r[ 0 ] ), q.y.mul( r[ 3 ] ).add( r[ 1 ] ) ) );

// The matters. Everything here is two sided: the mouldings turn every way.
const USE = { floor: 'cream', steps: 'marble', basin: 'basalt', walls: 'marble', pyramid: 'marble', hanger: 'basalt', ramp: 'marble', skirting: 'basalt', cove: 'marble', pilasters: 'marble', capitals: 'gold', frames: 'marble', linings: 'basalt', beams: 'marble', columns: 'basalt', drums: 'basalt', corridor: 'basalt' };
const made = {};
const matterOf = ( key ) => made[ key ] ??= ( () => { const m = createMaterial( PRESETS[ key ].preset ).material; m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; return m; } )();

const { parts, water, glass } = buildGallery();
const baked = [];
for ( const [ name, geometry ] of Object.entries( parts ) ) {

	geometry.computeTangents();
	const mesh = new THREE.Mesh( geometry, matterOf( USE[ name ] ) );
	mesh.name = name;
	mesh.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS[ USE[ name ] ].albedo );
	mesh.castShadow = mesh.receiveShadow = true;
	scene.add( mesh ); baked.push( mesh );

}

// The sculpture: three groups carved apart (assets: thermes_cascade_01, 300 000 triangles each),
// turned over and hung one under the other, each run a little into the next.
// Their figures stay life size: the height comes from their number, not from scaling one up.
const TIP = basin.water + 2.2;
if ( ! params.has( 'nosculpture' ) ) {

	const stone = made.statue = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.3 } );
	const p = positionWorld, cloud = mx_noise_float( p.mul( 0.7 ) ).mul( 0.5 ).add( 0.5 );
	const vein = mx_noise_float( vec3( p.x.mul( 1.6 ).add( mx_noise_float( p.mul( 1.1 ) ).mul( 1.5 ) ), p.y.mul( 0.5 ), p.z.mul( 1.6 ) ) ).abs().oneMinus().pow( 16 );
	stone.colorNode = mix( vec3( 0.8, 0.78, 0.74 ), vec3( 0.7, 0.67, 0.62 ), cloud.mul( 0.6 ) ).mul( vein.mul( 0.3 ).oneMinus() );
	stone.shadowSide = THREE.DoubleSide;
	const gltfLoader = new GLTFLoader();
	// [ file, top, bottom, turn about the axis ]
	// [ file, top, bottom, turn about the axis, widening ]. Each lower group starts inside the one above and is wide enough to hide its cut end.
	const GROUPS = [ [ 'cascade_01.glb', ROOM.frame + 0.1, 23.5, 0, 1.05 ], [ 'cascade_column_01.glb', 28.5, 14.5, 2.1, 0.92 ], [ 'cascade_spire_01.glb', 18.5, TIP, 4.2, 1.5 ] ];
	for ( const [ file, top, bottom, turn, widen ] of GROUPS ) {

		const gltf = await gltfLoader.loadAsync( asset( file ) );
		gltf.scene.updateMatrixWorld( true );
		const box = new THREE.Box3().setFromObject( gltf.scene ), size = box.getSize( new THREE.Vector3() ), mid = box.getCenter( new THREE.Vector3() );
		const k = ( top - bottom ) / size.y;
		// To the origin by its base's middle, to scale, turned, over (a half turn about x), then up to its place.
		const place = new THREE.Matrix4().makeTranslation( 0, top, 0 ).multiply( new THREE.Matrix4().makeRotationX( Math.PI ) ).multiply( new THREE.Matrix4().makeRotationY( turn ) ).multiply( new THREE.Matrix4().makeScale( k * widen, k, k * widen ) ).multiply( new THREE.Matrix4().makeTranslation( - mid.x, - box.min.y, - mid.z ) );
		gltf.scene.traverse( ( o ) => {

			if ( ! o.isMesh ) return;
			const g = o.geometry.clone().applyMatrix4( new THREE.Matrix4().multiplyMatrices( place, o.matrixWorld ) );
			g.computeVertexNormals();
			const m = new THREE.Mesh( g, stone );
			m.name = 'cascade';
			m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
			m.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS.marble.albedo );
			scene.add( m ); baked.push( m );

		} );

	}

}

// The glass. Seen from the hall it is lit from behind by the sky.
const lit = ( t, r, glow ) => { const m = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } ); m.colorNode = within( t, vec2( positionWorld.z, 0 ), r ).rgb.mul( 0 ); return Object.assign( m, { glow } ); };
const glassMeshes = [];
let lanternGlass = null;
{

	const uvNode = ( await import( 'three/tsl' ) ).uv;
	const bayMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	bayMaterial.colorNode = within( glassBay, uvNode(), BAY_UV ).rgb.mul( 3.2 );
	for ( const g of glass.bays ) { const m = new THREE.Mesh( g, bayMaterial ); m.name = 'glass'; m.castShadow = false; m.userData.noFocus = true; scene.add( m ); glassMeshes.push( m ); }
	const apseMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	apseMaterial.colorNode = within( glassApse, uvNode(), APSE_UV ).rgb.mul( 2.2 );
	const apse = new THREE.Mesh( glass.apse, apseMaterial );
	apse.name = 'apse glass';
	// No sun on the north side: this window only glows. In the bake it is an emitter, and it closes the wall.
	apse.userData.bakeEmission = new THREE.Color( 0.2, 0.32, 0.5 ).multiplyScalar( 1.4 );
	apse.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
	apse.castShadow = true;
	scene.add( apse ); glassMeshes.push( apse );
	// The lantern's glass, over the sculpture: bright sky. An emitter in the bake.
	const capMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide, color: new THREE.Color( 3.2, 3.6, 4.2 ), fog: false } );
	const cap = new THREE.Mesh( glass.cap, capMaterial );
	cap.name = 'lantern glass'; cap.castShadow = false;
	cap.userData.bakeEmission = new THREE.Color( 16, 18, 21 ); cap.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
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
const POSTS = [];
for ( let i = 0; i < 6; i ++ ) {

	// Three aim at the lowest group, three at the middle one: the light climbs the sculpture and dies.
	const a = i * Math.PI / 3 + 0.5, from = new THREE.Vector3( 6.4 * Math.sin( a ), - 0.22, 6.4 * Math.cos( a ) ), to = new THREE.Vector3( 0, i % 2 ? 7 : 19, 0 ), d = from.distanceTo( to ), aim = to.clone().sub( from ).normalize();
	const light = new THREE.SpotLight( i % 2 ? 0xffe2b8 : 0xfff0dc, ( i % 2 ? 0.9 : 0.6 ) * d * d, 0, i % 2 ? 0.5 : 0.3, 0.7, 2 );
	light.position.copy( from ).addScaledVector( aim, 0.2 ); light.target.position.copy( to );
	light.castShadow = true; light.shadow.mapSize.set( 1024, 1024 ); light.shadow.camera.near = 0.5; light.shadow.camera.far = 46; light.shadow.bias = - 0.0008; light.shadow.normalBias = 0.03;
	const can = new THREE.Mesh( new THREE.CylinderGeometry( 0.16, 0.13, 0.36, 20 ).rotateX( Math.PI / 2 ), housing ), glassDisc = new THREE.Mesh( new THREE.CircleGeometry( 0.14, 20 ), lens ), foot = new THREE.Mesh( new THREE.CylinderGeometry( 0.2, 0.26, 0.34, 20 ), housing );
	can.position.copy( from ); can.lookAt( to ); glassDisc.position.copy( from ).addScaledVector( aim, 0.185 ); glassDisc.lookAt( to ); foot.position.set( from.x, - basin.depth + 0.17, from.z );
	for ( const m of [ can, glassDisc, foot ] ) m.castShadow = false;
	scene.add( light, light.target, can, glassDisc, foot ); spots.push( light ); POSTS.push( [ from.x, from.z, 0.6 ] );

}

// The lantern's light: a cool shaft straight down the sculpture, from above.
{

	const light = new THREE.SpotLight( 0xdfeaff, 1.5 * 44 * 44, 0, 0.13, 0.5, 2 );
	light.position.set( 0.6, ROOM.cap - 0.4, 0.4 ); light.target.position.set( 0, 0, 0 );
	light.castShadow = true; light.shadow.mapSize.set( 2048, 2048 ); light.shadow.camera.near = 2; light.shadow.camera.far = 50; light.shadow.bias = - 0.0006; light.shadow.normalBias = 0.04;
	scene.add( light, light.target ); spots.push( light );

}

const status = document.createElement( 'div' );
status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
document.body.appendChild( status );

let probeDue = 0;
const bake = createVertexBake( renderer, {
	meshes: baked, occluders: [ glassMeshes[ glassMeshes.length - 1 ], lanternGlass ], maxEdge: 1.0, finalSamples: 128, bounces: 5, tint,
	layers: [ { name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY }, { name: 'glow', emission: 1 } ],
	onDone: ( { seconds, stats } ) => { probeDue = 2; status.textContent = `baked in ${ seconds.toFixed( 1 ) } s, ${ stats.records.toLocaleString() } vertices`; },
} );
if ( ! params.has( 'nobake' ) ) { for ( const m of Object.values( made ) ) bake.applyTo( m ); bake.start(); }
const probe = params.has( 'noprobe' ) ? null : createProbe( renderer, { position: new THREE.Vector3( 0, 2.2, 6 ), min: new THREE.Vector3( - X, - basin.depth, - Z ), max: new THREE.Vector3( X, H + 6, Z ) } );
if ( probe ) for ( const m of [ ...Object.values( made ), waterMaterial, housing ] ) probe.applyTo( m );

const VIEWS = {
	door: { pos: [ 0, 1.7, 17 ], look: [ 0, 8, 0 ] },
	steps: { pos: [ 0, 1.7, 11.6 ], look: [ 0, 14, 0 ] },
	under: { pos: [ 0.8, 1.1, 1.4 ], look: [ 0, 30, 0 ] },
	glass: { pos: [ 7, 1.7, 9 ], look: [ - 13, 6.5, 0 ] },
	side: { pos: [ - 9.5, 1.7, 10.5 ], look: [ 2, 14, - 2 ] },
	ramp: { pos: [ RAMP[ 5 ][ 0 ] + 4, RAMP[ 5 ][ 1 ] - 1.2 + 1.7, RAMP[ 5 ][ 2 ] ], look: [ 0, 16, 0 ] },
	top: { pos: [ RAMP[ 8 ][ 0 ], RAMP[ 8 ][ 1 ] + 1.7, RAMP[ 8 ][ 2 ] ], look: [ 0, 22, 0 ] },
};
const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { walk: params.has( 'orbit' ), maxSpeed: 3, sun: key, shadows: false, gi: false, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
const { adaptive, lens: kitLens, post } = kit;
// Where a body can stand: in the room, off the columns and the lamps, in the corridor, or on the ramp.
// The ramp climbs over itself, so it is walked as a line: how far along it the walker is (`along`, m),
// and how far off its middle. It is entered and left by its foot.
const RP = RAMP.map( ( p ) => new THREE.Vector3( ...p ) ), RL = [ 0 ];
for ( let k = 1; k < RP.length; k ++ ) RL.push( RL[ k - 1 ] + Math.hypot( RP[ k ].x - RP[ k - 1 ].x, RP[ k ].z - RP[ k - 1 ].z ) );
let along = - 1, eyeFloor = 0; // along < 0: on the floor
const onRamp = ( p ) => {

	// The piece of the ramp nearest to where the walker was.
	let k = 0;
	while ( k < RP.length - 2 && along > RL[ k + 1 ] ) k ++;
	let best = null;
	for ( const j of [ k - 1, k, k + 1 ] ) {

		if ( j < 0 || j > RP.length - 2 ) continue;
		const a = RP[ j ], b = RP[ j + 1 ], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot( dx, dz ), t = ( ( p.x - a.x ) * dx + ( p.z - a.z ) * dz ) / ( l * l ), tc = Math.max( 0, Math.min( 1, t ) );
		const off = ( ( p.x - a.x ) * dz - ( p.z - a.z ) * dx ) / l, s = RL[ j ] + tc * l, far = Math.abs( s - along ) + Math.abs( t - tc ) * l;
		if ( ! best || far < best.far ) best = { a, b, dx, dz, l, tc, off, s, far };

	}

	const side = Math.max( - RAMP_WIDTH / 2 + 0.45, Math.min( RAMP_WIDTH / 2 - 0.45, best.off ) );
	along = Math.min( RL[ RL.length - 1 ], best.s );
	p.x = best.a.x + best.dx * best.tc + best.dz / best.l * side; p.z = best.a.z + best.dz * best.tc - best.dx / best.l * side;
	const y = best.a.y + ( best.b.y - best.a.y ) * best.tc;
	if ( along <= 0.02 && best.off * 0 === 0 && p.z > RP[ 0 ].z - 0.01 ) along = - 1; // stepped off its foot
	return y;

};
let rampY = 0;
const keep = ( p ) => {

	if ( along >= 0 ) { rampY = onRamp( p ); return p; }
	// Its foot: a strip 1 m long before its first step.
	if ( Math.abs( p.x - RP[ 0 ].x ) < RAMP_WIDTH / 2 && p.z < RP[ 0 ].z && p.z > RP[ 0 ].z - 1 ) { along = 0.05; rampY = onRamp( p ); return p; }
	const inDoor = Math.abs( p.x ) < 1.25;
	p.z = Math.max( - Z + 0.75, Math.min( inDoor ? Z + 9.4 : Z - 0.75, p.z ) );
	p.x = Math.max( - X + 0.75, Math.min( X - 0.75, p.x ) );
	if ( p.z > Z - 0.75 ) p.x = Math.max( - 1.25, Math.min( 1.25, p.x ) );
	// The first flight's side: a low wall along it.
	if ( p.x > RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4 && p.z < RP[ 0 ].z - 1 ) p.x = RP[ 0 ].x - RAMP_WIDTH / 2 - 0.4;
	for ( const [ x, z, r ] of [ ...POSTS, [ - X, - Z, 1.5 ], [ X, - Z, 1.5 ], [ X, Z, 1.5 ], [ - X, Z, 1.5 ] ] ) { const dx = p.x - x, dz = p.z - z, d = Math.hypot( dx, dz ); if ( d < r ) { const s = r / Math.max( d, 1e-4 ); p.x = x + dx * s; p.z = z + dz * s; } }
	return p;

};
// The steps are taken smoothly: the eye does not jump 15 cm at each.
const smoothFloor = ( x, z ) => { const y = along >= 0 ? rampY : Math.abs( z ) > Z ? 0 : floorAt( x, z ); eyeFloor += ( y - eyeFloor ) * ( along >= 0 ? 1 : 0.18 ); return eyeFloor; };
let fps = null;
function view( name ) { const v = VIEWS[ name ] ?? VIEWS.steps; if ( fps ) { along = - 1; if ( v.pos[ 1 ] > 3 ) { along = 1e3; let best = 1e9; RP.forEach( ( q, k ) => { const d = q.distanceTo( new THREE.Vector3( v.pos[ 0 ], v.pos[ 1 ] - 1.7, v.pos[ 2 ] ) ); if ( d < best ) { best = d; along = RL[ k ]; } } ); } eyeFloor = along >= 0 ? v.pos[ 1 ] - 1.7 : floorAt( v.pos[ 0 ], v.pos[ 2 ] ); rampY = eyeFloor; fps.look( v.pos, v.look ); } else { camera.position.set( ...v.pos ); controls.target.set( ...v.look ); } }
if ( ! params.has( 'orbit' ) ) { controls.enabled = false; fps = createFps( { camera, controls, dom: renderer.domElement, keep, floorAt: smoothFloor } ); }
view( params.get( 'view' ) ?? 'steps' );

const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now(), frames = 0;
renderer.setAnimationLoop( () => {

	const now = performance.now(), dt = ( now - last ) / 1000;
	if ( ! params.has( 'still' ) ) clock += dt;
	last = now;
	// Nothing here moves: the shadow maps are drawn for the first frames, then kept.
	if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) l.shadow.autoUpdate = false; }
	if ( probeDue > 0 && -- probeDue === 0 ) { probe?.capture( scene, [ waterMesh ] ); window.__ix.ready = true; }
	if ( bake.state === 'baking' ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`; }
	bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 9 );
	clockU.value = clock;
	setTime( clock );
	if ( fps ) fps.update( dt );
	kit.update( dt, { move: ! fps } );
	stats.beginFrame();
	renderer.setRenderTarget( null );
	renderer.setMRT( null );
	kit.render();
	stats.endFrame( camera.position.distanceTo( controls.target ) );

} );

void basinK; void APSE; void normalWorld; void float; void kitLens; void halfAt; void H;
window.__ix = { THREE, fps, probe, renderer, scene, camera, controls, kit, post, bake, view, matters: made, ROOM, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) };
