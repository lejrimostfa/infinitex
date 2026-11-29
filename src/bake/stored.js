// Infinitex bake, kept in a file: the light of a scene that does not change
// is baked once, stored beside the page, and loaded instead of baked again
// on every visit (vertexbake.js: key, toFile, useStored).
//
//   key    what scene the light belongs to: the records, the triangles with
//          their colours and emission, the lights and the passes, rounded to
//          1 mm (so two browsers whose sines differ in the last bit agree).
//          A file whose key differs is refused: the page then bakes live.
//          The key cannot see the `tint` function (a stained glass's image):
//          change it, export again.
//   file   'IXBK', the header's length (u32), the header (JSON: v, key, R,
//          layers), then for each layer its light and the direction it comes
//          from, xyz in half floats: 12 bytes a record and a layer. Gzipped.
//
// Event bus: none.

export const FORMAT = 1;

// Two 32 bit FNV-1a hashes with different seeds, fed integers.
function hasher() {

	let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
	return {
		int( q ) { q |= 0; a = Math.imul( a ^ q, 16777619 ); b = Math.imul( b ^ ( q * 31 + 7 ), 2246822519 ); },
		// Numbers rounded to `step`: 1e3 is a millimetre for metres.
		nums( array, step = 1e3 ) { for ( let i = 0; i < array.length; i ++ ) this.int( Math.round( array[ i ] * step ) ); },
		text( s ) { for ( let i = 0; i < s.length; i ++ ) this.int( s.charCodeAt( i ) ); },
		get hex() { return ( a >>> 0 ).toString( 16 ).padStart( 8, '0' ) + ( b >>> 0 ).toString( 16 ).padStart( 8, '0' ); },
	};

}

// recs: the records (position, fan start, normal, fan end). geometry: the merged scene (position,
// uv1 = record and packed colour, ixe = emission). settings: anything plain that shapes the light.
export function bakeKey( { recs, geometry, settings } ) {

	const h = hasher();
	h.int( FORMAT );
	h.nums( recs );
	h.nums( geometry.attributes.position.array );
	h.nums( geometry.attributes.uv1.array, 1 );
	h.nums( geometry.attributes.ixe.array );
	h.text( JSON.stringify( settings, ( k, v ) => typeof v === 'number' ? Math.round( v * 1e4 ) / 1e4 : v ) );
	return h.hex;

}

// Half floats, by bits (no Float16Array needed).
const f32 = new Float32Array( 1 ), u32 = new Uint32Array( f32.buffer );
function toHalf( x ) {

	f32[ 0 ] = x;
	const b = u32[ 0 ], s = ( b >>> 16 ) & 0x8000, e = ( b >>> 23 ) & 0xff, m = b & 0x7fffff;
	if ( e === 0xff ) return s | 0x7c00 | ( m ? 0x200 : 0 );
	const h = e - 127 + 15;
	if ( h >= 0x1f ) return s | 0x7bff; // past the largest half: the largest
	if ( h <= 0 ) { if ( h < - 10 ) return s; const mm = m | 0x800000; return s | ( ( mm >> ( 14 - h ) ) + ( ( mm >> ( 13 - h ) ) & 1 ) ); }
	return s | ( ( h << 10 ) | ( m >> 13 ) ) + ( ( m >> 12 ) & 1 );

}
function fromHalf( h ) {

	const s = h & 0x8000 ? - 1 : 1, e = ( h >> 10 ) & 0x1f, m = h & 0x3ff;
	if ( e === 0 ) return s * m * 5.960464477539063e-8;
	if ( e === 0x1f ) return m ? NaN : s * Infinity;
	return s * ( 1 + m / 1024 ) * 2 ** ( e - 15 );

}

async function through( bytes, stream ) {

	return new Uint8Array( await new Response( new Blob( [ bytes ] ).stream().pipeThrough( stream ) ).arrayBuffer() );

}

// layers: [ { name, light: Float32Array R x 4, from: Float32Array R x 4 } ]. Returns gzipped bytes.
export async function encode( { key, R, layers } ) {

	const head = new TextEncoder().encode( JSON.stringify( { v: FORMAT, key, R, layers: layers.map( ( l ) => l.name ) } ) );
	const start = 8 + Math.ceil( head.length / 4 ) * 4, out = new ArrayBuffer( start + layers.length * R * 12 );
	const view = new DataView( out );
	new Uint8Array( out ).set( [ 73, 88, 66, 75 ] ); // IXBK
	view.setUint32( 4, head.length, true );
	new Uint8Array( out, 8, head.length ).set( head );
	const halves = new Uint16Array( out, start );
	let o = 0;
	for ( const l of layers ) for ( const a of [ l.light, l.from ] ) for ( let r = 0; r < R; r ++ ) for ( let k = 0; k < 3; k ++ ) halves[ o ++ ] = toHalf( a[ r * 4 + k ] );
	return through( new Uint8Array( out ), new CompressionStream( 'gzip' ) );

}

// bytes: the file, gzipped or not. Returns { head, layer( k ) -> { light, from } as Float32Array R x 4 } or null.
export async function decode( bytes ) {

	if ( bytes[ 0 ] === 0x1f && bytes[ 1 ] === 0x8b ) bytes = await through( bytes, new DecompressionStream( 'gzip' ) );
	if ( bytes.length < 8 || String.fromCharCode( ...bytes.subarray( 0, 4 ) ) !== 'IXBK' ) return null;
	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength ), n = view.getUint32( 4, true );
	const head = JSON.parse( new TextDecoder().decode( bytes.subarray( 8, 8 + n ) ) ), R = head.R;
	const start = 8 + Math.ceil( n / 4 ) * 4;
	if ( bytes.length < start + head.layers.length * R * 12 ) return null;
	const halves = new Uint16Array( bytes.buffer.slice( bytes.byteOffset + start, bytes.byteOffset + start + head.layers.length * R * 12 ) );
	const unpack = ( o ) => { const a = new Float32Array( R * 4 ); for ( let r = 0; r < R; r ++ ) { for ( let k = 0; k < 3; k ++ ) a[ r * 4 + k ] = fromHalf( halves[ o + r * 3 + k ] ); a[ r * 4 + 3 ] = 1; } return a; };
	return { head, layer: ( k ) => ( { light: unpack( k * R * 6 ), from: unpack( k * R * 6 + R * 3 ) } ) };

}

// Fetches a stored bake. Returns the decoded file, or null (missing, unreadable).
export async function fetchBake( url ) {

	try {

		const res = await fetch( url );
		if ( ! res.ok ) return null;
		return await decode( new Uint8Array( await res.arrayBuffer() ) );

	} catch ( e ) {

		console.warn( 'stored bake not read:', url, e.message );
		return null;

	}

}
