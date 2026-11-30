// Unfolded coordinates: the cushion and towel slabs keep no bare corner and no
// seam on their tops and no smeared uv; a plain box and smeared uv are flagged. Run: node tests/seams.mjs
import { BoxGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roundedSlab } from '../src/tools/unfoldCoords.js';
import { seamsOf } from '../src/tools/seamCheck.js';

let fail = 0;
const expect = ( name, ok, r ) => { console.log( `${ ok ? 'OK  ' : 'FAIL' } ${ name }: hard ${ r.hard.toFixed( 3 ) } seams ${ r.seams.toFixed( 3 ) } up ${ r.seamsUp.toFixed( 3 ) } stretched ${ r.stretched.toFixed( 5 ) }` ); if ( ! ok ) fail ++; };

const box = seamsOf( new BoxGeometry( 0.5, 0.1, 0.35 ) );
expect( 'plain box is flagged', box.hard > 0, box );
const flat = seamsOf( new RoundedBoxGeometry( 2.4, 0.1, 0.6, 4, 0.035 ) );
expect( 'rounded box with a face per plane is flagged (' + flat.longestUp.toFixed( 2 ) + ' m on top)', flat.longestUp > 1, flat );
// The coordinates set per vertex instead of per triangle: the vertical corners smear.
const raw = new RoundedBoxGeometry( 0.52, 0.11, 0.36, 4, 0.04 ), U = raw.attributes.uv, P0 = raw.attributes.position;
for ( let i = 0; i < P0.count; i ++ ) { const x = P0.getX( i ), z = P0.getZ( i ); U.setXY( i, Math.abs( x ) > Math.abs( z ) + 0.08 ? z * 9 : x, z ); }
const smear = seamsOf( raw );
expect( 'smeared uv is flagged', smear.stretched > 0, smear );

for ( const [ name, g, w, d ] of [ [ 'cushion', roundedSlab( 2.4, 0.1, 0.6, { radius: 0.035, segments: 4 } ), 2.4, 0.6 ], [ 'towel', roundedSlab( 0.52, 0.11, 0.36, { radius: 0.04, segments: 4 } ), 0.52, 0.36 ] ] ) {

	const r = seamsOf( g );
	expect( name + ' has no bare corner, no long seam on top, no smear', r.hard === 0 && r.longestUp < 0.03 && r.stretched === 0 && r.seams > 0, r );
	// On the top's middle, uv is the plain metric position from the corner.
	const P = g.attributes.position, U = g.attributes.uv;
	let worst = 0;
	for ( let i = 0; i < P.count; i ++ ) if ( P.getY( i ) > 0.049 && Math.abs( P.getX( i ) ) < w / 2 - 0.05 && Math.abs( P.getZ( i ) ) < d / 2 - 0.05 ) worst = Math.max( worst, Math.abs( U.getX( i ) - P.getX( i ) - w / 2 ), Math.abs( U.getY( i ) - P.getZ( i ) - d / 2 ) );
	expect( name + ' top uv is metric (' + worst.toExponential( 1 ) + ')', worst < 1e-6, r );

}

process.exit( fail ? 1 : 0 );
