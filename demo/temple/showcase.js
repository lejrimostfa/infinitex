// A cabinet of minerals along the gallery's west wall, under the stained
// glass: six plinths of basalt, each carrying a slab of one stone cut and
// polished, tilted toward the visitor so its face catches the window's light.
//   agate, labradorite, bismuth, pyrite, star sapphire (a tray of cabochons), mica
// The slabs' uv is in metres on every face (the matters' sizes are real).
// No bare right angle: plinths and slabs are rounded boxes.
//
// createShowcase( { x, zs, stones } ) returns
//   parts   { showPlinth, show_<stone>... }: geometries in the room's frame
//   use     the matter of each part (thermes/matters.js keys)
//   keep( p )   moves a walker (x, z) out of the plinths
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { merge } from '../thermes/building.js';

const PLINTH = { w: 0.6, h: 0.95, d: 0.6 }, SLAB = { w: 0.55, h: 0.05, d: 0.45 };

// A rounded box with uv in metres: each face mapped by the two axes across it.
function box( w, h, d, r ) {

	const g = new RoundedBoxGeometry( w, h, d, 3, r ), P = g.attributes.position, U = g.attributes.uv;
	for ( const group of g.groups ) for ( let i = group.start; i < group.start + group.count; i ++ ) {

		const x = P.getX( i ), y = P.getY( i ), z = P.getZ( i ), axis = group.materialIndex >> 1;
		if ( axis === 1 ) U.setXY( i, x + w / 2, z + d / 2 );
		else if ( axis === 2 ) U.setXY( i, x + w / 2, y + h / 2 );
		else U.setXY( i, z + d / 2, y + h / 2 );

	}
	g.clearGroups();
	g.setIndex( Array.from( { length: P.count }, ( _, i ) => i ) );
	return g;

}

export function createShowcase( { x = - 11.2, zs = [ - 7.5, - 4.5, - 1.5, 1.5, 4.5, 7.5 ], stones = [ 'agate', 'labradorite', 'bismuth', 'pyrite', 'sapphire', 'mica' ] } = {} ) {

	const plinths = [], parts = {}, use = { showPlinth: 'basalt' };
	stones.forEach( ( stone, i ) => {

		const z = zs[ i ];
		plinths.push( box( PLINTH.w, PLINTH.h, PLINTH.d, 0.02 ).translate( x, PLINTH.h / 2, z ) );
		// The slab leans 25 degrees toward the room (+x).
		parts[ 'show_' + stone ] = box( SLAB.w, SLAB.h, SLAB.d, 0.008 ).rotateZ( - 25 * Math.PI / 180 ).translate( x, PLINTH.h + 0.09, z );
		use[ 'show_' + stone ] = 'show' + stone[ 0 ].toUpperCase() + stone.slice( 1 );

	} );
	parts.showPlinth = merge( plinths );
	const R = PLINTH.w / 2 + 0.35;
	return {
		parts, use,
		keep( p ) {

			for ( const z of zs ) {

				const dx = p.x - x, dz = p.z - z;
				if ( Math.abs( dx ) >= R || Math.abs( dz ) >= R ) continue;
				if ( R - Math.abs( dx ) < R - Math.abs( dz ) ) p.x = x + Math.sign( dx || 1 ) * R; else p.z = z + Math.sign( dz || 1 ) * R;

			}
			return p;

		},
	};

}
