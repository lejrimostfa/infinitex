// Fossil limestone: lime mud (micrite) that buried shell debris, cut and
// honed. What the saw crosses shows in section:
//   L0 stylolites  toothed sutures along the beds (layer_mm apart, share
//                  `layers`) where pressure dissolved the rock and left
//                  its clay: a dark saw-tooth line with square columns
//   L0 dendrites   manganese trees growing from a joint (dendrites.js)
//   L1 fossils     of grain_mm, a share `fossils` of the cells: shells cut
//                  as thin arcs, crinoid stems cut across (a disc with its
//                  canal) or along (a stack of plates); finer debris of the
//                  same shapes at a quarter of the size
//   L2 matter      sparry calcite inside the fossils (crystals 0.25 mm with
//                  their own tone), mud pellets and pin holes in the matrix
// color = matrix, color2 = fossil calcite, color3 = clay of the sutures,
// color4 = manganese. A faded fossil hands over its mean cover (COVER).

import { vec2, float, floor, fract, mix, smoothstep, step, clamp, sqrt } from 'three/tsl';
import { fadeIn, fadeOn, gate, surfaceGradient } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { thin } from '../../core/states_shape.js';
import { dir2, fbm } from './common.js';
import { crystals } from './crystals.js';
import { dendrites } from './dendrites.js';

// Mean area of a fossil in its cell, and of its dark details (measured).
const COVER = 0.035, DETAIL = 0.01;

// One fossil per Voronoi cell, drawn in the cell's own turned frame.
function bioclasts( q, fp, cellM, amount, seed ) {

	const V = voronoi( q, 0.7 );
	const h = hash3( V.id1.add( seed ) ), k = hash3( V.id1.add( seed + 5.3 ) );
	const a = dir2( h.y.mul( 6.2832 ) );
	// The cell's own frame, bent a little so no outline is a pure circle,
	// and scaled: fossils come in all sizes.
	const bend = vec2( valueNoise( V.toSeed.mul( 5 ).add( h.xy.mul( 40 ) ) ), valueNoise( V.toSeed.mul( 5 ).add( h.yz.mul( 40 ) ) ) ).sub( 0.5 ).mul( 0.09 );
	const sc = k.z.mul( 0.9 ).add( 0.55 );
	const f = vec2( V.toSeed.dot( a ), V.toSeed.dot( vec2( a.y.negate(), a.x ) ) ).add( bend ).div( sc );
	const px = fp.div( cellM ).div( sc );
	const clip = V.edge.sub( 0.02 ).div( sc );
	const cov = ( m ) => clamp( m.min( clip ).div( px ).add( 0.5 ), 0, 1 );
	const shell = step( h.z, 0.62 ), stem = step( 0.85, h.z ), disc = float( 1 ).sub( shell ).sub( stem );
	// Shell: a piece of a ring that passes through the seed, thinner
	// toward its two ends.
	const R = k.x.mul( 0.5 ).add( 0.16 ), span = k.y.mul( 0.2 ).add( 0.12 );
	const th = k.y.mul( 0.016 ).add( 0.012 ).mul( float( 1 ).sub( f.x.div( span ).pow( 2 ).mul( 0.7 ) ).max( 0 ) );
	const shellM = th.sub( f.sub( vec2( 0, R ) ).length().sub( R ).abs() ).min( span.sub( f.x.abs() ) );
	// Crinoid ossicle cut across: a disc with five soft lobes and its canal.
	const l = f.length(), fn = f.div( l.max( 1e-4 ) );
	const lobes = fn.x.mul( fn.x ).mul( 16 ).sub( 20 ).mul( fn.x.mul( fn.x ) ).add( 5 ).mul( fn.x ); // cos 5 theta
	const r = k.x.mul( 0.1 ).add( 0.09 ).mul( lobes.mul( 0.06 ).add( 1 ) );
	const discM = r.sub( l );
	const canal = cov( r.mul( 0.22 ).mul( lobes.mul( 0.35 ).add( 1 ) ).sub( l ) );
	// Stem cut along: stacked plates with sutures, the canal down the axis.
	const hw = k.y.mul( 0.04 ).add( 0.05 ), hl = k.x.mul( 0.14 ).add( 0.16 ), pitch = hw.mul( 0.55 );
	const stemM = hw.sub( f.y.abs() ).min( hl.sub( f.x.abs() ) );
	const sut = cov( pitch.mul( 0.07 ).sub( fract( f.x.div( pitch ) ).sub( 0.5 ).abs().mul( pitch ) ).min( stemM ) );
	const axis = cov( hw.mul( 0.14 ).sub( f.y.abs() ).min( stemM ) );
	const on = step( h.x, amount );
	const fine = fadeIn( cellM.mul( 0.04 ), fp, 1.0, 3.0 );
	const m = mix( mix( discM, shellM, shell ), stemM, stem );
	const body = cov( m );
	// A dark skin of mud coats every grain (micrite envelope).
	const skin = body.sub( cov( m.sub( 0.012 ) ) ).mul( fadeIn( cellM.mul( 0.012 ), fp, 1.0, 3.0 ) );
	return {
		body: body.mul( on ),
		dark: disc.mul( canal ).add( stem.mul( sut.add( axis.mul( 0.6 ) ) ) ).add( skin.mul( 0.7 ) ).min( 1 ).mul( on ).mul( fine ),
		tone: k.z,
	};

}

