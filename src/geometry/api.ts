import type {
  ParsedGeometry,
  WorkerPhase,
  WorkerRequest,
  WorkerResponse,
} from './types'

export interface WorkerJobProgress {
  phase: WorkerPhase
  fraction: number | null
}

export class SimplifyCancelledError extends Error {
  constructor() {
    super('Simplification cancelled.')
    this.name = 'SimplifyCancelledError'
  }
}

export interface SimplifyJob {
  promise: Promise<ParsedGeometry>
  cancel: () => void
}

let nextJobId = 1

export function parseStlInWorker(
  buffer: ArrayBuffer,
  onProgress?: (progress: WorkerJobProgress) => void,
): Promise<ParsedGeometry> {
  const id = nextJobId++
  const worker = createWorker()
  const request: WorkerRequest = { type: 'parse', id, buffer }

  return new Promise<ParsedGeometry>((resolve, reject) => {
    bindWorker(worker, id, onProgress, (message) => {
      if (message.type === 'parsed') {
        resolve(message.payload)
      } else {
        reject(new Error('Unexpected worker response while loading the STL.'))
      }
    }, reject)

    worker.postMessage(request, [buffer])
  })
}

export function exportStlInWorker(
  positions: Float32Array,
  matrix: number[],
  onProgress?: (progress: WorkerJobProgress) => void,
): Promise<{ buffer: ArrayBuffer; triangleCount: number }> {
  const id = nextJobId++
  const worker = createWorker()
  const copy = positions.slice()
  const request: WorkerRequest = { type: 'export', id, positions: copy, matrix }

  return new Promise((resolve, reject) => {
    bindWorker(worker, id, onProgress, (message) => {
      if (message.type === 'exported') {
        resolve({ buffer: message.buffer, triangleCount: message.triangleCount })
      } else {
        reject(new Error('Unexpected worker response while exporting the STL.'))
      }
    }, reject)

    worker.postMessage(request, [copy.buffer])
  })
}

export function simplifyInWorker(
  positions: Float32Array,
  targetTriangles: number,
  onProgress?: (progress: WorkerJobProgress) => void,
): SimplifyJob {
  const id = nextJobId++
  const worker = createWorker()
  const copy = positions.slice()
  const request: WorkerRequest = { type: 'simplify', id, positions: copy, targetTriangles }
  let cancelImpl: (() => void) | null = null

  const promise = new Promise<ParsedGeometry>((resolve, reject) => {
    bindWorker(
      worker,
      id,
      onProgress,
      (message) => {
        if (message.type === 'simplified') {
          resolve(message.payload)
        } else {
          reject(new Error('Unexpected worker response while simplifying the mesh.'))
        }
      },
      reject,
    )

    cancelImpl = () => {
      worker.terminate()
      reject(new SimplifyCancelledError())
    }
    worker.postMessage(request, [copy.buffer])
  })

  return {
    promise,
    cancel: () => cancelImpl?.(),
  }
}

function createWorker(): Worker {
  return new Worker(new URL('./stl.worker.ts', import.meta.url), { type: 'module' })
}

function bindWorker(
  worker: Worker,
  id: number,
  onProgress: ((progress: WorkerJobProgress) => void) | undefined,
  onResult: (message: WorkerResponse) => void,
  onError: (error: Error) => void,
): void {
  let settled = false

  const finish = (error?: Error) => {
    if (settled) return
    settled = true
    worker.terminate()
    if (error) onError(error)
  }

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data
    if (message.id !== id) return

    if (message.type === 'progress') {
      onProgress?.({ phase: message.phase, fraction: message.fraction })
      return
    }
    if (message.type === 'error') {
      finish(new Error(message.message))
      return
    }

    onResult(message)
    finish()
  }

  worker.onerror = (event) => {
    finish(new Error(event.message || 'The STL worker crashed.'))
  }
  worker.onmessageerror = () => {
    finish(new Error('The STL worker returned unreadable data.'))
  }
}
