import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  SphereGeometry,
  type Camera,
} from 'three'
import type { Vec3 } from '../align/types'

const MARKER_PIXELS = 4.5
const HOVER_PIXELS = 3.2

/** World-space markers and the translucent preview of the current picks. */
export class MarkerLayer {
  readonly group = new Group()
  private readonly sphereGeometry = new SphereGeometry(1, 14, 10)
  private markers: Mesh[] = []
  private hover: Mesh | null = null
  private previewObjects: Array<Line | Mesh> = []
  private readonly hoverMaterial = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false,
  })

  constructor() {
    this.group.renderOrder = 20
  }

  setPoints(points: Vec3[], colors: string[]): void {
    for (const marker of this.markers) {
      this.group.remove(marker)
      ;(marker.material as MeshBasicMaterial).dispose()
    }
    this.markers = []

    points.forEach((point, index) => {
      const material = new MeshBasicMaterial({
        color: colors[index % colors.length] ?? '#ffffff',
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
      const marker = new Mesh(this.sphereGeometry, material)
      marker.position.set(point.x, point.y, point.z)
      marker.renderOrder = 30
      marker.frustumCulled = false
      this.group.add(marker)
      this.markers.push(marker)
    })
  }

  setHover(point: Vec3 | null): void {
    if (!point) {
      if (this.hover) this.hover.visible = false
      return
    }

    if (!this.hover) {
      this.hover = new Mesh(this.sphereGeometry, this.hoverMaterial)
      this.hover.renderOrder = 29
      this.hover.frustumCulled = false
      this.group.add(this.hover)
    }
    this.hover.visible = true
    this.hover.position.set(point.x, point.y, point.z)
  }

  setPreview(points: Vec3[]): void {
    for (const object of this.previewObjects) {
      this.group.remove(object)
      object.geometry.dispose()
      ;(object.material as LineBasicMaterial).dispose()
    }
    this.previewObjects = []

    if (points.length < 2) return

    const linePoints =
      points.length >= 3
        ? [...points, points[0]]
        : points

    const lineGeometry = new BufferGeometry()
    lineGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(linePoints.flatMap((p) => [p.x, p.y, p.z]), 3),
    )
    const lineMaterial = new LineBasicMaterial({
      color: 0x4dabf7,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    })
    const line = new Line(lineGeometry, lineMaterial)
    line.renderOrder = 25
    line.frustumCulled = false
    this.group.add(line)
    this.previewObjects.push(line)

    if (points.length >= 3) {
      const fillGeometry = new BufferGeometry()
      fillGeometry.setAttribute(
        'position',
        new Float32BufferAttribute(points.flatMap((p) => [p.x, p.y, p.z]), 3),
      )
      fillGeometry.computeVertexNormals()
      const fillMaterial = new MeshBasicMaterial({
        color: 0x4dabf7,
        transparent: true,
        opacity: 0.1,
        side: DoubleSide,
        depthWrite: false,
      })
      const fill = new Mesh(fillGeometry, fillMaterial)
      fill.renderOrder = 22
      fill.frustumCulled = false
      this.group.add(fill)
      this.previewObjects.push(fill)
    }
  }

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

    for (const marker of this.markers) {
      const distance = camera.position.distanceTo(marker.position)
      const worldPerPixel = isPerspective
        ? distance * perspectivePixelFactor
        : orthoPixelFactor
      marker.scale.setScalar(Math.max(worldPerPixel * MARKER_PIXELS, 1e-8))
    }

    if (this.hover?.visible) {
      const distance = camera.position.distanceTo(this.hover.position)
      const worldPerPixel = isPerspective
        ? distance * perspectivePixelFactor
        : orthoPixelFactor
      this.hover.scale.setScalar(Math.max(worldPerPixel * HOVER_PIXELS, 1e-8))
    }
  }

  dispose(): void {
    this.setPoints([], [])
    this.setPreview([])
    if (this.hover) {
      this.group.remove(this.hover)
      this.hover = null
    }
    this.hoverMaterial.dispose()
    this.sphereGeometry.dispose()
    this.group.removeFromParent()
  }
}
