// A benchmark for a demo page: a Play button that walks the camera along a
// path that never changes, at a fixed resolution, and measures every frame.
// The same walk on every run and every machine: two builds, or two
// computers, can be compared on it.
//
//   const bench = addBench( { name, seconds, renderer, adaptive, pose( t ), begin(), end() } );
//   pose( t )   puts the camera (and whatever moves) where it is t seconds into the walk
//   begin, end  what to switch off for the walk and back on after it
//   bench.run() -> Promise of the result (also on window.__ix.bench for tests/bench.mjs)
//   ?bench in the URL starts it as soon as the page is ready.
//
// During the walk the adaptive resolution is held and the pixel ratio is 1.
// The result: mean and median images a second, the slowest 1% of frames,
// the worst frame, draw calls and triangles of the last frame.
//
// Event bus: 'benchDone' on window, detail: the result.

// A smooth curve through keys [ t, ...values ] (Catmull-Rom, tangents by time): the values at time t.
export function along( keys, t ) {

	let i = 0;
	while ( i < keys.length - 2 && t > keys[ i + 1 ][ 0 ] ) i ++;
	const k0 = keys[ Math.max( 0, i - 1 ) ], k1 = keys[ i ], k2 = keys[ i + 1 ], k3 = keys[ Math.min( keys.length - 1, i + 2 ) ];
	const u = Math.min( 1, Math.max( 0, ( t - k1[ 0 ] ) / ( k2[ 0 ] - k1[ 0 ] ) ) ), u2 = u * u, u3 = u2 * u;
	return k1.slice( 1 ).map( ( p1, c ) => {

		const p0 = k0[ c + 1 ], p2 = k2[ c + 1 ], p3 = k3[ c + 1 ];
		const m1 = ( p2 - p0 ) / Math.max( 1e-6, k2[ 0 ] - k0[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] ), m2 = ( p3 - p1 ) / Math.max( 1e-6, k3[ 0 ] - k1[ 0 ] ) * ( k2[ 0 ] - k1[ 0 ] );
		return ( 2 * u3 - 3 * u2 + 1 ) * p1 + ( u3 - 2 * u2 + u ) * m1 + ( - 2 * u3 + 3 * u2 ) * p2 + ( u3 - u2 ) * m2;

	} );

}

// Aims a camera as a walker's head: a heading and a tilt in degrees (0 north, 90 west; up positive).
export function aim( camera, controls, x, y, z, heading, tilt ) {

	const D = Math.PI / 180, h = heading * D, v = Math.min( 88, Math.max( - 88, tilt ) ) * D, c = Math.cos( v );
	camera.position.set( x, y, z );
	camera.rotation.set( v, h, 0, 'YXZ' );
	controls.target.set( x - Math.sin( h ) * c * 6, y + Math.sin( v ) * 6, z - Math.cos( h ) * c * 6 );

}

// A close-up tour: one subject after the other, `each` seconds apiece. The camera comes in along
// the subject's `from` (a direction, from the surface to the camera) from `far` to `near` metres,
// drifts a little sideways while it is there, and looks at the point `at` all along. The focus is
// on the surface (controls.target), so the lens treats it as the macro shot it is.
// subjects: [ { at: [ x, y, z ], from: [ x, y, z ], near?, far? } ]
export function closeUp( camera, controls, subjects, t, { each = 5, far = 1.3, near = 0.07 } = {} ) {

	const k = Math.min( subjects.length - 1, Math.floor( t / each ) ), u = Math.min( 1, ( t - k * each ) / each ), s = subjects[ k ];
	const l = Math.hypot( ...s.from ), n = s.from.map( ( v ) => v / l ), e = Math.min( 1, u / 0.6 ), ease = e * e * ( 3 - 2 * e );
	const d = ( s.far ?? far ) + ( ( s.near ?? near ) - ( s.far ?? far ) ) * ease;
	// Sideways: level, across the line of sight.
	const sl = Math.hypot( n[ 2 ], n[ 0 ] ) || 1, side = [ n[ 2 ] / sl, 0, - n[ 0 ] / sl ], drift = ( u - 0.5 ) * 0.07 * ( 0.3 + ease );
	camera.position.set( s.at[ 0 ] + n[ 0 ] * d + side[ 0 ] * drift, s.at[ 1 ] + n[ 1 ] * d, s.at[ 2 ] + n[ 2 ] * d + side[ 2 ] * drift );
	camera.lookAt( s.at[ 0 ] + side[ 0 ] * drift * 0.6, s.at[ 1 ], s.at[ 2 ] + side[ 2 ] * drift * 0.6 );
	controls.target.set( ...s.at );

}

