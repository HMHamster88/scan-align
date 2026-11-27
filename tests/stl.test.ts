import { describe, expect, it } from 'vitest'
import { Matrix4 } from 'three'
import {
  computeFaceNormals,
  isBinaryStl,
  parseStl,
  writeBinaryStl,
} from '../src/geometry/stl'

type Vertex = [number, number, number]
type Triangle = [Vertex, Vertex, Vertex]

function binaryStl(triangles: Triangle[]): ArrayBuffer {
  const buffer = new ArrayBuffer(84 + triangles.length * 50)
  const view = new DataView(buffer)
  view.setUint32(80, triangles.length, true)

  triangles.forEach((triangle, index) => {
    const base = 84 + index * 50
    triangle.forEach((vertex, vertexIndex) => {
      const offset = base + 12 + vertexIndex * 12
      view.setFloat32(offset, vertex[0], true)
      view.setFloat32(offset + 4, vertex[1], true)
      view.setFloat32(offset + 8, vertex[2], true)
    })
  })

  return buffer
}

function asciiStl(): ArrayBuffer {
  const text = `solid sample
 facet normal 0 0 1
  outer loop
   vertex 0 0 0
   vertex 1 0 0
   vertex 0 1 0
  endloop
 endfacet
endsolid sample
`
  return new TextEncoder().encode(text).buffer as ArrayBuffer
}

describe('parseStl', () => {
  it('parses binary STL positions and bounds', () => {
    const buffer = binaryStl([
      [
        [0, 0, 0],
        [10, 0, 0],
        [0, 20, 0],
      ],
      [
        [10, 0, 0],
        [0, 20, 0],
        [10, 20, 5],
      ],
    ])

    expect(isBinaryStl(buffer)).toBe(true)
    const parsed = parseStl(buffer)
    expect(parsed.format).toBe('binary')
    expect(parsed.triangleCount).toBe(2)
    expect(parsed.positions.length).toBe(18)
    expect(parsed.bounds.size.x).toBeCloseTo(10)
    expect(parsed.bounds.size.y).toBeCloseTo(20)
    expect(parsed.bounds.size.z).toBeCloseTo(5)
  })

  it('parses ASCII STL', () => {
    const buffer = asciiStl()
    expect(isBinaryStl(buffer)).toBe(false)
    const parsed = parseStl(buffer)
    expect(parsed.format).toBe('ascii')
    expect(parsed.triangleCount).toBe(1)
    expect(Array.from(parsed.positions)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0])
  })

  it('rejects data that is not an STL', () => {
    const buffer = new ArrayBuffer(100)
    new DataView(buffer).setUint32(80, 999, true)
    expect(() => parseStl(buffer)).toThrow(/valid STL/i)
  })

  it('reports parse progress', () => {
    const buffer = binaryStl([
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
    ])
    const fractions: number[] = []
    parseStl(buffer, (fraction) => fractions.push(fraction))
    expect(fractions.at(-1)).toBe(1)
  })
})

describe('computeFaceNormals', () => {
  it('produces one unit normal per vertex', () => {
    const buffer = binaryStl([
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
      ],
    ])
    const parsed = parseStl(buffer)
    const normals = computeFaceNormals(parsed.positions)
    expect(normals.length).toBe(parsed.positions.length)

    // First triangle is CCW seen from +Z, second one is clockwise.
    expect(normals[2]).toBeCloseTo(1)
    expect(normals[5]).toBeCloseTo(1)
    expect(normals[17]).toBeCloseTo(-1)
    expect(Math.hypot(normals[0], normals[1], normals[2])).toBeCloseTo(1)
  })

  it('writes zero normals for degenerate triangles', () => {
    const positions = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0])
    const normals = computeFaceNormals(positions)
    expect(Array.from(normals)).toEqual(new Array(9).fill(0))
  })
})

describe('writeBinaryStl', () => {
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
  ])

  it('writes a valid binary STL', () => {
    const bytes = writeBinaryStl(positions, new Matrix4().identity().toArray())
    expect(bytes.byteLength).toBe(84 + 50)
    expect(isBinaryStl(bytes.buffer as ArrayBuffer)).toBe(true)

    const view = new DataView(bytes.buffer)
    expect(view.getUint32(80, true)).toBe(1)

    const normal = [view.getFloat32(84, true), view.getFloat32(88, true), view.getFloat32(92, true)]
    expect(normal[2]).toBeCloseTo(1)

    const parsed = parseStl(bytes.buffer as ArrayBuffer)
    expect(Array.from(parsed.positions)).toEqual(Array.from(positions))
  })

  it('applies a transform to the written vertices', () => {
    const matrix = new Matrix4().makeTranslation(5, 6, 7)
    const bytes = writeBinaryStl(positions, matrix.toArray())
    const parsed = parseStl(bytes.buffer as ArrayBuffer)

    expect(parsed.bounds.min.x).toBeCloseTo(5)
    expect(parsed.bounds.min.y).toBeCloseTo(6)
    expect(parsed.bounds.min.z).toBeCloseTo(7)
    expect(parsed.bounds.max.x).toBeCloseTo(6)
    expect(parsed.bounds.max.y).toBeCloseTo(7)
  })

  it('rotates facet normals with the vertices', () => {
    const matrix = new Matrix4().makeRotationZ(Math.PI / 2)
    const bytes = writeBinaryStl(positions, matrix.toArray())
    const view = new DataView(bytes.buffer)
    expect(view.getFloat32(84, true)).toBeCloseTo(0)
    expect(view.getFloat32(88, true)).toBeCloseTo(0)
    expect(view.getFloat32(92, true)).toBeCloseTo(1)
  })
})
