// The temple's short film (tests/reel.mjs), 90 s: four passages of the full
// walk (tests/reels/temple.mjs), cut together.
//   0 to 18 s     the baths' hall, between the benches, up to the dome
//   18 to 48 s    at the glass, the whale comes out and passes
//   48 to 64 s    the end of the corridor, the bronze doors open, into the gallery
//   64 to 90 s    the statue from below, the cabinet of minerals, the stained glass
// Each passage plays the full film's own path at its own time, so the camera,
// the whale and the doors are as in the full film. A cut starts a new walk.
// Render: IX_BASE=... REEL_QUERY=notaa REEL_RATIO=2 node tests/reel.mjs tests/reels/temple_short.mjs out/temple_short.mp4
export const url = '/temple.html?fullres&nofly';
export const seconds = 90;
export const title = { text: 'Infinitex', sub: 'The temple', seconds: 4 };
export const end = { text: 'github.com/lejrimostfa/infinitex', sub: 'Open source, MIT. Runs in the browser.', seconds: 4 };
export const captions = [];

export async function setup( ix ) {

	// The full film's module, served by the dev server. Its length reads process.env: give it one.
	globalThis.process ??= { env: {} };
	window.__full = await import( '/tests/reels/temple.mjs' );
	await window.__full.setup( ix );
	// [ film start, full film start ] in seconds, in order.
	window.__cuts = [ [ 0, 0 ], [ 18, 38 ], [ 48, 143 ], [ 64, 180 ] ];
	window.__cut = - 1;

}

export function pose( ix, t, dt ) {

	let i = window.__cuts.length - 1;
	while ( i > 0 && t < window.__cuts[ i ][ 0 ] ) i --;
	const [ from, at ] = window.__cuts[ i ], cut = i !== window.__cut;
	window.__cut = i;
	window.__full.pose( ix, at + t - from, cut ? 0 : dt );

}
