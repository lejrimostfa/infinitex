// Scratched state (core/states.js): scuffs, where something hard rubbed
// along one way. scratched_mm: spacing of the scuffs (about 45 mm).
// scratched_deg: the way it rubbed.
//   L0  each scuff is a patch stretched along the rub: a haze of scratches
//       too fine to see, which only dulls the gloss
//   L1  the scratches themselves, nearly parallel, at three widths (70,
//       24 and 8 um), longer and deeper ones the rarer; each tapers to
//       its two ends. A few cross the others at 30 degrees
//   L2  a scratch is a groove: one side catches the light
// A scratch turns the matter pale and matt where it tore the surface. It
// leaves a metal a metal. Rows of scratches closer than a pixel hand over
// their mean cover.

import { vec2, vec3, float, floor, fract, step, cos, sin, clamp, mix } from 'three/tsl';
import { fadeIn, fadeOn, gate } from './lod.js';
import { hash3, wrapCoord } from './hash.js';
import { blobs, over, hero, thin } from './states_shape.js';
import { bend } from './states.js';

// One scratch per cell of Lc by Wc (along, across), for a share `dens` of
// the cells. Returns its cover and the side of the groove (-1, 0, 1).
function hairs( u, v, fp, Lc, Wc, w, dens, salt ) {

	const row = floor( v.div( Wc ) );
	const cu = u.div( Lc ).add( hash3( vec2( row, salt ) ).x.mul( 7 ) );
	const h = hash3( wrapCoord( vec2( floor( cu ), row ) ).add( salt ) ), k = hash3( wrapCoord( vec2( floor( cu ), row ) ).add( salt + 5.7 ) );
	const fu = fract( cu ).sub( 0.5 ), fv = fract( v.div( Wc ) ).sub( 0.5 );
	const len = k.x.mul( 0.6 ).add( 0.3 ); // share of the cell it runs
	const taper = float( 1 ).sub( fu.div( len.mul( 0.5 ) ).pow( 2 ) ).max( 0 ).sqrt();
	const dv = fv.sub( h.x.sub( 0.5 ).mul( 0.5 ) ).sub( fu.mul( h.y.sub( 0.5 ).mul( 0.4 ) ) ).mul( Wc );
	const on = step( k.y, dens );
	return { cov: thin( dv, w.mul( taper ).max( 1e-7 ), fp ).mul( step( 1e-3, taper ) ).mul( on ), side: dv.sign() };

}

// Mean cover of hairs(): cells that hold one, times its length, times its
// width over the row, times the mean of the taper (pi / 4).
const meanHairs = ( Wc, w, dens ) => dens.mul( 0.6 * 0.785 * 2 ).mul( w ).div( Wc );

export function buildScratched( nodes, ctx ) {

	const { p, fp, s } = ctx;
	const g = s.scratchM, amt = s.scratched;
	const ca = cos( s.scratchAngle ), sa = sin( s.scratchAngle );
	const u = p.x.mul( ca ).add( p.y.mul( sa ) ).toVar(), v = p.y.mul( ca ).sub( p.x.mul( sa ) ).toVar();
	// Scuffs: patches three times longer than wide, along the rub.
	const A = over( blobs( p, fp, g, amt.mul( 0.55 ), 6.1, { rMin: 0.16, rMax: 0.34, wobble: 0.5, elong: 2.2, angle: s.scratchAngle } ),
		hero( p, fp, vec2( 0.166, 0.152 ), 0.011, [ 0.3, 0.6, 0.5 ], 0.4 ) );
	const scuff = A.cov.mul( A.rho.oneMinus().max( 0 ).pow( 0.5 ) ).mul( amt.min( 1 ) ).toVar();
	const dens = scuff.mul( 0.9 ).add( amt.mul( 0.1 ) ).min( 1 ).toVar();

	// Three widths, each skipped once its rows are closer than a pixel.
	const sets = [ [ 0.8, 0.036, 3.5e-5, 1.0, 1.3 ], [ 0.3, 0.012, 1.2e-5, 0.8, 4.4 ], [ 0.1, 0.004, 4e-6, 0.6, 8.2 ] ];
	let cov = float( 0 ), groove = float( 0 );
	for ( const [ lc, wc, w, share, salt ] of sets ) {

		const Wc = g.mul( wc ), d = dens.mul( share ), wF = fadeIn( Wc, fp, 1.5, 4.0 );
		const H = gate( fadeOn( Wc, fp, 1.5 ), { cov: 0, side: 0 }, () => hairs( u, v, fp, g.mul( lc ), Wc, float( w ), d, salt ), [ fp, u, v, dens ] );
		const c = H.cov.mul( wF ).add( meanHairs( Wc, float( w ), d ).mul( wF.oneMinus() ) );
		cov = cov.max( c );
		groove = groove.add( H.side.mul( H.cov ).mul( wF ).mul( fadeIn( float( w * 2 ), fp, 1.0, 3.0 ) ) );

	}

	// The few that cross: the middle width, turned 30 degrees.
	const cb = cos( s.scratchAngle.add( 0.52 ) ), sb = sin( s.scratchAngle.add( 0.52 ) );
	const u2 = p.x.mul( cb ).add( p.y.mul( sb ) ).toVar(), v2 = p.y.mul( cb ).sub( p.x.mul( sb ) ).toVar();
	const Wx = g.mul( 0.02 ), dx = dens.mul( 0.25 ), wX = fadeIn( Wx, fp, 1.5, 4.0 );
	const X = gate( fadeOn( Wx, fp, 1.5 ), { cov: 0, side: 0 }, () => hairs( u2, v2, fp, g.mul( 0.4 ), Wx, float( 1.5e-5 ), dx, 2.9 ), [ fp, u2, v2, dens ] );
	const k = cov.max( X.cov.mul( wX ).add( meanHairs( Wx, float( 1.5e-5 ), dx ).mul( wX.oneMinus() ) ) ).clamp( 0, 1 ).toVar();

	// Pale and matt in the scratch; the haze of the scuff only dulls.
	const c = nodes.colorNode, lum = c.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
	const pale = c.mul( 0.55 ).add( lum.mul( 0.25 ) ).add( 0.2 );
	const dull = k.add( scuff.mul( 0.35 ) ).min( 1 );
	nodes.colorNode = mix( c, pale, k.mul( 0.75 ).add( scuff.mul( 0.12 ) ).min( 1 ) );
	nodes.roughnessNode = mix( nodes.roughnessNode, nodes.roughnessNode.max( 0.55 ), dull );
	if ( nodes.clearcoatNode ) nodes.clearcoatNode = nodes.clearcoatNode.mul( clamp( dull.mul( 0.8 ).oneMinus(), 0, 1 ) );
	// The groove leans across the rub.
	bend( nodes, ctx, vec2( sa.negate(), ca ).mul( groove.mul( 0.3 ) ) );
	return nodes;

}
