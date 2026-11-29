// Bee cuticle and bee wings (a honeybee worker, Apis mellifera).
// Cuticle (coords in meters, y runs from the head toward the sting):
//   L0 plates    the abdomen is a row of plates (tergites) size_mm long.
//                The front share `blush` of each plate is amber (color2),
//                the rest dark (color); the rear edge rolls down onto the
//                next plate and casts a thin shadow. streaks 0: one plain
//                plate (thorax, head, legs)
//   L1 punctures the sockets of the hairs, pits feature_mm apart; short
//                hairs lie in them, combed toward the sting (fuzz)
//   L2 net       the polygonal microsculpture of insect cuticle, cells of
//                cell_um with raised walls; unresolved it is a roughness
//   wax          the glossy coat of the cuticle
// Wing (coords in meters, x from the hinge to the tip, y across, the
// leading edge up; the quad is size_mm long, the outline is cut by the
// opacity, so it stays smooth at any zoom):
//   L0 wing      a clear membrane, amber at the root, the veins of a bee
//                wing (costa, marginal cell, three submarginal cells, the
//                discoidal cells, the anal vein), a dark stigma; a thin
//                film whose thickness changes from cell to cell
//   L1 membrane  fine corrugation, a relief along the veins
//   L2 hairs     microtrichia, one tiny hair every cell_um
// Returns { color, slope, cavity, rough, s2, ... } as every organic mode.

import { vec2, float, floor, fract, mix, smoothstep, step, clamp, sin, positionViewDirection, normalView } from 'three/tsl';
import { fadeIn, fadeOn, gate, keepArea } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { fbm, cells, hairs } from './common.js';

