// The Room page's tour (tour.js, run by livingroom.js): a flight round the
// living room, then close shots on its smallest details.
// The riveraine holds her idle pose at `still` seconds while the tour runs:
// the subjects were raycast on that pose in the running page (Playwright),
// so each `at` sits on the surface and `from` is its normal, tilted so the
// low sun or the lava's glow grazes the relief.
// Speeds: the flight stays under 1 m/s, the close shots start 60 cm out.
// Event bus: none of its own (bench.js sends 'benchDone' at the end).

import { leadIn } from './lead.js';

const NEAR = [
	{ at: [ 0.4187, 1.7287, - 1.6798 ], from: [ 0.15, 0.5, 0.9 ], near: 0.03 }, // her knit cap
	{ at: [ 0.25, 1.4659, - 1.6247 ], from: [ - 0.1, 0.7, 0.7 ], near: 0.03 }, // her knit jacket and the apron's leather strap
	{ at: [ - 1.0, 0.52, - 2.4545 ], from: [ 0.2, 1, 0.6 ], near: 0.04 }, // the window sill's oak, the sun raking it
	{ at: [ - 0.2988, 0.012, 0.3048 ], from: [ 0.2, 1, 0.5 ], near: 0.04 }, // the rug's knotted pile
	{ at: [ 0.9, 0.63, 0.4675 ], from: [ 0.2, 1, 0.35 ], near: 0.04 }, // the armchair's cracked leather
	{ at: [ 0.9128, 0.7255, 0.7778 ], from: [ 0.3, 1, - 0.3 ], near: 0.03 }, // the orange peel: dimples and pores
	{ at: [ - 2.3703, 0.69, - 0.12 ], from: [ 1, 0.1, 0.25 ], near: 0.03 }, // the CRT's scan lines and phosphor triads
	{ at: [ - 3, 1.8, - 1.7818 ], from: [ 1, 0.1, 0.4 ], near: 0.06 }, // the trowelled plaster of the left wall
];

// path keys: [ t, camera x, y, z, look x, y, z ]: the page's view, the TV
// corner, across the room to the armchair and the fruit, the window and
// the riveraine from the right. The last two come in to her cap (lead.js).
export const TOUR = {
	name: 'room tour', still: 0, far: 0.6, subjects: NEAR,
	path: [
		[ 0, - 0.6, 1.6, 2.3, 0.1, 1.1, - 2.5 ],
		[ 5, - 1.9, 1.5, 1.2, - 2.6, 0.8, - 0.2 ],
		[ 10, 1.9, 1.5, 1.6, 0.9, 0.6, 0.3 ],
		[ 14.5, 1.7, 1.5, - 1.3, 0.4, 1.3, - 1.9 ],
		...leadIn( NEAR[ 0 ], 0.6, 20.5 ),
	],
};
