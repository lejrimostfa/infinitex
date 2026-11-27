// The baths' fountain, at the middle of the pool: bronze, in two tiers.
//   plinth   a stepped drum that rises out of the pool
//   stems    two balusters
//   bowls    two shallow basins with scalloped rims (12 and 8 lobes): water
//            brims over at the low point of each lobe
//   finial   a bud on top, where the water wells up
// And its water:
//   basins   a disc of water in each bowl, rippled
//   falls    from each lobe of a bowl a thin sheet of water down to the next
//            level, on the arc a falling drop follows: a glassy sheet at the
//            lip, then threads, then beads (streamMaterial)
//   splash   drops thrown up where each fall lands (createSplash)
//   impacts  where the lower streams meet the pool: rings spread from there
//            over the pool, and the water is white with foam (the pool's
//            material reads `impacts`, see ripples())
// Heights are world heights; the pool's bottom is at -poolDepth and its
// water at WATER.
//
// Event bus: none. The streams read the shared clock (src/core/clock.js).

import * as THREE from 'three/webgpu';
import { attribute, cameraWorldMatrix, cos, exp, float, hash, instanceIndex, int, mix, mx_noise_float, normalView, positionLocal, positionViewDirection, positionWorld, sin, smoothstep, step, transformNormalToView, uniformArray, uv, vec2, vec3 } from 'three/tsl';
import { ixTime } from '../../src/core/clock.js';

export const WATER = - 0.18;
// [ radius, height above the pool's bottom, depth of the scallop there ]
const PROFILE = [
	[ 1.5, 0, 0 ], [ 1.5, 0.9, 0 ], [ 1.38, 1.0, 0 ], [ 1.38, 1.32, 0 ], [ 1.1, 1.42, 0 ], [ 0.62, 1.5, 0 ], // plinth
	[ 0.4, 1.62, 0 ], [ 0.34, 1.8, 0 ], [ 0.52, 2.15, 0 ], [ 0.44, 2.5, 0 ], [ 0.3, 2.72, 0 ], [ 0.36, 2.84, 0 ], // lower stem
	[ 0.9, 2.92, 0.02 ], [ 1.7, 3.08, 0.05 ], [ 2.05, 3.28, 0.08 ], [ 2.12, 3.36, 0.08 ], [ 2.04, 3.38, 0.08 ], // lower bowl, outside and rim
	[ 1.6, 3.2, 0.04 ], [ 0.6, 3.08, 0 ], [ 0.34, 3.12, 0 ], // its dish
	[ 0.28, 3.4, 0 ], [ 0.4, 3.75, 0 ], [ 0.3, 4.1, 0 ], [ 0.24, 4.3, 0 ], [ 0.3, 4.4, 0 ], // upper stem
	[ 0.55, 4.46, 0.03 ], [ 0.95, 4.6, 0.07 ], [ 1.02, 4.68, 0.08 ], [ 0.96, 4.7, 0.08 ], // upper bowl
	[ 0.7, 4.56, 0.03 ], [ 0.26, 4.5, 0 ], [ 0.2, 4.62, 0 ], // its dish
	[ 0.16, 4.8, 0 ], [ 0.26, 4.98, 0 ], [ 0.22, 5.16, 0 ], [ 0.08, 5.34, 0 ], [ 0.02, 5.42, 0 ], // finial
];
const LOWER = { lobes: 12, rim: 2.12, lip: 3.3, from: 12, to: 17 }, UPPER = { lobes: 8, rim: 1.02, lip: 4.62, from: 25, to: 29 };

// Radius at angle a for the profile's point j: the bowls are scalloped, the lobes' low points between them.
const radius = ( j, a ) => { const [ r, , d ] = PROFILE[ j ], lobes = j >= UPPER.from ? UPPER.lobes : LOWER.lobes; return r * ( 1 + d * Math.cos( lobes * a ) ); };

