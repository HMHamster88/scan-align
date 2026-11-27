import { describe, expect, it } from 'vitest'
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'

/** A non-indexed, flat grid of triangles on the XY plane. */
function gridGeometry(size = 10, divisions = 10): BufferGeometry {
  const step = size / divisions
  const positions: number[] = []
  for (let ix = 0; ix < divisions; ix++) {
    for (let iy = 0; iy < divisions; iy++) {
      const x0 = -size / 2 + ix * step
      const y0 = -size / 2 + iy * step
      const x1 = x0 + step
      const y1 = y0 + step
      positions.push(x0, y0, 0, x1, y0, 0, x0, y1, 0)
      positions.push(x1, y0, 0, x1, y1, 0, x0, y1, 0)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  return geometry
}

describe('BVH serialize/deserialize', () => {
  it('restores the reordered triangle index with the tree', () => {
    const source = gridGeometry()
    const tree = new MeshBVH(source, { targetLeafSize: 4 })
    const serialized = MeshBVH.serialize(tree, { cloneBuffers: false })

    // The build creates an index for the non-indexed geometry. Without it the
    // tree's leaf triangle references point at the wrong vertices.
    expect(serialized.index).not.toBeNull()

    const target = gridGeometry()
    expect(target.index).toBeNull()

    const restored = MeshBVH.deserialize(serialized, target)
    expect(target.index).not.toBeNull()
    expect(target.index?.count).toBe(600)

    const ray = new Ray(new Vector3(1.234, -0.567, 10), new Vector3(0, 0, -1))
    const hits = restored.raycast(ray, DoubleSide)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0].point.x).toBeCloseTo(1.234, 5)
    expect(hits[0].point.y).toBeCloseTo(-0.567, 5)
    expect(hits[0].point.z).toBeCloseTo(0, 5)
  })
})
