// The baths (docs/thermes.md): the building, by code. Every surface faces
// the inside and is cut finely enough to hold baked light.
// A hall of the Pantheon's size, after the concept (assets: thermes_concept_01).
//
// Axes: y up, the door on +z (south), the aquarium window on -z (north).
// An angle `a` runs round the hall from the door: a point of the wall is
// ( R sin a, y, R cos a ).
//
//   hall      round, 22 m in radius. Two storeys under the dome:
//             0 - 14 m   the ground storey: a mosaic dado, four deep niches
//                        and the door, between tall engaged columns
//             14 - 22 m  the gallery: a walkway behind a balustrade and a
//                        row of small columns
//   dome      a hemisphere from 22 m to 44 m, an open oculus at the crown,
//             sixteen rose windows near its foot
//   window    a curved pane in the wall, 168 degrees wide (64 m) and 20 m
//             high: the aquarium. It takes the north half of the hall, from
//             the floor's sill to the cornice under the dome. The colonnade
//             and the gallery stop at a pier on each side of it.
//   pool      9 m in radius, 1.2 m deep, a fountain at its centre
//
// Event bus: none. buildBaths() returns meshes; the page lights them.

import * as THREE from 'three/webgpu';
import { buildFountain, WATER } from './fountain.js';
import { roundedSlab } from '../../src/tools/unfoldCoords.js';

export const HALL = { R: 22, ground: 14, wall: 22, crown: 44, pool: 9, poolDepth: 1.2, columns: 20.6, columnR: 0.8, columnH: 12.4, oculus: 3 };
const DEG = Math.PI / 180;
const inAngle = ( a, from, to ) => { const d = ( ( a - from ) % ( 2 * Math.PI ) + 2 * Math.PI ) % ( 2 * Math.PI ); return d < ( ( to - from ) % ( 2 * Math.PI ) + 2 * Math.PI ) % ( 2 * Math.PI ); };
// Openings of the wall, on the wall's grid (2 degrees, 0.5 m).
export const WINDOW = { from: 96 * DEG, to: 264 * DEG, sill: 1.0, head: 21 };
export const DADO = 4;
// The door, then four alcoves. The bays at 52 degrees are plain wall: a giant painting hangs there (thermes/paintings.js).
export const NICHES = [
	{ name: 'vestibule', at: 0, half: 4 * DEG, height: 6, depth: 9 },
	...[ 26, 78, - 26, - 78 ].map( ( d ) => ( { name: 'alcove' + d, at: d * DEG, half: 6 * DEG, height: 8.5, depth: 2.8 } ) ),
];
// A column at the edge of each bay, but none in front of the window.
export const COLUMNS = [ 13, 39, 65, - 13, - 39, - 65 ].map( ( d ) => d * DEG );
// The colonnade and the gallery run from one pier to the other, round the south.
export const PIERS = [ WINDOW.from - 2.5 * DEG, WINDOW.to + 2.5 * DEG ];
const SOUTH = ( a ) => ! inAngle( a, PIERS[ 0 ], PIERS[ 1 ] );
// Alcoves with a statue, alcoves with a bench; urns flank the benches.
export const STATUE_BAYS = { nereid: [ 26, - 26 ], dolphins: [ 78, - 78 ] };
const BENCH_BAYS = [];
// Urns flank the two giant paintings.
export const URNS = [ 44, 60, - 44, - 60 ].map( ( d ) => d * DEG );

export const onWall = ( a, y, r = HALL.R ) => new THREE.Vector3( r * Math.sin( a ), y, r * Math.cos( a ) );

