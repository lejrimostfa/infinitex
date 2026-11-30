# Edges and corners

A procedural matter draws its pattern from the mesh's uv. A plain box maps
each face on its own plane. At an edge the weave, the tufts, the stitching or
the veins stop and restart at another phase. The relief's tangents turn a
quarter at the same edge, so the lighting snaps too. On cloth and leather this
reads as a hard line. A bare right angle makes it worse: the normal snaps from
up to sideways in one step.

![Leather cushion before (top) and after (bottom)](media/edges_cushion.jpg)

## The rule

1. No bare right angle. Round or chamfer every edge (`RoundedBoxGeometry`, a
   bevel in Blender). Cloth folds round to a little under half its thickness.
2. Coordinates walk over the edges. A side's v is the distance from the top's
   middle, over the round, down the side. The pattern runs on around the edge.
3. Leave the seams where nobody looks: vertical corners, the underside, the
   back. A rounded corner keeps a short cut where three faces meet (about its
   radius). That is fine.
4. uv in metres, so every face has the same scale.

## In code

```js
import { roundedSlab, unfoldRoundedBox } from 'infinitex/src/tools/unfoldCoords.js';

// A slab 0.52 by 0.11 by 0.36 m, edges rounded 4.5 cm, uv in metres over the edges.
const towel = roundedSlab( 0.52, 0.11, 0.36, { radius: 0.045, segments: 4 } );

// Or your own centred RoundedBoxGeometry (returns a non-indexed geometry).
const g = unfoldRoundedBox( myRoundedBox, { width, height, depth, radius } );
```

For shapes that are not boxes (garments, imported meshes), see
`src/tools/knitCoords.js` and `src/tools/rigidCoords.js`.

## The check

`src/tools/seamCheck.js` measures a mesh. It runs in node and in a browser.

```js
import { seamsOf } from 'infinitex/src/tools/seamCheck.js';
const r = seamsOf( geometry ); // { hard, seams, seamsUp, longestUp, stretched, area, worst }
```

- `hard`: length of edges where faces meet at more than 60°. Should be 0.
- `longestUp`: the longest run of uv seams on surfaces facing up. Under about
  the corner radius it is the corner cut. Metres long means a face per plane.
- `stretched`: area of triangles whose uv is squeezed 3 times more one way
  than the other: a seam smeared across a triangle, or a projection seen
  edge-on.

From the command line, on GLB files or on a module whose default export
returns `{ name: BufferGeometry }`:

```bash
npx infinitex-seams assets/props.glb --strict
```

`--strict` exits 1 when a mesh has a bare corner, a top seam longer than
`--run` (default 0.03, in the mesh's units) or more than 1% smeared area.
Node transforms are ignored.

## Prompt for a project that uses Infinitex

Paste this in a session of that project:

> Infinitex now ships `src/tools/unfoldCoords.js` and `src/tools/seamCheck.js`
> (read `node_modules/infinitex/docs/edges.md`). Find every mesh in this
> project that carries an Infinitex matter on a box-like shape (cloth,
> leather, cushions, towels, slabs, plinths, crates). Run
> `npx infinitex-seams` on our GLBs, and `seamsOf()` on the geometries we
> build in code. For each one flagged: round the bare corners, and give
> cloth, leather and stone boxes unfolded coordinates with `roundedSlab` or
> `unfoldRoundedBox`. Keep uv in metres. If the light is baked, export the
> bake again, since the geometry changed. Show me before/after shots of the
> worst corner, then add the check to our tests.
