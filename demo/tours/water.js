// The Water page's tour (demo/aquarium.js, demo/tour.js): its keys only.
//   path      19 s around the tank from outside: from the page's first view
//             over the water, round the left front corner, down to the
//             waterline in front of the glass, along it, then up to the
//             right front corner. It never enters the tank.
//   subjects  eight close shots, 5 s each. Every point was found by a ray
//             in the running page (the sand's height by sealife/seafloor.js:
//             its ripples are moved on the GPU, a ray only meets the plane).
//             Each move stays on one side of the glass and of the surface,
//             clear of the fish's loops and of the jellyfish.
// The tank: 1.2 x 0.8 m, water 35 cm deep, front glass at z 0.4 to 0.408.
//
// Event bus: none (data for addTour).

export const PATH = [
	[ 0, 0.55, 0.95, 0.95, 0, 0.12, 0 ], // the page's first view
	[ 5, - 0.2, 0.85, 1.05, 0, 0.12, - 0.05 ],
	[ 10, - 0.75, 0.5, 0.75, 0, 0.15, 0 ], // past the left front corner, outside
	[ 15, 0, 0.33, 0.8, 0.1, 0.15, - 0.1 ], // at the waterline, through the glass
	[ 19, 0.661, 0.731, 0.577, 0.58, 0.5, 0.404 ], // where the first close shot starts
];

export const SUBJECTS = [
	// The top of the front glass at the right corner: 8 mm of soda-lime glass, green on its edge.
	{ at: [ 0.58, 0.5, 0.404 ], from: [ 0.35, 1, 0.75 ], near: 0.06, far: 0.3 },
	// The driftwood post's rounded top edge, above the water: grain, checks, grey weathering.
	{ at: [ 0.3132, 0.4765, - 0.1148 ], from: [ 0.25, 0.9, 0.75 ], near: 0.06, far: 0.25 },
	// The granite cube's rounded edge under the caustics.
	{ at: [ - 0.2064, 0.1577, - 0.057 ], from: [ 0.25, 1, 0.45 ], near: 0.05, far: 0.15 },
	// The sand: its ripples down to the single grains (0.35 mm).
	{ at: [ 0.05, 0.0219, - 0.05 ], from: [ - 0.25, 1, 0.35 ], near: 0.04, far: 0.15 },
	// The brain coral's meanders and polyp cups.
	{ at: [ 0.2681, 0.0401, 0.0121 ], from: [ 0.1, 1, 0.45 ], near: 0.05, far: 0.15 },
	// The blue starfish's granules, from the middle of the tank (a jellyfish drifts over it).
	{ at: [ 0.4785, 0.0292, - 0.0385 ], from: [ - 0.7, 0.8, 0.1 ], near: 0.05, far: 0.15 },
	// The staghorn coral's corallites, from the front.
	{ at: [ 0.4903, 0.0632, 0.1156 ], from: [ 0.1, 0.3, 1 ], near: 0.05, far: 0.12 },
	// The orange starfish's dark knobs, from behind (the red fish loops in front of it).
	{ at: [ - 0.0369, 0.0307, 0.1931 ], from: [ 0.1, 1, - 0.2 ], near: 0.05, far: 0.1 },
];
