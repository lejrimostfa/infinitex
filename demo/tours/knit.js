// The Knit pages' tours (tour.js, through app.js): a slow flight around the
// figure, then close shots on the stitches and the yarn. One set of keys
// per figure: the concept mannequin (index.html, main.js) and the
// riveraine (character.html, character.js; other ?c= characters have none).
// The figures hold their idle pose at `still` seconds while the tour runs:
// the subjects were raycast on that pose in the running page (Playwright),
// so each `at` sits on the surface and `from` is its normal, tilted up a
// little so the sun grazes the knit.
// Speeds: the figure is 1.8 m tall, so the flight stays under 0.35 m/s and
// the close shots start 60 cm out.
// Event bus: none of its own (bench.js sends 'benchDone' at the end).

import { leadIn } from './lead.js';

const MANNEQUIN = [
	{ at: [ 0.0871, 1.25, 0.1017 ], from: [ 0.45, 0.3, 0.85 ], near: 0.05 }, // the chest: rows of stitches
	{ at: [ 0.32, 1.25, 0.0201 ], from: [ 0.85, 0.3, 0.48 ], near: 0.03 }, // the left sleeve, outside
	{ at: [ 0.37, 1.05, 0.0892 ], from: [ 0.41, 0.58, 0.7 ], near: 0.02 }, // the forearm: the plies of the yarn
	{ at: [ 0.1549, 1.4263, 0.0164 ], from: [ 0.62, 0.76, 0.2 ], near: 0.03 }, // the shoulder, from above
	{ at: [ 0.0805, 0.87, 0.0871 ], from: [ 0.4, 0.15, 0.92 ], near: 0.02 }, // the hem: the fibres and the fuzz
	{ at: [ - 0.27, 1.25, 0.0598 ], from: [ - 0.1, 0.2, 1 ], near: 0.03 }, // the right sleeve, the mosquito near
];
const RIVERAINE = [
	{ at: [ - 0.1922, 1.3875, - 0.0836 ], from: [ - 0.8, 0.3, 0.5 ], near: 0.03 }, // the knit jacket on the right shoulder
	{ at: [ 0.0829, 0.85, 0.1741 ], from: [ 0.3, 0.3, 0.9 ], near: 0.04 }, // the leather apron: grain and cracks
	{ at: [ 0.1, 1.54, 0.107 ], from: [ 0.25, - 0.1, 1 ], near: 0.03 }, // the hemp rope round the mask
	{ at: [ 0.06, 1.62, 0.1542 ], from: [ 0.4, 0.3, 0.9 ], near: 0.04 }, // the hammered bronze of the mask
	{ at: [ 0.0611, 1.6837, 0.0941 ], from: [ 0.74, 0.45, 0.55 ], near: 0.03 }, // the knit cap
	{ at: [ 0.3428, 1.27, - 0.0632 ], from: [ 0.85, 0.35, 0.45 ], near: 0.02 }, // the left sleeve: plies and fibres
];

// path keys: [ t, camera x, y, z, look x, y, z ]. The last two come in to the first close shot (lead.js).
export const TOURS = {

	// The mosquito hovers at ( -0.1, 1.36, 0.3 ), in front of the chest: the
	// flight passes above it and no close shot comes in through it.
	mannequin: {
		name: 'knit tour', still: 0, far: 0.6, subjects: MANNEQUIN,
		path: [
			[ 0, 0.9, 1.45, 1.9, 0, 1.2, 0 ],
			[ 6, - 0.9, 1.3, 1.9, 0, 1.1, 0 ],
			[ 12, - 0.2, 1.65, 1.3, 0.05, 1.2, 0 ],
			...leadIn( MANNEQUIN[ 0 ], 0.6, 18 ),
		],
	},

	// The mosquito hovers at ( 0.27, 1.28, 0.13 ), in front of the left
	// upper arm: the sleeve shot comes in from the outside of the arm.
	riveraine: {
		name: 'character tour', still: 0, far: 0.6, subjects: RIVERAINE,
		path: [
			[ 0, 0.6, 1.35, 2.4, 0, 1.05, 0 ],
			[ 6, - 1.4, 1.2, 1.7, 0, 1.0, 0 ],
			[ 11, - 1.1, 1.75, 0.9, 0, 1.3, 0 ],
			...leadIn( RIVERAINE[ 0 ], 0.6, 17 ),
		],
	},

};
