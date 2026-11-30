// Infinitex bake: bounce light traced on the GPU and stored per vertex.
//
// For static scenes. No UV unwrap, no light map atlas. The sun stays live
// (its shadow map); this bakes the sky through the openings and every
// bounce, sun bounces included. Per frame it costs one storage buffer read
// in the vertex stage.
//
//   records  the vertices of the baked meshes, welded by position (1 mm)
//            and normal. Each mesh gets an `ixRec` attribute: the record of
//            each vertex.
//   gather   one compute invocation per record. It walks the triangles
//            round the record (its fan), takes one random point in each,
//            casts one cosine ray and one sun shadow ray there, and sums
//            the light weighted by the record's barycentric weight times
//            the triangle's area. So a record gets the mean light of the
//            surface it stands for, not the light of one point that may sit
//            in a corner or inside another mesh.
//   reject   a point whose ray hits a back face is inside geometry (the
//            foot of a column sunk in the floor). It does not count.
//   bounces  the cache is the records themselves. A ray that hits a baked
//            surface reads the last pass's records at the hit, times the
//            surface's colour. Passes: direct, then each bounce, then the
//            final pass without the direct sun.
//   from     each record also keeps where its light comes from (the mean
//            direction, weighed by brightness). A material whose normal is
//            bent by a relief takes the directional share by that normal:
//            bumps and pores read under baked light, not only under the sun.
//   smooth   a few neighbour averaging steps. They fill the records no
//            point reached and damp the noise of thin facets.
//
// Needs WebGPU and three-mesh-bvh 0.9.18 (its BVHComputeData). The BVH takes
// 4 of the 8 storage buffers a compute stage may bind, so the records and
// their fan ranges share one buffer.
//
// Long edges are cut first (subdivide.js): a triangle only holds light at
// its corners. Limit of this version: the sky is one colour.
//
// Event bus: none. The caller drives it with start() and step() and reads
// `state`; `onDone` fires once per bake.

