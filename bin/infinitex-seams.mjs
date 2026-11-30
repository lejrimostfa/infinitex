#!/usr/bin/env node
// Hard corners and texture seams of the meshes in GLB files, or of the
// geometries a module exports (src/tools/seamCheck.js has the rules).
//   npx infinitex-seams model.glb [more.glb] [--hard 60] [--run 0.03] [--strict]
//   npx infinitex-seams geoms.mjs     a module whose default export is a
//                                     function returning { name: BufferGeometry }
// --run: the longest seam on a top that passes, in the mesh's units (a
// rounded corner keeps one about its radius long).
// --strict: exit 1 when a mesh has a bare corner, a longer seam on a top or more
// than 1% of its area with smeared uv.
// Node transforms are ignored: lengths are in each mesh's own units.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkSeams, seamsOf } from '../src/tools/seamCheck.js';

const argv = process.argv.slice( 2 ), files = [], opt = { hardDeg: 60 };
let run = 0.03;
let strict = false;
for ( let i = 0; i < argv.length; i ++ ) {

	if ( argv[ i ] === '--hard' ) opt.hardDeg = + argv[ ++ i ];
	else if ( argv[ i ] === '--strict' ) strict = true;
	else if ( argv[ i ] === '--run' ) run = + argv[ ++ i ];
	else files.push( argv[ i ] );

}

if ( ! files.length ) { console.error( 'usage: infinitex-seams <file.glb | geoms.mjs> ... [--hard deg] [--strict]' ); process.exit( 2 ); }

// The meshes of a GLB, read from its JSON and binary chunks.
function glbMeshes( path ) {

	const buf = readFileSync( path ), dv = new DataView( buf.buffer, buf.byteOffset, buf.byteLength );
	if ( dv.getUint32( 0, true ) !== 0x46546C67 ) throw new Error( path + ': not a GLB' );
	let at = 12, json = null, bin = null;
	while ( at < buf.length ) {

		const len = dv.getUint32( at, true ), type = dv.getUint32( at + 4, true ), body = buf.subarray( at + 8, at + 8 + len );
		if ( type === 0x4E4F534A ) json = JSON.parse( body.toString( 'utf8' ) ); else if ( type === 0x004E4942 ) bin = body;
		at += 8 + len;

	}

	const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, TYPE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
	const read = ( id ) => {

		if ( id === undefined ) return null;
		const a = json.accessors[ id ], v = json.bufferViews[ a.bufferView ], T = TYPE[ a.componentType ], n = SIZE[ a.type ];
		const start = ( v.byteOffset ?? 0 ) + ( a.byteOffset ?? 0 ), stride = v.byteStride ?? n * T.BYTES_PER_ELEMENT;
		const out = new ( T === Float32Array ? Float32Array : Uint32Array )( a.count * n ), src = new DataView( bin.buffer, bin.byteOffset + start );
		const get = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[ a.componentType ];
		for ( let i = 0; i < a.count; i ++ ) for ( let k = 0; k < n; k ++ ) out[ i * n + k ] = src[ get ]( i * stride + k * T.BYTES_PER_ELEMENT, true );
		return out;

	};

	const out = [];
	( json.meshes ?? [] ).forEach( ( m, mi ) => m.primitives.forEach( ( p, pi ) => {

		if ( ( p.mode ?? 4 ) !== 4 ) return;
		out.push( { name: `${ m.name ?? 'mesh' + mi }#${ pi }`, data: { position: read( p.attributes.POSITION ), normal: read( p.attributes.NORMAL ), uv: read( p.attributes.TEXCOORD_0 ), index: read( p.indices ) } } );

	} ) );
	return out;

}

const f = ( x ) => x.toFixed( 3 );
let bad = 0;
for ( const file of files ) {

	const list = file.endsWith( '.glb' ) ? glbMeshes( file ).map( ( m ) => ( { name: m.name, r: checkSeams( m.data, opt ) } ) )
		: Object.entries( await ( await import( pathToFileURL( resolve( file ) ).href ) ).default() ).map( ( [ name, g ] ) => ( { name, r: seamsOf( g, opt ) } ) );
	console.log( file );
	for ( const { name, r } of list ) {

		const flag = r.hard > 0 || r.longestUp > run || r.stretched > 0.01 * r.area;
		if ( flag ) bad ++;
		console.log( `  ${ flag ? 'WARN' : 'ok  ' } ${ name }: bare corners ${ f( r.hard ) }, seams ${ f( r.seams ) } of which on tops ${ f( r.seamsUp ) } (longest run ${ f( r.longestUp ) }), stretched ${ ( 100 * r.stretched / ( r.area || 1 ) ).toFixed( 1 ) }% of the area` );
		for ( const w of r.worst.slice( 0, 3 ) ) console.log( `         ${ w.kind } ${ f( w.len ) } at ${ w.mid.map( f ).join( ' ' ) }` );

	}

}

if ( bad ) console.log( `${ bad } mesh(es) with bare corners, seams on a top or smeared uv. Fix: round or chamfer the corners; for cloth, leather and wrapped matters, unfold the coordinates over the edges (infinitex/src/tools/unfoldCoords.js, docs/edges.md).` );
process.exit( strict && bad ? 1 : 0 );
