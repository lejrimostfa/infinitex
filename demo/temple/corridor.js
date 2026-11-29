// The corridor of the temple: 83 m in a U from the baths' vestibule to the
// gallery's door. Ten metres south, half a circle of 20 m, ten metres back
// north. The curve never shows more than 29 m ahead: the two rooms are never
// on screen together, so each lives in its own world (temple.js) and the
// worlds are swapped half way round.
//
// A barrel vault 3.5 m wide and 4.7 m high. No raw edge: a basalt skirting
// with a splayed foot, a marble dado under a chair rail, an impost where the
// vault springs, a splayed basalt rib every 4 m, a portal with chamfered
// jambs at each end. A bronze bowl in each bay throws its light up the vault
// (baked: the lamps are the bake's spots).
//
// createCorridor( { origin, cap } ) builds it in a room's own frame: `origin`
// is where that room stands in the baths' frame (the baths: 0, 0, 0; the
// gallery: GALLERY_AT). `cap`: 'end' or 'start', the end that has no room
// behind it in this world. A wall closes it, or the sky would light the
// corridor through its portal. It returns
//   parts, use     geometries by name and the matter of each (thermes/matters.js)
//   lamps          THREE.SpotLight, for the bake's spots (not in the scene)
//   warm           views to draw once at load: the corridor's shaders are compiled before anyone walks in
//   lenses         a mesh: the bowls' glowing discs
//   doors          { group, set( open 0..1 ), plane }: two bronze leaves in the gallery's portal
//   keep( p )      true when p is in the corridor: p is then held between its walls
//   along( p )     how far along the corridor p is, m; null outside it (for the swap and the doors)
//   length, at( s, out )
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { normalView, normalWorld, vec3 } from 'three/tsl';
import { HALL, NICHES, merge, surface } from '../thermes/building.js';
import { ROOM } from '../gallery/room.js';

const HALF = 1.75, WALL = 2.95, LEAD = 10, RADIUS = 20, BAYS = 20, BODY = 0.35, DADO = 1.1;
const VEST = NICHES[ 0 ], Z0 = HALL.R * Math.cos( VEST.half ) + VEST.depth; // where the baths' vestibule ends
const ARC = Math.PI * RADIUS, LENGTH = 2 * LEAD + ARC;
// Where the gallery stands in the baths' frame: its own corridor (10 m from its south wall) ends where this one does.
export const GALLERY_AT = new THREE.Vector3( 2 * RADIUS, 0, Z0 - ( ROOM.Z + 10 ) );
export const CORRIDOR = { half: HALF, wall: WALL, length: LENGTH, crown: WALL + HALF };

// The middle line at s metres, in the baths' frame: [ x, z, tangent x, tangent z ].
function line( s ) {

	if ( s <= LEAD ) return [ 0, Z0 + s, 0, 1 ];
	if ( s >= LEAD + ARC ) return [ 2 * RADIUS, Z0 + LEAD - ( s - LEAD - ARC ), 0, - 1 ];
	const f = ( s - LEAD ) / RADIUS;
	return [ RADIUS - RADIUS * Math.cos( f ), Z0 + LEAD + RADIUS * Math.sin( f ), Math.sin( f ), Math.cos( f ) ];

}

