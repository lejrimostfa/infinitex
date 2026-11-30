// Life in the baths' tank: schools of fish and a kelp forest, shaded as the
// tank shades everything (tank.js tankMaterial: light from above, caustics,
// haze by water path).
//   fish   one mesh per school, instanced. A fish is a small body by code
//          (a flattened spindle and a forked tail). Each keeps a slot on
//          the school's loop, with its own offset across and up; the loop
//          is an ellipse in the open water. The tail beats in the vertex
//          stage, each fish at its own phase.
//   kelp   tall blades rooted in the sand, in groves at both ends of the
//          tank: instanced ribbons that sway, more at the top.
// In three a positionNode runs after the instance's matrix: positionLocal is
// then already placed in the tank. So every shape term reads the mesh's own
// vertex (positionGeometry), and a fish's sideways beat is given along its
// own side axis, sent per instance.
// Positions are a function of time only: the same frame for the same clock.
//
// Event bus: none. update( t ) once per frame.

import * as THREE from 'three/webgpu';
import { attribute, float, hash, instanceIndex, mix, mx_worley_noise_float, positionGeometry, positionLocal, positionWorld, sin, smoothstep, vec2, vec3 } from 'three/tsl';

// A fish, nose on +z, `length` long.
function fishGeometry( length ) {

	const body = new THREE.SphereGeometry( 0.5, 14, 10 );
	body.scale( 0.16 * length, 0.3 * length, 0.78 * length );
	// The tail: a forked fin behind, flat.
	const L = length, tail = new THREE.BufferGeometry();
	tail.setAttribute( 'position', new THREE.Float32BufferAttribute( [ 0, 0, - 0.3 * L, 0, 0.2 * L, - 0.62 * L, 0, 0.03 * L, - 0.5 * L, 0, 0, - 0.3 * L, 0, - 0.03 * L, - 0.5 * L, 0, - 0.2 * L, - 0.62 * L, 0, 0, - 0.3 * L, 0, 0.03 * L, - 0.5 * L, 0, - 0.03 * L, - 0.5 * L ], 3 ) );
	tail.setAttribute( 'normal', new THREE.Float32BufferAttribute( new Array( 9 ).fill( [ 1, 0, 0 ] ).flat(), 3 ) );
	tail.setAttribute( 'uv', new THREE.Float32BufferAttribute( new Array( 18 ).fill( 0 ), 2 ) );
	// A dorsal fin, an anal fin and two pectorals: flat triangles.
	const fins = [ [ 0, 0.14, 0.1, 0, 0.3, - 0.12, 0, 0.13, - 0.2 ], [ 0, - 0.13, - 0.02, 0, - 0.26, - 0.2, 0, - 0.11, - 0.24 ], [ 0.07, - 0.04, 0.14, 0.2, - 0.12, 0.0, 0.07, - 0.08, 0.04 ], [ - 0.07, - 0.04, 0.14, - 0.2, - 0.12, 0.0, - 0.07, - 0.08, 0.04 ] ].flat().map( ( x ) => x * L );
	const b = body.toNonIndexed(), extra = ( n, normal ) => new Array( n ).fill( normal ).flat();
	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( [ ...b.attributes.position.array, ...tail.attributes.position.array, ...fins ], 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( [ ...b.attributes.normal.array, ...tail.attributes.normal.array, ...extra( 6, [ 1, 0, 0 ] ), ...extra( 6, [ 0, 1, 0 ] ) ], 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( [ ...b.attributes.uv.array, ...tail.attributes.uv.array, ...new Array( 24 ).fill( 0 ) ], 2 ) );
	return g;

}

// A manta ray, nose on +z, `span` wide: a flat diamond with a thin tail. Its wings beat in the vertex stage.
function rayGeometry( span ) {

	const g = new THREE.PlaneGeometry( span, span * 0.62, 16, 6 ).rotateX( - Math.PI / 2 ), P = g.attributes.position;
	for ( let i = 0; i < P.count; i ++ ) {

		const x = P.getX( i ) / ( span / 2 ), z = P.getZ( i ) / ( span * 0.31 ); // -1 to 1
		const chord = Math.pow( 1 - Math.abs( x ), 0.75 ); // the wing narrows to its tip
		P.setXYZ( i, P.getX( i ), ( 1 - x * x ) * ( 1 - z * z ) * 0.07 * span, ( z * chord + ( 1 - chord ) * 0.25 - Math.abs( x ) * 0.25 ) * span * 0.31 );

	}

	g.computeVertexNormals();
	return g.toNonIndexed();

}

// position: the fragment in the room's own frame (temple/roomkit.js roomFrame; default the world's).
export function createSealife( { group, tankMaterial, time, centre, floorAt, spans, whale, arc, position = positionWorld } ) {

	const glass = arc; // { from, to, R }: the window's arc of the hall's wall

	// Fish keep this far from the whale's axis, m. They do it by height: those under its
	// line dive, those over it rise. So none hangs between it and the glass: it passes in
	// clear water, the schools below it over the reef and above it under the surface.
	const PART = 13;

	const schools = [];
	const m4 = new THREE.Matrix4(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Matrix4(), up = new THREE.Vector3( 0, 1, 0 ), one = new THREE.Vector3( 1, 1, 1 ), side = new THREE.Vector3();

	// loop: [ centre x offset, y, z offset, radius x, radius z ]; arc: share of the loop the school fills.
	// fin: the colour of the tail and the fins. stripe: a line of that colour along the upper flank.
	// bars: so many pale bars across the body. Without them the fish is of one colour.
	function school( { count, length, colour, colour2, loop, period, arc, spread, seed, beat, ray = false, fin = null, stripe = null, bars = 0 } ) {

		const tint = hash( float( instanceIndex ).add( seed ) );
		// Darker on the back, pale on the belly (countershading), a sheen that varies from fish to fish.
		const base = vec3( ...colour ).mul( tint.mul( 0.5 ).add( 0.75 ) ).mul( positionGeometry.y.div( length * 0.15 ).clamp( - 1, 1 ).mul( 0.3 ).add( 0.85 ) ).add( vec3( ...colour2 ).mul( tint.mul( 0.25 ) ) );
		// Its skin: rows of overlapping scales from the gill to the tail (each a
		// little brighter or duller than its neighbours, dark at its rim), a
		// dark line along the flank, a round eye. A ray's skin is smooth.
		const sz = positionGeometry.z.div( length ), sy = positionGeometry.y.div( length );
		// Scales of the same size on every fish, about 3 cm: a small fish has a dozen along its flank, a hunter seventy.
		const grid = vec2( positionGeometry.z.mul( 34 ), positionGeometry.y.mul( 40 ) ), row = grid.y.floor(), col = grid.x.add( row.mod( 2 ).mul( 0.5 ) );
		const inScale = vec2( col.fract().sub( 0.5 ), grid.y.fract() ), far = inScale.length();
		const scale = hash( col.floor().add( row.mul( 57 ) ).add( seed ) ).mul( 0.5 ).add( 0.8 ).mul( float( 1.08 ).sub( smoothstep( float( 0.4 ), float( 0.56 ), far ).mul( 0.5 ) ).sub( inScale.y.mul( 0.08 ) ) );
		const onBody = smoothstep( float( 0.2 ), float( 0.29 ), sz ).oneMinus();
		const flank = smoothstep( float( 0.012 ), float( 0.03 ), sy.sub( 0.03 ).abs() ).mul( 0.3 ).add( 0.7 );
		const eye = vec2( sz.sub( 0.31 ), sy.sub( 0.045 ) ).length();
		// Its markings. The body is a spindle 0.39 long each way and 0.15 high at its middle: what is
		// beyond that outline is a fin, what is behind it the tail.
		const sx = positionGeometry.x.div( length ), outline = sz.div( 0.39 ).pow( 2 ).oneMinus().max( 0 ).sqrt().mul( 0.15 );
		const onFin = smoothstep( float( - 0.31 ), float( - 0.36 ), sz ).max( smoothstep( float( 0.0 ), float( 0.012 ), sy.abs().sub( outline ) ) ).max( smoothstep( float( 0.082 ), float( 0.092 ), sx.abs() ) );
		let coat = base.mul( mix( float( 1 ), scale.mul( flank ), onBody ) );
		if ( bars ) coat = mix( coat, vec3( 0.9, 0.88, 0.8 ).mul( scale ), smoothstep( float( 0.07 ), float( 0.1 ), sz.mul( bars * 1.8 ).add( 0.5 ).fract().sub( 0.5 ).abs() ).oneMinus().mul( smoothstep( float( 0.3 ), float( 0.24 ), sz.abs() ) ) );
		if ( stripe ) coat = mix( coat, vec3( ...stripe ).mul( scale ), smoothstep( float( 0.05 ), float( 0.065 ), sy ).mul( smoothstep( float( 0.115 ), float( 0.1 ), sy ) ) );
		if ( fin ) coat = mix( coat, vec3( ...fin ).mul( tint.mul( 0.3 ).add( 0.85 ) ), onFin );
		const skin = mix( vec3( 0.02 ), mix( vec3( 0.85, 0.8, 0.6 ), coat, smoothstep( float( 0.036 ), float( 0.044 ), eye ) ), smoothstep( float( 0.02 ), float( 0.027 ), eye ) );
		const material = tankMaterial( ray ? base : skin, { caustics: 1.2, side: THREE.DoubleSide, colour: ray ? 0 : 1 } );
		// The beat: the body swings sideways, more towards the tail.
		const back = positionGeometry.z.div( length ).negate().add( 0.3 ).clamp( 0, 1 );
		const swing = sin( time.mul( beat ).add( tint.mul( 40 ) ).add( positionGeometry.z.mul( 5 / length ) ) ).mul( back.mul( back ) ).mul( length * 0.16 );
		// A ray beats its wings up and down instead, the tips trailing the roots.
		const flap = sin( time.mul( beat ).add( tint.mul( 40 ) ).sub( positionGeometry.x.abs().mul( 3 / length ) ) ).mul( positionGeometry.x.div( length / 2 ).pow( 2 ) ).mul( length * 0.2 );
		material.positionNode = ray ? positionLocal.add( vec3( 0, flap, 0 ) ) : positionLocal.add( attribute( 'side', 'vec3' ).mul( swing ) );
		const geometry = ray ? rayGeometry( length ) : fishGeometry( length ), sides = new THREE.InstancedBufferAttribute( new Float32Array( count * 3 ), 3 );
		geometry.setAttribute( 'side', sides );
		const mesh = new THREE.InstancedMesh( geometry, material, count );
		mesh.frustumCulled = false;
		group.add( mesh );
		let k = seed * 7919 + 13;
		const rnd = () => ( k = ( k * 16807 ) % 2147483647 ) / 2147483647;
		const fish = Array.from( { length: count }, () => ( { slot: ( rnd() - 0.5 ) * arc, side: ( rnd() - 0.5 ) * 2 * spread[ 0 ], rise: ( rnd() - 0.5 ) * 2 * spread[ 1 ], size: 0.75 + rnd() * 0.5, drift: rnd() * 6.28 } ) );
		const at = ( u, f, t, out ) => {

			const w = u * 2 * Math.PI, wob = Math.sin( t * 0.3 + f.drift );
			const rx = loop[ 3 ] + f.side * ( 1 + 0.2 * wob ), rz = loop[ 4 ] + f.side * ( 1 + 0.2 * wob );
			return out.set( centre.x + loop[ 0 ] + Math.cos( w ) * rx, loop[ 1 ] + f.rise + Math.sin( w * 2 + f.drift ) * 0.5 + wob * 0.25, centre.z + loop[ 2 ] + Math.sin( w ) * rz );

		};
		schools.push( ( t, where, heading ) => {

			fish.forEach( ( f, i ) => {

				const u = t / period + f.slot;
				at( u, f, t, here ); at( u + 0.004 * Math.sign( period ), f, t, ahead ); // ahead: the way it swims (a negative period turns the other way)
				// They part before the whale: pushed off its axis, the nearer the further.
				if ( where ) for ( const p of [ here, ahead ] ) {

					const dx = p.x - where.x, dy = p.y - where.y, dz = p.z - where.z, along = Math.max( - whale.half, Math.min( whale.half, dx * heading.x + dy * heading.y + dz * heading.z ) );
					const ox = dx - heading.x * along, oy = dy - heading.y * along, oz = dz - heading.z * along, d = Math.hypot( ox, oy, oz );
					if ( d < PART ) p.y = Math.max( floorAt( p.x, p.z ) + 0.4, p.y + ( oy < 0 ? - 1 : 1 ) * ( PART - d ) * 1.15 );

				}

				// None goes through the glass: the hall is a cylinder (arc.R), the tank is outside it. A fish
				// that would come within a body's length of the acrylic follows it instead.
				for ( const p of [ here, ahead ] ) { const r = Math.hypot( p.x, p.z ), keep = glass.R + 0.6 + length * f.size; if ( r < keep ) { p.x *= keep / r; p.z *= keep / r; } }
				look.lookAt( ahead, here, up ); // the nose on +z towards `ahead`
				q.setFromRotationMatrix( look );
				m4.compose( here, q, one.setScalar( f.size ) );
				mesh.setMatrixAt( i, m4 );
				side.set( 1, 0, 0 ).applyQuaternion( q );
				sides.setXYZ( i, side.x, side.y, side.z );

			} );
			mesh.instanceMatrix.needsUpdate = true;
			sides.needsUpdate = true;

		} );

	}

	// Loops are ellipses round a point 9 m behind the middle of the glass: the whale's path cuts through them.
	// Fusiliers, a big loose school in the open water: silver blue, a yellow line along the back, a yellow tail.
	school( { count: 420, length: 0.7, colour: [ 0.5, 0.64, 0.8 ], colour2: [ 0.2, 0.32, 0.45 ], stripe: [ 0.88, 0.72, 0.2 ], fin: [ 0.86, 0.68, 0.2 ], loop: [ - 2, 3.2, 0, 13, 4.5 ], period: 58, arc: 0.3, spread: [ 1.6, 1.4 ], seed: 3, beat: 8 } );
	// Orange fish with violet fins, low over the corals, slower, the other way round.
	school( { count: 180, length: 0.5, colour: [ 0.98, 0.5, 0.1 ], colour2: [ 0.4, 0.1, 0.1 ], fin: [ 0.7, 0.3, 0.62 ], loop: [ 6, 0.6, - 1, 8, 4 ], period: - 70, arc: 0.35, spread: [ 1.6, 1.0 ], seed: 7, beat: 10 } );
	// Blue fish with a yellow tail, a tight ball that turns in a small circle high up.
	school( { count: 160, length: 0.4, colour: [ 0.12, 0.34, 0.95 ], colour2: [ 0.1, 0.2, 0.3 ], fin: [ 0.98, 0.82, 0.12 ], loop: [ - 9, 19.5, - 1, 3.4, 2.6 ], period: 34, arc: 0.9, spread: [ 1.1, 1.2 ], seed: 11, beat: 12 } );
	// Red fish with pale bars in the sea grass, by the glass.
	school( { count: 140, length: 0.34, colour: [ 0.9, 0.2, 0.1 ], colour2: [ 0.4, 0.25, 0.1 ], bars: 3, fin: [ 0.95, 0.45, 0.12 ], loop: [ - 4, 0.3, - 3.5, 10, 2 ], period: 52, arc: 0.5, spread: [ 0.9, 0.5 ], seed: 13, beat: 13 } );
	// A few large hunters patrolling.
	school( { count: 9, length: 2.4, colour: [ 0.3, 0.36, 0.42 ], colour2: [ 0.2, 0.2, 0.2 ], fin: [ 0.6, 0.52, 0.2 ], loop: [ 0, 2.6, - 1, 17, 6 ], period: - 96, arc: 0.5, spread: [ 1.5, 2 ], seed: 17, beat: 4 } );
	// Manta rays, gliding along the glass.
	school( { count: 5, length: 4.2, colour: [ 0.16, 0.18, 0.22 ], colour2: [ 0.3, 0.3, 0.3 ], loop: [ 3, 19.5, - 2.5, 15, 3 ], period: 120, arc: 0.6, spread: [ 1.2, 1.2 ], seed: 23, beat: 1.5, ray: true } );

	// Kelp: blades up to 9 m, in two groves.
	{

		// A blade 1 m tall (scaled per plant), rooted at y = 0, narrowing to a point.
		const blade = new THREE.PlaneGeometry( 0.26, 1, 1, 18 );
		blade.translate( 0, 0.5, 0 );
		{ const P = blade.attributes.position; for ( let i = 0; i < P.count; i ++ ) P.setX( i, P.getX( i ) * ( 1 - 0.85 * P.getY( i ) ) ); }
		const id = float( instanceIndex ), h = positionGeometry.y; // 0 at the root, 1 at the tip
		const green = vec3( 0.1, 0.15, 0.035 ).mul( hash( id.add( 3 ) ).mul( 0.6 ).add( 0.7 ) ).mul( h.mul( 0.7 ).add( 0.5 ) );
		const material = tankMaterial( green, { caustics: 0.5, side: THREE.DoubleSide } );
		// A slow sway that grows up the blade (up to about 0.9 m at the tip),
		// each blade at its own phase, and a ripple running along it.
		const phase = hash( id ).mul( 40 );
		const sway = sin( time.mul( 0.45 ).add( phase ) ).mul( h.mul( h ) ).mul( 0.9 ).add( sin( time.mul( 0.9 ).add( h.mul( 9 ) ).add( phase ) ).mul( h ).mul( 0.12 ) );
		// The whale's passing lays the blades over, away from it.
		const off = whale.fromWhale( positionLocal ), lay = smoothstep( float( 5 ), float( 20 ), off.length() ).oneMinus().mul( h.mul( h ) ).mul( 0.5 );
		material.positionNode = positionLocal.add( vec3( sway, 0, sway.mul( 0.6 ) ) ).add( vec3( off.x, 0, off.z ).normalize().mul( lay ).mul( attribute( 'tall', 'float' ) ) );
		const COUNT = 620, mesh = new THREE.InstancedMesh( blade, material, COUNT );
		mesh.frustumCulled = false;
		let k = 4242;
		const rnd = () => ( k = ( k * 16807 ) % 2147483647 ) / 2147483647;
		const e = new THREE.Euler(), talls = new Float32Array( COUNT );
		for ( let i = 0; i < COUNT; i ++ ) {

			const s = spans[ i % spans.length ], a = s.a + ( rnd() - 0.5 ) * s.width, r = s.r + ( rnd() - 0.5 ) * s.depth;
			const x = r * Math.sin( a ), z = r * Math.cos( a ), tall = 5 + rnd() * rnd() * 11;
			m4.compose( here.set( x, floorAt( x, z ) - 0.1, z ), q.setFromEuler( e.set( 0, rnd() * Math.PI, 0 ) ), one.set( 0.7 + rnd() * 0.8, tall, 1 ) );
			mesh.setMatrixAt( i, m4 );
			talls[ i ] = tall;

		}

		blade.setAttribute( 'tall', new THREE.InstancedBufferAttribute( talls, 1 ) );
		group.add( mesh );

	}

	// Along the glass: a meadow of sea grass and a reef of coral heads.
	{

		let k = 99;
		const rnd = () => ( k = ( k * 16807 ) % 2147483647 ) / 2147483647, e = new THREE.Euler();
		const spot = ( near, far ) => { const a = arc.from + ( 0.06 + 0.88 * rnd() ) * ( arc.to - arc.from ), r = arc.R + near + rnd() * rnd() * ( far - near ), x = r * Math.sin( a ), z = r * Math.cos( a ); return here.set( x, floorAt( x, z ), z ); };
		const blade = new THREE.PlaneGeometry( 0.05, 1, 1, 6 ).translate( 0, 0.5, 0 ), id = float( instanceIndex ), h = positionGeometry.y;
		const grass = tankMaterial( vec3( 0.16, 0.3, 0.07 ).mul( hash( id.add( 5 ) ).mul( 0.6 ).add( 0.7 ) ).mul( h.mul( 0.8 ).add( 0.4 ) ), { caustics: 0.8, side: THREE.DoubleSide, shadowed: true } );
		const sway = sin( time.mul( 0.8 ).add( hash( id ).mul( 40 ) ).add( positionLocal.x.mul( 0.4 ) ) ).mul( h.mul( h ) ).mul( 0.22 );
		grass.positionNode = positionLocal.add( vec3( sway, 0, sway.mul( 0.5 ) ) );
		const GRASS = 5200, meadow = new THREE.InstancedMesh( blade, grass, GRASS );
		meadow.frustumCulled = false;
		for ( let i = 0; i < GRASS; i ++ ) { spot( 0.7, 14 ); m4.compose( here, q.setFromEuler( e.set( ( rnd() - 0.5 ) * 0.4, rnd() * Math.PI, ( rnd() - 0.5 ) * 0.4 ) ), one.set( 1 + rnd() * 2, 0.5 + rnd() * rnd() * 1.6, 1 ) ); meadow.setMatrixAt( i, m4 ); }
		group.add( meadow );
		// Coral heads: lumpy domes in warm colours, their polyps a pattern of cells.
		const head = new THREE.IcosahedronGeometry( 1, 2 ), P = head.attributes.position, v = new THREE.Vector3();
		for ( let i = 0; i < P.count; i ++ ) { v.fromBufferAttribute( P, i ); v.multiplyScalar( 1 + 0.16 * Math.sin( v.x * 5 ) * Math.sin( v.y * 4 + 1 ) + 0.1 * Math.sin( v.z * 9 ) ); P.setXYZ( i, v.x, Math.max( - 0.2, v.y ) * 0.7, v.z ); }
		head.computeVertexNormals();
		const pick = hash( id.add( 31 ) ), warm = vec3( 0.85, 0.3, 0.32 ).mix( vec3( 0.95, 0.6, 0.2 ), smoothstep( float( 0.25 ), float( 0.3 ), pick ) ).mix( vec3( 0.55, 0.3, 0.75 ), smoothstep( float( 0.55 ), float( 0.6 ), pick ) ).mix( vec3( 0.85, 0.8, 0.35 ), smoothstep( float( 0.8 ), float( 0.85 ), pick ) );
		const coral = tankMaterial( warm.mul( mx_worley_noise_float( position.mul( 7 ) ).mul( 0.7 ).add( 0.45 ) ), { caustics: 1.2, shadowed: true, colour: 1 } );
		const CORAL = 320, reef = new THREE.InstancedMesh( head, coral, CORAL );
		reef.frustumCulled = false;
		for ( let i = 0; i < CORAL; i ++ ) { spot( 1.2, 16 ); const sz = 0.35 + rnd() * rnd() * 1.5; m4.compose( here, q.setFromEuler( e.set( 0, rnd() * 6.28, 0 ) ), one.set( sz * ( 0.8 + rnd() * 0.5 ), sz * ( 0.6 + rnd() * 0.8 ), sz ) ); reef.setMatrixAt( i, m4 ); }
		group.add( reef );

	}

	return { update( t, where = null, heading = null ) { for ( const s of schools ) s( t, where, heading ); } };

}
