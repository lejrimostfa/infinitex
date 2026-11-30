// Reflections for a baked interior: one cube map of the hall, prefiltered by
// roughness, projected onto the hall's box so reflections line up with the
// walls instead of hanging at infinity.
//
// Specular only. The diffuse ambient light is the bake's; an environment
// map set on the scene would add its own diffuse light on top, unshadowed.
// So each material gets a lighting node that adds the probe to the specular
// radiance (and to the clear coat's), nothing else.
//
//   const probe = createProbe( renderer, { position, min, max } );
//   probe.applyTo( material );       // before the first frame
//   await probe.prepare( scene );    // optional: compiles in the background what capture() draws
//   probe.capture( scene );          // once the baked light is in
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, clearcoatNormalView, clearcoatRoughness, min, mix, normalView, pmremTexture, positionViewDirection, positionWorld, roughness, uniform } from 'three/tsl';

export function createProbe( renderer, { position, min: lo, max: hi, size = 256, intensity = 1 } ) {

	const target = new THREE.CubeRenderTarget( size, { type: THREE.HalfFloatType } );
	const camera = new THREE.CubeCamera( 0.1, 200, target );
	camera.position.copy( position );
	const pmrem = new THREE.PMREMGenerator( renderer );
	const filtered = pmrem.fromCubemap( target.texture );
	const u = { centre: uniform( position.clone() ), lo: uniform( lo.clone() ), hi: uniform( hi.clone() ), intensity: uniform( intensity ) };

	// Where the reflected ray leaves the box, as a direction from the probe.
	const boxProjected = Fn( ( [ direction ] ) => {

		const far = u.hi.sub( positionWorld ).div( direction ).max( u.lo.sub( positionWorld ).div( direction ) );
		const t = min( min( far.x, far.y ), far.z ).max( 0 );
		return positionWorld.add( direction.mul( t ) ).sub( u.centre );

	} );

	class ProbeReflectionNode extends THREE.LightingNode {

		static get type() { return 'IxProbeReflectionNode'; }
		setup( builder ) {

			// A rough surface reflects towards its normal more than towards the mirror direction.
			const radiance = ( rough, normal ) => {

				const direction = mix( positionViewDirection.negate().reflect( normal ), normal, rough.pow( 4 ) ).normalize().transformDirection( cameraWorldMatrix );
				return pmremTexture( filtered.texture, boxProjected( direction ), rough ).rgb.mul( u.intensity );

			};
			builder.context.radiance.addAssign( radiance( roughness, normalView ) );
			const coat = builder.context.lightingModel.clearcoatRadiance;
			if ( coat ) coat.addAssign( radiance( clearcoatRoughness, clearcoatNormalView ) );

		}

	}

	return {
		texture: filtered.texture, intensity: u.intensity,
		// The probe seen along a world direction at a roughness, for a material
		// that shades itself (the aquarium's pane).
		sample: ( direction, rough ) => pmremTexture( filtered.texture, boxProjected( direction ), rough ).rgb.mul( u.intensity ),
		applyTo( material ) { material.setupEnvironment = () => new ProbeReflectionNode(); material.needsUpdate = true; return material; },
		// Compiles what capture() draws, with the same `hide`, in the background (renderer.compileAsync): the
		// GPU builds the pipelines off the main thread, and the capture then builds none on the spot. Drawn
		// at once, the temple's gallery froze the baths for a second at the start of a visit (some 30
		// pipelines, a cube target's own; more with a cold shader cache). All of the scene, the frustum
		// culling off: the six faces see all around. Resolves when the pipelines are ready.
		prepare( scene, hide = [] ) {

			const shown = hide.filter( ( o ) => o.visible ), culled = [];
			for ( const o of shown ) o.visible = false;
			scene.traverse( ( o ) => { if ( o.frustumCulled ) { culled.push( o ); o.frustumCulled = false; } } );
			const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel(), mrt = renderer.getMRT();
			try {

				if ( camera.coordinateSystem !== renderer.coordinateSystem ) { camera.coordinateSystem = renderer.coordinateSystem; camera.updateCoordinateSystem(); } // as camera.update() does
				camera.updateMatrixWorld();
				renderer.setRenderTarget( target, 0 );
				renderer.setMRT( null );
				// Synchronous up to its first await (the projection): the state is restored right after.
				return renderer.compileAsync( scene, camera.children[ 0 ] );

			} finally {

				renderer.setRenderTarget( rt, face, level );
				renderer.setMRT( mrt );
				for ( const o of culled ) o.frustumCulled = true;
				for ( const o of shown ) o.visible = true;

			}

		},
		// Draws the six faces and filters them. `hide`: objects left out (what moves).
		capture( scene, hide = [] ) {

			const shown = hide.filter( ( o ) => o.visible );
			for ( const o of shown ) o.visible = false;
			camera.update( renderer, scene );
			for ( const o of shown ) o.visible = true;
			pmrem.fromCubemap( target.texture, filtered );

		},
	};

}
