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
//   ?nofly       no mosquito
//   ?notaa       no temporal anti-aliasing
//   ?soft=0.025  how fast the glass's image blurs below the dome (per metre; 0: sharp)
//   ?nodir       the baked light ignores the matters' relief (flat, as before)
//   ?nobeams     no beams in the air; ?fill=1  the baked day light as computed (default 3.4)
//   ?noprobe     no reflections; ?plain  flat colours instead of the matters
//   ?still       the clock stands (for stills and checks)
//   ?notank      the plain glowing pane instead of the tank and the whale
//   ?t=20        start the clock there
//   ?whale=82    put the whale there on its lap, in seconds (82: the middle of the window)
// Controls: click to capture the mouse, the mouse looks, WASD or ZQSD walks,
// the arrows walk and turn, Shift runs. V boards the mosquito (flyer.js).
// window.__ix: renderer, scene, camera, controls, kit, bake, view( name ), ready.
// Event bus: none of its own, a viewing page. The nav (nav.js) waits for __ix.ready.

import * as THREE from 'three/webgpu';
import { positionWorld, positionWorldDirection, vec2, vec3, mix, smoothstep, float, max, min, uniform, atan, fwidth, mx_cell_noise_float, mx_noise_float } from 'three/tsl';
import './nav.js';
import { createMaterial } from '../src/index.js';
import { setTime } from '../src/core/clock.js';
import { createStage } from './scene.js';
import { createStats } from './stats.js';
import { createDemoKit } from './camerakit.js';
import { createVertexBake } from '../src/bake/vertexbake.js';
import { buildBaths, HALL, oculi, STATUE_BAYS } from './thermes/building.js';
import { caustic, createTank } from './thermes/tank.js';
import { createPaintings } from './thermes/paintings.js';
import { createMobile } from './thermes/mobile.js';
import { createProbe } from './thermes/probe.js';
import { createStainedGlass } from './thermes/glass.js';
import { createMosaic, MOSAIC_ALBEDO } from './thermes/mosaic.js';
import { createBeams } from './thermes/beams.js';
import { createDust } from './thermes/dust.js';
import { createStatues } from './thermes/statues.js';
import { createPane } from './thermes/pane.js';
import { createFps, POSTS } from './thermes/fps.js';
import { createMist, createSplash, rippled, streamMaterial } from './thermes/fountain.js';
import { createMosquito } from './vehicles/mosquito.js';
import { createFlyer } from './flyer.js';
import { addFlyHud } from './flyhud.js';
import { createVault, VAULT_ALBEDO } from './thermes/vault.js';
import { createStarGlass, STARGLASS_ALBEDO } from './thermes/starglass.js';

