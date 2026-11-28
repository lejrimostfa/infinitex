// The temple's benches: a cushion of tooled leather, sewn along its edge, on
// a plinth of basalt. 2.4 m long, 0.6 m deep, 0.46 m high. No bare right
// angle: the cushion's edges are rounded (35 mm), the plinth's chamfered.
//
// The leather's marks are drawn by the matter (the leather family's tooling
// and seam, src/families/leather): square panels repeated every 300 mm, a
// creased line and a basket weave in each, a saddle stitch along each panel's
// edge. So the cushion's uv is in metres and starts on its edges: the top
// holds 8 by 2 whole panels, and on its sides a seam runs along the top rim.
//
// createBenches( [ { at: [ x, z ], facing: [ x, z ] } ] ) returns
//   parts   { benchBase, benchSeat }: geometries in the room's frame, to be
//           lit and baked as the room's own parts are
//   places  where each stands: [ x, z ]
//   keep( p )   moves a walker (x, z) out of the benches
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { merge } from '../thermes/building.js';

export const BENCH = { length: 2.4, depth: 0.6, seat: 0.46, cushion: 0.1, panel: 0.3 };

// A rounded box whose uv is in metres from its edges. On the sides v runs down from the top rim.
function slab( w, h, d, segments, radius ) {

	const g = new RoundedBoxGeometry( w, h, d, segments, radius ), P = g.attributes.position, U = g.attributes.uv;
	// It keeps one group a face, in BoxGeometry's order: +x, -x, +y, -y, +z, -z. It has no index:
	// a group counts vertices.
	for ( const group of g.groups ) for ( let i = group.start; i < group.start + group.count; i ++ ) {

		const x = P.getX( i ), y = P.getY( i ), z = P.getZ( i ), axis = group.materialIndex >> 1;
		if ( axis === 1 ) U.setXY( i, x + w / 2, z + d / 2 );
		else if ( axis === 2 ) U.setXY( i, x + w / 2, h / 2 - y );
		else U.setXY( i, z + d / 2, h / 2 - y );

	}

	g.clearGroups();
	g.setIndex( Array.from( { length: P.count }, ( _, i ) => i ) ); // the room's parts are indexed (merge, tangents)
	return g;

}

export function createBenches( places ) {

	const { length, depth, seat, cushion } = BENCH, bases = [], seats = [], boxes = [];
	for ( const { at, facing } of places ) {

		// Its own frame: x along it, z the way a sitter looks.
		const f = new THREE.Vector3( facing[ 0 ], 0, facing[ 1 ] ).normalize(), turn = Math.atan2( f.x, f.z );
		const put = ( g, y ) => g.rotateY( turn ).translate( at[ 0 ], y, at[ 1 ] );
		bases.push( put( slab( length - 0.14, seat - cushion, depth - 0.12, 2, 0.02 ), ( seat - cushion ) / 2 ) );
		seats.push( put( slab( length, cushion, depth, 4, 0.035 ), seat - cushion / 2 ) );
		boxes.push( { x: at[ 0 ], z: at[ 1 ], fx: f.x, fz: f.z } );

	}

	// A walker's body is 0.35 m thick: he stops that far from a bench, and is put out by its nearest side.
	const BODY = 0.35, hl = length / 2 + BODY, hd = depth / 2 + BODY;
	return {
		parts: { benchBase: merge( bases ), benchSeat: merge( seats ) },
		places: places.map( ( q ) => q.at ),
		keep( p ) {

			for ( const b of boxes ) {

				const dx = p.x - b.x, dz = p.z - b.z, along = dx * b.fz - dz * b.fx, across = dx * b.fx + dz * b.fz;
				if ( Math.abs( along ) >= hl || Math.abs( across ) >= hd ) continue;
				// Out by the side that is nearest.
				const toEnd = hl - Math.abs( along ), toSide = hd - Math.abs( across );
				const a = toEnd < toSide ? Math.sign( along || 1 ) * hl : along, c = toEnd < toSide ? across : Math.sign( across || 1 ) * hd;
				p.x = b.x + a * b.fz + c * b.fx; p.z = b.z - a * b.fx + c * b.fz;

			}

			return p;

		},
	};

}
