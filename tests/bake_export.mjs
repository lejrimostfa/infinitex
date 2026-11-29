// Bakes the temple's light once and keeps it in the repository, so a visit
// loads it instead of baking it (src/bake/stored.js, demo/temple.js).
//
//   node tests/bake_export.mjs [base]
//   IX_BASE=http://localhost:5231 node tests/bake_export.mjs
//
// Run it again whenever the rooms change in what shapes their light: their
// geometry, a matter's colour, a lamp, the sun, the passes. A visit whose
// scene no longer matches its file bakes live (and says so in the console);
// tests/bake_stored.mjs fails in that case. Each run adds the files' size to
// the git history: run it when the rooms change, not on every commit.
//
// Writes demo/assets/bake/temple-baths.ixbake and temple-gallery.ixbake.
// Needs the dev server (npm run dev); takes about three minutes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './chromium.mjs';

const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const base = ( process.argv[ 2 ] ?? process.env.IX_BASE ?? 'http://localhost:5231' ).replace( /\/$/, '' );
const out = join( root, 'demo/assets/bake' );
mkdirSync( out, { recursive: true } );

const browser = await launchBrowser();
const tab = await browser.newPage( { viewport: { width: 1280, height: 720 } } );
tab.on( 'pageerror', ( e ) => { console.error( 'page error:', e.message ); process.exitCode = 1; } );
const t0 = Date.now();
// ?livebake: bake here, whatever is stored. ?behind=30: the gallery bakes at full speed behind the baths.
await tab.goto( `${ base }/temple.html?livebake&nofly&steady&behind=30` );
await tab.waitForFunction( () => window.__ix?.lit, null, { timeout: 1200000, polling: 1000 } );
console.log( `both worlds baked in ${ ( ( Date.now() - t0 ) / 1000 ).toFixed( 0 ) } s` );

for ( const world of [ 'baths', 'gallery' ] ) {

	const { key, records, data } = await tab.evaluate( async ( world ) => {

		const bake = window.__ix[ world ].bake, bytes = await bake.toFile();
		const url = await new Promise( ( done ) => { const r = new FileReader(); r.onload = () => done( r.result ); r.readAsDataURL( new Blob( [ bytes ] ) ); } );
		return { key: bake.key, records: bake.stats.records, data: url.slice( url.indexOf( ',' ) + 1 ) };

	}, world );
	const file = join( out, `temple-${ world }.ixbake` ), bytes = Buffer.from( data, 'base64' );
	writeFileSync( file, bytes );
	console.log( `${ world.padEnd( 8 ) } ${ records.toLocaleString() } records  key ${ key }  ${ ( bytes.length / 1e6 ).toFixed( 1 ) } MB  ${ file.slice( root.length + 1 ) }` );

}

await browser.close();
