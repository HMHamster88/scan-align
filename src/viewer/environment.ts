import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  GridHelper,
  Line,
  LineBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Sprite,
  SpriteMaterial,
  type Camera,
} from 'three'
import type { Bounds3 } from '../align/types'

interface Label {
  sprite: Sprite
  position: Sprite['position']
}

/**
 * Ground grid, world axes and axis labels. Rebuilt when a model with a
 * different scale is loaded.
 */
export class SceneEnvironment {
  readonly group = new Group()
  private labels: Label[] = []
  private readonly scene: Scene

  constructor(scene: Scene) {
    this.scene = scene
    scene.add(this.group)
  }

  rebuild(bounds: Bounds3): void {
    this.disposeContents()

    const extent = Math.max(bounds.size.x, bounds.size.y, bounds.size.z, 1)
    const cell = niceStep((extent * 2) / 20)
    const gridSize = cell * 20

    const grid = new GridHelper(gridSize, 20, 0x4a5263, 0x2b303b)
    grid.rotation.x = Math.PI / 2
    grid.position.z = 0
    grid.renderOrder = -2
    const gridMaterial = grid.material as LineBasicMaterial
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.45
    gridMaterial.depthWrite = false
    this.group.add(grid)

    const axisLength = extent * 0.72
    const axes: Array<{ end: [number, number, number]; color: number; text: string }> = [
      { end: [axisLength, 0, 0], color: 0xff6b6b, text: 'X' },
      { end: [0, axisLength, 0], color: 0x69db7c, text: 'Y' },
      { end: [0, 0, axisLength], color: 0x4dabf7, text: 'Z' },
    ]

    for (const axis of axes) {
      const geometry = new BufferGeometry()
      geometry.setAttribute(
        'position',
        new Float32BufferAttribute([0, 0, 0, axis.end[0], axis.end[1], axis.end[2]], 3),
      )
      const material = new LineBasicMaterial({
        color: axis.color,
        transparent: true,
        opacity: 0.9,
      })
      const line = new Line(geometry, material)
      line.renderOrder = 10
      this.group.add(line)

      const label = createLabel(axis.text, axis.color)
      label.position.set(axis.end[0] * 1.12, axis.end[1] * 1.12, axis.end[2] * 1.12)
      this.group.add(label)
      this.labels.push({ sprite: label, position: label.position })
    }
  }

  /** Keep labels a readable size on screen at any zoom/projection. */
  update(camera: Camera, viewportHeight: number, fovDeg: number): void {
    if (viewportHeight <= 0) return
    const isPerspective = camera instanceof PerspectiveCamera
    const ortho = camera instanceof OrthographicCamera ? camera : null
    const perspectivePixelFactor = isPerspective
      ? (2 * Math.tan((fovDeg * Math.PI) / 360)) / viewportHeight
      : 0
    const orthoPixelFactor = ortho
      ? (ortho.top - ortho.bottom) / ortho.zoom / viewportHeight
      : 0

    for (const label of this.labels) {
      const distance = camera.position.distanceTo(label.position)
      const worldPerPixel = isPerspective
        ? distance * perspectivePixelFactor
        : orthoPixelFactor
      const size = Math.max(worldPerPixel * 18, 1e-8)
      label.sprite.scale.set(size, size, 1)
    }
  }

  dispose(): void {
    this.disposeContents()
    this.scene.remove(this.group)
  }

  private disposeContents(): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child)
      disposeObject(child)
    }
    this.labels = []
  }
}

function createLabel(text: string, color: number): Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (context) {
    context.clearRect(0, 0, 128, 128)
    context.font = 'bold 78px system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = `#${new Color(color).getHexString()}`
    context.fillText(text, 64, 68)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const material = new SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const sprite = new Sprite(material)
  sprite.renderOrder = 11
  return sprite
}

function disposeObject(object: Scene['children'][number]): void {
  const withGeometry = object as unknown as {
    geometry?: { dispose: () => void }
    material?: { dispose: () => void; map?: { dispose: () => void } | null }
  }
  withGeometry.geometry?.dispose()
  if (withGeometry.material) {
    withGeometry.material.map?.dispose()
    withGeometry.material.dispose()
  }
  if ('children' in object) {
    for (const child of object.children) {
      disposeObject(child)
    }
  }
}

/** 1, 2 or 5 times a power of ten, never smaller than the requested value. */
export function niceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  const power = Math.pow(10, Math.floor(Math.log10(value)))
  const normalized = value / power
  if (normalized <= 1) return power
  if (normalized <= 2) return 2 * power
  if (normalized <= 5) return 5 * power
  return 10 * power
}
