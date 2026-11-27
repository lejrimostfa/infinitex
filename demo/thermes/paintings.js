// The baths' paintings: seven impressionist canvases in gilded baroque
// frames, on the south wall (assets: thermes_paintings_01, painted by image
// generation, original subjects).
//   door     over the door, facing the aquarium: 7.5 x 5 m
//   giants   the two plain bays at 52 degrees: 4.7 x 7.05 m
//   mids     over the four alcoves: 4.5 x 3 m
// They follow the wall's curve, as a panorama does.
//   canvas   an infinitex linen (woven family) carries the picture: the
//            weave shows where the paint is thin, the paint has its own
//            relief (impasto: bright, loaded strokes stand proud) and a
//            satin varnish.
//   frame    a deep moulding swept round the canvas with mitred corners:
//            a bead and a cove inside, a carved frieze of acanthus scrolls
//            (a height map), a raised outer rail. A shell cartouche over
//            each corner. Gold leaf (infinitex metal), darker in the hollows.
// All of it is baked like the rest of the hall.
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { bumpMap, dot, float, mix, mx_noise_float, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { createMaterial } from '../../src/index.js';
import { HALL, merge, onWall, surface } from './building.js';

const DEG = Math.PI / 180;
export const PAINTINGS = [
	{ image: 'door_harbour', at: 0, y0: 6.6, w: 7.5, h: 5.0, frame: 0.45 },
	{ image: 'giant_waterfall', at: 52, y0: 4.78, w: 4.7, h: 7.05, frame: 0.45 },
	{ image: 'giant_bathers', at: - 52, y0: 4.78, w: 4.7, h: 7.05, frame: 0.45 },
	{ image: 'mid_poppies', at: 26, y0: 8.9, w: 4.5, h: 3.0, frame: 0.3 },
	{ image: 'mid_cliffs', at: - 26, y0: 8.9, w: 4.5, h: 3.0, frame: 0.3 },
	{ image: 'mid_garden', at: 78, y0: 8.9, w: 4.5, h: 3.0, frame: 0.3 },
	{ image: 'mid_dancers', at: - 78, y0: 8.9, w: 4.5, h: 3.0, frame: 0.3 },
];

// The moulding, for a frame 1 m wide: [ distance out from the canvas's edge, height off the wall ].
const PROFILE = [ [ - 0.04, 0.06 ], [ 0, 0.16 ], [ 0.05, 0.22 ], [ 0.1, 0.17 ], [ 0.16, 0.24 ], [ 0.22, 0.3 ], [ 0.76, 0.46 ], [ 0.82, 0.56 ], [ 0.92, 0.6 ], [ 1, 0.5 ], [ 1, 0 ] ];
const FRIEZE = 5; // the strip of PROFILE that is carved
const lum = ( c ) => dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );

