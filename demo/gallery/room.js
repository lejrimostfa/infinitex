// The gallery of the cascade: the temple's second room, by code.
// A square hall of marble and basalt under a stepped pyramid.
//
// Axes: y up. x across: the stained glass wall is on -x (west). z along:
// the door on +z (south), the great window on -z (north).
//
//   hall      26 m square, walls 14 m high
//   pyramid   four faces of marble steps, each 1 m high, from the walls'
//             top to a lantern 44 m up: they lead the eye to the sculpture
//             and give its scale. Under the lantern, at 38 m, a basalt
//             frame on two crossed beams: the sculpture hangs from it.
//   basin     the middle of the floor is sunk 0.6 m in four steps and holds
//             18 cm of water: a mirror. Its outline is a rounded square.
//   west      three arched windows of stained glass, 5 m by 10 m
//   east      three blind arches, and the ramp's three first flights
//   north     one great arched window, 7 m by 10.5 m
//   south     the door, and a low dark corridor to the baths
//   ramp      a walkway 1.7 m wide: three flights back and forth up the
//             east wall, then a square spiral up the pyramid's faces to a
//             belvedere 30 m up, level with the sculpture's shoulder.
//
// No bare right angle: a basalt skirting with a splayed foot where wall
// meets floor, a cove where wall meets pyramid, a round column in each
// corner, chamfered pilasters, a moulded frame round every opening, a bevel
// on every step, the pyramid's corners cut off.
//
// Event bus: none. buildGallery() returns geometries by matter; the page lights them.

import * as THREE from 'three/webgpu';
import { merge, surface } from '../thermes/building.js';

export const ROOM = { X: 13, Z: 13, H: 14, basin: { a: 9, b: 9, depth: 0.6, water: - 0.42 }, apex: 51.14, frame: 38, lantern: 44, cap: 46.2 };
// Half the pyramid's width at height y.
export const halfAt = ( y ) => ROOM.X * ( ROOM.apex - y ) / ( ROOM.apex - ROOM.H );
// The ramp's middle line: [ x, y, z ] from its foot to the belvedere.
// On the pyramid the steps overhang: the walkway stands clear of the face at head height, and its deck runs back to the face.
const RW = 1.7, HEAD = 2.3, hug = ( y ) => halfAt( y + HEAD ) - RW / 2 - 0.05, E = ROOM.X - RW / 2 - 0.25;
export const RAMP = [ [ E, 0, 10.5 ], [ E, 4.67, - 10.5 ], [ E, 9.33, 10.5 ], [ E, 14, - 10.5 ], [ E, 14, - hug( 14 ) ], [ - hug( 18 ), 18, - hug( 18 ) ], [ - hug( 22 ), 22, hug( 22 ) ], [ hug( 26 ), 26, hug( 26 ) ], [ hug( 30 ), 30, - hug( 30 ) ] ];
export const RAMP_WIDTH = RW;
// Windows: centre along the wall, half width, sill, height of the springing, rise of the arch.
const BAY = { half: 2.5, sill: 1.5, spring: 9.73, rise: 1.9 };
export const BAYS = [ - 8, 0, 8 ].map( ( c ) => ( { c, ...BAY } ) );
export const APSE = { c: 0, half: 3.5, sill: 1.5, spring: 9.55, rise: 2.5 };
const DOOR = { c: 0, half: 1.6, sill: 0, spring: 4.0, rise: 0.5 };
const CENTRE = new THREE.Vector3( 0, 7, 0 );

// The four walls: ( s along the wall, y, off the wall into the room ) -> a point.
const WALLS = {
	west: { at: ( s, y, off ) => new THREE.Vector3( - ROOM.X + off, y, s ), half: ROOM.Z },
	east: { at: ( s, y, off ) => new THREE.Vector3( ROOM.X - off, y, s ), half: ROOM.Z },
	north: { at: ( s, y, off ) => new THREE.Vector3( s, y, - ROOM.Z + off ), half: ROOM.X },
	south: { at: ( s, y, off ) => new THREE.Vector3( s, y, ROOM.Z - off ), half: ROOM.X },
};

