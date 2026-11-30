// What the temple's two room builders share (thermes/room.js, gallery/world.js).
// A builder makes the room's content only: no renderer of its own, no page, no
// walk, no loop. A page (thermes.js, gallery.js) or a game puts the group in its
// scene and calls frame() once a frame.
//
//   roomFrame( origin )      where the room stands in the world, and the nodes its shaders read
//   createDressing( prepare ) the caller's prepare hook, then what each material must get
//   cloneMatter( material )  a copy of a matter that keeps its lighting hooks
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { cameraPosition, positionWorld, vec3 } from 'three/tsl';

// A room is built in its own frame and its group is then moved to `origin`. Its stored light is keyed
// on its vertices as built (src/bake/records.js reads matrixWorld then), so the bake must see the room
// at its own origin. Its shaders read the room's own positions:
//   position     the fragment, in the room's frame (positionWorld minus origin)
//   eye          the camera, in the room's frame
//   world( n )   a node point of the room's frame, in the world (for the view matrix)
//   point( v )   a Vector3 of the room's frame, as a new world Vector3
//   keep( fn )   a walk rule written in the room's frame, for points of the world (moves p in place)
//   floor( fn )  a floor height ( x, z ) of the room's frame, for the world
// At the origin these are three's own nodes and the rules themselves: the shaders are the same as before.
export function roomFrame( origin = null ) {

	const o = new THREE.Vector3().copy( origin ?? new THREE.Vector3() ), zero = o.lengthSq() === 0;
	const at = zero ? null : vec3( o.x, o.y, o.z );
	return {
		origin: o, zero,
		position: zero ? positionWorld : positionWorld.sub( at ),
		eye: zero ? cameraPosition : cameraPosition.sub( at ),
		world: ( node ) => zero ? node : node.add( at ),
		point: ( v ) => new THREE.Vector3().copy( v ).add( o ),
		keep: ( fn ) => zero ? fn : ( p ) => { p.sub( o ); const out = fn( p ); p.add( o ); return out === p || out === undefined ? p : out; },
		floor: ( fn ) => zero ? fn : ( x, z ) => fn( x - o.x, z - o.z ) + o.y,
	};

}

// The caller's hook on each mesh, and what the builder gives each material after it.
//   kind( object, kind )   names the kind of every mesh under object (first name wins)
//   want( material, fn )   fn( m ) must be done to the material a mesh carries, if that mesh was made with `material`
//   dress( group )         for each mesh not seen yet: prepare( mesh, { name, kind } ), then the wants of its
//                          first material, done once on each material the meshes carry after the hook
// The hook may give a mesh a material of its own (a game lays its paint on a copy). The bake's light and
// the probe's reflections are hooks on the material itself (setupLightMap, setupEnvironment): a copy made
// before them gets them, a copy made after would not. So they are given after the hook.
export function createDressing( prepare = null ) {

	const wants = new Map(), kinds = new Map(), seen = new WeakSet(), given = new WeakMap();
	return {
		kind( object, kind ) { object.traverse( ( o ) => { if ( o.isMesh && ! kinds.has( o ) ) kinds.set( o, kind ); } ); return object; },
		want( material, fn ) { if ( ! material ) return; if ( ! wants.has( material ) ) wants.set( material, [] ); wants.get( material ).push( fn ); },
		dress( group ) {

			const meshes = [];
			group.traverse( ( o ) => { if ( o.isMesh && ! seen.has( o ) ) meshes.push( o ); } );
			for ( const mesh of meshes ) {

				seen.add( mesh );
				const first = mesh.material;
				prepare?.( mesh, { name: mesh.name, kind: kinds.get( mesh ) ?? 'part' } );
				for ( const fn of wants.get( first ) ?? [] ) {

					const m = mesh.material;
					if ( ! given.has( m ) ) given.set( m, new Set() );
					if ( given.get( m ).has( fn ) ) continue;
					given.get( m ).add( fn ); fn( m );

				}

			}

		},
	};

}

// material.clone() copies only the fields the material's class declares. It drops what was added to
// the material itself: infinitex's micro shadows and slope light (src/core/microshadow.js,
// slopelight.js wrap setupLightingModel and setupEnvironment), and a field such as flatShading on a
// MeshBasicNodeMaterial (the mobile's cut glass, thermes/mobile.js: its facets were lost). This copy
// keeps them, so a copied matter looks the same. For a prepare hook that copies materials.
export function cloneMatter( material ) {

	const copy = material.clone();
	for ( const [ k, v ] of Object.entries( material ) ) if ( ! k.startsWith( '_' ) && ! Object.prototype.hasOwnProperty.call( copy, k ) ) copy[ k ] = v;
	copy.userData = { ...material.userData };
	return copy;

}
