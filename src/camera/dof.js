// Depth of field nodes of the camera kit: three's DepthOfFieldNode, driven
// by the focus uniforms of a lens (lens.js: distance, range, bokeh).
//   withDof           blurs a colour node by a view depth
//   followLens        an output node that is blurred while the lens is on
//   createDofPipeline one scene pass then the blur, for a page with no AO
// Event bus: followLens listens to the lens's 'dofToggled' and swaps the
// pipeline's output node, so with the lens off no blur pass is drawn.
//
// Two changes to three's node (LensBlurNode below), found 2026-11-30 in the
// temple's corridor: flying the bee along a travertine wall, a line crossed
// the wall. In front of it every hole showed. Behind it the holes were gone
// and the stone was paler. It moved with the focus, so it looked like an
// octave of the matter, but the matter never reads the lens.
//   blend   three swaps the sharp image for its blurred layer once the CoC
//           is 0.5: a blur of about one pixel (bokeh 2.2 px). That layer is
//           drawn at half size, so the swap lost the detail of half a
//           resolution at one depth, in a narrow band. Here the layer comes
//           in with its real radius in pixels, from half a pixel to two.
//   max     three's second pass keeps the brightest of 16 taps (bokeh
//           highlights). On a pale wall that erodes every dark speck under
//           its radius: a blurred hole vanished instead of going soft. Here
//           it is the mean of the taps: a blurred hole is a grey smudge,
//           as through a real lens.

import * as THREE from 'three/webgpu';
import { pass, Fn, uv, vec4, Loop, mix, smoothstep, uniformArray, convertToTexture, nodeObject } from 'three/tsl';
import DepthOfFieldNode from 'three/addons/tsl/display/DepthOfFieldNode.js';

// Blur radius in pixels of the drawing buffer where the blurred layer takes
// over: under half a pixel the sharp image, over two the layer alone.
const SWAP = [ 0.5, 2.0 ];

class LensBlurNode extends DepthOfFieldNode {

	static get type() { return 'LensBlurNode'; }

	setup( builder ) {

		const out = super.setup( builder );
		const shared = this._compositeMaterial.contextNode;
		const ring = uniformArray( this._generateKernels().points16 );

		// Second pass: the mean of the first one's disc, not its brightest tap.
		this._blur16Material.fragmentNode = Fn( () => {

			const at = uv(), col = this._blur64TextureNode.sample( at ), CoC = col.a;
			const step = this._invSize.mul( this.bokehScaleNode ).mul( CoC );
			const sum = col.rgb.toVar();
			Loop( 16, ( { i } ) => { sum.addAssign( this._blur64TextureNode.sample( at.add( step.mul( ring.element( i ) ) ) ).rgb ); } );
			return vec4( sum.div( 17 ), CoC );

		} )();
		this._blur16Material.contextNode = shared;
		this._blur16Material.needsUpdate = true;

		// Composite: each layer weighs by its blur radius in pixels.
		this._compositeMaterial.fragmentNode = Fn( () => {

			const at = uv(), near = this._blur16NearTextureNode.sample( at ), far = this._blur16FarTextureNode.sample( at );
			const weight = ( CoC ) => smoothstep( SWAP[ 0 ], SWAP[ 1 ], CoC.mul( this.bokehScaleNode ) );
			const rgb = mix( mix( this.textureNode.sample( at ).rgb, far.rgb, weight( far.a ) ), near.rgb, weight( near.a ) );
			return vec4( rgb, 1 );

		} )();
		this._compositeMaterial.needsUpdate = true;
		return out;

	}

}

// viewZ: a pass's getViewZNode(), or any node of view-space z.
export function withDof( color, viewZ, lens ) {

	return nodeObject( new LensBlurNode( convertToTexture( color ), nodeObject( viewZ ), nodeObject( lens.distance ), nodeObject( lens.range ), nodeObject( lens.bokeh ) ) );

}

// Output node that follows the lens: blurred while it is on, sharp when off.
export function followLens( pipeline, sharp, viewZ, lens ) {

	if ( ! lens?.hasDof ) return sharp;
	const blurred = withDof( sharp, viewZ, lens );
	lens.addEventListener( 'dofToggled', ( e ) => { pipeline.outputNode = e.detail.enabled ? blurred : sharp; pipeline.needsUpdate = true; } );
	return lens.enabled ? blurred : sharp;

}

// With the lens off the scene is drawn straight to the screen.
export function createDofPipeline( renderer, scene, camera, lens ) {

	const pipeline = new THREE.RenderPipeline( renderer );
	const scenePass = pass( scene, camera );
	pipeline.outputNode = followLens( pipeline, scenePass, scenePass.getViewZNode(), lens );
	return {
		pipeline, scenePass,
		render() { if ( lens.enabled ) pipeline.render(); else renderer.render( scene, camera ); },
		async renderAsync() { if ( lens.enabled ) await pipeline.renderAsync(); else await renderer.renderAsync( scene, camera ); },
	};

}