// Toothed suture in each bed row: distance to the line, meters.
function stylolite( tx, ty, fp, Ls, amount, s ) {

	const row = ty.div( Ls ), li = floor( row );
	const hl = hash3( vec2( li, s.add( 4.4 ) ) );
	const w1 = hl.z.mul( 1.6e-3 ).add( 1.2e-3 ), amp = Ls.mul( 0.07 ).min( 2.5e-3 ).mul( hl.y.add( 0.4 ) );
	const tooth = ( x ) => {

		const c = x.div( w1 ), i = floor( c );
		const col = mix( hash1( vec2( i, li ) ), hash1( vec2( i.add( 1 ), li ) ), smoothstep( 0.38, 0.62, fract( c ) ) );
		return col.sub( 0.5 ).add( valueNoise( vec2( x.div( w1.mul( 0.23 ) ), li.mul( 7.7 ) ) ).sub( 0.5 ).mul( 0.35 ) ).mul( amp );

	};
	const y0 = fract( row ).sub( 0.5 ).add( hl.x.sub( 0.5 ).mul( 0.5 ) ).mul( Ls );
	const e = fp.max( 5e-5 );
	const f0 = y0.sub( tooth( tx ) ), g = y0.sub( tooth( tx.add( e ) ) ).sub( f0 ).div( e );
	return { d: f0.abs().div( sqrt( g.mul( g ).add( 1 ) ) ), on: step( hash1( vec2( li, s.add( 9.9 ) ) ), amount ) };

}

