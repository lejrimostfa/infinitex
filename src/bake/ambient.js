// Baked light for a moving object: a small thing that flies through a baked
// room (the bee) cannot be baked, and the room has no other ambient light.
// So it is lit by the room's baked light around it, read again every frame.
//
//   records  each baked vertex has a position, a normal, an area and, per
//            layer, the irradiance it receives (vertexbake.js).
//   cube     the light near a point, in six directions (+x -x +y -y +z -z):
//            for each direction, the mean irradiance of the nearby surfaces
//            facing that way, weighed by their area, their nearness and how
//            squarely they face it. A surface of the object facing up sees
//            what a floor sees. A direction with no surface nearby (the
//            underside, above a floor) takes the opposite one times a
//            bounce, as light thrown back by a matt surface.
//   search   the records sit in a hash of 1 m cells. The search widens until
//            it finds enough surface, some of it on each axis, so the middle of
//            a hall still gets light from every side.
//   layers   kept apart and summed with the bake's live gain and tint, so a
//            layer dimmed live dims the object too.
//   node     the irradiance on the object's normal (an ambient cube, weights
//            the normal's squared components), as the bake's own light map.
//
// Event bus: none. The page calls update( position ) each frame.

import { Color, IrradianceNode, Vector3 } from 'three/webgpu';
import { normalWorld, step, uniform } from 'three/tsl';

const AXES = [ [ 1, 0, 0 ], [ - 1, 0, 0 ], [ 0, 1, 0 ], [ 0, - 1, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ] ];

// bake   a vertex bake that is done (createVertexBake): its records and read().
// bounce what a matt surface throws back, for a direction no surface faces.
export async function createBakedAmbient( bake, { cell = 1, enough = 2, bounce = 0.35, move = 0.03 } = {} ) {

	const { count: R, recs, mass } = bake.records;
	const names = Object.keys( bake.layers ), light = [];
	for ( let k = 0; k < names.length; k ++ ) light.push( await bake.read( k ) );

	// The records by cell.
	const key = ( x, y, z ) => `${ x },${ y },${ z }`, cells = new Map();
	for ( let r = 0; r < R; r ++ ) {

		const k = key( Math.floor( recs[ r * 8 ] / cell ), Math.floor( recs[ r * 8 + 1 ] / cell ), Math.floor( recs[ r * 8 + 2 ] / cell ) );
		let list = cells.get( k );
		if ( ! list ) cells.set( k, list = [] );
		list.push( r );

	}

	// Six colours per layer, summed into six uniforms.
	const sums = names.map( () => AXES.map( () => [ 0, 0, 0 ] ) ), weights = AXES.map( () => 0 );
	const faces = AXES.map( () => uniform( new Color( 0, 0, 0 ) ) );
	const last = new Vector3( Infinity, 0, 0 );

	function gather( p ) {

		for ( const s of sums ) for ( const c of s ) c.fill( 0 );
		weights.fill( 0 );
		const cx = Math.floor( p.x / cell ), cy = Math.floor( p.y / cell ), cz = Math.floor( p.z / cell );
		// Widen ring by ring until enough square metres face the point.
		let area = 0;
		for ( let reach = 1; reach <= 24; reach = reach < 4 ? reach + 1 : reach * 2 ) {

			for ( const s of sums ) for ( const c of s ) c.fill( 0 );
			weights.fill( 0 ); area = 0;
			const radius = reach * cell;
			for ( let x = cx - reach; x <= cx + reach; x ++ ) for ( let y = cy - reach; y <= cy + reach; y ++ ) for ( let z = cz - reach; z <= cz + reach; z ++ ) {

				const list = cells.get( key( x, y, z ) );
				if ( ! list ) continue;
				for ( const r of list ) {

					const o = r * 8, dx = recs[ o ] - p.x, dy = recs[ o + 1 ] - p.y, dz = recs[ o + 2 ] - p.z, d2 = dx * dx + dy * dy + dz * dz;
					if ( d2 > radius * radius ) continue;
					// Nearer surfaces count more; one a cell away about a quarter.
					const w0 = mass[ r ] / ( d2 + 0.25 * cell * cell );
					area += mass[ r ];
					const n = [ recs[ o + 4 ], recs[ o + 5 ], recs[ o + 6 ] ];
					for ( let a = 0; a < 6; a ++ ) {

						const f = n[ 0 ] * AXES[ a ][ 0 ] + n[ 1 ] * AXES[ a ][ 1 ] + n[ 2 ] * AXES[ a ][ 2 ];
						if ( f <= 0 ) continue;
						const w = w0 * f;
						weights[ a ] += w;
						for ( let k = 0; k < light.length; k ++ ) { const L = light[ k ], c = sums[ k ][ a ]; c[ 0 ] += L[ r * 4 ] * w; c[ 1 ] += L[ r * 4 + 1 ] * w; c[ 2 ] += L[ r * 4 + 2 ] * w; }

					}

				}

			}

			// Enough surface, and some of it on each axis (a floor alone leaves the sides black).
			if ( area >= enough && [ 0, 2, 4 ].every( ( a ) => weights[ a ] + weights[ a + 1 ] > 0 ) ) break;

		}

		for ( let a = 0; a < 6; a ++ ) if ( weights[ a ] > 0 ) for ( const s of sums ) for ( let i = 0; i < 3; i ++ ) s[ a ][ i ] /= weights[ a ];
		// A direction no surface faces: the opposite one, thrown back.
		for ( let a = 0; a < 6; a ++ ) if ( weights[ a ] === 0 ) {

			const b = a ^ 1;
			for ( const s of sums ) for ( let i = 0; i < 3; i ++ ) s[ a ][ i ] = weights[ b ] > 0 ? s[ b ][ i ] * bounce : 0;

		}

	}

	function publish() {

		for ( let a = 0; a < 6; a ++ ) {

			const c = faces[ a ].value.setRGB( 0, 0, 0 );
			names.forEach( ( name, k ) => { const { gain, tint } = bake.layers[ name ], t = tint.value, g = gain.value, s = sums[ k ][ a ]; c.r += s[ 0 ] * t.r * g; c.g += s[ 1 ] * t.g * g; c.b += s[ 2 ] * t.b * g; } );

		}

	}

	// The ambient cube on the surface's normal.
	const n = normalWorld, n2 = n.mul( n );
	const node = n2.x.mul( faces[ 1 ].add( faces[ 0 ].sub( faces[ 1 ] ).mul( step( 0, n.x ) ) ) )
		.add( n2.y.mul( faces[ 3 ].add( faces[ 2 ].sub( faces[ 3 ] ).mul( step( 0, n.y ) ) ) ) )
		.add( n2.z.mul( faces[ 5 ].add( faces[ 4 ].sub( faces[ 5 ] ).mul( step( 0, n.z ) ) ) ) );

	return {
		node,
		// Lights a material with it, in the light map slot (as the bake's own).
		applyTo( material ) { material.setupLightMap = () => new IrradianceNode( node ); material.needsUpdate = true; return material; },
		// The search runs again once the point has moved a few centimetres; the gains are read every frame.
		update( position ) {

			if ( position.distanceToSquared( last ) > move * move ) { gather( position ); last.copy( position ); }
			publish();

		},
		// The six colours now, for checks: [ [ r, g, b ] x 6 ].
		get faces() { return faces.map( ( f ) => [ f.value.r, f.value.g, f.value.b ] ); },
	};

}
