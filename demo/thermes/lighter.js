// A lighter copy of a mesh: its vertices gathered by the cells of a grid,
// each cell one vertex at their mean, the triangles that collapse dropped.
// `cells`: how many cells a unit of length is cut into (the geometry is
// taken as it is: scale it first, or choose cells for its size).
// Fast (one pass over the vertices), and it keeps the outline. For pieces
// seen from a few metres, not for close-ups.
//
// Event bus: none.

import * as THREE from 'three/webgpu';

export function lighter( g, cells ) {

	const P = g.attributes.position, I = g.index ? g.index.array : Array.from( { length: P.count }, ( _, i ) => i ), cellOf = new Int32Array( P.count ), slot = new Map(), sum = [];
	for ( let i = 0; i < P.count; i ++ ) {

		const key = ( Math.floor( P.getX( i ) * cells ) + 512 ) + ( Math.floor( P.getY( i ) * cells ) + 512 ) * 1024 + ( Math.floor( P.getZ( i ) * cells ) + 512 ) * 1048576;
		let k = slot.get( key );
		if ( k === undefined ) { k = sum.length / 4; slot.set( key, k ); sum.push( 0, 0, 0, 0 ); }
		sum[ k * 4 ] += P.getX( i ); sum[ k * 4 + 1 ] += P.getY( i ); sum[ k * 4 + 2 ] += P.getZ( i ); sum[ k * 4 + 3 ] ++;
		cellOf[ i ] = k;

	}

	const pos = new Float32Array( sum.length / 4 * 3 ), index = [];
	for ( let k = 0; k < sum.length / 4; k ++ ) { pos[ k * 3 ] = sum[ k * 4 ] / sum[ k * 4 + 3 ]; pos[ k * 3 + 1 ] = sum[ k * 4 + 1 ] / sum[ k * 4 + 3 ]; pos[ k * 3 + 2 ] = sum[ k * 4 + 2 ] / sum[ k * 4 + 3 ]; }
	for ( let t = 0; t < I.length; t += 3 ) { const a = cellOf[ I[ t ] ], b = cellOf[ I[ t + 1 ] ], c = cellOf[ I[ t + 2 ] ]; if ( a !== b && b !== c && a !== c ) index.push( a, b, c ); }
	const out = new THREE.BufferGeometry();
	out.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	out.setIndex( index );
	out.computeVertexNormals();
	return out;

}