// The buttons and their result panels stand in one column at the bottom right, the panels on top.
// The column stands above the vehicle's button (flyhud.js, same corner) when the page has one.
function column() {

	let box = document.getElementById( 'ix-bench' );
	if ( box ) return box;
	const css = document.createElement( 'style' );
	css.textContent = '#ix-bench{position:fixed;right:12px;bottom:12px;z-index:5;display:flex;flex-direction:column;align-items:flex-end;gap:8px}' +
		'body:not(.ix-touch):has(#ix-fly-btn) #ix-bench{bottom:62px}body.film #ix-bench{display:none}';
	document.head.append( css );
	box = document.createElement( 'div' );
	box.id = 'ix-bench';
	document.body.append( box );
	return box;

}

// label: the button's words. slot: 0 for the lowest button, 1 for the one above it.
export function addBench( { name, seconds, renderer, adaptive = null, pose, begin = () => {}, end = () => {}, label = 'Play the benchmark', slot = 0 } ) {

	const button = document.createElement( 'button' ), panel = document.createElement( 'div' );
	button.textContent = label;
	button.style.cssText = `order:${ - slot };font:600 13px system-ui,sans-serif;color:#101114;background:#e0a93b;border:0;border-radius:6px;padding:8px 12px;cursor:pointer`;
	panel.style.cssText = 'order:-10;display:none;white-space:pre;font:12px/1.5 ui-monospace,monospace;color:#e8e6e3;background:rgba(16,17,20,.9);border:1px solid #2a2c31;border-radius:8px;padding:10px 12px';
	column().append( button, panel );
	let running = null;

	function run() {

		if ( running ) return running;
		running = new Promise( ( done ) => {

			const ratio = renderer.getPixelRatio(), times = [], stamps = [];
			if ( adaptive ) adaptive.hold = true;
			renderer.setPixelRatio( 1 );
			begin();
			button.textContent = 'Running...'; button.disabled = true; panel.style.display = 'none';
			let start = 0, last = 0;
			const frame = ( now ) => {

				if ( ! start ) { start = last = now; pose( 0 ); requestAnimationFrame( frame ); return; }
				const t = ( now - start ) / 1000;
				times.push( now - last ); stamps.push( t ); last = now;
				if ( t < seconds ) { pose( t ); requestAnimationFrame( frame ); return; }
				// The first second is left out: shaders still compile on a first run.
				const kept = times.slice( Math.max( 1, times.findIndex( ( _, i ) => times.slice( 0, i ).reduce( ( a, b ) => a + b, 0 ) > 1000 ) ) ).sort( ( a, b ) => a - b );
				const mean = kept.reduce( ( a, b ) => a + b, 0 ) / kept.length, at = ( q ) => kept[ Math.min( kept.length - 1, Math.floor( kept.length * q ) ) ], info = renderer.info.render, size = renderer.domElement;
				// When the three longest frames came, seconds into the walk: a hitch at the same place every run is a shader being compiled there.
				const hitches = times.map( ( ms, i ) => [ + stamps[ i ].toFixed( 1 ), Math.round( ms ) ] ).filter( ( h ) => h[ 0 ] > 1 ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, 3 );
				const result = { name, seconds, hitches, frames: kept.length, fps: + ( 1000 / mean ).toFixed( 1 ), medianFps: + ( 1000 / at( 0.5 ) ).toFixed( 1 ), low1Fps: + ( 1000 / at( 0.99 ) ).toFixed( 1 ), worstMs: + kept[ kept.length - 1 ].toFixed( 1 ), meanMs: + mean.toFixed( 2 ), drawCalls: info.drawCalls, triangles: info.triangles, width: size.width, height: size.height };
				end();
				renderer.setPixelRatio( ratio );
				if ( adaptive ) adaptive.hold = false;
				panel.textContent = `${ name }: ${ result.width } x ${ result.height }, ${ seconds } s\n` +
					`mean        ${ result.fps } images a second (${ result.meanMs } ms)\n` +
					`median      ${ result.medianFps }\n` +
					`slowest 1%  ${ result.low1Fps }\n` +
					`worst frame ${ result.worstMs } ms\n` +
					`hitches     ${ hitches.map( ( h ) => h[ 1 ] + ' ms at ' + h[ 0 ] + ' s' ).join( ', ' ) }\n` +
					`draw calls  ${ result.drawCalls }, triangles ${ Math.round( result.triangles / 1000 ) } k`;
				panel.style.display = 'block';
				button.textContent = label; button.disabled = false;
				console.log( 'bench ' + JSON.stringify( result ) );
				dispatchEvent( new CustomEvent( 'benchDone', { detail: result } ) );
				running = null;
				done( result );

			};
			requestAnimationFrame( frame );

		} );
		return running;

	}

	button.addEventListener( 'click', run );
	return { run, button, panel };

}
