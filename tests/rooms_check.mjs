// Checks the room builders as a game uses them (rooms.html, demo/rooms.js): one renderer, both rooms,
// the gallery moved to GALLERY_AT (the baths moved too, by as much the other way), and a prepare hook that gives every mesh its own material. Each
// must draw the same picture as the room built at the origin, without the hook. Prints per view the
// largest and the mean difference (0..255), the share of pixels off by more than 2, and the largest
// difference of the means of 16 x 16 pixel blocks; and whether each room's stored light was taken.
// Exits 1 if a stored light was refused, or a picture differs by more than the limits below.
//
// Moved 40 m, the gallery's positions round off differently in 32 bits: the specks a matter draws
// without anti-aliasing (the sandstone's pores) flip here and there, 1% of the pixels at most, and
// the blocks stay within a level. A shader left in the world's frame moves its whole pattern: a
// sculpture veined on positionWorld gave blocks 26 levels apart (tried 2026-11-30).
//
//   node tests/rooms_check.mjs [base]          (the dev server: npm run dev)

import { launchBrowser } from './chromium.mjs';

const base = ( process.argv[ 2 ] ?? process.env.IX_BASE ?? 'http://localhost:5211' ).replace( /\/$/, '' );
const FLAGS = 'still&steady&fullres&notaa&nofly';
// The gallery 40 m off the origin: positions round off differently in 32 bits, a few pixels move by a step.
const LIMIT = { mean: 0.2, block: 2 }; // the mean difference, the largest difference of the blocks' means
const W = 960, H = 540, B = 16;
const browser = await launchBrowser();
const decoder = await browser.newPage();
const frames = ( page, n ) => page.evaluate( ( n ) => new Promise( ( r ) => { let k = 0; const f = () => { if ( ++ k >= n ) r(); else requestAnimationFrame( f ); }; requestAnimationFrame( f ); } ), n );
const pixels = async ( png ) => decoder.evaluate( async ( b64 ) => {

	const bitmap = await createImageBitmap( await ( await fetch( 'data:image/png;base64,' + b64 ) ).blob() );
	const c = new OffscreenCanvas( bitmap.width, bitmap.height ), g = c.getContext( '2d' );
	g.drawImage( bitmap, 0, 0 );
	return Array.from( g.getImageData( 0, 0, c.width, c.height ).data );

}, png.toString( 'base64' ) );

async function shoot( query, views ) {

	const page = await browser.newPage( { viewport: { width: W, height: H } } );
	const refused = [];
	page.on( 'console', ( m ) => { if ( m.text().startsWith( 'stored bake refused' ) ) refused.push( m.text() ); } );
	page.on( 'pageerror', ( e ) => { console.error( 'page error:', e.message ); process.exitCode = 1; } );
	await page.goto( `${ base }/rooms.html?${ FLAGS }&${ query }` );
	await page.waitForFunction( () => window.__ix?.ready === true, null, { timeout: 600000, polling: 250 } );
	const info = await page.evaluate( () => ( { stored: { baths: window.__ix.baths.bake.stats.stored, gallery: window.__ix.gallery.bake.stats.stored }, prepared: window.__ix.prepared, at: window.__ix.gallery.group.position.toArray(), bathsAt: window.__ix.baths.group.position.toArray() } ) );
	const shots = {};
	for ( const v of views ) {

		await page.evaluate( ( v ) => window.__ix.view( v ), v );
		await frames( page, 30 );
		shots[ v ] = await pixels( await page.screenshot( { type: 'png' } ) );

	}
	await page.close();
	return { ...info, refused, shots };

}

function diff( a, b ) {

	let max = 0, sum = 0, off = 0;
	const blocks = new Float64Array( Math.ceil( W / B ) * Math.ceil( H / B ) * 3 );
	for ( let i = 0; i < a.length; i += 4 ) {

		let m = 0;
		const p = i / 4, at = ( Math.floor( p / W / B ) * Math.ceil( W / B ) + Math.floor( p % W / B ) ) * 3;
		for ( let k = 0; k < 3; k ++ ) { const d = Math.abs( a[ i + k ] - b[ i + k ] ); sum += d; m = Math.max( m, d ); blocks[ at + k ] += a[ i + k ] - b[ i + k ]; }
		max = Math.max( max, m ); if ( m > 2 ) off ++;

	}
	let block = 0;
	for ( const x of blocks ) block = Math.max( block, Math.abs( x ) / ( B * B ) );
	return { max, mean: sum / ( a.length / 4 * 3 ), share: off / ( a.length / 4 ), block };

}

const ROOMS = { gallery: [ 'door', 'under', 'glass', 'steps' ], baths: [ 'hall', 'pool', 'window', 'dome' ] };
const RUNS = { gallery: [ 'at=zero', '', 'cloned', 'at=zero&cloned' ], baths: [ 'at=zero', 'at=zero&bathsat=-40,0,-7.946', 'at=zero&cloned' ] };
for ( const [ room, views ] of Object.entries( ROOMS ) ) {

	const runs = {};
	for ( const q of RUNS[ room ] ) {

		runs[ q ] = await shoot( `room=${ room }&${ q }`, views );
		const r = runs[ q ];
		const where = ( p ) => `[ ${ p.map( ( x ) => + x.toFixed( 3 ) ).join( ', ' ) } ]`;
		console.log( `${ room } ${ q || 'at=GALLERY_AT' }: baths at ${ where( r.bathsAt ) }, gallery at ${ where( r.at ) }, light ${ r.stored.baths && r.stored.gallery ? 'from both files' : 'BAKED LIVE ' + JSON.stringify( r.stored ) }, ${ r.prepared.meshes } meshes prepared ${ JSON.stringify( r.prepared.kinds ) }` );
		for ( const t of r.refused ) console.log( '  ' + t );
		if ( ! r.stored.baths || ! r.stored.gallery ) process.exitCode = 1;

	}
	const ref = runs[ 'at=zero' ];
	for ( const q of RUNS[ room ].slice( 1 ) ) for ( const v of views ) {

		const d = diff( ref.shots[ v ], runs[ q ].shots[ v ] ), bad = d.mean > LIMIT.mean || d.block > LIMIT.block;
		console.log( `  ${ room } ${ v.padEnd( 6 ) } ${ ( q || 'at=GALLERY_AT' ).padEnd( 28 ) } vs at=zero: max ${ String( d.max ).padStart( 3 ) }  mean ${ d.mean.toFixed( 4 ) }  off by >2: ${ ( d.share * 100 ).toFixed( 3 ) }%  blocks ${ d.block.toFixed( 2 ) }${ bad ? '  TOO DIFFERENT' : '' }` );
		if ( bad ) process.exitCode = 1;

	}

}
console.log( process.exitCode ? 'ROOMS CHECK FAILED' : 'ROOMS CHECK OK' );
await browser.close();
