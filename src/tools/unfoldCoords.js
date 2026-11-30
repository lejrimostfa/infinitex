// Metric coordinates that fold over a rounded box's edges, as cloth or
// leather does. A plain box UV gives each face its own plane: at an edge the
// weave, the tufts or the stitching stop and restart at another phase, and
// the relief's tangents turn a quarter at once. Here a side's coordinate is
// the distance walked from the top's middle, over the rounded edge, down the
// side. The pattern runs on around the edge. Seams are left only where they
// cannot be seen: the four vertical corners and the underside.
//
//   roundedSlab( w, h, d, { radius, segments } )   a RoundedBoxGeometry with these
//       coordinates, centred, indexed, one group (ready for merge and tangents)
//   unfoldRoundedBox( geometry, { width, height, depth, radius } )
//       sets the uv of a centred rounded box and returns it (a non-indexed
//       copy when the geometry was indexed)
//
// uv is in metres. u runs along the width, v along the depth, from the top's
// corner: on the top, ( x + w/2, z + d/2 ) measured along the surface. So a
// pattern of period p puts a line every p from that corner, and one lands on
// the rounded edge, not on the flat face.
//
// Event bus: none, geometry only.

import { BufferAttribute } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function unfoldRoundedBox( geometry, { width, height, depth, radius } ) {

	const r = radius, hx = width / 2, hz = depth / 2;
	const ix = hx - r, iy = height / 2 - r, iz = hz - r;
	const clamp = ( v, a ) => Math.max( - a, Math.min( a, v ) );
	// Along a profile that goes over the top: c is the level coordinate, ic its
	// inner half size, oc how far the point stands past the inner box along c,
	// oy the same upward. 0 on the top's middle, then the flat top, the round
	// (r times its angle), and the side down from the round.
	const over = ( c, ic, oc, oy, y ) => Math.abs( oc ) < 1e-9 ? c
		: Math.sign( c ) * ( ic + r * Math.atan2( Math.abs( oc ), oy ) + iy - clamp( y, iy ) );
	// Along a side, around a vertical round: on the flat part the coordinate
	// itself, on the round its arc.
	const along = ( c, ic, oc, on ) => Math.abs( oc ) < 1e-9 ? c
		: Math.sign( c ) * ( ic + r * Math.atan2( Math.abs( oc ), on ) );

	// The face a vertex belongs to is chosen per triangle, from its middle:
	// a triangle across a vertical corner would otherwise blend two faces'
	// coordinates into a smear. The vertical corners keep a clean seam.
	if ( geometry.index ) geometry = geometry.toNonIndexed();
	const P = geometry.attributes.position, n = P.count, uv = new Float32Array( n * 2 );
	for ( let t = 0; t < n; t += 3 ) {

		let mx = 0, my = 0, mz = 0;
		for ( let k = 0; k < 3; k ++ ) { mx += P.getX( t + k ) / 3; my += P.getY( t + k ) / 3; mz += P.getZ( t + k ) / 3; }
		const ax = Math.abs( mx - clamp( mx, ix ) ), ay = Math.abs( my - clamp( my, iy ) ), az = Math.abs( mz - clamp( mz, iz ) );
		const face = ay >= Math.max( ax, az ) ? 0 : az >= ax ? 1 : 2; // top or underside, front or back, ends
		for ( let i = t; i < t + 3; i ++ ) {

			const x = P.getX( i ), y = P.getY( i ), z = P.getZ( i );
			const ox = x - clamp( x, ix ), oy = y - clamp( y, iy ), oz = z - clamp( z, iz );
			let u, v;
			if ( face === 0 && my > 0 ) { u = over( x, ix, ox, oy, y ); v = over( z, iz, oz, oy, y ); }
			else if ( face === 0 ) { u = along( x, ix, ox, - oy ); v = along( z, iz, oz, - oy ); } // underside: its own plane, seams on its edges
			else if ( face === 1 ) { u = along( x, ix, ox, Math.abs( oz ) ); v = over( z, iz, oz, oy, y ); }
			else { u = over( x, ix, ox, oy, y ); v = along( z, iz, oz, Math.abs( ox ) ); }
			uv[ 2 * i ] = u + hx; uv[ 2 * i + 1 ] = v + hz;

		}

	}

	geometry.setAttribute( 'uv', new BufferAttribute( uv, 2 ) );
	return geometry;

}

export function roundedSlab( w, h, d, { radius = Math.min( w, h, d ) * 0.3, segments = 4 } = {} ) {

	const g = unfoldRoundedBox( new RoundedBoxGeometry( w, h, d, segments, radius ), { width: w, height: h, depth: d, radius } );
	g.clearGroups();
	if ( ! g.index ) g.setIndex( Array.from( { length: g.attributes.position.count }, ( _, i ) => i ) );
	return g;

}