export function buildFountain( poolDepth ) {

	const NU = 96, pos = [], uvs = [], index = [];
	let run = 0;
	PROFILE.forEach( ( [ r, h ], j ) => {

		if ( j > 0 ) run += Math.hypot( r - PROFILE[ j - 1 ][ 0 ], h - PROFILE[ j - 1 ][ 1 ] );
		for ( let i = 0; i <= NU; i ++ ) {

			const a = i / NU * 2 * Math.PI, rr = radius( j, a );
			pos.push( rr * Math.sin( a ), h - poolDepth, rr * Math.cos( a ) ); uvs.push( a * Math.max( r, 0.3 ), run );

		}

	} );
	for ( let j = 0; j < PROFILE.length - 1; j ++ ) for ( let i = 0; i < NU; i ++ ) {

		const k = j * ( NU + 1 ) + i;
		index.push( k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1 );

	}

	const solid = new THREE.BufferGeometry();
	solid.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	solid.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	solid.setIndex( index );
	solid.computeVertexNormals();
	// Faces look away from the axis (checked on the plinth's side).
	if ( solid.attributes.normal.getX( Math.round( NU / 4 ) ) < 0 ) { solid.setIndex( index.reverse() ); solid.computeVertexNormals(); }

	// Where the water leaves each bowl (the low point of each lobe) and where it lands.
	const falls = [], impacts = [];
	const add = ( tier, landY ) => {

		for ( let i = 0; i < tier.lobes; i ++ ) {

			const a = ( i + 0.5 ) / tier.lobes * 2 * Math.PI, r0 = tier.rim * ( 1 - 0.08 ), y0 = tier.lip - poolDepth;
			const fall = Math.sqrt( 2 * ( y0 - landY ) / 9.81 ), reach = 0.55 * fall; // leaves at 0.55 m/s
			falls.push( { a, r0, y0, fall, landY } );
			if ( landY === WATER ) impacts.push( [ ( r0 + reach ) * Math.sin( a ), ( r0 + reach ) * Math.cos( a ) ] );

		}

	};
	add( LOWER, WATER ); add( UPPER, 3.2 - poolDepth );

	// The falls: one ribbon each, along the arc of a falling drop. A sheet as
	// wide as the lobe's lip where it leaves, drawn in by surface tension as
	// it falls. uv: x across (-1 to 1), y the time since the water left (s);
	// `fall`: ( its whole time of fall, a seed ).
	const sp = [], su = [], sf = [], si = [];
	falls.forEach( ( f, n ) => {

		const base = sp.length / 3, RINGS = 22, SEG = 6, out = [ Math.sin( f.a ), Math.cos( f.a ) ];
		const lip = 0.5 * f.r0 * Math.PI / ( f.landY === WATER ? LOWER.lobes : UPPER.lobes ); // half the lip's width
		for ( let k = 0; k <= RINGS; k ++ ) {

			const t = f.fall * k / RINGS, r = f.r0 + 0.55 * t, y = f.y0 - 4.905 * t * t;
			const drawn = Math.min( 1, t / 0.22 ), half = lip * ( 1 - 0.72 * drawn * drawn * ( 3 - 2 * drawn ) );
			for ( let s = 0; s <= SEG; s ++ ) {

				const x = s / SEG * 2 - 1, bow = ( 1 - x * x ) * 0.03; // a little bowed outwards
				sp.push( ( r + bow ) * out[ 0 ] + out[ 1 ] * x * half, y, ( r + bow ) * out[ 1 ] - out[ 0 ] * x * half ); su.push( x, t ); sf.push( f.fall, n * 7.31 );

			}

		}

		for ( let k = 0; k < RINGS; k ++ ) for ( let s = 0; s < SEG; s ++ ) { const q = base + k * ( SEG + 1 ) + s; si.push( q, q + 1, q + SEG + 2, q, q + SEG + 2, q + SEG + 1 ); }

	} );

	const streams = new THREE.BufferGeometry();
	streams.setAttribute( 'position', new THREE.Float32BufferAttribute( sp, 3 ) );
	streams.setAttribute( 'uv', new THREE.Float32BufferAttribute( su, 2 ) );
	streams.setAttribute( 'fall', new THREE.Float32BufferAttribute( sf, 2 ) );
	streams.setIndex( si );
	streams.computeVertexNormals();
	return { solid, streams, impacts, landings: falls.map( ( f ) => [ ( f.r0 + 0.55 * f.fall ) * Math.sin( f.a ), f.landY, ( f.r0 + 0.55 * f.fall ) * Math.cos( f.a ) ] ), basins: [ { r: 1.75, y: 3.17 - poolDepth }, { r: 0.8, y: 4.58 - poolDepth } ] };

}

