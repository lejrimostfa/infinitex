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
//   smooth   a few neighbour averaging steps. They fill the records no
//            point reached and damp the noise of thin facets.
//
// Needs WebGPU and three-mesh-bvh 0.9.18 (its BVHComputeData). The BVH takes
// 4 of the 8 storage buffers a compute stage may bind, so the records and
// their fan ranges share one buffer.
//
// Limits of this first version: meshes must be tessellated finely enough by
// the caller (a triangle only holds light at its corners), surfaces are
// single sided, the sky is one colour.
//
// Event bus: none. The caller drives it with start() and step() and reads
// `state`; `onDone` fires once per bake.

import { BufferAttribute, BufferGeometry, Color, IrradianceNode, Matrix3, Mesh, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, If, Loop, attribute, cos, cross, dot, float, hash, instanceIndex, length, max, normalize, select, sin, sqrt, storage, uint, uniform, vec2, vec3, vec4, vertexStage, abs } from 'three/tsl';
import { BVHComputeData, rayIntersectionResultStruct, rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';

const zeros = ( n ) => new StorageBufferAttribute( new Float32Array( Math.max( n, 2 ) * 4 ), 4 );

// Welds the vertices of `meshes` and builds the fans. Pure CPU.
function prepare( meshes, occluders ) {

	const v = new Vector3(), n = new Vector3(), nm = new Matrix3();
	const keyToRec = new Map();
	const pos = [], nrm = []; // per record
	const tris = []; // r0, r1, r2 per baked triangle
	const bvhPos = [], bvhUv = []; // merged world triangles, 3 vertices each

	const baked = new Set( meshes );
	const all = [ ...meshes, ...occluders.filter( ( m ) => ! baked.has( m ) ) ];
	const colour = new Color();

	for ( const mesh of all ) {

		mesh.updateWorldMatrix( true, false );
		const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, index = g.index;
		const isBaked = baked.has( mesh );
		const flip = mesh.matrixWorld.determinant() < 0;
		nm.getNormalMatrix( mesh.matrixWorld );

		// The diffuse colour the bounces carry (metals have none).
		const mat = mesh.material;
		if ( mesh.userData.bakeAlbedo ) colour.copy( mesh.userData.bakeAlbedo );
		else colour.copy( mat.color ?? new Color( 0.5, 0.5, 0.5 ) ).multiplyScalar( 1 - ( mat.metalness ?? 0 ) );
		const packed = isBaked ? ( Math.round( Math.min( 1, colour.r ) * 255 ) << 16 | Math.round( Math.min( 1, colour.g ) * 255 ) << 8 | Math.round( Math.min( 1, colour.b ) * 255 ) ) : 0;

		const world = new Float32Array( P.count * 3 );
		const recOf = new Float32Array( P.count ).fill( - 1 );
		for ( let i = 0; i < P.count; i ++ ) {

			v.fromBufferAttribute( P, i ).applyMatrix4( mesh.matrixWorld ).toArray( world, i * 3 );
			if ( ! isBaked ) continue;
			n.fromBufferAttribute( N, i ).applyMatrix3( nm ).normalize();
			const key = `${ Math.round( v.x * 1e3 ) },${ Math.round( v.y * 1e3 ) },${ Math.round( v.z * 1e3 ) },${ Math.round( n.x * 16 ) },${ Math.round( n.y * 16 ) },${ Math.round( n.z * 16 ) }`;
			let r = keyToRec.get( key );
			if ( r === undefined ) {

				r = pos.length / 3;
				keyToRec.set( key, r );
				pos.push( v.x, v.y, v.z ); nrm.push( n.x, n.y, n.z );

			}

			recOf[ i ] = r;

		}

		if ( isBaked ) g.setAttribute( 'ixRec', new BufferAttribute( recOf, 1 ) );

		const count = index ? index.count : P.count;
		for ( let t = 0; t + 2 < count; t += 3 ) {

			let i0 = index ? index.getX( t ) : t, i1 = index ? index.getX( t + 1 ) : t + 1, i2 = index ? index.getX( t + 2 ) : t + 2;
			if ( flip ) [ i1, i2 ] = [ i2, i1 ];
			for ( const i of [ i0, i1, i2 ] ) {

				bvhPos.push( world[ i * 3 ], world[ i * 3 + 1 ], world[ i * 3 + 2 ] );
				bvhUv.push( recOf[ i ], packed );

			}

			if ( ! isBaked ) continue;
			const r0 = recOf[ i0 ], r1 = recOf[ i1 ], r2 = recOf[ i2 ];
			if ( r0 === r1 || r1 === r2 || r2 === r0 ) continue;
			tris.push( r0, r1, r2 );

		}

	}

	// Fans: for each record, the two other corners of each of its triangles,
	// in winding order.
	const R = pos.length / 3, T = tris.length / 3;
	const fanStart = new Uint32Array( R + 1 );
	for ( let t = 0; t < T * 3; t ++ ) fanStart[ tris[ t ] + 1 ] ++;
	for ( let r = 0; r < R; r ++ ) fanStart[ r + 1 ] += fanStart[ r ];
	const fans = new Uint32Array( Math.max( T * 3, 2 ) * 4 ), fill = fanStart.slice( 0, R );
	for ( let t = 0; t < T; t ++ ) for ( let k = 0; k < 3; k ++ ) {

		const slot = fill[ tris[ t * 3 + k ] ] ++;
		fans[ slot * 4 ] = tris[ t * 3 + ( k + 1 ) % 3 ];
		fans[ slot * 4 + 1 ] = tris[ t * 3 + ( k + 2 ) % 3 ];

	}

	// Two items a record: position and fan start, normal and fan end
	// (exact in a float up to 16 million fan entries).
	const recs = new Float32Array( Math.max( R, 1 ) * 8 );
	for ( let r = 0; r < R; r ++ ) {

		recs.set( [ pos[ r * 3 ], pos[ r * 3 + 1 ], pos[ r * 3 + 2 ], fanStart[ r ], nrm[ r * 3 ], nrm[ r * 3 + 1 ], nrm[ r * 3 + 2 ], fanStart[ r + 1 ] ], r * 8 );

	}

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( bvhPos ), 3 ) );
	geometry.setAttribute( 'uv1', new BufferAttribute( new Float32Array( bvhUv ), 2 ) );
	geometry.setIndex( new BufferAttribute( Uint32Array.from( { length: bvhPos.length / 3 }, ( _, i ) => i ), 1 ) );

	return { R, T, recs, fans, geometry, sceneTriangles: bvhPos.length / 9 };

}

