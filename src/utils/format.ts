export const PLANE_COLORS = ['#ff6b6b', '#ffd43b', '#4dabf7'] as const
export const YAW_COLORS = ['#b197fc', '#63e6be'] as const

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = value.toFixed(digits)
  return rounded === '-0.00' || rounded === '-0.0' || rounded === '-0' ? rounded.slice(1) : rounded
}

export function formatAngles(degrees: number): string {
  return `${formatNumber(degrees, 1)}°`
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'kB', 'MB', 'GB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

export function alignedFileName(fileName: string): string {
  return `${fileName.replace(/\.stl$/i, '')}_aligned.stl`
}

export function phaseLabel(phase: 'parse' | 'normals' | 'bvh' | 'write'): string {
  switch (phase) {
    case 'parse':
      return 'Reading triangles'
    case 'normals':
      return 'Computing normals'
    case 'bvh':
      return 'Building picking index'
    case 'write':
      return 'Writing STL'
  }
}
