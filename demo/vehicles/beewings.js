// The wings of the bee (bee.js): two pairs, the Infinitex bee wing
// (src/families/organic/cuticle.js: veins, stigma, thin film, tiny hairs;
// the outline is cut by the material, the mesh is a plain curved sheet).
//   folded   one copy of each wing lies back over the abdomen, the hind
//            wing tucked under the fore wing
//   beating  a wing beats about 230 times a second: no frame can show one
//            position. So each wing is drawn GHOSTS times along its
//            stroke, each copy faint: the eye reads a blurred fan with
//            veins in it. The copies sit at the phases of the stroke at
//            the shown rate (31 Hz), so the fan flutters
//   stroke   as a bee hovers: the wing sweeps forward and back in a plane
//            near the horizontal, and turns over at each end, so its
//            leading edge always goes first (a figure of eight)
// A wing is built pointing to the right (+X), its leading edge forward
// (+Z); the left one is its mirror. Sizes in bee millimetres.
// Event bus: none. bee.js calls beat( t, on ) every frame.

import * as THREE from 'three/webgpu';
import { instancedDynamicBufferAttribute } from 'three/tsl';
import { createMaterial } from '../../src/index.js';
import { beeWingEdges } from '../../src/families/organic/cuticle.js';

const DEG = Math.PI / 180, GHOSTS = 6;
const mixn = ( a, b, t ) => a + ( b - a ) * t;

// A sheet over the wing's box: x from 0 to len, z across (leading edge
// at +z), a slight camber. uvs in meters, as the material wants them.
function sheet( kind, len ) {

	let top = 0, bot = 0;
	for ( let i = 0; i <= 40; i ++ ) { const e = beeWingEdges( kind, i / 40 ); top = Math.max( top, e.top ); bot = Math.min( bot, e.bot ); }
	const nx = 22, nz = 8, pos = [], uv = [], idx = [];
	for ( let j = 0; j <= nz; j ++ ) for ( let i = 0; i <= nx; i ++ ) {

		const s = i / nx, c = mixn( bot, top, j / nz ) * 1.04;
		const y = 0.03 * Math.sin( Math.PI * s ) * ( j / nz - 0.35 ) - 0.035 * s * s + 0.012 * Math.sin( j / nz * Math.PI );
		pos.push( s * len, y * len, c * len );
		uv.push( s * len, c * len );

	}

	for ( let j = 0; j < nz; j ++ ) for ( let i = 0; i < nx; i ++ ) {

		const a = j * ( nx + 1 ) + i, b = a + nx + 1;
		idx.push( a, b, a + 1, a + 1, b, b + 1 );

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	g.computeTangents();
	return g;

}

// unit: meters per bee millimetre. Returns { group, beat( t, on ), clear:
// the see-through materials (no shadow) }.
export function createWings( unit, { freq = 31 } = {} ) {

	const group = new THREE.Group();
	const mm = unit * 1e3;
	const preset = { family: 'organic', feature_mm: 0.09 * mm, cell_um: 40 * mm, fiber_um: 6 * mm, color: '#cfd4d2', color2: '#a87a34', color3: '#231509',
		relief: 1, fuzz: 0.5, translucency: 0.82, roughness: 0.16, sheen: 0.85, micro: 0 };
	const kinds = [
		{ kind: 'fore', mode: 'beewing', len: 8.6, hinge: [ 0.95, 1.5, 0.75 ], fold: [ 80, 3, - 8 ], lag: 0, sweep: [ 14, 54 ] },
		{ kind: 'hind', mode: 'beehindwing', len: 6.1, hinge: [ 1.0, 1.35, - 0.2 ], fold: [ 86, 1, - 6 ], lag: 0.35, sweep: [ 26, 46 ] },
	];
	const wings = kinds.map( ( w ) => {

		const ix = createMaterial( { ...preset, mode: w.mode, size_mm: w.len * mm, intent: `honeybee ${ w.kind } wing` } );
		const op = new THREE.InstancedBufferAttribute( new Float32Array( GHOSTS * 2 ), 1 );
		op.setUsage( THREE.DynamicDrawUsage );
		ix.material.opacityNode = ix.material.opacityNode.mul( instancedDynamicBufferAttribute( op, 'float' ) );
		ix.material.alphaTest = 0.002; // outside the outline nothing is drawn, in any pass (the sheet is a box)
		const mesh = new THREE.InstancedMesh( sheet( w.kind, w.len * unit ), ix.material, GHOSTS * 2 );
		mesh.frustumCulled = false;
		mesh.renderOrder = 2;
		mesh.userData.noFocus = true;
		group.add( mesh );
		return { ...w, ix, mesh, op };

	} );

	const e = new THREE.Euler( 0, 0, 0, 'YZX' ), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3( 1, 1, 1 ), none = new THREE.Vector3( 0, 0, 0 );
	const M = new THREE.Matrix4(), ML = new THREE.Matrix4(), MIRROR = new THREE.Matrix4().makeScale( - 1, 1, 1 );

	// t: seconds. on: 0 folded .. 1 beating.
	function beat( t, on ) {

		const k = on * on * ( 3 - 2 * on );
		for ( const w of wings ) {

			p.set( w.hinge[ 0 ], w.hinge[ 1 ], w.hinge[ 2 ] ).multiplyScalar( unit );
			for ( let i = 0; i < GHOSTS; i ++ ) {

				// Phase of this copy: spread over the stroke, turning with time.
				const ph = t * freq * 2 * Math.PI + ( i / GHOSTS ) * 2 * Math.PI - w.lag;
				const a = Math.sin( ph ), v = Math.cos( ph );
				const sweep = mixn( w.fold[ 0 ], w.sweep[ 0 ] + w.sweep[ 1 ] * a, k );
				const lift = mixn( w.fold[ 1 ], 20 - 9 * a * a + 5 * a * v, k );
				const turn = mixn( w.fold[ 2 ], - 90 - 48 * v, k ); // the leading edge leads both ways
				M.compose( p, q.setFromEuler( e.set( turn * DEG, sweep * DEG, lift * DEG ) ), i === 0 || k > 0.02 ? one : none );
				// Slow near the ends of the stroke: the copy shows more there.
				const faint = ( 0.13 + 0.2 * ( 1 - Math.abs( v ) ) ) * k;
				for ( const sx of [ 0, 1 ] ) {

					const n = i * 2 + sx;
					w.mesh.setMatrixAt( n, sx ? ML.multiplyMatrices( MIRROR, M ) : M );
					w.op.array[ n ] = i === 0 ? mixn( 1, faint, k ) : faint;

				}

			}

			w.mesh.instanceMatrix.needsUpdate = true;
			w.op.needsUpdate = true;

		}

	}

	beat( 0, 0 );
	return { group, beat, clear: wings.map( ( w ) => w.ix.material ) };

}
