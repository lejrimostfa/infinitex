// Runs the pages' own benchmark (demo/bench.js: a fixed camera walk at a fixed
// resolution) and prints one line a page. The same numbers as the Play button.
//
//   node tests/bench.mjs [base] [width] [height] [extra query]
//   node tests/bench.mjs http://localhost:5231 1920 1080
//   node tests/bench.mjs https://lejrimostfa.github.io/infinitex 1920 1080 livespots
//
// Depth of field is on, as a visitor has it.
import { launchBrowser } from './chromium.mjs';
const [ base = 'http://localhost:5231', width = '1920', height = '1080', extra = '' ] = process.argv.slice( 2 );
const browser = await launchBrowser();
// BENCH_PAGE=thermes or gallery runs one page only.
for ( const [ page, query ] of [ [ 'thermes.html', 'dof&nofly' ], [ 'gallery.html', 'dof' ] ].filter( ( p ) => ! process.env.BENCH_PAGE || p[ 0 ].startsWith( process.env.BENCH_PAGE ) ) ) {

	const tab = await browser.newPage( { viewport: { width: + width, height: + height } } );
	const t0 = Date.now();
	await tab.goto( `${ base }/${ page }?${ query }${ extra ? '&' + extra : '' }` );
	await tab.waitForFunction( () => window.__ix?.ready, null, { timeout: 900000 } );
	const load = ( ( Date.now() - t0 ) / 1000 ).toFixed( 0 );
	const r = await tab.evaluate( () => window.__ix.bench.run() );
	console.log( `${ r.name.padEnd( 8 ) } ${ r.width }x${ r.height }  mean ${ String( r.fps ).padStart( 5 ) }  median ${ String( r.medianFps ).padStart( 5 ) }  slowest 1% ${ String( r.low1Fps ).padStart( 5 ) }  worst ${ String( r.worstMs ).padStart( 6 ) } ms  draws ${ r.drawCalls }  triangles ${ Math.round( r.triangles / 1000 ) }k  ready after ${ load } s  hitches ${ r.hitches.map( ( h ) => h[ 1 ] + 'ms@' + h[ 0 ] + 's' ).join( ' ' ) }` );
	await tab.close();

}
await browser.close();
