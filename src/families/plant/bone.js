// Bone: the outer face of a long bone, partly sawn open.
//   L0 surface   ivory compact bone, yellow stains and grease (color2),
//                growth lines across the axis, fine striation along it
//   L0 cut       on part of the face (cut) the bone is sawn: a band of
//                compact cortex (4 to 6 mm), then spongy bone: struts
//                (trabeculae, 0.2 to 0.5 mm) around marrow cavities of
//                1 to 2 mm, dark red brown (color3)
//   L1 canals    nutrient foramina (0.5 mm) and vascular canal openings
//                (0.1 mm), long along the axis; the struts show here
//   L2 osteons   size_mm (about 0.22 mm): each a Haversian canal (50 um,
//                color4) inside concentric lamellae (5 um), cut obliquely
//                so long along the axis; cement lines between them;
//                osteocyte lacunae (cell_um apart, 10 x 4 um) on the rings
// color = ivory, color2 = yellow stain, color3 = marrow, color4 = canal.
//
// The osteons and the spongy bone sit in gate()s (core/lod.js): they run
// only where they show.

import { vec2, vec3, float, mix, smoothstep, step, clamp, mod, floor, fract, max } from 'three/tsl';
import { fadeIn, fadeOn, gate, keepArea, keepWidth, surfaceGradient } from '../../core/lod.js';
import { hash1, hash3, valueNoise, wrapCoord } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { dir2, band, lines, fbm, scratches } from './common.js';

