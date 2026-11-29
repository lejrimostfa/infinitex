// Two packed fruits of a plant.
//
// sunflower  the seed head: florets packed by the golden angle (137.5
//            degrees), seed n at radius c sqrt(n), so the eye finds 34
//            and 55 spirals. One head per size_mm (its radius 0.45 of
//            it). The middle is still in flower (yellow brown tubes), the
//            rim ripe (striped seeds: dark with grey stripes). cell_um:
//            the seed spacing c
// arils      a pomegranate split open: packed seeds in clear red pulp
//            (size_mm each), faceted where they press each other, a pale
//            seed inside each, a white membrane in sheets between groups

import { vec2, vec3, float, floor, fract, mix, smoothstep, step, clamp, atan, max, dFdx, dFdy } from 'three/tsl';
import { fadeIn } from '../../core/lod.js';
import { hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { crystals } from '../stone/crystals.js';
import { thin } from '../../core/states_shape.js';
import { fbm } from './common.js';

const K = 6.5; // spiral pitch: about 45 degrees for the 34 family
const BODY = 0.64; // mean of the seed body over a lattice cell (a square of side 0.8)

export function buildSunflower( p, fp, u ) {

	const H = u.sizeM;
	const q = fract( p.div( H ) ).sub( 0.5 ).mul( H ), r = q.length().max( 1e-6 ), R = H.mul( 0.45 );
	const inHead = clamp( R.sub( r ).div( fp ).add( 0.5 ), 0, 1 );
	// Two families of logarithmic spirals, 34 one way and 55 the other: a
	// seed is a cell of their lattice. (A nearest seed search over the
	// golden-angle pattern was tried: it misses seeds, which drew circles.)
	const th = atan( q.y, q.x ).div( 6.2832 ), lr = r.div( R ).log().mul( K );
	const a = th.mul( 34 ).add( lr ), b = th.mul( 55 ).sub( lr );
	// Seams of atan at the back: both are whole numbers of turns, so the
	// lattice closes. Cells per pixel, from the derivatives of the lattice.
	const fq = max( vec2( dFdx( a ), dFdy( a ) ).length(), vec2( dFdx( b ), dFdy( b ) ).length() ).min( 4 );
	const wS = smoothstep( 0.4, 0.2, fq ).toVar(); // seeds from 2.5 pixels, sharp from 5
	const ca = fract( a ).sub( 0.5 ), cb = fract( b ).sub( 0.5 );
	const m = max( ca.abs(), cb.abs() );
	const body = mix( float( BODY ), smoothstep( 0.45, 0.35, m ), wS );
	const id = floor( a ).add( floor( b ).mul( 97 ) );
	const h = mix( vec3( 0.5 ), hash3( vec2( id, 4.4 ) ), wS );
	// Seed or floret by radius: the middle third still in flower.
	const ripe = smoothstep( 0.3, 0.5, r.div( R ) );
	const stripe = mix( float( 0.5 ), step( 0.5, fract( ca.add( cb ).mul( 2 ).add( h.x ) ) ), wS ).mul( ripe );
	const seed = mix( u.color3, u.color4, stripe.mul( 0.5 ) ).mul( h.y.mul( 0.25 ).add( 0.88 ) );
	const floret = mix( u.color2, u.color.mul( 0.6 ), h.z.mul( 0.4 ) );
	let col = mix( floret, seed, ripe );
	col = mix( col.mul( 0.35 ), col, body );
	// Petals around the head: a yellow ring.
	const petals = smoothstep( 0.35, 0.65, valueNoise( vec2( atan( q.y, q.x ).mul( 5.1 ), 1.7 ) ).mul( 0.6 ).add( 0.5 ) ).mul( step( R, r ) ).mul( smoothstep( R.mul( 1.12 ), R.mul( 1.02 ), r ) );
	col = mix( mix( u.color.mul( 0.35 ), u.color, petals ), col, inHead );
	// Each seed a little dome; the head itself bulges.
	const rd = q.div( r );
	const slope = rd.mul( ca.add( cb ).mul( - 0.3 ) ).mul( wS ).mul( inHead ).add( q.div( R ).mul( - 0.15 ).mul( inHead ) );
	return { color: clamp( col, 0, 1 ), slope, cavity: body.oneMinus().mul( inHead ), rough: u.roughness, s2: wS.oneMinus().mul( 0.02 ) };

}

export function buildArils( p, fp, u ) {

	const S = u.sizeM, s = u.seed;
	const q = wrapCoord( p.div( S ) ).add( s.mul( 3.1 ) ).toVar();
	const wA = fadeIn( S, fp, 1.5, 4.0 ).toVar();
	const C = crystals( q, { jitter: 0.7, elong: 0.5, size: 0.3, square: 0.35, branch: true } );
	const h = hash3( C.id1.add( 2.2 ) );
	const gap = C.gap.toVar(); // 0 on a border
	const inside = smoothstep( 0.02, 0.12, gap );
	// Pulp: clear red, darker at the faces where it is thick; the seed
	// shows pale through it, off centre.
	const core = smoothstep( 0.45, 0.2, C.loc.mul( vec2( 1, 1.6 ) ).sub( h.xy.sub( 0.5 ).mul( 0.2 ) ).length() );
	let col = mix( u.color3, u.color, inside ).mul( h.z.sub( 0.5 ).mul( 0.2 ).add( 1 ) );
	col = mix( col, u.color4, core.mul( 0.25 ) );
	// Membrane: white sheets between groups of seeds.
	const mem = thin( fbm( p, S.mul( 7 ), fp, 2, 3 ).sub( 0.5 ).mul( S ).mul( 3 ), S.mul( 0.03 ), fp ).mul( 0.85 );
	col = mix( col, u.color2, mem );
	const far = mix( u.color3, u.color, 0.7 ).mul( mix( float( 1 ), u.color4.x.mul( 0.3 ).add( 0.85 ), 0.1 ) );
	col = mix( mix( far, u.color2, mem ), col, wA );
	// Facets: each aril domed between its borders.
	const slope = C.loc.mul( - 0.5 ).mul( inside ).mul( wA );
	return { color: clamp( col, 0, 1 ), slope, cavity: inside.oneMinus().mul( 0.6 ).mul( wA ), rough: u.roughness, s2: wA.oneMinus().mul( 0.03 ), glow: u.color.mul( vec3( 1.4, 0.4, 0.4 ) ) };

}