export function buildChitin( p, fp, u ) {

	const s = u.seed;
	// L0: plates along y.
	const q = p.y.div( u.sizeM );
	const k = fract( q ).toVar(), plate = floor( q );
	const wS = fadeIn( u.sizeM, fp, 2.0, 6.0 ).mul( u.streaks ).toVar();
	const wob = fbm( p, u.sizeM.mul( 0.5 ), fp, 2, 3 ).sub( 0.5 ).mul( 0.1 );
	const pale = smoothstep( u.blush.add( 0.05 ), u.blush.sub( 0.05 ), k.add( wob ) ).mul( u.streaks );
	const tone = fbm( p.add( s ), u.sizeM.mul( 1.7 ), fp, 3, 5 ).sub( 0.5 ).mul( u.colorVar ).add( 1 );
	const kp = hash3( vec2( plate, s ) ).x.sub( 0.5 ).mul( 0.12 ).mul( u.streaks ).add( 1 );
	let color = mix( u.color, u.color2, pale ).mul( tone ).mul( kp );
	// The rear edge of a plate rolls down, its shadow falls on the next one.
	const lip = smoothstep( 0.9, 1.0, k ).mul( wS );
	const under = smoothstep( 0.07, 0.0, k ).mul( wS );
	color = color.mul( float( 1 ).sub( under.mul( 0.55 ) ) );
	let slope = vec2( 0, lip.mul( - 1.6 ) );
	// L1: punctures, and the short hairs that grow from them.
	// A pit is a soft disc of radius 0.2 cell. Its edge widens to a pixel
	// as it shrinks (anti-aliased) and keepArea holds its true area. It is
	// drawn while its cell spans 3 px or more, gone under 1 px. Then its
	// mean darkening stays (pit area 0.126 of a cell, density of them).
	// Drawn down to 1/4 px without anti-aliasing, the pits turned the bee
	// into salt and pepper, smeared by TRAA when it moved.
	const pq = wrapCoord( p.div( u.featureM ) ).add( s.mul( 1.3 ) ).toVar();
	const wP = fadeIn( u.featureM, fp, 1.0, 3.0 ).toVar();
	const P = gate( fadeOn( u.featureM, fp, 1.0 ), { pit: 0, slope: [ 0, 0 ] }, () => {

		const V = voronoi( pq, 0.8 );
		const r = V.toSeed.length().max( 1e-4 );
		const on = step( hash3( V.id1.add( 6.1 ) ).x, u.density );
		const hw = fp.div( u.featureM ).mul( 0.5 ).max( 0.1 );
		const pit = smoothstep( hw.add( 0.2 ), float( 0.2 ).sub( hw ), r ).mul( keepArea( u.featureM.mul( 0.2 ), fp ) ).mul( on ).mul( wP );
		return { pit, slope: V.toSeed.div( r ).mul( smoothstep( 0.34, 0.2, r ).mul( smoothstep( 0.04, 0.2, r ) ) ).mul( on ).mul( 1.4 ) };

	}, [ pq, fp, wP ] );
	color = color.mul( float( 1 ).sub( P.pit.add( u.density.mul( 0.126 ).mul( wP.oneMinus() ) ).mul( 0.45 ) ) );
	slope = slope.add( P.slope.mul( fadeIn( u.featureM, fp, 2.0, 5.0 ) ) );
	const Hr = hairs( p, u.featureM.mul( 1.4 ), u.fiberM, u.fuzz, fp, 4.7, valueNoise( p.div( u.sizeM ).add( s ) ).sub( 0.5 ).mul( 0.9 ).add( Math.PI / 2 ), 0.45, 1.3 );
	color = mix( color, u.color3.mul( Hr.t.mul( 0.6 ).add( 0.6 ) ), Hr.cover.mul( 0.85 ) );
	slope = slope.add( Hr.slope.mul( 0.6 ) );
	// L2: the polygonal net.
	const cp = p.toVar();
	const N = gate( fadeOn( u.cellM, fp, 2.0 ), { tint: 1, wall: 0, slope: [ 0, 0 ], s2: 0.06 }, () => {

		const C = cells( cp, u.cellM, fp, 8.3, { jitter: 0.6, crown: 0.3, lo: 2.0, hi: 5.0 } );
		return { tint: C.id.x.sub( 0.5 ).mul( 0.12 ).mul( C.w ).add( 1 ), wall: C.wall, slope: C.slope.mul( 0.5 ), s2: C.s2.add( C.w.oneMinus().mul( 0.06 ) ) };

	}, [ cp, fp ] );
	color = color.mul( N.tint ).mul( float( 1 ).add( N.wall.mul( 0.25 ) ) );
	slope = slope.add( N.slope ).mul( u.relief );
	const bare = Hr.cover.oneMinus();
	return {
		color, slope, cavity: under.mul( 0.7 ).max( P.pit.mul( 0.6 ) ),
		rough: mix( float( 0.75 ), u.roughness, bare ), s2: N.s2,
		coat: u.wax.mul( bare ).mul( float( 1 ).sub( P.pit ) ), coatRough: float( 0.12 ),
		sheen: u.color3.mul( u.sheen ), sheenRough: float( 0.5 ),
	};

}

// Wing edges, in shares of the length: the leading edge above (y > 0), the
// trailing edge below, both 0 at the hinge and at the tip. Plain numbers
// (the veins are laid out with them) or nodes (the outline).
const EDGE = {
	fore: { top: 0.115, topP: 0.5, lean: 0.25, bot: 0.4, botA: 0.9, botB: 0.5 },
	hind: { top: 0.1, topP: 0.55, lean: 0.1, bot: 0.4, botA: 0.75, botB: 0.6 },
};
const topJS = ( e, s ) => e.top * ( 4 * s * ( 1 - s ) ) ** e.topP * ( 1 - e.lean + e.lean * s );
const botJS = ( e, s ) => - e.bot * s ** e.botA * ( 1 - s ) ** e.botB;

