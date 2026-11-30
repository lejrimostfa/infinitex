// The gallery's sculpture (gallery/world.js): an inverted pyramid 34 m tall, 13 m wide where it hangs
// from the top's slab, down to one dolphin over the water. Three groups carved apart (assets:
// thermes_cascade_01, 300 000 triangles each) are used twenty-one times, in rings hung one inside the
// other and leaning to the axis. Their figures stay life size: the mass comes from their number.
//
// addSculpture( { group, params, position, asset } ) adds its meshes to `group` and returns its marble.
//   position  the fragment in the room's own frame (temple/roomkit.js roomFrame)
//   asset     ( file ) => the URL of a file of demo/assets/gallery
// ?fullsculpture keeps every piece whole (the films use it).
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mix, mx_noise_float, normalWorld, vec3 } from 'three/tsl';
import { lighter } from '../thermes/lighter.js';
import { ROOM } from './room.js';

// Six million triangles: far too many for the light bake (it returns nothing past about half a
// million). So the sculpture is not baked: the projectors and the sun light it, and a soft light from
// the room stands for what the bake would have gathered (dimmed in the hollows by the screen's ambient
// occlusion, as baked light is). That light is a hook on the material (setupLightMap): `sky` gives it
// to a material, the room gives it again to a copy a prepare hook made (temple/roomkit.js).
export const sculptureSky = ( m ) => { m.setupLightMap = () => new THREE.IrradianceNode( mix( vec3( 0.2, 0.19, 0.2 ), vec3( 0.5, 0.55, 0.66 ), normalWorld.y.mul( 0.5 ).add( 0.5 ) ).mul( 0.45 ) ); return m; };

export async function addSculpture( { group, params, position, asset } ) {

	const { basin } = ROOM, TIP = basin.water + 2.2;
	const stone = new THREE.MeshPhysicalNodeMaterial( { roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.3 } );
	sculptureSky( stone );
	const p = position, cloud = mx_noise_float( p.mul( 0.7 ) ).mul( 0.5 ).add( 0.5 );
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
	// the empty hall.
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
			group.add( mesh );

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
	return stone;

}