const params = new URLSearchParams( location.search );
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
const PRESETS = {
	// Floor: a warm cream marble. Benches and curb: white Carrara.
	cream: { albedo: [ 0.7, 0.62, 0.5 ], preset: { family: 'stone', mode: 'marble', intent: 'cream marble, honed and worn by feet', color: '#e2d3b6', color2: '#c8b48f', vein_color: '#8c6b47', angle_deg: 20, veins: 0.85, vein_mm: 2.4, grain_mm: 0.8, polish: 0.55, scatter: 0.6, pores: 0.4, color_variation: 0.1, roughness: 0.7, seed: 5 } },
	marble: { albedo: [ 0.68, 0.67, 0.64 ], preset: { family: 'stone', mode: 'marble', intent: 'Carrara marble, polished', color: '#d2d0cb', color2: '#acaba9', vein_color: '#4f4e4e', angle_deg: 35, veins: 0.8, vein_mm: 1.6, grain_mm: 0.5, polish: 1, scatter: 0.6, pores: 0.4, color_variation: 0.08, roughness: 0.7, seed: 2 } },
	// Columns: imperial porphyry, deep purple red with pale crystals.
	porphyry: { albedo: [ 0.3, 0.1, 0.12 ], preset: { family: 'stone', mode: 'granite', intent: 'imperial porphyry: a purple ground, small pale crystals', color: '#6a2230', color2: '#d9bdb6', color3: '#55202a', color4: '#3a141c', grain_mm: 2.2, quartz: 0.05, mica: 0.01, pink: 0.86, polish: 0.8, roughness: 0.7, seed: 4 } },
	// Columns: basalt, near black, honed. Fine grained, a few pale crystals.
	basalt: { albedo: [ 0.08, 0.08, 0.085 ], preset: { family: 'stone', mode: 'granite', intent: 'black basalt, honed', color: '#2b2d30', color2: '#4a4c50', color3: '#1d1f22', color4: '#141517', grain_mm: 1.6, quartz: 0.04, mica: 0.01, pink: 0.85, polish: 0.6, roughness: 0.7, seed: 8 } },
	// The basin: a dark green marble with white veins. With still water over
	// it, a mirror, not a swimming pool.
	verde: { albedo: [ 0.05, 0.08, 0.07 ], preset: { family: 'stone', mode: 'marble', intent: 'verde antico, dark green marble, polished', color: '#16241e', color2: '#0c1512', vein_color: '#c9d2c6', angle_deg: 60, veins: 0.9, vein_mm: 2.2, grain_mm: 0.5, polish: 1, scatter: 0.2, pores: 0.3, color_variation: 0.12, roughness: 0.7, seed: 9 } },
	plaster: { albedo: [ 0.7, 0.63, 0.5 ], preset: { family: 'stone', mode: 'plaster', intent: 'trowelled lime plaster, warm ivory, old', color: '#e0d2b4', color2: '#bfae8a', trowel: 1, trowel_mm: 180, pores: 0.9, polish: 0, roughness: 0.92, color_variation: 0.14, seed: 7 } },
	// The ring beam: gilded.
	gold: { albedo: [ 0.3, 0.22, 0.08 ], preset: { family: 'metal', metal: 'gold', patina: 0, tarnish: 0.1, hammer_depth: 0.12, roughness: 0.2, scratches: 0.45, seed: 4 } },
	terry: { albedo: [ 0.75, 0.72, 0.66 ], preset: { family: 'pile', mode: 'terry', color: '#ebe5d8', color2: '#bdb5a4', tuft_mm: 2.4, row_mm: 2, plies: 2, twist_mm: 2.2, fiber_um: 16, tuft_depth: 0.7, roughness: 0.9, sheen: 0.35, color_variation: 0.1 } },
	// Urns: old hammered bronze.
	bronze: { albedo: [ 0.2, 0.14, 0.08 ], preset: { family: 'metal', metal: 'bronze' } },
	// The dado: an ancient mosaic (thermes/mosaic.js), not a preset.
	mosaic: { albedo: MOSAIC_ALBEDO, make: createMosaic },
};
// Marble carries the building, basalt the columns; gold only on the capitals
// and the dome's ribs.
const USE = { floor: 'cream', dado: 'mosaic', wall: 'plaster', upper: 'plaster', dome: 'plaster', pool: 'verde', curb: 'marble', columns: 'basalt', bases: 'marble', capitals: 'gold', architrave: 'marble', cornice: 'marble', galleryFloor: 'marble', balustrade: 'marble', colonnettes: 'basalt', galleryBeam: 'marble', piers: 'basalt', pierTrim: 'marble', benches: 'marble', towels: 'terry', urns: 'bronze', plinths: 'marble', fountain: 'bronze' };
const made = {};
const matterOf = ( part ) => {

	const key = USE[ part ], p = PRESETS[ key ];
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
	const dark = ray.add( band ).mod( 2 ).abs();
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

	// And along the foot of the wall and of the pool's curb.
	const toWall = float( HALL.R ).sub( r ).max( 0 ), toCurb = r.sub( HALL.pool + 0.5 ).max( 0 );
	contact = contact.mul( toWall.div( 0.5 ).negate().exp().mul( 0.45 ).oneMinus() ).mul( toCurb.div( 0.3 ).negate().exp().mul( 0.5 ).oneMinus() );
	material.colorNode = material.colorNode.mul( tone ).mul( inlay ).mul( joint.mul( 0.6 ).oneMinus() ).mul( contact );
	material.aoNode = ( material.aoNode ?? float( 1 ) ).mul( joint.mul( 0.7 ).oneMinus() ).mul( lip.mul( 0.25 ).oneMinus() );
	material.roughnessNode = mix( material.roughnessNode ?? float( 0.5 ), float( 0.9 ), joint );
	return material;

}

