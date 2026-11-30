// Finds the edges where a material will show a hard line: bare right angles,
// and texture seams on surfaces that should run on smoothly.
//   checkSeams( { position, normal, uv, index }, { hardDeg, uvTol, weld } )
// Arrays are plain typed arrays (a three BufferGeometry's .array, or a glTF
// accessor), so it runs in a browser, in node, on any engine's mesh.
//   seamsOf( bufferGeometry, opts )   the same from a three geometry
// Returns { hard, seams, seamsUp, longestUp, stretched, area, edges, worst }: lengths and
// areas in the mesh's units.
//   hard      edges where the faces meet at more than hardDeg (default 60°):
//             a bare corner, the shading snaps. Round or chamfer it.
//   seams     edges where the two triangles disagree on uv (more than uvTol)
//             while the surface turns less than hardDeg there: the pattern
//             jumps on a smooth surface.
//   seamsUp   the part of `seams` on surfaces facing up (normal y > 0.3):
//             the tops people look at.
//   longestUp the longest connected run of those. A rounded corner keeps a
//             cut about its radius long (three faces meet there); an edge
//             cut along its whole length is the hard line people see.
//   stretched area of triangles whose uv is squeezed one way more than
//             `stretch` times (default 3) the other: a seam smeared across a
//             triangle instead of cut cleanly, or a projection seen edge-on.
//   worst     up to 8 of the longest such edges, with their midpoints.
// The tool is a measure, not a verdict: an atlas has seams by nature. What
// matters is where they are (seamsUp) and that no bare corner is left.
// Event bus: none.

