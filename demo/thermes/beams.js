// Light in the air of the baths: the steam shows the sun's beams.
// One open tube per oculus, from the glass down along the sun's direction
// to the floor, drawn as a thin bright veil. Its colour is the glass's at that ray
// (thermes/glass.js), so a beam carries its rose. A tube is brightest seen
// through its middle and fades at its rim, so it reads as a volume and not
// as a pipe; a slow noise makes the steam drift.
// A fake: no scattering is computed, and a column casts no shadow in a beam.
// It is an overlay, drawn apart from the scene. What stands in front of it
// hides it: each fragment reads the scene's depth (occlusion.js).
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { aboveGround } from './occlusion.js';
import { attribute, float, mx_noise_float, normalView, positionView, positionViewDirection, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';

// sceneDepth: a createSceneDepth() of occlusion.js, shared with the dust.
// position: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
export function createBeams( { holes, open = [], toSun, through, sceneDepth, floor = - 1.2, strength = 0.009, position = positionWorld } ) {

	const time = uniform( 0 );
	const d = toSun.clone().normalize().negate();
	const e1 = new THREE.Vector3( 0, 1, 0 ).cross( d ).normalize(), e2 = d.clone().cross( e1 );
	const pos = [], nrm = [], inward = [], index = [];
	const S = 28;
	for ( const h of [ ...holes, ...open ] ) {

		const len = ( h.c.y - floor ) / - d.y, base = pos.length / 3;
		for ( let k = 0; k < 2; k ++ ) for ( let s = 0; s <= S; s ++ ) {

			const a = s / S * 2 * Math.PI, n = e1.clone().multiplyScalar( Math.cos( a ) ).addScaledVector( e2, Math.sin( a ) );
			const p = h.c.clone().addScaledVector( d, k * len ).addScaledVector( n, h.r );
			pos.push( ...p.toArray() ); nrm.push( ...n.toArray() ); inward.push( ...n.clone().multiplyScalar( - 0.55 * h.r ).toArray() );

		}

		for ( let s = 0; s < S; s ++ ) index.push( base + s, base + s + 1, base + S + 2 + s, base + s, base + S + 2 + s, base + S + 1 + s );

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	geometry.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	geometry.setAttribute( 'inward', new THREE.Float32BufferAttribute( inward, 3 ) );
	geometry.setIndex( index );

	// Ordinary blending with a low opacity, not additive: additive blending is
	// not kept by this pipeline, and a dim additive colour came out as a dark tube.
	const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false, side: THREE.DoubleSide } );
	const sun = vec3( toSun.x, toSun.y, toSun.z );
	// The glass on this ray: its colour, and whether the ray is inside an
	// oculus at all (the tube is round, the oculus seen from the sun is not).
	// Asked half way in to the tube's axis: the tube's skin is the image of
	// the oculus's rim, where the glass's light has already faded to nothing.
	const g = through( position.add( attribute( 'inward', 'vec3' ) ), sun );
	const core = normalView.dot( positionViewDirection ).abs().pow( 2.2 );
	const steam = mx_noise_float( vec3( position.x.mul( 0.5 ), position.y.mul( 0.25 ).sub( time.mul( 0.06 ) ), position.z.mul( 0.5 ) ) ).mul( 0.35 ).add( 0.75 );
	// Denser low down, where the steam is; thin under the dome.
	const low = smoothstep( float( 3 ), float( 36 ), position.y ).oneMinus().mul( 0.7 ).add( 0.3 );
	// Brighter than the hall behind it, or the veil would darken it.
	material.colorNode = g.xyz.mul( 0.9 ).add( 0.12 ).mul( 1.6 );
	const veil = g.w.max( 0.6 ).mul( core ).mul( steam ).mul( low ).mul( strength ).clamp( 0, 1 );
	// A beam is a volume: it fades over 40 cm as it reaches a surface, and does not cut a line on it.
	material.opacityNode = veil.mul( aboveGround( position ) ).mul( sceneDepth.inFront( positionView.z, 0.4 ) );
	const mesh = new THREE.Mesh( geometry, material );
	mesh.name = 'beams';
	mesh.frustumCulled = false;
	// The scene pass also writes normals for the occlusion, and a veil drawn
	// there was taken for a wall and darkened. So the beams go to the kit's
	// overlay pass (the one of the hair strands, src/camera/post.js): colour
	// only, laid over the finished frame. That pass has no depth of the scene:
	// the material reads it (sceneDepth) to hide behind what is in front.
	mesh.userData.hairStrands = true;
	// Light is not a wall: the kit's collision and focus queries skip it. Left
	// solid, the mosquito slowed down and its camera pulled in each time it
	// entered a beam.
	mesh.userData.noFocus = true;
	return { mesh, update( t ) { time.value = t; } };

}
