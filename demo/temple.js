// The temple: the baths and the gallery in one walk, joined by a corridor
// (temple/corridor.js). Each room is a world of its own: its renderer, its
// light, its fog, its grade, exactly as its own page has them
// (createBaths, createGallery). The corridor is built in both. Its curve
// hides each room from the other, so one world is drawn at a time:
//   - the visitor starts in the baths. The gallery loads behind, then bakes
//     its light on a small share of each frame
//   - half way down the corridor the walk is handed to the gallery's world,
//     and its picture is faded over the baths' in a second
//   - the bronze doors at the gallery's end stay shut until its light is in. They open by
//     themselves as the visitor comes near; before that a note at the doors says why they are shut
//
//   ?world=gallery   start in the gallery (once it is ready)
// The rooms' own flags apply to both (?steady, ?gait=, ?notaa, ...).
//   ?livebake   bake the light here instead of loading the stored one
// window.__ix: { baths, gallery, corridor, world(): 'baths' | 'gallery', mix, ready, lit, fov, shift, filming }.
// Event bus: 'worldChanged' on window, detail { world }.

import { createBaths } from './thermes.js';
import { createGallery } from './gallery.js';
import { createCorridor, GALLERY_AT } from './temple/corridor.js';

const params = new URLSearchParams( location.search );
// One surface takes the mouse for both worlds: the pointer stays captured across the swap.
const input = document.createElement( 'div' );
input.style.cssText = 'position:fixed;inset:0;z-index:1';
document.body.append( input );
const css = document.createElement( 'style' );
// Each room's buttons (its benchmark, its close-up tour) pose that room's camera: only the buttons of the
// world one is in show (data-world). The bee lives in the baths.
css.textContent = 'body:not(.in-gallery) #ix-bench [data-world=gallery],body.in-gallery #ix-bench [data-world=baths]{display:none!important}body.in-gallery #ix-fly-btn{display:none}body.in-gallery #ix-bench{bottom:12px}canvas{position:fixed;inset:0}#stats,#ix-nav{z-index:3}';
document.head.append( css );

// Each world's light, baked once by tests/bake_export.mjs and kept here: a visit loads it instead of baking.
// A file that is not this scene's (the rooms changed since) is refused and the light is baked live.
const STORED = { baths: new URL( './assets/bake/temple-baths.ixbake', import.meta.url ).href, gallery: new URL( './assets/bake/temple-gallery.ixbake', import.meta.url ).href };
const here = createCorridor( { cap: 'end' } ), there = createCorridor( { origin: GALLERY_AT, cap: 'start' } );
const baths = { name: 'baths', corridor: here, shift: GALLERY_AT.clone(), api: await createBaths( { params, input, shell: false, extra: here, stored: STORED.baths } ) };
const gallery = { name: 'gallery', corridor: there, shift: GALLERY_AT.clone().negate(), api: null };
baths.other = gallery; gallery.other = baths;
// A film poses the cameras itself (window.__ix.filming = true): then neither world walks.
let filming = false;
const hold = ( w, on ) => { w.api.live.walk = on && ! filming; };
hold( baths, true );

// The gallery is built once the baths stand, and bakes once they are lit.
gallery.api = await createGallery( { params, input, shell: false, extra: there, stored: STORED.gallery } );
Object.assign( gallery.api.live, { walk: false, draw: false, bake: false } );
const top = gallery.api.renderer.domElement, under = baths.api.renderer.domElement;
for ( const w of [ baths, gallery ] ) for ( const b of [ w.api.bench, w.api.tour ] ) for ( const el of [ b.button, b.panel ] ) el.dataset.world = w.name;
top.style.opacity = 0; top.style.visibility = 'hidden';

const MID = here.length / 2, DOORS = here.doors.at;
// One line for both rooms: what is still loading.
const status = document.createElement( 'div' );
status.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:3;font:12px ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.82);padding:6px 9px;border-radius:6px';
document.body.append( status );
// At the shut doors: why they are shut. They open by themselves.
const hint = document.createElement( 'div' );
hint.style.cssText = 'position:fixed;left:50%;top:20%;transform:translateX(-50%);z-index:3;max-width:min(460px,calc(100vw - 32px));text-align:center;font:14px/1.4 system-ui,sans-serif;color:#e8e6e3;background:rgba(16,17,20,.86);border:1px solid #2a2c31;padding:9px 14px;border-radius:8px;display:none;pointer-events:none';
document.body.append( hint );
let active = baths, mix = 0, doors = 0;

// The camera of the world that is not walked follows the other's, in its own frame.
function follow( w ) {

	const from = w.other.api, to = w.api;
	to.camera.position.copy( from.camera.position ).sub( w.other.shift );
	to.camera.quaternion.copy( from.camera.quaternion );
	to.controls.target.copy( from.controls.target ).sub( w.other.shift );
	if ( to.camera.fov !== from.camera.fov ) { to.camera.fov = from.camera.fov; to.camera.updateProjectionMatrix(); }

}

