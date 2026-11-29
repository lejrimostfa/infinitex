// Checks that the temple's stored light (demo/assets/bake, tests/bake_export.mjs)
// is still the rooms' own: a visit must load both files, not bake. Prints how
// long each world took to be ready. Exits 1 if a file was refused (the rooms
// changed since the export: run node tests/bake_export.mjs again).
//
//   node tests/bake_stored.mjs [base]

import { launchBrowser } from './chromium.mjs';

const base = ( process.argv[ 2 ] ?? process.env.IX_BASE ?? 'http://localhost:5231' ).replace( /\/$/, '' );
const browser = await launchBrowser();
const tab = await browser.newPage( { viewport: { width: 1280, height: 720 } } );
const refused = [];
tab.on( 'console', ( m ) => { if ( m.text().startsWith( 'stored bake refused' ) ) refused.push( m.text() ); } );
tab.on( 'pageerror', ( e ) => { console.error( 'page error:', e.message ); process.exitCode = 1; } );
const t0 = Date.now(), at = () => ( ( Date.now() - t0 ) / 1000 ).toFixed( 0 ) + ' s';
await tab.goto( `${ base }/temple.html?nofly&steady` );
await tab.waitForFunction( () => window.__ix?.ready, null, { timeout: 900000, polling: 250 } );
const baths = at();
await tab.waitForFunction( () => window.__ix.lit, null, { timeout: 900000, polling: 250 } );
const gallery = at();
const stored = await tab.evaluate( () => ( { baths: window.__ix.baths.bake.stats.stored, gallery: window.__ix.gallery.bake.stats.stored } ) );
console.log( `baths ready after ${ baths }, light ${ stored.baths ? 'from its file' : 'BAKED LIVE' }` );
console.log( `gallery lit after ${ gallery }, light ${ stored.gallery ? 'from its file' : 'BAKED LIVE' }` );
for ( const r of refused ) console.log( r );
if ( ! stored.baths || ! stored.gallery ) { console.log( 'STORED BAKE STALE: run node tests/bake_export.mjs' ); process.exitCode = 1; } else console.log( 'STORED BAKE OK' );
await browser.close();
