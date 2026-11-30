// The gallery's light (gallery/world.js): its stained glass, its sun, its projectors.
//   addGlass( ... )        the five windows' glass, the north window and the glass slot round the top
//   addSun( ... )          a low sun through the west windows, coloured by their glass. Live, the light reads
//                          the glass's image; the bake reads a coarse copy of it (`tint`)
//   addProjectors( ... )   six weak projectors standing in the water round the sculpture, four cool ones high
//                          in the pyramid's corners
// Every shader here reads positions in the room's own frame (`position`, temple/roomkit.js roomFrame).
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { floor, texture, uniform, uniformArray, uv, vec2, vec3 } from 'three/tsl';
import { BAYS, halfAt, ROOM } from './room.js';

// Where the window sits inside its image: [ u0, v0, width, height ] (the rest is black).
const BAY_UV = [ 137 / 1024, 7 / 1536, 749 / 1024, 1518 / 1536 ], APSE_UV = [ 8 / 1024, 8 / 1536, 1005 / 1024, 1515 / 1536 ];
const within = ( t, q, r ) => texture( t, vec2( q.x.mul( r[ 2 ] ).add( r[ 0 ] ), q.y.mul( r[ 3 ] ).add( r[ 1 ] ) ) );

// The glass. Seen from the hall it is lit from behind by the sky. Returns { glassMeshes, lanternGlass }.
export function addGlass( { group, glass, glassBay, glassApse } ) {

	const glassMeshes = [];
	const bayMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	bayMaterial.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
	bayMaterial.colorNode = within( glassBay, uv(), BAY_UV ).rgb.mul( 2.4 );
	for ( const g of glass.bays ) { const m = new THREE.Mesh( g, bayMaterial ); m.name = 'glass'; m.castShadow = false; m.userData.noFocus = true; group.add( m ); glassMeshes.push( m ); }
	const apseMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } );
	apseMaterial.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
	apseMaterial.colorNode = within( glassApse, uv(), APSE_UV ).rgb.mul( 2.2 );
	const apse = new THREE.Mesh( glass.apse, apseMaterial );
	apse.name = 'apse glass';
	// No sun on the north side: this window only glows. In the bake it is an emitter, and it closes the wall.
	apse.userData.bakeEmission = new THREE.Color( 0.2, 0.32, 0.5 ).multiplyScalar( 1.4 );
	apse.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
	apse.castShadow = true;
	group.add( apse ); glassMeshes.push( apse );
	// The glass slot round the pyramid's top: bright sky. An emitter in the bake.
	const capMaterial = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide, color: new THREE.Color( 1.9, 2.1, 2.5 ), fog: false } );
	capMaterial.lights = false;
	const cap = new THREE.Mesh( glass.cap, capMaterial );
	cap.name = 'top glass'; cap.castShadow = false;
	cap.userData.bakeEmission = new THREE.Color( 9, 10, 12 ); cap.userData.bakeAlbedo = new THREE.Color( 0.05, 0.05, 0.05 );
	group.add( cap );
	return { glassMeshes, lanternGlass: cap };

}

// The sun: low in the west, a little from the south, so the windows' images run long across the water.
// key: the room's DirectionalLight. Returns { toSun, tint } (tint: the glass on a ray, for the bake).
export function addSun( { group, key, glassBay, position } ) {

	const { X } = ROOM;
	const toSun = new THREE.Vector3( - 0.9, 0.41, 0.15 ).normalize(); // 24 degrees up
	key.color.set( 0xfff2e0 ); key.intensity = 6;
	key.position.copy( toSun ).multiplyScalar( 70 ).add( new THREE.Vector3( 0, 7, 0 ) );
	key.target.position.set( 0, 7, 0 ); group.add( key.target );
	key.shadow.mapSize.set( 4096, 4096 );
	Object.assign( key.shadow.camera, { left: - 22, right: 22, top: 26, bottom: - 14, near: 20, far: 130 } );
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.bias = - 0.0005; key.shadow.normalBias = 0.03;
	// Which pane of which window a ray towards the sun leaves by: ( u, v ) over that window, and whether it is in one.
	const through = ( origin, direction ) => {

		const t = origin.x.add( X ).div( direction.x.negate().max( 1e-4 ) ), hit = origin.add( direction.mul( t ) );
		const c = hit.z.div( 8 ).round().clamp( - 1, 1 ).mul( 8 ), b = BAYS[ 0 ], h = b.spring + b.rise - b.sill;
		const q = vec2( hit.z.sub( c ).add( b.half ).div( 2 * b.half ), hit.y.sub( b.sill ).div( h ) );
		const inside = q.x.greaterThan( 0 ).and( q.x.lessThan( 1 ) ).and( q.y.greaterThan( 0 ) ).and( q.y.lessThan( 1 ) ).and( direction.x.lessThan( 0 ) );
		return { q, inside, t };

	};
	// Live: the glass's own image, softer the further the light has travelled.
	{

		const { q, inside, t } = through( position, vec3( toSun.x, toSun.y, toSun.z ) );
		const colour = within( glassBay, q, BAY_UV ).level( t.mul( 0.24 ).clamp( 0, 5.6 ) ).rgb; // a sharp image at the sill, a pool of colour across the hall
		key.colorNode = uniform( key.color.clone().multiplyScalar( key.intensity ) ).mul( inside.select( colour.mul( 1.25 ), vec3( 0 ) ) );

	}

	// For the bake: the image reduced to 8 by 16 colours.
	const GW = 8, GH = 16, coarse = ( () => {

		const c = document.createElement( 'canvas' ); c.width = GW; c.height = GH;
		const g = c.getContext( '2d' ), im = glassBay.image;
		g.drawImage( im, BAY_UV[ 0 ] * im.width, ( 1 - BAY_UV[ 1 ] - BAY_UV[ 3 ] ) * im.height, BAY_UV[ 2 ] * im.width, BAY_UV[ 3 ] * im.height, 0, 0, GW, GH );
		const d = g.getImageData( 0, 0, GW, GH ).data, out = [];
		for ( let j = GH - 1; j >= 0; j -- ) for ( let i = 0; i < GW; i ++ ) { const k = ( j * GW + i ) * 4; out.push( new THREE.Color().setRGB( d[ k ] / 255, d[ k + 1 ] / 255, d[ k + 2 ] / 255, THREE.SRGBColorSpace ) ); }
		return uniformArray( out.map( ( x ) => new THREE.Vector3( x.r, x.g, x.b ) ), 'vec3' );

	} )();
	const tint = ( origin, direction ) => { const { q, inside } = through( origin, direction ); const i = floor( q.x.clamp( 0, 0.999 ).mul( GW ) ).add( floor( q.y.clamp( 0, 0.999 ).mul( GH ) ).mul( GW ) ); return inside.select( coarse.element( i.toInt() ).mul( 1.5 ), vec3( 1 ) ); };
	return { toSun, tint };

}