// The basin's outline scaled by k, at angle t round it.
const N = 4;
export const rim = ( t, k = 1 ) => { const c = Math.cos( t ), s = Math.sin( t ); return [ k * ROOM.basin.a * Math.sign( c ) * Math.pow( Math.abs( c ), 2 / N ), k * ROOM.basin.b * Math.sign( s ) * Math.pow( Math.abs( s ), 2 / N ) ]; };
export const basinK = ( x, z ) => Math.pow( Math.pow( Math.abs( x / ROOM.basin.a ), N ) + Math.pow( Math.abs( z / ROOM.basin.b ), N ), 1 / N );
// The steps: [ k of the nosing, level below it ].
const STEPS = [ [ 1, - 0.15 ], [ 0.955, - 0.3 ], [ 0.91, - 0.45 ], [ 0.865, - 0.6 ] ];
export const floorAt = ( x, z ) => { const k = basinK( x, z ); let y = 0; for ( const [ edge, level ] of STEPS ) if ( k < edge ) y = level; return y; };

const inside = ( o, s, y, grow = 0 ) => { const d = Math.abs( s - o.c ), w = o.half + grow; return d < w && y > o.sill - ( o.sill > 0 ? grow : 1 ) && ( y < o.spring || ( d / w ) ** 2 + ( ( y - o.spring ) / ( o.rise + grow ) ) ** 2 < 1 ); };

// A wall with its openings left out, cut in squares of `cell`.
function wall( name, openings, cell = 0.25 ) {

	const w = WALLS[ name ];
	return surface( Math.round( 2 * w.half / cell ), Math.round( ROOM.H / cell ), ( u, v ) => w.at( ( u * 2 - 1 ) * w.half, v * ROOM.H, 0 ), { face: CENTRE, keep: ( u, v ) => ! openings.some( ( o ) => inside( o, ( u * 2 - 1 ) * w.half, v * ROOM.H, 0.14 ) ) } );

}

// A moulding run along a wall from s0 to s1: `profile` is [ off the wall, height ].
function run( name, s0, s1, profile ) {

	const w = WALLS[ name ], n = Math.max( 2, Math.round( Math.abs( s1 - s0 ) / 0.5 ) );
	return merge( profile.slice( 0, - 1 ).map( ( _, k ) => surface( n, 1, ( u, v ) => w.at( s0 + ( s1 - s0 ) * u, profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * v, profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * v ), { face: CENTRE } ) ) );

}

// An upright with a profile [ s, off ] in plan, from y0 to y1 (a pilaster).
function upright( name, c, profile, y0, y1, scale = 1 ) {

	const w = WALLS[ name ];
	return merge( [
		...profile.slice( 0, - 1 ).map( ( _, k ) => surface( 1, Math.max( 1, Math.round( ( y1 - y0 ) / 0.5 ) ), ( u, v ) => w.at( c + ( profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * u ) * scale, y0 + ( y1 - y0 ) * v, ( profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * u ) * scale ), { face: CENTRE } ) ),
		// Its under side and its top (a fan from the wall's line).
		...[ y0, y1 ].map( ( y ) => surface( profile.length - 1, 1, ( u, v ) => { const x = Math.min( profile.length - 1.000001, u * ( profile.length - 1 ) ), k = Math.floor( x ), f = x - k; return w.at( c + ( profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * f ) * scale, y, ( profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * f ) * scale * v ); }, { face: CENTRE } ) ),
	] );

}

