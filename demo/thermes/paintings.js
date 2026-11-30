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
// paintingTargets(): where the gaze settles, one per canvas (src/camera/gaze.js).
// Event bus: none.

import * as THREE from 'three/webgpu';
import { bumpMap, dot, float, mix, mx_noise_float, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { createMaterial } from '../../src/index.js';
import { HALL, merge, onWall, surface } from './building.js';

const DEG = Math.PI / 180;
// Each takes all the wall there is between the mouldings: the frame is wide
// enough to read from across the hall, and its crest stays under the gallery.
export const PAINTINGS = [
	{ image: 'door_harbour', at: 0, y0: 6.7, w: 7.05, h: 4.7, frame: 0.6 },
	{ image: 'giant_waterfall', at: 52, y0: 4.95, w: 4.27, h: 6.4, frame: 0.65 },
	{ image: 'giant_bathers', at: - 52, y0: 4.95, w: 4.27, h: 6.4, frame: 0.65 },
	{ image: 'mid_poppies', at: 26, y0: 9.02, w: 3.97, h: 2.65, frame: 0.42 },
	{ image: 'mid_cliffs', at: - 26, y0: 9.02, w: 3.97, h: 2.65, frame: 0.42 },
	{ image: 'mid_garden', at: 78, y0: 9.02, w: 3.97, h: 2.65, frame: 0.42 },
	{ image: 'mid_dancers', at: - 78, y0: 9.02, w: 3.97, h: 2.65, frame: 0.42 },
];

// The moulding, for a frame 1 m wide: [ distance out from the canvas's edge, height off the wall ].
const PROFILE = [ [ - 0.04, 0.06 ], [ 0, 0.18 ], [ 0.05, 0.25 ], [ 0.1, 0.19 ], [ 0.16, 0.27 ], [ 0.22, 0.33 ], [ 0.74, 0.5 ], [ 0.8, 0.64 ], [ 0.9, 0.7 ], [ 0.97, 0.66 ], [ 1, 0.54 ], [ 1, 0 ] ];
const FRIEZE = 5; // the strip of PROFILE that is carved
const lum = ( c ) => dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );

// Every image of demo/assets/thermes/paintings, resolved by Vite (dev and build): a directory URL
// built with new URL( ..., import.meta.url ) is rewritten by Vite and broke.
const FILES = import.meta.glob( '../assets/thermes/paintings/*.jpg', { query: '?url', import: 'default', eager: true } );

// `live`: the projectors are real lights with shadow maps (11 of them cost about 3 ms each a frame
// at 1080p). By default they are only described: the page bakes their light (src/bake, `spots`).
// Where the visitor's gaze settles (src/camera/gaze.js): each canvas with its frame.
export function paintingTargets() {

	return PAINTINGS.map( ( p ) => ( { name: p.image, center: onWall( p.at * DEG, p.y0 + p.h / 2, HALL.R ), radius: Math.max( p.w, p.h ) / 2 + p.frame } ) );

}

