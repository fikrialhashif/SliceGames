import * as THREE from 'three'
import { applyStyle, styleCycles } from '../fx/applyStyle'
import { holeTint } from '../fx/palette'
import { EnergyBlade } from '../hand/energyBlade'
import { HandModel } from '../hand/handModel'
import { handPose } from '../hand/poses'
import { loadRiggedHand } from '../hand/riggedHand'
import type { Style } from '../style'

const POSE = handPose(['ext', 'ext', 'curl', 'curl'])

/** Small live scene for the Gaya menu: the hand with its energy blade, and a little Vacío orb. */
export class StylePreview {
  readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.01, 20)
  private readonly hand = new HandModel()
  private readonly blade = new EnergyBlade()
  private readonly orb = new THREE.Group()
  private style: Style
  private raf = 0
  private last = 0
  private readonly at = new THREE.Vector3()
  private readonly tmp = new THREE.Vector3()

  constructor(style: Style) {
    this.style = style
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'tt-style-canvas'
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3048, 1.5))
    const key = new THREE.DirectionalLight(0xfff1d6, 1.8)
    key.position.set(1, 2, 2)
    this.scene.add(key, this.hand.group, this.blade.group)
    // The Vacío: a black core in a glow ring of the hole colour.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.035, 0.075, 48),
      holeTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xa64dff, transparent: true, opacity: 0.9, side: THREE.DoubleSide })),
    )
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.075, 0.11, 48),
      holeTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0x5a1fa8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })),
    )
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.036, 40), new THREE.MeshBasicMaterial({ color: 0x000000 }))
    core.position.z = 0.001
    this.orb.add(halo, ring, core)
    this.orb.position.set(-0.24, 0.02, -0.55)
    this.scene.add(this.orb)
    this.camera.position.set(0, 0, 0)
    loadRiggedHand(`${import.meta.env.BASE_URL}models/hand/`)
      .then((m) => {
        this.hand.useRigged(m.skin, { wristHalfWidth: m.meta.wristHalfWidth, wristHalfDepth: m.meta.wristHalfDepth, map: m.map, normalMap: m.normalMap })
        applyStyle(this.style, this.hand)
      })
      .catch(() => {
        /* the procedural hand stays */
      })
    applyStyle(style, this.hand)
    this.loop = this.loop.bind(this)
  }

  /** Start drawing (the canvas must be in the page). Made once and reused: its colours stay tracked. */
  start(): void {
    if (!this.raf) this.raf = requestAnimationFrame(this.loop)
  }

  stop(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.last = 0
  }

  setStyle(style: Style): void {
    this.style = style
    applyStyle(style, this.hand, performance.now() / 1000)
  }

  private loop(now: number): void {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000)
    this.last = now
    const t = now / 1000
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (w === 0 || h === 0) return
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false)
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }
    if (styleCycles(this.style)) applyStyle(this.style, null, t)
    const sway = Math.sin(t * 1.3) * 0.04
    this.hand.update(POSE, { x: 0.12 + sway, y: 0.8 + Math.sin(t * 0.9) * 0.03 }, this.camera, true)
    this.hand.joint(8).getWorldPosition(this.at)
    this.at.lerp(this.hand.joint(12).getWorldPosition(this.tmp), 0.5)
    this.blade.update({ angle: 0.9 + Math.sin(t * 1.1) * 0.25, intensity: 1, length: 0.36 }, this.at, this.camera, dt)
    this.orb.rotation.z = t * 0.6
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    this.stop()
    this.renderer.dispose()
    this.canvas.remove()
  }
}
