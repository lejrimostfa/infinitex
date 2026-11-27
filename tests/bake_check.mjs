// Check of the vertex bake on a real GPU. Needs a dev server.
//   IX_URL=http://localhost:5231/ node tests/bake_check.mjs [outDir]
// Bakes the test hall three ways (fine mesh, coarse mesh cut by the bake,
// baked light alone) and prints the records, the timings and the mean light.
// Fails on a NaN, on an unlit hall, or when the fine and the coarse hall
// disagree by more than 15% on the light per square metre.

import { launchBrowser } from './chromium.mjs';

const BASE = ( process.env.IX_URL ?? 'http://localhost:5211/' ) + 'bake.html';
const out = process.argv[ 2 ];
const browser = await launchBrowser();
let failed = false;
const results = {};

for ( const [ name, query ] of [ [ 'fine', '?edge=0' ], [ 'coarse', '?coarse' ], [ 'light', '?coarse&view=light' ], [ 'window', '?coarse&window&still' ] ] ) {

	const page = await browser.newPage( { viewport: { width: 1280, height: 720 } } );
	page.on( 'pageerror', ( e ) => { console.error( `[${ name }] page error:`, e.message ); failed = true; } );
	page.on( 'console', ( m ) => { if ( m.type() === 'error' ) console.error( `[${ name }]`, m.text() ); } );
	await page.goto( BASE + query );
	await page.waitForFunction( () => window.__bake?.bake.state === 'done', null, { timeout: 120000 } );
	const r = await page.evaluate( async () => {

		const b = window.__bake.bake, d = await b.read(), R = b.stats.records;
		let nan = 0, unlit = 0; const sum = [ 0, 0, 0 ];
		for ( let i = 0; i < R; i ++ ) {

			if ( ! isFinite( d[ i * 4 ] + d[ i * 4 + 1 ] + d[ i * 4 + 2 ] ) ) { nan ++; continue; }
			if ( d[ i * 4 + 3 ] === 0 ) unlit ++;
			for ( let k = 0; k < 3; k ++ ) sum[ k ] += d[ i * 4 + k ];

		}

		const area = await b.areaMean();
		const glow = b.layers.glow ? await b.areaMean( 'glow' ) : null;
		return { glow, ...b.stats, seconds: b.seconds, gatherMs: await b.measure( 8 ), nan, unlit, mean: sum.map( ( x ) => x / R ), area };

	} );
	results[ name ] = r;
	console.log( `${ name.padEnd( 7 ) } ${ String( r.records ).padStart( 7 ) } records  bake ${ r.seconds.toFixed( 2 ) } s (shader ${ r.compileSeconds.toFixed( 2 ) } s, prepare ${ r.prepareSeconds.toFixed( 2 ) } s)  gather ${ r.gatherMs.toFixed( 1 ) } ms  light per m2 ${ r.area.map( ( x ) => x.toFixed( 3 ) ).join( ' ' ) }  nan ${ r.nan }  unlit ${ r.unlit }` );
	if ( r.nan > 0 || r.area[ 1 ] <= 0 ) failed = true;
	if ( r.glow ) { console.log( `        glow layer per m2 ${ r.glow.map( ( x ) => x.toFixed( 3 ) ).join( ' ' ) }` ); if ( ! ( r.glow[ 2 ] > r.glow[ 0 ] && r.glow[ 2 ] > 0 ) ) failed = true; }
	if ( out ) { await page.waitForTimeout( 300 ); await page.screenshot( { path: `${ out }/bake_${ name }.png` } ); }
	await page.close();

}

const a = results.fine.area[ 1 ], b = results.coarse.area[ 1 ], gap = Math.abs( a - b ) / Math.max( a, b );
console.log( `fine vs coarse, green light per m2: ${ ( gap * 100 ).toFixed( 1 ) }% apart` );
if ( gap > 0.15 ) failed = true;
await browser.close();
console.log( failed ? 'BAKE CHECK FAILED' : 'BAKE CHECK PASSED' );
process.exit( failed ? 1 : 0 );