// meshes     the meshes that take baked light (static, with normals).
// occluders  other static meshes that block light but take none.
// sun        { direction: Vector3 towards the sun, color: Color times intensity }.
// sky        Color, the sky's radiance (uniform).
export function createVertexBake( renderer, { meshes, occluders = [], sun, sky = new Color( 0, 0, 0 ), bounces = 3, samples = 16, finalSamples = 64, smooth = 2, bias = 0.002, frameMs = 30, onDone = () => {} } ) {

	const t0 = performance.now();
	const { R, T, recs, fans, geometry, sceneTriangles } = prepare( meshes, occluders );

	const bvh = new BVHComputeData( new Mesh( geometry ), { attributes: { position: 'vec4f', uv1: 'vec2f' } } );
	bvh.update();
	const prepareSeconds = ( performance.now() - t0 ) / 1000;

	const recData = storage( new StorageBufferAttribute( recs, 4 ), 'vec4', recs.length / 4 ).toReadOnly();
	const fanData = storage( new StorageBufferAttribute( fans, 4 ), 'uvec4', fans.length / 4 ).toReadOnly();
	const prevAttr = zeros( R ), accumAttr = zeros( R ), lightAttr = zeros( R ), tmpAttr = zeros( R );
	const S = ( attr ) => storage( attr, 'vec4', attr.count );
	const prev = S( prevAttr ), accum = S( accumAttr ), light = S( lightAttr ), tmp = S( tmpAttr );

	const u = {
		sample: uniform( 0, 'uint' ), useCache: uniform( 0 ), useSun: uniform( 0 ),
		toSun: uniform( new Vector3( 0, 1, 0 ) ), sun: uniform( new Color() ), sky: uniform( new Color() ), bias: uniform( bias ),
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

	// The records at the corners of a hit triangle and its packed colour.
	const corners = wgslTagFn/* wgsl */`
		// fn
		fn ixBakeCorners( tri: f32 ) -> vec4f {

			let v = ( u32( abs( tri ) ) - 1u ) * 3u;
			let a = ${ attributes }[ v ].uv1;
			return vec4f( a.x, ${ attributes }[ v + 1u ].uv1.x, ${ attributes }[ v + 2u ].uv1.x, a.y );

		}
	`;

	const inRange = ( i ) => i.lessThan( uint( R ) );

	const gather = Fn( () => {

		const i = instanceIndex.toVar();
		If( inRange( i ), () => {

			const a = recData.element( i.mul( uint( 2 ) ) ).toVar(), an = recData.element( i.mul( uint( 2 ) ).add( uint( 1 ) ) ).toVar();
			const sum = vec4( 0 ).toVar();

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
					If( hit.z.lessThan( 0 ), () => {

						valid.assign( 0 );

					} ).ElseIf( hit.z.greaterThan( 0 ), () => {

						If( u.useCache.greaterThan( 0 ), () => {

							const corner = corners( hit.z ).toVar();
							If( corner.x.greaterThanEqual( 0 ), () => {

								const packed = uint( corner.w ).toVar();
								const colour = vec3( float( packed.shiftRight( uint( 16 ) ).bitAnd( uint( 255 ) ) ), float( packed.shiftRight( uint( 8 ) ).bitAnd( uint( 255 ) ) ), float( packed.bitAnd( uint( 255 ) ) ) ).div( 255 );
								const c0 = prev.element( uint( corner.x ) ).xyz, c1 = prev.element( uint( corner.y ) ).xyz, c2 = prev.element( uint( corner.z ) ).xyz;
								const cached = c0.mul( float( 1 ).sub( hit.x ).sub( hit.y ) ).add( c1.mul( hit.x ) ).add( c2.mul( hit.y ) );
								E.addAssign( colour.mul( cached ) );

							} );

						} );

					} ).Else( () => {

						E.addAssign( u.sky.mul( Math.PI ) );

					} );

				} );

				const cosSun = dot( normal, u.toSun ).toVar();
				If( u.useSun.greaterThan( 0 ).and( cosSun.greaterThan( 0 ) ).and( dot( u.toSun, face ).greaterThan( 0 ) ), () => {

					E.addAssign( u.sun.mul( cosSun.mul( visibility( origin, u.toSun ) ) ) );

				} );

				const weight = w0.mul( area ).mul( valid );
				sum.addAssign( vec4( E.mul( weight ), weight ) );

			} );

			accum.element( i ).addAssign( sum );

		} );

	} )().computeKernel( [ 64 ] );

	const clear = Fn( () => {

		If( inRange( instanceIndex ), () => { accum.element( instanceIndex ).assign( vec4( 0 ) ); } );

	} )().computeKernel( [ 64 ] );

	// The mean, b / w. A record no point reached keeps w = 0: the smoothing
	// fills it from its neighbours.
	const resolve = ( target ) => Fn( () => {

		const i = instanceIndex;
		If( inRange( i ), () => {

			const sums = accum.element( i ).toVar();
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

	const kernels = { gather, clear, toPrev: resolve( prev ), toLight: resolve( light ), relax: [ relax( light, tmp ), relax( tmp, light ) ] };

	let state = 'idle', jobs = [], done = 0, started = 0, seconds = 0;

	function start() {

		u.toSun.value.copy( sun.direction ).normalize();
		u.sun.value.copy( sun.color );
		u.sky.value.copy( sky );

		const passes = [
			{ samples, cache: 0, sun: 1 },
			...Array.from( { length: bounces }, () => ( { samples, cache: 1, sun: 1 } ) ),
			{ samples: finalSamples, cache: 1, sun: 0, final: true },
		];
		jobs = [];
		let index = 0;
		for ( const pass of passes ) {

			jobs.push( () => renderer.compute( kernels.clear, R ) );
			for ( let s = 0; s < pass.samples; s ++ ) {

				const sample = index ++;
				jobs.push( () => {

					u.sample.value = sample; u.useCache.value = pass.cache; u.useSun.value = pass.sun;
					renderer.compute( kernels.gather, R );

				} );

			}

			jobs.push( () => {

				if ( ! pass.final ) { renderer.compute( kernels.toPrev, R ); return; }
				renderer.compute( kernels.toLight, R );
				// An even count ends in `light`.
				for ( let k = 0; k < smooth * 2; k ++ ) renderer.compute( kernels.relax[ k % 2 ], R );

			} );

		}

		state = 'baking'; done = 0; started = performance.now();

	}

	// Runs jobs until `frameMs` of CPU time is spent (GPU work is queued, so
	// this bounds the submissions per frame, not the GPU time).
	function step() {

		if ( state !== 'baking' ) return;
		const until = performance.now() + frameMs;
		let ran = 0;
		while ( done < jobs.length && ( ran < 2 || performance.now() < until ) && ran < 8 ) { jobs[ done ++ ](); ran ++; }
		if ( done === jobs.length ) {

			state = 'done';
			seconds = ( performance.now() - started ) / 1000;
			onDone( { seconds, stats } );

		}

	}

	const stats = { records: R, triangles: T, sceneTriangles, prepareSeconds };

	// The record's light at each vertex: an irradiance.
	const node = vertexStage( storage( lightAttr, 'vec4', lightAttr.count ).toReadOnly().element( uint( attribute( 'ixRec', 'float' ) ) ).xyz );

	return {
		node, stats, start, step,
		// The baked light replaces the material's light map slot: diffuse
		// indirect light, weighed by the albedo like any irradiance.
		applyTo( material ) { material.setupLightMap = () => new IrradianceNode( node ); material.needsUpdate = true; return material; },
		// The records' light, for checks: Float32Array of R vec4.
		async read() { return new Float32Array( await renderer.getArrayBufferAsync( lightAttr ) ); },
		// GPU milliseconds of one gather sample (n of them, timed between two
		// onSubmittedWorkDone). Only writes the scratch sums.
		async measure( n = 8 ) {

			const queue = renderer.backend.device.queue;
			await queue.onSubmittedWorkDone();
			const t = performance.now();
			for ( let k = 0; k < n; k ++ ) { u.sample.value = 1000 + k; u.useCache.value = 1; u.useSun.value = 1; renderer.compute( kernels.gather, R ); }
			await queue.onSubmittedWorkDone();
			return ( performance.now() - t ) / n;

		},
		get state() { return state; },
		get progress() { return state === 'baking' ? done / jobs.length : state === 'done' ? 1 : 0; },
		get seconds() { return seconds; },
		dispose() { for ( const k of [ gather, clear, kernels.toPrev, kernels.toLight, ...kernels.relax ] ) k.dispose(); bvh.dispose(); geometry.dispose(); },
	};

}
