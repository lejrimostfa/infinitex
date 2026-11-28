// Sooty state (core/states.js): what a flame leaves on the matter near it.
// sooty_mm: spacing of the flames (about 70 mm). Soot rises with the hot
// air, so a plume goes up the face, against world down.
//   L0  a plume above each flame: black where it starts, wider and paler
//       as it climbs, its edges licked into tongues by the flicker; on a
//       face turned up or down (a ceiling) the soot settles in round
//       smudges; a grey film everywhere, deeper in the grooves
//   L1  the film is mottled at the millimetre
//   L2  soot is a fluff of carbon chains: aggregates of 20 um, sparse where
//       the film is thin, packed where it is thick
// Soot is the blackest matt there is: no gloss, no sheen, no metal.

import { vec2, float, mix, smoothstep, step } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { grains, fbm } from '../families/ground/grains.js';
import { blobs, veil } from './states_shape.js';
import { flowFrame, runs } from './states_flow.js';
import { lay } from './states.js';

export function buildSoot( nodes, ctx ) {

	const { p, fp, s, down, cavity } = ctx;
	const g = s.sootM, amt = s.sooty;
	const F = flowFrame( down.negate() );
	const R = runs( p, fp, F, g, g.mul( 4.5 ), amt.mul( 0.85 ), 7.4, { width: [ 0.25, 0.45 ], soft: 1.0, meander: 0.9, power: 1.3, flare: 1.4 } );
	// The flicker: tongues stretched along the rise.
	const tongues = fbm( vec2( p.dot( F.nn ).div( g.mul( 0.14 ) ), p.dot( F.dn ).div( g.mul( 0.7 ) ) ).add( 3.1 ), 3 );
	const plume = R.k.mul( tongues.mul( 0.7 ).add( 0.45 ) ).mul( float( 1.25 ).sub( R.side.mul( 0.45 ) ) ).min( 1 );
	const S = blobs( p, fp, g, amt.mul( 0.6 ), 2.9, { rMin: 0.2, rMax: 0.48, wobble: 0.5 } );
	const smudge = smoothstep( 0, 1, S.sd.div( S.R.mul( 0.7 ) ) ).mul( F.steep.oneMinus() );
	// One mark is sure to be there, near the middle of a 30 cm face (a
	// candle stood close), so the deepest zoom of the demo lands in soot.
	const sure = smoothstep( 0.035, 0.0, p.sub( vec2( 0.18, 0.15 ) ).length() ).mul( 0.9 ).mul( amt.min( 1 ) );
	const film = fbm( p.div( 0.05 ).add( s.seed.mul( 2.9 ) ), 3 ).mul( 0.3 ).add( 0.08 ).add( cavity.mul( 0.3 ) ).mul( amt );
	const mottle = fbm( p.div( 1.2e-3 ).add( 6.6 ), 2 ).sub( 0.5 ).mul( fadeIn( float( 1.2e-3 ), fp, 2.0, 6.0 ) );
	const den = plume.mul( 0.95 ).max( smudge.mul( 0.8 ) ).max( film ).max( sure ).mul( mottle.mul( 0.35 ).add( 1 ) ).clamp( 0, 1 ).toVar();

	// L2 aggregates: as many of them as the film is dense.
	const w2 = fadeIn( float( 2e-5 ), fp, 1.5, 4.0 ).toVar();
	const X = gate( fadeOn( float( 2e-5 ), fp, 1.5 ).and( den.greaterThan( 0.01 ) ), { speck: 0, tone: 0, slope: [ 0, 0 ] }, () => {

		const G = grains( p, float( 2e-5 ), fp, 5.3, { gap: 0.03, radius: 0.7, round: 0.6, crown: 0.5, elong: 0, sizeVar: 0.3 } );
		const speck = G.body.mul( step( G.id.x, den ) ).mul( w2 ).toVar();
		return { speck, tone: G.id.y.sub( 0.5 ).mul( speck ), slope: G.grad.mul( speck ).mul( 0.25 ) };

	}, [ p, fp, den, w2 ] );
	// The aggregates cover 0.71 of their cells (measured).
	const haze = veil( den.mul( 0.9 ), den.mul( 0.71 ).mul( w2 ) );
	const cov = haze.add( haze.oneMinus().mul( X.speck ) ).min( 1 ).toVar();
	const color = s.sootColor.mul( X.tone.mul( 0.5 ).add( 1 ) );
	return lay( nodes, ctx, { cov, color, rough: float( 1 ), slope: X.slope, hide: mix( float( 0.2 ), float( 0.6 ), den ) } );

}