// The moulded frame round an opening: a profile [ distance out from the
// opening's edge, off the wall ] swept up one jamb, over the arch and down
// the other. Its first piece goes back into the wall: the reveal.
function frame( name, o, profile, scale = 1 ) {

	const w = WALLS[ name ], J = 14, A = 28, path = [];
	for ( let i = 0; i < J; i ++ ) path.push( [ - o.half, o.sill + ( o.spring - o.sill ) * i / J, - 1, 0 ] );
	for ( let i = 0; i <= A; i ++ ) { const a = Math.PI * ( 1 - i / A ), nx = Math.cos( a ) / o.half, ny = Math.sin( a ) / o.rise, l = Math.hypot( nx, ny ); path.push( [ o.half * Math.cos( a ), o.spring + o.rise * Math.sin( a ), nx / l, ny / l ] ); }
	for ( let i = 1; i <= J; i ++ ) path.push( [ o.half, o.spring - ( o.spring - o.sill ) * i / J, 1, 0 ] );
	const P = path.length - 1;
	const at = ( u, d, off ) => { const x = Math.min( P - 1e-6, u * P ), k = Math.floor( x ), f = x - k, a = path[ k ], b = path[ k + 1 ]; return w.at( o.c + a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * f + ( a[ 2 ] + ( b[ 2 ] - a[ 2 ] ) * f ) * d, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * f + ( a[ 3 ] + ( b[ 3 ] - a[ 3 ] ) * f ) * d, off ); };
	const strips = profile.slice( 0, - 1 ).map( ( _, k ) => surface( P, 1, ( u, v ) => at( u, ( profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * v ) * scale, ( profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * v ) * ( profile[ k ][ 1 ] < 0 || profile[ k + 1 ][ 1 ] < 0 ? 1 : scale ) ), { face: CENTRE } ) );
	// The sill: a ledge with a bevelled front, as wide as the frame.
	if ( o.sill > 0 ) {

		const e = o.half + profile[ profile.length - 1 ][ 0 ] * scale, SILL = [ [ - 0.45, o.sill ], [ 0.2, o.sill ], [ 0.24, o.sill - 0.05 ], [ 0.16, o.sill - 0.2 ], [ 0, o.sill - 0.24 ] ];
		strips.push( ...SILL.slice( 0, - 1 ).map( ( _, k ) => surface( 12, 1, ( u, v ) => w.at( o.c - e + 2 * e * u, SILL[ k ][ 1 ] + ( SILL[ k + 1 ][ 1 ] - SILL[ k ][ 1 ] ) * v, SILL[ k ][ 0 ] + ( SILL[ k + 1 ][ 0 ] - SILL[ k ][ 0 ] ) * v ), { face: CENTRE } ) ) );

	}

	return merge( strips );

}

// What closes an opening behind the wall: a flat sheet (glass, or a blind arch's lining).
export function sheet( name, o, back = 0.4 ) {

	const w = WALLS[ name ], h = o.spring + o.rise - o.sill;
	const g = surface( 8, 16, ( u, v ) => w.at( o.c + ( u * 2 - 1 ) * ( o.half + 0.2 ), o.sill - 0.1 + v * ( h + 0.3 ), - back ), { face: CENTRE } );
	// uv: 0 to 1 over the opening itself.
	const U = g.attributes.uv, P = g.attributes.position, q = new THREE.Vector3();
	for ( let i = 0; i < U.count; i ++ ) { const k = i % 9, l = Math.floor( i / 9 ); U.setXY( i, ( ( k / 8 * 2 - 1 ) * ( o.half + 0.2 ) + o.half ) / ( 2 * o.half ), ( - 0.1 + l / 16 * ( h + 0.3 ) ) / h ); }
	return g;

}

const ARCHIVOLT = [ [ 0, - 0.45 ], [ 0, 0.05 ], [ 0.05, 0.12 ], [ 0.13, 0.12 ], [ 0.17, 0.06 ], [ 0.3, 0.1 ], [ 0.38, 0.04 ], [ 0.42, 0 ] ];
const SKIRT = [ [ 0, 1.34 ], [ 0.1, 1.34 ], [ 0.17, 1.26 ], [ 0.17, 0.2 ], [ 0.34, 0 ] ];
const COVE = [ [ 0, 12.6 ], [ 0.09, 12.64 ], [ 0.12, 12.84 ], [ 0.22, 12.94 ], [ 0.26, 13.5 ], [ 0.1, 13.86 ], [ 0, 14 ] ];
const PILASTER = [ [ - 0.52, 0 ], [ - 0.52, 0.2 ], [ - 0.4, 0.32 ], [ 0.4, 0.32 ], [ 0.52, 0.2 ], [ 0.52, 0 ] ];
const BEAM = [ [ - 0.34, 0 ], [ - 0.34, - 0.26 ], [ - 0.24, - 0.38 ], [ 0.24, - 0.38 ], [ 0.34, - 0.26 ], [ 0.34, 0 ] ];

