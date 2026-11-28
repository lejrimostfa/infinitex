// Streaked state (core/states.js): grime on a face, and what the rain did
// to it. streaked_mm: spacing of the rain tracks (about 14 mm).
//   L0  a film of grime, uneven, deeper in the grooves. On a wall each
//       drop that ran washed a track clean in it: narrow, wandering, 5 to
//       20 cm long. On a face turned up each drop that fell pushed the
//       grime aside: a clean spot of a few millimetres
//   L1  the water carried the grime to where it dried: a dark line along
//       both edges of a track, a dark mark where the drop stopped, a ring
//       around each rain spot
//   L2  the grime itself: particles of 30 um
// With the dusty state on, the same tracks and spots are washed in the
// dust (states_soil.js reads ctx.rain.wash): rain on a dusty car.

import { float, smoothstep, step } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { grains, fbm } from '../families/ground/grains.js';
import { blobs, thin, veil } from './states_shape.js';
import { flowFrame, runs } from './states_flow.js';
import { lay } from './states.js';

// Where the rain ran and fell. Worked out once, before the states are
// laid (applyStates), so the dust can be washed by it too.
export function rainTracks( ctx ) {

	const { p, fp, s, down } = ctx;
	const g = s.streakM;
	const F = flowFrame( down );
	const R = runs( p, fp, F, g, g.mul( 9 ), s.streaked.mul( 0.8 ), 5.8, { width: [ 0.12, 0.3 ], soft: 0.3, meander: 1.0, power: 0.9, flare: - 0.4 } );
	const D = blobs( p, fp, g.mul( 0.5 ), s.streaked.mul( 0.7 ), 4.1, { rMin: 0.15, rMax: 0.42, wobble: 0.15 } );
	const flat = F.steep.oneMinus();
	const wash = R.k.mul( smoothstep( 1.0, 0.6, R.side ) ).max( D.cov.mul( flat ).mul( 0.85 ) ).toVar();
	return { R, D, flat, wash };

}

export function buildStreaked( nodes, ctx ) {

	const { p, fp, s, cavity } = ctx;
	const { R, D, flat, wash } = ctx.rain;
	const film = fbm( p.div( 0.05 ).add( s.seed.mul( 1.3 ) ), 3 ).mul( 0.45 ).add( 0.3 ).mul( s.streaked ).mul( 0.6 ).add( cavity.mul( 0.25 ).mul( s.streaked ) );
	// Where the water left its load.
	const rim = R.k.mul( smoothstep( 0.5, 0.78, R.side ) ).mul( 0.8 );
	const stop = R.k.mul( smoothstep( 0.8, 0.97, R.u ) );
	const wR = D.R.mul( 0.08 ).max( 1e-4 );
	const ring = thin( D.sd.sub( wR ), wR, fp ).mul( flat ).mul( 0.7 );
	const den = film.mul( wash.oneMinus() ).max( rim.max( stop ).max( ring ).mul( s.streaked.min( 1 ) ) ).clamp( 0, 1 ).toVar();

	const w2 = fadeIn( float( 3e-5 ), fp, 1.5, 4.0 ).toVar();
	const X = gate( fadeOn( float( 3e-5 ), fp, 1.5 ).and( den.greaterThan( 0.01 ) ), { speck: 0, tone: 0, slope: [ 0, 0 ] }, () => {

		const G = grains( p, float( 3e-5 ), fp, 9.2, { gap: 0.03, radius: 0.7, round: 0.5, crown: 0.5, elong: 0, sizeVar: 0.3 } );
		const speck = G.body.mul( step( G.id.x, den ) ).mul( w2 ).toVar();
		return { speck, tone: G.id.y.sub( 0.5 ).mul( speck ), slope: G.grad.mul( speck ).mul( 0.3 ) };

	}, [ p, fp, den, w2 ] );
	// The particles cover 0.71 of their cells (measured).
	const haze = veil( den.mul( 0.85 ), den.mul( 0.71 ).mul( w2 ) );
	const cov = haze.add( haze.oneMinus().mul( X.speck ) ).min( 1 ).toVar();
	const color = s.grimeColor.mul( X.tone.mul( 0.6 ).add( 1 ) );
	return lay( nodes, ctx, { cov, color, rough: float( 0.92 ), slope: X.slope, hide: float( 0.3 ) } );

}
