// Flat laying patterns (core/laying.js): where a pixel sits in its piece.
// Each takes P, the coordinates turned into the pattern frame (meters),
// and returns the same frame object:
//   id    two numbers that name the piece (for its hashes)
//   loc   position in the piece's own frame, x along its length, meters
//   ang   angle of that frame in the pattern frame, radians
//   e     distance to the cell border, the centre line of the joint
//   n     unit direction in which e grows (inward), pattern frame
//   size  smallest dimension of a piece, for the fades
//   crown slope of a pillow one meter high on a rectangle, pattern frame:
//         (1 - x^2)(1 - y^2), smooth across the diagonals. Other shapes
//         crown from their edge over `reach` (default half of size)
//   per   joint length per unit area (1/m): times the joint width, the
//         share of the surface that is joint
// bond         courses of rectangles: running, third, stack, English
//              (headers every other course), Flemish (header and stretcher
//              in turn along each course). irregular: lengths vary
// herringbone  blocks k times longer than wide, at right angles
// crazy        polygons of a Voronoi net: rubble, crazy paving, glass

import { vec2, float, floor, fract, step, min } from 'three/tsl';
import { pick, gate, fadeOn } from './lod.js';
import { hash1, valueNoise, wrapCoord } from './hash.js';
import { voronoi } from './voronoi.js';

// Rounded box of half size `half`, corner radius r: distance to the
// outline (positive inside) and the inward direction.
export function box( l, half, r ) {

	const rr = min( r, min( half.x, half.y ) );
	const q = l.abs().sub( half.sub( rr ) );
	const g = q.max( 0 ), out = g.length();
	const e = rr.sub( out ).sub( q.x.max( q.y ).min( 0 ) );
	const axis = vec2( step( q.y, q.x ), step( q.x, q.y ) );
	const dir = pick( step( 1e-9, out ), g.div( out.max( 1e-9 ) ), axis );
	return { e, n: dir.mul( l.sign() ).negate() };

}

// Slope of the pillow (1 - x^2)(1 - y^2) on a rectangle, per meter of crown.
function pillow( l, half ) {

	const c = l.div( half );
	return vec2( c.x.mul( c.y.mul( c.y ).oneMinus() ).div( half.x ), c.y.mul( c.x.mul( c.x ).oneMinus() ).div( half.y ) ).mul( - 2 );

}

export function bond( P, o ) {

	const { L, H, kind, seed } = o;
	const cy = P.y.div( H ), row = floor( cy ).toVar();
	const ly = fract( cy ).sub( 0.5 ).mul( H );
	const odd = fract( row.mul( 0.5 ) ).mul( 2 );
	let lx, half, idx;
	if ( kind === 'flemish' ) {

		// A stretcher then a header: period 1.5 L, the next course shifted so
		// each header sits on the middle of a stretcher.
		const u = P.x.add( odd.mul( 0.75 ).mul( L ) ).div( L.mul( 1.5 ) );
		const f = fract( u ).mul( 1.5 ), head = step( 1, f );
		lx = f.sub( pick( head, float( 1.25 ), float( 0.5 ) ) ).mul( L );
		half = pick( head, float( 0.25 ), float( 0.5 ) ).mul( L );
		idx = floor( u ).mul( 2 ).add( head );

	} else {

		const Lc = kind === 'english' ? pick( odd, L.mul( 0.5 ), L ) : L;
		const shift = kind === 'english' ? odd.mul( 0.25 ).mul( L )
			: kind === 'third' ? fract( row.div( 3 ) ).mul( L ) : kind === 'stack' ? float( 0 ) : odd.mul( 0.5 ).mul( L );
		const u = P.x.add( shift ).div( Lc ), i = floor( u );
		if ( o.irregular.value > 0 ) {

			// Ends moved by a hash: the pixel is in cell i or in a neighbour.
			const end = ( k ) => k.add( hash1( vec2( k, row ).add( seed ) ).sub( 0.5 ).mul( o.irregular ).mul( 0.8 ) );
			const b0 = end( i ), b1 = end( i.add( 1 ) );
			const below = step( u, b0 ), above = step( b1, u );
			const lo = pick( below, end( i.sub( 1 ) ), pick( above, b1, b0 ) );
			const hi = pick( below, b0, pick( above, end( i.add( 2 ) ), b1 ) );
			lx = u.sub( lo.add( hi ).mul( 0.5 ) ).mul( Lc );
			half = hi.sub( lo ).mul( 0.5 ).mul( Lc );
			idx = i.sub( below ).add( above );

		} else {

			lx = fract( u ).sub( 0.5 ).mul( Lc );
			half = Lc.mul( 0.5 );
			idx = i;

		}

	}

	const hv = vec2( half, H.mul( 0.5 ) ), loc = vec2( lx, ly );
	const B = box( loc, hv, o.corner );
	return { id: vec2( idx, row ), loc, ang: float( 0 ), e: B.e, n: B.n, size: min( L.mul( 0.5 ), H ), crown: pillow( loc, hv ),
		per: float( 1 ).div( H ).add( float( 1 ).div( L ) ) };

}

