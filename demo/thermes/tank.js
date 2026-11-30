// The baths' aquarium: the water behind the curved window, and the whale.
//
// The tank is a ring sector behind the wall, from the wall's radius to 24 m
// further, open to the sky. Its things do not use the scene's lights (the
// hall's sun must not reach them, and theirs must not reach the hall).
// tankMaterial() shades them itself:
//   light     from above, dimmed by the depth under the surface (red first)
//   caustics  a moving net on what faces up
//   haze      the water's colour takes over with the length of water
//             between the eye and the thing. Seen from the hall that length
//             is the share of the view ray beyond the wall's radius.
// The whale (demo/assets/thermes/whale_humpback_01.glb, clips Swim and
// Glide) swims a slow ellipse that passes along the glass.
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cameraPosition, exp, float, max, mix, mx_worley_noise_float, normalWorld, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { HALL, WINDOW } from './building.js';
import { createSealife } from './sealife.js';
import { createWake } from './wake.js';

export const TANK = { depth: 98, floor: - 1.2, level: 24, from: WINDOW.from - 9 * Math.PI / 180, to: WINDOW.to + 9 * Math.PI / 180 };
export const time = uniform( 0 );
// Where the whale is and where it heads: what lives in the tank reacts to it
// (its shadow on the sand, the kelp it bends, the snow it drags, the fish that part).
export const whaleU = { pos: uniform( new THREE.Vector3( 0, - 100, 0 ) ), dir: uniform( new THREE.Vector3( 1, 0, 0 ) ) };
const HALF = 22; // half the length of its body, m (short of its flukes)
// Distance from a point to the whale's long axis, and the vector to that point from the axis.
export const fromWhale = ( p ) => { const d = p.sub( whaleU.pos ), along = d.dot( whaleU.dir ).clamp( - HALF, HALF ); return d.sub( whaleU.dir.mul( along ) ); };
const onRing = ( a, y, r ) => new THREE.Vector3( r * Math.sin( a ), y, r * Math.cos( a ) );

// The moving net of light under a rippled surface, 0 to about 2.
export const caustic = ( p ) => {

	const a = mx_worley_noise_float( vec3( p.x.mul( 0.42 ).add( time.mul( 0.05 ) ), p.z.mul( 0.42 ), time.mul( 0.11 ) ) );
	const b = mx_worley_noise_float( vec3( p.x.mul( 0.7 ).sub( time.mul( 0.04 ) ), p.z.mul( 0.7 ).add( 3 ), time.mul( 0.09 ).add( 5 ) ) );
	return a.mul( b ).pow( 1.4 ).mul( 7 );

};

// What the water does to a colour at this point, seen from the camera.
// The page's exposure is set for the dim hall; the tank's own light is
// brought down to sit with it.
const GAIN = 0.5;
const DEEP = vec3( 0.0, 0.014, 0.045 ), BRIGHT = vec3( 0.03, 0.24, 0.38 );
// The water's own light: brighter under the surface, and darker the further
// into the tank one looks (less of the hall's and the sky's light gets there).
// P: the fragment and E: the camera, in the room's own frame (temple/roomkit.js roomFrame).
const inward = ( P ) => P.xz.length().sub( HALL.R ).div( TANK.depth ).clamp( 0, 1 );
const hazeColour = ( P ) => mix( DEEP, BRIGHT, smoothstep( float( TANK.floor ), float( TANK.level ), P.y ) ).mul( exp( inward( P ).mul( - 2.6 ) ) );
const waterPath = ( P, E ) => {

	const rP = P.xz.length(), rC = E.xz.length();
	const share = rP.sub( HALL.R ).div( rP.sub( rC ).max( 0.01 ) ).clamp( 0, 1 );
	return positionWorld.sub( cameraPosition ).length().mul( share ); // a distance: the same in any frame

};

