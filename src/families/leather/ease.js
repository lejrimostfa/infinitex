// Smoothstep on 0..1 and its derivative: the profile of a crease or of a
// lifted crack edge, and its slope.
import { float } from 'three/tsl';

export const sstep = ( t ) => t.mul( t ).mul( t.mul( - 2 ).add( 3 ) );
export const dsstep = ( t ) => t.mul( float( 1 ).sub( t ) ).mul( 6 );
