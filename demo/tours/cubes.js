// The All matters page's tour (tour.js, through app.js): a flight over the
// wall of cubes, then close shots on eight of its most striking matters,
// from the front row to the back: yarn, metal, skin, feathers, rust,
// glass, a wing's scales, embers.
// The cubes are found by their English name (cubelist_en.js), so the shots
// follow the wall if the catalogue moves. Each point is on the cube's
// front face (it looks at +z, flat to 2.5 cm from its edges): checked by
// raycasting in the running page. `from` is the face's normal tilted up
// and sideways, so the sun (up, right, front) grazes the relief.
// Speeds: the flight stays under 1 m/s, the close shots start 50 cm out.
// Event bus: none of its own (bench.js sends 'benchDone' at the end).

import { leadIn } from './lead.js';

// [ English name, x and y on the face from its centre (m), sideways tilt, near (m) ]
const PICKS = [
	[ 'Cables', 0.02, 0.01, 0.2, 0.05 ],
	[ 'Chain mail', - 0.02, 0.02, - 0.25, 0.06 ],
	[ 'Palm, fingerprints', 0.01, 0.0, 0.2, 0.03 ],
	[ 'Feathers', 0.0, 0.02, - 0.2, 0.05 ],
	[ 'Rusted iron', 0.02, - 0.01, 0.25, 0.04 ],
	[ 'Blown glass', - 0.02, 0.01, - 0.2, 0.05 ],
	[ 'Butterfly wing', - 0.05, - 0.03, 0.2, 0.03 ],
	[ 'Embers', 0.02, 0.01, - 0.25, 0.05 ],
];

// lit: the page's lit cubes ({ name, mesh }), size: the cube's edge (m).
export function cubeTour( lit, size ) {

	const subjects = [];
	for ( const [ name, dx, dy, side, near ] of PICKS ) {

		const p = lit.find( ( c ) => c.name === name )?.mesh.position;
		if ( p ) subjects.push( { at: [ p.x + dx, p.y + dy, p.z + size / 2 ], from: [ side, 0.4, 1 ], near } );

	}

	if ( ! subjects.length ) return null;
	// Close shots start 50 cm out: in the 70 cm between two rows, above the plates.
	const far = 0.5;
	return {
		name: 'all matters tour', far, subjects,
		// [ t, camera x, y, z, look x, y, z ]: up from the page's view to see
		// the whole wall, round to its right, then down to the front row
		// (lead.js). The close shots then go back through the rows (cuts).
		path: [
			[ 0, 3.3, 2.2, 4, 3.3, 0.15, 0 ],
			[ 6, 3.3, 5.0, 2.5, 3.3, 0, - 10 ],
			[ 11, 5.2, 3.0, 2.2, 3.3, 0, - 4 ],
			...leadIn( subjects[ 0 ], far, 18 ),
		],
	};

}
