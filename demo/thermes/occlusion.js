// What hides the beams and the dust (thermes/beams.js, dust.js).
// Both are overlays: drawn in a pass of their own and laid over the finished
// frame (the kit's strand pass, src/camera/post.js). That pass starts from an
// empty depth buffer. So nothing of the hall hides them there.
// Each fragment reads the scene pass's depth instead, and fades out where the
// scene is nearer than it: a wall, a column, a statue, the floor, the bee.
//
// Before 2026-11-28 the test was geometric: the door's opening, the ground and
// the six columns, by hand. It knew one place outside the hall's wall, the
// vestibule. So in an alcove (also outside the wall's cylinder) the beams went
// out, and an alcove's side wall never hid them.
//
// Traps:
//   depth    the buffer is reversed (src/camera/stage.js). The value goes
//            through perspectiveDepthToViewZ, which knows the renderer's
//            convention; the test is then made in view meters.
//   texture  the depth is read as a plain texture of the scene pass's target.
//            The pass's own node in a material would draw the pass inside itself
//            (same rule as the AO of the frame before, post.js).
//   water    the pool's water writes no depth: a tube would show on down to the
//            pool's bottom. aboveGround() ends it at the water.
//
// Event bus: none. The page calls set() once the kit exists.

import * as THREE from 'three/webgpu';
import { cameraFar, cameraNear, float, perspectiveDepthToViewZ, screenUV, select, smoothstep, texture } from 'three/tsl';
import { HALL } from './building.js';

// The scene's depth, as an overlay's material reads it.
//   set( depthTexture )    the scene pass's depth (kit.post.scenePass.renderTarget.depthTexture)
//   inFront( viewZ, soft ) 1 where a fragment at `viewZ` (view space, negative ahead) is in front
//                          of the scene, fading to 0 over `soft` meters as it reaches the surface
// Until set() is called the texture is empty, which reads as the far plane: everything shows.
export function createSceneDepth() {

	const depth = texture( new THREE.DepthTexture( 1, 1 ) );
	return {
		set( depthTexture ) { depth.value = depthTexture; },
		inFront( viewZ, soft = 0.3 ) {

			const sceneZ = perspectiveDepthToViewZ( depth.sample( screenUV ).r, cameraNear, cameraFar );
			return smoothstep( float( 0 ), float( soft ), viewZ.sub( sceneZ ) );

		},
	};

}

// 1 above the ground, fading to 0 over `soft` metres as the point reaches
// it: the paving outside the pool, the water inside.
export function aboveGround( point, soft = 0.35 ) {

	const ground = select( point.xz.length().lessThan( HALL.pool ), float( - 0.18 ), float( 0 ) );
	return smoothstep( float( 0 ), float( soft ), point.y.sub( ground ) );

}