// Ripples of the pool as a world-space slope ( dh/dx, dh/dz ) and the foam,
// at the pixel: rings that spread from each impact and fade over 3 m, on a
// slow swell that never quite stops.
export function ripples( impacts ) {

	const p = positionWorld.xz, t = ixTime;
	let slope = vec2( cos( p.x.mul( 1.7 ).add( p.y.mul( 0.9 ) ).add( t.mul( 0.8 ) ) ).mul( 0.03 ), cos( p.y.mul( 2.3 ).sub( p.x.mul( 0.6 ) ).add( t.mul( 0.6 ) ) ).mul( 0.03 ) );
	let foam = float( 0 );
	for ( const [ x, z ] of impacts ) {

		const d = p.sub( vec2( x, z ) ), r = d.length().max( 0.02 );
		const ring = cos( r.mul( 13 ).sub( t.mul( 7 ) ) ).mul( exp( r.mul( - 0.55 ) ) ).mul( 0.32 );
		slope = slope.add( d.div( r ).mul( ring ) );
		foam = foam.add( exp( r.div( 0.34 ).pow( 2 ).negate() ) );

	}

	return { slope, foam: foam.mul( mx_noise_float( vec3( p.mul( 14 ), t.mul( 3 ) ) ).mul( 0.5 ).add( 0.75 ) ).clamp( 0, 1 ) };

}

// Puts ripples and foam on a water material (a level surface).
export function rippled( material, impacts ) {

	const { slope, foam } = ripples( impacts );
	material.normalNode = transformNormalToView( vec3( slope.x.negate(), 1, slope.y.negate() ).normalize() );
	material.colorNode = mix( material.colorNode ?? vec3( 0.01, 0.03, 0.03 ), vec3( 0.75, 0.82, 0.82 ), foam );
	material.opacityNode = mix( float( material.opacity ), float( 0.95 ), foam );
	material.roughnessNode = mix( float( 0.03 ), float( 0.6 ), foam );
	return material;

}

