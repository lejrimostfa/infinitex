// The gallery of the cascade: the temple's second room, by code.
// A square hall of coloured marbles under a stepped pyramid of sandstone
// (the matters are chosen by the page, gallery.js).
//
// Axes: y up. x across: the stained glass wall is on -x (west). z along:
// the door on +z (south), the great window on -z (north).
//
//   hall      26 m square, walls 14 m high
//   pyramid   cut off at 36 m: four faces of marble steps, each 1 m high,
//             from the walls' top to a flat top 15 m wide. They lead the
//             eye to the sculpture and give its scale. The top is a slab
//             of basalt, the sculpture's base, with a slot of glass all
//             round it: daylight runs down the faces and the sculpture's flanks.
//   basin     the middle of the floor is sunk 0.6 m in four steps and holds
//             18 cm of water: a mirror. Its outline is a rounded square.
//   west      three arched windows of stained glass, 5 m by 10 m
//   east      three blind arches, and the ramp's three first flights
//   north     one great arched window, 7 m by 10.5 m
//   south     the door, and a low dark corridor to the baths
//   ramp      a walkway 1.7 m wide. Three flights up the east wall, the
//             middle one in a lane of its own beside the two others (so
//             there is headroom at the landings), then a square spiral up
//             the pyramid's faces to a belvedere 30 m up, level with the
//             sculpture's shoulder. A moulded deck on scrolled brackets
//             and slender columns, a balustrade of turned balusters under
//             a basalt handrail, an octagonal post with a gilded finial at
//             every turn.
//
// No bare right angle: a basalt skirting with a splayed foot where wall
// meets floor, a cove where wall meets pyramid, a round column in each
// corner, chamfered pilasters, a moulded frame round every opening, a bevel
// on every step, the pyramid's corners cut off.
//
// Event bus: none. buildGallery() returns geometries by matter; the page lights them.

import * as THREE from 'three/webgpu';
import { merge, surface } from '../thermes/building.js';

export const ROOM = { X: 13, Z: 13, H: 14, basin: { a: 9, b: 9, depth: 0.6, water: - 0.42 }, apex: 66, top: 36, slab: 6.6 };
// Half the pyramid's width at height y.
export const halfAt = ( y ) => ROOM.X * ( ROOM.apex - y ) / ( ROOM.apex - ROOM.H );
// The ramp's middle line: [ x, y, z ] from its foot to the belvedere.
// On the pyramid the steps overhang: the walkway stands clear of the face at head height, and its deck runs back to the face.
const RW = 1.7, HEAD = 2.3, hug = ( y ) => halfAt( y + HEAD ) - RW / 2 - 0.05, E = ROOM.X - RW / 2 - 0.25;
const LANE = E - RW - 0.1, Y1 = 4.67, Y2 = 9.33, TURN = 10.5 + RW / 2, H14 = hug( 14 ), H18 = hug( 18 ), H22 = hug( 22 ), H26 = hug( 26 ), H30 = hug( 30 );
// The walker's line up it: [ x, y, z ] from its foot to the belvedere.
export const RAMP = [ [ E, 0, 10.5 ], [ E, Y1, - 10.5 ], [ E, Y1, - TURN ], [ LANE, Y1, - TURN ], [ LANE, Y1, - 10.5 ], [ LANE, Y2, 10.5 ], [ LANE, Y2, TURN ], [ E, Y2, TURN ], [ E, Y2, 10.5 ], [ E, ROOM.H, - 10.5 ], [ E, ROOM.H, - H14 ], [ - H18, 18, - H18 ], [ - H22, 22, H22 ], [ H26, 26, H26 ], [ H30, 30, - H30 ] ];
// What stands on the floor under it: the columns' feet, [ x, z ].
export const RAMP_POSTS = [];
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

// A wall with its openings left out, cut in squares of `cell`, from height y0 to y1.
function wall( name, openings, cell = 0.25, y0 = 0, y1 = ROOM.H ) {

	const w = WALLS[ name ], h = y1 - y0;
	return surface( Math.round( 2 * w.half / cell ), Math.max( 1, Math.round( h / cell ) ), ( u, v ) => w.at( ( u * 2 - 1 ) * w.half, y0 + v * h, 0 ), { face: CENTRE, keep: ( u, v ) => ! openings.some( ( o ) => inside( o, ( u * 2 - 1 ) * w.half, y0 + v * h, 0.14 ) ) } );

}

