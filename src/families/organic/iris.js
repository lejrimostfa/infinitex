// The human eye, front view: one eye per cell of 2.2 size_mm (size_mm is
// the iris, about 12 mm), the white around it.
//   L0 parts    pupil (density: 0 a pinpoint, 1 wide open), iris, a dark
//               limbal ring where it meets the white; the white, a little
//               blue, with red vessels that thin toward the iris
//   L1 iris     radial fibres of the stroma, pale over a dark ground; a
//               zigzag collarette a third of the way out; inside it the
//               pupillary zone, finer and often another colour (color2);
//               crypts, dark lozenges where the stroma is missing;
//               furrows, arcs near the rim where the iris folds
//   L1 pupil    its edge is a dark frill (the ruff). When the pupil opens,
//               the fibres have less room: they wave more (streaks)
//   L2 fibre    each strand is a bundle of finer ones (feature_mm apart)
// The cornea is a clear dome over it all: a coat and a gentle slope.
// color = iris, color2 = around the pupil, color3 = ring, crypts, ruff.

import { vec2, vec3, float, floor, fract, mix, smoothstep, clamp } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';

export function buildIris( p, fp, u ) {

	const R = u.sizeM.mul( 0.5 ), S = u.sizeM.mul( 2.2 ), s = u.seed;
	const q = p.div( S ), id = floor( q ), h = hash3( wrapCoord( id ).add( s ) );
	const v = fract( q ).sub( 0.5 ).mul( S ), r = v.length().max( 1e-6 ), dir = v.div( r );
	const rp = R.mul( mix( float( 0.17 ), float( 0.62 ), u.density ) ); // pupil radius
	const rho = r.sub( rp ).div( R.sub( rp ) ).clamp( 0, 1 ).toVar(); // 0 at the pupil, 1 at the rim
	const inIris = clamp( R.sub( r ).div( fp ).add( 0.5 ), 0, 1 ), inPupil = clamp( rp.sub( r ).div( fp ).add( 0.5 ), 0, 1 );

	// Fibres: a function of the direction (no seam around the circle),
	// bent a little along the radius. The wider the pupil, the more they wave.
	const wave = valueNoise( dir.mul( 9 ).add( rho.mul( 3 ) ).add( h.xy.mul( 20 ) ) ).sub( 0.5 ).mul( u.density.mul( 0.5 ).add( 0.15 ) ).mul( u.streaks.mul( 2 ) );
	const fd = vec2( dir.x.sub( dir.y.mul( wave ) ), dir.y.add( dir.x.mul( wave ) ) );
	const fw = R.mul( 6.2832 ).div( 90 ); // about 90 strands around
	const wF = fadeIn( fw, fp, 1.5, 4.0 ), wf = fadeIn( u.featureM, fp, 1.5, 4.0 );
	const strand = valueNoise( fd.mul( 30 ).add( h.yz.mul( 30 ) ) ).sub( 0.5 ).mul( wF )
		.add( valueNoise( fd.mul( R.div( u.featureM ).mul( 0.9 ) ).add( rho.mul( 2 ) ).add( 7.7 ) ).sub( 0.5 ).mul( 0.6 ).mul( wf ) ).toVar();
	// Collarette: a zigzag ring; the pupillary zone inside it.
	const col = float( 0.34 ).add( valueNoise( dir.mul( 14 ).add( h.zx.mul( 9 ) ) ).sub( 0.5 ).mul( 0.12 ) );
	const inner = smoothstep( col.add( 0.03 ), col.sub( 0.03 ), rho );
	const ridge = thin( rho.sub( col ).mul( R ), R.mul( 0.02 ), fp ).mul( wF );
	// Crypts near the collarette, furrows near the rim.
	const crypt = smoothstep( 0.62, 0.8, valueNoise( vec2( fd.x, fd.y ).mul( 11 ).add( rho.mul( 4.5 ) ).add( h.xy.mul( 40 ) ) ) ).mul( smoothstep( 0.2, 0.36, rho ) ).mul( smoothstep( 0.75, 0.5, rho ) ).mul( wF );
	const furrow = smoothstep( 0.35, 0.5, fract( rho.mul( 5 ).add( valueNoise( dir.mul( 5 ) ).mul( 0.6 ) ) ).sub( 0.5 ).abs() ).mul( smoothstep( 0.6, 0.8, rho ) ).mul( wF ).mul( 0.25 );
	let iris = mix( u.color, u.color2, inner.mul( 0.8 ) ).mul( strand.mul( 0.9 ).add( 0.85 ) ).mul( float( 1 ).add( ridge.mul( 0.3 ) ) );
	iris = mix( iris, u.color3, crypt.mul( 0.7 ).add( furrow ).min( 1 ) );
	iris = mix( iris, u.color3, smoothstep( 0.86, 1.0, rho ).mul( 0.75 ) ); // limbal ring
	// The ruff: a dark frill at the edge of the pupil.
	const ruff = smoothstep( 0.07, 0.0, rho.sub( valueNoise( dir.mul( 40 ) ).mul( 0.03 ) ) );
	iris = mix( iris, u.color3.mul( 0.6 ), ruff.mul( 0.8 ) );

	// The white: bluish, vessels that branch and thin toward the iris.
	const out = r.sub( R ).div( R );
	const vq = v.div( R.mul( 0.5 ) ).add( h.xy.mul( 9 ) );
	const ves = thin( valueNoise( vq ).sub( 0.5 ).mul( R ).mul( 0.5 ), R.mul( 0.008 ), fp ).mul( 0.6 )
		.add( thin( valueNoise( vq.mul( 2.7 ).add( 3.3 ) ).sub( 0.5 ).mul( R ).mul( 0.2 ), R.mul( 0.004 ), fp ).mul( 0.35 ) ).mul( smoothstep( 0.05, 0.6, out ) ).min( 1 );
	const white = mix( vec3( 0.86, 0.87, 0.9 ), vec3( 0.62, 0.12, 0.1 ), ves.mul( 0.7 ) ).mul( valueNoise( v.div( R.mul( 0.8 ) ) ).mul( 0.08 ).add( 0.95 ) );

	const color = mix( mix( white, iris, inIris ), vec3( 0.004 ), inPupil );
	// The cornea: a dome over the iris, flat over the white.
	const dome = dir.mul( smoothstep( 1.12, 0.6, r.div( R ) ).mul( r.div( R ) ).mul( - 0.35 ) ).mul( fadeIn( R, fp, 2.0, 6.0 ) );
	const fibre = dir.mul( strand ).mul( 0.0 ).add( vec2( dir.y.negate(), dir.x ).mul( strand.mul( 0.12 ) ) ).mul( inIris ).mul( inPupil.oneMinus() ).mul( u.relief );
	return {
		color: clamp( color, 0, 1 ), slope: dome.add( fibre ), cavity: crypt.mul( inIris ).mul( 0.5 ), rough: mix( float( 0.5 ), float( 0.35 ), inIris ), s2: float( 0 ),
		coat: float( 1 ), coatRough: float( 0.03 ),
	};

}
