// The body of the bee (bee.js): three shapes given as functions of two
// parameters, so the same function builds the mesh, places the hairs
// (beefur.js) and says how long the fur is at any point.
//   thorax   a ball with a higher back, furred all over, thinner on top
//   head     wider than long, narrow toward the jaws, short fur on the
//            crown and the face
//   abdomen  six plates, each a little wider at its rear edge; long fur on
//            the first one, a band of pale hairs at the front of the next
//            four, bare shiny cuticle behind them
// A part is { at( a, b, out ), fur( a, b, out ), lenU, lenV }: a runs
// from the front (0) to the back (1), b around (0 at the right side, 0.25
// on top). out.set( x, y, z ) in bee millimetres, +Z forward, +Y up.
// fur writes out.len (mm) and out.col (r, g, b). lenU, lenV: the size of
// the uv square in mm (around, along), so the uvs come out in meters.
// The cuticle is the Infinitex chitin (src/families/organic/cuticle.js).
// Event bus: none, building blocks.

import * as THREE from 'three/webgpu';
import { createMaterial } from '../../src/index.js';

const TAU = Math.PI * 2;
const S = ( x, a, b ) => { const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ); return t * t * ( 3 - 2 * t ); };
const mixc = ( o, c, d, t ) => { o[ 0 ] = c[ 0 ] + ( d[ 0 ] - c[ 0 ] ) * t; o[ 1 ] = c[ 1 ] + ( d[ 1 ] - c[ 1 ] ) * t; o[ 2 ] = c[ 2 ] + ( d[ 2 ] - c[ 2 ] ) * t; };
const wobble = ( x, y, z ) => Math.sin( x * 12.9 + y * 7.1 ) * Math.sin( y * 11.3 + z * 9.7 ) * Math.sin( z * 13.7 + x * 5.3 );

// Fur tones (linear).
export const FUR = { gold: [ 0.5, 0.27, 0.065 ], pale: [ 0.58, 0.42, 0.19 ], band: [ 0.55, 0.4, 0.17 ], dark: [ 0.13, 0.085, 0.035 ] };

export const THORAX = {
	lenU: TAU * 1.9, lenV: Math.PI * 2.1,
	at( a, b, o ) {

		const r = Math.sin( Math.PI * a ), c = Math.cos( TAU * b ), s = Math.sin( TAU * b );
		return o.set( 1.9 * r * c, 1.8 * r * s * ( s > 0 ? 1 + 0.08 * r : 0.92 ) + 0.1 * r, 2.1 * Math.cos( Math.PI * a ) );

	},
	fur( a, b, o ) {

		const up = Math.sin( TAU * b ) * Math.sin( Math.PI * a ), n = wobble( a * 5, b * 9, 1.3 );
		const disc = S( up, 0.55, 0.95 ) * ( 1 - S( Math.abs( a - 0.5 ), 0.2, 0.4 ) ); // the back plate shows through
		o.len = ( 0.5 + 0.3 * S( up, - 0.3, 0.5 ) ) * ( 1 + 0.25 * n ) * ( 1 - 0.6 * disc );
		mixc( o.col, FUR.pale, FUR.gold, S( up, - 0.6, 0.1 ) );
		mixc( o.col, o.col, FUR.dark, 0.5 * disc + 0.1 * Math.max( 0, n ) );

	},
};

export const HEAD = {
	lenU: TAU * 1.75, lenV: Math.PI * 0.95,
	at( a, b, o ) {

		const r = Math.sin( Math.PI * a ), c = Math.cos( TAU * b ), s = Math.sin( TAU * b ), z = Math.cos( Math.PI * a );
		const narrow = 1 - 0.38 * S( - s, 0, 1 ); // toward the jaws
		return o.set( 1.75 * r * c * narrow, 1.5 * r * s * ( s < 0 ? 1.3 : 1 ), 0.95 * z * ( z > 0 ? 1 : 0.8 ) + 0.18 * r * Math.max( 0, - s ) );

	},
	fur( a, b, o ) {

		const r = Math.sin( Math.PI * a ), c = Math.cos( TAU * b ), s = Math.sin( TAU * b );
		const crown = S( s * r, 0.2, 0.7 ), face = S( 0.5 - a, 0, 0.3 );
		const eye = S( Math.abs( c ) * r, 0.5, 0.72 ) * ( 1 - S( Math.abs( s ), 0.6, 0.9 ) ); // nothing grows on the eyes
		const jaws = S( - s * r, 0.55, 0.85 );
		o.len = ( 0.28 + 0.25 * crown + 0.1 * face ) * ( 1 - eye ) * ( 1 - jaws );
		mixc( o.col, FUR.pale, FUR.gold, crown * 0.8 );

	},
};

