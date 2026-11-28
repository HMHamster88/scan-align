import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  MOUSE,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Sphere,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { transformedBounds } from '../align/bounds'
import type { AxisSelection, Bounds3, Vec3 } from '../align/types'
import type { ParsedGeometry } from '../geometry/types'
import { SceneEnvironment } from './environment'
import { MarkerLayer } from './markers'

Mesh.prototype.raycast = acceleratedRaycast

const CAMERA_DIRECTION = new Vector3(1, -1, 0.72).normalize()
const ROTATION_SNAP_DEGREES = 15
const TRANSLATION_SNAP = 1

export type GizmoMode = 'rotate' | 'translate'
export type ProjectionMode = 'perspective' | 'orthographic'

export interface PoseSnapshot {
  position: Vec3
  quaternion: { x: number; y: number; z: number; w: number }
}

export class ScanViewer {
  onPick: ((point: Vec3) => void) | null = null
  onHover: ((point: Vec3 | null) => void) | null = null
  onGizmoStart: (() => void) | null = null
  onGizmoEnd: (() => void) | null = null
  onGizmoChange: (() => void) | null = null

  private readonly host: HTMLElement
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly perspectiveCamera: PerspectiveCamera
  private readonly orthographicCamera: OrthographicCamera
  private camera: PerspectiveCamera | OrthographicCamera
  private projection: ProjectionMode = 'perspective'
  private readonly controls: OrbitControls
  private readonly transformControls: TransformControls
  private readonly environment: SceneEnvironment
  private readonly markers = new MarkerLayer()
  private readonly modelRoot = new Group()
  private readonly headlight = new DirectionalLight(0xffffff, 1.6)
  private readonly headlightTarget = new Object3D()
  private readonly raycaster = new Raycaster()
  private readonly pointerNdc = new Vector2()
  private readonly resizeObserver: ResizeObserver

  private mesh: Mesh | null = null
  private material: MeshStandardMaterial | null = null
  private positions: Float32Array | null = null
  private geometryBounds: Box3 | null = null
  private sourceBounds: Bounds3 | null = null
  private originalMesh: Mesh | null = null
  private simplifiedMesh: Mesh | null = null
  private originalPositions: Float32Array | null = null
  private originalGeometryBounds: Box3 | null = null
  private centerOffset = new Vector3()
  private readonly offsetMatrix = new Matrix4()

  private snapRotate = true
  private snapTranslate = true
  private shiftHeld = false

  private pickEnabled = false
  private pointerDown: { x: number; y: number; time: number } | null = null
  private hoverScreen: { x: number; y: number } | null = null
  private hoverDirty = false
  private lastHover: Vec3 | null = null

  constructor(host: HTMLElement) {
    this.host = host
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x0f1115, 1)
    this.renderer.domElement.className = 'scan-canvas'
    host.appendChild(this.renderer.domElement)

    this.perspectiveCamera = new PerspectiveCamera(45, 1, 0.01, 100000)
    this.perspectiveCamera.up.set(0, 0, 1)
    this.perspectiveCamera.position.set(120, -120, 90)

