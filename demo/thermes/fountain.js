// The baths' fountain, at the middle of the pool: bronze, in two tiers.
//   plinth   a stepped drum that rises out of the pool
//   stems    two balusters
//   bowls    two shallow basins with scalloped rims (12 and 8 lobes): water
//            brims over at the low point of each lobe
//   finial   a bud on top, where the water wells up
// And its water:
//   basins   a disc of water in each bowl, rippled
//   veils    under each bowl a skirt of water all the way round its rim,
//            down to the next level: a clear sheet that bends the picture
//            behind it, then tears into strands and beads (streamMaterial)
//   splash   drops thrown up where each fall lands (createSplash)
//   impacts  where the lower streams meet the pool: rings spread from there
//            over the pool, and the water is white with foam (the pool's
//            material reads `impacts`, see ripples())
// Heights are world heights; the pool's bottom is at -poolDepth and its
// water at WATER.
//
// Event bus: none. The streams read the shared clock (src/core/clock.js).

import * as THREE from 'three/webgpu';
import { atan, attribute, cameraWorldMatrix, cos, exp, float, hash, instanceIndex, int, mix, mx_noise_float, normalView, positionViewDirection, positionWorld, screenUV, sin, smoothstep, step, transformNormalToView, uniformArray, uv, vec2, vec3, viewportSharedTexture } from 'three/tsl';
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
	const falls = [], impacts = [], tiers = [];
	const add = ( tier, landY ) => {

		for ( let i = 0; i < tier.lobes; i ++ ) {

			// The water pours hardest from the tip of each lobe.
			const a = i / tier.lobes * 2 * Math.PI, r0 = tier.rim * 1.08, y0 = tier.lip - poolDepth;
			const fall = Math.sqrt( 2 * ( y0 - landY ) / 9.81 ), reach = 0.55 * fall; // leaves at 0.55 m/s
			falls.push( { a, r0, y0, fall, landY } );
			if ( landY === WATER ) impacts.push( [ ( r0 + reach ) * Math.sin( a ), ( r0 + reach ) * Math.cos( a ) ] );

		}
		tiers.push( { ...tier, y0: tier.lip - poolDepth, landY, fall: Math.sqrt( 2 * ( tier.lip - poolDepth - landY ) / 9.81 ) } );

	};
	add( LOWER, WATER ); add( UPPER, 3.2 - poolDepth );

	// The veils: under each bowl one skirt of water all the way round, from
	// the scalloped rim down along the arc of a falling drop. uv: x the place
	// round the rim counted in lobes (a whole number at each tip), y the time
	// since the water left the rim (s). `fall`: ( the whole time of fall, a seed ).
	const sp = [], su = [], sf = [], si = [];
	tiers.forEach( ( tier, n ) => {

		const base = sp.length / 3, NA = 192, RINGS = 26;
		for ( let k = 0; k <= RINGS; k ++ ) {

			const t = tier.fall * k / RINGS, y = tier.y0 - 4.905 * t * t;
			for ( let i = 0; i <= NA; i ++ ) {

				const a = i / NA * 2 * Math.PI, r = tier.rim * ( 1 + 0.08 * Math.cos( tier.lobes * a ) ) + 0.55 * t;
				sp.push( r * Math.sin( a ), y, r * Math.cos( a ) ); su.push( i / NA * tier.lobes, t ); sf.push( tier.fall, n * 7.31 + 1 );

			}

		}

		for ( let k = 0; k < RINGS; k ++ ) for ( let i = 0; i < NA; i ++ ) { const q = base + k * ( NA + 1 ) + i; si.push( q, q + 1, q + NA + 2, q, q + NA + 2, q + NA + 1 ); }

	} );

	const streams = new THREE.BufferGeometry();
	streams.setAttribute( 'position', new THREE.Float32BufferAttribute( sp, 3 ) );
	streams.setAttribute( 'uv', new THREE.Float32BufferAttribute( su, 2 ) );
	streams.setAttribute( 'fall', new THREE.Float32BufferAttribute( sf, 2 ) );
	streams.setIndex( si );
	streams.computeVertexNormals();
	// Where each veil lands: a scalloped ring (its mean radius, its lobes, its height).
	const rings = tiers.map( ( tier ) => ( { radius: tier.rim + 0.55 * tier.fall, lobes: tier.lobes, y: tier.landY } ) );
	return { solid, streams, impacts, rings, landings: falls.map( ( f ) => [ ( f.r0 + 0.55 * f.fall ) * Math.sin( f.a ), f.landY, ( f.r0 + 0.55 * f.fall ) * Math.cos( f.a ) ] ), basins: [ { r: 1.75, y: 3.17 - poolDepth, ring: { radius: rings[ 1 ].radius, lobes: rings[ 1 ].lobes } }, { r: 0.8, y: 4.58 - poolDepth, ring: { radius: 0.12, lobes: 0 } } ] };

}