// The falling water. What a thin sheet of water does as it falls:
//   sheet    whole and glassy at the lip
//   strands  it gathers into threads (more of them, thinner, lower down)
//   drops    the threads break into beads before they land
// The pattern is a function of ( time since the water left - clock ): a
// feature then moves down at the speed of a falling drop, faster and faster,
// instead of sliding at one speed.
// Coverage is stochastic (alpha hash): with the temporal filter the water is
// soft and see-through, with no sorting. It takes its light from the hall
// (the probe): bright glints where a strand turns towards a window.
export function streamMaterial( probe = null ) {

	const material = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	const x = uv().x, t = uv().y, total = attribute( 'fall', 'vec2' ).x, seed = attribute( 'fall', 'vec2' ).y;
	const along = t.div( total ); // 0 at the lip, 1 at the landing
	const moving = t.sub( ixTime );
	// Threads: finer and more numerous as the sheet falls.
	const strands = mx_noise_float( vec3( x.mul( along.mul( 7 ).add( 2.5 ) ).add( seed ), moving.mul( 5 ), seed ) ).mul( 0.5 ).add( 0.5 );
	// Beads: a quick grain along the fall, only low down.
	const beads = mx_noise_float( vec3( x.mul( 9 ).add( seed ), moving.mul( 34 ), seed.add( 3 ) ) ).mul( 0.5 ).add( 0.5 );
	const whole = smoothstep( float( 0.05 ), float( 0.4 ), along ).oneMinus(); // the glassy sheet at the lip
	const broken = smoothstep( float( 0.55 ), float( 0.95 ), along );
	const edge = x.mul( x ).oneMinus().pow( 0.6 );
	const cover = mix( strands.mul( 1.5 ).sub( 0.32 ), float( 0.85 ), whole ).mul( mix( float( 1 ), beads.mul( 1.7 ).sub( 0.3 ), broken ) ).mul( edge ).mul( along.mul( 0.35 ).oneMinus() );
	material.opacityNode = cover.clamp( 0, 1 );
	material.alphaHash = true;
	// Light: a dim body, bright where the strand's side catches the hall.
	const glint = strands.sub( 0.5 ).abs().mul( 2 ).oneMinus().pow( 3 );
	const body = vec3( 0.2, 0.26, 0.28 );
	if ( probe ) {

		const tilt = vec3( strands.sub( 0.5 ).mul( 1.4 ), 0.3, beads.sub( 0.5 ).mul( 0.6 ) );
		const seen = positionViewDirection.negate().reflect( normalView.add( tilt ).normalize() ).transformDirection( cameraWorldMatrix );
		material.colorNode = body.mul( 0.5 ).add( probe.sample( seen, float( 0.12 ) ).mul( 0.9 ) ).add( vec3( 0.7, 0.78, 0.8 ).mul( glint ).mul( 0.5 ) );

	} else material.colorNode = body.add( vec3( 0.7, 0.78, 0.8 ).mul( glint ) );
	// The sheet shivers.
	material.positionNode = positionLocal.add( vec3( sin( moving.mul( 9 ).add( seed ) ), 0, cos( moving.mul( 7 ).add( seed ) ) ).mul( along.mul( 0.012 ) ) );
	return material;

}

// The splash: drops thrown up where each fall lands, on short arcs, again
// and again. `landings`: [ x, y, z ] of each. One small sprite a drop; where
// it is follows from the clock alone.
export function createSplash( landings, perFall = 16 ) {

	const count = landings.length * perFall;
	const where = uniformArray( landings.map( ( p ) => new THREE.Vector3( ...p ) ), 'vec3' );
	const i = float( instanceIndex ), h = ( k ) => hash( i.mul( 5 ).add( k ) );
	const at = where.element( int( i.div( perFall ).floor() ) );
	const life = h( 0 ).mul( 0.25 ).add( 0.3 ); // seconds in the air
	const age = ixTime.div( life ).add( h( 1 ) ).fract().mul( life );
	const turn = h( 2 ).mul( 2 * Math.PI ), speed = h( 3 ).mul( 0.7 ).add( 0.25 ), up = h( 4 ).mul( 1.1 ).add( 0.9 );
	const place = at.add( vec3( sin( turn ).mul( speed ).mul( age ), up.mul( age ).sub( age.mul( age ).mul( 4.905 ) ), cos( turn ).mul( speed ).mul( age ) ) );
	const material = new THREE.SpriteNodeMaterial();
	material.positionNode = place;
	material.scaleNode = h( 3 ).mul( 0.014 ).add( 0.008 );
	material.colorNode = vec3( 0.75, 0.82, 0.84 ).mul( h( 4 ).mul( 0.6 ).add( 0.5 ) );
	// Round, and gone when it falls back under the surface it rose from.
	material.opacityNode = uv().sub( 0.5 ).length().mul( 2 ).oneMinus().mul( 2 ).clamp( 0, 1 ).mul( step( 0, place.y.sub( at.y ).add( 0.01 ) ) );
	material.alphaTest = 0.5;
	const mesh = new THREE.InstancedMesh( new THREE.PlaneGeometry( 1, 1 ), material, count );
	mesh.name = 'splash';
	mesh.frustumCulled = false;
	mesh.userData.noFocus = true;
	return mesh;

}
