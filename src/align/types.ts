export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Bounds3 {
  min: Vec3
  max: Vec3
  center: Vec3
  size: Vec3
}

export type AlignResult<T> = ({ ok: true } & T) | { ok: false; error: string }

export type SquarePlane = 'XZ' | 'YZ'

export interface AxisSelection {
  x: boolean
  y: boolean
  z: boolean
}

export type AxisKey = keyof AxisSelection