export function createCorridor( { origin = new THREE.Vector3(), cap = null } = {} ) {

	// A point s metres along, `a` metres to the side (towards the inside of the U is positive), y up.
	const at = ( s, a = 0, y = 0, out = new THREE.Vector3() ) => { const [ x, z, tx, tz ] = line( s ); return out.set( x + tz * a - origin.x, y - origin.y, z - tx * a - origin.z ); };
	// The wall and the vault as one line across: v from 0 (the foot of one wall) to 1 (the foot of the other), d metres inside the surface.
	const WALLS = 2 * WALL + Math.PI * HALF;
	const shell = ( v, d = 0 ) => {

		const l = v * WALLS, r = HALF - d;
		if ( l < WALL ) return [ - r, l ];
		if ( l > WALLS - WALL ) return [ r, WALLS - l ];
		const t = Math.PI - ( l - WALL ) / HALF;
		return [ r * Math.cos( t ), WALL + r * Math.sin( t ) ];

	};
	const span = ( s0, s1 ) => Math.max( 2, Math.round( ( s1 - s0 ) / 0.5 ) );
	const inside = ( s0, s1, y = 1.6 ) => ( { face: at( ( s0 + s1 ) / 2, 0, y ) } );
	// A moulding swept along one wall: [ metres off the wall, height ] from its foot to its top.
	const sweep = ( profile, side, s0, s1 ) => surface( span( s0, s1 ), profile.length - 1, ( u, v ) => {

		const k = Math.min( profile.length - 2, Math.floor( v * ( profile.length - 1 ) ) ), f = v * ( profile.length - 1 ) - k;
		const off = profile[ k ][ 0 ] + ( profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ] ) * f, y = profile[ k ][ 1 ] + ( profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ] ) * f;
		return at( s0 + ( s1 - s0 ) * u, side * ( HALF - off ), y );

	}, inside( s0, s1 ) );
	const SKIRT = [ [ 0, 0.26 ], [ 0.05, 0.26 ], [ 0.09, 0.21 ], [ 0.09, 0.05 ], [ 0.15, 0 ] ];
	const RAIL = [ [ 0, DADO - 0.08 ], [ 0.035, DADO - 0.06 ], [ 0.055, DADO ], [ 0.035, DADO + 0.05 ], [ 0, DADO + 0.07 ] ];
	const IMPOST = [ [ 0, WALL - 0.14 ], [ 0.05, WALL - 0.11 ], [ 0.09, WALL - 0.03 ], [ 0.09, WALL + 0.03 ], [ 0.045, WALL + 0.08 ], [ 0.012, WALL + 0.11 ] ];

	const floor = [], runner = [], dado = [], wall = [], skirting = [], rail = [], impost = [], ribs = [], bowls = [], lensAt = [], lamps = [];
	const bay = LENGTH / BAYS, vDado = DADO / WALLS;
	for ( let k = 0; k < BAYS; k ++ ) {

		const s0 = k * bay, s1 = s0 + bay, n = span( s0, s1 ), up = { face: at( ( s0 + s1 ) / 2, 0, 1000 ) }, opts = inside( s0, s1 );
		// The floor: cream paving each side of a dark runner, a thin line between them.
		for ( const [ a0, a1, into ] of [ [ - HALF, - 0.62, floor ], [ - 0.62, 0.62, runner ], [ 0.62, HALF, floor ] ] ) into.push( surface( n, 3, ( u, v ) => at( s0 + bay * u, a0 + ( a1 - a0 ) * v, 0 ), up ) );
		// The walls: a marble dado, plaster above it and over the vault.
		dado.push( surface( n, 3, ( u, v ) => { const [ a, y ] = shell( v * vDado ); return at( s0 + bay * u, a, y ); }, opts ), surface( n, 3, ( u, v ) => { const [ a, y ] = shell( 1 - v * vDado ); return at( s0 + bay * u, a, y ); }, opts ) );
		wall.push( surface( n, 22, ( u, v ) => { const [ a, y ] = shell( vDado + v * ( 1 - 2 * vDado ) ); return at( s0 + bay * u, a, y ); }, opts ) );
		for ( const side of [ - 1, 1 ] ) { skirting.push( sweep( SKIRT, side, s0, s1 ) ); rail.push( sweep( RAIL, side, s0, s1 ) ); impost.push( sweep( IMPOST, side, s0, s1 ) ); }
		// A rib where two bays meet: 44 cm at the wall, 28 cm at its face, 16 cm proud. Its sides are splayed.
		if ( k > 0 ) for ( const [ d0, w0, d1, w1 ] of [ [ 0, - 0.22, 0.16, - 0.14 ], [ 0.16, - 0.14, 0.16, 0.14 ], [ 0.16, 0.14, 0, 0.22 ] ] )
			ribs.push( surface( 2, 40, ( u, v ) => { const [ a, y ] = shell( v, d0 + ( d1 - d0 ) * u ); return at( s0 + w0 + ( w1 - w0 ) * u, a, y ); }, { face: at( s0, 0, 1.6 ) } ) );
		// A bronze bowl on the wall, one side then the other, and its light up the vault.
		const side = k % 2 ? 1 : - 1, sm = s0 + bay / 2, c = at( sm, side * ( HALF - 0.17 ), 2.05 ), R = 0.17;
		bowls.push( surface( 14, 5, ( u, v ) => { const t = u * 2 * Math.PI, e = ( 1 - v ) * Math.PI / 2; return new THREE.Vector3( c.x + R * Math.cos( e ) * Math.cos( t ), c.y - R * Math.sin( e ), c.z + R * Math.cos( e ) * Math.sin( t ) ); }, { face: c.clone().setY( c.y - 10 ) } ) );
		lensAt.push( c );
		const aim = at( sm, - side * 0.3, WALL + HALF ), d = c.distanceTo( aim ), light = new THREE.SpotLight( 0xffe2bd, 1.15 * d * d, 0, 1.3, 0.8, 2 );
		light.position.copy( c ).setY( c.y + 0.04 ); light.target.position.copy( aim ); light.target.updateMatrixWorld();
		lamps.push( light );

	}

	// The rooms' own passages (the baths' vestibule, the gallery's corridor) were dark dead ends. Now one
	// walks through them: two bowls in each.
	for ( const [ s, half ] of [ [ - 6.4, HALL.R * Math.sin( VEST.half ) ], [ - 2.6, HALL.R * Math.sin( VEST.half ) ], [ LENGTH + 2.6, HALF ], [ LENGTH + 6.6, HALF ] ] ) {

		const side = Math.round( s ) % 2 ? 1 : - 1, c = at( s, side * ( half - 0.17 ), 2.05 ), R = 0.17;
		bowls.push( surface( 14, 5, ( u, v ) => { const t = u * 2 * Math.PI, e = ( 1 - v ) * Math.PI / 2; return new THREE.Vector3( c.x + R * Math.cos( e ) * Math.cos( t ), c.y - R * Math.sin( e ), c.z + R * Math.cos( e ) * Math.sin( t ) ); }, { face: c.clone().setY( c.y - 10 ) } ) );
		lensAt.push( c );
		const aim = at( s, - side * 0.3, 4.7 ), d = c.distanceTo( aim ), light = new THREE.SpotLight( 0xffe2bd, 1.0 * d * d, 0, 1.3, 0.8, 2 );
		light.position.copy( c ).setY( c.y + 0.04 ); light.target.position.copy( aim ); light.target.updateMatrixWorld();
		lamps.push( light );

	}

	// A portal at each end: a round-headed opening 2.6 m wide in a basalt wall half a metre thick. Its
	// jambs and its arch are chamfered. `outer( u )`: the outline of what it closes on that face.
	const JAMB = 1.3, SPRING = 2.9, DEEP = 0.5, CH = 0.06;
	const arch = ( u, g ) => { const r = JAMB + g, l = u * ( 2 * SPRING + Math.PI * r ); if ( l < SPRING ) return [ - r, l ]; if ( l > SPRING + Math.PI * r ) return [ r, 2 * SPRING + Math.PI * r - l ]; const t = Math.PI - ( l - SPRING ) / r; return [ r * Math.cos( t ), SPRING + r * Math.sin( t ) ]; };
	const box = ( w, h ) => ( u ) => { const l = u * ( 2 * h + 2 * w ); return l < h ? [ - w, l ] : l > h + 2 * w ? [ w, 2 * h + 2 * w - l ] : [ l - h - w, h ]; };
	const vault = ( u ) => shell( u );
	const portal = ( s, dir, outerNear, outerFar ) => {

		// From s (the near face) to s + dir * DEEP (the far face).
		const z = ( t ) => s + dir * DEEP * t, face = { face: at( s + dir * DEEP / 2, 0, 1.5 ) }, out = [];
		const ring = ( t, outer, towards ) => surface( 72, 3, ( u, v ) => { const [ a0, y0 ] = arch( u, CH ), [ a1, y1 ] = outer( u ); return at( z( t ), a0 + ( a1 - a0 ) * v, y0 + ( y1 - y0 ) * v ); }, { face: at( z( towards ), 0, 1.5 ) } );
		out.push( ring( 0, outerNear, - 4 ), ring( 1, outerFar, 5 ) );
		for ( const [ t0, g0, t1, g1 ] of [ [ 0, CH, CH / DEEP, 0 ], [ CH / DEEP, 0, 1 - CH / DEEP, 0 ], [ 1 - CH / DEEP, 0, 1, CH ] ] )
			out.push( surface( 72, 2, ( u, v ) => { const [ a, y ] = arch( u, g0 + ( g1 - g0 ) * v ); return at( z( t0 + ( t1 - t0 ) * v ), a, y ); }, face ) );
		return merge( out );

	};
	const portals = merge( [
		portal( 0, 1, box( HALL.R * Math.sin( VEST.half ), VEST.height ), vault ), // the baths' vestibule is 3.07 m wide and 6 m high
		portal( LENGTH, - 1, box( HALF, 4.7 ), vault ), // the gallery's own corridor: 3.5 m by 4.7 m
	] );

	// The blind end of this world: a wall just behind the portal.
	const sc = cap === 'end' ? LENGTH + 0.3 : - 0.3;
	const blind = cap ? surface( 8, 10, ( u, v ) => at( sc, ( u * 2 - 1 ) * 2.4, v * 6.6 ), { face: at( LENGTH / 2, 0, 1.6 ) } ) : null;

	// The bowls' discs: they give their own light (no ambient occlusion on them, thermes/glass.js).
	const lensMaterial = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 3.6, 2.7, 1.6 ) } );
	lensMaterial.lights = false;
	const lenses = new THREE.Mesh( merge( lensAt.map( ( c ) => surface( 14, 1, ( u, v ) => new THREE.Vector3( c.x + 0.15 * v * Math.cos( u * 2 * Math.PI ), c.y - 0.012, c.z + 0.15 * v * Math.sin( u * 2 * Math.PI ) ), { face: c.clone().setY( c.y + 10 ) } ) ) ), lensMaterial );
	lenses.name = 'corridor lenses';

	// The doors: two bronze leaves in the gallery's portal, hung on its jambs. They open towards the gallery.
	const SD = LENGTH - DEEP / 2, doors = new THREE.Group(), leaves = [];
	doors.name = 'corridor doors';
	// Not baked (they move), and no live light reaches them: their shading is drawn. Dark bronze, brighter
	// where a face looks at the eye or up at the vault's light, so the bevels and the studs read.
	const bronze = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	bronze.lights = false;
	bronze.colorNode = vec3( 0.05, 0.03, 0.013 ).mul( normalView.z.abs().pow( 3 ).mul( 0.85 ).add( normalWorld.y.max( 0 ).mul( 1.6 ) ).add( 0.15 ) );
	for ( const side of [ - 1, 1 ] ) {

		const hinge = new THREE.Group(), [ , , tx, tz ] = line( SD );
		hinge.position.copy( at( SD, side * JAMB, 0 ) );
		// The leaf's own frame: x across the opening towards its middle, z along the corridor.
		hinge.rotation.y = Math.atan2( - side * tx, - side * tz );
		// A leaf: a panel 1.3 m wide that follows the arch, 6 cm thick, a raised field on each face.
		const top = ( x ) => SPRING + Math.sqrt( Math.max( 0, JAMB * JAMB - ( JAMB - x ) * ( JAMB - x ) ) );
		const panel = ( inset, thick ) => merge( [ - 1, 1 ].map( ( f ) => surface( 10, 14, ( u, v ) => { const x = inset + ( JAMB - 2 * inset ) * u; return new THREE.Vector3( x, inset + ( top( x ) - 2 * inset ) * v, f * thick ); }, { face: new THREE.Vector3( JAMB / 2, 2, f * 10 ) } ) ) );
		// Its free edge and its top have their thickness too: open, a leaf is seen edge on.
		const edges = [ surface( 1, 14, ( u, v ) => new THREE.Vector3( JAMB, v * top( JAMB ), ( u * 2 - 1 ) * 0.03 ), { face: new THREE.Vector3( JAMB + 10, 2, 0 ) } ), surface( 10, 1, ( u, v ) => new THREE.Vector3( JAMB * u, top( JAMB * u ), ( v * 2 - 1 ) * 0.03 ), { face: new THREE.Vector3( JAMB / 2, 100, 0 ) } ) ];
		// Round the raised field, a bevel; on the leaf's frame, a row of studs.
		const round = ( u, i ) => { const q = u * 4, k = Math.min( 3, Math.floor( q ) ), f = q - k, x0 = i, x1 = JAMB - i; return k === 0 ? [ x0 + ( x1 - x0 ) * f, i ] : k === 1 ? [ x1, i + ( top( x1 ) - 2 * i ) * f ] : k === 2 ? [ x1 - ( x1 - x0 ) * f, top( x1 - ( x1 - x0 ) * f ) - i ] : [ x0, top( x0 ) - i - ( top( x0 ) - 2 * i ) * f ]; };
		const bevels = [ - 1, 1 ].map( ( f ) => surface( 64, 1, ( u, v ) => { const [ xa, ya ] = round( u, 0.1 ), [ xb, yb ] = round( u, 0.19 ); return new THREE.Vector3( xa + ( xb - xa ) * v, ya + ( yb - ya ) * v, f * ( 0.03 + 0.04 * v ) ); }, { face: new THREE.Vector3( JAMB / 2, 2, f * 10 ) } ) );
		const studs = [ - 1, 1 ].flatMap( ( f ) => [ 0.35, 1.0, 1.65, 2.3, 2.85 ].flatMap( ( y ) => [ 0.05, JAMB - 0.05 ].map( ( x ) => surface( 8, 3, ( u, v ) => { const e = v * Math.PI / 2, t = u * 2 * Math.PI; return new THREE.Vector3( x + 0.045 * Math.cos( e ) * Math.cos( t ), y + 0.045 * Math.cos( e ) * Math.sin( t ), f * ( 0.03 + 0.045 * Math.sin( e ) ) ); }, { face: new THREE.Vector3( x, y, f * 10 ) } ) ) ) );
		const leaf = new THREE.Mesh( merge( [ panel( 0, 0.03 ), panel( 0.19, 0.07 ), ...bevels, ...studs, ...edges ] ), bronze );
		leaf.castShadow = true;
		hinge.add( leaf );
		hinge.userData.side = side;
		doors.add( hinge ); leaves.push( hinge );

	}

	let open = 0, last = null; // last: how far along the walker was, to know which side of the doors it is on
	const rest = leaves.map( ( h ) => h.rotation.y );
	const set = ( o ) => { open = Math.max( 0, Math.min( 1, o ) ); const e = open * open * ( 3 - 2 * open ); leaves.forEach( ( h, i ) => { h.rotation.y = rest[ i ] + h.userData.side * e * 1.75; } ); };

	// How far along, and how far to the side, a point of the floor is.
	const p2 = new THREE.Vector3();
	function where( p ) {

		const x = p.x + origin.x, z = p.z + origin.z;
		if ( z <= Z0 + LEAD ) return x < RADIUS ? [ z - Z0, x ] : [ LEAD + ARC + ( Z0 + LEAD - z ), - ( x - 2 * RADIUS ) ];
		const dx = x - RADIUS, dz = z - ( Z0 + LEAD ), f = Math.atan2( dz, - dx );
		return [ LEAD + f * RADIUS, RADIUS - Math.hypot( dx, dz ) ];

	}

	return {
		parts: { corridorFloor: merge( floor ), corridorRunner: merge( runner ), corridorDado: merge( dado ), corridorWall: merge( wall ), corridorSkirting: merge( skirting ), corridorRail: merge( rail ), corridorImpost: merge( impost ), corridorRibs: merge( ribs ), corridorPortals: portals, corridorBowls: merge( bowls ), ...( blind ? { corridorBlind: blind } : {} ) },
		use: { corridorFloor: 'cream', corridorRunner: 'verde', corridorDado: 'marble', corridorWall: 'travertineDamp', corridorSkirting: 'basalt', corridorRail: 'marble', corridorImpost: 'marble', corridorRibs: 'basalt', corridorPortals: 'basalt', corridorBowls: 'bronze', corridorBlind: 'basalt' },
		lamps, lenses, length: LENGTH, at,
		// Where to draw it from once, at load, so its shaders are compiled before a visitor comes: [ place, look at ].
		warm: [ 1, LENGTH / 2 - 2, LENGTH / 2 + 2, LENGTH - 6 ].map( ( s ) => [ at( s, 0, 1.7 ), at( s + ( s < LENGTH / 2 ? 6 : - 6 ), 0, 1.9 ) ] ),
		doors: { group: doors, set, get open() { return open; }, at: SD },
		// How far along a point is, m; null when it is not in the corridor.
		along: ( p ) => { const [ s, a ] = where( p ); return s < - 1 || s > LENGTH + 1 || Math.abs( a ) > HALF + 0.6 ? null : s; },
		// Holds a point between the walls (and before the doors while they are shut). False when the point is not in the corridor.
		keep( p, from = - 0.6, to = LENGTH + 0.6 ) {

			let [ s, a ] = where( p );
			if ( s < from || s > to || Math.abs( a ) > HALF + 1.2 ) return false;
			// Shut doors hold the walker on its side of them.
			if ( open < 0.85 && last !== null ) { if ( last < SD && s > SD - 0.55 ) s = SD - 0.55; else if ( last > SD && s < SD + 0.55 ) s = SD + 0.55; }
			last = s;
			const inPortal = s < DEEP + BODY || s > LENGTH - DEEP - BODY, half = ( inPortal ? JAMB : HALF - 0.16 ) - BODY;
			at( s, Math.max( - half, Math.min( half, a ) ), 0, p2 );
			p.x = p2.x; p.z = p2.z;
			return true;

		},
	};

}
