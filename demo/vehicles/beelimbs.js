// The limbs of the bee (bee.js): legs, antennae, tongue and sting.
//   rig      a small tree of bones. Every limb segment is one instance of
//            the same spindle, so the 31 segments are one draw
//   legs     three pairs, four segments each (femur, tibia, basitarsus,
//            tarsus). The hind tibia is wide and flat: it carries the
//            pollen. A pose is six angles per pair, in degrees:
//            [ swing back, femur up, knee, basitarsus, tarsus, splay ]
//   poses    hover (hanging, half folded), fly (tucked back along the
//            body), reach (spread forward and down, to land). The legs
//            are a mix of the three, plus a slow idle motion
//   antennae elbowed, they scan slowly and flick now and then
//   tongue   folded back under the head, it swings out to feed
// Sizes in bee millimetres, scaled by `unit` (meters per bee millimetre).
// Event bus: none. bee.js calls pose() then rig.update() every frame.

import * as THREE from 'three/webgpu';

const DEG = Math.PI / 180;

// A unit spindle along +X: length 1, radius 1 at the base, thinner at the
// end, both ends closed. uvs in meters for a segment about 1 mm long.
function spindle( unit ) {

	const pts = [];
	for ( let i = 0; i <= 10; i ++ ) {

		const t = i / 10;
		pts.push( new THREE.Vector2( ( 1 - 0.35 * t ) * Math.sqrt( Math.max( 0, 1 - ( 2 * t - 1 ) ** 6 ) ), t ) );

	}

	const g = new THREE.LatheGeometry( pts, 8 ).rotateZ( - Math.PI / 2 );
	const uv = g.attributes.uv;
	for ( let i = 0; i < uv.count; i ++ ) uv.setXY( i, uv.getX( i ) * 0.9 * unit, uv.getY( i ) * 1.5 * unit );
	g.computeVertexNormals();
	g.computeTangents();
	return g;

}

export function createRig( unit, material ) {

	const bones = [], rods = [], follow = [];
	const world = new Map(), I = new THREE.Matrix4(), M = new THREE.Matrix4(), SC = new THREE.Matrix4();
	const rig = {

		// A bone under `parent`: another bone, a scene object that is a
		// direct child of the body (the head, the abdomen), or nothing.
		bone( parent, x = 0, y = 0, z = 0 ) {

			const b = new THREE.Object3D();
			b.position.set( x * unit, y * unit, z * unit );
			b.rotation.order = 'YZX';
			b.userData.parent = parent ?? null;
			bones.push( b );
			world.set( b, new THREE.Matrix4() );
			return b;

		},

		// A segment along the bone's +X: len long, r thick (rz: its width
		// when the segment is flat).
		rod( bone, len, r, rz = r ) { rods.push( { bone, len: len * unit, r: r * unit, rz: rz * unit } ); },

		// A scene object (a pollen load) that rides a bone.
		ride( bone, object ) { object.matrixAutoUpdate = false; follow.push( { bone, object } ); },

		build() {

			rig.mesh = new THREE.InstancedMesh( spindle( unit ), material, rods.length );
			rig.mesh.frustumCulled = false;
			rig.mesh.castShadow = rig.mesh.receiveShadow = true;
			rig.update();
			return rig.mesh;

		},

		// Bones in creation order: a parent always comes before its children.
		update() {

			for ( const b of bones ) {

				b.updateMatrix();
				const p = b.userData.parent;
				let pm = I;
				if ( p ) { if ( world.has( p ) ) pm = world.get( p ); else { p.updateMatrix(); pm = p.matrix; } }
				world.get( b ).multiplyMatrices( pm, b.matrix );

			}

			rods.forEach( ( { bone, len, r, rz }, i ) => rig.mesh.setMatrixAt( i, M.multiplyMatrices( world.get( bone ), SC.makeScale( len, r, rz ) ) ) );
			rig.mesh.instanceMatrix.needsUpdate = true;
			for ( const { bone, object } of follow ) object.matrix.copy( world.get( bone ) );

		},

	};
	return rig;

}

const POSES = {
	hover: [ [ - 50, - 25, - 95, 30, 15, 10 ], [ 10, - 30, - 82, 26, 15, 6 ], [ 58, - 30, - 58, 22, 14, 4 ] ],
	fly: [ [ - 28, - 36, - 122, 40, 10, 18 ], [ 36, - 42, - 104, 34, 10, 14 ], [ 70, - 36, - 74, 26, 10, 8 ] ],
	reach: [ [ - 62, - 14, - 58, 24, 20, 0 ], [ - 2, - 20, - 64, 26, 20, 0 ], [ 44, - 24, - 60, 26, 16, 0 ] ],
};
const LEGS = [
	{ at: [ 0.75, - 1.35, 0.9 ], len: [ 1.5, 1.3, 0.8, 0.9 ] },
	{ at: [ 0.9, - 1.5, 0 ], len: [ 1.8, 1.7, 1.0, 1.0 ] },
	{ at: [ 0.8, - 1.35, - 0.9 ], len: [ 2.2, 2.6, 1.5, 1.1 ] },
];