// A square ring with its corners cut off, at half width h: u from 0 to 1 round it.
const CUT = 0.14;
const square = ( u, h ) => {

	const c = h * CUT, P = [ [ h - c, - h ], [ h, - h + c ], [ h, h - c ], [ h - c, h ], [ - h + c, h ], [ - h, h - c ], [ - h, - h + c ], [ - h + c, - h ] ];
	const x = Math.min( 7.999999, u * 8 ), k = Math.floor( x ), f = x - k, a = P[ k ], b = P[ ( k + 1 ) % 8 ];
	return [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * f, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * f ];

};
// A band between two [ half width, height ] round that square (8 sides, 6 cuts a side).
const band = ( a, b, face ) => surface( 48, 1, ( u, v ) => { const [ x, z ] = square( u, a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * v ); return new THREE.Vector3( x, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * v, z ); }, { face } );

// One flight of the ramp from a to b (Vector3 on its middle line): a deck,
// its under side, and a parapet on the side of the void (`inner`, a level unit vector).
function flight( a, b, inner, both = false, back = 0 ) {

	const n = Math.max( 2, Math.round( a.distanceTo( b ) / 0.8 ) ), T = 0.22, PH = 1.05, PT = 0.14;
	const at = ( u, side, up ) => a.clone().lerp( b, u ).addScaledVector( inner, side ).setY( a.y + ( b.y - a.y ) * u + up );
	const strip = ( s0, y0, s1, y1 ) => surface( n, 1, ( u, v ) => at( u, s0 + ( s1 - s0 ) * v, y0 + ( y1 - y0 ) * v ), { face: CENTRE } );
	const h = RW / 2, parts = [ strip( - h - back, 0, h, 0 ), strip( - h - back, - T, h, - T ), strip( h, - T, h, 0 ), strip( - h - back, - T, - h - back, 0 ) ];
	const parapet = ( s ) => [ strip( s, 0, s, PH ), strip( s - Math.sign( s ) * PT, 0, s - Math.sign( s ) * PT, PH ), strip( s, PH, s - Math.sign( s ) * PT * 0.5, PH + 0.05 ), strip( s - Math.sign( s ) * PT * 0.5, PH + 0.05, s - Math.sign( s ) * PT, PH ) ];
	parts.push( ...parapet( h ) );
	if ( both ) parts.push( ...parapet( - h ) );
	return merge( parts );

}