// What the falling veil does to the water it lands on, at the pixel: the
// slope of the surface ( dh/dx, dh/dz ) and the foam.
//   rings   waves leave the landing line both ways, inwards to the stem and
//           outwards over the pool, and die out over a few metres. Taller
//           under each lobe's tip, where more water falls.
//   chop    right under the fall the surface is beaten: a quick, rough slope
//   foam    a white band on the landing line, boiling, and streaks of it
//           that the rings carry outwards and that fade
//   swell   a slow movement that never quite stops, far from the fountain
// `ring`: { radius, lobes } of the landing line, round the y axis. `position`: the fragment in the
// room's own frame (temple/roomkit.js roomFrame; default the world's).
export function ripples( ring, position = positionWorld ) {

	const p = position.xz, t = ixTime;
	const r = p.length().max( 0.02 ), out = p.div( r ), turn = atan( p.x, p.y ).mul( ring.lobes );
	const tip = cos( turn ).mul( 0.5 ).add( 0.5 ); // 1 under a lobe's tip
	const d = r.sub( float( ring.radius ).mul( cos( turn ).mul( 0.068 ).add( 1 ) ) ); // metres outside the landing line
	const away = d.abs(), side = d.sign();
	const strength = tip.mul( 0.7 ).add( 0.5 );
	// Two trains of rings (their beat is not regular), moving away from the line.
	const train = cos( away.mul( 15 ).sub( t.mul( 8.5 ) ) ).mul( 0.6 ).add( cos( away.mul( 9 ).sub( t.mul( 6 ) ).add( turn ) ).mul( 0.4 ) );
	const rings = train.mul( exp( away.mul( - 0.55 ) ) ).mul( 0.34 ).mul( strength ).mul( side );
	const beaten = exp( away.div( 0.28 ).pow( 2 ).negate() ).mul( strength );
	const chop = vec2( mx_noise_float( vec3( p.mul( 16 ), t.mul( 5 ) ) ), mx_noise_float( vec3( p.mul( 16 ).add( 7 ), t.mul( 5 ) ) ) ).mul( beaten ).mul( 0.7 );
	const swell = vec2( cos( p.x.mul( 1.7 ).add( p.y.mul( 0.9 ) ).add( t.mul( 0.8 ) ) ), cos( p.y.mul( 2.3 ).sub( p.x.mul( 0.6 ) ).add( t.mul( 0.6 ) ) ) ).mul( 0.03 );
	const slope = out.mul( rings ).add( chop ).add( swell );
	// Foam: the boil on the line, and what drifts off it.
	const boil = exp( away.div( tip.mul( 0.14 ).add( 0.1 ) ).pow( 2 ).negate() ).mul( mx_noise_float( vec3( p.mul( 20 ), t.mul( 4 ) ) ).mul( 0.5 ).add( 0.7 ) );
	const drift = exp( d.max( 0 ).mul( - 1.3 ) ).mul( smoothstep( float( 0.15 ), float( 0.55 ), mx_noise_float( vec3( out.mul( r.sub( t.mul( 0.5 ) ) ).mul( 5 ), turn.mul( 0.3 ) ) ) ) ).mul( strength ).mul( 0.55 ).mul( step( 0, d ) );
	return { slope, foam: boil.add( drift ).clamp( 0, 1 ) };

}

