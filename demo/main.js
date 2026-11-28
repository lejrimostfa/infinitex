// Knit demo: a mannequin in a knitted sweater, with fuzz shells.
// Panel, stats, SSAO, film and the loop live in app.js.
// URL flags: ?webgl (WebGL2 backend), ?nofuzz, ?film (recorder mode),
// ?nofly (no bee). The bee (vehicles/bee.js) hovers in
// front of the chest, off the film's path; V or the panel button flies it (flyer.js, flyhud.js).
// Play the tour (bottom left, ?tour starts it): keys in tours/knit.js, run by app.js.

import './nav.js';
import { createMaterial } from '../src/index.js';
import { createScene } from './scene.js';
import { createFilm } from './film.js';
import { startApp } from './app.js';
import { addCharacterPicker } from './charpick.js';
import { createBee } from './vehicles/bee.js';
import { createFlyer, BEE_FLIGHT } from './flyer.js';
import { addFlyHud } from './flyhud.js';
import { TOURS } from './tours/knit.js';

const params = new URLSearchParams( location.search );
addCharacterPicker( 'concept' );
const forceWebGL = params.has( 'webgl' );
document.body.classList.toggle( 'film', params.has( 'film' ) );

const ix = createMaterial( { family: 'knit' } );
const ctx = await createScene( { forceWebGL, knitMaterial: ix.material } );
const { scene, camera, meshes, mannequin, swatch } = ctx;
const fuzz = params.has( 'nofuzz' ) ? [] : [ ...meshes, swatch ].map( ( m ) => ix.createFuzz( m ) );
const torso = meshes[ 0 ];
const { segS, segT } = torso.geometry.userData.grid;
const idx = Math.round( segS * 0.36 ) * ( segT + 1 ) + Math.round( segT * 0.45 ); // mid chest, front
const film = createFilm( {
	camera, scene,
	anchor: { mesh: torso, tri: [ idx, idx + 1, idx + segT + 1 ], uvName: 'uv', outward: new ctx.THREE.Vector3( 0, 0, 1 ) },
	farTarget: new ctx.THREE.Vector3( 0, 1.12, 0 ), farDir: new ctx.THREE.Vector3( 0.38, 0.14, 1 ).normalize(),
} );
ctx.gate.fuzz = fuzz;
ctx.gate.ix = ix;

// Not in film mode: the recorder's shots stay as they were.
let vehicle = null;
if ( ! params.has( 'film' ) && ! params.has( 'nofly' ) ) {

	const bee = createBee();
	scene.add( bee.group );
	ctx.gate.hide.push( bee.group );
	vehicle = createFlyer( { vehicle: bee, camera, controls: ctx.controls, dom: ctx.renderer.domElement,
		home: new ctx.THREE.Vector3( - 0.1, 1.36, 0.3 ), options: { ...BEE_FLIGHT } } ); // slow: it is 6.5 mm long
	vehicle.yaw = Math.PI; // facing the chest: boarding shows the sweater ahead
	addFlyHud( vehicle, { label: 'the bee' } );

}

startApp( { ctx, ix, meshes, fuzz, film, animate: ( t ) => mannequin.animate( t ), params, vehicle, tour: TOURS.mannequin } );
