// A guided tour for a demo page: one button, one camera path that never
// changes. First the place (a free flight through keys), then the close
// shots: the camera comes within a few centimetres of small things, one
// after the other. Built on the benchmark (bench.js): same button, same
// fixed resolution, and the frame times are measured on the way.
//
//   addTour( { name, renderer, adaptive, camera, controls, path, subjects, begin, end } )
//   path      [ [ t, px, py, pz, lx, ly, lz ], ... ]: where the camera is and
//             what it looks at, t in seconds, rising. A smooth curve goes
//             through the keys (bench.js, along)
//   subjects  [ { at: [ x, y, z ], from: [ x, y, z ], near?, far? }, ... ]:
//             a point on a surface and the direction from it to the camera
//             (bench.js, closeUp). `each` seconds apiece
//   begin, end  what to switch off for the tour and back on after it (the
//             walk, the vehicle, an animation that would move a subject)
//   slot      0 for the lowest button at the bottom right, 1 above it
// ?tour in the URL starts it once the page says it is ready (the page
// calls tour.run() itself when it reads the flag).
// Event bus: 'benchDone' on window at the end (bench.js).

import { addBench, along, closeUp } from './bench.js';

export function addTour( { name, renderer, adaptive = null, camera, controls, path, subjects, each = 5, near = 0.07, far = 1.3, begin, end, slot = 0, label = 'Play the tour' } ) {

	const T = path[ path.length - 1 ][ 0 ];
	return addBench( { name, seconds: T + subjects.length * each, renderer, adaptive, label, slot, begin, end,
		pose( t ) {

			if ( t >= T ) { closeUp( camera, controls, subjects, t - T, { each, near, far } ); return; }
			const [ x, y, z, lx, ly, lz ] = along( path, t );
			camera.position.set( x, y, z );
			controls.target.set( lx, ly, lz );
			camera.lookAt( lx, ly, lz );

		},
	} );

}