// The frieze: the band of wall level with the capitals, under the cove. A part of its own,
// so it can take a matter of its own. Its uv runs in metres, v from 3.0: that is where the
// baths' mosaic (thermes/mosaic.js) has its twisted band and its gold line.
const FRIEZE = [ 12.0, 12.6 ];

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
export const CUT = 0.14; // of h, on each side of a corner
const square = ( u, h ) => {

	const c = h * CUT, P = [ [ h - c, - h ], [ h, - h + c ], [ h, h - c ], [ h - c, h ], [ - h + c, h ], [ - h, h - c ], [ - h, - h + c ], [ - h + c, - h ] ];
	const x = Math.min( 7.999999, u * 8 ), k = Math.floor( x ), f = x - k, a = P[ k ], b = P[ ( k + 1 ) % 8 ];
	return [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * f, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * f ];

};
// A band between two [ half width, height ] round that square (8 sides, 6 cuts a side).
const band = ( a, b, face ) => surface( 48, 1, ( u, v ) => { const [ x, z ] = square( u, a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * v ); return new THREE.Vector3( x, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * v, z ); }, { face } );

// A turned piece on a vertical axis through c: profile [ radius, height ], `sides` round.
const lathe = ( c, profile, sides = 12 ) => merge( profile.slice( 0, - 1 ).map( ( a, k ) => surface( sides, 1, ( u, v ) => { const r = a[ 0 ] + ( profile[ k + 1 ][ 0 ] - a[ 0 ] ) * v, t = u * 2 * Math.PI; return new THREE.Vector3( c.x + r * Math.cos( t ), c.y + a[ 1 ] + ( profile[ k + 1 ][ 1 ] - a[ 1 ] ) * v, c.z + r * Math.sin( t ) ); }, { face: new THREE.Vector3( c.x, c.y + 0.5, c.z ), away: true } ) ) );
const moved = ( g, p ) => g.clone().translate( p.x, p.y, p.z );
const BALUSTER = lathe( new THREE.Vector3(), [ [ 0.07, 0 ], [ 0.07, 0.04 ], [ 0.045, 0.08 ], [ 0.082, 0.2 ], [ 0.088, 0.28 ], [ 0.05, 0.45 ], [ 0.038, 0.57 ], [ 0.055, 0.65 ], [ 0.04, 0.69 ], [ 0.065, 0.73 ], [ 0.065, 0.77 ] ], 10 );
const POST = lathe( new THREE.Vector3(), [ [ 0.2, 0 ], [ 0.2, 0.12 ], [ 0.16, 0.18 ], [ 0.16, 1.02 ], [ 0.2, 1.08 ], [ 0.2, 1.18 ], [ 0.13, 1.24 ], [ 0.07, 1.27 ] ], 8 );
const FINIAL = lathe( new THREE.Vector3(), [ [ 0.05, 1.27 ], [ 0.11, 1.33 ], [ 0.135, 1.42 ], [ 0.11, 1.5 ], [ 0.04, 1.56 ], [ 0.02, 1.62 ], [ 0, 1.64 ] ], 12 );

// The ramp's pieces. A run goes from a to b (Vector3 at deck level on its middle line);
// `n` is the level unit vector towards the void; widths are measured along it.
// Each strip faces out of the profile (closed from its last point to its first).
// Facing the room's centre instead turned every deck above 7 m upside down: black treads.
function strips( a, b, n, profile, cells = 0.8 ) {

	const m = Math.max( 1, Math.round( a.distanceTo( b ) / cells ) );
	let area = 0;
	profile.forEach( ( q, k ) => { const r = profile[ ( k + 1 ) % profile.length ]; area += q[ 0 ] * r[ 1 ] - r[ 0 ] * q[ 1 ]; } );
	const turn = area > 0 ? 1 : - 1;
	return profile.slice( 0, - 1 ).map( ( q, k ) => {

		const r = profile[ k + 1 ], out = [ ( r[ 1 ] - q[ 1 ] ) * turn, ( q[ 0 ] - r[ 0 ] ) * turn ];
		const face = a.clone().lerp( b, 0.5 ).addScaledVector( n, ( q[ 0 ] + r[ 0 ] ) / 2 + out[ 0 ] * 1e3 ).setY( ( a.y + b.y ) / 2 + ( q[ 1 ] + r[ 1 ] ) / 2 + out[ 1 ] * 1e3 );
		return surface( m, 1, ( u, v ) => a.clone().lerp( b, u ).addScaledVector( n, q[ 0 ] + ( r[ 0 ] - q[ 0 ] ) * v ).setY( a.y + ( b.y - a.y ) * u + q[ 1 ] + ( r[ 1 ] - q[ 1 ] ) * v ), { face } );

	} );

}

