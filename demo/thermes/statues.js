// The baths' sculptures: marble groups generated once (Meshy, from one
// concept image each) and set round the hall, each on a marble drum.
//   nereid    a sea nymph holding a shell, 3.8 m: in the alcoves either
//             side of the door, the second mirrored
//   dolphins  dolphins leaping from a wave, 3.2 m: in the alcoves on the
//             hall's cross axis, the second mirrored
// Files in demo/assets/thermes/ (not in the repository: see docs/thermes.md).
// A missing file is skipped, the page still runs.
// They take a statuary marble from the page instead of their generated
// texture, and they are baked with the building. Each copy has its own geometry: the bake writes the record
// of each vertex into it.
//
// statueTargets(): where the gaze settles, one per figure (src/camera/gaze.js).
// Event bus: none.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HALL, STATUE_BAYS } from './building.js';

const DEG = Math.PI / 180;
const SETS = [
	{ file: 'thermes_nereid_01.glb', height: 3.8, drum: 0.8, at: STATUE_BAYS.nereid, r: HALL.R + 1.5 },
	{ file: 'thermes_dolphins_01.glb', height: 3.2, drum: 0.9, at: STATUE_BAYS.dolphins, r: HALL.R + 1.5 },
];

// Where the visitor's gaze settles (src/camera/gaze.js): each figure, not its drum.
export function statueTargets() {

	return SETS.flatMap( ( set ) => set.at.map( ( deg ) => ( {
		name: set.file.replace( /^thermes_|_01\.glb$/g, '' ),
		center: new THREE.Vector3( set.r * Math.sin( deg * DEG ), set.drum + set.height / 2, set.r * Math.cos( deg * DEG ) ),
		radius: set.height / 2,
	} ) ) );

}

// The models of demo/assets/thermes, resolved by Vite (dev and build).
const FILES = import.meta.glob( '../assets/thermes/*.glb', { query: '?url', import: 'default', eager: true } );

export async function createStatues( { material } ) {

	const group = new THREE.Group();
	group.name = 'statues';
	const baked = [];
	const loader = new GLTFLoader();
	for ( const set of SETS ) {

		let gltf;
		try { gltf = await loader.loadAsync( FILES[ '../assets/thermes/' + set.file ] ); } catch { console.warn( 'baths: no ' + set.file ); continue; }
		const source = [];
		gltf.scene.updateMatrixWorld( true );
		gltf.scene.traverse( ( o ) => { if ( o.isMesh ) source.push( o ); } );
		const box = new THREE.Box3().setFromObject( gltf.scene ), size = box.getSize( new THREE.Vector3() ), mid = box.getCenter( new THREE.Vector3() );
		const s = set.height / size.y;
		set.at.forEach( ( deg, k ) => {

			const a = deg * DEG, foot = new THREE.Vector3( set.r * Math.sin( a ), 0, set.r * Math.cos( a ) );
			// The drum it stands on.
			const drum = new THREE.Mesh( new THREE.CylinderGeometry( size.x * s * 0.46, size.x * s * 0.5, set.drum, 40, 3 ), material );
			drum.position.copy( foot ).setY( set.drum / 2 );
			drum.geometry.computeTangents();
			group.add( drum ); baked.push( drum );
			for ( const m of source ) {

				const g = m.geometry.clone().applyMatrix4( m.matrixWorld );
				g.translate( - mid.x, - box.min.y, - mid.z );
				if ( ! g.attributes.tangent ) g.computeTangents();
				const copy = new THREE.Mesh( g, material );
				copy.scale.set( k === 1 ? - s : s, s, s ); // the second of a pair is mirrored
				copy.position.copy( foot ).setY( set.drum );
				copy.rotation.y = a + Math.PI; // facing the middle of the hall
				group.add( copy ); baked.push( copy );

			}

		} );

	}

	for ( const m of baked ) { m.name = 'statue'; m.castShadow = m.receiveShadow = true; m.updateMatrixWorld( true ); }
	group.updateMatrixWorld( true );
	return { group, baked };

}