// Row r, shifted by r, repeats every 2k cells: k cells of one block lying
// along the row, then k cells that each belong to an upright block.
export function herringbone( P, o ) {

	const { W, k } = o;
	const x = P.x.div( W ), y = P.y.div( W );
	const r = floor( y ), per = k.mul( 2 );
	const xs = x.sub( r ), m = floor( xs.div( per ) ), c = xs.sub( m.mul( per ) );
	const flat = step( c, k );
	const j = floor( c.sub( k ) ).clamp( 0, k.sub( 1 ) );
	const rb = r.sub( k.sub( 1 ).sub( j ) ); // row where the upright block starts
	const cf = vec2( r.add( m.mul( per ) ).add( k.mul( 0.5 ) ), r.add( 0.5 ) );
	const cu = vec2( floor( x ).add( 0.5 ), rb.add( k.mul( 0.5 ) ) );
	const d = vec2( x, y ).sub( pick( flat, cf, cu ) ).mul( W );
	const loc = pick( flat, d, vec2( d.y, d.x.negate() ) );
	const hv = vec2( k.mul( W ).mul( 0.5 ), W.mul( 0.5 ) );
	const B = box( loc, hv, o.corner ), cr = pillow( loc, hv );
	return {
		crown: pick( flat, cr, vec2( cr.y.negate(), cr.x ) ),
		id: pick( flat, vec2( m, r ), vec2( floor( x ).add( 0.37 ), rb.add( 0.71 ) ) ), loc, ang: pick( flat, float( 0 ), float( Math.PI / 2 ) ),
		e: B.e, n: pick( flat, B.n, vec2( B.n.y.negate(), B.n.x ) ), size: W, per: float( 1 ).div( W ).add( float( 1 ).div( k.mul( W ) ) ),
	};

}

export function crazy( P, o ) {

	const { S, seed } = o;
	const q = wrapCoord( P.div( S ) ).add( seed.mul( 5.1 ) ).toVar();
	const G = gate( fadeOn( S, o.fp, 0.5 ), { id: [ 0, 0 ], d: [ 0, 0 ], edge: 1, dir: [ 1, 0 ] }, () => {

		const V = voronoi( q, 0.85 );
		return { id: V.id1, d: V.toSeed, edge: V.edge, dir: V.dir };

	}, [ o.fp, q ] );
	const h = hash1( G.id.add( 4.4 ) );
	// irregular: the outline wobbles, as broken stone does.
	const wob = o.irregular.value > 0 ? valueNoise( wrapCoord( P.div( S.mul( 0.12 ) ) ).add( 2.2 ) ).sub( 0.5 ).mul( S ).mul( 0.04 ).mul( o.irregular ) : float( 0 );
	const a = h.mul( 6.2832 ), d = G.d.mul( S );
	const ca = a.cos(), sa = a.sin();
	return {
		id: G.id, loc: vec2( d.x.mul( ca ).add( d.y.mul( sa ) ), d.y.mul( ca ).sub( d.x.mul( sa ) ) ), ang: a,
		e: G.edge.mul( S ).add( wob ).max( 0 ), n: G.dir.negate(), size: S.mul( 0.6 ), per: float( 2 ).div( S ),
	};

}