// A deck from side s0 (the wall's) to s1 (the void's): a moulded edge on the void.
const deck = ( a, b, n, s0, s1 ) => strips( a, b, n, [ [ s0, - 0.22 ], [ s0, 0 ], [ s1 + 0.05, 0 ], [ s1 + 0.07, - 0.04 ], [ s1 + 0.05, - 0.1 ], [ s1, - 0.16 ], [ s1 - 0.03, - 0.22 ], [ s0, - 0.22 ] ] );
// A balustrade along a line at deck level: a base rail, turned balusters, a handrail. Returns { stone, rail }.
function balustrade( a, b ) {

	const t = new THREE.Vector3( b.x - a.x, 0, b.z - a.z ).normalize(), n = new THREE.Vector3( t.z, 0, - t.x ), count = Math.max( 1, Math.round( a.distanceTo( b ) / 0.3 ) );
	const stone = strips( a, b, n, [ [ - 0.1, 0 ], [ - 0.1, 0.1 ], [ - 0.07, 0.13 ], [ 0.07, 0.13 ], [ 0.1, 0.1 ], [ 0.1, 0 ] ] );
	for ( let i = 0; i < count; i ++ ) stone.push( moved( BALUSTER, a.clone().lerp( b, ( i + 0.5 ) / count ).setY( a.y + ( b.y - a.y ) * ( i + 0.5 ) / count + 0.13 ) ) );
	return { stone, rail: strips( a, b, n, [ [ - 0.1, 0.9 ], [ - 0.13, 0.95 ], [ - 0.1, 1.02 ], [ 0, 1.06 ], [ 0.1, 1.02 ], [ 0.13, 0.95 ], [ 0.1, 0.9 ], [ - 0.1, 0.9 ] ] ) };

}

// A scrolled bracket under the deck at p (deck level), from the wall's side s0 to the void's s1.
function bracket( p, t, n, s0, s1 ) {

	const curve = ( u ) => { const s = s0 + ( s1 - 0.12 - s0 ) * u; return [ s, - 0.22 - ( 0.95 * Math.pow( 1 - u, 1.7 ) + 0.1 ) * ( 0.85 + 0.15 * Math.cos( u * Math.PI * 2 ) ) ]; };
	const at = ( s, y, w ) => p.clone().addScaledVector( n, s ).addScaledVector( t, w ).setY( p.y + y ), W = 0.14;
	// The two cheeks face out along t, the scroll's edge faces down.
	return [ - W, W ].map( ( w ) => surface( 10, 1, ( u, v ) => { const c = curve( u ); return at( c[ 0 ], - 0.22 + ( c[ 1 ] + 0.22 ) * v, w ); }, { face: at( ( s0 + s1 ) / 2, - 0.5, w * 1e4 ) } ) ).concat( surface( 10, 1, ( u, v ) => { const c = curve( u ); return at( c[ 0 ], c[ 1 ], ( v * 2 - 1 ) * W ); }, { face: at( s0 + 1e3, - 1e3, 0 ) } ) );

}