// A grid of nu x nv quads over f( u, v ) -> Vector3, u and v from 0 to 1.
// `keep( u, v )` (the quad's middle) leaves holes. The normals come from
// the surface's slopes and are turned towards `face` (or away from it).
// uv is in metres along u and v, measured on the middle lines.
export function surface( nu, nv, f, { keep = null, face = new THREE.Vector3( 0, 5, 0 ), away = false } = {} ) {

	const pos = [], nrm = [], uvs = [], index = [];
	const e = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
	const lu = f( 0, 0.5 ).distanceTo( f( 1, 0.5 ) ) || 1, lv = f( 0.5, 0 ).distanceTo( f( 0.5, 1 ) ) || 1;
	let lenU = 0, prev = f( 0, 0.5 );
	for ( let i = 1; i <= 32; i ++ ) { const p = f( i / 32, 0.5 ); lenU += p.distanceTo( prev ); prev = p; }
	for ( let j = 0; j <= nv; j ++ ) for ( let i = 0; i <= nu; i ++ ) {

		const u = i / nu, v = j / nv, p = f( u, v );
		a.copy( f( Math.min( 1, u + e ), v ) ).sub( f( Math.max( 0, u - e ), v ) );
		b.copy( f( u, Math.min( 1, v + e ) ) ).sub( f( u, Math.max( 0, v - e ) ) );
		n.crossVectors( a, b );
		// Where the surface closes to a point (a disc's centre) it has no slope:
		// the normal there looks at `face`. A zero normal gave a black pool: the
		// occlusion pass read it as fully hidden.
		if ( n.lengthSq() < 1e-14 ) n.copy( face ).sub( p ).multiplyScalar( away ? - 1 : 1 );
		n.normalize();
		const towards = a.copy( face ).sub( p ).dot( n ) * ( away ? - 1 : 1 );
		if ( towards < 0 ) n.negate();
		pos.push( p.x, p.y, p.z ); nrm.push( n.x, n.y, n.z ); uvs.push( u * Math.max( lenU, lu ), v * lv );

	}

	const P = ( k ) => a.fromArray( pos, k * 3 ).clone(), N = ( k ) => new THREE.Vector3().fromArray( nrm, k * 3 );
	for ( let j = 0; j < nv; j ++ ) for ( let i = 0; i < nu; i ++ ) {

		if ( keep && ! keep( ( i + 0.5 ) / nu, ( j + 0.5 ) / nv ) ) continue;
		const k = j * ( nu + 1 ) + i, quad = [ k, k + 1, k + nu + 2, k + nu + 1 ];
		for ( const t of [ [ quad[ 0 ], quad[ 1 ], quad[ 2 ] ], [ quad[ 0 ], quad[ 2 ], quad[ 3 ] ] ] ) {

			const p0 = P( t[ 0 ] ), g = P( t[ 1 ] ).sub( p0 ).cross( P( t[ 2 ] ).sub( p0 ) );
			if ( g.length() < 1e-7 ) continue; // a collapsed corner (a disc's centre)
			if ( g.dot( N( t[ 0 ] ) ) < 0 ) t.reverse();
			index.push( ...t );

		}

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	g.setIndex( index );
	return g;

}

export function merge( geometries ) {

	const pos = [], nrm = [], uvs = [], index = [];
	for ( const g of geometries ) {

		const base = pos.length / 3;
		pos.push( ...g.attributes.position.array ); nrm.push( ...g.attributes.normal.array ); uvs.push( ...g.attributes.uv.array );
		for ( const i of g.index.array ) index.push( i + base );

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	g.setIndex( index );
	return g;

}

// Where the wall is open at angle a and height y.
const isOpen = ( a, y ) => ( inAngle( a, WINDOW.from, WINDOW.to ) && y > WINDOW.sill && y < WINDOW.head ) || NICHES.some( ( n ) => inAngle( a, n.at - n.half, n.at + n.half ) && y < n.height );

// A band of the wall between two heights, with its openings left out.
function wall( y0, y1 ) {

	return surface( 180, Math.round( ( y1 - y0 ) / 0.5 ), ( u, v ) => onWall( u * 2 * Math.PI, y0 + v * ( y1 - y0 ) ), { keep: ( u, v ) => ! isOpen( u * 2 * Math.PI, y0 + v * ( y1 - y0 ) ) } );

}

// The hall floor's uv (surface() below): u along the circle, measured on
// its middle line, v metres out from the pool. A niche's floor takes the
// same, so the marble runs on into it.
const FLOOR_MID = ( HALL.pool + HALL.R ) / 2;
let floorU = 0, prevF = onWall( 0, 0, FLOOR_MID );
for ( let i = 1; i <= 32; i ++ ) { const q = onWall( i / 32 * 2 * Math.PI, 0, FLOOR_MID ); floorU += q.distanceTo( prevF ); prevF = q; }
function hallUV( g ) {

	const P = g.attributes.position, U = g.attributes.uv;
	for ( let i = 0; i < P.count; i ++ ) {

		const x = P.getX( i ), z = P.getZ( i ), a = Math.atan2( x, z );
		U.setXY( i, ( a < 0 ? a + 2 * Math.PI : a ) / ( 2 * Math.PI ) * floorU, Math.hypot( x, z ) - HALL.pool );

	}

	return g;

}

// A niche: floor, ceiling, two sides and a back behind an opening of the
// wall. Its floor and ceiling start on the wall's arc, so no gap opens
// between the arc and the niche's straight sides.
function niche( { at, half, height, depth }, open = false, part = 'shell' ) {

	const out = onWall( at, 0, 1 ), deep = out.clone().multiplyScalar( depth );
	const arc = ( u, y ) => onWall( at - half + u * 2 * half, y ), back = ( u, y ) => onWall( at - half, y ).lerp( onWall( at + half, y ), u ).add( deep );
	const inside = onWall( at, height / 2 ).add( deep.clone().multiplyScalar( 0.5 ) );
	const nd = Math.max( 4, Math.round( depth / 0.4 ) ), nh = Math.max( 4, Math.round( height / 0.45 ) ), nw = Math.round( half * 2 / ( 2 * DEG ) );
	const opts = { face: inside };
	// The floor goes to the hall's paving (buildBaths): a plaster floor met
	// the marble at the wall's arc in a hard line (seen from the bee, 2026-11-30).
	if ( part === 'floor' ) return hallUV( surface( nw, nd, ( u, v ) => arc( u, 0 ).lerp( back( u, 0 ), v ), opts ) );
	return merge( [
		surface( nw, nd, ( u, v ) => arc( u, height ).lerp( back( u, height ), v ), opts ),
		...( open ? [] : [ surface( nw, nh, ( u, v ) => back( u, v * height ), opts ) ] ), // open: a corridor goes on from there (temple/corridor.js)
		surface( nd, nh, ( u, v ) => arc( 0, v * height ).lerp( back( 0, v * height ), u ), opts ),
		surface( nd, nh, ( u, v ) => arc( 1, v * height ).lerp( back( 1, v * height ), u ), opts ),
	] );

}

// The dome and its oculi. The vertices round each small oculus are moved
// onto its rim before the triangles inside are left out, so the holes are
// round, not stepped.
// The dome's sphere, its rose windows (centre and radius of each) and its
// open oculus, shared with the stained glass (thermes/glass.js).
export function oculi() {

	const { R, wall: H, crown } = HALL;
	const rise = crown - H, rho = ( R * R + rise * rise ) / ( 2 * rise ), centre = new THREE.Vector3( 0, crown - rho, 0 );
	const polar = ( phi, a ) => new THREE.Vector3( Math.sin( phi ) * Math.sin( a ), Math.cos( phi ), Math.sin( phi ) * Math.cos( a ) ).multiplyScalar( rho ).add( centre );
	const holes = Array.from( { length: 16 }, ( _, k ) => ( { c: polar( 68 * DEG, k * 22.5 * DEG ), r: 1.25 } ) );
	return { rho, centre, polar, holes, open: HALL.oculus };

}

function dome() {

	const { wall: H } = HALL;
	const { rho, centre, polar, holes } = oculi();
	const phi0 = Math.asin( HALL.oculus / rho ), phiBase = Math.acos( ( H - centre.y ) / rho );
	const g = surface( 512, 112, ( u, v ) => polar( phi0 + v * ( phiBase - phi0 ), u * 2 * Math.PI ), { face: centre } );
	const P = g.attributes.position, N = g.attributes.normal, p = new THREE.Vector3(), d = new THREE.Vector3();
	for ( let i = 0; i < P.count; i ++ ) {

		p.fromBufferAttribute( P, i );
		for ( const h of holes ) {

			const dist = d.subVectors( p, h.c ).length();
			if ( dist > 0.55 * h.r && dist < 1.4 * h.r ) {

				p.copy( h.c ).addScaledVector( d, h.r / dist ).sub( centre ).setLength( rho ).add( centre );
				P.setXYZ( i, p.x, p.y, p.z );
				break;

			}

		}

		d.subVectors( centre, p ).normalize();
		N.setXYZ( i, d.x, d.y, d.z );

	}

	// Leave out what lies inside a rim, and the slivers the move flattened.
	const index = g.index.array, kept = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
	for ( let t = 0; t < index.length; t += 3 ) {

		a.fromBufferAttribute( P, index[ t ] ); b.fromBufferAttribute( P, index[ t + 1 ] ); c.fromBufferAttribute( P, index[ t + 2 ] );
		p.copy( a ).add( b ).add( c ).divideScalar( 3 );
		if ( holes.some( ( h ) => p.distanceTo( h.c ) < h.r * 0.985 ) ) continue;
		if ( b.sub( a ).cross( c.sub( a ) ).length() < 1e-5 ) continue;
		kept.push( index[ t ], index[ t + 1 ], index[ t + 2 ] );

	}

	g.setIndex( kept );
	return g;

}

// A turned profile round a vertical axis through `c`: `profile` is a list
// of [ radius, height ], bottom to top. Faces away from the axis, or towards
// it (`inward`, for a moulding on the inside of the wall). `keep( a )`
// leaves out the angles of the openings.
function turned( c, profile, nu, { inward = false, keep = null } = {} ) {

	const n = profile.length - 1, at = ( v ) => { const x = Math.min( n - 1e-6, v * n ), k = Math.floor( x ), t = x - k; return [ profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * t, profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * t ]; };
	// Each straight piece of the profile is its own strip, so its corners stay sharp.
	const strips = profile.slice( 0, - 1 ).map( ( _, k ) => surface( nu, 1, ( u, v ) => { const [ r, y ] = at( ( k + v ) / n ); return new THREE.Vector3( c.x + r * Math.sin( u * 2 * Math.PI ), c.y + y, c.z + r * Math.cos( u * 2 * Math.PI ) ); },
		{ face: new THREE.Vector3( c.x, c.y + ( profile[ k ][ 1 ] + profile[ k + 1 ][ 1 ] ) / 2 + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * ( inward ? - 30 : 30 ), c.z ), away: ! inward, keep: keep ? ( u ) => keep( u * 2 * Math.PI ) : null } ) );
	if ( ! keep ) return merge( strips );
	// Where an opening cuts the moulding, close its end with the profile's
	// own section. Without it the eye looks into the hollow moulding.
	const kept = Array.from( { length: nu }, ( _, i ) => keep( ( i + 0.5 ) / nu * 2 * Math.PI ) ), caps = [];
	for ( let i = 0; i < nu; i ++ ) if ( kept[ i ] !== kept[ ( i + nu - 1 ) % nu ] ) caps.push( cap( c, profile, i / nu * 2 * Math.PI, kept[ i ] ? - 1 : 1 ) );
	return merge( [ ...strips, ...caps ] );

}

// The flat section of a turned profile at angle a, its normal along the
// direction of growing a (`toward` 1) or against it (- 1). The profile is
// closed by a straight line from its last point back to its first.
function cap( c, profile, a, toward ) {

	const s = Math.sin( a ), co = Math.cos( a ), n = new THREE.Vector3( co, 0, - s ).multiplyScalar( toward );
	const pts = profile.map( ( [ r, y ] ) => new THREE.Vector2( r, y ) );
	if ( pts[ 0 ].distanceTo( pts[ pts.length - 1 ] ) < 1e-6 ) pts.pop();
	const r0 = Math.min( ...pts.map( ( p ) => p.x ) ), y0 = Math.min( ...pts.map( ( p ) => p.y ) );
	const pos = [], nrm = [], uvs = [], index = [];
	for ( const p of pts ) { pos.push( c.x + p.x * s, c.y + p.y, c.z + p.x * co ); nrm.push( n.x, n.y, n.z ); uvs.push( p.x - r0, p.y - y0 ); }
	const P = ( k ) => new THREE.Vector3().fromArray( pos, k * 3 );
	for ( const t of THREE.ShapeUtils.triangulateShape( pts, [] ) ) {

		const p0 = P( t[ 0 ] );
		if ( P( t[ 1 ] ).sub( p0 ).cross( P( t[ 2 ] ).sub( p0 ) ).dot( n ) < 0 ) t.reverse();
		index.push( ...t );

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	g.setIndex( index );
	return g;

}

// A box without its under side: `c` the middle of its base, `sx` and `sz`
// two level unit vectors, sizes in metres. Cut in squares of about 0.3 m.
export function box( c, sx, sz, w, h, d, under = false ) {

	const at = ( x, y, z ) => c.clone().addScaledVector( sx, x ).addScaledVector( sz, z ).setY( c.y + y );
	const n = ( l ) => Math.max( 1, Math.round( l / 0.3 ) ), inside = at( 0, h / 2, 0 ), o = { face: inside, away: true };
	return merge( [
		surface( n( w ), n( d ), ( u, v ) => at( ( u - 0.5 ) * w, h, ( v - 0.5 ) * d ), o ),
		surface( n( w ), n( h ), ( u, v ) => at( ( u - 0.5 ) * w, v * h, - d / 2 ), o ),
		surface( n( w ), n( h ), ( u, v ) => at( ( u - 0.5 ) * w, v * h, d / 2 ), o ),
		surface( n( d ), n( h ), ( u, v ) => at( - w / 2, v * h, ( u - 0.5 ) * d ), o ),
		surface( n( d ), n( h ), ( u, v ) => at( w / 2, v * h, ( u - 0.5 ) * d ), o ),
		...( under ? [ surface( n( w ), n( d ), ( u, v ) => at( ( u - 0.5 ) * w, 0, ( v - 0.5 ) * d ), o ) ] : [] ),
	] );

}

// A rounded slab standing on `c` (the middle of its base), its width along
// `sx` and its depth along `sz` (level unit vectors, sz = sx x up). Its uv is
// in metres and runs on over its edges (src/tools/unfoldCoords.js).
function slabAt( c, sx, sz, w, h, d, radius ) {

	const m = new THREE.Matrix4().makeBasis( sx, new THREE.Vector3( 0, 1, 0 ), sz ).setPosition( c.x, c.y + h / 2, c.z );
	return roundedSlab( w, h, d, { radius, segments: 4 } ).applyMatrix4( m );

}

// The alcoves' furniture: a marble bench along the back, two folded towels on it.
// No bare corner: the bench's edges are rounded 2 cm, the towels' as a fold is
// (a little under half their thickness), and the terry runs on over the folds.
function furniture() {

	const benches = [], towels = [];
	for ( const n of NICHES.filter( ( x ) => BENCH_BAYS.includes( Math.round( x.at / DEG ) ) ) ) {

		const out = onWall( n.at, 0, 1 ), side = new THREE.Vector3( out.z, 0, - out.x );
		const back = onWall( n.at - n.half, 0 ).lerp( onWall( n.at + n.half, 0 ), 0.5 ).addScaledVector( out, n.depth );
		benches.push( slabAt( back.clone().addScaledVector( out, - 0.34 ), side, out, 3.4, 0.46, 0.68, 0.02 ) );
		const seat = back.clone().addScaledVector( out, - 0.36 ).addScaledVector( side, 0.9 ).setY( 0.46 );
		towels.push( slabAt( seat, side, out, 0.52, 0.11, 0.36, 0.045 ), slabAt( seat.clone().setY( 0.57 ).addScaledVector( side, 0.02 ), side, out, 0.46, 0.09, 0.34, 0.038 ) );

	}

	return benches.length ? { benches: merge( benches ), towels: merge( towels ) } : {};

}

// Scales a profile [ radius, height ]: radii by k, heights by h, lifted by y.
const scaled = ( profile, k, h = k, y = 0 ) => profile.map( ( [ r, z ] ) => [ r * k, z * h + y ] );
const ring = ( r0, r1, y, faceY, n = 2, keep = null ) => surface( 180, n, ( u, v ) => onWall( u * 2 * Math.PI, y, r0 + v * ( r1 - r0 ) ), { face: new THREE.Vector3( 0, faceY, 0 ), keep: keep ? ( u ) => keep( u * 2 * Math.PI ) : null } );
const tube = ( r, y0, y1, inward, n = 1, keep = null ) => surface( 180, n, ( u, v ) => onWall( u * 2 * Math.PI, y0 + v * ( y1 - y0 ), r ), { face: new THREE.Vector3( 0, ( y0 + y1 ) / 2, 0 ), away: ! inward, keep: keep ? ( u ) => keep( u * 2 * Math.PI ) : null } );

export function buildBaths( { openVestibule = false } = {} ) {

	const { R, ground: G, wall: H, pool, poolDepth, columns, columnR, columnH } = HALL;
	const up = { face: new THREE.Vector3( 0, 1000, 0 ) }, axis = ( y ) => new THREE.Vector3( 0, y, 0 );
	const BASE = [ [ 0.62, 0 ], [ 0.62, 0.14 ], [ 0.56, 0.2 ], [ 0.6, 0.27 ], [ 0.52, 0.34 ], [ 0.47, 0.42 ], [ 0.42, 0.5 ] ];
	const CAPITAL = [ [ 0.42, 0 ], [ 0.48, 0.06 ], [ 0.45, 0.13 ], [ 0.5, 0.22 ], [ 0.63, 0.48 ], [ 0.68, 0.56 ], [ 0.68, 0.7 ] ];
	const k = columnR / 0.42, feet = COLUMNS.map( ( a ) => onWall( a, 0, columns ) );
	const shaft = ( c, r, y0, y1, nu ) => surface( nu, Math.max( 4, Math.round( ( y1 - y0 ) / 0.5 ) ), ( u, v ) => new THREE.Vector3( c.x + r * Math.sin( u * 2 * Math.PI ), y0 + v * ( y1 - y0 ), c.z + r * Math.cos( u * 2 * Math.PI ) ), { face: new THREE.Vector3( c.x, ( y0 + y1 ) / 2, c.z ), away: true } );
	const capY = columnH - 0.7 * k;

	const parts = {
		// Cut finely: the baked light's shadows (columns, urns, the fountain's rim) are held by its vertices.
		floor: merge( [ surface( 360, 40, ( u, v ) => onWall( u * 2 * Math.PI, 0, pool + v * ( R - pool ) ), up ), ...NICHES.map( ( n ) => niche( n, false, 'floor' ) ) ] ),
		dado: wall( 0, DADO ),
		// The ground storey above the mosaic, with the niches behind it; then the gallery's wall.
		wall: merge( [ wall( DADO, G ), ...NICHES.map( ( n ) => niche( n, openVestibule && n.name === 'vestibule' ) ) ] ),
		upper: wall( G, H ),
		dome: dome(),
		pool: merge( [
			surface( 128, 3, ( u, v ) => onWall( u * 2 * Math.PI, - poolDepth * v, pool ), { face: axis( - 0.6 ) } ),
			surface( 128, 20, ( u, v ) => onWall( u * 2 * Math.PI, - poolDepth, pool * v ), up ),
		] ),
		curb: merge( [ ring( pool, pool + 0.5, 0.3, 1000 ), tube( pool + 0.5, 0, 0.3, false ), tube( pool, 0, 0.3, true ) ] ),
		// The colonnade: shafts on moulded bases, under capitals.
		columns: merge( feet.map( ( c ) => shaft( c, columnR, 0.5 * k, capY, 36 ) ) ),
		bases: merge( feet.map( ( c ) => turned( c, scaled( BASE, k ), 36 ) ) ),
		capitals: merge( feet.map( ( c ) => turned( c, scaled( CAPITAL, k, k, capY ), 36 ) ) ),
		// What the columns carry: an architrave, then the cornice under the gallery.
		architrave: merge( [ ring( columns - 1.0, columns + 1.0, columnH, - 1000, 2, SOUTH ), tube( columns - 1.0, columnH, G - 0.4, true, 2, SOUTH ) ] ),
		// Where matters meet, a border. Round the hall's foot, a basalt skirting with a splayed foot.
		skirting: turned( new THREE.Vector3(), [ [ R, 0.26 ], [ R - 0.05, 0.26 ], [ R - 0.09, 0.21 ], [ R - 0.09, 0.05 ], [ R - 0.15, 0 ] ], 180, { inward: true, keep: ( a ) => ! isOpen( a, 0.1 ) } ),
		// Under the aquarium's glass, a marble coping over the mosaic: a ledge with a rounded nose.
		windowSill: turned( new THREE.Vector3(), [ [ R, WINDOW.sill - 0.3 ], [ R - 0.12, WINDOW.sill - 0.26 ], [ R - 0.2, WINDOW.sill - 0.16 ], [ R - 0.22, WINDOW.sill - 0.08 ], [ R - 0.2, WINDOW.sill ], [ R - 0.14, WINDOW.sill + 0.04 ], [ R - 0.06, WINDOW.sill + 0.05 ] ], 180, { inward: true, keep: ( a ) => inAngle( a, WINDOW.from - 0.2 * DEG, WINDOW.to + 0.2 * DEG ) } ),
		// The glass is held in bronze: a bead along its foot and its head, a post at each end.
		glazing: merge( [
			turned( new THREE.Vector3(), [ [ R - 0.06, WINDOW.sill + 0.05 ], [ R - 0.06, WINDOW.sill + 0.16 ], [ R - 0.03, WINDOW.sill + 0.21 ], [ R + 0.02, WINDOW.sill + 0.22 ] ], 180, { inward: true, keep: ( a ) => inAngle( a, WINDOW.from - 0.2 * DEG, WINDOW.to + 0.2 * DEG ) } ),
			turned( new THREE.Vector3(), [ [ R + 0.02, WINDOW.head - 0.2 ], [ R - 0.04, WINDOW.head - 0.18 ], [ R - 0.07, WINDOW.head - 0.1 ], [ R - 0.07, WINDOW.head + 0.06 ], [ R, WINDOW.head + 0.12 ] ], 180, { inward: true, keep: ( a ) => inAngle( a, WINDOW.from - 0.2 * DEG, WINDOW.to + 0.2 * DEG ) } ),
			...[ WINDOW.from, WINDOW.to ].map( ( a, i ) => { const out = onWall( a, 0, 1 ), side = new THREE.Vector3( out.z, 0, - out.x ); return box( onWall( a + ( i ? 0.25 : - 0.25 ) * DEG, WINDOW.sill + 0.05, R - 0.02 ), side, out, 0.2, WINDOW.head - WINDOW.sill, 0.14 ); } ),
		] ),
		cornice: merge( [
			turned( new THREE.Vector3(), [ [ R, DADO - 0.06 ], [ R - 0.06, DADO - 0.02 ], [ R - 0.04, DADO + 0.04 ], [ R - 0.14, DADO + 0.12 ], [ R - 0.14, DADO + 0.2 ], [ R, DADO + 0.26 ] ], 180, { inward: true, keep: ( a ) => ! isOpen( a, DADO ) } ),
			turned( new THREE.Vector3(), [ [ columns - 1.0, G - 0.4 ], [ columns - 1.25, G - 0.3 ], [ columns - 1.2, G - 0.16 ], [ columns - 1.5, G - 0.04 ], [ columns - 1.5, G ] ], 180, { inward: true, keep: SOUTH } ),
			turned( new THREE.Vector3(), [ [ R, H - 0.7 ], [ R - 0.12, H - 0.6 ], [ R - 0.08, H - 0.42 ], [ R - 0.3, H - 0.2 ], [ R - 0.3, H - 0.05 ], [ R, H ] ], 180, { inward: true } ),
		] ),
		// The gallery: its floor from the cornice to the wall, a solid balustrade, small columns and their beam.
		galleryFloor: merge( [ ring( columns - 1.5, R, G, 1000, 5, SOUTH ), ring( columns + 1.0, R, columnH, - 1000, 2, SOUTH ) ] ),
		balustrade: merge( [ tube( columns - 1.5, G, G + 1.1, true, 2, SOUTH ), tube( columns - 1.3, G, G + 1.1, false, 2, SOUTH ), ring( columns - 1.5, columns - 1.3, G + 1.1, 1000, 1, SOUTH ) ] ),
		colonnettes: merge( Array.from( { length: 36 }, ( _, i ) => ( 5 + 10 * i ) * DEG ).filter( ( a ) => SOUTH( a ) && SOUTH( a + 3 * DEG ) && SOUTH( a - 3 * DEG ) ).map( ( a ) => shaft( onWall( a, 0, columns - 1.4 ), 0.2, G + 1.1, G + 5.4, 14 ) ) ),
		galleryBeam: merge( [ ring( columns - 1.75, columns - 1.05, G + 5.4, - 1000, 1, SOUTH ), ring( columns - 1.75, columns - 1.05, G + 6, 1000, 1, SOUTH ), tube( columns - 1.75, G + 5.4, G + 6, true, 1, SOUTH ), tube( columns - 1.05, G + 5.4, G + 6, false, 1, SOUTH ) ] ),
		// A pier each side of the window, floor to cornice: the colonnade and the gallery end in it.
		// Their marble: a plinth, a band at the gallery's floor, a cap under the cornice.
		pierTrim: merge( PIERS.flatMap( ( a, i ) => { const out = onWall( a, 0, 1 ), side = new THREE.Vector3( out.z, 0, - out.x ), c = onWall( a + ( i ? 1 : - 1 ) * 1.5 * DEG, 0, R - 1.9 ); return [ [ 0, 1.1, 0.22 ], [ columnH, G + 0.3 - columnH, 0.16 ], [ H - 1.9, 1.2, 0.2 ] ].map( ( [ y, h, e ] ) => box( c.clone().setY( y ), side, out, 2.2 + 2 * e, h, 3.8 + 2 * e, true ) ); } ) ),
		piers: merge( PIERS.map( ( a, i ) => { const out = onWall( a, 0, 1 ), side = new THREE.Vector3( out.z, 0, - out.x ); return box( onWall( a + ( i ? 1 : - 1 ) * 1.5 * DEG, 0, R - 1.9 ), side, out, 2.2, H - 0.7, 3.8 ); } ) ),
	};
	Object.assign( parts, furniture() );
	// Tall bronze urns on stone plinths, either side of each bench alcove.
	const URN = [ [ 0.2, 0.42 ], [ 0.16, 0.5 ], [ 0.3, 0.72 ], [ 0.44, 1.05 ], [ 0.47, 1.3 ], [ 0.4, 1.58 ], [ 0.24, 1.82 ], [ 0.17, 1.95 ], [ 0.19, 2.08 ], [ 0.27, 2.14 ], [ 0.27, 2.18 ], [ 0.2, 2.2 ] ];
	const PLINTH = [ [ 0.42, 0 ], [ 0.42, 0.34 ], [ 0.36, 0.42 ], [ 0.2, 0.42 ] ];
	const spots = URNS.map( ( a ) => onWall( a, 0, R - 1.0 ) );
	parts.urns = merge( spots.map( ( c ) => turned( c, scaled( URN, 1.3 ), 32 ) ) );
	parts.plinths = merge( spots.map( ( c ) => turned( c, scaled( PLINTH, 1.3 ), 24 ) ) );
	// The bronze fountain at the middle of the pool (thermes/fountain.js); its water is not baked.
	const fountain = buildFountain( poolDepth );
	parts.fountain = fountain.solid;

	// Not baked: the pane of the aquarium (just behind the wall's face), the water.
	const pane = surface( 160, 1, ( u, v ) => onWall( WINDOW.from + u * ( WINDOW.to - WINDOW.from ), WINDOW.sill + v * ( WINDOW.head - WINDOW.sill ), R + 0.03 ) );
	const water = surface( 96, 1, ( u, v ) => onWall( u * 2 * Math.PI, WATER, pool * v ), up );
	return { parts, pane, water, fountain };

}
