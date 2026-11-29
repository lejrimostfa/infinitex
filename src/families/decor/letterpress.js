// Letterpress on paper: metal type inked and pressed into the sheet.
//   L0 the page  lines of text every size_mm, in paragraphs with a ragged
//                right edge and a blank line between them
//   L1 type      letters built from the strokes type is made of: stems,
//                bars and a bowl, feature_mm thick. Not a real alphabet:
//                the texture of a text, never a word
//   L1 squeeze   the press pushes the ink out to the edge of each stroke
//                (amount): a darker rim, a paler middle, a faint halo of
//                ink just outside
//   L2 bite      the type sinks into the paper (relief): a bevelled dent
//                under every stroke. Ink mottled by the fibres
// color = the ink. Strokes thinner than a pixel keep their light (thin);
// letters near a pixel hand over the mean cover of a line.

import { vec2, vec3, float, floor, fract, step, clamp, smoothstep, min, mix } from 'three/tsl';
import { fadeIn, fadeOn, gate, surfaceGradient } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';

// Distance from l to the segment a b (meters).
const seg = ( l, a, b ) => {

	const pa = l.sub( a ), ba = b.sub( a );
	return pa.sub( ba.mul( clamp( pa.dot( ba ).div( ba.dot( ba ) ), 0, 1 ) ) ).length();

};

export function buildLetterpress( p, fp, u ) {

	const H = u.sizeM, xh = H.mul( 0.5 ), gw = xh.mul( 0.62 ), sw = u.featureM, s = u.seed;
	const row = floor( p.y.div( H ) ).toVar(), ry = fract( p.y.div( H ) ).mul( H );
	const col = floor( p.x.div( gw ) ).toVar(), gx = fract( p.x.div( gw ) );
	// Paragraphs: seven lines then a blank one; each line ends where it ends.
	const para = floor( row.div( 8 ) ), lineNo = row.sub( para.mul( 8 ) );
	const block = floor( p.x.div( gw.mul( 46 ) ) ), inBlock = col.sub( block.mul( 46 ) );
	const hl = hash1( vec2( row, block.add( s ) ) );
	const end = float( 40 ).sub( hl.mul( 8 ) ).sub( step( 6.5, lineNo ).mul( hl.mul( 22 ) ) ); // the last line is short
	const text = step( 0.5, lineNo ).mul( step( 2.5, inBlock ) ).mul( step( inBlock, end ) ).toVar();
	const band = smoothstep( 0.2, 0.26, ry.div( H ) ).mul( smoothstep( 0.8, 0.74, ry.div( H ) ) ); // the height of the letters

	const wG = fadeIn( gw, fp, 1.5, 4.0 ).toVar();
	const G = gate( fadeOn( gw, fp, 1.5 ).and( text.greaterThan( 0.5 ) ), { d: 1, on: 0 }, () => {

		const hg = hash3( wrapCoord( vec2( col, row ) ).add( s.mul( 3.1 ) ) ), hk = hash3( wrapCoord( vec2( col, row ) ).add( s.mul( 1.7 ).add( 7.7 ) ) );
		// The letter's box, meters: x across 0..mx, y up 0..my.
		const mx = gw.mul( 0.74 ), my = xh;
		const l = vec2( gx.sub( 0.13 ).mul( gw ), ry.sub( H.mul( 0.25 ) ) );
		const far = float( 1 );
		const stroke = ( on, a, b ) => mix( far, seg( l, a, b ), on );
		const P = ( x, y ) => vec2( mx.mul( x ), my.mul( y ) );
		const stem1 = step( 0.45, hg.x ), tall = step( 0.7, hk.z ).mul( 0.45 ).add( 1 ), low = step( 0.85, hk.y ).mul( - 0.4 );
		let d = stroke( stem1, P( 0.06, low ), P( 0.06, tall ) );
		d = min( d, stroke( step( 0.7, hg.y ), P( 0.5, 0 ), P( 0.5, 1 ) ) );
		d = min( d, stroke( step( 0.5, hk.x ), P( 0.94, 0 ), P( 0.94, 1 ) ) );
		d = min( d, stroke( step( 0.6, hk.y ), P( 0.06, 0.02 ), P( 0.94, 0.02 ) ) );
		d = min( d, stroke( step( 0.55, fract( hg.x.mul( 7.3 ) ) ), P( 0.06, 0.52 ), P( 0.94, 0.52 ) ) );
		d = min( d, stroke( step( 0.6, fract( hg.y.mul( 5.1 ) ) ), P( 0.06, 0.98 ), P( 0.94, 0.98 ) ) );
		// A bowl when there is no first stem, or by chance.
		const bowl = stem1.oneMinus().max( step( 0.6, fract( hk.x.mul( 9.7 ) ) ) );
		const c = l.sub( P( 0.5, 0.5 ) );
		d = min( d, mix( far, vec2( c.x, c.y.mul( mx ).div( my ) ).length().sub( mx.mul( 0.47 ) ).abs(), bowl ) );
		return { d, on: step( hg.z, 0.83 ) }; // the rest are spaces

	}, [ p, fp, col, row, text ] );
	const on = G.on.mul( text );
	const e = sw.mul( 0.5 ).sub( G.d ); // > 0 inside a stroke
	const ink = thin( G.d, sw.mul( 0.5 ), fp ).mul( on );
	// Squeeze: the rim holds more ink, a little got out.
	const rim = smoothstep( sw.mul( 0.5 ), sw.mul( 0.1 ), e );
	const halo = thin( G.d, sw.mul( 0.62 ), fp ).mul( on ).mul( ink.oneMinus() ).mul( 0.35 ).mul( u.amount );
	const mot = valueNoise( wrapCoord( p.div( 6e-5 ) ).add( 5.5 ) ).sub( 0.5 ).mul( fadeIn( float( 6e-5 ), fp, 2.0, 5.0 ) );
	const near = ink.mul( mix( float( 0.9 ), rim.mul( 0.28 ).add( 0.72 ), u.amount ) ).add( halo ).mul( mot.mul( 0.25 ).add( 1 ) );
	// Far: a line of text is a grey band, 2.3 strokes of ink per letter.
	const mean = sw.mul( 2.3 ).div( gw ).min( 1 ).mul( 0.83 ).mul( text ).mul( mix( float( 0.5 ), band, fadeIn( H, fp, 1.5, 4.0 ) ) );
	const dens = mix( mean, near, wG ).clamp( 0, 1 );
	// The bite of the type.
	const dent = surfaceGradient( smoothstep( sw.mul( - 0.15 ), sw.mul( 0.2 ), e ).mul( on ).mul( wG ).mul( u.relief ).mul( - 4e-5 ), p ).mul( fadeIn( sw, fp, 1.5, 4.0 ) );
	return { tint: mix( vec3( 1 ), u.color, dens.mul( 0.95 ) ), cover: float( 0 ), dent, film: dens.mul( 0.4 ), filmRough: float( 0.55 ) };

}