import { Color, IrradianceNode, LightingNode, Mesh, StorageBufferAttribute, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, attribute, cos, cross, dot, float, hash, instanceIndex, length, max, normalize, normalWorld, normalWorldGeometry, select, sin, smoothstep, sqrt, storage, uint, uniform, uniformArray, vec2, vec3, vec4, vertexStage, abs } from 'three/tsl';
import { BVHComputeData, rayIntersectionResultStruct, rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';
import { prepare } from './records.js';
import { bakeKey, encode } from './stored.js';

const zeros = ( n ) => new StorageBufferAttribute( new Float32Array( Math.max( n, 2 ) * 4 ), 4 );

// meshes     the meshes that take baked light (static, with normals).
// occluders  other static meshes that block light but take none.
// sun        { direction: Vector3 towards the sun, color: Color times intensity }.
// sky        Color, the sky's radiance (uniform).
// spots      optional lamps: objects with position, target.position, color, intensity, angle and
//            penumbra (a SpotLight, in the scene or not). A layer with `spots: 1` takes their light:
//            direct, shadowed and bounced. They then need not be lit live.
// layers     optional, instead of sun and sky: [ { name, sun, sky, emission, spots, bounces, finalSamples } ].
//            Each layer is baked apart and has a `gain` uniform, so the page
//            can dim or tint it live (the sun's bounce, a window's glow).
//            `emission` scales what the emissive surfaces give in that layer
//            (material.emissive, or mesh.userData.bakeEmission as radiance).
// tint       optional ( origin, direction ) => vec3 node: what the sun and the
//            sky lose on their way in along that ray (stained glass in an
//            opening). Pure TSL on its arguments, it runs in the compute stage.
// maxEdge    metres. Longer edges of the baked meshes are cut first
//            (subdivide.js); 0 leaves the meshes as they are.
// keyExtra   a string added to the key of a stored bake (stored.js): what shapes the light and the
//            key cannot see, such as the version of a tint's image.

// The bake's light added to the specular radiance (and the clear coat's), as an environment would be
// (reflectTo below). Same hook as thermes/probe.js: setupEnvironment, no scene.environment.
class BakedReflectionNode extends LightingNode {

	static get type() { return 'IxBakedReflectionNode'; }

	constructor( light ) { super(); this.light = light; }

	setup( builder ) {

		const radiance = this.light.div( Math.PI );
		builder.context.radiance.addAssign( radiance );
		const coat = builder.context.lightingModel.clearcoatRadiance;
		if ( coat ) coat.addAssign( radiance );

	}

}

export function createVertexBake( renderer, { meshes, occluders = [], sun = null, sky = new Color( 0, 0, 0 ), layers = null, tint = null, spots = [], bounces = 3, samples = 16, finalSamples = 128, smooth = 2, bias = 0.002, frameMs = 12, maxEdge = 0.5, keyExtra = '', onDone = () => {} } ) {

	let budget = frameMs;

	const t0 = performance.now();
	const { R, T, recs, fans, mass, geometry, sceneTriangles } = prepare( meshes, occluders, maxEdge );

	const bvh = new BVHComputeData( new Mesh( geometry ), { attributes: { position: 'vec4f', uv1: 'vec2f', ixe: 'vec4f' } } );
	bvh.update();
	const prepareSeconds = ( performance.now() - t0 ) / 1000;

	const recData = storage( new StorageBufferAttribute( recs, 4 ), 'vec4', recs.length / 4 ).toReadOnly();
	const fanData = storage( new StorageBufferAttribute( fans, 4 ), 'uvec4', fans.length / 4 ).toReadOnly();
	// The sums take two items a record: the light, then where it comes from.
	const prevAttr = zeros( R ), accumAttr = zeros( R * 2 ), tmpAttr = zeros( R );
	const S = ( attr ) => storage( attr, 'vec4', attr.count );
	const prev = S( prevAttr ), accum = S( accumAttr ), tmp = S( tmpAttr );

	// The lamps, as three vec4 each: ( position, cosine of the cone's edge ), ( aim, cosine where
	// the full light starts ), ( colour times intensity ).
	const spotCount = spots.length;
	const spotList = spots.map( ( l ) => { const p = l.position, t = l.target.position, d = new Vector3().subVectors( t, p ).normalize(), c = l.color; return { at: [ p.x, p.y, p.z, Math.cos( l.angle ) ], aim: [ d.x, d.y, d.z, Math.cos( l.angle * ( 1 - l.penumbra ) ) ], colour: [ c.r * l.intensity, c.g * l.intensity, c.b * l.intensity, 0 ] }; } );
	const pack = ( key ) => uniformArray( ( spotCount ? spotList : [ { at: [ 0, 0, 0, 0 ], aim: [ 0, 1, 0, 0 ], colour: [ 0, 0, 0, 0 ] } ] ).map( ( q ) => new Vector4( ...q[ key ] ) ), 'vec4' );
	const spotAt = pack( 'at' ), spotAim = pack( 'aim' ), spotColour = pack( 'colour' );
	const u = {
		sample: uniform( 0, 'uint' ), useCache: uniform( 0 ), useSun: uniform( 0 ), useSpots: uniform( 0 ),
		toSun: uniform( new Vector3( 0, 1, 0 ) ), sun: uniform( new Color() ), sky: uniform( new Color() ), emit: uniform( 0 ), bias: uniform( bias ),
	};

	const { raycastFirstHit, raycastAnyHit } = bvh.fns;
	const attributes = bvh.storage.attributes;

	// Barycentric y and z of the closest hit, its triangle plus one (negative
	// for a back face), or zeros for a miss.
	const trace = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeTrace( origin: vec3f, direction: vec3f ) -> vec3f {

			var ray: ${ rayStruct };
			ray.origin = origin;
			ray.direction = direction;
			ray.maxDist = 0.0;

			var hit: ${ rayIntersectionResultStruct };
			${ raycastFirstHit }( ray, &hit );

			if ( ! hit.didHit ) {

				return vec3f( 0.0 );

			}

			return vec3f( hit.barycoord.yz, hit.side * ( f32( hit.indices.x / 3u ) + 1.0 ) );

		}
	`;

	const visibility = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeVisibility( origin: vec3f, direction: vec3f ) -> f32 {

			var ray: ${ rayStruct };
			ray.origin = origin;
			ray.direction = direction;
			ray.maxDist = 0.0;

			return select( 1.0, 0.0, ${ raycastAnyHit }( ray ) );

		}
	`;

	// The same, up to a distance: is a lamp seen from the point?
	const visibilityTo = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeVisibilityTo( origin: vec3f, direction: vec3f, far: f32 ) -> f32 {

			var ray: ${ rayStruct };
			ray.origin = origin;
			ray.direction = direction;
			ray.maxDist = far;

			return select( 1.0, 0.0, ${ raycastAnyHit }( ray ) );

		}
	`;

	// The records at the corners of a hit triangle and its packed colour.
	const corners = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeCorners( tri: f32 ) -> vec4f {

			let v = ( u32( abs( tri ) ) - 1u ) * 3u;
			let a = ${ attributes }[ v ].uv1;
			return vec4f( a.x, ${ attributes }[ v + 1u ].uv1.x, ${ attributes }[ v + 2u ].uv1.x, a.y );

		}
	`;

	// The radiance a hit triangle emits.
	const emitted = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeEmitted( tri: f32 ) -> vec3f {

			let v = ( u32( abs( tri ) ) - 1u ) * 3u;
			return ${ attributes }[ v ].ixe.xyz;

		}
	`;

	const inRange = ( i ) => i.lessThan( uint( R ) );

	const gather = Fn( () => {

		const i = instanceIndex.toVar();
		If( inRange( i ), () => {

			const a = recData.element( i.mul( uint( 2 ) ) ).toVar(), an = recData.element( i.mul( uint( 2 ) ).add( uint( 1 ) ) ).toVar();
			const sum = vec4( 0 ).toVar(), from = vec4( 0 ).toVar();

			Loop( { start: uint( a.w ), end: uint( an.w ), type: 'uint', condition: '<', name: 'f' }, ( { f } ) => {

				const others = fanData.element( f ).toVar();
				const b = recData.element( others.x.mul( uint( 2 ) ) ).xyz.toVar(), c = recData.element( others.y.mul( uint( 2 ) ) ).xyz.toVar();
				const bn = recData.element( others.x.mul( uint( 2 ) ).add( uint( 1 ) ) ).xyz, cn = recData.element( others.y.mul( uint( 2 ) ).add( uint( 1 ) ) ).xyz;

				// One point of the triangle, new each sample.
				const seed = f.mul( uint( 2654435761 ) ).add( u.sample.mul( uint( 40503 ) ) ).mul( uint( 4 ) ).toVar();
				const p = vec2( hash( seed ), hash( seed.add( uint( 1 ) ) ) ).toVar();
				const q = select( p.x.add( p.y ).greaterThan( 1 ), vec2( 1 ).sub( p ), p ).toVar();
				const w0 = float( 1 ).sub( q.x ).sub( q.y ).toVar();
				const position = a.xyz.mul( w0 ).add( b.mul( q.x ) ).add( c.mul( q.y ) ).toVar();
				const shading = an.xyz.mul( w0 ).add( bn.mul( q.x ) ).add( cn.mul( q.y ) ).toVar();
				const normal = select( length( shading ).greaterThan( 1e-8 ), normalize( shading ), vec3( 0, 1, 0 ) ).toVar();
				const faceCross = cross( b.sub( a.xyz ), c.sub( a.xyz ) ).toVar();
				const area = length( faceCross ).mul( 0.5 ).toVar();
				const face = faceCross.div( area.mul( 2 ).max( 1e-12 ) ).toVar();
				face.assign( select( dot( face, normal ).lessThan( 0 ), face.negate(), face ) );
				const origin = position.add( face.mul( u.bias ) ).toVar();

				// A cosine-distributed direction round the normal (Duff's basis).
				const signZ = select( normal.z.greaterThanEqual( 0 ), float( 1 ), float( - 1 ) );
				const ba = float( - 1 ).div( signZ.add( normal.z ) ), bb = normal.x.mul( normal.y ).mul( ba );
				const tangent = vec3( normal.x.mul( normal.x ).mul( ba ).mul( signZ ).add( 1 ), bb.mul( signZ ), normal.x.mul( signZ ).negate() ).toVar();
				const bitangent = vec3( bb, normal.y.mul( normal.y ).mul( ba ).add( signZ ), normal.y.negate() ).toVar();
				const e = vec2( hash( seed.add( uint( 2 ) ) ), hash( seed.add( uint( 3 ) ) ) ).toVar();
				const radius = sqrt( e.x ), phi = e.y.mul( 2 * Math.PI );
				const direction = tangent.mul( radius.mul( cos( phi ) ) ).add( bitangent.mul( radius.mul( sin( phi ) ) ) ).add( normal.mul( sqrt( e.x.oneMinus().max( 0 ) ) ) ).toVar();

				// Irradiance at the point: pi times the mean radiance the
				// cosine rays see, plus the sun.
				const E = vec3( 0 ).toVar(), valid = float( 1 ).toVar();
				If( dot( direction, face ).greaterThan( 0 ), () => {

					const hit = trace( origin, direction ).toVar();
					If( hit.z.equal( 0 ), () => {

						E.addAssign( tint ? u.sky.mul( Math.PI ).mul( tint( origin, direction ) ) : u.sky.mul( Math.PI ) );

					} ).Else( () => {

						// A back face of a one sided surface: the point is
						// inside geometry.
						const corner = corners( hit.z ).toVar();
						If( hit.z.lessThan( 0 ).and( corner.w.greaterThan( 0 ) ), () => {

							valid.assign( 0 );

						} ).Else( () => {

							If( u.emit.greaterThan( 0 ), () => { E.addAssign( emitted( hit.z ).mul( u.emit.mul( Math.PI ) ) ); } );
							If( u.useCache.greaterThan( 0 ).and( corner.x.greaterThanEqual( 0 ) ), () => {

								const packed = uint( abs( corner.w ) ).sub( uint( 1 ) ).toVar();
								const colour = vec3( float( packed.shiftRight( uint( 16 ) ).bitAnd( uint( 255 ) ) ), float( packed.shiftRight( uint( 8 ) ).bitAnd( uint( 255 ) ) ), float( packed.bitAnd( uint( 255 ) ) ) ).div( 255 );
								const c0 = prev.element( uint( corner.x ) ).xyz, c1 = prev.element( uint( corner.y ) ).xyz, c2 = prev.element( uint( corner.z ) ).xyz;
								const cached = c0.mul( float( 1 ).sub( hit.x ).sub( hit.y ) ).add( c1.mul( hit.x ) ).add( c2.mul( hit.y ) );
								E.addAssign( colour.mul( cached ) );

							} );

						} );

					} );

				} );

				// Where this light comes from, weighed by how bright it is.
				const rayLight = dot( E, vec3( 0.2126, 0.7152, 0.0722 ) ).toVar();
				const fromHere = vec4( direction.mul( rayLight ), rayLight ).toVar();
				const cosSun = dot( normal, u.toSun ).toVar();
				If( u.useSun.greaterThan( 0 ).and( cosSun.greaterThan( 0 ) ).and( dot( u.toSun, face ).greaterThan( 0 ) ), () => {

					const sunHere = u.sun.mul( cosSun.mul( visibility( origin, u.toSun ) ) );
					const sunLit = ( tint ? sunHere.mul( tint( origin, u.toSun ) ) : sunHere ).toVar();
					E.addAssign( sunLit );
					const sunLum = dot( sunLit, vec3( 0.2126, 0.7152, 0.0722 ) );
					fromHere.addAssign( vec4( u.toSun.mul( sunLum ), sunLum ) );

				} );

				// The lamps: each one a cone of light from a point, as a SpotLight
				// gives it (intensity over distance squared, a soft edge between
				// its two angles). Unlike the sun they are in every pass, the last
				// one too: nothing lights them live.
				if ( spotCount ) If( u.useSpots.greaterThan( 0 ), () => {

					Loop( { start: uint( 0 ), end: uint( spotCount ), type: 'uint', condition: '<', name: 'k' }, ( { k } ) => {

						const at = spotAt.element( k ), aim = spotAim.element( k ), to = at.xyz.sub( origin ).toVar(), far = length( to ).toVar(), towards = to.div( far.max( 1e-4 ) ).toVar();
						const cosLamp = dot( normal, towards ).toVar(), cone = smoothstep( at.w, aim.w, dot( towards.negate(), aim.xyz ) ).toVar();
						If( cosLamp.greaterThan( 0 ).and( cone.greaterThan( 0 ) ).and( dot( towards, face ).greaterThan( 0 ) ), () => {

							const lamp = spotColour.element( k ).xyz.mul( cosLamp.mul( cone ).mul( visibilityTo( origin, towards, far.sub( 0.05 ) ) ).div( far.mul( far ).max( 0.01 ) ) ).toVar();
							E.addAssign( lamp );
							const lampLum = dot( lamp, vec3( 0.2126, 0.7152, 0.0722 ) );
							fromHere.addAssign( vec4( towards.mul( lampLum ), lampLum ) );

						} );

					} );

				} );

				const weight = w0.mul( area ).mul( valid );
				sum.addAssign( vec4( E.mul( weight ), weight ) );
				from.addAssign( fromHere.mul( weight ) );

			} );

			accum.element( i.mul( uint( 2 ) ) ).addAssign( sum );
			accum.element( i.mul( uint( 2 ) ).add( uint( 1 ) ) ).addAssign( from );

		} );

	} )().computeKernel( [ 64 ] );

	const clear = Fn( () => {

		If( inRange( instanceIndex ), () => {

			accum.element( instanceIndex.mul( uint( 2 ) ) ).assign( vec4( 0 ) );
			accum.element( instanceIndex.mul( uint( 2 ) ).add( uint( 1 ) ) ).assign( vec4( 0 ) );

		} );

	} )().computeKernel( [ 64 ] );

	// The mean, b / w. A record no point reached keeps w = 0: the smoothing
	// fills it from its neighbours.
	const resolve = ( target ) => Fn( () => {

		const i = instanceIndex;
		If( inRange( i ), () => {

			const sums = accum.element( i.mul( uint( 2 ) ) ).toVar();
			target.element( i ).assign( select( sums.w.greaterThan( 0 ), vec4( sums.xyz.div( sums.w.max( 1e-20 ) ), 1 ), vec4( 0 ) ) );

		} );

	} )().computeKernel( [ 64 ] );

	// One averaging step: half itself, half the mean of the records round
	// it, counting only those that have light.
	const relax = ( source, target ) => Fn( () => {

		const i = instanceIndex.toVar();
		If( inRange( i ), () => {

			const a = recData.element( i.mul( uint( 2 ) ) ).w, end = recData.element( i.mul( uint( 2 ) ).add( uint( 1 ) ) ).w;
			const self = source.element( i ).toVar(), around = vec4( 0 ).toVar();
			Loop( { start: uint( a ), end: uint( end ), type: 'uint', condition: '<', name: 'f' }, ( { f } ) => {

				const others = fanData.element( f ).toVar();
				const x = source.element( others.x ).toVar(), y = source.element( others.y ).toVar();
				around.addAssign( vec4( x.xyz.mul( x.w ), x.w ) ).addAssign( vec4( y.xyz.mul( y.w ), y.w ) );

			} );
			const mean = around.xyz.div( around.w.max( 1e-6 ) );
			const has = select( around.w.greaterThan( 0 ), float( 1 ), float( 0 ) );
			// With no light of its own it takes the neighbours' whole.
			const k = select( self.w.greaterThan( 0 ), float( 0.5 ), float( 1 ) ).mul( has );
			target.element( i ).assign( vec4( self.xyz.mul( k.oneMinus() ).add( mean.mul( k ) ), max( self.w, has ) ) );

		} );

	} )().computeKernel( [ 64 ] );

	// Where the light comes from: the mean direction, its length the share of
	// the light that is directional (0: from all round, 1: one direction).
	const resolveFrom = ( target ) => Fn( () => {

		const i = instanceIndex;
		If( inRange( i ), () => {

			const sums = accum.element( i.mul( uint( 2 ) ).add( uint( 1 ) ) ).toVar();
			target.element( i ).assign( select( sums.w.greaterThan( 0 ), vec4( sums.xyz.div( sums.w.max( 1e-20 ) ), 1 ), vec4( 0 ) ) );

		} );

	} )().computeKernel( [ 64 ] );

	// One light buffer a layer, with its own resolve and smoothing kernels.
	const black = new Color( 0, 0, 0 );
	const L = ( layers ?? [ { name: 'main', sun, sky, emission: 1 } ] ).map( ( spec ) => {

		const attr = zeros( R ), light = S( attr ), fromAttr = zeros( R );
		return {
			name: spec.name, spec, attr, gain: uniform( 1 ), tint: uniform( new Color( 1, 1, 1 ) ),
			fromAttr, toFrom: resolveFrom( S( fromAttr ) ),
			toLight: resolve( light ), relax: [ relax( light, tmp ), relax( tmp, light ) ],
		};

	} );
	const kernels = { gather, clear, toPrev: resolve( prev ) };

	let state = 'idle', jobs = [], done = 0, started = 0, seconds = 0;

	function start() {

		jobs = [];
		let index = 0;
		for ( const layer of L ) {

			const { sun: lsun = null, sky: lsky = black, emission = 0, spots: lspots = 0 } = layer.spec;
			const set = () => {

				if ( lsun ) u.toSun.value.copy( lsun.direction ).normalize();
				u.sun.value.copy( lsun ? lsun.color : black );
				u.sky.value.copy( lsky ?? black );
				u.emit.value = emission;
				u.useSpots.value = lspots ? 1 : 0;

			};
			// A layer may ask for fewer bounces or samples than the rest (`bounces`, `finalSamples` in its spec).
			const passes = [
				{ samples, cache: 0, sun: 1 },
				...Array.from( { length: layer.spec.bounces ?? bounces }, () => ( { samples, cache: 1, sun: 1 } ) ),
				{ samples: layer.spec.finalSamples ?? finalSamples, cache: 1, sun: 0, final: true },
			];
			for ( const pass of passes ) {

				jobs.push( () => renderer.compute( kernels.clear, R ) );
				for ( let s = 0; s < pass.samples; s ++ ) {

					const sample = index ++;
					jobs.push( () => {

						set();
						u.sample.value = sample; u.useCache.value = pass.cache; u.useSun.value = lsun ? pass.sun : 0;
						renderer.compute( kernels.gather, R );

					} );

				}

				jobs.push( () => {

					if ( ! pass.final ) { renderer.compute( kernels.toPrev, R ); return; }
					renderer.compute( layer.toLight, R );
					renderer.compute( layer.toFrom, R );
					// An even count ends in the layer's buffer.
					for ( let k = 0; k < smooth * 2; k ++ ) renderer.compute( layer.relax[ k % 2 ], R );

				} );

			}

		}

		state = 'baking'; done = 0; batch = 1; started = performance.now();

	}

	// Submits jobs, then waits for the GPU to finish them before the next
	// batch. The batch grows or shrinks so its GPU time stays near `frameMs`.
	// The first batch is one job: it pays the shader compilation, measured
	// apart in stats.compileSeconds.
	let busy = false, batch = 1, first = true;
	function step() {

		if ( state !== 'baking' || busy ) return;
		const t = performance.now(), n = Math.min( batch, jobs.length - done );
		for ( let k = 0; k < n; k ++ ) jobs[ done ++ ]();
		busy = true;
		renderer.backend.device.queue.onSubmittedWorkDone().then( () => {

			busy = false;
			const ms = performance.now() - t;
			if ( first ) { first = false; stats.compileSeconds = ms / 1000; }
			else batch = Math.max( 1, Math.min( 64, Math.round( batch * budget / Math.max( ms, 1 ) ) ) );
			if ( done === jobs.length && state === 'baking' ) {

				state = 'done';
				seconds = ( performance.now() - started ) / 1000;
				onDone( { seconds, stats } );

			}

		} );

	}

	const stats = { records: R, triangles: T, sceneTriangles, prepareSeconds, stored: false };

	// The bake kept in a file (stored.js). The key: this scene's records and triangles, and what shapes their light.
	const rgb = ( c ) => c ? [ c.r, c.g, c.b ] : null, xyz = ( v ) => v ? [ v.x, v.y, v.z ] : null;
	const key = bakeKey( { recs, geometry, settings: {
		layers: L.map( ( { name, spec: l } ) => ( { name, sun: l.sun ? [ xyz( l.sun.direction ), rgb( l.sun.color ) ] : null, sky: rgb( l.sky ), emission: l.emission ?? 0, spots: l.spots ?? 0, bounces: l.bounces ?? null, finalSamples: l.finalSamples ?? null } ) ),
		spots: spotList, bounces, samples, finalSamples, smooth, bias, maxEdge, sky: rgb( sky ), sun: sun ? [ xyz( sun.direction ), rgb( sun.color ) ] : null, keyExtra,
	} } );
	// A stored bake instead of baking. Refused (false) if it is another scene's: then call start().
	// Its light goes up to the GPU as the one job of a bake, so the page drives it as it drives a
	// bake (step, state, onDone), and a page that bakes behind another one loads it in turn.
	function useStored( file ) {

		const names = L.map( ( l ) => l.name ).join( ',' ), why = ! file ? 'no file' : file.head.key !== key ? `key ${ file.head.key }, this scene ${ key }`
			: file.head.R !== R ? `${ file.head.R } records, this scene ${ R }` : file.head.layers.join( ',' ) !== names ? `layers ${ file.head.layers }, this scene ${ names }` : null;
		if ( why ) { if ( file ) console.warn( 'stored bake refused, baking live:', why ); return false; }
		jobs = [ () => L.forEach( ( l, k ) => {

			const { light, from } = file.layer( k );
			l.attr.array.set( light ); l.attr.needsUpdate = true;
			l.fromAttr.array.set( from ); l.fromAttr.needsUpdate = true;

		} ) ];
		stats.stored = true;
		state = 'baking'; done = 0; batch = 1; started = performance.now();
		return true;

	}

	// The record's light at each vertex: an irradiance.
	// The layers are summed in the vertex stage, each times its live gain and tint.
	const rec = uint( attribute( 'ixRec', 'float' ) );
	const read = ( attr ) => storage( attr, 'vec4', attr.count ).toReadOnly().element( rec );
	const lights = L.map( ( l ) => read( l.attr ).xyz.mul( l.tint ).mul( l.gain ) );
	// A layer with `modulate` (a node, evaluated per pixel) is carried apart
	// and multiplied by it: a pattern finer than the records, such as the
	// moving net of light a tank of water throws into a room.
	const plain = lights.filter( ( _, k ) => ! L[ k ].spec.modulate ), shapedOnes = lights.map( ( x, k ) => [ x, L[ k ].spec.modulate ] ).filter( ( x ) => x[ 1 ] );
	let node = plain.length ? vertexStage( plain.reduce( ( a, b ) => a.add( b ) ) ) : vec3( 0 );
	for ( const [ x, m ] of shapedOnes ) node = node.add( vertexStage( x ).mul( m ) );
	// The layers' directions, each weighed by its light.
	const lum = ( c ) => dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	const direction = vertexStage( L.map( ( l, k ) => read( l.fromAttr ).xyz.mul( lum( lights[ k ] ) ) ).reduce( ( a, b ) => a.add( b ) ).div( lights.map( lum ).reduce( ( a, b ) => a.add( b ) ).max( 1e-6 ) ) );
	// The baked light on a surface whose normal is not the mesh's (a relief
	// from a normal map): the directional share follows the normal, the rest
	// does not. Flat, it is the light as baked. So a relief reads under baked
	// light as it does under a lamp.
	const directional = uniform( 1 );
	const shaped = Fn( () => {

		const m = length( direction ).mul( directional ).clamp( 0, 0.92 ).toVar(), d = normalize( direction.add( vec3( 0, 1e-5, 0 ) ) );
		const bent = float( 1 ).sub( m ).add( m.mul( max( dot( normalWorld, d ), 0 ) ) );
		const flat = float( 1 ).sub( m ).add( m.mul( max( dot( normalWorldGeometry, d ), 0 ) ) );
		return node.mul( bent.div( flat.max( 0.15 ) ).clamp( 0, 2.5 ) );

	} )();
	const layerOf = ( name ) => ( typeof name === 'number' ? L[ name ] : L.find( ( l ) => l.name === name ) ) ?? L[ 0 ];

	return {
		node, stats, start, step, key, useStored,
		// The records on the CPU: positions and normals ( x y z fan n n n fan per record ) and areas (m²). For ambient.js.
		records: { count: R, recs, mass },
		// The light as a file: gzipped bytes (stored.js), for tests/bake_export.mjs. Call it once the bake is done.
		async toFile() {

			const layers = [];
			for ( const l of L ) layers.push( { name: l.name, light: new Float32Array( await renderer.getArrayBufferAsync( l.attr ) ), from: new Float32Array( await renderer.getArrayBufferAsync( l.fromAttr ) ) } );
			return encode( { key, R, layers } );

		},
		// The GPU time a step may take, ms. A page that bakes behind another picture lowers it.
		get frameMs() { return budget; }, set frameMs( ms ) { budget = Math.max( 1, ms ); },
		// name -> { gain, tint }: live uniforms of each layer.
		layers: Object.fromEntries( L.map( ( l ) => [ l.name, { gain: l.gain, tint: l.tint } ] ) ),
		// The baked light replaces the material's light map slot: diffuse
		// indirect light, weighed by the albedo like any irradiance.
		directional, direction,
		applyTo( material ) { material.setupLightMap = () => new IrradianceNode( shaped ); material.needsUpdate = true; return material; },
		// The baked light as a blurred reflection, for a metal no probe reaches (the temple's corridor: the
		// hall's probe is boxed to the hall). A metal takes no diffuse light, so the light map alone left it
		// black: the corridor's bronze bowls. A rough metal reflects about the light around it: the radiance
		// of an even surround of irradiance E is E / pi. Call it after applyTo.
		reflectTo( material ) { material.setupEnvironment = () => new BakedReflectionNode( node ); material.needsUpdate = true; return material; },
		// The records' light (ambient.js, checks): Float32Array of R vec4. A stored bake's light is on the CPU
		// (useStored copies it there), and onDone runs before its first upload: the GPU has no buffer for it
		// yet, and reading it threw (the temple's bee got no light). A live bake's is on the GPU only.
		async read( layer = 0 ) { const attr = layerOf( layer ).attr; return stats.stored ? new Float32Array( attr.array ) : new Float32Array( await renderer.getArrayBufferAsync( attr ) ); },
		// The baked light per square metre of surface (RGB), for checks: it
		// does not depend on how finely the meshes are cut.
		async areaMean( layer = 0 ) {

			const d = await this.read( layer ), sum = [ 0, 0, 0 ];
			let area = 0;
			for ( let r = 0; r < R; r ++ ) { area += mass[ r ]; for ( let k = 0; k < 3; k ++ ) sum[ k ] += d[ r * 4 + k ] * mass[ r ]; }
			return sum.map( ( x ) => x / Math.max( area, 1e-9 ) );

		},
		// GPU milliseconds of one gather sample (n of them, timed between two
		// onSubmittedWorkDone). Only writes the scratch sums.
		async measure( n = 8 ) {

			const queue = renderer.backend.device.queue;
			await queue.onSubmittedWorkDone();
			const t = performance.now();
			for ( let k = 0; k < n; k ++ ) { u.sample.value = 1000 + k; u.useCache.value = 1; u.useSun.value = sun ? 1 : 0; renderer.compute( kernels.gather, R ); }
			await queue.onSubmittedWorkDone();
			return ( performance.now() - t ) / n;

		},
		get state() { return state; },
		get progress() { return state === 'baking' ? done / jobs.length : state === 'done' ? 1 : 0; },
		get seconds() { return seconds; },
		dispose() { for ( const k of [ gather, clear, kernels.toPrev, ...L.flatMap( ( l ) => [ l.toLight, ...l.relax ] ) ] ) k.dispose(); for ( const l of L ) l.toFrom.dispose(); bvh.dispose(); geometry.dispose(); },
	};

}
