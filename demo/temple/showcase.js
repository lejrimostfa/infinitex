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
//   targets     where the gaze settles, one per slab (src/camera/gaze.js)
//
// Event bus: none.

import { Vector3 } from 'three/webgpu';
import { roundedSlab } from '../../src/tools/unfoldCoords.js';
import { merge } from '../thermes/building.js';

const PLINTH = { w: 0.6, h: 0.95, d: 0.6 }, SLAB = { w: 0.55, h: 0.05, d: 0.45 };

// A rounded box with uv in metres, walked over its edges (src/tools/unfoldCoords.js): the
// stone's pattern runs on around the round instead of restarting on each face.
const box = ( w, h, d, r ) => roundedSlab( w, h, d, { segments: 3, radius: r } );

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
		// Where the visitor's gaze settles (src/camera/gaze.js): each slab.
		targets: stones.map( ( stone, i ) => ( { name: stone, center: new Vector3( x, PLINTH.h + 0.09, zs[ i ] ), radius: 0.38 } ) ),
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