// Puts the ripples and the foam on a water material (a level surface).
export function rippled( material, ring, position = positionWorld ) {

	const { slope, foam } = ripples( ring, position );
	material.normalNode = transformNormalToView( vec3( slope.x.negate(), 1, slope.y.negate() ).normalize() );
	material.colorNode = mix( material.colorNode ?? vec3( 0.01, 0.03, 0.03 ), vec3( 0.72, 0.8, 0.8 ), foam );
	material.opacityNode = mix( float( material.opacity ), float( 0.96 ), foam );
	material.roughnessNode = mix( float( 0.03 ), float( 0.7 ), foam );
	// The water takes no baked light (it only mirrors the hall), so foam, which
	// is matte, would stay black: it is given the hall's dim light here.
	material.emissiveNode = vec3( 0.34, 0.39, 0.4 ).mul( foam );
	return material;

}

// The falling water: a veil all round each bowl. What a thin sheet of
// water does as it falls:
//   veil     whole and clear under the rim, thicker under each lobe's tip.
//            Clear water is seen by what it does to the picture behind it:
//            it bends it (the hall is read from the frame already drawn,
//            displaced by the sheet's own waviness) and it mirrors the hall
//            at a slant (Fresnel, the probe).
//   tears    lower down the sheet thins, opens between the lobes, and
//            gathers into strands under the tips
//   beads    the strands break into drops; broken water is full of air: white
// The pattern is a function of ( time since the water left - clock ), so a
// feature moves down at the speed of a falling drop, faster and faster.
// Drawn after the opaque scene (it reads it), as the aquarium's pane is.
export function streamMaterial( probe = null ) {

	const material = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide, transparent: true, depthWrite: false } );
	const u = uv().x, t = uv().y, total = attribute( 'fall', 'vec2' ).x, seed = attribute( 'fall', 'vec2' ).y;
	const along = t.div( total ); // 0 at the rim, 1 at the landing
	const moving = t.sub( ixTime );
	const tip = cos( u.mul( 2 * Math.PI ) ).mul( 0.5 ).add( 0.5 ); // 1 under a lobe's tip, 0 between two
	// The sheet's waviness: long folds that run down it, finer strands lower.
	const folds = mx_noise_float( vec3( u.mul( 2.2 ).add( seed ), moving.mul( 2.2 ), seed ) );
	// (The same count of strands all the way down: a count that grew with the
	// fall sheared the pattern into slanted feathers.)
	const strands = mx_noise_float( vec3( u.mul( 7 ).add( seed ), moving.mul( 3.5 ), seed.add( 2 ) ) ).mul( 0.6 ).add( mx_noise_float( vec3( u.mul( 19 ).add( seed ), moving.mul( 6 ), seed.add( 4 ) ) ).mul( 0.4 ) ).mul( 0.5 ).add( 0.5 );
	const beads = mx_noise_float( vec3( u.mul( 22 ).add( seed ), moving.mul( 30 ), seed.add( 5 ) ) ).mul( 0.5 ).add( 0.5 );
	// How much water is here: all round under the rim, then only under the tips, in strands, then beads.
	const thin = smoothstep( float( 0.18 ), float( 0.75 ), along );
	const sheet = tip.mul( 0.9 ).add( 0.55 ).sub( thin.mul( 1.0 ) ).add( strands.sub( 0.5 ).mul( thin.mul( 1.6 ).add( 0.25 ) ) );
	const broken = smoothstep( float( 0.6 ), float( 0.98 ), along );
	const cover = smoothstep( float( 0.3 ), float( 0.5 ), sheet ).mul( mix( float( 1 ), smoothstep( float( 0.35 ), float( 0.6 ), beads ), broken ) );
	// The picture behind, bent by the folds; more where the sheet is thick.
	const bend = vec2( folds, strands.sub( 0.5 ) ).mul( 0.05 ).mul( tip.mul( 0.6 ).add( 0.4 ) );
	const behind = viewportSharedTexture( screenUV.add( bend ) ).rgb;
	const cosV = normalView.dot( positionViewDirection ).abs().clamp( 0.05, 1 );
	const fresnel = cosV.oneMinus().pow( 5 ).mul( 0.98 ).add( 0.02 );
	// Air in the water: white where the sheet tears and beads, and along the strands' crests.
	const air = broken.mul( beads ).mul( 0.55 ).add( thin.mul( strands.sub( 0.5 ).abs().mul( 2 ).oneMinus().pow( 6 ) ).mul( 0.18 ) ).clamp( 0, 1 );
	let colour = behind.mul( vec3( 0.86, 0.94, 0.95 ) ).mul( fresnel.oneMinus() );
	if ( probe ) {

		const tilt = vec3( folds.mul( 0.5 ), 0, strands.sub( 0.5 ).mul( 0.5 ) );
		const mirror = positionViewDirection.negate().reflect( normalView.add( tilt ).normalize() ).transformDirection( cameraWorldMatrix );
		const hall = probe.sample( mirror, float( 0.05 ) );
		colour = colour.add( hall.mul( fresnel.add( 0.06 ) ) );
		colour = mix( colour, hall.mul( 0.5 ).add( vec3( 0.3, 0.35, 0.36 ) ), air );

	} else colour = mix( colour, vec3( 0.7, 0.78, 0.8 ), air );
	material.colorNode = colour;
	material.opacityNode = cover.mul( 0.92 );
	return material;

}