export function buildGallery( { openCorridor = false } = {} ) {

	const { X, Z, H, basin } = ROOM, up = { face: new THREE.Vector3( 0, 60, 0 ) };
	// The basin: steps with bevelled nosings down to its floor, as one profile [ k, y ] turned round its outline.
	const profile = [ [ 1, 0 ] ];
	let level = 0;
	for ( const [ k, y ] of STEPS ) { profile.push( [ k - 0.004, level - 0.04 ], [ k - 0.004, y ] ); level = y; if ( k !== STEPS[ STEPS.length - 1 ][ 0 ] ) profile.push( [ STEPS[ STEPS.findIndex( ( s ) => s[ 0 ] === k ) + 1 ][ 0 ], y ] ); }
	const turnedRound = ( a, b, n = 1 ) => surface( 256, n, ( u, v ) => { const k = a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * v, [ x, z ] = rim( u * 2 * Math.PI, k ); return new THREE.Vector3( x, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * v, z ); }, up );
	// Where the ray at angle t from the middle meets the walls.
	const edge = ( t ) => { const [ x, z ] = rim( t ), s = Math.min( X / Math.max( 1e-6, Math.abs( x ) ), Z / Math.max( 1e-6, Math.abs( z ) ) ); return [ x * s, z * s ]; };

	const WALLED = [ [ 'west', BAYS, 0.25 ], [ 'east', BAYS, 0.25 ], [ 'north', [ APSE ], 0.3 ], [ 'south', [ DOOR ], 0.3 ] ];
	const pilasters = [], capitals = [], frames = [], linings = [], beams = [];
	for ( const side of [ 'west', 'east' ] ) {

		for ( const c of [ - 4, 4 ] ) { pilasters.push( upright( side, c, PILASTER, 1.34, 12.0 ) ); capitals.push( upright( side, c, PILASTER, 12.0, 12.22, 1.12 ), upright( side, c, PILASTER, 12.22, 12.6, 1.32 ) ); }
		for ( const b of BAYS ) frames.push( frame( side, b, ARCHIVOLT ) );

	}

	for ( const b of BAYS ) linings.push( sheet( 'east', b, 0.45 ) );
	frames.push( frame( 'north', APSE, ARCHIVOLT, 1.3 ), frame( 'south', DOOR, ARCHIVOLT, 0.8 ) );
	// The pyramid: steps 1 m high with a bevelled edge, up to the lantern's foot; the lantern's shaft.
	const steps = [], up45 = new THREE.Vector3( 0, - 40, 0 );
	for ( let y = H; y < ROOM.top - 0.01; y += 1 ) { const h0 = halfAt( y ), h1 = halfAt( y + 1 ); steps.push( band( [ h0, y ], [ h1 + 0.07, y ], up45 ), band( [ h1 + 0.07, y ], [ h1, y + 0.07 ], up45 ), band( [ h1, y + 0.07 ], [ h1, y + 1 ], up45 ) ); }
	// The flat top: a basalt slab with a bevelled rim, a hand lower than the glass slot round it.
	const th = halfAt( ROOM.top ), ty = ROOM.top, sl = ROOM.slab;
	const ring = [ band( [ sl, ty - 0.35 ], [ 0.01, ty - 0.35 ], up45 ), band( [ sl, ty - 0.35 ], [ sl + 0.12, ty - 0.2 ], up45 ), band( [ sl + 0.12, ty - 0.2 ], [ sl + 0.12, ty + 0.05 ], up45 ) ];

	// The ramp (see RAMP for its line).
	const V = ( x, y, z ) => new THREE.Vector3( x, y, z ), h = RW / 2, stone = [], rail = [], finials = [], WEST = V( - 1, 0, 0 ), WALL = - h - 0.25;
	const guard = ( a, b ) => { const g = balustrade( a, b ); stone.push( ...g.stone ); rail.push( ...g.rail ); };
	const post = ( p ) => { stone.push( moved( POST, p ) ); finials.push( moved( FINIAL, p ) ); };
	const column = ( x, z, top ) => { stone.push( lathe( V( x, 0, z ), [ [ 0.3, 0 ], [ 0.3, 0.12 ], [ 0.2, 0.3 ], [ 0.17, 0.42 ], [ 0.15, top - 0.62 ], [ 0.2, top - 0.5 ], [ 0.3, top - 0.3 ], [ 0.3, top - 0.22 ] ], 14 ) ); RAMP_POSTS.push( [ x, z ] ); };
	const brackets = ( a, b, n, s0, s1, every = 2.6, from = 1.5 ) => { const t = b.clone().sub( a ), l = Math.hypot( t.x, t.z ), m = Math.max( 1, Math.round( l / every ) ); t.setY( 0 ).normalize(); for ( let i = 0; i < m; i ++ ) { const p = a.clone().lerp( b, ( i + 0.5 ) / m ); if ( p.y > from ) stone.push( ...bracket( p, t, n, s0, s1 ) ); } };
	// The east wall: two flights against the wall, one over the other, and between them a flight in the next lane.
	const f1a = V( E, 0, 10.5 ), f1b = V( E, Y1, - 10.5 ), f2a = V( LANE, Y1, - 10.5 ), f2b = V( LANE, Y2, 10.5 ), f3a = V( E, Y2, 10.5 ), f3b = V( E, H, - 10.5 );
	stone.push( ...deck( f1a, f1b, WEST, WALL, h ), ...deck( f2a, f2b, WEST, - h, h ), ...deck( f3a, f3b, WEST, WALL, h ) );
	guard( f1a.clone().addScaledVector( WEST, h - 0.11 ), f1b.clone().addScaledVector( WEST, h - 0.11 ) );
	guard( f2a.clone().addScaledVector( WEST, h - 0.11 ), f2b.clone().addScaledVector( WEST, h - 0.11 ) );
	guard( f2a.clone().addScaledVector( WEST, - h + 0.11 ), f2b.clone().addScaledVector( WEST, - h + 0.11 ) );
	guard( f3a.clone().addScaledVector( WEST, h - 0.11 ), f3b.clone().addScaledVector( WEST, h - 0.11 ) );
	brackets( f1a, f1b, WEST, WALL, h ); brackets( f3a, f3b, WEST, WALL, h );
	for ( const u of [ 0.12, 0.34, 0.56, 0.78, 0.97 ] ) { const p = f2a.clone().lerp( f2b, u ); column( p.x, p.z, p.y ); }
	// The two landings across both lanes, a balustrade on their open sides.
	const lanes = ( E + LANE ) / 2, half = ( E - LANE ) / 2 + h;
	for ( const [ y, z, d ] of [ [ Y1, - 10.5, - 1 ], [ Y2, 10.5, 1 ] ] ) {

		stone.push( ...deck( V( lanes, y, z ), V( lanes, y, z + d * RW ), WEST, - half - 0.25, half ) );
		guard( V( lanes - half + 0.11, y, z ), V( lanes - half + 0.11, y, z + d * ( RW - 0.11 ) ) );
		guard( V( lanes - half + 0.11, y, z + d * ( RW - 0.11 ) ), V( E + h, y, z + d * ( RW - 0.11 ) ) );
		post( V( lanes - half + 0.11, y, z + d * ( RW - 0.11 ) ) ); post( V( lanes - half + 0.11, y, z ) );
		// Between the lanes the two flights' rails run 0.32 m apart and meet the landing together: one wide post takes both ends.
		const p = V( E - h - 0.05, y, z );
		stone.push( POST.clone().scale( 1.5, 1, 1 ).translate( p.x, p.y, p.z ) ); finials.push( moved( FINIAL, p ) );
		column( lanes - half + 0.3, z + d * ( RW - 0.3 ), y ); column( lanes - half + 0.3, z + d * 0.2, y );

	}

	post( f1a.clone().addScaledVector( WEST, h - 0.11 ) );
	// The landing at the walls' top, then the square spiral: each flight hugs a face of the pyramid, its deck run back to the face.
	const back = ROOM.X * HEAD / ( ROOM.apex - H ) + 0.12, l3 = V( E, H, - H14 - h );
	stone.push( ...deck( f3b, l3, WEST, WALL, h ) );
	guard( f3b.clone().addScaledVector( WEST, h - 0.11 ), V( E - h + 0.11, H, - H14 + h - 0.11 ) );
	post( V( E - h + 0.11, H, - H14 + h - 0.11 ) );
	const turns = [ V( E, H, - H14 ), V( - H18, 18, - H18 ), V( - H22, 22, H22 ), V( H26, 26, H26 ), V( H30, 30, - H30 ) ];
	for ( let k = 0; k < turns.length - 1; k ++ ) {

		const a = turns[ k ], b = turns[ k + 1 ], t = V( b.x - a.x, 0, b.z - a.z ).normalize(), mid = a.clone().lerp( b, 0.5 ), n = V( - mid.x, 0, - mid.z );
		n.addScaledVector( t, - n.dot( t ) ).normalize();
		const last = k === turns.length - 2, end = b.clone().addScaledVector( t, last ? h + 1.4 : h );
		stone.push( ...deck( a.clone().addScaledVector( t, k ? - h : h ), end, n, - h - back, h ) );
		const g0 = a.clone().addScaledVector( t, h - 0.11 ).addScaledVector( n, h - 0.11 ), g1 = ( last ? end.clone().addScaledVector( t, - 0.11 ) : b.clone().addScaledVector( t, - h + 0.11 ) ).addScaledVector( n, h - 0.11 );
		g0.y = a.y + ( b.y - a.y ) * ( h - 0.11 ) / a.distanceTo( b ); g1.y = last ? b.y : b.y - ( b.y - a.y ) * ( h - 0.11 ) / a.distanceTo( b );
		guard( g0, g1 ); post( g1 );
		brackets( a, b, n, - h - back, h, 3 );
		// The belvedere: a balustrade across its end too.
		if ( last ) { const e0 = g1.clone().addScaledVector( n, - 2 * h + 0.22 - back ); guard( g1, e0 ); post( e0 ); }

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
		...( openCorridor ? [] : [ surface( 6, 8, ( u, v ) => new THREE.Vector3( ( u * 2 - 1 ) * C.half, C.h * v, C.to ), cf ) ] ), // open: the temple's corridor goes on from there
	] );

	const parts = {
		floor: surface( 256, 10, ( u, v ) => { const t = u * 2 * Math.PI, [ x, z ] = rim( t ), [ ex, ez ] = edge( t ); return new THREE.Vector3( x + ( ex - x ) * v, 0, z + ( ez - z ) * v ); }, up ),
		steps: merge( profile.slice( 0, - 1 ).map( ( a, k ) => turnedRound( a, profile[ k + 1 ] ) ) ),
		basin: turnedRound( [ STEPS[ STEPS.length - 1 ][ 0 ] - 0.004, - basin.depth ], [ 0, - basin.depth ], 14 ),
		walls: merge( WALLED.flatMap( ( [ n, o, cell ] ) => [ wall( n, o, cell, 0, FRIEZE[ 0 ] ), wall( n, o, cell, FRIEZE[ 1 ], H ) ] ) ),
		frieze: merge( WALLED.map( ( [ n, o, cell ] ) => { const g = wall( n, o, cell, ...FRIEZE ), U = g.attributes.uv; for ( let i = 0; i < U.count; i ++ ) U.setY( i, U.getY( i ) + 3.0 ); return g; } ) ),
		pyramid: merge( steps ), hanger: merge( ring ), ramp: merge( stone ), handrail: merge( rail ), finials: merge( finials ),
		skirting: merge( [ skirt( 'west', - Z, Z ), skirt( 'east', - Z, Z ), skirt( 'north', - X, X ), skirt( 'south', - X, - DOOR.half - 0.34 ), skirt( 'south', DOOR.half + 0.34, X ) ] ),
		cove: merge( [ 'west', 'east', 'north', 'south' ].map( ( n ) => run( n, - WALLS[ n ].half, WALLS[ n ].half, COVE ) ) ),
		pilasters: merge( pilasters ), capitals: merge( capitals ), frames: merge( frames ), linings: merge( linings ), beams: merge( beams ),
		columns: merge( corners.map( ( c ) => round( c, 0.85, 1.34, H + 0.2 ) ) ),
		drums: merge( corners.flatMap( ( c ) => [ round( c, 1.08, 0, 1.2 ), surface( 28, 1, ( u, v ) => new THREE.Vector3( c[ 0 ] + ( 1.08 - 0.23 * v ) * Math.cos( u * 2 * Math.PI ), 1.2 + 0.14 * v, c[ 1 ] + ( 1.08 - 0.23 * v ) * Math.sin( u * 2 * Math.PI ) ), { face: new THREE.Vector3( c[ 0 ], 30, c[ 1 ] ) } ) ] ) ),
		corridor,
	};
	// Not baked: the water, a disc over the basin up to the third step.
	const water = surface( 128, 6, ( u, v ) => { const [ x, z ] = rim( u * 2 * Math.PI, 0.93 * v ); return new THREE.Vector3( x, basin.water, z ); }, up );
	const cap = band( [ th, ty + 0.02 ], [ sl + 0.1, ty + 0.02 ], up45 ); // the glass slot round the top
	return { parts, water, glass: { bays: BAYS.map( ( b ) => sheet( 'west', b, 0.4 ) ), apse: sheet( 'north', APSE, 0.4 ), cap } };

}
