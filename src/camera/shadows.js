// Sun shadows of the camera kit (kit.js, option shadows): cascades that
// follow the focus distance (three's CSMShadowNode). One shadow map over a whole room gives texels of a few
// millimetres: enough for a sofa, not for an orange in a bowl. Here the
// view is cut in three slices, each with its own map:
//   near    up to 2.5 times the focus distance: what the camera looks at.
//           At 40 cm from a fruit a texel is about half a millimetre.
//   mid     up to 10 times
//   far     the rest of the scene, as before
// The slices move with the focus (lens.js), so the fine one is always
// on the subject, from a room down to a few centimetres.
//
// Once per frame: three renders a shadow map once per camera per frame,
// and a page that draws its scene again from another camera (a water
// mirror, a waterline's second pass, a reflection probe) drew the same
// maps again, though the slices fit the page camera only (the node keeps
// the camera it was built with). Here the maps render on the first pass of
// each frame (node frame id) and the later passes reuse them. On the
// beach: 6 to 9 cascade passes a frame down to 3, same image.
//
// update( focusDistance ) once per frame; the slices are rebuilt when the
// distance moved by more than 4%. The kit eases that distance (kit.js), so
// a change of subject re-cuts them in small steps, not in one jump.
//
// Event bus: none (kit.update drives it each frame).

import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';

export function createSunCascades( { light, camera, far = 30, mapSize = 2048, margin = 30 } ) {

	let d = 1;
	const csm = new CSMShadowNode( light, {
		cascades: 3, maxFar: far, mode: 'custom', lightMargin: margin,
		customSplitsCallback: ( n, near, f, breaks ) => {

			const a = Math.min( 0.3, d * 2.5 / f ), b = Math.min( 0.6, Math.max( a * 1.5, d * 10 / f ) );
			breaks.push( a, b, 1 );

		},
	} );
	csm.fade = true; // blend from one slice to the next
	let frameSeen = - 1;
	const fit = csm.updateBefore.bind( csm );
	csm.updateBefore = ( frame ) => {

		if ( frame && frame.frameId !== frameSeen ) {

			frameSeen = frame.frameId;
			for ( const l of csm.lights ) { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }

		}

		return fit( frame );

	};
	light.shadow.mapSize.set( mapSize, mapSize );
	light.shadow.shadowNode = csm;

	let built = 0;
	return {
		csm,
		update( focusDistance ) {

			const want = Math.max( 0.02, focusDistance );
			if ( built && Math.abs( Math.log( want / built ) ) < 0.04 ) return;
			d = built = want;
			if ( csm.camera ) csm.updateFrustums(); // the node takes the camera on its first frame

		},
	};

}

// Shadow passes without the colour graph, for opaque matters. To find what a shadow pass lets
// through, three takes the alpha of the material's colorNode (Renderer._getShadowNodes). For an
// infinitex matter that pulls its whole colour graph into each shadow shader: 300 KB of WGSL a
// matter to give an alpha of 1. Measured on the temple, 2026-11-29: 74 of its 262 fragment programs,
// 12.7 of its 32 MB of shader code, all compiled on a first visit. An opaque material's alpha
// changes nothing in a shadow map (only a transparent one, alphaTest or a mask does): such a
// material now casts with no colour node, as a plain mesh does. The same shadow, a small shader.
// It keeps the material's positionNode (wind, a swimming fish), so a moving shadow still moves.
// Uses a private method of three r187: if it is gone, nothing is changed (a warning says so).
// The cube wall (demo/warmup.js) sets it too: it is the same, once per renderer.
export function opaqueShadows( renderer ) {

	const own = renderer._getShadowNodes;
	if ( typeof own !== 'function' ) { console.warn( 'opaqueShadows: Renderer._getShadowNodes not found, shadow shaders keep the colour graph' ); return; }
	if ( own.ixOpaque ) return;
	const cache = new WeakMap();
	const plain = ( m ) => ! m.transparent && ! ( m.alphaTest > 0 ) && ! ( m.transmission > 0 ) && ! m.alphaToCoverage && ! m.map && ! m.maskNode && ! m.maskShadowNode && ! m.castShadowNode && ! m.depthNode;
	const patched = function ( material ) {

		if ( this.shadowMap.transmitted === true || ! plain( material ) ) return own.call( this, material );
		let c = cache.get( material );
		if ( c === undefined || c.version !== material.version ) {

			c = { version: material.version, colorNode: null, depthNode: null, positionNode: material.castShadowPositionNode?.isNode ? material.castShadowPositionNode : material.positionNode?.isNode ? material.positionNode : null };
			cache.set( material, c );

		}

		return c;

	};
	patched.ixOpaque = true;
	renderer._getShadowNodes = patched;

}
