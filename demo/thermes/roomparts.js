// The baths' room (thermes/room.js), in parts: what stands in the hall and how the sun comes in.
//   addDecor( ... )   the statues, the paintings, the aquarium's pane and tank, the pool's water, the
//                     fountain's bowls. afterProbe( probe, toSun ): the glass fish, the pane's acrylic and
//                     the fountain's falls, which need the reflections
//   addSun( ... )     the sun, the stained glass in the oculi, the dome's star glass, the beams, the dust
//   BATHS_VIEWS       the preset cameras, in the room's own frame
//   BATHS_GRADE       the look (src/camera/grade.js)
// Every shader here reads positions in the room's own frame (F, temple/roomkit.js roomFrame).
//
// Event bus: none.

import * as THREE from 'three/webgpu';
import { float, mix, smoothstep, uniform, vec3 } from 'three/tsl';
import { HALL, oculi, STATUE_BAYS } from './building.js';
import { createTank } from './tank.js';
import { createPaintings } from './paintings.js';
import { createMobile } from './mobile.js';
import { createStainedGlass } from './glass.js';
import { PRESETS } from './matters.js';
import { createBeams } from './beams.js';
import { createDust } from './dust.js';
import { createStatues } from './statues.js';
import { createPane } from './pane.js';
import { createMist, createSplash, rippled, streamMaterial } from './fountain.js';
import { createVault, VAULT_ALBEDO } from './vault.js';
import { createStarGlass, STARGLASS_ALBEDO } from './starglass.js';
import { statueMarble } from './pave.js';

export const BATHS_VIEWS = {
	// Coming in from the vestibule: the dark passage, then the hall.
	enter: { pos: [ 0, 1.7, 29.5 ], look: [ 0, 7, 0 ] },
	hall: { pos: [ 0, 1.7, 19 ], look: [ 0, 9, - 8 ] },
	pool: { pos: [ 12.5, 1.7, 6 ], look: [ 0, 0.5, - 1 ] },
	window: { pos: [ 2, 1.7, - 12 ], look: [ - 2, 6, - 22 ] },
	graze: { pos: [ 15.5, 1.7, - 12.5 ], look: [ - 4, 6, - 22 ] },
	glass: { pos: [ 0.6, 1.5, - 20.3 ], look: [ - 0.4, 1.8, - 22 ] },
	dome: { pos: [ 0, 1.2, 14 ], look: [ 0, 40, 0 ] },
	stars: { pos: [ 4, 1.7, 6 ], look: [ 11, 32, - 6 ] },
	beam: { pos: [ 8, 1.5, 8 ], look: [ 2, 6, 1 ] },
	gallery: { pos: [ - 6, 1.7, 10 ], look: [ - 19, 15, - 2 ] },
	alcove: { pos: [ 12, 1.7, 9 ], look: [ 18.5, 2.2, 14.5 ] },
	nereid: { pos: [ 6.5, 1.7, 14 ], look: [ 10.3, 3, 21.1 ] },
	dolphins: { pos: [ 14.5, 1.7, 3.5 ], look: [ 23, 2.5, 4.9 ] },
	mosaic: { pos: [ 6, 1.5, 19.6 ], look: [ 7.2, 1.4, 21.4 ] },
	column: { pos: [ 3.4, 1.5, 17.6 ], look: [ 5.2, 1.6, 19.8 ] },
	floor: { pos: [ 9, 0.6, 14 ], look: [ 10, 0, 15.5 ] },
	ground: { pos: [ 11, 0.5, 16 ], look: [ 0, 1, 3 ] },
	fountain: { pos: [ 7.5, 1.7, 9.6 ], look: [ 0, 1.6, 0 ] },
	water: { pos: [ 4.2, 1.2, 9.6 ], look: [ 1.5, - 0.2, 2 ] },
};

// The look (src/camera/grade.js). The page passes it to its kit; ?nograde: none.
//   bloom       only what is brighter than a white wall glows: the roses, the lamps' lenses, the sun's
//               patches, the caustic lines on the whale
//   contrast    a firmer curve round a dark pivot: the hall is a dim place with pools of light
//   split tone  the shadows lean to the tank's deep blue, the highlights to the lamps' gold
export const BATHS_GRADE = Object.freeze( { water: 0, bloom: 0.5, bloomRadius: 0.85, airThreshold: 0.85, knee: 0.8, contrast: 1.34, pivot: 0.125, airShadows: 0.16, shadowTint: [ 0.14, 0.4, 0.95 ], highlights: 0.42, highlightTint: [ 1, 0.8, 0.5 ], vibrance: 0.3, vignette: 0.46, vignetteFrom: 0.36, vignetteTo: 1.0, vignetteTint: [ 0.4, 0.52, 0.75 ] } );

