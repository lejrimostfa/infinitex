// The temple's two rooms as a game builds them (a check of the room builders, tests/rooms_check.mjs):
// one renderer, one scene, the baths' group at the origin and the gallery's at GALLERY_AT, each with
// its corridor and its stored light, one room shown at a time. The page is what a game does, minus
// the game: it applies the shown room's look, gives the kit its grade, walks with the room's rules.
//
//   ?room=gallery | baths   the room shown (default gallery)
//   ?at=zero                the gallery built at the origin instead of GALLERY_AT (the same picture is expected)
//   ?bathsat=-40,0,-7.946   the baths moved there instead of the origin (a check of their own frame)
//   ?cloned                 the prepare hook gives every mesh its own copy of its material (temple/roomkit.js cloneMatter)
//   ?plainclone             the same with material.clone(): it drops the matters' own lighting hooks (to see what that costs)
//   ?view=door              a preset view of the shown room
// The rooms' flags apply (?still, ?notaa, ?fullres, ...).
// window.__ix: { ready, baths, gallery, room, view( name ), prepared: { meshes, kinds }, renderer, camera, kit }.
// Event bus: none; the rooms call back once lit (onLit).

import * as THREE from 'three/webgpu';
import { createStage } from './scene.js';
import { createDemoKit } from './camerakit.js';
import { createFps, FPS_LENS } from './thermes/fps.js';
import { buildBathsRoom } from './thermes/room.js';
import { buildGalleryRoom } from './gallery/world.js';
import { createCorridor, GALLERY_AT } from './temple/corridor.js';
import { cloneMatter } from './temple/roomkit.js';

const params = new URLSearchParams( location.search );
const STORED = { baths: new URL( './assets/bake/temple-baths.ixbake', import.meta.url ).href, gallery: new URL( './assets/bake/temple-gallery.ixbake', import.meta.url ).href };
const prepared = { meshes: 0, kinds: {} };
const copy = params.has( 'cloned' ) ? cloneMatter : params.has( 'plainclone' ) ? ( m ) => m.clone() : null;
// What a game's hook does: here, count the meshes and (?cloned) give each its own material.
const prepare = ( mesh, { kind } ) => { prepared.meshes ++; prepared.kinds[ kind ] = ( prepared.kinds[ kind ] ?? 0 ) + 1; if ( copy ) mesh.material = copy( mesh.material ); };

const { renderer, scene, camera, controls, floor } = await createStage( { forceWebGL: false } );
floor.visible = false;
scene.environment = null;
for ( const o of [ ...scene.children ] ) if ( o.isDirectionalLight ) scene.remove( o );

// Each room in its own frame, the corridor built in both (temple/corridor.js); the doors stand open.
const here = createCorridor( { cap: 'end' } ), there = createCorridor( { origin: GALLERY_AT, cap: 'start' } );
here.doors.set( 1 ); there.doors.set( 1 );
const bathsAt = params.get( 'bathsat' )?.split( ',' ).map( Number );
const baths = await buildBathsRoom( { renderer, params, extra: here, stored: STORED.baths, prepare, origin: bathsAt ? new THREE.Vector3( ...bathsAt ) : null } );
const gallery = await buildGalleryRoom( { renderer, params, extra: there, stored: STORED.gallery, prepare, origin: params.get( 'at' ) === 'zero' ? null : GALLERY_AT } );
scene.add( baths.group, gallery.group );

// The shown room's look on the scene and the renderer, its grade in the kit.
const room = params.get( 'room' ) === 'baths' ? baths : gallery, { look } = room;
renderer.toneMappingExposure = look.exposure;
camera.far = look.far; camera.fov = look.fov; camera.updateProjectionMatrix();
scene.background = null; scene.backgroundNode = look.backgroundNode; scene.fog = look.fog;
const kit = createDemoKit( { renderer, scene, camera, controls, params, options: { ...FPS_LENS, walk: false, maxSpeed: 3, sun: room.key, shadows: false, gi: false, grade: look.grade, adaptiveOptions: { min: 0.5, downMs: 22, upMs: 14, step: 0.125 }, taa: ! params.has( 'notaa' ), maxPixelRatio: + ( params.get( 'dpr' ) ?? 1.25 ) } } );
if ( kit.post?.scenePass ) baths.sceneDepth.set( kit.post.scenePass.renderTarget.depthTexture );
controls.enabled = false;
const fps = createFps( { camera, controls, dom: renderer.domElement, keep: room.keep, floorAt: room.floorAt, feel: 0 } );
const view = ( name ) => { const v = room.views[ name ] ?? Object.values( room.views )[ 0 ]; room.place( v.pos ); fps.look( v.pos, v.look ); };
view( params.get( 'view' ) ?? ( room === baths ? 'hall' : 'steps' ) );

// The rooms are lit one after the other, each shown alone: a room's probe must see only itself.
const order = [ baths, gallery ];
const api = { ready: false, baths, gallery, room, view, prepared, renderer, camera, kit, GALLERY_AT };
window.__ix = api;
let clock = + ( params.get( 't' ) ?? 0 ), last = performance.now(), settling = false;
renderer.setAnimationLoop( ( stamp ) => {

	const now = stamp ?? performance.now(), dt = Math.max( 0, now - last ) / 1000;
	if ( ! params.has( 'still' ) ) clock += dt;
	last = now;
	const current = order.find( ( r ) => ! r.lit ) ?? room;
	for ( const r of order ) r.group.visible = r === current;
	current.frame( clock, dt, camera, scene );
	if ( ! settling && order.every( ( r ) => r.lit ) ) { settling = true; renderer.backend.device.queue.onSubmittedWorkDone().then( () => { api.ready = true; } ); }
	fps.update( dt );
	kit.update( dt, { move: false } );
	renderer.setRenderTarget( null );
	renderer.setMRT( null );
	if ( current === room ) kit.render();

} );