// The six legs on the rig. Returns { pose( t, hover, fly, reach, live ),
// baskets: the two bones of the pollen loads }.
export function addLegs( rig ) {

	const legs = [], baskets = [];
	LEGS.forEach( ( L, pair ) => {

		for ( const sx of [ 1, - 1 ] ) {

			const side = rig.bone( null ); // mirrors the left legs
			side.scale.x = sx;
			const hip = rig.bone( side, ...L.at ), knee = rig.bone( hip, L.len[ 0 ] ), ankle = rig.bone( knee, L.len[ 1 ] ), toe = rig.bone( ankle, L.len[ 2 ] );
			const hind = pair === 2;
			rig.rod( hip, L.len[ 0 ] * 1.04, 0.22, 0.19 );
			rig.rod( knee, L.len[ 1 ] * 1.04, hind ? 0.2 : 0.15, hind ? 0.36 : 0.16 );
			rig.rod( ankle, L.len[ 2 ] * 1.05, hind ? 0.17 : 0.11, hind ? 0.27 : 0.1 );
			rig.rod( toe, L.len[ 3 ], 0.075 );
			legs.push( { pair, sx, b: [ hip, knee, ankle, toe ] } );
			if ( hind ) baskets.push( rig.bone( knee, L.len[ 1 ] * 0.55, 0.12, 0 ) );

		}

	} );

	const a = [ 0, 0, 0, 0, 0, 0 ];
	function pose( t, hover, fly, reach, live ) {

		for ( const { pair, sx, b } of legs ) {

			const H = POSES.hover[ pair ], F = POSES.fly[ pair ], R = POSES.reach[ pair ];
			for ( let i = 0; i < 6; i ++ ) a[ i ] = H[ i ] * hover + F[ i ] * fly + R[ i ] * reach;
			const ph = pair * 1.7 + ( sx > 0 ? 0 : 2.3 ); // every leg on its own beat
			a[ 0 ] += Math.sin( t * 1.3 + ph ) * 4 * live;
			a[ 1 ] += ( Math.sin( t * 2.1 + ph * 1.3 ) * 5 + Math.sin( t * 5.3 + ph ) * 1.5 ) * live;
			a[ 2 ] += Math.sin( t * 1.7 + ph * 2.1 ) * 7 * live;
			a[ 3 ] += Math.sin( t * 2.6 + ph * 0.7 ) * 6 * live;
			b[ 0 ].rotation.set( a[ 5 ] * DEG, a[ 0 ] * DEG, a[ 1 ] * DEG );
			b[ 1 ].rotation.z = a[ 2 ] * DEG;
			b[ 2 ].rotation.z = a[ 3 ] * DEG;
			b[ 3 ].rotation.z = a[ 4 ] * DEG;

		}

	}

	return { pose, baskets };

}

// Antennae and tongue on the head (a scene object), sting on the abdomen.
// Returns pose( t, live, feed ).
export function addHeadParts( rig, head, abdomen, abdomenLength ) {

	const antennae = [];
	for ( const sx of [ 1, - 1 ] ) {

		const side = rig.bone( head );
		side.scale.x = sx;
		const scape = rig.bone( side, 0.32, 0.5, 0.82 ), flag = rig.bone( scape, 1.15 );
		rig.rod( scape, 1.18, 0.1 );
		rig.rod( flag, 2.9, 0.12, 0.11 );
		antennae.push( { sx, scape, flag } );

	}

	const tongue = rig.bone( head, 0, - 1.55, 0.25 );
	rig.rod( tongue, 2.0, 0.1, 0.06 );
	const sting = rig.bone( abdomen, 0, - 0.6, - abdomenLength + 0.15 );
	sting.rotation.set( 0, Math.PI / 2, - 0.2 );
	rig.rod( sting, 0.7, 0.07 );

	return function pose( t, live, feed ) {

		for ( const { sx, scape, flag } of antennae ) {

			const ph = sx > 0 ? 0 : 1.9;
			const flick = Math.max( 0, Math.sin( t * 0.83 + ph * 2 ) ) ** 24;
			const yaw = - 62 + Math.sin( t * 1.1 + ph ) * 7 * live - flick * 10;
			const up = 46 + Math.sin( t * 1.7 + ph * 1.4 ) * 6 * live + Math.sin( t * 4.3 + ph ) * 2 * live - flick * 14;
			scape.rotation.set( 0, yaw * DEG, up * DEG );
			flag.rotation.z = ( - 82 + Math.sin( t * 2.3 + ph * 0.6 ) * 8 * live + flick * 16 ) * DEG;

		}

		// Folded: back along the chest. Feeding: straight down and forward.
		tongue.rotation.set( 0, Math.PI / 2, ( - 14 - 100 * feed ) * DEG + Math.sin( t * 6 ) * 0.03 * feed );

	};

}
