// Infinitex bake: the CPU side. Welds the vertices of the baked meshes into
// records, builds each record's fan of triangles, and merges every static
// mesh into one world space geometry for the BVH.
//
//   record   a position and a normal. Vertices closer than 1 mm with the
//            same normal share one, so two pieces of a wall meet without a
//            seam. Each baked mesh gets an `ixRec` attribute.
//   fan      for each record, the two other corners of each triangle round
//            it, in winding order.
//   uv1      of the merged geometry: x the record of the vertex (-1 for a
//            mesh that only blocks light), y the surface's colour in 24
//            bits plus one, negative for a two sided material.
//   ixe      of the merged geometry: the radiance the surface emits.

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix3, Vector3 } from 'three/webgpu';
import { subdivide } from './subdivide.js';

export function prepare( meshes, occluders, maxEdge ) {

	const v = new Vector3(), n = new Vector3(), nm = new Matrix3();
	const keyToRec = new Map();
	const pos = [], nrm = []; // per record
	const tris = []; // r0, r1, r2 per baked triangle
	const bvhPos = [], bvhUv = [], bvhEmit = []; // merged world triangles, 3 vertices each

	const baked = new Set( meshes );
	const all = [ ...meshes, ...occluders.filter( ( m ) => ! baked.has( m ) ) ];
	const colour = new Color();

	for ( const mesh of all ) {

		mesh.updateWorldMatrix( true, false );
		const isBaked = baked.has( mesh );
		if ( isBaked && maxEdge > 0 ) mesh.geometry = subdivide( mesh.geometry, mesh.matrixWorld, maxEdge );
		const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, index = g.index;
		const flip = mesh.matrixWorld.determinant() < 0;
		nm.getNormalMatrix( mesh.matrixWorld );

		// The diffuse colour the bounces carry (metals have none).
		const mat = mesh.material;
		if ( mesh.userData.bakeAlbedo ) colour.copy( mesh.userData.bakeAlbedo );
		else colour.copy( mat.color ?? new Color( 0.5, 0.5, 0.5 ) ).multiplyScalar( 1 - ( mat.metalness ?? 0 ) );
		const rgb = isBaked ? ( Math.round( Math.min( 1, colour.r ) * 255 ) << 16 | Math.round( Math.min( 1, colour.g ) * 255 ) << 8 | Math.round( Math.min( 1, colour.b ) * 255 ) ) : 0;
		const packed = ( rgb + 1 ) * ( mat.side === DoubleSide ? - 1 : 1 );

		// The radiance the surface emits (a lit window, a lamp's glass).
		const emit = mesh.userData.bakeEmission ?? ( mat.emissive ? mat.emissive.clone().multiplyScalar( mat.emissiveIntensity ?? 1 ) : new Color( 0, 0, 0 ) );

		const world = new Float32Array( P.count * 3 );
		const recOf = new Float32Array( P.count ).fill( - 1 );
		for ( let i = 0; i < P.count; i ++ ) {

			v.fromBufferAttribute( P, i ).applyMatrix4( mesh.matrixWorld ).toArray( world, i * 3 );
			if ( ! isBaked ) continue;
			n.fromBufferAttribute( N, i ).applyMatrix3( nm ).normalize();
			const key = `${ Math.round( v.x * 1e3 ) },${ Math.round( v.y * 1e3 ) },${ Math.round( v.z * 1e3 ) },${ Math.round( n.x * 16 ) },${ Math.round( n.y * 16 ) },${ Math.round( n.z * 16 ) }`;
			let r = keyToRec.get( key );
			if ( r === undefined ) {

				r = pos.length / 3;
				keyToRec.set( key, r );
				pos.push( v.x, v.y, v.z ); nrm.push( n.x, n.y, n.z );

			}

			recOf[ i ] = r;

		}

		if ( isBaked ) g.setAttribute( 'ixRec', new BufferAttribute( recOf, 1 ) );

		const count = index ? index.count : P.count;
		for ( let t = 0; t + 2 < count; t += 3 ) {

			let i0 = index ? index.getX( t ) : t, i1 = index ? index.getX( t + 1 ) : t + 1, i2 = index ? index.getX( t + 2 ) : t + 2;
			if ( flip ) [ i1, i2 ] = [ i2, i1 ];
			for ( const i of [ i0, i1, i2 ] ) {

				bvhPos.push( world[ i * 3 ], world[ i * 3 + 1 ], world[ i * 3 + 2 ] );
				bvhUv.push( recOf[ i ], packed );
				bvhEmit.push( emit.r, emit.g, emit.b, 0 );

			}

			if ( ! isBaked ) continue;
			const r0 = recOf[ i0 ], r1 = recOf[ i1 ], r2 = recOf[ i2 ];
			if ( r0 === r1 || r1 === r2 || r2 === r0 ) continue;
			tris.push( r0, r1, r2 );

		}

	}

	const R = pos.length / 3, T = tris.length / 3;
	const fanStart = new Uint32Array( R + 1 );
	for ( let t = 0; t < T * 3; t ++ ) fanStart[ tris[ t ] + 1 ] ++;
	for ( let r = 0; r < R; r ++ ) fanStart[ r + 1 ] += fanStart[ r ];
	const fans = new Uint32Array( Math.max( T * 3, 2 ) * 4 ), fill = fanStart.slice( 0, R );
	for ( let t = 0; t < T; t ++ ) for ( let k = 0; k < 3; k ++ ) {

		const slot = fill[ tris[ t * 3 + k ] ] ++;
		fans[ slot * 4 ] = tris[ t * 3 + ( k + 1 ) % 3 ];
		fans[ slot * 4 + 1 ] = tris[ t * 3 + ( k + 2 ) % 3 ];

	}

	// Two items a record: position and fan start, normal and fan end
	// (exact in a float up to 16 million fan entries).
	const recs = new Float32Array( Math.max( R, 1 ) * 8 );
	for ( let r = 0; r < R; r ++ ) {

		recs.set( [ pos[ r * 3 ], pos[ r * 3 + 1 ], pos[ r * 3 + 2 ], fanStart[ r ], nrm[ r * 3 ], nrm[ r * 3 + 1 ], nrm[ r * 3 + 2 ], fanStart[ r + 1 ] ], r * 8 );

	}

	// The area each record stands for: a third of each triangle round it.
	const mass = new Float32Array( R ), e1 = new Vector3(), e2 = new Vector3();
	for ( let t = 0; t < T; t ++ ) {

		const [ r0, r1, r2 ] = [ tris[ t * 3 ], tris[ t * 3 + 1 ], tris[ t * 3 + 2 ] ];
		v.fromArray( pos, r0 * 3 ); e1.fromArray( pos, r1 * 3 ).sub( v ); e2.fromArray( pos, r2 * 3 ).sub( v );
		const third = e1.cross( e2 ).length() / 6;
		mass[ r0 ] += third; mass[ r1 ] += third; mass[ r2 ] += third;

	}

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( bvhPos ), 3 ) );
	geometry.setAttribute( 'uv1', new BufferAttribute( new Float32Array( bvhUv ), 2 ) );
	geometry.setAttribute( 'ixe', new BufferAttribute( new Float32Array( bvhEmit ), 4 ) );
	geometry.setIndex( new BufferAttribute( Uint32Array.from( { length: bvhPos.length / 3 }, ( _, i ) => i ), 1 ) );

	return { R, T, recs, fans, mass, geometry, sceneTriangles: bvhPos.length / 9 };

}
