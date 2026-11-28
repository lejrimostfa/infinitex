// What runs down a face, shared by the states that follow gravity
// (core/states.js): rust and verdigris run-off, lime drips, rain tracks,
// and soot, which goes the other way (pass the frame of `down.negate()`).
//   flowFrame   the flow direction in surface coordinates, and how steep
//               the face is (0 on a top face: nothing runs there)
//   streaks     one streak under each spot of blobs( p, g, share, salt ):
//               same cells, same centres, so a streak starts under its spot
//   runs        free tracks with no spot at their head: columns across the
//               flow, each cut along the flow into tracks that start
//               sharp and fade as they go
// Nothing here may sit in a gate: `down` comes from the tangent frame,
// which three derives from screen derivatives on a mesh without tangents,
// and no derivative may run inside a branch. Take the result as a
// .toVar() and hand it to the gates that read it.

import { vec2, vec3, float, floor, clamp, smoothstep, step } from 'three/tsl';
import { pick, fadeIn } from './lod.js';
import { hash3, valueNoise, wrapCoord } from './hash.js';

export function flowFrame( dir ) {

	const dl = dir.length();
	const dn = dir.div( dl.max( 1e-4 ) );
	return { dl, dn, nn: vec2( dn.y.negate(), dn.x ), steep: smoothstep( 0.15, 0.6, dl ) };

}

// o: { len: [ min, max ] cells, width: [ min, max ] cells, striae, fp,
//      neck: width at the head as a share of the full width (1: none),
//      wander: how far a streak drifts sideways as it runs }.
// With o.fp a streak thinner than a pixel is drawn a pixel wide and that
// much fainter, so far streaks do not flicker.
// The search covers two cells up and down the lattice's y: a streak may
// be 2 cells long when the flow runs along v, as on a wall mapped upright.
export function streaks( p, g, share, salt, down, o = {} ) {

	const [ l0, l1 ] = o.len ?? [ 0.8, 2.0 ], [ w0, w1 ] = o.width ?? [ 0.06, 0.2 ];
	const F = flowFrame( down );
	const q = wrapCoord( p.div( g ).add( salt ) );
	const c0 = floor( q );
	const aa = o.fp ? o.fp.div( g ) : float( 0 );
	// The fine striations fade to their mean before they alias.
	const wS = o.fp ? fadeIn( g.mul( 0.012 ), o.fp, 2.0, 6.0 ) : float( 1 );
	let best = float( 0 );
	for ( let oy = - 2; oy <= 2; oy ++ ) for ( let ox = - 1; ox <= 1; ox ++ ) {

		const cid = c0.add( vec2( ox, oy ) );
		const h = hash3( cid ), h2 = hash3( cid.add( 7.1 ) );
		const v = q.sub( cid.add( 0.5 ).add( h.xy.sub( 0.5 ).mul( 0.7 ) ) );
		const along = v.dot( F.dn );
		const drift = o.wander ? valueNoise( vec2( along.mul( 1.7 ), h2.z.mul( 40 ) ) ).sub( 0.5 ).mul( o.wander ).mul( along.max( 0 ) ) : 0;
		const across = v.dot( F.nn ).sub( drift );
		const L = h.z.mul( l1 - l0 ).add( l0 );
		const w = h.z.mul( h.z ).mul( w1 - w0 ).add( w0 ).mul( along.max( 0 ).mul( 0.6 ).add( 1 ) )
			.mul( o.neck !== undefined ? smoothstep( 0, 0.35, along ).mul( 1 - o.neck ).add( o.neck ) : 1 );
		const ww = w.max( aa.mul( 1.5 ) );
		const striae = valueNoise( vec2( across.div( 0.012 ), along.mul( 3 ) ).add( h2.yz.mul( 50 ) ) ).sub( 0.5 ).mul( wS ).add( 0.5 );
		const k = float( 1 ).sub( clamp( along.div( L ), 0, 1 ) ).pow( 1.2 ).mul( step( 0, along ) )
			.mul( smoothstep( ww, ww.mul( 0.2 ), across.abs() ) ).mul( w.div( ww ) ).mul( striae.mul( o.striae ?? 0.7 ).add( 1 - ( o.striae ?? 0.7 ) ) ).mul( step( h2.x, share ) );
		best = best.max( k ).toVar();

	}

	return best.mul( F.steep );

}

// Free tracks. F: flowFrame( dir ). widthM: spacing of the columns across
// the flow; lengthM: mean length of a track. share: how many tracks exist.
// o: { width: [ min, max ] half width in columns, soft: share of the half
//      width taken by the soft edge (1 for smoke), meander, power: how the
//      track fades along its length, flare: widening toward the end }.
// Returns, for the strongest track at p:
//   k     0..1 its strength       u   0 at the head, 1 at the end
//   side  0 on its centre line, 1 at its edge
//   id    a hash of the track
// A track thinner than a pixel is drawn a pixel wide and that much fainter.
export function runs( p, fp, F, widthM, lengthM, share, salt, o = {} ) {

	const [ w0, w1 ] = o.width ?? [ 0.12, 0.34 ], soft = o.soft ?? 0.5, flare = o.flare ?? 0.6;
	const a = p.dot( F.dn ), x = p.dot( F.nn );
	const xc = wrapCoord( x.div( widthM ).add( salt ) );
	const c0 = floor( xc );
	const aa = fp.div( widthM );
	let best = float( 0 ), bu = float( 1 ), bside = float( 1 ), bid = vec3( 0 );
	for ( let i = - 1; i <= 1; i ++ ) {

		const cid = c0.add( i );
		const h = hash3( vec2( cid, salt * 3.1 + 0.5 ) );
		const Lc = lengthM.mul( h.x.mul( 0.8 ).add( 0.6 ) );
		const t = wrapCoord( a.div( Lc ).add( h.y.mul( 7.3 ) ) );
		const seg = floor( t ), ft = t.sub( seg );
		const h2 = hash3( vec2( cid, seg ).add( 13.7 ) );
		const u = ft.div( h2.y.mul( 0.65 ).add( 0.35 ) );
		// The head stays put, the tail wanders.
		const wander = valueNoise( vec2( a.div( widthM.mul( 3 ) ), cid.mul( 7.7 ) ) ).sub( 0.5 ).mul( o.meander ?? 0.5 ).mul( u.mul( 3 ).min( 1 ) );
		const d = xc.sub( cid.add( 0.5 ).add( h.z.sub( 0.5 ).mul( 0.4 ) ).add( wander ) ).abs();
		const w = h2.z.mul( w1 - w0 ).add( w0 ).mul( u.min( 1 ).mul( flare ).add( 1 ) );
		const ww = w.max( aa.mul( 1.5 ) );
		const k = smoothstep( ww, ww.sub( ww.mul( soft ).max( aa ) ), d ).mul( w.div( ww ) )
			.mul( float( 1 ).sub( clamp( u, 0, 1 ) ).pow( o.power ?? 1.2 ) ).mul( step( u, 1 ) )
			.mul( clamp( ft.mul( Lc ).div( fp ), 0, 1 ) ).mul( step( h2.x, share ) );
		const better = step( best, k );
		best = best.max( k ).toVar();
		bu = pick( better, u.min( 1 ), bu ).toVar();
		bside = pick( better, d.div( ww ).min( 1 ), bside ).toVar();
		bid = pick( better, h2, bid ).toVar();

	}

	return { k: best.mul( F.steep ), u: bu, side: bside, id: bid };

}
