// The Beach page's tour (demo/beach.js, demo/tour.js): its keys only.
//   path      20 s: from the lagoon, high, the whole bay; then in over the
//             water toward the pier, slowing down, to the moored canoe.
//             It stays 0.9 m or more over the water: one pass, no waterline.
//   subjects  eight close shots, 5 s each, in from 1 m to 5 or 10 cm. The
//             props are folded paper (beach/props.js): the creases of the
//             fold read best on the way in; their paintings soften under
//             10 cm, the sand's grains do not. Every point was found by a
//             ray in the running page (window.__ix.surfaceAt) with the
//             palms and the crab held at the page's time 0, as the tour
//             holds them. Not the capital ship: at time 0 it is kilometres
//             out in the haze, and no shot reaches it.
// The beach: metres, the sea toward +z, the shore line near z = 0.
//
// Event bus: none (data for addTour).

export const PATH = [
	[ 0, 35, 16, 45, - 5, 1, - 5 ], // over the lagoon: the bay, the beach, the grove
	[ 7, 12, 7, 24, - 10, 1.5, - 8 ],
	[ 14, - 2, 3, 14, - 12, 2, - 10 ], // the pier and the hut ahead
	[ 20, - 5.002, 0.947, 12.447, - 5.4, 0.35, 11.75 ], // where the first close shot starts
];

export const SUBJECTS = [
	// The canoe's stern, moored at the end of the pier, from the sea.
	{ at: [ - 5.4, 0.35, 11.75 ], from: [ 0.4, 0.6, 0.7 ], near: 0.1, far: 1 },
	// The cut top of a pier post, the planks and their nails beside it.
	{ at: [ - 7.01, 1.1, 9.44 ], from: [ 0.5, 1, - 0.6 ], near: 0.1, far: 1 },
	// A paper starfish among the shells by the water, its folds on the sand's grains.
	{ at: [ - 1, 0.144, 0.27 ], from: [ - 0.3, 1, 0.4 ], near: 0.05, far: 1 },
	// The crab's back (it holds still for the tour).
	{ at: [ 2, 0.368, - 0.012 ], from: [ 0.1, 1, - 0.7 ], near: 0.1, far: 0.8 },
	// The surfboard's edge in the sun, the lagoon behind it.
	{ at: [ 0.7, 1.2, - 4.125 ], from: [ 0.6, 0.1, - 1 ], near: 0.1, far: 1 },
	// The parasol's printed rim, on the sun's side.
	{ at: [ 4, 2.3, - 3.464 ], from: [ 0.2, 0.5, - 1 ], near: 0.1, far: 1 },
	// The tiki torch's carved head.
	{ at: [ - 1.5, 2.27, - 6.99 ], from: [ 0.15, 0.05, - 1 ], near: 0.08, far: 1 },
	// A palm leaf, 8.7 m up.
	{ at: [ 4.654, 8.701, - 6.048 ], from: [ - 0.3, 0.8, - 0.5 ], near: 0.1, far: 1 },
];