// Each room has its own field of view (62 and 50 degrees): the corridor goes from one to the other.
const FOV = { baths: baths.api.camera.fov, gallery: gallery.api.camera.fov };
function lens( w, s ) {

	const k = s === null ? ( w === baths ? 0 : 1 ) : Math.min( 1, Math.max( 0, ( s - 8 ) / ( here.length - 16 ) ) ), e = k * k * ( 3 - 2 * k ), fov = FOV.baths + ( FOV.gallery - FOV.baths ) * e;
	if ( w.api.gaze ) { if ( Math.abs( w.api.gaze.ownFov - fov ) > 1e-3 ) w.api.gaze.ownFov = fov; return; } // its natural zoom narrows from there (src/camera/gaze.js)
	if ( Math.abs( w.api.camera.fov - fov ) > 1e-3 ) { w.api.camera.fov = fov; w.api.camera.updateProjectionMatrix(); }

}

// Nor can it be boarded from the gallery (V there would fly it unseen in the baths).
if ( baths.api.vehicle ) baths.api.vehicle.canBoard = () => active === baths;

function swap( to ) {

	to.api.fps.adopt( active.api.fps.state(), active.shift );
	if ( filming ) follow( to ); // a film poses the cameras itself: the walker's own head is not where the camera looks
	hold( active, false ); hold( to, true );
	active = to;
	document.body.classList.toggle( 'in-gallery', to === gallery );
	dispatchEvent( new CustomEvent( 'worldChanged', { detail: { world: to.name } } ) );

}

// Once a frame, from the baths' loop (it always runs).
baths.api.live.onFrame = ( dt ) => {

	const lit = gallery.api.ready, part = ( w ) => w.api.ready ? 'lit' : w.api.bake.state === 'baking' ? `baking ${ Math.floor( w.api.bake.progress * 100 ) }%` : 'loading';
	status.textContent = lit ? '' : `baths ${ part( baths ) }, gallery ${ part( gallery ) }`; status.style.display = lit ? 'none' : 'block';
	// The gallery bakes when the baths are lit. Behind their picture it takes a small share of the frame.
	gallery.api.live.bake = baths.api.ready;
	if ( gallery.api.bake.state === 'baking' ) gallery.api.bake.frameMs = + ( params.get( 'behind' ) ?? 8 );

	const s = active.corridor.along( active.api.camera.position );
	lens( active, s );
	// The walk changes world half way down, once the gallery can be shown (a metre of slack each way).
	// The bee lives in the baths only: while it is flown the world does not change, and the corridor's
	// far end there (its doors, a blind wall behind them) stops it. Changing world under it froze the
	// page for a second and left the keys flying a bee no longer shown.
	if ( s !== null && ! baths.api.vehicle?.active ) {

		if ( active === baths && lit && s > MID + 1 ) swap( gallery );
		else if ( active === gallery && s < MID - 1 ) swap( baths );

	}

	// The picture follows in a second.
	const want = active === gallery ? 1 : 0;
	mix += Math.sign( want - mix ) * Math.min( Math.abs( want - mix ), dt / 1.0 );
	baths.api.live.draw = mix < 1; gallery.api.live.draw = mix > 0;
	top.style.visibility = mix > 0 ? 'visible' : 'hidden'; top.style.opacity = mix * mix * ( 3 - 2 * mix );
	under.style.visibility = mix < 1 ? 'visible' : 'hidden';
	if ( mix > 0 && mix < 1 ) follow( active.other );

	// The doors open as the visitor comes within 9 m of them, if the gallery is lit. They stay open.
	const near = s !== null && Math.abs( s - DOORS ) < 9;
	hint.style.display = near && ! lit ? 'block' : 'none';
	if ( near && ! lit ) hint.textContent = `These doors open by themselves once the gallery behind them is lit (${ part( gallery ) }).`;
	if ( lit && ( near || doors > 0 ) ) doors = Math.min( 1, doors + dt / 2.8 );
	here.doors.set( doors ); there.doors.set( doors );

};

// ?world=gallery: straight to the gallery when it is lit (for checks).
if ( params.get( 'world' ) === 'gallery' ) {

	const wait = setInterval( () => { if ( ! gallery.api.ready ) return; clearInterval( wait ); doors = 1; const p = there.at( here.length + 3, 0, 1.7 ); gallery.api.fps.look( [ p.x, p.y, p.z ], [ 0, 4, 0 ] ); hold( baths, false ); hold( gallery, true ); active = gallery; mix = 1; document.body.classList.add( 'in-gallery' ); }, 200 );

}

window.__ix = { baths: baths.api, gallery: gallery.api, corridor: here, world: () => active.name, fov: FOV, shift: GALLERY_AT, renderers: [ baths.api.renderer, gallery.api.renderer ],
	get filming() { return filming; }, set filming( on ) { filming = on; hold( active, true ); hold( active.other, false ); }, get mix() { return mix; }, get fps() { return active.api.fps; }, get camera() { return active.api.camera; }, get renderer() { return active.api.renderer; },
	get ready() { return baths.api.ready; }, get lit() { return gallery.api.ready; } };
