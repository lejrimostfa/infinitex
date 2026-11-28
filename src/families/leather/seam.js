// A saddle stitch along the edge of the panel (panel.js), 3 mm in.
// seam: 0 off, 1 on. stitch_mm: stitch length. thread_mm: thread thickness.
//   the thread   waxed linen, round, twisted from plies (oblique stripes),
//                made of fibres of 20 um. Each stitch runs
//                from one awl hole to the next, a little aslant, and dives
//                into the leather at both ends, so it thins there
//   the holes    the awl is a diamond: slanted slits between the stitches
//   the groove   the thread is pulled tight into a channel that was
//                pressed for it, so it does not stand proud and wear
// The stitch length is adjusted so a whole number of stitches fits between
// the middles of two sides: the row closes on itself.
// A thread thinner than a pixel is drawn a pixel wide and that much fainter.
// No derivative here: it runs inside a gate.

import { vec2, float, floor, clamp, cos, smoothstep } from 'three/tsl';
import { valueNoise } from '../../core/hash.js';
import { fadeIn } from '../../core/lod.js';
import { thin } from '../../core/states_shape.js';
import { panelFrame } from './panel.js';

export function seam( p, fp, u ) {

	const F = panelFrame( p, u.panelM );
	const inset = float( 3e-3 ), rr = F.R.sub( inset );
	const Q = F.quarter( rr );
	const pe = Q.div( Q.div( u.stitchM ).round().max( 1 ) );
	const s = F.along( rr ), y = F.dIn.sub( inset );
	const x = s.sub( floor( s.div( pe ) ).add( 0.5 ).mul( pe ) );
	const rt = u.threadM.mul( 0.5 );
	// One stitch: a segment between two holes, slanted the same way all
	// around the panel.
	const hx = pe.mul( 0.5 ).sub( rt.mul( 0.6 ) ), sl = rt.mul( 0.7 ).mul( F.turn );
	const ba = vec2( hx.mul( 2 ), sl.mul( 2 ) ), pa = vec2( x.add( hx ), y.add( sl ) );
	const hh = clamp( pa.dot( ba ).div( ba.dot( ba ) ), 0, 1 );
	const dv = pa.sub( ba.mul( hh ) ), dist = dv.length();
	const r = rt.mul( smoothstep( 0, 0.16, hh ).mul( smoothstep( 1, 0.84, hh ) ).mul( 0.5 ).add( 0.5 ) );
	const ww = r.max( fp.mul( 0.75 ) );
	const cov = clamp( ww.sub( dist ).div( fp ).add( 0.5 ), 0, 1 ).mul( r.div( ww ) ).toVar();
	// A round thread: it falls away from its axis.
	const w3 = fadeIn( rt.mul( 2 ), fp, 2.0, 6.0 );
	const prof = dist.div( r ).min( 1 );
	const sl2 = dv.div( dist.max( 1e-7 ) ).mul( prof.mul( prof ).mul( - 1.5 ) ).mul( cov ).mul( w3 );
	// The plies wind around it: oblique stripes, zero mean.
	const ax = ba.normalize();
	const twist = cos( pa.dot( ax ).mul( 0.8 ).add( pa.dot( vec2( ax.y.negate(), ax.x ) ).mul( 1.6 ) ).div( rt ).mul( 3.1416 ) ).mul( fadeIn( rt.mul( 0.5 ), fp, 2.0, 6.0 ) );
	// Its fibres, drawn out along the twist.
	const fibre = valueNoise( vec2( pa.dot( ax ).div( 4e-4 ), pa.dot( vec2( ax.y.negate(), ax.x ) ).add( pa.dot( ax ).mul( 0.5 ) ).div( 2e-5 ) ) ).sub( 0.5 ).mul( fadeIn( float( 4e-5 ), fp, 2.0, 6.0 ) );
	const hole = thin( vec2( x.abs().sub( pe.mul( 0.5 ) ), y.mul( 0.7 ) ).length(), rt.mul( 0.9 ), fp ).mul( cov.oneMinus() );
	return {
		cov, hole,
		tone: twist.mul( 0.2 ).add( fibre.mul( 0.3 ) ).add( 1 ).sub( prof.mul( prof ).mul( 0.3 ).mul( w3 ) ),
		slope: F.t.mul( F.turn ).mul( sl2.x ).add( F.n.mul( sl2.y ) ),
		groove: thin( y, rt.mul( 1.7 ), fp ).mul( cov.oneMinus() ),
	};

}
