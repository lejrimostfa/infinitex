// Laying: any matter cut in pieces and laid in a pattern, with joints.
// A bond of marble slabs, granite setts, a herringbone oak floor, a rubble
// wall, a slate roof, barrel tiles, the leads of a window. One layer for
// every family, wired once in src/index.js:
//   layout()       before the family builds: where the pixel sits in its
//                  piece. The family then builds on the piece's own
//                  coordinates (each piece cut from its own place in the
//                  matter and turned with it), under a footprint taken
//                  before the jump (withFootprint, relief kept)
//   applyLaying()  after it: joint, rounded arris, crown, tone and tilt of
//                  each piece, lap shadows. A joint is mortar, an open
//                  gap, a lead came or a seam of stitches (quilting)
// Patterns are in laying_bond.js (bond, herringbone, crazy) and
// laying_roof.js (scales, wave). The pattern, the bond and the kind of
// joint are read when the graph is built; the rest are live uniforms.
// Compiled only when the preset names a pattern (laying).
//
// Rules kept: a joint thinner than a pixel is dimmed by its true width
// (thin), a piece near a pixel hands over the joint's share of the area
// and gives its coordinates back to the unbroken surface.
// Limits: the surface states (dust, rain...) are laid by the family on
// the pieces only, the joints stay clean. Not combined with pixel art or
// with the relief march.

import { Color } from 'three';
import { uniform, vec2, vec3, float, mix, smoothstep, clamp, step, cos, sin, normalView, tangentView, bitangentView } from 'three/tsl';
import { footprint, fadeIn, perturbNormal } from './lod.js';
import { hash3, valueNoise, wrapCoord } from './hash.js';
import { thin } from './states_shape.js';
import { stitchRow } from './stitch.js';
import { bond, herringbone, crazy } from './laying_bond.js';
import { scales, wave } from './laying_roof.js';

export const LAYING_DEFAULTS = {
	laying: '', // '' | bond | herringbone | crazy | scales | wave
	lay_bond: 'running', // bond: running | third | stack | english | flemish
	lay_mm: [ 215, 65 ], // piece length and height; crazy: mean size; scales: width, exposed height; wave: pitch, row length
	lay_angle_deg: 0, // turns the whole pattern
	lay_joint: 'mortar', // mortar | gap | lead | stitch | none
	lay_joint_mm: 10,
	lay_joint_color: '#8a8478', // stitch: the thread
	lay_recess_mm: 3, // how deep the joint sits; lead: how proud
	lay_round_mm: 1.5, // rounding of the arris and of the corners
	lay_dome_mm: 0, // crown of each piece (setts, pillowed ashlar)
	lay_irregular: 0, // bond: lengths vary; crazy: the outline wobbles (read at build: 0 compiles none of it)
	lay_tone: 0.12, // tone change from piece to piece
	lay_tilt: 0.3, // pieces a little off flush (1 = up to a degree)
	lay_shuffle: 1, // 1: each piece cut from its own place in the matter; 0: the matter runs on under the joints
	lay_grain_deg: 0, // turns the matter inside every piece
	lay_thick_mm: 6, // scales: thickness at the tail; wave: height of the wave
	lay_tail: 0, // scales: 0 square tail, 1 round; wave: 0 corrugated sheet, 1 barrel tiles
	lay_stitch_mm: 3, // stitch joint: stitch length
	lay_thread_mm: 0.6, // stitch joint: thread thickness
};

const NUM = { irregular: 'lay_irregular', tone: 'lay_tone', tilt: 'lay_tilt', shuffle: 'lay_shuffle', tail: 'lay_tail' };
const MM = { jointM: 'lay_joint_mm', recessM: 'lay_recess_mm', roundM: 'lay_round_mm', domeM: 'lay_dome_mm', thickM: 'lay_thick_mm',
	stitchM: 'lay_stitch_mm', threadM: 'lay_thread_mm' };
const PATTERNS = { bond, herringbone, crazy, scales, wave };

export function createLayingUniforms() {

	const L = { kind: '', bond: 'running', joint: 'mortar', seed: uniform( 1 ), angle: uniform( 0 ), grain: uniform( 0 ),
		sizeX: uniform( 0.2 ), sizeY: uniform( 0.06 ), ratio: uniform( 2 ), jointColor: uniform( new Color() ) };
	for ( const k in NUM ) L[ k ] = uniform( 0 );
	for ( const k in MM ) L[ k ] = uniform( 1e-3 );
	return L;

}

