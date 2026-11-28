// Leather craquelure (shader.js). Returns { crack, sC, rim }: the cover of
// the crack, the slope of its lifted edges, and the rim around it.
// Craquelure grows in patches (where the leather flexes most) and as
// connected, wiggly nets: warp the cells, and decide per region, not per
// border, with only a few borders left whole inside a patch.
// Skipped outside the patches, where cracked is zero.
// No derivative here: fp is taken by shader.js before the gate.

import { vec2, float, clamp, smoothstep, step } from 'three/tsl';
import { gate } from '../../core/lod.js';
import { hash1, valueNoise } from '../../core/hash.js';
import { voronoi } from '../../core/voronoi.js';
import { dsstep } from './ease.js';

export function cracks( p, fp, u ) {

	const xc = p.div( u.crackM ).add( u.seed.mul( 5.3 ) ).toVar();
	const patch = valueNoise( xc.mul( 0.22 ).add( 31.7 ) ).toVar();
	const lo = float( 1 ).sub( u.crackAmount ).mul( 0.9 ).toVar();
	return gate( patch.greaterThan( lo ), { crack: 0, sC: [ 0, 0 ], rim: 0 }, () => {

		const wc = vec2( valueNoise( xc.mul( 1.7 ) ), valueNoise( xc.mul( 1.7 ).add( 4.4 ) ) ).sub( 0.5 ).mul( 0.5 );
		const c = voronoi( xc.add( wc ), 0.9 );
		const pair = c.id1.add( c.id2 );
		const cracked = smoothstep( lo, lo.add( 0.12 ), patch )
			.mul( step( 0.2, hash1( pair.mul( 1.31 ) ) ) );
		const Wc = u.crackWidth.mul( 0.05 ).add( 0.02 ).mul( hash1( pair.mul( 0.73 ).add( 9.1 ) ).mul( 0.8 ).add( 0.6 ) );
		const pxPerCell = u.crackM.div( fp );
		const wPx = Wc.mul( pxPerCell ), ePx = c.edge.mul( pxPerCell );
		const rEff = wPx.max( 1 );
		const crack = clamp( rEff.sub( ePx ).add( 0.5 ), 0, 1 ).mul( wPx.div( rEff ) ).mul( cracked ).toVar();
		// Lifted, curled edges along the crack: they catch the light.
		const tc = clamp( c.edge.sub( Wc ).div( Wc.mul( 2 ) ), 0, 1 );
		const sC = c.dir.mul( dsstep( tc ).mul( 0.05 ).div( Wc.mul( 2 ) ) ).mul( cracked ).mul( smoothstep( 1.0, 3.0, wPx ) );
		const rim = float( 1 ).sub( tc ).mul( cracked ).mul( float( 1 ).sub( crack ) ).mul( smoothstep( 1.0, 3.0, wPx ) );
		return { crack, sC, rim };

	}, [ xc, patch, lo, fp ] );

}