// The splash: drops thrown up where each fall lands, on short arcs, again
// and again. `landings`: [ x, y, z ] of each. One small sprite a drop; where
// it is follows from the clock alone.
export function createSplash( landings, perFall = 30 ) {

	const count = landings.length * perFall;
	const where = uniformArray( landings.map( ( p ) => new THREE.Vector3( ...p ) ), 'vec3' );
	const i = float( instanceIndex ), h = ( k ) => hash( i.mul( 5 ).add( k ) );
	const at = where.element( int( i.div( perFall ).floor() ) );
	const life = h( 0 ).mul( 0.25 ).add( 0.3 ); // seconds in the air
	const age = ixTime.div( life ).add( h( 1 ) ).fract().mul( life );
	const turn = h( 2 ).mul( 2 * Math.PI ), speed = h( 3 ).mul( 0.9 ).add( 0.25 ), up = h( 4 ).mul( 1.4 ).add( 0.9 );
	const place = at.add( vec3( sin( turn ).mul( speed ).mul( age ), up.mul( age ).sub( age.mul( age ).mul( 4.905 ) ), cos( turn ).mul( speed ).mul( age ) ) );
	const material = new THREE.SpriteNodeMaterial();
	material.positionNode = place;
	material.scaleNode = h( 3 ).mul( 0.022 ).add( 0.012 );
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

// The mist: where a veil lands a fine spray hangs over the water, lifts and
// thins out. Soft puffs, each a sprite that grows as it rises and fades.
export function createMist( landings, perFall = 5 ) {

	const count = landings.length * perFall;
	const where = uniformArray( landings.map( ( p ) => new THREE.Vector3( ...p ) ), 'vec3' );
	const i = float( instanceIndex ), h = ( k ) => hash( i.mul( 7 ).add( k ) );
	const at = where.element( int( i.div( perFall ).floor() ) );
	const life = h( 0 ).mul( 1.2 ).add( 1.4 ), age = ixTime.div( life ).add( h( 1 ) ).fract(); // 0 to 1
	const turn = h( 2 ).mul( 2 * Math.PI );
	const place = at.add( vec3( sin( turn ).mul( age.mul( 0.25 ).add( 0.05 ) ), age.mul( 0.55 ).add( 0.04 ), cos( turn ).mul( age.mul( 0.25 ).add( 0.05 ) ) ) );
	const material = new THREE.SpriteNodeMaterial();
	material.positionNode = place;
	material.scaleNode = age.mul( 0.5 ).add( 0.22 ).mul( h( 3 ).mul( 0.5 ).add( 0.75 ) );
	material.transparent = true;
	material.depthWrite = false;
	material.colorNode = vec3( 0.55, 0.62, 0.64 );
	const soft = uv().sub( 0.5 ).length().mul( 2 ).oneMinus().clamp( 0, 1 );
	material.opacityNode = soft.mul( soft ).mul( age.oneMinus() ).mul( smoothstep( float( 0 ), float( 0.15 ), age ) ).mul( 0.07 );
	const mesh = new THREE.InstancedMesh( new THREE.PlaneGeometry( 1, 1 ), material, count );
	mesh.name = 'mist';
	mesh.frustumCulled = false;
	// In the kit's overlay pass, as the beams: in the scene pass a soft sprite
	// wrote its normal for the occlusion and came out as a dark ball.
	mesh.userData.hairStrands = true;
	mesh.userData.noFocus = true;
	return mesh;

}
