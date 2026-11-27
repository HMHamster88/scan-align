import { BufferAttribute, BufferGeometry } from 'three'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { MeshBVH } from 'three-mesh-bvh'
import { boundsFromPositions } from '../align/bounds'
import { computeFaceNormals, parseStl, writeBinaryStl } from './stl'
import type {
  SerializedBvh,
  WorkerPhase,
  WorkerRequest,
  WorkerResponse,
} from './types'

type Reporter = (phase: WorkerPhase, fraction: number | null, force?: boolean) => void

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

scope.onmessage = (event) => {
  const request = event.data
  if (request.type === 'simplify') {
    void simplify(request).catch((error) => {
      const message = error instanceof Error ? error.message : String(error)
      post({ type: 'error', id: request.id, message })
    })
    return
  }

  try {
    if (request.type === 'parse') {
      parse(request)
    } else {
      exportStl(request)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    post({ type: 'error', id: request.id, message })
  }
}

function createReporter(id: number): Reporter {
  const lastProgress = new Map<WorkerPhase, number>()
  return (phase, fraction, force = false) => {
    if (fraction !== null && !force) {
      const now = Date.now()
      const previous = lastProgress.get(phase) ?? 0
      if (now - previous < 120 && fraction < 1) return
      lastProgress.set(phase, now)
    }
    post({ type: 'progress', id, phase, fraction })
  }
}

function parse(request: Extract<WorkerRequest, { type: 'parse' }>): void {
  const { buffer, id } = request
  const report = createReporter(id)

  const parsed = parseStl(buffer, (fraction) => report('parse', fraction))
  report('parse', 1, true)

  report('normals', null, true)
  const normals = computeFaceNormals(parsed.positions)

  const bvhResult = buildBvh(parsed.positions, report)
  const transferables: Transferable[] = [
    parsed.positions.buffer,
    normals.buffer,
    ...bvhResult.transferables,
  ]

  post(
    {
      type: 'parsed',
      id,
      payload: {
        positions: parsed.positions,
        normals,
        triangleCount: parsed.triangleCount,
        format: parsed.format,
        bounds: parsed.bounds,
        bvh: bvhResult.bvh,
      },
    },
    transferables,
  )
}

async function simplify(
  request: Extract<WorkerRequest, { type: 'simplify' }>,
): Promise<void> {
  const { id, positions, targetTriangles: requestedTarget } = request
  const report = createReporter(id)
  const sourceTriangles = Math.floor(positions.length / 9)
  const sourceVertexCount = Math.floor(positions.length / 3)

  if (sourceTriangles < 5) {
    throw new Error('The mesh is already too small to simplify.')
  }

  report('weld', null, true)
  await MeshoptSimplifier.ready

  // meshopt returns a remap to representative original vertices, not compact
  // 0..N-1 indices. Compact it ourselves so the simplified geometry is small.
  const remap = MeshoptSimplifier.generatePositionRemap(positions, 3)
  const compactMap = new Int32Array(sourceVertexCount).fill(-1)
  let unique = 0
  for (let i = 0; i < remap.length; i++) {
    const representative = remap[i]
    if (compactMap[representative] === -1) {
      compactMap[representative] = unique++
    }
  }

  const index = new Uint32Array(remap.length)
  const weldedPositions = new Float32Array(unique * 3)
  for (let i = 0; i < remap.length; i++) {
    const representative = remap[i]
    const target = compactMap[representative]
    index[i] = target
    weldedPositions[target * 3] = positions[representative * 3]
    weldedPositions[target * 3 + 1] = positions[representative * 3 + 1]
    weldedPositions[target * 3 + 2] = positions[representative * 3 + 2]
  }

  const welded = new BufferGeometry()
  welded.setAttribute('position', new BufferAttribute(weldedPositions, 3))
  welded.setIndex(new BufferAttribute(index, 1))

  const targetTriangles = Math.max(
    4,
    Math.min(sourceTriangles - 1, Math.round(requestedTarget)),
  )
  const keepRatio = targetTriangles / sourceTriangles
  const removeCount = Math.max(0, Math.round(unique * (1 - keepRatio)))

  report('simplify', null, true)
  const simplified = await new SimplifyModifier().modify(welded, removeCount)

  const simplifiedIndex = simplified.getIndex()
  const simplifiedPosition = simplified.getAttribute('position')
  if (!simplifiedIndex || !simplifiedPosition) {
    throw new Error('The simplifier returned an invalid mesh.')
  }

  const outCount = simplifiedIndex.count
  const outPositions = new Float32Array(outCount * 3)
  const sourcePositions = simplifiedPosition.array as Float32Array
  const indices = simplifiedIndex.array
  for (let i = 0; i < outCount; i++) {
    const vertex = indices[i]
    outPositions[i * 3] = sourcePositions[vertex * 3]
    outPositions[i * 3 + 1] = sourcePositions[vertex * 3 + 1]
    outPositions[i * 3 + 2] = sourcePositions[vertex * 3 + 2]
  }

  report('normals', null, true)
  const normals = computeFaceNormals(outPositions)
  const bvhResult = buildBvh(outPositions, report)

  post(
    {
      type: 'simplified',
      id,
      payload: {
        positions: outPositions,
        normals,
        triangleCount: Math.floor(outCount / 3),
        format: 'binary',
        bounds: boundsFromPositions(outPositions),
        bvh: bvhResult.bvh,
      },
    },
    [outPositions.buffer, normals.buffer, ...bvhResult.transferables],
  )
}

function buildBvh(
  positions: Float32Array,
  report: Reporter,
): { bvh: SerializedBvh | null; transferables: Transferable[] } {
  const transferables: Transferable[] = []

  try {
    report('bvh', 0, true)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    const tree = new MeshBVH(geometry, {
      targetLeafSize: 16,
      onProgress: (fraction) => report('bvh', fraction),
    })
    const serialized = MeshBVH.serialize(tree, { cloneBuffers: false })
    const bvh: SerializedBvh = {
      version: 1,
      roots: serialized.roots,
      index: serialized.index,
      indirectBuffer: serialized.indirectBuffer,
    }

    for (const root of serialized.roots) {
      transferables.push(root)
    }
    if (serialized.index) transferables.push(serialized.index.buffer as ArrayBuffer)
    if (serialized.indirectBuffer) {
      transferables.push(serialized.indirectBuffer.buffer as ArrayBuffer)
    }
    report('bvh', 1, true)
    return { bvh, transferables }
  } catch (error) {
    // Picking still works (slower) without the acceleration structure.
    console.error('Scan Align: BVH build failed, falling back to plain raycasting.', error)
    return { bvh: null, transferables: [] }
  }
}

function exportStl(request: Extract<WorkerRequest, { type: 'export' }>): void {
  const { id, positions, matrix } = request
  const last = { time: 0 }
  const bytes = writeBinaryStl(positions, matrix, (fraction) => {
    const now = Date.now()
    if (fraction < 1 && now - last.time < 120) return
    last.time = now
    post({ type: 'progress', id, phase: 'write', fraction })
  })

  const copy = bytes.buffer as ArrayBuffer
  post(
    {
      type: 'exported',
      id,
      buffer: copy,
      triangleCount: Math.floor(positions.length / 9),
    },
    [copy],
  )
}

function post(message: WorkerResponse, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    scope.postMessage(message, transfer)
  } else {
    scope.postMessage(message)
  }
}