export function applyLayingPreset( L, preset ) {

	const p = { ...LAYING_DEFAULTS, ...preset };
	if ( p.laying && ! PATTERNS[ p.laying ] ) throw new Error( `infinitex laying: unknown pattern "${ p.laying }". Known: ${ Object.keys( PATTERNS ).join( ', ' ) }` );
	L.kind = p.laying; L.bond = p.lay_bond; L.joint = p.lay_joint; // read when the graph is built
	L.seed.value = p.seed ?? 1;
	L.angle.value = p.lay_angle_deg * Math.PI / 180;
	L.grain.value = p.lay_grain_deg * Math.PI / 180;
	L.sizeX.value = p.lay_mm[ 0 ] * 1e-3;
	L.sizeY.value = p.lay_mm[ 1 ] * 1e-3;
	L.ratio.value = Math.max( 1, Math.round( p.lay_mm[ 0 ] / p.lay_mm[ 1 ] ) ); // herringbone: whole blocks only
	L.jointColor.value.set( p.lay_joint_color );
	for ( const k in NUM ) L[ k ].value = p[ NUM[ k ] ];
	for ( const k in MM ) L[ k ].value = p[ MM[ k ] ] * 1e-3;

}

const turn = ( v, c, s ) => vec2( v.x.mul( c ).sub( v.y.mul( s ) ), v.x.mul( s ).add( v.y.mul( c ) ) );

// Where the pixel sits in its piece. p: surface coordinates, meters.
export function layout( p, L ) {

	const fp = footprint( p ).toVar( 'ix_lay_fp' );
	const ca = cos( L.angle ), sa = sin( L.angle );
	const P = turn( p, ca, sa.negate() ).toVar();
	// A seam takes no room between the pieces: it is a line of thread.
	const J = L.joint === 'none' || L.joint === 'stitch' ? float( 0 ) : L.jointM;
	const F0 = PATTERNS[ L.kind ]( P, {
		L: L.sizeX.add( J ), H: L.sizeY.add( J ), W: ( L.kind === 'herringbone' ? L.sizeY : L.sizeX ).add( J ), E: L.sizeY, S: L.sizeX, k: L.ratio,
		T: L.thickM, tail: L.tail, kind: L.bond, seed: L.seed, irregular: L.irregular, corner: J.mul( 0.5 ).add( L.roundM ), fp,
	} );
	// Every field is read several times, by the family too: one var each.
	const F = {};
	for ( const k in F0 ) F[ k ] = F0[ k ].toVar();
	const h = hash3( F.id.add( L.seed.mul( 2.7 ) ) ).toVar(), h2 = hash3( F.id.add( L.seed.mul( 1.3 ).add( 9.1 ) ) ).toVar();
	const wP = fadeIn( F.size, fp, 1.5, 4.0 ).toVar();
	// The matter of the piece: its own place, half of them turned end for
	// end. Offsets stay under a meter so the micron levels keep their bits.
	const a = L.grain.add( step( 0.5, h2.z ).mul( Math.PI ) );
	const q = turn( F.loc, cos( a ), sin( a ) ).add( h.xy.mul( 0.6 ) );
	const coords = mix( p, q, wP.mul( L.shuffle ) ).toVar( 'ix_lay_coords' );
	return { ...F, P, J, fp, h, h2, wP, coords, p, toP: ( v ) => turn( v, ca, sa ) };

}

