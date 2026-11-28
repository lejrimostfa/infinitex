// A honeybee worker (Apis mellifera) built in code, the flyer of the Knit,
// Character and Room demos (demo/flyer.js). About 6.5 mm long, half the
// real size: it can go from a window to one stitch of a sweater.
//   body     three shapes from functions (beebody.js), in the Infinitex
//            bee cuticle: punctures, hair sockets, a polygonal net up
//            close, amber bands and overlapping plates on the abdomen
//   fur      about 14 000 real hairs (beefur.js), golden on the thorax,
//            in pale bands on the abdomen, dusted with pollen
//   eyes     the Infinitex insect eye (insect.js), large dark ovals
//   wings    two veined pairs that beat as a blurred fan (beewings.js)
//   limbs    six jointed legs, elbowed antennae, a tongue, a sting
//            (beelimbs.js); the hind legs carry two pollen loads
//   life     it hangs nose up while it hovers and levels out with speed;
//            the legs fold back in flight and reach out near a surface,
//            where the tongue comes out; the abdomen pumps, the head
//            looks around, the antennae scan
// Local frame: +Z forward, +Y up, origin at the thorax.
// pose( t, flight, beat, { reach } ): t seconds, flight 0 hovering .. 1
// full speed, beat 0 wings folded, reach 0..1 how close the surface ahead
// is (the flyer gives it). Every mesh has userData.owner = the group
// (collide.js, skip). ?beestats in the URL logs triangles and draws.
// Event bus: none, a model driven by the flyer.

import * as THREE from 'three/webgpu';
import { addEyes, finish } from './insect.js';
import { THORAX, HEAD, ABDOMEN, partGeometry, createCuticles } from './beebody.js';
import { createFur } from './beefur.js';
import { createRig, addLegs, addHeadParts } from './beelimbs.js';
import { createWings } from './beewings.js';

const MM = 0.5e-3; // meters per bee millimetre: a real bee's sizes, built at half
const ease = ( x, a, b ) => { const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ); return t * t * ( 3 - 2 * t ); };

// Deterministic random numbers (the same bee on every visit).
function rng( seed ) {

	let s = seed >>> 0;
	return () => ( s = ( Math.imul( s, 1664525 ) + 1013904223 ) >>> 0 ) / 4294967296;

}