export function buildLimestone( p, fp, u ) {

	const s = u.seed, F = u.grainM;
	const ax = dir2( u.angle ), ay = vec2( ax.y.negate(), ax.x );
	const tx = p.dot( ax ).toVar(), ty = p.dot( ay ).toVar();

	// Fossils at two sizes.
	const C1 = F.mul( 2.5 ), C2 = F.mul( 0.6 );
	const a1 = u.fossils.mul( 0.9 ), a2 = u.fossils.mul( 0.6 );
	const q1 = wrapCoord( p.div( C1 ) ).add( s.mul( 2.3 ) ).toVar(), q2 = wrapCoord( p.div( C2 ) ).add( s.mul( 6.1 ) ).toVar();
	// A fossil is drawn in full while 0.3 of its cell spans 3/4 of a pixel,
	// gone under 1/4. Before, it faded out while still 2 to 7 px wide
	// (cell under 6.7 px): marked near, clean far. Its far mean is COVER.
	const w1 = fadeIn( C1.mul( 0.3 ), fp, 0.25, 0.75 ).toVar(), w2 = fadeIn( C2.mul( 0.3 ), fp, 0.25, 0.75 ).toVar();
	const FO = gate( fadeOn( C1.mul( 0.3 ), fp, 0.25 ), { body1: 0, dark1: 0, tone1: 0.5, body2: 0, dark2: 0, tone2: 0.5 }, () => {

		const A = bioclasts( q1, fp, C1, a1, 1.1 );
		const B = gate( fadeOn( C2.mul( 0.3 ), fp, 0.25 ), { body: 0, dark: 0, tone: 0.5 }, () => bioclasts( q2, fp, C2, a2, 7.4 ), [ fp, q2 ] );
		return { body1: A.body, dark1: A.dark, tone1: A.tone, body2: B.body, dark2: B.dark, tone2: B.tone };

	}, [ fp, q1, q2 ] );
	const big = FO.body1.mul( w1 ).toVar(), small = FO.body2.mul( w2 ).mul( big.oneMinus() ).toVar();
	const far = a1.mul( w1.oneMinus() ).add( a2.mul( w2.oneMinus() ) );
	const body = big.add( small ).add( far.mul( COVER ) ).min( 1 ).toVar();
	const dark = FO.dark1.mul( w1 ).max( FO.dark2.mul( w2 ).mul( big.oneMinus() ) ).add( far.mul( DETAIL ) );
	const fTone = mix( float( 0.5 ), mix( FO.tone2, FO.tone1, step( small, big ) ), w1.max( w2 ) );

	// Sutures and their clay.
	const ST = stylolite( tx, ty, fp, u.layerM, u.layers, s );
	const sty = thin( ST.d, float( 1.3e-4 ), fp ).mul( ST.on ).toVar();
	const stain = smoothstep( 1.8e-3, 0.0, ST.d ).mul( ST.on ).mul( 0.5 );

	// Matter. Spar: one tone per calcite crystal. Mud: pellets and specks.
	const gq = wrapCoord( p.div( 2.5e-4 ) ).add( s.mul( 4.7 ) ).toVar();
	const wG = fadeIn( float( 2.5e-4 ), fp, 2.0, 5.0 ).toVar();
	const spar = gate( fadeOn( 2.5e-4, fp, 2.0 ), { v: 0 }, () => ( { v: hash1( crystals( gq, { elong: 0.5, size: 0.35 } ).id1.add( 2.2 ) ).sub( 0.5 ).mul( wG ) } ), [ fp, gq, wG ] ).v.toVar();
	const mud = fbm( p, float( 1.2e-3 ), fp, 4, 5 ).sub( 0.5 );
	const pinQ = wrapCoord( p.div( 6e-4 ) ).add( 3.7 ).toVar();
	const pin = gate( fadeOn( 1.5e-4, fp, 1.0 ), { v: 0 }, () => {

		const P = voronoi( pinQ, 0.8 );
		const pr = hash1( P.id1 ).mul( 7e-5 ).add( 2e-5 ).mul( valueNoise( P.toSeed.mul( 9 ).add( P.id1 ) ).mul( 0.8 ).add( 0.6 ) );
		return { v: clamp( pr.sub( P.toSeed.length().mul( 6e-4 ) ).div( fp ).add( 0.5 ), 0, 1 ).mul( step( hash1( P.id1.add( 1.9 ) ), u.pores.mul( 0.5 ) ) ).mul( fadeIn( pr.mul( 2 ), fp, 1.0, 3.0 ) ) };

	}, [ fp, pinQ ] ).v.toVar();

	let color = u.color.mul( fbm( p, float( 0.05 ), fp, 3, 6 ).sub( 0.5 ).mul( u.colorVar ).mul( 1.5 ).add( 1 ) ).mul( mud.mul( 0.14 ).add( 1 ) );
	const fossil = u.color2.mul( fTone.sub( 0.5 ).mul( 0.35 ).add( 1 ) ).mul( spar.mul( 0.22 ).add( 1 ) );
	color = mix( color, fossil, body );
	color = mix( color, u.color3, dark.mul( 0.5 ) );
	color = mix( color, u.color3, stain.mul( 0.35 ).max( sty.mul( 0.9 ) ) );
	color = color.mul( float( 1 ).sub( pin.mul( 0.55 ) ) );
	const DN = dendrites( p, fp, u );
	color = mix( color, mix( u.color3, u.color4, 0.4 ), DN.stain );
	color = mix( color, u.color4, DN.cov.mul( 0.92 ) );

	// Relief: honed nearly flat. Clay sits low, spar takes a better polish.
	const height = sty.mul( - 2.5e-5 ).sub( pin.mul( 3e-5 ) ).sub( DN.crack.mul( 1.5e-5 ) );
	const slope = surfaceGradient( height, p ).add( vec2( spar, spar.negate() ).mul( 0.06 ).mul( body ) );
	const rough = mix( float( 0.6 ), float( 0.1 ), u.polish ).mul( float( 1 ).sub( body.mul( 0.25 ) ) ).mul( u.roughness.div( 0.7 ) )
		.add( sty.mul( 0.3 ) ).add( pin.mul( 0.3 ) ).clamp( 0.04, 1 );
	return { color: clamp( color, 0, 1 ), slope, cavity: pin.max( sty.mul( 0.6 ) ).max( DN.crack.mul( 0.5 ) ), rough, s2: u.polish.oneMinus().mul( 0.02 ) };

}
