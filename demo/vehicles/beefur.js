// The fur of the bee (bee.js): thousands of real hairs on a body part
// (beebody.js), one instanced draw per part.
//   roots    drawn at random over the part, more where the fur is long,
//            none where the part says the fur is shorter than 0.02 mm
//   hair     a ribbon of two segments that always faces the camera. It
//            leaves along the surface normal, splays a little, then bends
//            with the comb (toward the sting, and down)
//   width    never under about 0.7 pixel: far away the hairs get wider
//            and a share of them is dropped, so the coat keeps its
//            density and does not shimmer
//   colour   dark at the root, bright at the tip, a sheen in the fur tone
//            (the grazing light of a fuzzy coat); pollen: orange grains
//            caught in the outer half of a share of the hairs
// The hairs shiver a little (the wing beat), with ixTime, so a film
// renders the same frame by frame. They do not cast shadows.
// Event bus: none. createFur returns the mesh; mesh.userData.pollen is the
// uniform of the pollen share.

import * as THREE from 'three/webgpu';
import {
	attribute, positionGeometry, cameraPosition, cameraProjectionMatrix, modelWorldMatrixInverse, screenSize, transformNormalToView,
	vec3, vec4, float, uniform, mix, step, clamp, smoothstep, sin, cross, fract, varying,
} from 'three/tsl';
import { ixTime } from '../../src/index.js';

const SEG = 2;

function ribbon() {

	const pos = [], idx = [];
	for ( let i = 0; i <= SEG; i ++ ) pos.push( - 1, i / SEG, 0, 1, i / SEG, 0 );
	for ( let i = 0; i < SEG; i ++ ) { const a = i * 2; idx.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 ); }
	const g = new THREE.InstancedBufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setIndex( idx );
	return g;

}