export function createBee( { pollen = 0.35 } = {} ) {

	const group = new THREE.Group();
	group.name = 'bee';
	const body = new THREE.Group(); // tilts as a whole: nose up while hovering
	group.add( body );
	const cuticle = createCuticles( MM ), rand = rng( 417 );

	const thorax = new THREE.Mesh( partGeometry( THORAX, 36, 40, MM ), cuticle.plain.material );
	const head = new THREE.Mesh( partGeometry( HEAD, 28, 36, MM ), cuticle.plain.material );
	head.position.set( 0, - 0.15 * MM, 2.85 * MM );
	const abdomen = new THREE.Mesh( partGeometry( ABDOMEN, 84, 40, MM ), cuticle.plates.material );
	abdomen.position.set( 0, - 0.25 * MM, - 1.85 * MM );
	body.add( thorax, head, abdomen );
	const eyes = addEyes( head, { r: 0.72 * MM, scale: [ 0.5, 1.25, 0.85 ], at: [ 1.22 * MM, 0.2 * MM, 0.12 * MM ],
		preset: { color: '#2a1c12', color2: '#4a3a20', color3: '#060403', seed: 9 } } );

	const furs = [
		[ thorax, createFur( THORAX, 9000, MM, rand, { comb: [ 0, - 0.12, - 0.45 ], splay: 0.75, bend: 0.9 } ) ],
		[ head, createFur( HEAD, 2400, MM, rand, { comb: [ 0, - 0.3, 0.25 ], long: [ 0.8, 1.5 ], width: 0.017, splay: 0.55, bend: 0.8 } ) ],
		[ abdomen, createFur( ABDOMEN, 3200, MM, rand, { comb: [ 0, - 0.25, - 1.1 ], long: [ 0.6, 1.25 ], width: 0.017, splay: 0.3, bend: 0.4 } ) ],
	];
	for ( const [ part, fur ] of furs ) { part.add( fur ); fur.userData.pollen.value = pollen; }

	const rig = createRig( MM, cuticle.plain.material );
	const legs = addLegs( rig ), headParts = addHeadParts( rig, head, abdomen, ABDOMEN.lenV );
	const pollenMat = new THREE.MeshStandardNodeMaterial( { color: 0xe08a12, roughness: 0.95 } );
	const loads = legs.baskets.map( ( bone ) => {

		const load = new THREE.Mesh( new THREE.SphereGeometry( 1, 14, 10 ).scale( 0.62 * MM, 0.36 * MM, 0.46 * MM ), pollenMat );
		load.visible = pollen > 0.02;
		rig.ride( bone, load );
		body.add( load );
		return load;

	} );
	body.add( rig.build() );

	const wings = createWings( MM, { freq: 29 } );
	body.add( wings.group );
	finish( body, group, [ ...wings.clear, ...furs.map( ( f ) => f[ 1 ].material ) ] );

	// Eased state: the pose follows its targets, it never snaps.
	const st = { flight: 0, beat: 1, reach: 0, feed: 0, last: null };

	function pose( t, flight = 0, beat = 1, { reach = 0 } = {} ) {

		const dt = st.last === null ? 1 : Math.min( 0.1, Math.max( 0, t - st.last ) );
		st.last = t;
		const k = 1 - Math.exp( - dt * 8 );
		st.flight += ( flight - st.flight ) * k;
		st.beat += ( beat - st.beat ) * k;
		st.reach += ( reach * ( 1 - ease( flight, 0.3, 0.8 ) ) - st.reach ) * ( 1 - Math.exp( - dt * 3 ) );
		st.feed += ( ease( st.reach, 0.75, 1 ) - st.feed ) * ( 1 - Math.exp( - dt * 2.5 ) );

		wings.beat( t, st.beat );
		const fast = ease( st.flight, 0.05, 0.6 ) * ( 1 - st.reach );
		legs.pose( t, 1 - fast - st.reach * ( 1 - fast ), fast, st.reach * ( 1 - fast ), 1 - 0.5 * fast );
		headParts( t, 1, st.feed );
		rig.update();

		// The abdomen pumps (faster while the wings beat) and trails in flight.
		const pump = Math.sin( t * ( 3.2 + 2.3 * st.beat ) );
		abdomen.rotation.x = - 0.22 + 0.16 * fast + pump * 0.022 + Math.sin( t * 0.9 ) * 0.012;
		abdomen.rotation.y = Math.sin( t * 0.7 + 1 ) * 0.02;
		abdomen.scale.set( 1 + pump * 0.008, 1 + pump * 0.008, 1 - pump * 0.014 );
		// The head looks around, with a quick glance now and then; it bows to feed.
		const glance = Math.max( 0, Math.sin( t * 0.47 + 0.6 ) ) ** 30;
		head.rotation.set( 0.3 + Math.sin( t * 0.9 + 1 ) * 0.05 + st.reach * 0.2 + st.feed * 0.1, Math.sin( t * 0.63 ) * 0.07 + glance * 0.12, Math.sin( t * 0.41 + 2 ) * 0.05 - glance * 0.1 );
		// Nose up while hovering (rotation.x < 0), level at speed.
		body.rotation.x = - 0.34 * st.beat * ( 1 - ease( st.flight, 0.05, 0.7 ) ) * ( 1 - 0.7 * st.reach ) + st.flight * 0.05;

	}

	pose( 0 );
	st.last = null;

	if ( typeof location !== 'undefined' && new URLSearchParams( location.search ).has( 'beestats' ) ) {

		let tris = 0, draws = 0;
		group.traverse( ( o ) => {

			if ( ! o.isMesh ) return;
			const g = o.geometry, n = ( g.index ? g.index.count : g.attributes.position.count ) / 3;
			tris += n * ( o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1 );
			draws ++;

		} );
		console.warn( `[beestats] ${ Math.round( tris ) } triangles, ${ draws } draws` );

	}

	return { group, pose, ix: eyes, cuticle, loads, length: 13 * MM, radius: 4 * MM, wantsReach: true };

}
