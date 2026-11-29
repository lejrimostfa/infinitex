// Pitted state (core/states.js): pitting corrosion. A flaw in the skin of
// the matter lets the attack through at one point, and it digs there.
// pitted_mm: spacing of the clusters (about 18 mm). pitted_color: what
// the attack leaves (rust brown on steel, white on aluminium).
//   L0  clusters: pits come in groups, denser in the middle, a stain
//       around each group
//   L1  the pits, round holes of 0.3 to 1.2 mm and of 0.1 to 0.36 mm, many
//       small for a few large. Dark inside, a halo of deposit around
//   L2  a pit is a bowl: its wall catches the light on one side
// A pit kills the gloss and the metal where it digs. Pits smaller than a
// pixel hand over their mean cover (HOLE and HALO, from the radii).

import { vec2, float, mix, smoothstep, step, clamp } from 'three/tsl';
import { fadeIn, fadeOn, gate, keepArea } from './lod.js';
import { hash3, valueNoise, wrapCoord } from './hash.js';
import { voronoi } from './voronoi.js';
import { blobs, over, hero } from './states_shape.js';
import { lay } from './states.js';

// Mean area of a pit and of its halo in a cell that holds one.
const HOLE = 0.17, HALO = 0.5;

// One pit per Voronoi cell of cellM for a share `dens` of the cells.
function pits( q, fp, cellM, dens, salt ) {

	const V = voronoi( q, 0.8 );
	const h = hash3( V.id1.add( salt ) );
	const r = h.x.mul( h.x ).mul( 0.32 ).add( 0.107 ); // cells: many small, few large
	const d = V.toSeed.length(), on = step( h.y, dens );
	// keepArea: a sub-pixel pit darkens its pixel by its own area (HOLE), no more.
	const hole = clamp( r.sub( d ).mul( cellM ).div( fp ).add( 0.5 ), 0, 1 ).mul( keepArea( r.mul( cellM ), fp ) ).mul( on );
	const depth = d.div( r ).min( 1 );
	return { hole, halo: smoothstep( r.mul( 2.5 ), r, d ).mul( on ), slope: V.toSeed.div( d.max( 1e-5 ) ).mul( depth.pow( 3 ).mul( 1.3 ) ).mul( hole ), depth };

}

export function buildPitted( nodes, ctx ) {

	const { p, fp, s } = ctx;
	const g = s.pitM, amt = s.pitted;
	const A = over( blobs( p, fp, g, amt.mul( 0.6 ), 8.3, { rMin: 0.2, rMax: 0.5, wobble: 0.6 } ), hero( p, fp, vec2( 0.165, 0.149 ), 0.008, [ 0.4, 0.3, 0.7 ], 0.5 ) );
	const stain = A.cov.mul( smoothstep( 1.0, 0.2, A.rho ) ).mul( amt.min( 1 ) ).toVar();
	const dens = stain.mul( 0.9 ).add( amt.mul( 0.05 ) ).min( 1 ).toVar();

	const C1 = float( 1.9e-3 ), C2 = float( 5.6e-4 );
	const q1 = wrapCoord( p.div( C1 ) ).add( 4.9 ).toVar(), q2 = wrapCoord( p.div( C2 ) ).add( 7.3 ).toVar();
	// A pit is drawn in full while its cell is over 3/4 of a pixel, gone
	// under 1/4. Until then it is a dark speck, and TRAA averages it. Before,
	// pits faded from 3 px to 1 px of 0.4 cell: steel pitted near, clean far.
	const w1 = fadeIn( C1, fp, 0.25, 0.75 ).toVar(), w2 = fadeIn( C2, fp, 0.25, 0.75 ).toVar();
	// The bowl's slope would sparkle on a speck: it keeps the old, later fade.
	const n1 = fadeIn( C1.mul( 0.4 ), fp, 1.0, 3.0 ), n2 = fadeIn( C2.mul( 0.4 ), fp, 1.0, 3.0 );
	const P = gate( fadeOn( C1, fp, 0.25 ).and( dens.greaterThan( 0.005 ) ), { hole: 0, halo: 0, slope: [ 0, 0 ], depth: 0, hole2: 0, slope2: [ 0, 0 ] }, () => {

		const a = pits( q1, fp, C1, dens, 1.7 );
		const b = gate( fadeOn( C2, fp, 0.25 ), { hole: 0, slope: [ 0, 0 ] }, () => {

			const x = pits( q2, fp, C2, dens.mul( 0.7 ), 6.2 );
			return { hole: x.hole, slope: x.slope };

		}, [ fp, q2, dens ] );
		return { hole: a.hole, halo: a.halo, slope: a.slope, depth: a.depth, hole2: b.hole, slope2: b.slope };

	}, [ fp, q1, q2, dens ] );
	const far = dens.mul( w1.oneMinus() ).add( dens.mul( 0.7 ).mul( w2.oneMinus() ) );
	const hole = P.hole.mul( w1 ).max( P.hole2.mul( w2 ) ).add( far.mul( HOLE ) ).min( 1 ).toVar();
	const halo = P.halo.mul( w1 ).add( dens.mul( w1.oneMinus() ).mul( HALO ) ).max( stain.mul( 0.25 ) ).min( 1 );

	// Bare matter, deposit and hole are three lobes. Pits smaller than a
	// pixel leave the roughness alone: on a polished metal the highlight
	// is the metal's, only dimmer by the share the pits take (metalness
	// carries that). Mixing the roughness, linear or in alpha squared,
	// spread that highlight and darkened brushed steel by 10 to 48 %.
	const r0 = nodes.roughnessNode, dep = halo.mul( 0.55 ).toVar();
	const tone = valueNoise( wrapCoord( p.div( 3e-4 ) ).add( 3.1 ) ).mul( 0.4 ).add( 0.8 );
	// The deposit: the matter's own colour stained, matt.
	lay( nodes, ctx, { cov: dep, color: mix( nodes.colorNode, s.pitColor, 0.75 ).mul( tone ), rough: r0, slope: vec2( 0 ), sheen: 0.5 } );
	// The hole: dark, rough, a bowl. Far, it has its mean depth.
	const deep = mix( float( 0.67 ), P.depth, w1 );
	lay( nodes, ctx, { cov: hole, color: s.pitColor.mul( mix( float( 0.15 ), float( 0.5 ), deep ) ), rough: r0, slope: P.slope.mul( n1 ).add( P.slope2.mul( n2 ) ), hide: 0.8 } );
	const depNear = P.halo.mul( w1 ).max( stain.mul( 0.25 ) ).mul( 0.55 ), holeNear = P.hole.mul( w1 ).max( P.hole2.mul( w2 ) );
	nodes.roughnessNode = mix( mix( r0, float( 0.8 ), depNear ), float( 0.95 ), holeNear );
	return nodes;

}