    this.orthographicCamera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 100000)
    this.orthographicCamera.up.set(0, 0, 1)
    this.orthographicCamera.position.copy(this.perspectiveCamera.position)

    this.camera = this.perspectiveCamera

    this.scene.add(new AmbientLight(0xffffff, 0.35))
    this.scene.add(new HemisphereLight(0xdfe8ff, 0x14171d, 1.8))
    this.headlight.target = this.headlightTarget
    this.scene.add(this.headlight)
    this.scene.add(this.headlightTarget)

    this.modelRoot.name = 'model-root'
    this.scene.add(this.modelRoot)
    this.scene.add(this.markers.group)
    this.environment = new SceneEnvironment(this.scene)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.12
    this.controls.screenSpacePanning = true
    this.controls.rotateSpeed = 0.85
    this.controls.zoomSpeed = 0.9
    this.controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }
    this.controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }

    this.transformControls = new TransformControls(this.camera, this.renderer.domElement)
    this.transformControls.setSpace('world')
    this.transformControls.setSize(0.9)
    this.transformControls.showE = false
    this.transformControls.showXYZE = false
    this.transformControls.addEventListener('dragging-changed', (event) => {
      this.controls.enabled = !Boolean(event.value)
    })
    this.transformControls.addEventListener('mouseDown', () => this.onGizmoStart?.())
    this.transformControls.addEventListener('mouseUp', () => this.onGizmoEnd?.())
    this.transformControls.addEventListener('objectChange', () => this.onGizmoChange?.())
    this.scene.add(this.transformControls.getHelper())
    this.transformControls.getHelper().visible = false
    this.applyGizmoSnap()

    const canvas = this.renderer.domElement
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointercancel', this.handlePointerCancel)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    canvas.addEventListener('pointerleave', this.handlePointerLeave)
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
    this.resize()

    this.renderer.setAnimationLoop(() => this.render())
  }

  load(parsed: ParsedGeometry): void {
    this.clearModel()

    const material = new MeshStandardMaterial({
      color: 0xb8bec9,
      roughness: 0.82,
      metalness: 0.02,
      side: DoubleSide,
    })
    this.material = material

    this.centerOffset.set(
      parsed.bounds.center.x,
      parsed.bounds.center.y,
      parsed.bounds.center.z,
    )
    this.offsetMatrix.makeTranslation(
      -this.centerOffset.x,
      -this.centerOffset.y,
      -this.centerOffset.z,
    )

    const geometry = this.createGeometry(parsed)
    const mesh = new Mesh(geometry, material)
    mesh.position.copy(this.centerOffset).negate()

    this.modelRoot.position.set(0, 0, 0)
    this.modelRoot.quaternion.identity()
    this.modelRoot.add(mesh)

    this.originalMesh = mesh
    this.simplifiedMesh = null
    this.mesh = mesh
    this.positions = parsed.positions
    this.geometryBounds = geometry.boundingBox!.clone()
    this.originalPositions = parsed.positions
    this.originalGeometryBounds = this.geometryBounds.clone()
    this.sourceBounds = parsed.bounds

    this.scene.updateMatrixWorld(true)
    this.environment.rebuild(parsed.bounds)
    this.markers.setPoints([], [])
    this.markers.setPreview([])
    this.markers.setHover(null)
    this.fitView()
  }

  /** Replace the displayed mesh with a simplified version; pose is preserved. */
  showSimplified(parsed: ParsedGeometry): void {
    if (!this.material || !this.originalMesh) return

    if (this.simplifiedMesh) {
      this.modelRoot.remove(this.simplifiedMesh)
      this.simplifiedMesh.geometry.dispose()
      this.simplifiedMesh = null
    }

    const geometry = this.createGeometry(parsed)
    const mesh = new Mesh(geometry, this.material)
    mesh.position.copy(this.centerOffset).negate()
    this.modelRoot.add(mesh)

    this.originalMesh.visible = false
    this.simplifiedMesh = mesh
    this.mesh = mesh
    this.positions = parsed.positions
    this.geometryBounds = geometry.boundingBox!.clone()

    this.scene.updateMatrixWorld(true)
    this.markers.setPoints([], [])
    this.markers.setPreview([])
    this.markers.setHover(null)
  }

  /** Restore the full-resolution mesh; pose is preserved. */
  showOriginal(): void {
    if (!this.originalMesh) return

    if (this.simplifiedMesh) {
      this.modelRoot.remove(this.simplifiedMesh)
      this.simplifiedMesh.geometry.dispose()
      this.simplifiedMesh = null
    }

    this.originalMesh.visible = true
    this.mesh = this.originalMesh
    this.positions = this.originalPositions
    this.geometryBounds = this.originalGeometryBounds

    this.scene.updateMatrixWorld(true)
    this.markers.setPoints([], [])
    this.markers.setPreview([])
    this.markers.setHover(null)
  }

  getActivePositions(): Float32Array | null {
    return this.positions
  }

  getOriginalPositions(): Float32Array | null {
    return this.originalPositions
  }

  getActiveTriangleCount(): number {
    return this.positions ? Math.floor(this.positions.length / 9) : 0
  }

  isSimplified(): boolean {
    return this.simplifiedMesh !== null
  }

  private createGeometry(parsed: ParsedGeometry): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(parsed.positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(parsed.normals, 3))
    geometry.boundingBox = new Box3(
      new Vector3(parsed.bounds.min.x, parsed.bounds.min.y, parsed.bounds.min.z),
      new Vector3(parsed.bounds.max.x, parsed.bounds.max.y, parsed.bounds.max.z),
    )
    geometry.boundingSphere = new Sphere(
      geometry.boundingBox.getCenter(new Vector3()),
      geometry.boundingBox.getSize(new Vector3()).length() / 2,
    )

    if (parsed.bvh) {
      try {
        // The BVH build also produced a reordered triangle index; the geometry
        // must use it or the tree's leaf references point at the wrong triangles.
        geometry.boundsTree = MeshBVH.deserialize(parsed.bvh, geometry)
      } catch (error) {
        console.error('Scan Align: could not restore the picking index.', error)
      }
    }

    return geometry
  }

  fitView(): void {
    if (!this.geometryBounds) return

    const box = this.geometryBounds.clone().applyMatrix4(this.getExportMatrix())
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const radius = Math.max(size.length() / 2, 1e-4)
    const aspect = this.currentAspect()
    const camera = this.camera

    if (camera instanceof PerspectiveCamera) {
      const vFov = MathUtils.degToRad(camera.fov)
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
      const fitFov = Math.min(vFov, hFov)
      const distance = (radius / Math.sin(fitFov / 2)) * 1.12

      camera.position.copy(center).addScaledVector(CAMERA_DIRECTION, distance)
      camera.near = Math.max(radius / 8000, 0.001)
      camera.far = Math.max(distance * 20 + radius * 40, camera.near * 100)
      camera.updateProjectionMatrix()
      this.controls.minDistance = Math.max(radius * 0.01, 0.001)
      this.controls.maxDistance = Math.max(distance * 12, radius * 40)
    } else {
      const halfHeight = (radius / Math.min(1, aspect)) * 1.12
      const distance = Math.max(radius * 3, 1)

      camera.left = -halfHeight * aspect
      camera.right = halfHeight * aspect
      camera.top = halfHeight
      camera.bottom = -halfHeight
      camera.zoom = 1
      camera.position.copy(center).addScaledVector(CAMERA_DIRECTION, distance)
      camera.near = Math.max(radius / 8000, 0.001)
      camera.far = Math.max(distance + radius * 40, camera.near * 100)
      camera.updateProjectionMatrix()
      this.controls.minZoom = 0.01
      this.controls.maxZoom = 1000
      this.controls.minDistance = Math.max(radius * 0.01, 0.001)
      this.controls.maxDistance = Math.max(distance * 12, radius * 40)
    }

    this.controls.target.copy(center)
    this.controls.update()
  }

  getProjection(): ProjectionMode {
    return this.projection
  }

  setProjection(mode: ProjectionMode): void {
    if (mode === this.projection) return

    const target = this.controls.target.clone()
    const offset = this.camera.position.clone().sub(target)
    let distance = offset.length()
    if (distance < 1e-8) {
      offset.copy(CAMERA_DIRECTION)
      distance = Math.max(this.geometryBounds?.getSize(new Vector3()).length() ?? 1, 1)
    }
    const direction = offset.normalize()
    const aspect = this.currentAspect()

    if (mode === 'orthographic') {
      const height =
        this.camera instanceof PerspectiveCamera
          ? 2 * distance * Math.tan(MathUtils.degToRad(this.camera.fov) / 2)
          : (this.camera.top - this.camera.bottom) / this.camera.zoom
      const camera = this.orthographicCamera

      camera.up.set(0, 0, 1)
      camera.zoom = 1
      camera.top = height / 2
      camera.bottom = -height / 2
      camera.left = -(height * aspect) / 2
      camera.right = (height * aspect) / 2
      camera.position.copy(target).addScaledVector(direction, distance)
      camera.near = Math.max(height / 100000, 0.001)
      camera.far = Math.max(distance * 10 + height * 10, 100)
      camera.updateProjectionMatrix()
      this.camera = camera
      this.controls.minZoom = 0.01
      this.controls.maxZoom = 1000
    } else {
      const height = (this.orthographicCamera.top - this.orthographicCamera.bottom) /
        this.orthographicCamera.zoom
      const camera = this.perspectiveCamera
      const perspectiveDistance =
        (height / 2) / Math.tan(MathUtils.degToRad(camera.fov) / 2)

      camera.up.set(0, 0, 1)
      camera.aspect = aspect
      camera.zoom = 1
      camera.position.copy(target).addScaledVector(direction, perspectiveDistance)
      camera.near = Math.max(height / 100000, 0.001)
      camera.far = Math.max(perspectiveDistance * 10 + height * 10, 100)
      camera.updateProjectionMatrix()
      this.camera = camera
      distance = perspectiveDistance
      this.controls.minDistance = Math.max(distance * 0.01, 0.001)
      this.controls.maxDistance = Math.max(distance * 100, 1000)
    }

    this.projection = mode
    this.controls.object = this.camera
    this.controls.target.copy(target)
    this.controls.update()
    this.transformControls.camera = this.camera
  }

  /** Rotation applied in world space about the model pivot. */
  applyWorldRotation(quaternion: Quaternion): void {
    this.modelRoot.quaternion.premultiply(quaternion).normalize()
    this.scene.updateMatrixWorld(true)
  }

  applyAlignment(rotation: Matrix4, translation: Vector3 | null): void {
    const quaternion = new Quaternion().setFromRotationMatrix(rotation)
    this.modelRoot.quaternion.premultiply(quaternion).normalize()
    if (translation) {
      this.modelRoot.position.add(translation)
    }
    this.scene.updateMatrixWorld(true)
  }

  flip180(): void {
    const quaternion = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI)
    this.applyWorldRotation(quaternion)
  }

  /** Translate so the selected world AABB center components are at the origin. */
  centerBounds(axes: AxisSelection = { x: true, y: true, z: true }): void {
    const bounds = this.measureBounds()
    if (!bounds) return
    const offset = new Vector3(
      axes.x ? bounds.center.x : 0,
      axes.y ? bounds.center.y : 0,
      axes.z ? bounds.center.z : 0,
    )
    this.modelRoot.position.sub(offset)
    this.scene.updateMatrixWorld(true)
  }

  measureBounds(): Bounds3 | null {
    if (!this.positions) return null
    return transformedBounds(this.positions, this.getExportMatrix())
  }

  /** Fast approximate AABB center from the local bounds (no vertex loop). */
  getWorldCenter(): Vec3 {
    if (!this.geometryBounds) return { x: 0, y: 0, z: 0 }
    const center = this.geometryBounds
      .clone()
      .applyMatrix4(this.getExportMatrix())
      .getCenter(new Vector3())
    return { x: center.x, y: center.y, z: center.z }
  }

  getPivotPosition(): Vec3 {
    return {
      x: this.modelRoot.position.x,
      y: this.modelRoot.position.y,
      z: this.modelRoot.position.z,
    }
  }

  setPivotPosition(position: Vec3): void {
    this.modelRoot.position.set(position.x, position.y, position.z)
    this.scene.updateMatrixWorld(true)
  }

  getOrientationDegrees(): Vec3 {
    const euler = new Euler().setFromQuaternion(this.modelRoot.quaternion, 'XYZ')
    return {
      x: MathUtils.radToDeg(euler.x),
      y: MathUtils.radToDeg(euler.y),
      z: MathUtils.radToDeg(euler.z),
    }
  }

  setOrientationDegrees(degrees: Vec3): void {
    this.modelRoot.quaternion.setFromEuler(
      new Euler(
        MathUtils.degToRad(degrees.x),
        MathUtils.degToRad(degrees.y),
        MathUtils.degToRad(degrees.z),
        'XYZ',
      ),
    )
    this.scene.updateMatrixWorld(true)
  }

  resetOrientation(): void {
    this.modelRoot.quaternion.identity()
    this.scene.updateMatrixWorld(true)
  }

  resetPivot(): void {
    this.modelRoot.position.set(0, 0, 0)
    this.scene.updateMatrixWorld(true)
  }

  getPose(): PoseSnapshot {
    const p = this.modelRoot.position
    const q = this.modelRoot.quaternion
    return {
      position: { x: p.x, y: p.y, z: p.z },
      quaternion: { x: q.x, y: q.y, z: q.z, w: q.w },
    }
  }

  setPose(pose: PoseSnapshot): void {
    this.modelRoot.position.set(pose.position.x, pose.position.y, pose.position.z)
    this.modelRoot.quaternion
      .set(pose.quaternion.x, pose.quaternion.y, pose.quaternion.z, pose.quaternion.w)
      .normalize()
    this.scene.updateMatrixWorld(true)
  }

  getExportMatrix(): Matrix4 {
    this.modelRoot.updateMatrix()
    return new Matrix4().multiplyMatrices(this.modelRoot.matrix, this.offsetMatrix)
  }

  getTransformElements(): number[] {
    return this.getExportMatrix().toArray()
  }

  getSourceBounds(): Bounds3 | null {
    return this.sourceBounds
  }

  setGizmoMode(mode: GizmoMode | null): void {
    const helper = this.transformControls.getHelper()
    if (!mode || !this.mesh) {
      this.transformControls.detach()
      helper.visible = false
      return
    }
    this.transformControls.setMode(mode)
    this.transformControls.attach(this.modelRoot)
    helper.visible = true
    this.applyGizmoSnap()
  }

  setSnap(rotate: boolean, translate: boolean): void {
    this.snapRotate = rotate
    this.snapTranslate = translate
    this.applyGizmoSnap()
  }

  setPickEnabled(enabled: boolean): void {
    this.pickEnabled = enabled
    if (!enabled) {
      this.markers.setHover(null)
      this.emitHover(null)
    }
  }

  setPoints(points: Vec3[], colors: string[]): void {
    this.markers.setPoints(points, colors)
  }

  setPreview(points: Vec3[]): void {
    this.markers.setPreview(points)
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null)
    this.controls.dispose()
    this.resizeObserver.disconnect()

    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.handlePointerDown)
    canvas.removeEventListener('pointerup', this.handlePointerUp)
    canvas.removeEventListener('pointercancel', this.handlePointerCancel)
    canvas.removeEventListener('pointermove', this.handlePointerMove)
    canvas.removeEventListener('pointerleave', this.handlePointerLeave)
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)

    this.clearModel()
    this.markers.dispose()
    this.environment.dispose()
    this.scene.remove(this.transformControls.getHelper())
    this.transformControls.dispose()
    this.renderer.dispose()
    canvas.remove()
  }

  private applyGizmoSnap(): void {
    // Holding Shift inverts the snap toggle: easy to turn off for a fine move,
    // or turn on when the toggle is off.
    const snapped = this.shiftHeld ? !this.snapRotate : this.snapRotate
    const snappedTranslate = this.shiftHeld ? !this.snapTranslate : this.snapTranslate
    this.transformControls.setRotationSnap(
      snapped ? MathUtils.degToRad(ROTATION_SNAP_DEGREES) : null,
    )
    this.transformControls.setTranslationSnap(snappedTranslate ? TRANSLATION_SNAP : null)
  }

  private clearModel(): void {
    this.transformControls.detach()
    this.transformControls.getHelper().visible = false

    if (this.originalMesh) {
      this.modelRoot.remove(this.originalMesh)
      this.originalMesh.geometry.dispose()
    }
    if (this.simplifiedMesh) {
      this.modelRoot.remove(this.simplifiedMesh)
      this.simplifiedMesh.geometry.dispose()
    }
    this.material?.dispose()

    this.mesh = null
    this.material = null
    this.originalMesh = null
    this.simplifiedMesh = null
    this.positions = null
    this.originalPositions = null
    this.geometryBounds = null
    this.originalGeometryBounds = null
    this.sourceBounds = null
    this.centerOffset.set(0, 0, 0)
    this.offsetMatrix.identity()
    this.modelRoot.position.set(0, 0, 0)
    this.modelRoot.quaternion.identity()
    this.markers.setPoints([], [])
    this.markers.setPreview([])
    this.markers.setHover(null)
  }

  private render(): void {
    this.controls.update()
    this.headlight.position.copy(this.camera.position)
    this.headlightTarget.position.copy(this.controls.target)

    this.processHover()

    const height = this.renderer.domElement.clientHeight
    const fov = this.camera instanceof PerspectiveCamera ? this.camera.fov : 45
    this.markers.update(this.camera, height, fov)
    this.environment.update(this.camera, height, fov)
    this.renderer.render(this.scene, this.camera)
  }

  private resize(): void {
    const width = this.host.clientWidth
    const height = this.host.clientHeight
    if (width <= 0 || height <= 0) return
    this.renderer.setSize(width, height, false)

    const aspect = width / height
    this.perspectiveCamera.aspect = aspect
    this.perspectiveCamera.updateProjectionMatrix()

    const halfHeight = (this.orthographicCamera.top - this.orthographicCamera.bottom) / 2
    this.orthographicCamera.left = -halfHeight * aspect
    this.orthographicCamera.right = halfHeight * aspect
    this.orthographicCamera.updateProjectionMatrix()
  }

  private currentAspect(): number {
    const width = this.renderer.domElement.clientWidth
    const height = this.renderer.domElement.clientHeight
    return Math.max(width / Math.max(height, 1), 0.1)
  }

  private processHover(): void {
    if (!this.hoverDirty) return
    this.hoverDirty = false

    if (!this.pickEnabled || !this.mesh || !this.hoverScreen || this.pointerDown) {
      this.markers.setHover(null)
      this.emitHover(null)
      return
    }

    const point = this.raycastAt(this.hoverScreen.x, this.hoverScreen.y)
    this.markers.setHover(point)
    this.emitHover(point)
  }

  private raycastAt(clientX: number, clientY: number): Vec3 | null {
    if (!this.mesh) return null
    const canvas = this.renderer.domElement
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null

    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.raycaster.firstHitOnly = true

    const hits = this.raycaster.intersectObject(this.mesh, false)
    if (hits.length === 0) return null
    const point = hits[0].point
    return { x: point.x, y: point.y, z: point.z }
  }

  private emitHover(point: Vec3 | null): void {
    if (samePoint(this.lastHover, point)) return
    this.lastHover = point
    this.onHover?.(point)
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button === 0) {
      this.pointerDown = { x: event.clientX, y: event.clientY, time: performance.now() }
      this.controls.mouseButtons.LEFT = event.shiftKey ? MOUSE.PAN : MOUSE.ROTATE
    }
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const down = this.pointerDown
    this.pointerDown = null
    if (!down || event.button !== 0) return
    if (!this.pickEnabled || !this.mesh) return

    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y)
    const elapsed = performance.now() - down.time
    if (moved > 5 || elapsed > 700) return

    const point = this.raycastAt(event.clientX, event.clientY)
    if (point) this.onPick?.(point)
  }

  private readonly handlePointerCancel = (): void => {
    this.pointerDown = null
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.pickEnabled) return
    this.hoverScreen = { x: event.clientX, y: event.clientY }
    this.hoverDirty = true
  }

  private readonly handlePointerLeave = (): void => {
    this.hoverScreen = null
    this.hoverDirty = true
    this.markers.setHover(null)
    this.emitHover(null)
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Shift' && !this.shiftHeld) {
      this.shiftHeld = true
      this.applyGizmoSnap()
    }
  }

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.key === 'Shift' && this.shiftHeld) {
      this.shiftHeld = false
      this.applyGizmoSnap()
    }
  }
}

function samePoint(a: Vec3 | null, b: Vec3 | null): boolean {
  if (!a || !b) return a === b
  return Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6
}
