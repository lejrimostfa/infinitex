// Infinitex bake: splits the long edges of a mesh so its vertices can hold
// baked light. A 14 m wall made of two triangles has four corners to store
// its light in; cut at `maxEdge` it has one every `maxEdge` metres.
//
// Round after round, every edge longer than `maxEdge` (in world units) is
// cut in half. An edge is found by the positions of its ends, not by its
// vertex indices. So two triangles that touch without sharing vertices
// (a hard edge, two meshes of one wall) cut it at the same point, and no
// T-junction opens. A triangle with one, two or three cut edges becomes
// two, three or four. Every attribute is interpolated.

import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';

export function subdivide( geometry, matrixWorld, maxEdge, maxRounds = 12 ) {

	const names = Object.keys( geometry.attributes );
	const data = names.map( ( name ) => ( { name, size: geometry.attributes[ name ].itemSize, array: Array.from( geometry.attributes[ name ].array ) } ) );
	const position = data[ names.indexOf( 'position' ) ].array;
	let index = geometry.index ? Array.from( geometry.index.array ) : Array.from( { length: position.length / 3 }, ( _, i ) => i );
	const v = new Vector3(), limit = maxEdge * maxEdge;
	let changed = false;

	for ( let round = 0; round < maxRounds; round ++ ) {

		// World positions, and one id per distinct position (0.1 mm).
		const n = position.length / 3, world = new Float64Array( n * 3 ), at = new Uint32Array( n ), ids = new Map();
		for ( let i = 0; i < n; i ++ ) {

			v.fromArray( position, i * 3 ).applyMatrix4( matrixWorld ).toArray( world, i * 3 );
			const key = `${ Math.round( v.x * 1e4 ) },${ Math.round( v.y * 1e4 ) },${ Math.round( v.z * 1e4 ) }`;
			let id = ids.get( key );
			if ( id === undefined ) { id = ids.size; ids.set( key, id ); }
			at[ i ] = id;

		}

		const edge = ( a, b ) => at[ a ] < at[ b ] ? at[ a ] * 67108864 + at[ b ] : at[ b ] * 67108864 + at[ a ];
		const length2 = ( a, b ) => ( world[ a * 3 ] - world[ b * 3 ] ) ** 2 + ( world[ a * 3 + 1 ] - world[ b * 3 + 1 ] ) ** 2 + ( world[ a * 3 + 2 ] - world[ b * 3 + 2 ] ) ** 2;

		const marked = new Set();
		for ( let t = 0; t < index.length; t += 3 ) for ( let e = 0; e < 3; e ++ ) {

			const a = index[ t + e ], b = index[ t + ( e + 1 ) % 3 ];
			if ( length2( a, b ) > limit ) marked.add( edge( a, b ) );

		}

		if ( marked.size === 0 ) break;
		changed = true;

		// The middle of a cut edge: one new vertex per pair of vertices.
		const middles = new Map();
		let count = n;
		const middle = ( a, b ) => {

			const key = a < b ? a * 67108864 + b : b * 67108864 + a;
			let m = middles.get( key );
			if ( m === undefined ) {

				m = count ++;
				for ( const { size, array } of data ) for ( let k = 0; k < size; k ++ ) array.push( ( array[ a * size + k ] + array[ b * size + k ] ) / 2 );
				middles.set( key, m );

			}

			return m;

		};

		const local2 = ( a, b ) => ( position[ a * 3 ] - position[ b * 3 ] ) ** 2 + ( position[ a * 3 + 1 ] - position[ b * 3 + 1 ] ) ** 2 + ( position[ a * 3 + 2 ] - position[ b * 3 + 2 ] ) ** 2;
		const out = [];
		for ( let t = 0; t < index.length; t += 3 ) {

			const c = [ index[ t ], index[ t + 1 ], index[ t + 2 ] ];
			const cut = [ 0, 1, 2 ].map( ( e ) => marked.has( edge( c[ e ], c[ ( e + 1 ) % 3 ] ) ) );
			const cuts = cut[ 0 ] + cut[ 1 ] + cut[ 2 ];
			if ( cuts === 0 ) out.push( ...c );
			else if ( cuts === 1 ) {

				const e = cut.indexOf( true ), a = c[ e ], b = c[ ( e + 1 ) % 3 ], o = c[ ( e + 2 ) % 3 ], m = middle( a, b );
				out.push( a, m, o, m, b, o );

			} else if ( cuts === 2 ) {

				// The whole edge is o-a. The corner triangle at b, then the
				// quad that is left, along its shorter diagonal.
				const w = cut.indexOf( false ), o = c[ w ], a = c[ ( w + 1 ) % 3 ], b = c[ ( w + 2 ) % 3 ];
				const ab = middle( a, b ), bo = middle( b, o );
				out.push( ab, b, bo );
				if ( local2( a, bo ) < local2( ab, o ) ) out.push( a, ab, bo, a, bo, o ); else out.push( a, ab, o, ab, bo, o );

			} else {

				const m01 = middle( c[ 0 ], c[ 1 ] ), m12 = middle( c[ 1 ], c[ 2 ] ), m20 = middle( c[ 2 ], c[ 0 ] );
				out.push( c[ 0 ], m01, m20, m01, c[ 1 ], m12, m20, m12, c[ 2 ], m01, m12, m20 );

			}

		}

		index = out;

	}

	if ( ! changed ) return geometry;

	const result = new BufferGeometry();
	result.name = geometry.name;
	for ( const { name, size, array } of data ) {

		if ( name === 'normal' ) for ( let i = 0; i < array.length; i += 3 ) {

			const l = Math.hypot( array[ i ], array[ i + 1 ], array[ i + 2 ] ) || 1;
			array[ i ] /= l; array[ i + 1 ] /= l; array[ i + 2 ] /= l;

		}

		result.setAttribute( name, new BufferAttribute( new Float32Array( array ), size ) );

	}

	result.setIndex( new BufferAttribute( new Uint32Array( index ), 1 ) );
	result.computeBoundingBox(); result.computeBoundingSphere();
	return result;

}
