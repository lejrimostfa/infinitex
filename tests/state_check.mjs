// Check a surface state (core/states.js) on a built-in family: the quality
// gate, a contact sheet at every gate height and, on request, the frame cost.
//   node tests/state_check.mjs <family> '<preset json>' [options]
//   node tests/state_check.mjs stone '{"mode":"plaster","verdigris":1}' --wall
// Options:
//   --wall         the swatch stands up: run-off, drips and plumes follow
//                  world down, and a flat swatch has no way down
//   --backend b    webgpu (default), webgl or both
//   --out dir      where the sheets go (default ./infinitex-check/states)
//   --tag t        file name of the sheet (default: the family)
//   --tile n       tile size of the sheet in pixels (default 256)
//   --perf         frame cost at 30 cm, 2 cm and 1.5 mm, state on against
//                  the same preset with --off keys set to 0
//   --off k1,k2    the state keys --perf turns off for its reference
// Starts its own server on this checkout, so the code it draws is the code
// on disk (a long-running dev server can serve stale modules). Exits 1 when
// the gate fails or the page throws.

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/kit/check/server.mjs';
import { launchBrowser } from './chromium.mjs';
import { HEIGHTS, LIMITS } from './gate-limits.js';

const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const argv = process.argv.slice( 2 ), opt = { backend: 'webgpu', tile: '256' }, pos = [];
for ( let i = 0; i < argv.length; i ++ ) {

	const a = argv[ i ];
	if ( a === '--wall' || a === '--perf' ) opt[ a.slice( 2 ) ] = true;
	else if ( a.startsWith( '--' ) ) opt[ a.slice( 2 ) ] = argv[ ++ i ];
	else pos.push( a );

}

if ( ! pos[ 0 ] ) { console.error( "usage: node tests/state_check.mjs <family> '<preset json>' [--wall] [--backend b] [--out dir] [--tag t] [--perf --off keys]" ); process.exit( 2 ); }
const family = pos[ 0 ], preset = JSON.parse( pos[ 1 ] ?? '{}' );
const out = resolve( process.cwd(), opt.out ?? 'infinitex-check/states' );
mkdirSync( out, { recursive: true } );

const server = await startServer( root );
const browser = await launchBrowser();
const backends = opt.backend === 'both' ? [ 'webgpu', 'webgl' ] : [ opt.backend ];
let ok = true;

// One page at a time: several pages on the GPU hang Playwright.
async function open( backend, p ) {

	const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( e.message ) );
	const q = new URLSearchParams( { family: '/src/families/terrazzo/index.js', name: family, preset: JSON.stringify( p ) } );
	await page.goto( `${ server.url }check.html?${ q }${ opt.wall ? '&wall' : '' }${ backend === 'webgl' ? '&webgl' : '' }` );
	try { await page.waitForFunction( () => window.__ixCheck?.ready || window.__ixCheckFailed, null, { timeout: 120000 } ); } catch { errors.push( 'the page never became ready' ); }
	errors.push( ...await page.evaluate( () => window.__ixCheck?.errors ?? [] ) );
	return { page, errors };

}

for ( const backend of backends ) {

	const { page, errors } = await open( backend, preset );
	if ( errors.length ) { console.log( `${ backend }: FAIL, page errors:\n  ${ errors.join( '\n  ' ) }` ); ok = false; await page.close(); continue; }
	const { rows } = await page.evaluate( ( h ) => window.__ixCheck.gate( h ), HEIGHTS );
	console.log( `\n${ backend }${ opt.wall ? ' (wall)' : '' }  height_m  meanShift  shimmer` );
	for ( const r of rows ) {

		const bad = r.meanShift > LIMITS.meanShift || r.shimmer > LIMITS.shimmer;
		ok &&= ! bad;
		console.log( `${ r.d.toFixed( 3 ).padStart( 18 ) }  ${ ( r.meanShift * 100 ).toFixed( 1 ).padStart( 8 ) }%  ${ r.shimmer.toFixed( 2 ).padStart( 7 ) }${ bad ? '  FAIL' : '' }` );

	}

	const png = await page.evaluate( ( [ h, T ] ) => window.__ixCheck.sheet( h, T ), [ HEIGHTS, Number( opt.tile ) ] );
	const file = join( out, `${ opt.tag ?? family }${ opt.wall ? '-wall' : '' }-${ backend }.png` );
	writeFileSync( file, Buffer.from( png.split( ',' )[ 1 ], 'base64' ) );
	console.log( `sheet ${ file }` );
	let perf = opt.perf ? await page.evaluate( () => window.__ixCheck.perf( [ 0.3, 0.02, 0.0015 ], 20 ) ) : null;
	await page.close();
	if ( perf ) {

		const bare = { ...preset };
		for ( const k of ( opt.off ?? '' ).split( ',' ).filter( Boolean ) ) bare[ k ] = 0;
		const ref = await open( backend, bare );
		const base = await ref.page.evaluate( () => window.__ixCheck.perf( [ 0.3, 0.02, 0.0015 ], 20 ) );
		await ref.page.close();
		console.log( '  dist_m   state_ms   bare_ms   added_ms   (1080p, cost above a grey frame)' );
		perf.forEach( ( r, i ) => console.log( `${ r.d.toFixed( 4 ).padStart( 8 ) }  ${ r.cost.toFixed( 2 ).padStart( 9 ) }  ${ base[ i ].cost.toFixed( 2 ).padStart( 8 ) }  ${ ( r.cost - base[ i ].cost ).toFixed( 2 ).padStart( 9 ) }` ) );

	}

}

await browser.close();
await server.close();
console.log( ok ? '\nSTATE CHECK PASSED' : '\nSTATE CHECK FAILED' );
process.exit( ok ? 0 : 1 );