export async function createPaintings( { path = new URL( '../assets/thermes/paintings/', import.meta.url ).href } = {} ) {

	const { R } = HALL, loader = new THREE.TextureLoader();
	const load = async ( name, colour ) => { const t = await loader.loadAsync( path.replace( /\/?$/, '/' ) + name + '.jpg' ); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
	const [ frieze, corner ] = await Promise.all( [ load( 'frame_frieze', false ), load( 'frame_corner', false ) ] );
	const group = new THREE.Group();
	group.name = 'paintings';
	const baked = [], materials = {}, lights = [];
	const housing = new THREE.MeshStandardNodeMaterial( { color: 0x1c1712, metalness: 0.8, roughness: 0.45 } ), lens = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 3, 2.4, 1.5 ) } );
	const behind = ( at ) => onWall( at * DEG, 8, R + 300 ); // every face of a frame looks away from it

	// Gold leaf, a little worn; the carving comes from a height map.
	const gilt = ( height, depth ) => {

		const m = createMaterial( { family: 'metal', metal: 'gold', patina: 0, tarnish: 0.3, hammer_depth: 0, roughness: 0.3, scratches: 0.3, seed: 9 } ).material;
		if ( height ) {

			m.normalNode = bumpMap( height, float( depth ) );
			// Dust and old size in the hollows: darker, duller.
			const base = m.colorNode ?? vec3( 1.0, 0.76, 0.33 );
			m.colorNode = base.mul( mix( float( 0.32 ), float( 1 ), smoothstep( float( 0.05 ), float( 0.6 ), height ) ) );
			m.roughnessNode = mix( float( 0.6 ), float( 0.26 ), smoothstep( float( 0.1 ), float( 0.7 ), height ) );

		}

		return m;

	};

	// A weak projector: a small bronze can under the architrave, a warm
	// narrow beam with its own shadow map (drawn once: nothing here moves).
	// `radius`: what it must cover at its target, m. `lux`: the light it gives there.
	function projector( from, to, radius, lux ) {

		const d = from.distanceTo( to ), light = new THREE.SpotLight( 0xffd9a0, lux * d * d, 0, Math.min( 1.05, Math.atan( radius / d ) ), 0.65, 2 );
		light.position.copy( from ); light.target.position.copy( to );
		light.castShadow = true;
		light.shadow.mapSize.set( 1024, 1024 );
		light.shadow.camera.near = 0.4; light.shadow.camera.far = d + 6;
		light.shadow.bias = - 0.0006; light.shadow.normalBias = 0.02;
		const can = new THREE.Mesh( new THREE.CylinderGeometry( 0.09, 0.12, 0.3, 16 ).rotateX( Math.PI / 2 ), housing ), glass = new THREE.Mesh( new THREE.CircleGeometry( 0.08, 16 ), lens );
		// The can sits just behind the light's point, so it does not shadow its own beam.
		can.position.copy( from ).addScaledVector( to.clone().sub( from ).normalize(), - 0.2 ); can.lookAt( to );
		glass.position.copy( from ).addScaledVector( to.clone().sub( from ).normalize(), - 0.045 ); glass.lookAt( to );
		can.castShadow = glass.castShadow = false;
		group.add( light, light.target, can, glass );
		lights.push( light );
		return light;

	}

	const plain = materials.frame = gilt( null );
	const cartouche = materials.cartouche = gilt( texture( corner, uv() ).r, 0.05 );
	cartouche.opacityNode = smoothstep( float( 0.035 ), float( 0.06 ), texture( corner, uv() ).r );
	cartouche.alphaTest = 0.5;
	cartouche.side = THREE.DoubleSide;
	const carved = {};

	for ( const p of PAINTINGS ) {

		const yc = p.y0 + p.h / 2, F = p.frame;
		// A point of the wall from metres along it (s) and up (t) from the canvas's middle, `off` metres off the wall.
		const put = ( s, t, off ) => onWall( p.at * DEG + s / R, yc + t, R - off );

		// The canvas.
		const g = surface( Math.round( p.w / 0.5 ), Math.round( p.h / 0.5 ), ( u, v ) => put( ( u - 0.5 ) * p.w, ( v - 0.5 ) * p.h, 0.05 * F / 0.45 ) );
		g.computeTangents();
		const picture = await load( p.image, true );
		const linen = createMaterial( { family: 'woven', intent: 'painter\'s linen canvas, primed', weave: 'plain', ends_per_cm: 9, picks_per_cm: 9, fill: 0.95, flatten: 0.6, slub: 0.5, irregularity: 0.6, warp_color: '#ffffff', weft_color: '#f4f4f4', color_variation: 0.05, roughness: 0.6, sheen: 0, seed: 3 } ).material;
		const q = uv().div( vec2( p.w, p.h ) ), paint = texture( picture, q ).rgb;
		// How thick the paint lies: loaded strokes are the bright ones, and it varies by the stroke.
		const stroke = mx_noise_float( vec3( uv().mul( vec2( 9, 26 ) ), 5 ) ).mul( 0.5 ).add( 0.5 );
		const body = lum( paint ).mul( 0.7 ).add( stroke.mul( 0.3 ) ).toVar();
		const weave = lum( linen.colorNode ?? vec3( 1 ) ).clamp( 0.5, 1.1 );
		// Thin paint lets the weave through; thick paint covers it.
		linen.colorNode = paint.mul( mix( weave, float( 1 ), smoothstep( float( 0.25 ), float( 0.75 ), body ) ) );
		linen.normalNode = bumpMap( body, float( 0.012 ) );
		linen.roughnessNode = mix( float( 0.5 ), float( 0.3 ), body ); // varnished
		const canvas = new THREE.Mesh( g, linen );
		canvas.name = 'painting ' + p.image;
		canvas.userData.bakeAlbedo = new THREE.Color( 0.3, 0.3, 0.3 );
		materials[ 'canvas_' + p.image ] = linen;

		// The frame: each straight piece of the moulding is a strip round the canvas.
		const loop = ( u, d ) => {

			const a = p.w / 2 + d, b = p.h / 2 + d, x = Math.min( 3.999999, u * 4 ), k = Math.floor( x ), f = x - k;
			return [ [ - a + 2 * a * f, - b ], [ a, - b + 2 * b * f ], [ a - 2 * a * f, b ], [ - a, b - 2 * b * f ] ][ k ];

		};
		const strip = ( k ) => surface( 4 * 14, 1, ( u, v ) => { const d = ( PROFILE[ k ][ 0 ] + ( PROFILE[ k + 1 ][ 0 ] - PROFILE[ k ][ 0 ] ) * v ) * F, hh = ( PROFILE[ k ][ 1 ] + ( PROFILE[ k + 1 ][ 1 ] - PROFILE[ k ][ 1 ] ) * v ) * F, [ s, t ] = loop( u, d ); return put( s, t, hh ); }, { face: behind( p.at ), away: true } );
		const moulding = merge( PROFILE.slice( 0, - 1 ).map( ( _, k ) => k ).filter( ( k ) => k !== FRIEZE ).map( strip ) );
		const band = strip( FRIEZE );
		band.computeTangents();
		// The frieze repeats along the frame: one tile is 1.5 times as long as the band is wide.
		const wide = ( PROFILE[ FRIEZE + 1 ][ 0 ] - PROFILE[ FRIEZE ][ 0 ] ) * F * 1.04;
		const friezeMaterial = carved[ F ] ??= materials[ 'frieze' + F ] = gilt( texture( frieze, vec2( uv().x.div( wide * 3.66 ), uv().y.div( wide ).mul( 0.4 ).add( 0.3 ) ) ).r, 0.035 * F / 0.45 ); // the carved band is the image's middle 40%
		// A cartouche over each corner, its shell pointing out along the mitre,
		// and a larger one upright at the middle of the top rail.
		const plates = [];
		const cartoucheAt = ( cs, ct, S, ux, uy ) => {

			const plate = surface( 2, 2, ( u, v ) => put( cs + ( u - 0.5 ) * S, ct + ( v - 0.5 ) * S, F * 0.66 ), { face: behind( p.at ), away: true } );
			// The image's "up" goes along ( ux, uy ) on the wall.
			const U = plate.attributes.uv;
			for ( let i = 0; i < U.count; i ++ ) { const x = U.getX( i ) / S - 0.5, y = U.getY( i ) / S - 0.5; U.setXY( i, 0.5 + x * uy - y * ux, 0.5 + x * ux + y * uy ); }
			plates.push( plate );

		};
		for ( const [ sx, sy ] of [ [ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ] ] ) cartoucheAt( sx * ( p.w / 2 + F * 0.5 ), sy * ( p.h / 2 + F * 0.5 ), F * 1.9, sx * Math.SQRT1_2, sy * Math.SQRT1_2 );
		cartoucheAt( 0, p.h / 2 + F * 0.75, F * 2.3, 0, 1 );

		const corners = merge( plates );
		corners.computeTangents();
		for ( const [ geometry, material, name ] of [ [ moulding, plain, 'frame' ], [ band, friezeMaterial, 'frieze' ], [ corners, cartouche, 'cartouche' ] ] ) {

			const m = new THREE.Mesh( geometry, material );
			m.name = name + ' ' + p.image;
			m.userData.bakeAlbedo = new THREE.Color( 0.3, 0.22, 0.08 );
			m.castShadow = name !== 'cartouche'; m.receiveShadow = true;
			group.add( m ); baked.push( m );

		}

		canvas.receiveShadow = true;
		group.add( canvas ); baked.push( canvas );
		projector( onWall( p.at * DEG, 12.28, HALL.columns - 0.8 ), put( 0, - p.h * 0.18, 0 ), Math.hypot( p.w, p.h ) / 2 * 1.15, 1.5 );

	}

	return { group, baked, materials, lights, projector };

}