// Returns { spots, housing, posts } (posts: [ x, z, radius ] round each lamp's foot, for the walk).
export function addProjectors( { group } ) {

	const { basin } = ROOM;
	// Six weak projectors standing in the water round the sculpture, raking it from below.
	const spots = [], housing = new THREE.MeshStandardNodeMaterial( { color: 0x6b4a26, metalness: 0.85, roughness: 0.4 } ), lens = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 4, 3.2, 2.1 ) } );
	lens.lights = false; // it gives its own light: no ambient occlusion on it (thermes/glass.js)
	const posts = [];
	for ( let i = 0; i < 6; i ++ ) {

		// Three aim at the lowest group, three at the middle one: the light climbs the sculpture and dies.
		const a = i * Math.PI / 3 + 0.5, from = new THREE.Vector3( 6.4 * Math.sin( a ), - 0.22, 6.4 * Math.cos( a ) ), to = new THREE.Vector3( 0, i % 2 ? 6 : 16, 0 ), d = from.distanceTo( to ), aim = to.clone().sub( from ).normalize();
		const light = new THREE.SpotLight( i % 2 ? 0xffe2b8 : 0xfff0dc, ( i % 2 ? 0.6 : 0.4 ) * d * d, 0, i % 2 ? 0.5 : 0.3, 0.7, 2 );
		light.position.copy( from ).addScaledVector( aim, 0.2 ); light.target.position.copy( to );
		light.castShadow = i % 2 === 1; // every other one: live shadows on the sculpture are the page's dearest thing
		light.shadow.mapSize.set( 1024, 1024 ); light.shadow.camera.near = 0.5; light.shadow.camera.far = 46; light.shadow.bias = - 0.0008; light.shadow.normalBias = 0.03;
		const can = new THREE.Mesh( new THREE.CylinderGeometry( 0.16, 0.13, 0.36, 20 ).rotateX( Math.PI / 2 ), housing ), glassDisc = new THREE.Mesh( new THREE.CircleGeometry( 0.14, 20 ), lens ), foot = new THREE.Mesh( new THREE.CylinderGeometry( 0.2, 0.26, 0.34, 20 ), housing );
		can.position.copy( from ); can.lookAt( to ); glassDisc.position.copy( from ).addScaledVector( aim, 0.185 ); glassDisc.lookAt( to ); foot.position.set( from.x, - basin.depth + 0.17, from.z );
		for ( const m of [ can, glassDisc, foot ] ) m.castShadow = false;
		group.add( light, light.target, can, glassDisc, foot ); spots.push( light ); posts.push( [ from.x, from.z, 0.6 ] );

	}

	// Four cool projectors high in the pyramid's corners rake the sculpture's flanks from above.
	for ( let k = 0; k < 4; k ++ ) {

		const a = ( 45 + 90 * k ) * Math.PI / 180, r = halfAt( 32 ) * Math.SQRT2 * 0.86, from = new THREE.Vector3( r * Math.sin( a ), 32, r * Math.cos( a ) ), to = new THREE.Vector3( - 2.5 * Math.sin( a ), 15, - 2.5 * Math.cos( a ) ), d = from.distanceTo( to );
		const light = new THREE.SpotLight( 0xdfeaff, 0.8 * d * d, 0, 0.36, 0.6, 2 );
		light.position.copy( from ); light.target.position.copy( to );
		light.castShadow = k % 2 === 0;
		light.shadow.mapSize.set( 1024, 1024 ); light.shadow.camera.near = 1; light.shadow.camera.far = 40; light.shadow.bias = - 0.0008; light.shadow.normalBias = 0.04;
		group.add( light, light.target ); spots.push( light );

	}
	return { spots, housing, posts };

}
