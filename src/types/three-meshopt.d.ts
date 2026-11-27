declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    ready: Promise<unknown>
    generatePositionRemap(vertexPositions: Float32Array, stride: number): Uint32Array
    simplify(
      indices: Uint32Array,
      vertexPositions: Float32Array,
      stride: number,
      targetIndexCount: number,
      targetError: number,
    ): [Uint32Array, number]
  }
}