export function buildBone( p, fp, u ) {

	const s = u.seed, ost = u.sizeM;
	const ax = dir2( u.angle ), ay = vec2( ax.y.negate(), ax.x );
	const tx = p.dot( ax ), ty = p.dot( ay );
	// Bone frame: long along the axis, so stretch across before cells.
	const q = vec2( tx.mul( 0.35 ), ty ).add( 1 );

	// Where the face is sawn: a ragged line across the bone axis.
	const cutX = float( 0.3 ).mul( float( 1 ).sub( u.cut ) );
	const edgeN = fbm( vec2( ty.add( 7 ), s ), float( 0.03 ), fp, 3, 2 ).sub( 0.5 ).mul( 0.02 );
	const dc = p.x.sub( cutX ).add( edgeN ); // > 0 inside the cut
	const cutM = clamp( dc.div( fp ).add( 0.5 ), 0, 1 ).mul( step( 0.01, u.cut ) );
	const cortexW = float( 0.005 ).add( fbm( vec2( ty.add( 3 ), s ), float( 0.04 ), fp, 2, 4 ).mul( 0.003 ) );
	const spongy = smoothstep( cortexW, cortexW.add( 0.0015 ), dc ).mul( cutM ).toVar();

	// Outer surface: stains, growth lines, striation, foramina.
	const stain = smoothstep( 0.45, 0.85, fbm( p, float( 0.08 ), fp, 4, 3 ) );
	const growth = lines( tx.add( fbm( p, float( 0.05 ), fp, 2, 6 ).mul( 0.01 ) ), float( 0.004 ), 4e-4, fp, 2.0, 6.0 ).mul( u.bands );
	const striaN = valueNoise( wrapCoord( vec2( tx.add( 1 ).div( 0.004 ), ty.add( 1 ).div( 1.2e-4 ) ) ) ).sub( 0.5 ).mul( fadeIn( float( 1.2e-4 ), fp, 2.0, 5.0 ) );
	const F = voronoi( wrapCoord( q.div( 0.004 ) ).add( s ), 0.8 );
	const hf = hash3( F.id1.add( 5.5 ) );
	const fv = F.toSeed.mul( 0.004 );
	const fr = hf.x.mul( 1.5e-4 ).add( 4e-5 ); // half width across the axis
	const fe = fv.x.div( fr.mul( 3 ).mul( 0.35 ) ).pow( 2 ).add( fv.y.div( fr ).pow( 2 ) );
	// A foramen is 2 fr wide: full while that spans 3/4 px, gone under
	// 1/4 px (before: gone at 2 px). keepWidth keeps its true area.
	const foramen = clamp( float( 1 ).sub( fe ).mul( fr ).div( fp ).add( 0.5 ), 0, 1 ).mul( keepWidth( fr, fp ) ).mul( step( hf.y, u.pores.mul( 0.6 ) ) ).mul( fadeIn( fr, fp, 0.125, 0.375 ) );
	const foramenRim = smoothstep( 2.2, 1.0, fe ).mul( float( 1 ).sub( foramen ) ).mul( step( hf.y, u.pores.mul( 0.6 ) ) );

	// Osteons (Haversian systems), everywhere on the compact bone. They
	// run only where the osteons span 2.5 px, the widest canal 1/4 px or
	// the lacunae 1/4 px (their widest fades). The lacunae's Voronoi stays
	// out of the branch: inside it, the lens edges round differently.
	const lc = u.cellM;
	const oq = wrapCoord( q.div( ost ) ).add( s.mul( 2.1 ) ).toVar();
	const LV = voronoi( wrapCoord( q.div( lc ) ).add( 3.3 ), 0.7 );
	const lSeed = LV.toSeed.toVar(), lId = LV.id1;
	const O = gate( fadeOn( ost, fp, 2.5 ).or( fadeOn( 7.2e-5, fp, 0.25 ) ).or( fadeOn( lc.mul( 0.3 ), fp, 0.25 ) ), { tone: 0, cement: 0, lam: 0, canRim: 0, canal: 0, canTone: 0, lac: 0, wO: 0 }, () => {

		const V = voronoi( oq, 0.85 );
		const ho = hash3( V.id1.add( 1.1 ) );
		const ov = V.toSeed.mul( ost );
		const or = ov.length(); // in the squeezed frame: rings 3 x longer along the axis
		const wO = fadeIn( ost, fp, 2.5, 6.0 );
		const canR = ho.x.mul( 2e-5 ).add( 1.6e-5 );
		// A canal is a dark speck: full while it spans 3/4 px, gone under
		// 1/4 px, whatever the osteon fade. Before, it went at 4 px wide.
		const canal = clamp( canR.sub( or ).div( fp ).add( 0.5 ), 0, 1 ).mul( keepArea( canR, fp ) ).mul( fadeIn( canR.mul( 2 ), fp, 0.25, 0.75 ) );
		const lam = lines( or, float( 6e-6 ), 1.2e-6, fp, 2.0, 5.0 ).mul( wO ).mul( smoothstep( 0.02, 0.12, V.edge ) );
		const cement = band( V.edge.mul( ost ), 1.5e-6, fp ).mul( wO );
		// Lacunae: tiny dark lens shapes on the rings.
		// Each lacuna lies along the ring it sits on (tangent of the osteon).
		const lv = lSeed.mul( lc ), on = ov.div( or.max( 1e-7 ) );
		const la = lv.dot( vec2( on.y.negate(), on.x ) ), lr = lv.dot( on );
		const lac = clamp( float( 1 ).sub( la.div( lc.mul( 0.18 ) ).pow( 2 ).add( lr.div( lc.mul( 0.07 ) ).pow( 2 ) ) ).mul( lc.mul( 0.07 ) ).div( fp ).add( 0.5 ), 0, 1 )
			.mul( keepWidth( lc.mul( 0.07 ), fp ) ).mul( step( hash1( lId ), 0.6 ) ).mul( fadeIn( lc.mul( 0.3 ), fp, 0.25, 0.75 ) ).mul( float( 1 ).sub( canal ) );
		return {
			tone: ho.z.sub( 0.5 ).mul( 0.06 ).mul( wO ), cement, lam,
			// Canal: dark lumen, a pale rim of the newest lamella.
			canRim: band( or.sub( canR.mul( 1.25 ) ), canR.mul( 0.2 ), fp ).mul( wO ),
			canal, canTone: ho.y.mul( 0.5 ).add( 0.3 ), lac, wO,
		};

	}, [ fp, oq, lSeed, lId ] );
	const canal = O.canal, lac = O.lac, wO = O.wO;

	// Colour.
	let ivory = u.color.mul( fbm( p, float( 0.02 ), fp, 4, 8 ).sub( 0.5 ).mul( u.colorVar ).add( 1 ) );
	ivory = mix( ivory, u.color2, stain.mul( 0.55 ) ).mul( float( 1 ).sub( growth.mul( 0.05 ) ) ).mul( striaN.mul( 0.08 ).add( 1 ) );
	// Each osteon its own shade (mineral age), rings and cement lines.
	let surf = ivory.mul( O.tone.add( 1 ) ).mul( float( 1 ).sub( O.cement.mul( 0.25 ) ) ).mul( float( 1 ).sub( O.lam.mul( 0.1 ) ) );
	surf = mix( surf, surf.mul( 1.08 ), O.canRim );
	surf = mix( surf, u.color4.mul( O.canTone ), canal.mul( 0.9 ) );
	surf = mix( surf, u.color4.mul( 0.4 ), lac.mul( 0.8 ) );
	surf = mix( surf, surf.mul( 0.8 ), foramenRim.mul( 0.4 ) );
	surf = mix( surf, u.color4.mul( 0.25 ), foramen );
	// Cut: compact band (same osteons, a little greyer), spongy inside.
	// The saw cuts through the stains: the cut is cleaner and whiter.
	const cutCol = mix( surf, surf.div( ivory.max( vec3( 0.05 ) ) ).mul( u.color ).mul( 1.06 ), 0.8 ).toVar();
	let color = mix( surf, cutCol, cutM );
	// The cut edge: a thin chamfer line where the saw left the surface.
	color = color.mul( float( 1 ).sub( band( dc, float( 1.5e-4 ), fp ).mul( 0.3 ).mul( step( 0.01, u.cut ) ) ) );

	// Spongy bone: struts around cavities, two scales of holes. It runs
	// only inside the cut (spongy > 0).
	const tq = wrapCoord( p.div( 1.8e-3 ) ).add( s.mul( 3.7 ) ).toVar();
	const t2q = wrapCoord( p.div( 6e-4 ) ).add( 9.2 ).toVar();
	const SP = gate( spongy.greaterThan( 0 ), { spF: [ 0, 0, 0 ], sCav: [ 0, 0 ], bone2: 0, wT: 0 }, () => {

		const T = voronoi( tq.add( vec2( valueNoise( tq.mul( 1.7 ) ), valueNoise( tq.mul( 1.7 ).add( 5.3 ) ) ).sub( 0.5 ).mul( 0.7 ) ), 0.9 );
		const T2 = voronoi( t2q, 0.9 );
		const strutW = hash1( T.id1.add( T.id2 ) ).mul( 0.12 ).add( 0.05 ).mul( valueNoise( tq.mul( 3.1 ).add( 2.2 ) ).mul( 0.8 ).add( 0.6 ) );
		const strut = clamp( strutW.sub( T.edge ).mul( 1.8e-3 ).div( fp ).add( 0.5 ), 0, 1 );
		const hole2 = clamp( T2.toSeed.length().sub( 0.28 ).mul( - 6e-4 ).div( fp ).add( 0.5 ), 0, 1 ).mul( step( hash1( T2.id1 ), 0.3 ) );
		const bone2 = strut;
		const depth = smoothstep( strutW, strutW.add( 0.35 ), T.edge ); // deeper toward a cavity centre
		// Struts are round: lit on top, shaded toward their flanks.
		const strutTop = float( 1 ).sub( T.edge.div( strutW.max( 0.01 ) ).clamp( 0, 1 ).pow( 2 ).mul( 0.35 ) );
		const marrow = u.color3.mul( float( 1 ).sub( depth.mul( 0.85 ) ) ).mul( float( 1 ).sub( hole2.mul( 0.6 ) ) ).mul( valueNoise( wrapCoord( p.div( 2e-4 ) ) ).mul( 0.4 ).add( 0.8 ) );
		const wT = fadeIn( float( 1.8e-3 ), fp, 2.0, 5.0 );
		const sp = mix( marrow, cutCol.mul( strutTop ), bone2 );
		return {
			spF: mix( mix( marrow, cutCol, 0.45 ), sp, wT ),
			sCav: T.dir.mul( depth.mul( 0.8 ) ).mul( float( 1 ).sub( bone2 ) ).mul( spongy ).mul( wT ),
			bone2, wT,
		};

	}, [ p, fp, tq, t2q, cutCol, spongy ] );
	const bone2 = SP.bone2, wT = SP.wT;
	color = mix( color, SP.spF, spongy );

	// Relief: the surface is smooth with sunken pores; the cut is flat
	// with deep cavities; saw marks across the cut.
	const sawn = lines( p.dot( dir2( 1.4 ) ), float( 3e-4 ), 6e-5, fp, 2.0, 6.0 ).mul( cutM ).mul( u.polish.oneMinus() );
	const h = foramen.mul( - 1e-4 ).sub( foramenRim.mul( 2e-5 ) ).sub( canal.mul( 3e-6 ) ).sub( growth.mul( 1e-5 ) ).add( sawn.mul( 3e-6 ) );
	const slope = surfaceGradient( h, p ).add( SP.sCav ).add( vec2( 0, striaN.mul( 0.08 ) ) ).add( ax.mul( valueNoise( wrapCoord( p.div( 0.02 ) ) ).sub( 0.5 ).mul( 0.06 ) ) );
	const scr = scratches( p, fp, float( 4e-4 ), 1e-6, u.polish.mul( 0.5 ), 5 );
	color = color.mul( scr.mul( 0.06 ).add( 1 ) );
	const rough = mix( float( 0.6 ), float( 0.25 ), u.polish ).add( spongy.mul( float( 1 ).sub( bone2 ) ).mul( 0.3 ) ).add( stain.mul( - 0.08 ) ).mul( u.roughness.div( 0.45 ) ).clamp( 0.08, 1 );
	const cavity = foramen.max( canal ).max( spongy.mul( float( 1 ).sub( bone2 ) ) ).max( lac.mul( 0.6 ) );
	const s2 = float( 1 ).sub( wO ).mul( 0.002 ).add( spongy.mul( float( 1 ).sub( wT ) ).mul( 0.1 ) );
	// Light through thin bone: warm, blood-free ivory.
	const glow = u.color.mul( vec3( 1.0, 0.85, 0.6 ) ).mul( float( 1 ).sub( spongy.mul( 0.5 ) ) );
	return { color: clamp( color, 0, 1 ), slope, cavity, rough, s2, glow };

}