const { parts, pane, water, fountain } = buildBaths();
const spots = [], unbaked = []; // the projectors and what takes reflections but no baked light (thermes/paintings.js)
const baked = [];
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

	const paintings = await createPaintings();
	scene.add( paintings.group );
	Object.assign( made, paintings.materials );
	for ( const m of paintings.baked ) { m.material.shadowSide = THREE.DoubleSide; baked.push( m ); }
	// A projector in each alcove too, on its statue: the figure throws its shadow on the back wall.
	const D = Math.PI / 180, on = ( a, y, r ) => new THREE.Vector3( r * Math.sin( a * D ), y, r * Math.cos( a * D ) );
	if ( ! params.has( 'nostatues' ) ) for ( const a of [ ...STATUE_BAYS.nereid, ...STATUE_BAYS.dolphins ] ) paintings.projector( on( a, 8.0, HALL.R + 0.35 ), on( a, 2.3, HALL.R + 1.5 ), 2.2, 2.2, 8.5 );
	spots.push( ...paintings.lights );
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

// The beams in the steam (thermes/beams.js). ?nobeams: none.
let beams = null;
if ( stained && ! params.has( 'nobeams' ) && ! params.has( 'light' ) ) {

	const o = oculi();
	beams = createBeams( { holes: o.holes, open: [ { c: new THREE.Vector3( 0, HALL.crown, 0 ), r: HALL.oculus } ], toSun, through: ( o, d ) => stained.through( o, d, float( 0.015 ) ) } );
	scene.add( beams.mesh );

}

// Dust that glitters in the beams (thermes/dust.js). ?nodust: none.
const dust = stained && ! params.has( 'nodust' ) && ! params.has( 'light' ) ? createDust( { count: 16000, radius: HALL.R - 0.6, height: 38, toSun, through: ( o, d ) => stained.through( o, d, float( 0.012 ) ) } ) : null;
if ( dust ) scene.add( dust.mesh );

const status = document.createElement( 'div' );
status.style.cssText = 'position:fixed;left:12px;bottom:12px;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
document.body.appendChild( status );