// Veins as polylines in ( s, k ): s along the wing, k from the trailing
// edge (0) to the leading edge (1). [ width, ...points ], width in shares
// of feature_mm. Laid out after the venation of a honeybee worker.
const VEINS = {
	fore: [
		[ 2.2, [ 0, 0.86 ], [ 0.3, 0.93 ], [ 0.56, 0.95 ] ], // costa and radius, to the stigma
		[ 1.6, [ 0, 0.62 ], [ 0.18, 0.56 ], [ 0.34, 0.52 ] ], // media and cubitus
		[ 1.3, [ 0.34, 0.52 ], [ 0.37, 0.9 ] ], // basal vein
		[ 1.3, [ 0.58, 0.93 ], [ 0.7, 0.8 ], [ 0.84, 0.8 ], [ 0.93, 0.9 ] ], // marginal cell
		[ 1.2, [ 0.37, 0.62 ], [ 0.5, 0.57 ], [ 0.63, 0.53 ], [ 0.76, 0.57 ] ], // under the submarginal cells
		[ 1, [ 0.5, 0.57 ], [ 0.53, 0.88 ] ], [ 1, [ 0.63, 0.53 ], [ 0.68, 0.81 ] ], [ 1, [ 0.76, 0.57 ], [ 0.8, 0.8 ] ],
		[ 1.2, [ 0.34, 0.52 ], [ 0.44, 0.31 ], [ 0.58, 0.27 ], [ 0.71, 0.31 ] ], // cubitus, under the discoidal cells
		[ 1, [ 0.5, 0.57 ], [ 0.51, 0.29 ] ], [ 1, [ 0.63, 0.53 ], [ 0.65, 0.29 ] ], [ 1, [ 0.71, 0.31 ], [ 0.76, 0.57 ] ],
		[ 1.3, [ 0, 0.46 ], [ 0.2, 0.3 ], [ 0.44, 0.31 ] ], [ 0.9, [ 0.2, 0.3 ], [ 0.38, 0.1 ] ], // anal veins
		[ 0.8, [ 0.76, 0.57 ], [ 0.9, 0.5 ] ], [ 0.8, [ 0.71, 0.31 ], [ 0.82, 0.2 ] ], // free ends toward the margin
	],
	hind: [
		[ 2, [ 0, 0.84 ], [ 0.45, 0.93 ], [ 0.7, 0.92 ] ],
		[ 1.4, [ 0, 0.6 ], [ 0.4, 0.5 ], [ 0.62, 0.6 ], [ 0.82, 0.72 ] ],
		[ 1, [ 0.4, 0.5 ], [ 0.43, 0.9 ] ], [ 1, [ 0.4, 0.5 ], [ 0.52, 0.2 ] ],
		[ 1.1, [ 0, 0.4 ], [ 0.3, 0.2 ] ], [ 0.8, [ 0.62, 0.6 ], [ 0.76, 0.38 ] ],
	],
};

