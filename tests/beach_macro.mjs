// Macro stills of the paper beach: each subject of the tour (demo/tours/
// beach.js) from several distances, to judge what the matters show close.
//   IX_BASE=http://localhost:5213 node tests/beach_macro.mjs <outdir> [--q=extra&query] [--d=1,0.2,0.05] [--only=0,2]
import { launchBrowser } from './chromium.mjs';
import { mkdirSync } from 'node:fs';
import { SUBJECTS } from '../demo/tours/beach.js';
const args = process.argv.slice( 2 );
const dir = args.shift();
const opt = ( k, d ) => ( args.find( ( a ) => a.startsWith( `--${ k }=` ) ) ?? `--${ k }=${ d }` ).slice( k.length + 3 );
const dists = opt( 'd', '0.3,0.05' ).split( ',' ).map( Number );
const only = opt( 'only', '' ) ? opt( 'only', '' ).split( ',' ).map( Number ) : SUBJECTS.map( ( _, i ) => i );
// Extra subjects: bare sand by the water.
const ALL = [ ...SUBJECTS, { at: [ 6, 0.3, - 2 ], from: [ 0.2, 1, 0.5 ], ground: true } ];
mkdirSync( dir, { recursive: true } );
const browser = await launchBrowser();
const page = await browser.newPage( { viewport: { width: 1280, height: 720 } } );
page.on( 'pageerror', ( e ) => console.error( 'page error:', e.message ) );
await page.goto( ( process.env.IX_BASE ?? 'http://localhost:5213' ) + '/beach.html?fullres&snap&' + opt( 'q', '' ) );
await page.waitForFunction( () => window.__ix?.ready, null, { timeout: 180000 } );
await page.addStyleTag( { content: 'body > *:not(canvas) { display: none !important; }' } );
await page.waitForTimeout( 3000 );
for ( const i of only.length ? only : ALL.map( ( _, k ) => k ) ) {

	const s = ALL[ i ];
	if ( ! s ) continue;
	for ( const d of dists ) {

		await page.evaluate( ( { s, d } ) => {

			const ix = window.__ix;
			ix.setTime( 0 );
			const n = Math.hypot( ...s.from );
			let at = s.at;
			if ( s.ground ) { const h = ix.surfaceAt( [ at[ 0 ], 50, at[ 2 ] ], [ at[ 0 ], - 50, at[ 2 ] ] ); if ( h ) at = h.point; }
			ix.controls.target.set( ...at );
			ix.camera.position.set( at[ 0 ] + s.from[ 0 ] / n * d, at[ 1 ] + s.from[ 1 ] / n * d, at[ 2 ] + s.from[ 2 ] / n * d );
			ix.camera.lookAt( ix.controls.target );
			ix.controls.update?.();

		}, { s, d } );
		await page.waitForTimeout( 2500 );
		await page.screenshot( { path: `${ dir }/s${ i }_${ d }.png` } );
		console.log( 'shot', i, d );

	}

}

await browser.close();