// `haze`: the share of the water's veil this thing takes (under 1: it stays
// readable further off, as a pale animal does against dark water). `gain`: its own brightness.
// `shadowed`: it lies under the whale's path and takes its shadow. `colour`: the share of the
// lamps' white light it takes near the glass (0: the sea's light only). `frame`: where the room stands
// (temple/roomkit.js roomFrame); by default the world's own.
export function tankMaterial( base, { caustics = 1, side = THREE.FrontSide, haze = 1, gain = 1, shadowed = false, colour = 0, frame = null } = {} ) {

	const P = frame?.position ?? positionWorld, E = frame?.eye ?? cameraPosition;
	const m = new THREE.MeshBasicNodeMaterial( { side } );
	const depth = max( float( TANK.level ).sub( P.y ), 0 );
	let sun = exp( depth.mul( vec3( 0.13, 0.05, 0.03 ) ).negate() ).mul( 1.5 ).mul( exp( inward( P ).mul( - 1.2 ) ) );
	// The display's lamps over the glass: white light on what lives near it. The sea took the
	// red out of the daylight on its way down. So a thing lit by the lamps has its colours
	// back, at the same brightness; further into the tank only the sea's blue is left.
	if ( colour > 0 ) sun = mix( sun, vec3( 1.08, 0.96, 0.8 ).mul( sun.dot( vec3( 0.2126, 0.7152, 0.0722 ) ) ), exp( P.xz.length().sub( HALL.R ).max( 0 ).div( - 18 ) ).mul( colour ) );
	const facing = normalWorld.y.mul( 0.5 ).add( 0.5 );
	// The net of light wraps round a body: full on its back, fading down its flanks.
	let lit = sun.mul( facing.mul( 0.85 ).add( 0.22 ) ).mul( caustic( P ).mul( facing.pow( 1.5 ) ).mul( caustics ).add( 1 ) );
	if ( shadowed ) {

		// Under the whale: a long soft shadow, only on what is below it.
		const off = fromWhale( P ), under = smoothstep( float( 1 ), float( 5 ), whaleU.pos.y.sub( P.y ) );
		lit = lit.mul( mix( float( 1 ), smoothstep( float( 4 ), float( 12 ), vec2( off.x, off.z ).length() ).mul( 0.6 ).add( 0.4 ), under ) );

	}

	const fog = exp( waterPath( P, E ).mul( 0.07 * haze ).negate() ).oneMinus();
	m.colorNode = mix( base.mul( lit ).mul( gain ), hazeColour( P ), fog ).mul( GAIN );
	return m;

}

// `towards`: a point the faces must look at (the normals are turned to it).
function sector( nu, nv, f, towards = null ) {

	const pos = [], index = [];
	for ( let j = 0; j <= nv; j ++ ) for ( let i = 0; i <= nu; i ++ ) pos.push( ...f( i / nu, j / nv ).toArray() );
	for ( let j = 0; j < nv; j ++ ) for ( let i = 0; i < nu; i ++ ) { const k = j * ( nu + 1 ) + i; index.push( k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1 ); }
	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setIndex( index );
	g.computeVertexNormals();
	if ( towards ) {

		const p = new THREE.Vector3().fromBufferAttribute( g.attributes.position, 0 ), n = new THREE.Vector3().fromBufferAttribute( g.attributes.normal, 0 );
		if ( n.dot( towards.clone().sub( p ) ) < 0 ) { g.setIndex( index.reverse() ); g.computeVertexNormals(); }

	}

	return g;

}

