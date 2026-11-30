// Dust in the air of the baths: motes a few tenths of a millimetre across,
// invisible in the shade, that glitter when they drift through a beam.
// Each mote is a tiny sprite. Its light is the sun's at its place: the
// colour of the glass its ray came through (thermes/glass.js), nothing
// where the dome shades it. A mote is a flake: it turns, and flashes when
// a face catches the light, then goes dim again.
// A mote smaller than a pixel is drawn one pixel wide and dimmed by as
// much, so it neither vanishes nor swells with distance.
// Drawn in the kit's overlay pass (as the beams). What stands in front of a
// mote hides it: its fragments read the scene's depth (occlusion.js).
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, cos, float, hash, instanceIndex, max, sin, uniform, uv, varying, vec3, vec4 } from 'three/tsl';

// sceneDepth: a createSceneDepth() of occlusion.js, shared with the beams.
// The motes are placed in the room's own frame. frame: where the room stands (temple/roomkit.js roomFrame);
// by default the world's own: the camera as it is, and the view matrix on the mote's place.
export function createDust( { count = 9000, radius = 12.4, height = 17, toSun, through, sceneDepth, frame = null } ) {

	const eye = frame?.eye ?? cameraPosition, world = frame?.world ?? ( ( p ) => p );
	const time = uniform( 0 );
	const i = float( instanceIndex );
	const h = ( k ) => hash( i.mul( 4 ).add( k ) );
	// Spread evenly over the hall's disc, at every height.
	const r = h( 0 ).sqrt().mul( radius ), a = h( 1 ).mul( 2 * Math.PI );
	// A slow rise with the warm air, and a lazy wander.
	const y = h( 2 ).add( time.mul( h( 3 ).mul( 0.004 ).add( 0.002 ) ) ).fract().mul( height ).add( 0.15 );
	const sway = vec3( sin( time.mul( 0.11 ).add( h( 1 ).mul( 40 ) ) ), 0, cos( time.mul( 0.09 ).add( h( 2 ).mul( 40 ) ) ) ).mul( 0.35 );
	const place = vec3( r.mul( sin( a ) ), y, r.mul( cos( a ) ) ).add( sway ).toVar();

	const sun = vec3( toSun.x, toSun.y, toSun.z );
	const g = through( place, sun );
	// The flash of a turning flake: mostly dim, bright for an instant.
	const turn = sin( time.mul( h( 3 ).mul( 2.2 ).add( 0.6 ) ).add( h( 0 ).mul( 60 ) ) ).max( 0 ).pow( 14 ).mul( 5 ).add( 0.25 );
	const size = h( 2 ).mul( 0.0035 ).add( 0.002 ); // m
	const pixel = place.sub( eye ).length().mul( 0.0013 ); // a pixel's size there, m
	const drawn = max( size, pixel );
	const dim = size.div( drawn ).pow( 2 ).max( 0.12 );
	const light = varying( g.xyz.mul( 0.7 ).add( 0.3 ).mul( g.w ).mul( turn ).mul( dim ) );

	const material = new THREE.SpriteNodeMaterial( { transparent: true, depthWrite: false } );
	material.positionNode = place;
	material.scaleNode = drawn;
	// A soft round speck.
	const d = uv().sub( 0.5 ).length().mul( 2 );
	material.colorNode = light.mul( 3 );
	const speck = d.oneMinus().clamp( 0, 1 ).pow( 1.5 ).mul( light.x.add( light.y ).add( light.z ).mul( 0.6 ).clamp( 0, 1 ) );
	// The mote's own depth, one value for the whole sprite; the scene's is read per fragment.
	material.opacityNode = speck.mul( sceneDepth.inFront( varying( cameraViewMatrix.mul( vec4( world( place ), 1 ) ).z ), 0.05 ) );

	const mesh = new THREE.InstancedMesh( new THREE.PlaneGeometry( 1, 1 ), material, count );
	mesh.name = 'dust';
	mesh.frustumCulled = false;
	mesh.userData.hairStrands = true; // the kit's overlay pass (src/camera/post.js)
	return { mesh, update( t ) { time.value = t; } };

}
