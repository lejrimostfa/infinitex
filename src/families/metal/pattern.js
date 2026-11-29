// Two steels whose pattern is their structure, shown by an acid etch.
//
// damascus   pattern-welded steel: two steels forged together in layers,
//            folded until there are hundreds, then ground at an angle. The
//            grinding cuts through the waved layers: contour lines.
//            hammer_mm: size of the waves. swirls: raindrop pattern (dimples
//            punched before the last forging: rings). The acid bites one
//            steel (dark, matt, lower by hammer_depth) and leaves the
//            other bright. tarnish: how dark the bitten steel is
// meteorite  an iron meteorite, sawn and etched: the Widmanstatten
//            pattern. As it cooled over a million years, plates of
//            kamacite grew along four crystal planes. The cut shows them
//            as bands in three directions (hammer_mm wide) that stop one
//            another, each a grey of its own, edged by a bright line of
//            taenite; plessite, dark and fine, fills what is left.
//            Neumann lines cross the kamacite. One crystal for the face
// L2 for both: steel grains of grain_um, each a tone.
// A band thinner than a pixel hands over the mean of the two steels.

import { vec2, float, floor, fract, mix, step, clamp, smoothstep, dFdx, dFdy } from 'three/tsl';
import { fadeIn, fadeOn, gate, surfaceGradient } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { thin } from '../../core/states_shape.js';

// Tone of the steel grains, in a gate: 1 +- amount.
function grainTone( p, fp, g, amount, salt ) {

	const gq = wrapCoord( p.div( g ) ).add( salt ).toVar(), w = fadeIn( g, fp, 2.0, 5.0 ).toVar();
	return gate( fadeOn( g, fp, 2.0 ), { v: 1 }, () => ( { v: hash1( voronoi( gq, 0.85 ).id1.add( 1.9 ) ).sub( 0.5 ).mul( amount ).mul( w ).add( 1 ) } ), [ fp, gq, w ] ).v;

}

export function buildDamascus( p, fp, u ) {

	const W = u.hammerM, s = u.seed;
	// The layers, waved by the forging: a height in layers.
	const fq = p.div( W );
	let z = valueNoise( fq.add( s ) ).mul( 0.72 ).add( valueNoise( fq.mul( 2.3 ).add( 4.1 ) ).mul( 0.23 ) ).add( valueNoise( fq.mul( 5.1 ).add( 8.8 ) ).mul( 0.05 ) );
	// Raindrop: a grid of dimples, each a hill of rings once ground flat.
	const dq = fract( p.div( W.mul( 1.6 ) ).add( vec2( 0, floor( p.x.div( W.mul( 1.6 ) ) ).mul( 0.5 ) ) ) ).sub( 0.5 );
	z = z.add( smoothstep( 0.45, 0.0, dq.length() ).mul( u.swirls ).mul( 0.8 ) );
	const t = z.mul( 9 ).toVar();
	const ft = dFdx( t ).abs().max( dFdy( t ).abs() ).max( 1e-4 );
	// Every other layer is the steel the acid bites.
	const e = float( 0.25 ).sub( fract( t ).sub( 0.5 ).abs() );
	const far = smoothstep( 0.25, 0.6, ft );
	const dark = mix( clamp( e.div( ft ).add( 0.5 ), 0, 1 ), float( 0.5 ), far ).toVar();
	const tone = grainTone( p, fp, u.grainM, 0.14, 5.3 );
	const etched = u.f0.mul( mix( float( 0.5 ), float( 0.12 ), u.tarnish ) );
	const color = mix( u.f0, etched, dark ).mul( tone );
	// The bite has a bevel of 15 um: a step drawn one pixel wide would be
	// a wall up close, and sparkle.
	const bevel = smoothstep( - 1.5e-5, 1.5e-5, e.div( ft ).mul( fp ) );
	const slope = surfaceGradient( bevel.mul( u.hammerDepth ).mul( - 6e-6 ).mul( smoothstep( 0.5, 0.25, ft ) ), p );
	// Layers thinner than a pixel leave the roughness of the bright steel:
	// the highlight is its own, dimmer by the share of the dark one (the
	// colour carries that). See states_pit.js.
	const rough = mix( u.roughness, float( 0.55 ), dark.mul( smoothstep( 0.35, 0.1, ft ) ) );
	return { color, rough, s2: float( 0 ), slope, metalness: mix( float( 1 ), float( 0.75 ), dark ), cavity: dark.mul( 0.4 ), porosity: float( 0.05 ) };

}