function buildWing( p, fp, u, kind ) {

	const e = EDGE[ kind ], L = u.sizeM;
	const sp = p.x.div( L ).clamp( 0, 1 ).toVar(), c = p.y.div( L ).toVar();
	const top = sp.mul( sp.oneMinus() ).mul( 4 ).pow( e.topP ).mul( e.top ).mul( sp.mul( e.lean ).add( 1 - e.lean ) ).toVar();
	const bot = sp.pow( e.botA ).mul( sp.oneMinus().pow( e.botB ) ).mul( - e.bot ).toVar();
	const fc = fp.div( L );
	const inside = clamp( top.sub( c ).div( fc ).add( 0.5 ), 0, 1 ).mul( clamp( c.sub( bot ).div( fc ).add( 0.5 ), 0, 1 ) )
		.mul( clamp( p.x.div( fp ), 0, 1 ) ).mul( clamp( L.sub( p.x ).div( fp ), 0, 1 ) ).toVar();
	// The margin: a thin dark rim all round.
	const rim = smoothstep( 0.012, 0.0, top.sub( c ).min( c.sub( bot ) ) );

	// Veins: the distance to each segment, in meters. A vein thinner than a
	// pixel is widened to it and dimmed, so the net never shimmers.
	const P = vec2( p.x, p.y ).toVar();
	let vein = float( 0 ), ridge = float( 0 );
	for ( const [ w, ...pts ] of VEINS[ kind ] ) {

		const at = ( [ s, k ] ) => [ s, botJS( e, s ) + ( topJS( e, s ) - botJS( e, s ) ) * k ];
		const hw = u.featureM.mul( w * 0.5 ).mul( sp.mul( - 0.5 ).add( 1 ) );
		const hwE = hw.max( fp.mul( 0.5 ) );
		for ( let i = 0; i + 1 < pts.length; i ++ ) {

			const a = at( pts[ i ] ), b = at( pts[ i + 1 ] ), ab = [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ];
			const A = vec2( a[ 0 ], a[ 1 ] ).mul( L ), AB = vec2( ab[ 0 ], ab[ 1 ] ).mul( L );
			const t = P.sub( A ).dot( AB ).div( AB.dot( AB ) ).clamp( 0, 1 );
			const d = P.sub( A ).sub( AB.mul( t ) ).length();
			vein = vein.max( clamp( hwE.sub( d ).div( fp ).add( 0.5 ), 0, 1 ).mul( hw.div( hwE ) ) );
			ridge = ridge.max( smoothstep( hw.mul( 2.5 ), hw, d ) );

		}

	}

	vein = vein.max( rim.mul( 0.7 ) ).toVar();
	// The stigma: a dark thickening on the leading edge (fore wing).
	const stigma = kind === 'fore' ? smoothstep( 0.035, 0.015, vec2( sp.sub( 0.57 ), c.sub( top ).add( 0.012 ).mul( 2.2 ) ).length() ) : float( 0 );

	// The membrane: clear, amber toward the root, a film of uneven thickness.
	const cellTone = fbm( p, L.mul( 0.16 ), fp, 2, 7 );
	const root = smoothstep( 0.35, 0.0, sp );
	const wM = fadeIn( u.featureM.mul( 2 ), fp, 1.5, 4.0 );
	const cor = vec2( sin( p.x.div( u.featureM ).mul( 1.3 ).add( sin( p.y.div( u.featureM ).mul( 0.7 ) ).mul( 2 ) ) ),
		sin( p.y.div( u.featureM ).mul( 1.1 ).add( sin( p.x.div( u.featureM ).mul( 0.9 ) ).mul( 2 ) ) ) ).mul( 0.12 ).mul( wM );
	// L2: microtrichia.
	const Hr = hairs( p, u.cellM, u.fiberM, u.fuzz, fp, 2.3, float( 0.4 ), 0.5, 0.8 );
	const dark = vein.max( stigma );
	let color = mix( mix( u.color, u.color2, root ), u.color3, dark );
	color = mix( color, u.color3.mul( 1.6 ), Hr.cover.mul( 0.6 ).mul( dark.oneMinus() ) );
	const slope = cor.add( Hr.slope.mul( 0.4 ) ).mul( dark.oneMinus() ).add( vec2( ridge.sub( vein ).mul( 0.6 ) ) ).mul( u.relief );
	// Seen at a grazing angle the membrane reflects more: denser there.
	const F = float( 1 ).sub( normalView.dot( positionViewDirection ).abs() ).pow( 3 );
	const aM = u.translucency.oneMinus().mul( 0.5 ).add( root.mul( 0.12 ) ).add( F.mul( 0.3 ) ).add( Hr.cover.mul( 0.15 ) );
	const opacity = mix( aM, float( 0.94 ), dark ).mul( inside );
	return {
		color, slope, cavity: float( 0 ), rough: mix( u.roughness, float( 0.5 ), dark ), s2: wM.oneMinus().mul( 0.02 ),
		irid: dark.oneMinus().mul( u.sheen ), iridThick: mix( float( 180 ), float( 520 ), cellTone.mul( 0.7 ).add( sp.mul( 0.3 ) ) ), iridIOR: float( 1.56 ),
		opacity,
	};

}

export const buildBeeWing = ( p, fp, u ) => buildWing( p, fp, u, 'fore' );
export const buildBeeHindWing = ( p, fp, u ) => buildWing( p, fp, u, 'hind' );

// The same outline for the geometry (demo/vehicles): half chord above and
// below at the share s of the length.
export const beeWingEdges = ( kind, s ) => ( { top: topJS( EDGE[ kind ], s ), bot: botJS( EDGE[ kind ], s ) } );