export async function createPaintings( { live = false } = {} ) {

	const { R } = HALL, loader = new THREE.TextureLoader();
	const load = async ( name, colour ) => { const t = await loader.loadAsync( FILES[ '../assets/thermes/paintings/' + name + '.jpg' ] ); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
	const [ frieze, corner ] = await Promise.all( [ load( 'frame_frieze', false ), load( 'frame_corner', false ) ] );
	const group = new THREE.Group();
	group.name = 'paintings';
	// The cartouche's height map on the CPU, to carve its mesh: 0 to 1 at ( u, v ), v up.
	const HN = 160, field = ( () => {

		const c = document.createElement( 'canvas' ); c.width = c.height = HN;
		const g = c.getContext( '2d', { willReadFrequently: true } ); g.filter = 'blur(1.6px)'; g.drawImage( corner.image, 0, 0, HN, HN );
		const d = g.getImageData( 0, 0, HN, HN ).data, h = new Float32Array( HN * HN );
		for ( let i = 0; i < HN * HN; i ++ ) h[ i ] = d[ i * 4 ] / 255;
		return h;

	} )();
	const heightAt = ( u, v ) => {

		if ( u < 0 || u > 1 || v < 0 || v > 1 ) return 0;
		const x = u * ( HN - 1 ), y = ( 1 - v ) * ( HN - 1 ), i = Math.min( HN - 2, Math.floor( x ) ), j = Math.min( HN - 2, Math.floor( y ) ), fx = x - i, fy = y - j;
		const a = field[ j * HN + i ], b = field[ j * HN + i + 1 ], c = field[ ( j + 1 ) * HN + i ], e = field[ ( j + 1 ) * HN + i + 1 ];
		return ( a + ( b - a ) * fx ) * ( 1 - fy ) + ( c + ( e - c ) * fx ) * fy;

	};
	const baked = [], materials = {}, lights = [], reflective = [];
	const housing = new THREE.MeshStandardNodeMaterial( { color: 0x6b4a26, metalness: 0.85, roughness: 0.38 } ), lens = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 4, 3.1, 1.9 ) } );
	lens.lights = false; // it gives its own light: no ambient occlusion on it (see glass.js)
	reflective.push( housing );
	const behind = ( at ) => onWall( at * DEG, 8, R + 300 ); // every face of a frame looks away from it

	// Gold leaf, a little worn; the carving comes from a height map.
	const gilt = ( height, depth ) => {

		const m = createMaterial( { family: 'metal', metal: 'gold', patina: 0, tarnish: 0.3, hammer_depth: 0, roughness: 0.3, scratches: 0.3, seed: 9 } ).material;
		if ( height ) {

			m.normalNode = bumpMap( height, depth.isNode ? depth : float( depth ) );
			// Dust and old size in the hollows: darker, duller.
			const base = m.colorNode ?? vec3( 1.0, 0.76, 0.33 );
			m.colorNode = base.mul( mix( float( 0.32 ), float( 1 ), smoothstep( float( 0.05 ), float( 0.6 ), height ) ) );
			m.roughnessNode = mix( float( 0.6 ), float( 0.26 ), smoothstep( float( 0.1 ), float( 0.7 ), height ) );

		}

		return m;

	};

	// A weak projector: a bronze lamp hung from the ceiling, a warm narrow
	// beam with its own shadow map (drawn once: nothing here moves).
	// The lamp: a rose on the ceiling, a stem, a yoke, and a can turned to
	// its target: a cooling-finned back, a flared snoot, a lit lens.
	// `radius`: what it must cover at its target, m. `lux`: the light it
	// gives there. `ceiling`: the height it hangs from.
	const CAN = new THREE.LatheGeometry( [ [ 0, - 0.2 ], [ 0.06, - 0.2 ], [ 0.075, - 0.17 ], [ 0.06, - 0.15 ], [ 0.078, - 0.13 ], [ 0.06, - 0.11 ], [ 0.078, - 0.09 ], [ 0.07, - 0.06 ], [ 0.085, - 0.04 ], [ 0.085, 0.1 ], [ 0.1, 0.12 ], [ 0.115, 0.2 ], [ 0.122, 0.2 ], [ 0.122, 0.215 ], [ 0.1, 0.215 ], [ 0.08, 0.13 ] ].map( ( [ r, y ] ) => new THREE.Vector2( r, y ) ), 24 ).rotateX( Math.PI / 2 );
	function projector( from, to, radius, lux, ceiling = from.y + 0.42 ) {

		const d = from.distanceTo( to ), aim = to.clone().sub( from ).normalize();
		const light = new THREE.SpotLight( 0xffd9a0, lux * d * d, 0, Math.min( 1.05, Math.atan( radius / d ) ), 0.65, 2 );
		// The light's point is at the snoot's mouth, so the lamp does not shadow its own beam.
		light.position.copy( from ).addScaledVector( aim, 0.23 ); light.target.position.copy( to );
		light.castShadow = true;
		light.shadow.mapSize.set( 1024, 1024 );
		light.shadow.camera.near = 0.3; light.shadow.camera.far = d + 6;
		light.shadow.bias = - 0.0006; light.shadow.normalBias = 0.02;
		const lamp = new THREE.Group();
		const add = ( geometry, material, at, lookAt = null ) => { const m = new THREE.Mesh( geometry, material ); m.position.copy( at ); if ( lookAt ) m.lookAt( lookAt ); m.castShadow = false; lamp.add( m ); return m; };
		add( CAN, housing, from, to );
		add( new THREE.CircleGeometry( 0.082, 24 ), lens, from.clone().addScaledVector( aim, 0.125 ), to );
		// The yoke: a ring round the can's waist and a knuckle over it; then the stem and the ceiling rose.
		const side = new THREE.Vector3( aim.z, 0, - aim.x ).normalize();
		const yoke = add( new THREE.TorusGeometry( 0.115, 0.012, 8, 24, Math.PI ), housing, from );
		yoke.lookAt( from.clone().add( new THREE.Vector3().crossVectors( side, new THREE.Vector3( 0, 1, 0 ) ) ) );
		const rise = ceiling - from.y - 0.115;
		add( new THREE.SphereGeometry( 0.028, 12, 8 ), housing, from.clone().setY( from.y + 0.125 ) );
		add( new THREE.CylinderGeometry( 0.014, 0.014, rise, 10 ), housing, from.clone().setY( from.y + 0.115 + rise / 2 ) );
		add( new THREE.CylinderGeometry( 0.07, 0.085, 0.03, 20 ), housing, from.clone().setY( ceiling - 0.015 ) );
		if ( live ) group.add( light, light.target, lamp ); else { group.add( lamp ); light.target.updateMatrixWorld(); }
		lights.push( light );
		return light;

	}

	const plain = materials.frame = gilt( null );
	// The cartouches are carved meshes (their height map moves the vertices), too fine to bake:
	// gold takes its look from reflections and from the projector anyway.
	const cartouche = gilt( null );
	{ const h = texture( corner, uv() ).r; cartouche.colorNode = ( cartouche.colorNode ?? vec3( 1.0, 0.76, 0.33 ) ).mul( mix( float( 0.4 ), float( 1 ), smoothstep( float( 0.1 ), float( 0.65 ), h ) ) ); }
	cartouche.side = THREE.DoubleSide;
	reflective.push( cartouche );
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
		// The size as a uniform: the canvases then share one shader.
		const q = uv().div( uniform( new THREE.Vector2( p.w, p.h ) ) ), paint = texture( picture, q ).rgb;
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
		const friezeMaterial = carved[ F ] ??= materials[ 'frieze' + F ] = ( ( W ) => gilt( texture( frieze, vec2( uv().x.div( W.mul( 3.66 ) ), uv().y.div( W ).mul( 0.4 ).add( 0.3 ) ) ).r, uniform( 0.035 * F / 0.45 ) ) )( uniform( wide ) ); // the carved band is the image's middle 40%
		// A cartouche over each corner, its shell pointing out along the mitre,
		// and a larger one upright at the middle of the top rail.
		const plates = [];
		const cartoucheAt = ( cs, ct, S, ux, uy ) => {

			// The image's "up" goes along ( ux, uy ) on the wall.
			const image = ( u, v ) => [ 0.5 + ( u - 0.5 ) * uy - ( v - 0.5 ) * ux, 0.5 + ( u - 0.5 ) * ux + ( v - 0.5 ) * uy ];
			const G = 64, lift = S * 0.11;
			const plate = surface( G, G, ( u, v ) => put( cs + ( u - 0.5 ) * S, ct + ( v - 0.5 ) * S, F * 0.55 + Math.pow( heightAt( ...image( u, v ) ), 0.8 ) * lift ), { face: behind( p.at ), away: true, keep: ( u, v ) => heightAt( ...image( u, v ) ) > 0.045 } );
			const U = plate.attributes.uv;
			for ( let i = 0; i < U.count; i ++ ) { const k = i % ( G + 1 ), l = Math.floor( i / ( G + 1 ) ), q = image( k / G, l / G ); U.setXY( i, q[ 0 ], q[ 1 ] ); }
			plates.push( plate );

		};
		for ( const [ sx, sy ] of [ [ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ] ] ) cartoucheAt( sx * ( p.w / 2 + F * 0.5 ), sy * ( p.h / 2 + F * 0.5 ), F * 1.7, sx * Math.SQRT1_2, sy * Math.SQRT1_2 );
		cartoucheAt( 0, p.h / 2 + F * 0.62, F * 1.75, 0, 1 );

		const corners = merge( plates );
		corners.computeTangents();
		const shells = new THREE.Mesh( corners, cartouche );
		shells.name = 'cartouches ' + p.image;
		shells.castShadow = shells.receiveShadow = true;
		group.add( shells );
		for ( const [ geometry, material, name ] of [ [ moulding, plain, 'frame' ], [ band, friezeMaterial, 'frieze' ] ] ) {

			const m = new THREE.Mesh( geometry, material );
			m.name = name + ' ' + p.image;
			m.userData.bakeAlbedo = new THREE.Color( 0.3, 0.22, 0.08 );
			m.castShadow = m.receiveShadow = true;
			group.add( m ); baked.push( m );

		}

		canvas.receiveShadow = true;
		group.add( canvas ); baked.push( canvas );
		projector( onWall( p.at * DEG, 11.98, HALL.columns - 0.8 ), put( 0, - p.h * 0.18, 0 ), Math.hypot( p.w, p.h ) / 2 * 1.2 + F, 1.5, HALL.columnH );

	}

	return { group, baked, materials, lights, projector, reflective };

}