const bake = createVertexBake( renderer, {
	meshes: baked, occluders: [ paneMesh ], maxEdge: 1.0, finalSamples: 160, bounces: 6, tint: stained?.tint ?? null,
	layers: [
		{ name: 'day', sun: { direction: toSun, color: key.color.clone().multiplyScalar( key.intensity ) }, sky: SKY },
		// The tank's light comes through moving water: a slow net of light over the hall.
		{ name: 'glow', emission: 1, modulate: params.has( 'nocaustics' ) ? null : caustic( vec3( positionWorld.x, 0, positionWorld.z.add( positionWorld.y.mul( 0.7 ) ) ).mul( 0.8 ) ).mul( 1.1 ).add( 0.3 ) },
	],
	onDone: ( { seconds, stats } ) => { probeDue = 2; status.textContent = `baked in ${ seconds.toFixed( 1 ) } s, ${ stats.records.toLocaleString() } vertices, ${ stats.sceneTriangles.toLocaleString() } triangles`; },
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
if ( ! params.has( 'nobake' ) || params.has( 'light' ) ) bake.start();

// Reflections: one cube map of the hall, taken when the baked light is in
// (thermes/probe.js). Specular only, on every matter and on the pool's water.
// ?noprobe: none.
let probeDue = 0;
const probe = params.has( 'noprobe' ) || params.has( 'light' ) ? null : createProbe( renderer, {
	position: new THREE.Vector3( 0, 5, 0 ), min: new THREE.Vector3( - HALL.R, 0, - HALL.R ), max: new THREE.Vector3( HALL.R, HALL.crown, HALL.R ),
} );
if ( probe ) for ( const material of [ ...Object.values( made ), ...unbaked, waterMesh.material, ...fountainWater.map( ( m ) => m.material ) ] ) probe.applyTo( material );

// The school of glass fish hung under the dome (thermes/mobile.js). ?nomobile: none.
const mobile = params.has( 'nomobile' ) ? null : createMobile( { probe } );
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
const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { walk: params.has( 'orbit' ), maxSpeed: 3, sun: key, shadows: false, gi: false, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
const { adaptive, lens, post } = kit;

// Walk it like a first-person game (thermes/fps.js): the mouse looks, WASD
// or ZQSD walks, the arrows walk and turn, Shift runs. ?orbit: the kit's
// orbit and walk instead.
if ( ! params.has( 'orbit' ) ) {

	controls.enabled = false;
	fps = createFps( { camera, controls, dom: renderer.domElement } );
	view( params.get( 'view' ) ?? 'hall' );

}

// Speeds of a real mosquito, about 0.1, 0.3 and 0.9 m/s (Shift changes gear):
// seen from 5 cm behind it, more looks supersonic.
// A mosquito to fly (V boards it, V again lands): at its scale the mosaic
// and the towels are landscapes. It waits in the air just inside the door.
let vehicle = null;
if ( ! params.has( 'nofly' ) ) {

	const mosquito = createMosquito();
	scene.add( mosquito.group );
	vehicle = createFlyer( { vehicle: mosquito, camera, controls, dom: renderer.domElement, collider: kit.collider,
		home: new THREE.Vector3( 0.5, 1.5, 19.6 ), options: { name: 'mosquito', maxSpeed: 0.3, minSpeed: 0.003, near: 1.5, turnRate: 1.6, gears: [ 0.3, 1, 3 ], chase: 0.05, chaseMin: 0.01, chaseMax: 1.5 } } );
	addFlyHud( vehicle, { label: 'the mosquito' } );
	// Back on foot where the flight ended.
	vehicle.addEventListener( 'vehicleLeft', () => fps?.land() );

}

const stats = createStats( { renderer, camera, adaptive, post, backend: 'WebGPU' } );
let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now(), frames = 0;
renderer.setAnimationLoop( () => {

	const now = performance.now(), dt = ( now - last ) / 1000;
	if ( ! params.has( 'still' ) ) clock += dt;
	last = now;
	// Two frames after the bake, so the vertices' light is on screen first.
	// Nothing in the hall moves: the sun's shadow map is drawn for the first
	// frames, then kept.
	if ( frames ++ === 8 ) { key.shadow.autoUpdate = false; for ( const l of spots ) l.shadow.autoUpdate = false; }
	if ( probeDue > 0 && -- probeDue === 0 ) { probe?.capture( scene, [ waterMesh ] ); window.__ix.ready = true; }
	if ( bake.state === 'baking' ) { bake.step(); if ( bake.state === 'baking' ) status.textContent = `baking the light ${ Math.floor( bake.progress * 100 ) }%`; }
	// The glow breathes with the water, slowly.
	beams?.update( clock );
	mobile?.update( clock );
	dust?.update( clock );
	// The day layer is lifted above what the bake found: the steam of a bath
	// scatters light that the bake, which only knows surfaces, does not see.
	bake.layers.day.gain.value = + ( params.get( 'fill' ) ?? 4.2 );
	bake.layers.glow.gain.value = params.has( 'still' ) ? 1 : 0.85 + 0.15 * Math.sin( clock * 0.7 ) * Math.sin( clock * 0.23 + 1 );
	setTime( clock );
	tank?.update( clock, params.has( 'still' ) ? 0 : dt, camera.position );
	vehicle?.update( dt, clock ); // while flown it moves the camera
	if ( fps ) { fps.enabled = ! vehicle?.active; fps.update( dt ); }
	kit.update( dt, { move: ! fps && ! vehicle?.active, dist: vehicle?.active ? () => camera.position.distanceTo( controls.target ) : null } );
	stats.beginFrame();
	renderer.setRenderTarget( null );
	renderer.setMRT( null );
	kit.render();
	stats.endFrame( camera.position.distanceTo( controls.target ) );

} );

window.__ix = { THREE, fps, vehicle, probe, tank, renderer, scene, camera, controls, kit, lens, post, bake, view, matters: made, HALL, setTime: ( t ) => { clock = t; }, ready: params.has( 'nobake' ) && ! params.has( 'light' ) };
// `ready` turns true once the light is baked and the reflections are taken:
// tests and the perf tool then measure the finished page, not the bake.
