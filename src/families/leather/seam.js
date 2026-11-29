// A saddle stitch along the edge of the panel (panel.js), 3 mm in.
// seam: 0 off, 1 on. stitch_mm: stitch length. thread_mm: thread thickness.
//   the thread   waxed linen, drawn by core/stitch.js: round, twisted,
//                each stitch a little aslant between two awl holes
//   the holes    the awl is a diamond: slanted slits between the stitches
//   the groove   the thread is pulled tight into a channel that was
//                pressed for it, so it does not stand proud and wear
// The stitch length is adjusted so a whole number of stitches fits between
// the middles of two sides: the row closes on itself.
// No derivative here: it runs inside a gate.

import { float } from 'three/tsl';
import { stitchRow } from '../../core/stitch.js';
import { panelFrame } from './panel.js';

export function seam( p, fp, u ) {

	const F = panelFrame( p, u.panelM );
	const inset = float( 3e-3 ), rr = F.R.sub( inset );
	const Q = F.quarter( rr );
	const pe = Q.div( Q.div( u.stitchM ).round().max( 1 ) );
	const R = stitchRow( F.along( rr ), F.dIn.sub( inset ), fp, pe, u.threadM.mul( 0.5 ), F.turn );
	return { cov: R.cov, hole: R.hole, tone: R.tone, slope: F.t.mul( F.turn ).mul( R.sl2.x ).add( F.n.mul( R.sl2.y ) ), groove: R.groove };

}