// scene: what the tank's group is added to (a scene, or a room's group). frame: where the room stands
// (temple/roomkit.js roomFrame): the tank's shaders read positions in the room's own frame.
export async function createTank( { scene, frame = null } ) {

	const P = frame?.position ?? positionWorld, E = frame?.eye ?? cameraPosition;
	const shade = ( base, o = {} ) => tankMaterial( base, frame ? { ...o, frame } : o );
	const group = new THREE.Group();
	group.name = 'tank';
	scene.add( group );
	const { R } = HALL, { depth, floor, level, from, to } = TANK, span = to - from;
	const dune = ( x, z ) => floor + 0.5 * Math.sin( x * 0.21 + 1 ) * Math.cos( z * 0.17 ) + 0.18 * Math.sin( x * 0.9 + z * 0.7 );
	const add = ( geometry, material ) => { const m = new THREE.Mesh( geometry, material ); m.frustumCulled = false; group.add( m ); return m; };
	const two = { side: THREE.DoubleSide };

	// Sand with dunes, a little ripple in its colour.
	const sandBase = vec3( 0.78, 0.7, 0.52 ).mul( mx_worley_noise_float( vec3( P.x.mul( 1.3 ), P.z.mul( 3.1 ), 0 ) ).mul( 0.25 ).add( 0.8 ) );
	add( sector( 96, 40, ( u, v ) => { const p = onRing( from + u * span, 0, R + 0.06 + v * ( depth - 0.06 ) ); p.y = dune( p.x, p.z ); return p; }, new THREE.Vector3( 0, 1000, 0 ) ), shade( sandBase, { ...two, caustics: 1.5, shadowed: true } ) );
	// The far wall and the ends: dark rock that the haze swallows.
	const rock = shade( vec3( 0.16, 0.17, 0.16 ), { caustics: 0, ...two } );
	add( sector( 48, 8, ( u, v ) => onRing( from + u * span, floor - 1 + v * ( level - floor + 1 ), R + depth ) ), rock );
	for ( const a of [ from, to ] ) add( sector( 8, 8, ( u, v ) => onRing( a, floor - 1 + v * ( level - floor + 1 ), R + 0.06 + u * ( depth - 0.06 ) ) ), rock );
	// Under the window's sill and over its head, the wall's back.
	add( sector( 48, 2, ( u, v ) => onRing( from + u * span, floor - 1 + v * ( WINDOW.sill - floor + 1 ), R + 0.2 ) ), rock );
	// The surface from below: bright where the light comes through.
	const surface = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	{

		const fog = exp( waterPath( P, E ).mul( 0.1 ).negate() ).oneMinus();
		surface.colorNode = mix( vec3( 0.35, 0.75, 0.9 ).mul( caustic( P.mul( 0.6 ) ).mul( 0.5 ).add( 0.7 ) ), hazeColour( P ), fog ).mul( GAIN );

	}

	add( sector( 48, 12, ( u, v ) => onRing( from + u * span, level, R + 0.06 + v * ( depth - 0.06 ) ) ), surface );

	// Boulders on the sand.
	const stone = shade( vec3( 0.3, 0.3, 0.27 ).mul( mx_worley_noise_float( P.mul( 0.8 ) ).mul( 0.5 ).add( 0.65 ) ), { shadowed: true } );
	let seed = 7;
	const rnd = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	for ( let k = 0; k < 22; k ++ ) {

		const p = onRing( from + ( 0.05 + 0.9 * rnd() ) * span, 0, R + 3 + rnd() * ( depth - 5 ) ), s = 0.6 + rnd() * rnd() * 3.2;
		const g = new THREE.IcosahedronGeometry( 1, 3 ), P = g.attributes.position, q = new THREE.Vector3();
		for ( let i = 0; i < P.count; i ++ ) {

			q.fromBufferAttribute( P, i );
			q.multiplyScalar( 1 + 0.22 * Math.sin( q.x * 3.1 + k ) * Math.sin( q.y * 2.7 + k * 2 ) + 0.12 * Math.sin( q.z * 6.3 + k ) );
			P.setXYZ( i, q.x * s * ( 0.8 + rnd() * 0.02 ), q.y * s * 0.6, q.z * s );

		}

		g.computeVertexNormals();
		const m = add( g, stone );
		m.position.set( p.x, dune( p.x, p.z ) + s * 0.15, p.z );
		m.rotation.y = rnd() * 6.28;

	}

	// The whale.
	const gltf = await new GLTFLoader().loadAsync( new URL( '../assets/thermes/whale_humpback_01.glb', import.meta.url ).href );
	const whale = gltf.scene;
	whale.traverse( ( o ) => {

		if ( ! o.isMesh ) return;
		o.frustumCulled = false;
		const map = o.material.map;
		if ( map ) map.colorSpace = THREE.SRGBColorSpace;
		o.material = shade( map ? texture( map, uv() ).rgb : vec3( 0.25, 0.27, 0.3 ), { caustics: 2.2, haze: 0.45, gain: 1.5 } );

	} );
	// A giant beyond any living whale: 52 m (the file is 13 m long). Its fins reach 10 m each side.
	whale.scale.setScalar( 52 / 13 );
	group.add( whale );
	const mixer = new THREE.AnimationMixer( whale );
	const swim = gltf.animations.find( ( c ) => c.name === 'Swim' ) ?? gltf.animations[ 0 ];
	if ( swim ) mixer.clipAction( swim ).play();
	mixer.timeScale = 0.55; // a body this long beats slowly

	// Its loop: an ellipse in the open water, clear of everything: with its
	// fins spread (3.6 m each side) it keeps 4 m from the glass, 5 m from the
	// far wall and more from the ends. One turn in 80 s, under 1 m/s.
	// It follows the glass: along the window 18 m behind the pane (its
	// middle; a fin's tip comes to 8 m), a wide turn at each end, then back
	// along the far side, lost in the haze. Along the glass it does 2 m/s:
	// it takes 26 s to pass its own length. Checked on a whole lap: its axis
	// stays 9 m from the glass at the turns, 8 m from the far wall.
	// Nearest the middle of the window at 0.75 PERIOD of its lap.
	// It waits out of sight at the east end, deep in the haze (PARK), and
	// sets off when someone walks up to the glass: it rises out of the blue
	// some ten seconds later. It keeps swimming while someone stays there,
	// and goes back to wait when a lap ends with nobody near.
	const centre = onRing( Math.PI, 11, R + 30 ), NEAR = R + 18, FAR = R + 80, SWEEP = 50 * Math.PI / 180, PERIOD = 110, PARK = PERIOD * ( Math.PI - 0.1 ) / ( 2 * Math.PI );
	let lap = PARK, running = false, since = 0;
	const at = ( t, out ) => {

		const w = t / PERIOD * 2 * Math.PI, a = Math.PI + SWEEP * Math.cos( w );
		const r = ( NEAR + FAR ) / 2 + ( FAR - NEAR ) / 2 * Math.tanh( 1.2 * Math.sin( w ) ) / Math.tanh( 1.2 );
		return out.set( r * Math.sin( a ), centre.y + Math.sin( w * 2 + 1 ) * 1.5, r * Math.cos( a ) );

	};
	const here = new THREE.Vector3(), ahead = new THREE.Vector3(), aheadWorld = new THREE.Vector3();

	// Schools of fish and kelp groves (sealife.js).
	const wake = createWake( { group, from, to, floor, level, eye: E } );
	const life = createSealife( { group, tankMaterial: shade, position: P, time, centre: onRing( Math.PI, 0, R + 9 ), floorAt: dune, whale: { u: whaleU, fromWhale, half: HALF }, arc: { from, to, R },
		spans: [ { a: from + span * 0.14, width: span * 0.2, r: R + 12, depth: 16 }, { a: to - span * 0.14, width: span * 0.2, r: R + 12, depth: 16 }, { a: from + span * 0.5, width: span * 0.5, r: R + 36, depth: 8 } ] } );

	// `eye`: where the visitor is (the camera). North of z = -6 is "at the glass".
	function update( t, dt, eye = null ) {

		time.value = t;
		const near = eye ? eye.z < - 6 : true;
		if ( ! running && near ) { running = true; since = 0; }
		if ( running ) {

			lap += dt; since += dt;
			if ( since >= PERIOD ) { since = 0; if ( ! near ) { running = false; lap = PARK; } }

		}

		at( lap, here ); at( lap + 3, ahead );
		whale.position.copy( here );
		// lookAt takes a world point: the tank's group may stand away from the origin (a room moved by a game).
		group.updateWorldMatrix( true, false );
		whale.lookAt( group.localToWorld( aheadWorld.copy( ahead ) ) ); // the model's nose is on +z
		whale.rotateZ( Math.cos( lap / PERIOD * 2 * Math.PI ) * 0.1 ); // leans into the turns at the ends
		mixer.update( dt );
		whaleU.pos.value.copy( here ); whaleU.dir.value.copy( ahead ).sub( here ).normalize();
		life.update( t, here, whaleU.dir.value );
		wake.update( t, dt, here, whaleU.dir.value, running );

	}

	update( 0, 0 );
	return { group, whale, mixer, update, time, path: at, PERIOD, PARK,
		// The whale's place on its lap, in seconds (for stills and checks: it then swims on from there).
		get lap() { return lap; }, set lap( v ) { lap = v; running = true; since = 0; } };

}
