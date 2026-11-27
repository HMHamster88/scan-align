import { BufferAttribute, BufferGeometry } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { computeFaceNormals, parseStl, writeBinaryStl } from './stl'
import type {
  SerializedBvh,
  WorkerPhase,
  WorkerRequest,
  WorkerResponse,
} from './types'

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

scope.onmessage = (event) => {
  const request = event.data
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

function parse(request: Extract<WorkerRequest, { type: 'parse' }>): void {
  const { buffer, id } = request
  const lastProgress = new Map<WorkerPhase, number>()

  const report = (phase: WorkerPhase, fraction: number | null, force = false) => {
    if (fraction !== null && !force) {
      const now = Date.now()
      const previous = lastProgress.get(phase) ?? 0
      if (now - previous < 120 && fraction < 1) return
      lastProgress.set(phase, now)
    }
    post({ type: 'progress', id, phase, fraction })
  }

  const parsed = parseStl(buffer, (fraction) => report('parse', fraction))
  report('parse', 1, true)

  report('normals', null, true)
  const normals = computeFaceNormals(parsed.positions)

  const transferables: Transferable[] = [parsed.positions.buffer, normals.buffer]
  let bvh: SerializedBvh | null = null

  try {
    report('bvh', 0, true)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(parsed.positions, 3))
    const tree = new MeshBVH(geometry, {
      targetLeafSize: 16,
      onProgress: (fraction) => report('bvh', fraction),
    })
    const serialized = MeshBVH.serialize(tree, { cloneBuffers: false })
    bvh = {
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
  } catch (error) {
    // Picking still works (slower) without the acceleration structure.
    console.error('Scan Align: BVH build failed, falling back to plain raycasting.', error)
    bvh = null
  }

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
        bvh,
      },
    },
    transferables,
  )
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
