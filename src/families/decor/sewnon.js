// Two things sewn onto a woven ground (decor/shader.js lays them on it).
//
// sequins  discs of size_mm in rows, each row shifted half a disc and
//          lapping over the row below like scales. A disc is a metal
//          mirror at its own small tilt with a hole in the middle where
//          the thread holds it; color, a thin rim of color2
// zipper   a metal zipper every size_mm (vertical): two tapes of dark
//          woven tape, teeth of feature_mm on each tape in turn, locked
//          into each other along the middle, each tooth a rounded block
//          with a dimple; color = teeth, color3 = tape
// Discs and teeth under a pixel hand over their share of the ground.

import { vec2, vec3, float, floor, fract, clamp, smoothstep, step, mix, min, max } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { thin } from '../../core/states_shape.js';

export function buildSequins( p, fp, u ) {

	const D = u.sizeM, R = D.mul( 0.5 ), E = D.mul( 0.62 ); // rows 0.62 of a disc apart
	const cy = p.y.div( E ), r = floor( cy ), odd = fract( r.mul( 0.5 ) ).mul( 2 );
	// The disc of this row and the one of the row above that may lap over it.
	const disc = ( row, shift ) => {

		const cx = p.x.div( D ).add( shift.mul( 0.5 ) ), i = floor( cx );
		const c = vec2( fract( cx ).sub( 0.5 ).mul( D ), p.y.sub( row.add( 0.5 ).mul( E ) ) );
		return { c, d: c.length(), id: vec2( i, row ) };

	};
	const A = disc( r, odd ), B = disc( r.add( 1 ), odd.oneMinus() ); // B lies on top of A
	const inB = clamp( R.sub( B.d ).div( fp ).add( 0.5 ), 0, 1 ), inA = clamp( R.sub( A.d ).div( fp ).add( 0.5 ), 0, 1 );
	const top = inB, S = { c: mix( A.c, B.c, step( 0.5, top ) ), id: mix( A.id, B.id, step( 0.5, top ) ) };
	const on = inB.max( inA ).toVar();
	const h = hash3( wrapCoord( S.id ).add( u.seed ) );
	const d = S.c.length();
	const hole = clamp( R.mul( 0.13 ).sub( d ).div( fp ).add( 0.5 ), 0, 1 );
	const rim = thin( d.sub( R.mul( 0.96 ) ), R.mul( 0.04 ), fp );
	const wD = fadeIn( D, fp, 1.5, 4.0 ).toVar();
	// Shadow of the row above on the one below, near its edge.
	const shade = smoothstep( R.mul( 1.15 ), R, B.d ).mul( inA ).mul( inB.oneMinus() ).mul( 0.45 );
	const metal = u.color.mul( h.x.sub( 0.5 ).mul( 0.3 ).add( 1 ) ).mul( float( 1 ).sub( shade ) );
	const color = mix( metal, u.color2, rim.mul( 0.7 ) );
	const cover = mix( float( 0.95 ), on.mul( hole.oneMinus() ), wD );
	// Each disc a mirror tilted its own way, a little cupped.
	const slope = h.yz.sub( 0.5 ).mul( 0.35 ).add( S.c.div( R ).mul( - 0.1 ) ).mul( wD );
	return { cover, color, slope, rough: u.roughness, s2: wD.oneMinus().mul( 0.02 ), cavity: hole.mul( 0.5 ), metal: float( 1 ), groundShade: float( 1 ) };

}

export function buildZipper( p, fp, u ) {

	const P = u.sizeM, T = u.featureM; // tapes every P, teeth every T along the zip
	const x = fract( p.x.div( P ) ).sub( 0.5 ).mul( P ), y = p.y;
	const tapeW = T.mul( 5 ), teethW = T.mul( 1.1 ); // each half of the zip
	const onTape = clamp( tapeW.sub( x.abs() ).div( fp ).add( 0.5 ), 0, 1 );
	// Teeth: left half on even pitches, right half on odd, locked in the middle.
	const k = y.div( T ), side = step( 0, x );
	const tt = fract( k.add( side.mul( 0.5 ) ) ).sub( 0.5 ).mul( T ); // along the zip, from the tooth middle
	const tx = x.abs().sub( teethW.mul( 0.45 ) ).add( teethW.mul( 0.18 ) ); // across, from the tooth middle
	const box = max( tt.abs().sub( T.mul( 0.3 ) ), tx.abs().sub( teethW.mul( 0.5 ) ) );
	const tooth = clamp( box.negate().div( fp ).add( 0.5 ), 0, 1 ).toVar();
	const wT = fadeIn( T, fp, 1.5, 4.0 ).toVar();
	const dimple = smoothstep( T.mul( 0.15 ), 0.0, vec2( tt, tx.sub( teethW.mul( 0.15 ) ) ).length() ).mul( tooth ).mul( wT );
	// Tape: dark, a woven rib along it; a stitch line near its outer edge.
	const rib = valueNoise( wrapCoord( vec2( x.div( 2.5e-4 ), y.div( 6e-3 ) ) ) ).sub( 0.5 ).mul( fadeIn( float( 2.5e-4 ), fp, 2.0, 5.0 ) );
	const stitch = thin( x.abs().sub( tapeW.mul( 0.82 ) ), float( 1.5e-4 ), fp ).mul( step( 0.4, fract( y.div( 3e-3 ) ) ) );
	const tape = u.color3.mul( rib.mul( 0.3 ).add( 1 ) ).mul( float( 1 ).sub( stitch.mul( 0.4 ) ) );
	// Teeth share of the zip band under a pixel: 0.6 of it.
	const tShare = mix( smoothstep( teethW.mul( 1.05 ), teethW.mul( 0.95 ), x.abs() ).mul( 0.6 ), tooth, wT );
	const color = mix( tape, u.color.mul( float( 1 ).sub( dimple.mul( 0.3 ) ) ), tShare );
	// A tooth is a rounded block: its sides fall away.
	const slope = vec2( tx.div( teethW.mul( 0.5 ) ).clamp( - 1, 1 ).pow( 3 ), tt.div( T.mul( 0.3 ) ).clamp( - 1, 1 ).pow( 3 ) ).mul( - 0.6 ).mul( tooth ).mul( wT );
	return { cover: onTape, color, slope, rough: mix( float( 0.85 ), u.roughness, tShare ), s2: wT.oneMinus().mul( 0.03 ), cavity: dimple.max( onTape.mul( tShare.oneMinus() ).mul( 0.2 ) ), metal: tShare.mul( onTape ), groundShade: float( 1 ).sub( smoothstep( tapeW.mul( 1.4 ), tapeW, x.abs() ).mul( 0.3 ) ) };

}