// made, baked, lamps, spots, unbaked: the room's lists, filled here.
export async function addDecor( { group, params, F, dressing, made, baked, lamps, spots, unbaked, pane, water, fountain } ) {

	// The sculptures (thermes/statues.js). ?nostatues: none.
	if ( ! params.has( 'nostatues' ) ) {

		const stone = made.statue = statueMarble( F.position );
		const statues = await createStatues( { material: stone } );
		group.add( dressing.kind( statues.group, 'statue' ) );
		for ( const m of statues.baked ) { m.userData.bakeAlbedo = new THREE.Color().setRGB( ...PRESETS.marble.albedo ); baked.push( m ); }

	}

	// The paintings and their frames (thermes/paintings.js). ?nopaintings: bare walls.
	if ( ! params.has( 'nopaintings' ) ) {

		const paintings = await createPaintings( { live: params.has( 'livespots' ) } );
		group.add( dressing.kind( paintings.group, 'painting' ) );
		Object.assign( made, paintings.materials );
		for ( const m of paintings.baked ) { m.material.shadowSide = THREE.DoubleSide; baked.push( m ); }
		// A projector in each alcove too, on its statue: the figure throws its shadow on the back wall.
		const D = Math.PI / 180, on = ( a, y, r ) => new THREE.Vector3( r * Math.sin( a * D ), y, r * Math.cos( a * D ) );
		if ( ! params.has( 'nostatues' ) ) for ( const a of [ ...STATUE_BAYS.nereid, ...STATUE_BAYS.dolphins ] ) paintings.projector( on( a, 8.0, HALL.R + 0.35 ), on( a, 2.3, HALL.R + 1.5 ), 2.2, 2.2, 8.5 );
		lamps.push( ...paintings.lights );
		if ( params.has( 'livespots' ) ) spots.push( ...paintings.lights );
		unbaked.push( ...paintings.reflective );

	}

	// The aquarium's pane: a glowing blue, deeper at the bottom.
	const GLOW = new THREE.Color( 0.05, 0.32, 0.6 );
	const glass = new THREE.MeshBasicNodeMaterial();
	glass.colorNode = mix( vec3( 0.01, 0.1, 0.22 ), vec3( 0.1, 0.5, 0.75 ), smoothstep( float( 0.5 ), float( 9 ), F.position.y ) ).mul( 0.4 );
	const paneMesh = new THREE.Mesh( pane, glass );
	paneMesh.name = 'pane';
	paneMesh.castShadow = true;
	// The pane is four times the size it first had: its light is brought down to keep the hall warm.
	paneMesh.userData.bakeEmission = GLOW.clone().multiplyScalar( 0.2 );
	// The pane itself is not drawn: the tank is behind it (thermes/tank.js). It
	// stays in the bake, as the emitter of the glow layer.
	paneMesh.visible = false;
	group.add( dressing.kind( paneMesh, 'pane' ) );
	const tank = params.has( 'notank' ) ? null : await createTank( { scene: group, frame: F } );
	if ( tank ) dressing.kind( tank.group, 'tank' );
	if ( ! tank ) paneMesh.visible = true;
	if ( tank && params.has( 'whale' ) ) tank.lap = + params.get( 'whale' );

	const waterMesh = new THREE.Mesh( water, new THREE.MeshStandardNodeMaterial( { color: new THREE.Color( 0.01, 0.03, 0.03 ), roughness: 0.03, transparent: true, opacity: 0.6, depthWrite: false } ) );
	waterMesh.name = 'water';
	group.add( dressing.kind( waterMesh, 'water' ) );
	// The fountain's water (thermes/fountain.js): rings spread over the pool from where its streams land,
	// with foam there; a rippled disc in each bowl; the falling threads. ?stillwater: a flat pool, no streams.
	const fountainWater = [];
	if ( ! params.has( 'stillwater' ) ) {

		rippled( waterMesh.material, fountain.rings[ 0 ], F.position );
		for ( const b of fountain.basins ) {

			const disc = new THREE.Mesh( new THREE.CircleGeometry( b.r, 48 ).rotateX( - Math.PI / 2 ), rippled( waterMesh.material.clone(), b.ring, F.position ) );
			disc.position.y = b.y;
			disc.name = 'basin water';
			group.add( dressing.kind( disc, 'basin' ) ); fountainWater.push( disc );

		}

	}

	async function afterProbe( probe, toSun ) {

		// The school of glass fish hung under the dome (thermes/mobile.js). ?nomobile: none.
		const mobile = params.has( 'nomobile' ) ? null : await createMobile( { probe, toSun } );
		if ( mobile ) group.add( dressing.kind( mobile.group, 'mobile' ) );
		// The aquarium's pane: thick acrylic (thermes/pane.js). It needs the probe for its reflections.
		// ?nopane: an open hole, as before.
		if ( tank && ! params.has( 'nopane' ) ) { paneMesh.material = createPane( { probe } ); paneMesh.visible = true; paneMesh.castShadow = false; paneMesh.renderOrder = 2; }
		// The fountain's falls and splash (thermes/fountain.js): after the probe, whose light they take.
		if ( ! params.has( 'stillwater' ) ) {

			const streams = new THREE.Mesh( fountain.streams, streamMaterial( probe ) );
			streams.name = 'streams';
			streams.userData.noFocus = true;
			streams.renderOrder = 3; // after the pool's water, which it is seen against
			const splash = createSplash( fountain.landings ), mist = createMist( fountain.landings );
			for ( const m of [ streams, splash, mist ] ) dressing.kind( m, 'fountain' );
			group.add( streams, splash, mist );

		}
		return { mobile };

	}

	return { paneMesh, tank, waterMesh, fountainWater, afterProbe };

}

