// The baths (docs/thermes.md): the building, by code. Every surface faces
// the inside and is cut finely enough to hold baked light.
//
// Axes: y up, the door on +z (south), the aquarium window on -z (north).
// An angle `a` runs round the hall from the door: a point of the wall is
// ( R sin a, y, R cos a ).
//
//   hall      round, 13 m in radius, wall 9 m high
//   dome      a spherical cap from the wall's top to 20 m, a central oculus
//             and two rings of small round oculi
//   window    a curved pane in the wall, 100 degrees wide: the aquarium
//   pool      6 m in radius, 1.2 m deep, in the middle
//   columns   12 round a ring beam, 8.6 m from the centre
//   niches    four alcoves and the vestibule: boxes that open in the wall
//
// Event bus: none. buildBaths() returns meshes; the page lights them.

import * as THREE from 'three/webgpu';

export const HALL = { R: 13, wall: 9, crown: 20, pool: 6, poolDepth: 1.2, columns: 8.6 };
const DEG = Math.PI / 180;
// Openings of the wall, on the wall's grid (2 degrees, 0.45 m).
export const WINDOW = { from: 130 * DEG, to: 230 * DEG, sill: 0.9, head: 8.55 };
export const NICHES = [
	{ name: 'vestibule', at: 0, half: 6 * DEG, height: 4.5, depth: 7 },
	...[ 46, 96, - 46, - 96 ].map( ( d, i ) => ( { name: 'alcove' + i, at: d * DEG, half: 8 * DEG, height: 4.05, depth: 3.2 } ) ),
];

const onWall = ( a, y, r = HALL.R ) => new THREE.Vector3( r * Math.sin( a ), y, r * Math.cos( a ) );

