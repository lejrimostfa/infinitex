// The folded paper props of the beach (demo/beach.js). Each GLB is a
// papercraft model folded in Blender from a painted dieline (repo
// testingBlenderMCP, assets/generated/paper_beach_01, synced into
// demo/assets/beach with props.json). Here each mesh gets Infinitex paper:
// the fibermat family as paper (fibres, flocs, pores when the eye comes
// close), its colour multiplied by the painting, its scale from the
// atlas (metersPerUV: one UV unit in metres on the folded sheet).
//   cut-outs  a painting with alpha (leaf cards) keeps its holes
//             (alphaTest) and both sides
//   water     every prop is a matter under the water too (underwater: 1),
//             so pier posts and the canoe's hull take the lagoon's colour
// loadProps() -> { name: { scene (THREE.Group), meta } }, one load per GLB;
// place() clones a prop at x, z on the ground, turned by yaw.
//
// Event bus: none (built once by the page).

import * as THREE from 'three/webgpu';
import { uv, texture, float, vec2, vec3, mix } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInstances } from '../../src/perf/batch.js';
import { createMaterial } from '../../src/index.js';
import { footprint, fadeIn } from '../../src/core/lod.js';
import { valueNoise } from '../../src/core/hash.js';

// Every file of demo/assets/beach, resolved by Vite (dev and build): a
// directory URL built with new URL( ..., import.meta.url ) is rewritten by
// Vite and broke.
const FILES = import.meta.glob( '../assets/beach/*.{glb,json,png}', { query: '?url', import: 'default', eager: true } );
export const fileURL = ( f ) => FILES[ '../assets/beach/' + f ];

// Paper: a handmade cold-pressed sheet, the stock of a watercolour. Its
// matter must show over the whole way in, since the paintings are coarse
// (a texel is 1 to 5 mm on the sheet):
//   30 cm  the tooth, bumps of 1.5 mm that catch the sun (lumps)
//   15 cm  long pale fibres of 50 um across the sheet (contrast 0.9)
//    3 cm  each fibre's round back, the deep mat between them
// A fine office paper (25 um fibres at contrast 0.35, no tooth) showed
// nothing before 2 cm: from 1 m to there the props were their painting
// alone, a blurred flat texture.
const PAPER = { family: 'fibermat', intent: 'paper', color: '#ffffff', color2: '#efe6d2', color_variation: 0.12, fiber_um: 50, fiber_mm: 7, curl: 0.25, flatten: 0.45, contrast: 0.9, density: 0.8, formation: 0.5, formation_mm: 8, lumps: 0.7, lumps_mm: 1.5, roughness: 0.85, sheen: 0.15, underwater: 1 };
const TOOTH = PAPER.lumps_mm * 1e-3, BLEED = 3e-3;

// The painting as a wash on that sheet, at coords (metres on the sheet):
//   bleed    the lookup wanders by 1.5 mm along a 3 mm noise, so a colour's
//            edge is ragged as where a wash dried, not a texel's ramp
//   pigment  it settles in the hollows of the tooth (a noise at the scale of
//            the family's lumps): deeper there, washed out on the bumps. White
//            paper stays white (the colour is squared, not darkened).
// Both fade out before their noise is under a pixel, around their mean.
function wash( map, coords, metersPerUV ) {

	const fp = footprint( coords );
	const q = coords.div( BLEED );
	const drift = vec2( valueNoise( q ), valueNoise( q.add( 5.2 ) ) ).sub( 0.5 ).mul( BLEED / metersPerUV ).mul( fadeIn( float( BLEED ), fp, 1.0, 4.0 ) );
	const t = texture( map, uv().add( drift ) );
	// Two turned octaves: one lattice of value noise alone read as square
	// blocks of colour at 10 cm.
	const c = coords.div( TOOTH );
	const r = vec2( c.x.mul( 0.8 ).sub( c.y.mul( 0.6 ) ), c.x.mul( 0.6 ).add( c.y.mul( 0.8 ) ) ).mul( 1.9 ).add( 7.3 );
	const grain = valueNoise( c ).mul( 0.5 ).add( valueNoise( r ).mul( 0.5 ) );
	const hollow = float( 0.5 ).sub( grain ).mul( 1.4 ).mul( fadeIn( float( TOOTH ), fp, 1.0, 4.0 ) );
	return { rgb: mix( t.rgb, t.rgb.mul( t.rgb ), hollow ).max( 0 ), a: t.a };

}

function paperize( mesh, meta, cache ) {

	const src = mesh.material;
	const map = src.map;
	const cut = !! ( map && ( src.transparent || src.alphaTest > 0 || meta.opaque === false ) );
	const key = ( map?.uuid ?? 'plain' ) + cut;
	if ( ! cache.has( key ) ) {

		const coords = uv().mul( meta.metersPerUV );
		const ix = createMaterial( PAPER, { coords } );
		const m = ix.material;
		if ( map ) {

			map.colorSpace = THREE.SRGBColorSpace;
			const t = wash( map, coords, meta.metersPerUV );
			m.colorNode = m.colorNode.mul( t.rgb );
			if ( cut ) { m.opacityNode = t.a; m.alphaTest = 0.5; m.side = THREE.DoubleSide; }

		} else m.colorNode = m.colorNode.mul( vec3( src.color?.r ?? 1, src.color?.g ?? 1, src.color?.b ?? 1 ) );
		// The painted relief of finish.py (maps.py): its AO darkens the folds' insides.
		if ( src.aoMap ) m.colorNode = m.colorNode.mul( float( 0.35 ).add( texture( src.aoMap, uv() ).r.mul( 0.65 ) ) );
		cache.set( key, m );

	}

	mesh.material = cache.get( key );
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	if ( ! mesh.geometry.attributes.tangent && mesh.geometry.index ) mesh.geometry.computeTangents();

}

export async function loadProps( names = null ) {

	const meta = await ( await fetch( fileURL( 'props.json' ) ) ).json();
	const loader = new GLTFLoader();
	const out = {};
	await Promise.all( Object.entries( meta ).filter( ( [ n ] ) => ! names || names.includes( n ) ).map( async ( [ name, m ] ) => {

		const gltf = await loader.loadAsync( fileURL( m.file ) );
		const cache = new Map();
		gltf.scene.traverse( ( o ) => { if ( o.isMesh ) paperize( o, m, cache ); } );
		out[ name ] = { scene: gltf.scene, meta: m, animations: gltf.animations };

	} ) );
	return out;

}

// A copy of a prop standing on the ground at x, z (height from ground( x, z )),
// turned by yaw (radians), scaled by s. Shares geometry and materials.
export function place( prop, parent, entry ) {

	const { x, z, yaw = 0, s = 1, y = null, ground } = entry;

	const o = prop.scene.clone( true );
	o.position.set( x, y ?? ground( x, z ), z );
	o.rotation.y = yaw;
	o.scale.setScalar( s );
	o.userData.entry = entry; // the layout entry (beach/life.js reads its name)
	parent.add( o );
	return o;

}

// Many copies of one prop in one draw per part (infinitex/perf
// createInstances): add( entry ) returns an empty stand-in placed like
// place() does, which beach/life.js moves as before; sync() once a frame.
export function instanced( prop, parent ) {

	const batch = createInstances( prop.scene, parent );
	const empty = { scene: new THREE.Group() };
	return { ...batch, add: ( entry ) => batch.add( place( empty, parent, entry ) ) };

}
