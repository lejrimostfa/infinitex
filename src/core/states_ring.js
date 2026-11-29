// Ringed state (core/states.js): the marks water leaves when it dries on a
// matter that drinks it or on a finish that it clouds. ringed_mm: the
// width of a glass foot (about 65 mm), which sets the size of the rest.
// ringed_color: what the water carried to the edge (tannin brown).
//   L0  spills: wide marks with a ragged edge. The water took what it
//       dissolved to its edge and left it there: a dark tide line, fainter
//       lines inside where the edge paused (the rings of states_lime.js)
//   L0  glass rings: a circle the width of a foot, never closed, often two
//       that overlap. On a varnish they are pale and dull (water in the
//       finish), not dark
//   L1  the tide line is ragged at 0.3 mm and broken
// Inside a mark the finish is a little duller and the matter a little
// washed. A line thinner than a pixel keeps its light (thin).

import { vec2, float, floor, fract, mix, smoothstep, step } from 'three/tsl';
import { hash3, valueNoise, wrapCoord } from './hash.js';
import { blobs, over, hero, thin } from './states_shape.js';
import { rings } from './states_lime.js';

export function buildRinged( nodes, ctx ) {

	const { p, fp, s } = ctx;
	const g = s.ringM, amt = s.ringed;
	// Spills.
	const A = over( blobs( p, fp, g.mul( 1.4 ), amt.mul( 0.45 ), 2.6, { rMin: 0.2, rMax: 0.48, wobble: 0.7 } ), hero( p, fp, vec2( 0.172, 0.148 ), 0.012, [ 0.6, 0.5, 0.4 ], 0.6 ) );
	const ragged = valueNoise( wrapCoord( p.div( 3e-4 ) ).add( 1.9 ) ).mul( 0.5 ).add( 0.6 );
	const tide = rings( A, fp ).mul( ragged ).mul( amt.min( 1 ) ).clamp( 0, 1 ).toVar();
	const body = A.cov.mul( amt.min( 1 ) ).toVar();

	// Glass rings: one cell holds one centre, the circle stays inside it.
	const cell = g.mul( 1.7 ), q = wrapCoord( p.div( cell ) ).add( 3.7 );
	const id = floor( q ), h = hash3( id ), k = hash3( id.add( 4.3 ) );
	const v = fract( q ).sub( 0.5 ).sub( h.xy.sub( 0.5 ).mul( 0.2 ) ).mul( cell );
	const R = g.mul( 0.5 ), wR = g.mul( 0.035 );
	// Never closed: the glass did not sit flat. Sometimes set down twice.
	const open = ( w ) => smoothstep( 0.25, 0.6, valueNoise( w.div( g.mul( 0.25 ) ).add( h.yz.mul( 20 ) ) ) );
	const v2 = v.sub( k.xy.sub( 0.5 ).mul( g ).mul( 0.5 ) );
	const one = thin( v.length().sub( R ), wR, fp ).mul( open( v ) );
	const two = thin( v2.length().sub( R ), wR, fp ).mul( open( v2.add( 0.07 ) ) ).mul( step( 0.5, k.z ) );
	// Cloudy, not a drawn line: the mark is thicker in places.
	const cloud = valueNoise( wrapCoord( p.div( 1.2e-3 ) ).add( 8.8 ) ).mul( 0.5 ).add( 0.5 );
	const ring = one.max( two ).mul( cloud ).mul( step( h.z, amt.mul( 0.4 ) ) ).mul( amt.min( 1 ) ).toVar();

	// Colour: the tide line stains; the glass ring clouds the finish.
	const c = nodes.colorNode;
	const washed = c.mul( 1.05 ).add( 0.01 );
	nodes.colorNode = mix( mix( mix( c, washed, body.mul( 0.5 ) ), mix( c, s.ringColor, 0.6 ), tide.mul( 0.8 ) ), c.mul( 0.8 ).add( 0.16 ), ring.mul( 0.4 ) );
	const dull = body.mul( 0.35 ).max( tide.mul( 0.6 ) ).max( ring.mul( 0.8 ) );
	nodes.roughnessNode = mix( nodes.roughnessNode, nodes.roughnessNode.max( 0.6 ), dull );
	if ( nodes.clearcoatNode ) nodes.clearcoatNode = nodes.clearcoatNode.mul( dull.mul( 0.7 ).oneMinus() );
	return nodes;

}