// Lays the joints and the piece finish over the nodes the family built.
export function applyLaying( nodes, F, L, baseNormal ) {

	const { fp, J, wP, h, h2 } = F;
	const base = baseNormal ?? normalView;
	const half = J.mul( 0.5 );
	// A seam: stitches along the border (core/stitch.js), drawn from both
	// sides of it. Shorter than two pixels they read as one fainter line.
	let ST = null;
	if ( L.joint === 'stitch' ) {

		const rt = L.threadM.mul( 0.5 ), tg = vec2( F.n.y.negate(), F.n.x );
		const R = stitchRow( F.P.dot( tg ), F.e, fp, L.stitchM, rt, float( 0 ) );
		const wS = fadeIn( L.stitchM, fp, 2.0, 5.0 );
		ST = { cov: mix( thin( F.e, rt, fp ).mul( 0.75 ), R.cov, wS ), tone: mix( float( 1 ), R.tone, wS ), slope: tg.mul( R.sl2.x ).add( F.n.mul( R.sl2.y ) ).mul( wS ),
			far: L.threadM.mul( 0.75 ).mul( F.per ).min( 1 ), pinch: smoothstep( L.jointM.max( 1e-5 ), 0.0, F.e ).mul( wP ) };

	}

	const joint = ( L.joint === 'none' ? float( 0 ) : ST ? mix( ST.far, ST.cov, wP ) : mix( J.mul( F.per ).min( 1 ), thin( F.e, half, fp ), wP ) ).toVar();
	const a = F.e.sub( half ).max( 0 ); // into the piece from its arris

	// The piece: rounded arris (45 degrees at the edge, flat after
	// round_mm), a crown, a tilt of its own, the lap of a roof pattern.
	const R = L.roundM.max( 1e-5 ), am = F.reach ?? F.size.mul( 0.5 );
	let slope = F.n.mul( a.div( R ).oneMinus().max( 0 ) ).mul( fadeIn( R.mul( 2 ), fp, 1.0, 3.0 ) );
	slope = slope.add( ( F.crown ? F.crown.mul( L.domeM ) : F.n.mul( L.domeM.mul( 2 ).div( am ) ).mul( a.div( am ).oneMinus().max( 0 ) ) ).mul( wP ) );
	slope = slope.add( h2.xy.sub( 0.5 ).mul( L.tilt ).mul( 0.035 ).mul( wP ) );
	if ( F.slope ) slope = slope.add( F.slope.mul( wP ) );
	// The coordinates jump at a piece border: two pixels of the family's
	// screen-derivative relief are wrong there, so its normal is dropped.
	const spike = clamp( float( 2 ).sub( F.e.div( fp ) ), 0, 1 ).mul( L.shuffle );
	const pieceNormal = perturbNormal( mix( nodes.normalNode, base, spike ).normalize(), F.toP( slope ), tangentView, bitangentView );
	// Dirt and shadow gather along the joints; a seam pinches the cloth
	// into a fold that light does not reach.
	const grime = ST ? ST.pinch.mul( 0.4 ) : smoothstep( R.mul( 3 ).add( 1e-3 ), 0.0, a ).mul( 0.18 ).mul( wP );
	const tone = h.z.sub( 0.5 ).mul( L.tone ).mul( wP ).add( 1 );
	const pieceColor = nodes.colorNode.mul( tone ).mul( grime.oneMinus() ).mul( float( 1 ).sub( ( F.shade ?? float( 0 ) ).mul( wP ) ) );
	const pieceRough = nodes.roughnessNode.mul( h2.x.sub( 0.5 ).mul( 0.15 ).mul( wP ).add( 1 ) ).clamp( 0.03, 1 );

	// The joint. t: 0 on its centre line, 1 at the arris.
	const t = F.e.div( half.max( 1e-6 ) ).min( 1 ), wJ = fadeIn( J, fp, 1.0, 3.0 );
	let jColor, jRough = float( 1 ), jSlope = vec2( 0 ), jMetal = float( 0 );
	if ( ST ) {

		jColor = L.jointColor.mul( ST.tone );
		jSlope = ST.slope;
		jRough = float( 0.7 );

	} else if ( L.joint === 'lead' ) {

		// A came: a rounded strip of lead standing proud of the glass.
		jColor = L.jointColor.mul( valueNoise( wrapCoord( F.p.div( 3e-3 ) ) ).mul( 0.3 ).add( 0.85 ) );
		jSlope = F.n.mul( t ).mul( L.recessM.mul( - 2 ).div( half.max( 1e-6 ) ) ).mul( wJ );
		jRough = float( 0.55 ); jMetal = float( 0.7 );

	} else if ( L.joint === 'gap' ) {

		// An open joint: a shadow, nothing to see at the bottom.
		jColor = vec3( 0.012 );

	} else {

		// Mortar: sand in lime, tooled a little hollow, darker in the shadow
		// of the two arrises when it sits deep.
		const sand = valueNoise( wrapCoord( F.p.div( 4e-4 ) ) ).sub( 0.5 ).mul( fadeIn( float( 4e-4 ), fp, 2.0, 5.0 ) )
			.add( valueNoise( wrapCoord( F.p.div( 2.5e-3 ) ).add( 3.3 ) ).sub( 0.5 ).mul( fadeIn( float( 2.5e-3 ), fp, 2.0, 5.0 ) ) );
		const deep = L.recessM.div( J.max( 1e-6 ) ).mul( 2 ).min( 1 );
		jColor = L.jointColor.mul( sand.mul( 0.3 ).add( 1 ) ).mul( float( 1 ).sub( t.mul( t ).mul( 0.4 ).mul( deep ) ) );
		jSlope = F.n.mul( t ).mul( 0.6 ).mul( deep ).mul( wJ );
		jRough = float( 0.93 );

	}

	nodes.colorNode = mix( pieceColor, jColor, joint );
	nodes.normalNode = mix( pieceNormal, perturbNormal( base, F.toP( jSlope ), tangentView, bitangentView ), joint ).normalize();
	nodes.roughnessNode = mix( pieceRough, jRough, joint );
	nodes.metalnessNode = mix( nodes.metalnessNode ?? float( 0 ), jMetal, joint );
	// Nothing of the matter's coat, sheen, glow or clarity shows in a joint.
	for ( const k of [ 'clearcoatNode', 'sheenNode', 'thicknessColorNode', 'emissiveNode', 'transmissionNode', 'iridescenceNode' ] )
		if ( nodes[ k ] ) nodes[ k ] = nodes[ k ].mul( joint.oneMinus() );
	return nodes;

}