// The sun through the oculi, 50 degrees up: the light of the roses, 30 m up, lands across the hall.
export function addSun( { group, params, F, dressing, key, toSun, sceneDepth, made, baked } ) {

	key.color.set( 0xfff0dc );
	key.intensity = 6; // low: a patch of coloured light keeps its colour instead of burning to white
	key.position.copy( toSun ).multiplyScalar( 110 ).add( new THREE.Vector3( 0, 20, 0 ) );
	key.target.position.set( 0, 20, 0 );
	group.add( key.target );
	key.shadow.mapSize.set( 8192, 8192 );
	Object.assign( key.shadow.camera, { left: - 36, right: 36, top: 36, bottom: - 36, near: 40, far: 190 } );
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.bias = - 0.0004; key.shadow.normalBias = 0.03;

	// Stained glass in the small oculi (thermes/glass.js): the discs, and the colour the sun takes through
	// them, live and in the bake. ?noglass: clear.
	const stained = params.has( 'noglass' ) ? null : createStainedGlass( { ...oculi(), position: F.position } );
	if ( stained ) {

		group.add( dressing.kind( stained.discs, 'glass' ) );
		if ( params.has( 'glass' ) ) stained.glow.value = + params.get( 'glass' ); // the discs' brightness (default 13)
		// The dome is a night sky of aventurine glass, flakes of gold and mica held in its depth
		// (thermes/starglass.js); the stained glass glows on it and each oculus has its ring of gold.
		// ?plaster: the plain dome.
		const domeMesh = baked.find( ( m ) => m.name === 'dome' );
		if ( ! params.has( 'plain' ) && ! params.has( 'plaster' ) ) {

			// ?vault=mosaic: the starry mosaic instead of the aventurine glass.
			const mosaicVault = params.get( 'vault' ) === 'mosaic';
			const own = ( mosaicVault ? createVault : createStarGlass )( { halo: stained.halo( F.position ).mul( 0.08 ), rings: stained.rimDistance( F.position ), ribs: 16, foot: HALL.wall, position: F.position } );
			own.shadowSide = THREE.DoubleSide;
			domeMesh.material = made.vault = own;
			domeMesh.userData.bakeAlbedo = new THREE.Color().setRGB( ...( mosaicVault ? VAULT_ALBEDO : STARGLASS_ALBEDO ) );

		}

		key.colorNode = uniform( key.color.clone().multiplyScalar( key.intensity ) ).mul( stained.sunlight( F.position, vec3( toSun.x, toSun.y, toSun.z ), + ( params.get( 'soft' ) ?? 0.025 ) ) );

	}

	// The beams in the steam (thermes/beams.js). ?nobeams: none. They and the dust hide behind the scene
	// by its depth (thermes/occlusion.js).
	let beams = null;
	if ( stained && ! params.has( 'nobeams' ) && ! params.has( 'light' ) ) {

		const o = oculi();
		beams = createBeams( { holes: o.holes, open: [ { c: new THREE.Vector3( 0, HALL.crown, 0 ), r: HALL.oculus } ], toSun, sceneDepth, through: ( o, d ) => stained.through( o, d, float( 0.015 ) ), position: F.position } );
		group.add( dressing.kind( beams.mesh, 'air' ) );

	}

	// Dust that glitters in the beams (thermes/dust.js). ?nodust: none.
	const dust = stained && ! params.has( 'nodust' ) && ! params.has( 'light' ) ? createDust( { count: 16000, radius: HALL.R - 0.6, height: 38, toSun, sceneDepth, through: ( o, d ) => stained.through( o, d, float( 0.012 ) ), frame: F } ) : null;
	if ( dust ) group.add( dressing.kind( dust.mesh, 'air' ) );
	return { stained, beams, dust };

}
