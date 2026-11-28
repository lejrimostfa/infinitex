// Salty state (core/states.js): efflorescence. Damp carries the salts of a
// wall to its face; the water leaves, the salts stay. salty_um: crystal
// size (about 60 um).
//   L0  a white bloom in patches where the damp came out, more of it in
//       the joints and grooves; the bloom is thickest along its drying
//       fronts, the lines where the water stopped: one at the margin, an
//       older one inside it, both broken in places
//   L1  where it is thick the salt builds a crust of round lumps (0.4 mm),
//       packed like a cauliflower
//   L2  the crystals: flat-topped cubes that glint, and whiskers, straight
//       needles 5 um thick and half a millimetre long
// Thin, the bloom is a veil over the matter; thick, it hides it.

import { vec2, vec3, float, mix, smoothstep, step } from 'three/tsl';
import { valueNoise } from './hash.js';
import { veil } from './states_shape.js';
import { fadeIn, fadeOn, gate } from './lod.js';
import { grains, fibres, fbm } from '../families/ground/grains.js';
import { lay } from './states.js';

// A band of half width w around the level c of a field, 1 on the level.
const front = ( d, c, w ) => smoothstep( c.sub( w ), c, d ).mul( smoothstep( c.add( w ), c, d ) );

export function buildSalt( nodes, ctx ) {

	const { p, fp, s, cavity } = ctx;
	const g = s.saltM;
	// L0 the damp field, feathered at 6 mm once that is seen.
	const ragged = fbm( p.div( 0.006 ).add( 4.4 ), 2 ).sub( 0.5 ).mul( fadeIn( float( 0.006 ), fp, 2.0, 6.0 ) );
	// One bloom is sure to be there, near the middle of a 30 cm face, so
	// the deepest zoom of the demo lands in the salt.
	const sure = smoothstep( 0.03, 0.0, p.sub( vec2( 0.176, 0.151 ) ).length() ).mul( 0.5 );
	const field = fbm( p.div( 0.07 ).add( s.seed.mul( 2.3 ) ), 3 ).add( ragged.mul( 0.14 ) ).add( cavity.mul( 0.22 ) ).add( sure );
	const d = field.sub( float( 1.02 ).sub( s.salty.mul( 0.72 ) ) ).toVar();
	// The fronts are about a millimetre wide: widened to the pixel and
	// dimmed by the same ratio (the field climbs about 14 per metre).
	const w = float( 0.035 ), ww = w.max( fp.mul( 28 ) ), dim = w.div( ww );
	const broken = valueNoise( p.div( 0.012 ).add( 7.9 ) ).mul( 0.75 ).add( 0.25 );
	const fronts = front( d, float( 0.045 ), ww ).add( front( d, float( 0.17 ), ww ).mul( 0.5 ) ).mul( dim ).mul( broken );
	const den = smoothstep( 0.0, 0.16, d ).mul( 0.3 ).add( fronts.mul( 0.7 ) ).min( 1 ).toVar();

	// L1 lumps and L2 crystals in one gate, on the widest fade (the lumps).
	const w1 = fadeIn( g.mul( 3.5 ), fp, 1.5, 4.0 ).toVar(), wC = fadeIn( g.mul( 0.5 ), fp, 1.5, 4.0 ).toVar();
	// Lumps only where the salt is thick; loose crystals everywhere.
	const thick = smoothstep( 0.4, 0.8, den ).toVar(), loose = den.mul( 0.6 ).toVar();
	const X = gate( fadeOn( g.mul( 3.5 ), fp, 1.5 ).and( den.greaterThan( 0.01 ) ), { lump: 0, cube: 0, needle: 0, tone: 0, facet: 0, slope: [ 0, 0 ] }, () => {

		const L = grains( p, g.mul( 7 ), fp, 3.9, { gap: 0.03, radius: 0.7, round: 0.6, crown: 0.5, elong: 0, sizeVar: 0.3 } );
		const lump = L.body.mul( step( L.id.x, thick ) ).mul( w1 ).toVar();
		const C = grains( p, g, fp, 6.1, { gap: 0.08, radius: 0.6, round: 0.1, crown: 0.0, elong: 0.2, tilt: 0.5 } );
		const cube = C.body.mul( step( C.id.x, loose ) ).mul( wC ).toVar();
		const N = fibres( p, g.mul( 9 ), g.mul( 0.09 ), den.mul( 0.7 ), fp, 2.2, 0.04 );
		const wN = fadeIn( g.mul( 0.18 ), fp, 1.0, 3.0 );
		return {
			lump, cube, needle: N.fiber.mul( wN ),
			tone: L.id.y.sub( 0.5 ).mul( lump ).add( C.id.y.sub( 0.5 ).mul( cube ) ),
			facet: cube.mul( step( 0.6, C.id.z ) ),
			slope: L.grad.mul( lump ).mul( 0.2 ).add( C.grad.mul( cube ).mul( 0.3 ) ).add( N.slope.mul( wN ).mul( 0.5 ) ),
		};

	}, [ p, fp, den, w1, wC, thick, loose ] );

	// What is too small to see is a veil, by its mean cover: it thins as
	// the lumps (0.71 of their cells, measured) and the cubes (0.52) come
	// into view.
	const m1 = thick.mul( 0.71 ).mul( w1 ), m2 = loose.mul( 0.52 ).mul( wC );
	const haze = veil( den.mul( 0.75 ), m1.add( m2 ).sub( m1.mul( m2 ) ) );
	const grain = X.lump.max( X.cube ).max( X.needle );
	const cov = haze.add( haze.oneMinus().mul( grain ) ).min( 1 ).toVar();
	const color = s.saltColor.mul( X.tone.mul( 0.22 ).add( 0.94 ) ).mul( mix( vec3( 1 ), vec3( 0.93, 0.95, 1.0 ), X.cube ) );
	const rough = mix( float( 0.88 ), float( 0.25 ), X.facet );
	return lay( nodes, ctx, { cov, color, rough, slope: X.slope, hide: float( 0.6 ), sheen: 0.1 } );

}