export function checkSeams( { position, normal = null, uv = null, index = null }, { hardDeg = 60, uvTol = 1e-4, weld = 1e-5, stretch = 3 } = {} ) {

	const nv = position.length / 3, tri = index ?? Uint32Array.from( { length: nv }, ( _, i ) => i );
	const key = ( i ) => `${ Math.round( position[ 3 * i ] / weld ) },${ Math.round( position[ 3 * i + 1 ] / weld ) },${ Math.round( position[ 3 * i + 2 ] / weld ) }`;
	const pk = new Array( nv );
	for ( let i = 0; i < nv; i ++ ) pk[ i ] = key( i );
	const faceN = ( t ) => {

		const a = 3 * tri[ t ], b = 3 * tri[ t + 1 ], c = 3 * tri[ t + 2 ];
		const ux = position[ b ] - position[ a ], uy = position[ b + 1 ] - position[ a + 1 ], uz = position[ b + 2 ] - position[ a + 2 ];
		const vx = position[ c ] - position[ a ], vy = position[ c + 1 ] - position[ a + 1 ], vz = position[ c + 2 ] - position[ a + 2 ];
		const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot( x, y, z ) || 1;
		return [ x / l, y / l, z / l ];

	};

	// Each welded edge, with the triangles on it and their own vertex ids at its ends.
	const edges = new Map();
	for ( let t = 0; t < tri.length; t += 3 ) for ( let k = 0; k < 3; k ++ ) {

		const i = tri[ t + k ], j = tri[ t + ( k + 1 ) % 3 ], a = pk[ i ], b = pk[ j ];
		if ( a === b ) continue;
		const id = a < b ? a + '|' + b : b + '|' + a, ends = a < b ? [ i, j ] : [ j, i ];
		let e = edges.get( id );
		if ( ! e ) edges.set( id, e = [] );
		e.push( { t, ends } );

	}

	// Seams on tops, grouped into connected runs: a rounded corner keeps a
	// short cut where three faces meet (about its radius), an edge cut along
	// its length is a long run.
	const root = new Map(), runLen = new Map();
	const find = ( k ) => { while ( root.get( k ) !== k ) { root.set( k, root.get( root.get( k ) ) ); k = root.get( k ); } return k; };
	const join = ( [ i, j ], len ) => {

		for ( const k of [ pk[ i ], pk[ j ] ] ) if ( ! root.has( k ) ) { root.set( k, k ); runLen.set( k, 0 ); }
		let a = find( pk[ i ] ), b = find( pk[ j ] );
		if ( a !== b ) { root.set( b, a ); runLen.set( a, runLen.get( a ) + runLen.get( b ) ); }
		runLen.set( a, runLen.get( a ) + len );

	};

	const cosHard = Math.cos( hardDeg * Math.PI / 180 ), out = { hard: 0, seams: 0, seamsUp: 0, edges: edges.size, worst: [] };
	const uvDiff = ( p, q ) => uv && ( Math.abs( uv[ 2 * p ] - uv[ 2 * q ] ) > uvTol || Math.abs( uv[ 2 * p + 1 ] - uv[ 2 * q + 1 ] ) > uvTol );
	for ( const e of edges.values() ) {

		if ( e.length !== 2 ) continue; // borders and non-manifold edges: not a corner of a closed surface
		const [ A, B ] = e, nA = faceN( A.t ), nB = faceN( B.t );
		const [ i, j ] = A.ends, len = Math.hypot( position[ 3 * i ] - position[ 3 * j ], position[ 3 * i + 1 ] - position[ 3 * j + 1 ], position[ 3 * i + 2 ] - position[ 3 * j + 2 ] );
		const cos = nA[ 0 ] * nB[ 0 ] + nA[ 1 ] * nB[ 1 ] + nA[ 2 ] * nB[ 2 ];
		const mid = [ 0, 1, 2 ].map( ( k ) => ( position[ 3 * i + k ] + position[ 3 * j + k ] ) / 2 );
		if ( cos < cosHard ) { out.hard += len; out.worst.push( { kind: 'hard', len, mid } ); continue; }
		if ( uvDiff( A.ends[ 0 ], B.ends[ 0 ] ) || uvDiff( A.ends[ 1 ], B.ends[ 1 ] ) ) {

			out.seams += len;
			const up = normal ? ( normal[ 3 * i + 1 ] + normal[ 3 * j + 1 ] ) / 2 : ( nA[ 1 ] + nB[ 1 ] ) / 2;
			if ( up > 0.3 ) { out.seamsUp += len; out.worst.push( { kind: 'seamUp', len, mid } ); join( A.ends, len ); }

		}

	}

	// Stretch: the singular values of the map from the triangle's plane to uv.
	out.stretched = 0; out.area = 0;
	for ( let t = 0; t < tri.length; t += 3 ) {

		const a = tri[ t ], b = tri[ t + 1 ], c = tri[ t + 2 ];
		const e1 = [ 0, 1, 2 ].map( ( k ) => position[ 3 * b + k ] - position[ 3 * a + k ] ), e2 = [ 0, 1, 2 ].map( ( k ) => position[ 3 * c + k ] - position[ 3 * a + k ] );
		const l1 = Math.hypot( ...e1 ), x2 = ( e1[ 0 ] * e2[ 0 ] + e1[ 1 ] * e2[ 1 ] + e1[ 2 ] * e2[ 2 ] ) / ( l1 || 1 ), y2 = Math.sqrt( Math.max( 0, e2[ 0 ] ** 2 + e2[ 1 ] ** 2 + e2[ 2 ] ** 2 - x2 * x2 ) );
		const area = l1 * y2 / 2;
		out.area += area;
		if ( ! uv || area < 1e-12 ) continue;
		const du1 = uv[ 2 * b ] - uv[ 2 * a ], dv1 = uv[ 2 * b + 1 ] - uv[ 2 * a + 1 ], du2 = uv[ 2 * c ] - uv[ 2 * a ], dv2 = uv[ 2 * c + 1 ] - uv[ 2 * a + 1 ];
		// M maps the local frame ( e1 along x ) to uv: columns d/dx, d/dy.
		const m00 = du1 / l1, m10 = dv1 / l1, m01 = ( du2 - m00 * x2 ) / y2, m11 = ( dv2 - m10 * x2 ) / y2;
		const f = m00 * m00 + m01 * m01 + m10 * m10 + m11 * m11, det = Math.abs( m00 * m11 - m01 * m10 );
		const root = Math.sqrt( Math.max( 0, f * f / 4 - det * det ) ), smax = Math.sqrt( f / 2 + root ), smin = Math.sqrt( Math.max( 0, f / 2 - root ) );
		if ( smax > stretch * smin ) out.stretched += area;

	}

	out.longestUp = 0;
	for ( const [ k, l ] of runLen ) if ( root.get( k ) === k ) out.longestUp = Math.max( out.longestUp, l );
	out.worst = out.worst.sort( ( a, b ) => b.len - a.len ).slice( 0, 8 );
	return out;

}

export function seamsOf( geometry, opts ) {

	const a = geometry.attributes;
	return checkSeams( { position: a.position.array, normal: a.normal?.array ?? null, uv: a.uv?.array ?? null, index: geometry.index?.array ?? null }, opts );

}