// part: beebody.js. count: hairs. unit: meters per bee millimetre.
// comb: where the hairs bend (bee mm, part space). rand: () => 0..1.
export function createFur( part, count, unit, rand, { comb = [ 0, - 0.25, - 0.5 ], long = [ 0.7, 1.6 ], width = 0.02, splay = 0.6, bend = 0.7 } = {} ) {

	const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), D = new THREE.Vector3(), T = new THREE.Vector3();
	const f = { len: 0, col: [ 0, 0, 0 ] }, e = 1e-3;
	// Area of the surface around ( a, b ), and its outward normal in N.
	const mid = new THREE.Vector3();
	for ( let i = 0; i < 64; i ++ ) mid.add( part.at( ( i % 8 + 0.5 ) / 8, ( ( i >> 3 ) + 0.5 ) / 8, P ) );
	mid.divideScalar( 64 );
	const area = ( a, b ) => {

		A.copy( part.at( a + e, b, A ) ).sub( part.at( a - e, b, T ) );
		B.copy( part.at( a, b + e, B ) ).sub( part.at( a, b - e, T ) );
		N.crossVectors( B, A );
		const s = N.length();
		N.divideScalar( s || 1 );
		part.at( a, b, P );
		if ( N.dot( T.copy( P ).sub( mid ) ) < 0 ) N.negate();
		return s;

	};

	let top = 0;
	for ( let i = 0; i < 24; i ++ ) for ( let j = 0; j < 24; j ++ ) top = Math.max( top, area( ( i + 0.5 ) / 24, ( j + 0.5 ) / 24 ) );

	const root = new Float32Array( count * 3 ), dir = new Float32Array( count * 3 ), nrm = new Float32Array( count * 3 );
	const par = new Float32Array( count * 4 ), col = new Float32Array( count * 3 );
	const C = new THREE.Vector3( ...comb );
	let k = 0, tries = 0;
	while ( k < count && tries ++ < count * 400 ) {

		const a = 0.02 + 0.96 * rand(), b = rand();
		part.fur( a, b, f );
		if ( f.len < 0.02 ) continue;
		if ( rand() > area( a, b ) / top * Math.sqrt( Math.min( 1, f.len / 0.5 ) ) ) continue;
		P.multiplyScalar( unit ).toArray( root, k * 3 );
		N.toArray( nrm, k * 3 );
		D.set( rand() - 0.5, rand() - 0.5, rand() - 0.5 ).multiplyScalar( 2 * splay ).add( N ).addScaledVector( C, 0.5 ).normalize();
		if ( D.dot( N ) < 0.25 ) D.addScaledVector( N, 0.5 ).normalize(); // never into the body
		D.toArray( dir, k * 3 );
		const r = rand();
		par[ k * 4 ] = f.len * unit * ( long[ 0 ] + ( long[ 1 ] - long[ 0 ] ) * r * r );
		par[ k * 4 + 1 ] = rand();
		par[ k * 4 + 2 ] = width * unit * ( 0.7 + 0.6 * rand() );
		par[ k * 4 + 3 ] = bend * ( 0.5 + rand() );
		const tone = 0.62 + 0.7 * rand(), fade = rand() ** 3 * 0.5, deep = rand() < 0.12 ? 0.45 : 1; // a few sun-bleached, a few dark
		for ( let c = 0; c < 3; c ++ ) col[ k * 3 + c ] = ( f.col[ c ] * ( 1 - fade ) + [ 0.55, 0.42, 0.24 ][ c ] * fade ) * tone * deep;
		k ++;

	}

	const g = ribbon();
	const inst = ( name, array, size ) => g.setAttribute( name, new THREE.InstancedBufferAttribute( array, size ) );
	inst( 'aRoot', root, 3 ); inst( 'aDir', dir, 3 ); inst( 'aNrm', nrm, 3 ); inst( 'aPar', par, 4 ); inst( 'aCol', col, 3 );
	g.instanceCount = k;

	const pollen = uniform( 0 );
	const aRoot = attribute( 'aRoot', 'vec3' ), aDir = attribute( 'aDir', 'vec3' ), aPar = attribute( 'aPar', 'vec4' ), aCol = attribute( 'aCol', 'vec3' );
	const ht = positionGeometry.y, side = positionGeometry.x;
	const shiver = vec3( sin( ixTime.mul( 21 ).add( aPar.y.mul( 40 ) ) ), sin( ixTime.mul( 17 ).add( aPar.y.mul( 63 ) ) ), sin( ixTime.mul( 26 ).add( aPar.y.mul( 91 ) ) ) ).mul( 0.1 );
	const bendv = vec3( ...comb ).mul( aPar.w ).add( shiver );
	const pc = aRoot.add( aDir.mul( ht ).add( bendv.mul( ht.mul( ht ) ) ).mul( aPar.x ) );
	const tang = aDir.add( bendv.mul( ht.mul( 2 ) ) ).normalize();
	const toCam = modelWorldMatrixInverse.mul( vec4( cameraPosition, 1 ) ).xyz.sub( pc );
	const sideV = cross( tang, toCam ).normalize();
	const px = toCam.length().mul( 2 ).div( cameraProjectionMatrix.element( 1 ).element( 1 ).mul( screenSize.y ) );
	const w0 = aPar.z.mul( float( 1 ).sub( ht.mul( 0.8 ) ) ), wMin = px.mul( 0.7 ).mul( float( 1 ).sub( ht.mul( 0.45 ) ) );
	const keep = step( aPar.y, clamp( aPar.z.mul( 1.7 ).div( px.mul( 0.7 ) ), 0.25, 1 ) );

	const m = new THREE.MeshPhysicalNodeMaterial( { side: THREE.DoubleSide, roughness: 0.85, metalness: 0 } );
	m.positionNode = pc.add( sideV.mul( side ).mul( w0.max( wMin ) ).mul( 0.5 ).mul( keep ) );
	m.normalNode = transformNormalToView( attribute( 'aNrm', 'vec3' ) ).normalize();
	const vT = varying( ht ), vCol = varying( aCol ), vRnd = varying( fract( aPar.y.mul( 7.77 ).add( aPar.w.mul( 3.3 ) ) ) );
	const grain = step( vRnd, pollen.mul( 0.4 ) ).mul( smoothstep( 0.35, 0.6, vT ) );
	m.colorNode = mix( vCol.mul( mix( float( 0.16 ), float( 1.05 ), vT ) ), vec3( 0.86, 0.42, 0.035 ).mul( vRnd.mul( 0.5 ).add( 0.8 ) ), grain );
	m.sheenNode = vCol.mul( vT ).mul( 1.6 );
	m.sheenRoughnessNode = float( 0.45 );

	const mesh = new THREE.Mesh( g, m );
	mesh.frustumCulled = false;
	mesh.receiveShadow = true;
	mesh.userData.noFocus = true; // the lens and the walk never test the hairs
	mesh.userData.pollen = pollen;
	return mesh;

}