const PLATES = 6, AB_L = 6.6;
export const ABDOMEN = {
	lenU: TAU * 2.0, lenV: AB_L, plates: PLATES,
	at( a, b, o ) {

		const g = ( a * PLATES ) % 1, c = Math.cos( TAU * b ), s = Math.sin( TAU * b );
		const r = a ** 0.5 * ( 1 - a ) ** 0.65 / 0.455 * ( 1 + 0.05 * g * g * g - 0.012 );
		return o.set( 2.1 * r * c, 1.9 * r * s * ( s < 0 ? 0.85 : 1 ) - 0.6 * a * a, - AB_L * a );

	},
	fur( a, b, o ) {

		const plate = Math.min( PLATES - 1, Math.floor( a * PLATES ) ), g = ( a * PLATES ) % 1;
		const under = S( - Math.sin( TAU * b ), 0.35, 0.75 );
		if ( plate === 0 ) { o.len = 0.55 * ( 1 - 0.3 * g ); mixc( o.col, FUR.gold, FUR.pale, 0.3 ); }
		else {

			const band = plate <= 4 ? 1 - S( g, 0.22, 0.4 ) : 0;
			o.len = 0.06 + 0.24 * band;
			mixc( o.col, FUR.dark, FUR.band, band );

		}

		if ( under > 0.5 ) { o.len = 0.26; mixc( o.col, FUR.pale, FUR.pale, 0 ); }

	},
};

// The mesh of a part: nu by nv quads, normals from the function, uvs in
// meters ( around, along ), tangents for the Infinitex relief.
export function partGeometry( part, nu, nv, unit ) {

	const cols = nv + 1, n = ( nu + 1 ) * cols;
	const pos = new Float32Array( n * 3 ), nrm = new Float32Array( n * 3 ), uv = new Float32Array( n * 2 );
	const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), mid = new THREE.Vector3();
	const e = 1e-3;
	let k = 0;
	for ( let i = 0; i <= nu; i ++ ) for ( let j = 0; j <= nv; j ++, k ++ ) {

		const a = i / nu, b = j / nv, ac = Math.min( 0.996, Math.max( 0.004, a ) );
		part.at( a, b, P );
		P.toArray( pos, k * 3 );
		mid.add( P );
		A.copy( part.at( ac + e, b, A ) ).sub( part.at( ac - e, b, N ) );
		B.copy( part.at( ac, b + e, B ) ).sub( part.at( ac, b - e, N ) );
		N.crossVectors( B, A ).normalize().toArray( nrm, k * 3 );
		uv[ k * 2 ] = b * part.lenU * unit; uv[ k * 2 + 1 ] = a * part.lenV * unit;

	}

	mid.divideScalar( n );
	let out = 0; // which way the normals point, on average
	for ( let i = 0; i < n; i ++ ) out += nrm[ i * 3 ] * ( pos[ i * 3 ] - mid.x ) + nrm[ i * 3 + 1 ] * ( pos[ i * 3 + 1 ] - mid.y ) + nrm[ i * 3 + 2 ] * ( pos[ i * 3 + 2 ] - mid.z );
	const flip = out < 0;
	if ( flip ) for ( let i = 0; i < nrm.length; i ++ ) nrm[ i ] = - nrm[ i ];
	const idx = [];
	for ( let i = 0; i < nu; i ++ ) for ( let j = 0; j < nv; j ++ ) {

		const p = i * cols + j, q = p + cols;
		if ( flip ) idx.push( p, q, p + 1, p + 1, q, q + 1 ); else idx.push( p, p + 1, q, p + 1, q + 1, q );

	}

	for ( let i = 0; i < pos.length; i ++ ) pos[ i ] *= unit;
	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	g.setAttribute( 'normal', new THREE.BufferAttribute( nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	g.computeTangents();
	return g;

}

// The two cuticles: plain and dark (thorax, head, limbs), and the plates
// of the abdomen with their amber bands. unit: meters per bee millimetre.
export function createCuticles( unit ) {

	const mm = unit * 1e3; // real millimetres per bee millimetre
	const common = { family: 'organic', mode: 'chitin', feature_mm: 0.07 * mm, cell_um: 18 * mm, fiber_um: 7 * mm, color3: '#a8813c',
		color_variation: 0.25, relief: 1, density: 0.75, fuzz: 0.35, wax: 0.7, roughness: 0.38, sheen: 0.5, micro: 0 };
	return {
		plain: createMaterial( { ...common, intent: 'bee thorax cuticle', size_mm: 2 * mm, streaks: 0, color: '#0f0c0a', color2: '#2a180c', seed: 3 } ),
		plates: createMaterial( { ...common, intent: 'bee abdomen plates', size_mm: AB_L / PLATES * mm, streaks: 1, blush: 0.46, color: '#150e09', color2: '#a35f12', fuzz: 0.5, seed: 5 } ),
	};

}