export function buildGallery() {

	const { X, Z, H, basin } = ROOM, up = { face: new THREE.Vector3( 0, 60, 0 ) };
	// The basin: steps with bevelled nosings down to its floor, as one profile [ k, y ] turned round its outline.
	const profile = [ [ 1, 0 ] ];
	let level = 0;
	for ( const [ k, y ] of STEPS ) { profile.push( [ k - 0.004, level - 0.04 ], [ k - 0.004, y ] ); level = y; if ( k !== STEPS[ STEPS.length - 1 ][ 0 ] ) profile.push( [ STEPS[ STEPS.findIndex( ( s ) => s[ 0 ] === k ) + 1 ][ 0 ], y ] ); }
	const turnedRound = ( a, b, n = 1 ) => surface( 256, n, ( u, v ) => { const k = a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * v, [ x, z ] = rim( u * 2 * Math.PI, k ); return new THREE.Vector3( x, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * v, z ); }, up );
	// Where the ray at angle t from the middle meets the walls.
	const edge = ( t ) => { const [ x, z ] = rim( t ), s = Math.min( X / Math.max( 1e-6, Math.abs( x ) ), Z / Math.max( 1e-6, Math.abs( z ) ) ); return [ x * s, z * s ]; };

	const pilasters = [], capitals = [], frames = [], linings = [], beams = [];
	for ( const side of [ 'west', 'east' ] ) {

		for ( const c of [ - 4, 4 ] ) { pilasters.push( upright( side, c, PILASTER, 1.34, 12.0 ) ); capitals.push( upright( side, c, PILASTER, 12.0, 12.22, 1.12 ), upright( side, c, PILASTER, 12.22, 12.6, 1.32 ) ); }
		for ( const b of BAYS ) frames.push( frame( side, b, ARCHIVOLT ) );

	}

	for ( const b of BAYS ) linings.push( sheet( 'east', b, 0.45 ) );
	frames.push( frame( 'north', APSE, ARCHIVOLT, 1.3 ), frame( 'south', DOOR, ARCHIVOLT, 0.8 ) );
	// The pyramid: steps 1 m high with a bevelled edge, up to the lantern's foot; the lantern's shaft.
	const steps = [], up45 = new THREE.Vector3( 0, - 40, 0 );
	for ( let y = H; y < ROOM.lantern - 0.01; y += 1 ) { const h0 = halfAt( y ), h1 = halfAt( y + 1 ); steps.push( band( [ h0, y ], [ h1 + 0.07, y ], up45 ), band( [ h1 + 0.07, y ], [ h1, y + 0.07 ], up45 ), band( [ h1, y + 0.07 ], [ h1, y + 1 ], up45 ) ); }
	const top = halfAt( ROOM.lantern );
	steps.push( band( [ top, ROOM.lantern ], [ top, ROOM.cap ], up45 ) );
	// The frame the sculpture hangs from: a basalt ring against the faces, and two crossed beams.
	const fh = halfAt( ROOM.frame ), fy = ROOM.frame, ring = [ band( [ fh, fy ], [ fh - 1.3, fy ], up45 ), band( [ fh - 1.3, fy ], [ fh - 1.4, fy + 0.1 ], up45 ), band( [ fh - 1.4, fy + 0.1 ], [ fh - 1.4, fy + 0.7 ], up45 ), band( [ fh - 1.4, fy + 0.7 ], [ fh, fy + 0.7 ], new THREE.Vector3( 0, 90, 0 ) ) ];
	const under = ( a, b ) => merge( BEAM.slice( 0, - 1 ).map( ( _, k ) => surface( Math.round( a.distanceTo( b ) / 0.6 ), 1, ( u, v ) => { const p = a.clone().lerp( b, u ), side = new THREE.Vector3( b.z - a.z, 0, a.x - b.x ).normalize(); return p.addScaledVector( side, BEAM[ k ][ 0 ] + ( BEAM[ k + 1 ][ 0 ] - BEAM[ k ][ 0 ] ) * v ).setY( fy + 0.62 + BEAM[ k ][ 1 ] + ( BEAM[ k + 1 ][ 1 ] - BEAM[ k ][ 1 ] ) * v ); }, { face: CENTRE } ) ) );
	beams.push( under( new THREE.Vector3( - fh, 0, 0 ), new THREE.Vector3( fh, 0, 0 ) ), under( new THREE.Vector3( 0, 0, - fh ), new THREE.Vector3( 0, 0, fh ) ) );
	// The ramp: each flight's parapet is on the side of the void; a landing at each turn.
	const R = RAMP.map( ( p ) => new THREE.Vector3( ...p ) ), flights = [];
	for ( let k = 0; k < R.length - 1; k ++ ) {

		const a = R[ k ], b = R[ k + 1 ], mid = a.clone().lerp( b, 0.5 ), inner = new THREE.Vector3( - mid.x, 0, - mid.z );
		// Along a wall or a face the void is towards the hall's axis, across the flight.
		const along = new THREE.Vector3( b.x - a.x, 0, b.z - a.z ).normalize(); inner.addScaledVector( along, - inner.dot( along ) ).normalize();
		const back = a.y >= H - 0.01 && b.y > a.y ? ROOM.X * HEAD / ( ROOM.apex - H ) + 0.1 : 0; // the deck's reach back to the face
		flights.push( flight( a, b, inner, false, back ) );
		// A square landing under each turn.
		flights.push( flight( b.clone().addScaledVector( along, - RW / 2 ), b.clone().addScaledVector( along, RW / 2 + ( back ? 0.9 : 0 ) ), inner, false, back ) );

	}

	// A round column in each corner, on a basalt drum.
	const round = ( c, r, y0, y1 ) => surface( 28, Math.max( 1, Math.round( ( y1 - y0 ) / 0.5 ) ), ( u, v ) => new THREE.Vector3( c[ 0 ] + r * Math.cos( u * 2 * Math.PI ), y0 + ( y1 - y0 ) * v, c[ 1 ] + r * Math.sin( u * 2 * Math.PI ) ), { face: new THREE.Vector3( c[ 0 ], ( y0 + y1 ) / 2, c[ 1 ] ), away: true } );
	const corners = [ [ - X, - Z ], [ X, - Z ], [ X, Z ], [ - X, Z ] ];
	const skirt = ( name, s0, s1 ) => run( name, s0, s1, SKIRT );
	// The corridor to the baths: low and dark.
	const C = { half: 1.75, h: 4.7, from: Z + 0.45, to: Z + 10 }, mid = new THREE.Vector3( 0, 2.3, Z + 5 ), cf = { face: mid };
	const corridor = merge( [
		surface( 6, 18, ( u, v ) => new THREE.Vector3( ( u * 2 - 1 ) * C.half, 0, C.from + ( C.to - C.from ) * v ), cf ),
		surface( 6, 18, ( u, v ) => new THREE.Vector3( ( u * 2 - 1 ) * C.half, C.h, C.from + ( C.to - C.from ) * v ), cf ),
		...[ - 1, 1 ].map( ( s ) => surface( 18, 8, ( u, v ) => new THREE.Vector3( s * C.half, C.h * v, C.from + ( C.to - C.from ) * u ), cf ) ),
		surface( 6, 8, ( u, v ) => new THREE.Vector3( ( u * 2 - 1 ) * C.half, C.h * v, C.to ), cf ),
	] );

	const parts = {
		floor: surface( 256, 10, ( u, v ) => { const t = u * 2 * Math.PI, [ x, z ] = rim( t ), [ ex, ez ] = edge( t ); return new THREE.Vector3( x + ( ex - x ) * v, 0, z + ( ez - z ) * v ); }, up ),
		steps: merge( profile.slice( 0, - 1 ).map( ( a, k ) => turnedRound( a, profile[ k + 1 ] ) ) ),
		basin: turnedRound( [ STEPS[ STEPS.length - 1 ][ 0 ] - 0.004, - basin.depth ], [ 0, - basin.depth ], 14 ),
		walls: merge( [ wall( 'west', BAYS ), wall( 'east', BAYS ), wall( 'north', [ APSE ], 0.3 ), wall( 'south', [ DOOR ], 0.3 ) ] ),
		pyramid: merge( steps ), hanger: merge( ring ), ramp: merge( flights ),
		skirting: merge( [ skirt( 'west', - Z, Z ), skirt( 'east', - Z, Z ), skirt( 'north', - X, X ), skirt( 'south', - X, - DOOR.half - 0.34 ), skirt( 'south', DOOR.half + 0.34, X ) ] ),
		cove: merge( [ 'west', 'east', 'north', 'south' ].map( ( n ) => run( n, - WALLS[ n ].half, WALLS[ n ].half, COVE ) ) ),
		pilasters: merge( pilasters ), capitals: merge( capitals ), frames: merge( frames ), linings: merge( linings ), beams: merge( beams ),
		columns: merge( corners.map( ( c ) => round( c, 0.85, 1.34, H + 0.2 ) ) ),
		drums: merge( corners.flatMap( ( c ) => [ round( c, 1.08, 0, 1.2 ), surface( 28, 1, ( u, v ) => new THREE.Vector3( c[ 0 ] + ( 1.08 - 0.23 * v ) * Math.cos( u * 2 * Math.PI ), 1.2 + 0.14 * v, c[ 1 ] + ( 1.08 - 0.23 * v ) * Math.sin( u * 2 * Math.PI ) ), { face: new THREE.Vector3( c[ 0 ], 30, c[ 1 ] ) } ) ] ) ),
		corridor,
	};
	// Not baked: the water, a disc over the basin up to the third step.
	const water = surface( 128, 6, ( u, v ) => { const [ x, z ] = rim( u * 2 * Math.PI, 0.93 * v ); return new THREE.Vector3( x, basin.water, z ); }, up );
	const cap = surface( 4, 4, ( u, v ) => new THREE.Vector3( ( u * 2 - 1 ) * top, ROOM.cap, ( v * 2 - 1 ) * top ), { face: CENTRE } );
	return { parts, water, glass: { bays: BAYS.map( ( b ) => sheet( 'west', b, 0.4 ) ), apse: sheet( 'north', APSE, 0.4 ), cap } };

}