export function buildMeteorite( p, fp, u ) {

	const W = u.hammerM, s = u.seed;
	const a0 = s.mul( 0.9 );
	// Three sets of bands. The one with the highest draw is on top, so
	// bands stop one another as the plates did.
	let best = float( 0 ), tone = float( 0.5 ), edge = float( 0 ), nid = float( 0 ), cover = float( 0 );
	[ 0, 1.08, 2.2 ].forEach( ( da, i ) => {

		const a = a0.add( da ), d = vec2( a.cos(), a.sin() );
		const x = p.dot( d ).div( W ).add( valueNoise( vec2( p.dot( vec2( d.y.negate(), d.x ) ).div( W.mul( 9 ) ), i * 3.3 ) ).mul( 0.5 ) );
		const id = floor( x ), f = fract( x ).sub( 0.5 );
		const h = hash3( vec2( id, i * 7.1 + 2.3 ).add( s ) );
		const half = h.y.mul( 0.2 ).add( 0.26 ); // half width, in band pitches
		const m = half.sub( f.abs() ).mul( W ); // > 0 inside the band, meters
		// Soft edge, a pixel wide: the band under shows through it.
		const there = step( h.x, 0.62 ), on = clamp( m.div( fp ).add( 0.5 ), 0, 1 ).mul( there );
		const draw = step( 0, m ).mul( there ).mul( h.z.mul( 0.9 ).add( 0.1 ) );
		const top = step( best, draw ).mul( on );
		tone = mix( tone, h.z, top ); edge = mix( edge, m, top ); nid = mix( nid, float( i ), top );
		best = best.max( draw ); cover = cover.max( on );

	} );
	// No hand-over when a band is under two pixels: a mean tone under one
	// roughness was 14 to 17 % too bright (each band has its own lobe).
	// The soft edges keep the mean right; such a view shimmers a little.
	const kam = cover.toVar(); // kamacite here, plessite elsewhere
	// Taenite: a bright skin on the edge of every plate.
	const tae = thin( edge.sub( W.mul( 0.012 ) ), W.mul( 0.012 ), fp ).mul( kam );
	// Plessite: a fine dark mix of the two; Neumann lines in the kamacite.
	const ple = valueNoise( wrapCoord( p.div( W.mul( 0.07 ) ) ).add( 6.1 ) ).sub( 0.5 ).mul( 0.5 ).mul( fadeIn( W.mul( 0.07 ), fp, 3.0, 7.0 ) ).add( 0.75 );
	const na = a0.add( nid.mul( 1.3 ) ).add( 0.6 ), nl = p.dot( vec2( na.cos(), na.sin() ) ).div( W.mul( 0.11 ) );
	const neu = thin( fract( nl ).sub( 0.5 ).mul( W ).mul( 0.11 ), float( 2e-6 ), fp ).mul( step( 0.6, hash1( vec2( floor( nl ), nid ) ) ) ).mul( fadeIn( W.mul( 0.11 ), fp, 2.0, 5.0 ) ).mul( kam );
	const grain = grainTone( p, fp, u.grainM, 0.1, 3.7 );
	const body = mix( ple.mul( 0.22 ), tone.mul( 0.7 ).add( 0.3 ), kam );
	const color = u.f0.mul( mix( body, float( 1.05 ), tae.mul( 0.6 ) ) ).mul( float( 1 ).sub( neu.mul( 0.3 ) ) ).mul( grain );
	// Etched: kamacite a little low, taenite proud, plessite matt.
	const slope = surfaceGradient( tae.mul( 2e-6 ).sub( kam.mul( tone ).mul( 2e-6 ) ).mul( u.hammerDepth ), p );
	const rough = mix( float( 0.55 ), u.roughness.add( tone.oneMinus().mul( 0.3 ) ), kam ).sub( tae.mul( 0.1 ) ).clamp( 0.05, 1 );
	return { color, rough, s2: float( 0 ), slope, metalness: float( 1 ), cavity: kam.oneMinus().mul( 0.3 ), porosity: float( 0.05 ) };

}