// A grid of nu x nv quads over f( u, v ) -> Vector3, u and v from 0 to 1.
// `keep( u, v )` (the quad's middle) leaves holes. The normals come from
// the surface's slopes and are turned towards `face` (or away from it).
// uv is in metres along u and v, measured on the middle lines.
function surface( nu, nv, f, { keep = null, face = new THREE.Vector3( 0, 5, 0 ), away = false } = {} ) {

	const pos = [], nrm = [], uvs = [], index = [];
	const e = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
	const lu = f( 0, 0.5 ).distanceTo( f( 1, 0.5 ) ) || 1, lv = f( 0.5, 0 ).distanceTo( f( 0.5, 1 ) ) || 1;
	let lenU = 0, prev = f( 0, 0.5 );
	for ( let i = 1; i <= 32; i ++ ) { const p = f( i / 32, 0.5 ); lenU += p.distanceTo( prev ); prev = p; }
	for ( let j = 0; j <= nv; j ++ ) for ( let i = 0; i <= nu; i ++ ) {

		const u = i / nu, v = j / nv, p = f( u, v );
		a.copy( f( Math.min( 1, u + e ), v ) ).sub( f( Math.max( 0, u - e ), v ) );
		b.copy( f( u, Math.min( 1, v + e ) ) ).sub( f( u, Math.max( 0, v - e ) ) );
		n.crossVectors( a, b ).normalize();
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

function merge( geometries ) {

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

const inAngle = ( a, from, to ) => { const d = ( ( a - from ) % ( 2 * Math.PI ) + 2 * Math.PI ) % ( 2 * Math.PI ); return d < ( ( to - from ) % ( 2 * Math.PI ) + 2 * Math.PI ) % ( 2 * Math.PI ); };

// The wall, with its openings left out: the tiled dado up to DADO (low),
// or the plaster above it.
export const DADO = 3.6;
function wall( low ) {

	const { R, wall: H } = HALL;
	return surface( 180, 20, ( u, v ) => onWall( u * 2 * Math.PI, v * H ), {
		keep: ( u, v ) => {

			const a = u * 2 * Math.PI, y = v * H;
			if ( ( y < DADO ) !== low ) return false;
			if ( inAngle( a, WINDOW.from, WINDOW.to ) && y > WINDOW.sill && y < WINDOW.head ) return false;
			for ( const n of NICHES ) if ( inAngle( a, n.at - n.half, n.at + n.half ) && y < n.height ) return false;
			return true;

		},
	} );

}

// A niche: floor, ceiling, two sides and a back behind an opening of the
// wall. Its floor and ceiling start on the wall's arc, so no gap opens
// between the arc and the niche's straight sides.
function niche( { at, half, height, depth } ) {

	const out = onWall( at, 0, 1 ), deep = out.clone().multiplyScalar( depth );
	const arc = ( u, y ) => onWall( at - half + u * 2 * half, y ), back = ( u, y ) => onWall( at - half, y ).lerp( onWall( at + half, y ), u ).add( deep );
	const inside = onWall( at, height / 2 ).add( deep.clone().multiplyScalar( 0.5 ) );
	const nd = Math.max( 4, Math.round( depth / 0.4 ) ), nh = Math.max( 4, Math.round( height / 0.45 ) ), nw = Math.round( half * 2 / ( 2 * DEG ) );
	const opts = { face: inside };
	return merge( [
		surface( nw, nd, ( u, v ) => arc( u, 0 ).lerp( back( u, 0 ), v ), opts ),
		surface( nw, nd, ( u, v ) => arc( u, height ).lerp( back( u, height ), v ), opts ),
		surface( nw, nh, ( u, v ) => back( u, v * height ), opts ),
		surface( nd, nh, ( u, v ) => arc( 0, v * height ).lerp( back( 0, v * height ), u ), opts ),
		surface( nd, nh, ( u, v ) => arc( 1, v * height ).lerp( back( 1, v * height ), u ), opts ),
	] );

}

// The dome and its oculi. The vertices round each small oculus are moved
// onto its rim before the triangles inside are left out, so the holes are
// round, not stepped.
// The dome's sphere and its small oculi (centre and radius of each), shared
// with the stained glass (thermes/glass.js).
export function oculi() {

	const { R, wall: H, crown } = HALL;
	const rise = crown - H, rho = ( R * R + rise * rise ) / ( 2 * rise ), centre = new THREE.Vector3( 0, crown - rho, 0 );
	const polar = ( phi, a ) => new THREE.Vector3( Math.sin( phi ) * Math.sin( a ), Math.cos( phi ), Math.sin( phi ) * Math.cos( a ) ).multiplyScalar( rho ).add( centre );
	const holes = [];
	for ( let k = 0; k < 8; k ++ ) holes.push( { c: polar( 26 * DEG, ( k + 0.5 ) * 45 * DEG ), r: 0.75 } );
	for ( let k = 0; k < 16; k ++ ) holes.push( { c: polar( 47 * DEG, k * 22.5 * DEG ), r: 0.62 } );
	return { rho, centre, polar, holes };

}

function dome() {

	const { wall: H } = HALL;
	const { rho, centre, polar, holes } = oculi();
	const phi0 = Math.asin( 1.5 / rho ), phiBase = Math.acos( ( H - centre.y ) / rho );
	const g = surface( 384, 88, ( u, v ) => polar( phi0 + v * ( phiBase - phi0 ), u * 2 * Math.PI ), { face: centre } );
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
	return merge( profile.slice( 0, - 1 ).map( ( _, k ) => surface( nu, 1, ( u, v ) => { const [ r, y ] = at( ( k + v ) / n ); return new THREE.Vector3( c.x + r * Math.sin( u * 2 * Math.PI ), c.y + y, c.z + r * Math.cos( u * 2 * Math.PI ) ); },
		{ face: new THREE.Vector3( c.x, c.y + ( profile[ k ][ 1 ] + profile[ k + 1 ][ 1 ] ) / 2 + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * ( inward ? - 30 : 30 ), c.z ), away: ! inward, keep: keep ? ( u ) => keep( u * 2 * Math.PI ) : null } ) ) );

}

// A box without its under side: `c` the middle of its base, `sx` and `sz`
// two level unit vectors, sizes in metres. Cut in squares of about 0.3 m.
function box( c, sx, sz, w, h, d ) {

	const at = ( x, y, z ) => c.clone().addScaledVector( sx, x ).addScaledVector( sz, z ).setY( c.y + y );
	const n = ( l ) => Math.max( 1, Math.round( l / 0.3 ) ), inside = at( 0, h / 2, 0 ), o = { face: inside, away: true };
	return merge( [
		surface( n( w ), n( d ), ( u, v ) => at( ( u - 0.5 ) * w, h, ( v - 0.5 ) * d ), o ),
		surface( n( w ), n( h ), ( u, v ) => at( ( u - 0.5 ) * w, v * h, - d / 2 ), o ),
		surface( n( w ), n( h ), ( u, v ) => at( ( u - 0.5 ) * w, v * h, d / 2 ), o ),
		surface( n( d ), n( h ), ( u, v ) => at( - w / 2, v * h, ( u - 0.5 ) * d ), o ),
		surface( n( d ), n( h ), ( u, v ) => at( w / 2, v * h, ( u - 0.5 ) * d ), o ),
	] );

}

// The alcoves' furniture: a marble bench along the back, a folded towel on it.
function furniture() {

	const benches = [], towels = [];
	for ( const n of NICHES.filter( ( x ) => x.name.startsWith( 'alcove' ) ) ) {

		const out = onWall( n.at, 0, 1 ), side = new THREE.Vector3( out.z, 0, - out.x );
		const back = onWall( n.at - n.half, 0 ).lerp( onWall( n.at + n.half, 0 ), 0.5 ).addScaledVector( out, n.depth );
		benches.push( box( back.clone().addScaledVector( out, - 0.32 ), side, out, 2.8, 0.46, 0.64 ) );
		const seat = back.clone().addScaledVector( out, - 0.34 ).addScaledVector( side, 0.75 ).setY( 0.46 );
		towels.push( box( seat, side, out, 0.52, 0.11, 0.36 ), box( seat.clone().setY( 0.57 ).addScaledVector( side, 0.02 ), side, out, 0.46, 0.09, 0.34 ) );

	}

	return { benches: merge( benches ), towels: merge( towels ) };

}

export function buildBaths() {

	const { R, wall: H, pool, poolDepth, columns } = HALL;
	const up = { face: new THREE.Vector3( 0, 100, 0 ) }, axis = ( y ) => new THREE.Vector3( 0, y, 0 );
	const parts = {
		floor: surface( 180, 16, ( u, v ) => onWall( u * 2 * Math.PI, 0, pool + v * ( R - pool ) ), up ),
		dado: wall( true ),
		wall: merge( [ wall( false ), ...NICHES.map( niche ) ] ),
		dome: dome(),
		pool: merge( [
			surface( 96, 3, ( u, v ) => onWall( u * 2 * Math.PI, - poolDepth * v, pool ), { face: axis( - 0.6 ) } ),
			surface( 96, 14, ( u, v ) => onWall( u * 2 * Math.PI, - poolDepth, pool * v ), up ),
		] ),
		columns: merge( Array.from( { length: 12 }, ( _, k ) => {

			const c = onWall( ( 15 + 30 * k ) * DEG, 0, columns );
			return surface( 28, 19, ( u, v ) => new THREE.Vector3( c.x + 0.42 * Math.sin( u * 2 * Math.PI ), v * 8.4, c.z + 0.42 * Math.cos( u * 2 * Math.PI ) ), { face: new THREE.Vector3( c.x, 4, c.z ), away: true } );

		} ) ),
		// The ring beam on the columns: under side, inner and outer faces, top.
		beam: merge( [
			surface( 180, 2, ( u, v ) => onWall( u * 2 * Math.PI, 8.4, columns - 0.5 + v ), { face: axis( - 100 ) } ),
			surface( 180, 2, ( u, v ) => onWall( u * 2 * Math.PI, 9.0, columns - 0.5 + v ), up ),
			surface( 180, 2, ( u, v ) => onWall( u * 2 * Math.PI, 8.4 + 0.6 * v, columns - 0.5 ), { face: axis( 8.7 ) } ),
			surface( 180, 2, ( u, v ) => onWall( u * 2 * Math.PI, 8.4 + 0.6 * v, columns + 0.5 ), { face: axis( 8.7 ), away: true } ),
		] ),
	};
	// The pool's curb: a marble ring 0.3 m high, 0.5 m wide.
	parts.curb = merge( [
		surface( 96, 2, ( u, v ) => onWall( u * 2 * Math.PI, 0.3, pool + v * 0.5 ), up ),
		surface( 96, 1, ( u, v ) => onWall( u * 2 * Math.PI, 0.3 * v, pool + 0.5 ), { face: axis( 0.15 ), away: true } ),
		surface( 96, 1, ( u, v ) => onWall( u * 2 * Math.PI, 0.3 * v, pool ), { face: axis( 0.15 ) } ),
	] );
	Object.assign( parts, furniture() );
	// The columns' bases and capitals: turned mouldings.
	const BASE = [ [ 0.62, 0 ], [ 0.62, 0.14 ], [ 0.56, 0.2 ], [ 0.6, 0.27 ], [ 0.52, 0.34 ], [ 0.47, 0.42 ], [ 0.42, 0.5 ] ];
	const CAPITAL = [ [ 0.42, 7.7 ], [ 0.48, 7.76 ], [ 0.45, 7.83 ], [ 0.5, 7.92 ], [ 0.63, 8.18 ], [ 0.68, 8.26 ], [ 0.68, 8.4 ] ];
	const feet = Array.from( { length: 12 }, ( _, k ) => onWall( ( 15 + 30 * k ) * DEG, 0, columns ) );
	parts.bases = merge( feet.map( ( c ) => turned( c, BASE, 28 ) ) );
	parts.capitals = merge( feet.map( ( c ) => turned( c, CAPITAL, 28 ) ) );
	// Tall bronze urns against the wall, between the niches, on stone plinths.
	const URN = [ [ 0.2, 0.42 ], [ 0.16, 0.5 ], [ 0.3, 0.72 ], [ 0.44, 1.05 ], [ 0.47, 1.3 ], [ 0.4, 1.58 ], [ 0.24, 1.82 ], [ 0.17, 1.95 ], [ 0.19, 2.08 ], [ 0.27, 2.14 ], [ 0.27, 2.18 ], [ 0.2, 2.2 ] ];
	const PLINTH = [ [ 0.42, 0 ], [ 0.42, 0.34 ], [ 0.36, 0.42 ], [ 0.2, 0.42 ] ];
	const spots = [ 21, 71, 113, - 21, - 71, - 113 ].map( ( d ) => onWall( d * DEG, 0, R - 0.75 ) );
	parts.urns = merge( spots.map( ( c ) => turned( c, URN, 32 ) ) );
	parts.plinths = merge( spots.map( ( c ) => turned( c, PLINTH, 24 ) ) );
	// A cornice over the mosaic and one under the dome, on the wall's face.
	const open = ( a, y ) => ! ( ( inAngle( a, WINDOW.from, WINDOW.to ) && y > WINDOW.sill && y < WINDOW.head ) || NICHES.some( ( n ) => inAngle( a, n.at - n.half, n.at + n.half ) && y < n.height ) );
	parts.cornice = merge( [
		turned( new THREE.Vector3(), [ [ R, DADO - 0.06 ], [ R - 0.05, DADO - 0.03 ], [ R - 0.03, DADO + 0.02 ], [ R - 0.1, DADO + 0.09 ], [ R - 0.1, DADO + 0.15 ], [ R, DADO + 0.2 ] ], 180, { inward: true, keep: ( a ) => open( a, DADO ) } ),
		turned( new THREE.Vector3(), [ [ R, H - 0.5 ], [ R - 0.08, H - 0.42 ], [ R - 0.05, H - 0.3 ], [ R - 0.18, H - 0.14 ], [ R - 0.18, H - 0.04 ], [ R, H ] ], 180, { inward: true } ),
	] );
	// The pane of the aquarium, just behind the wall's face, and the water.
	const pane = surface( 50, 1, ( u, v ) => onWall( WINDOW.from + u * ( WINDOW.to - WINDOW.from ), WINDOW.sill + v * ( WINDOW.head - WINDOW.sill ), R + 0.03 ) );
	const water = surface( 64, 1, ( u, v ) => onWall( u * 2 * Math.PI, - 0.18, pool * v ), up );
	return { parts, pane, water };

}
