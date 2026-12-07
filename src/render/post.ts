import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const BLOOM_STRENGTH = 0.55
const BLOOM_RADIUS = 0.4
/** Only very bright pixels (glowing fingertips, highlights) bloom; the sky stays clean. */
const BLOOM_THRESHOLD = 0.86

/** Renders the scene either plainly or with a soft bloom pass (switchable at runtime). */
export class PostRenderer {
  bloom = true
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.Camera
  private readonly composer: EffectComposer
  private readonly bloomPass: UnrealBloomPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    // Multisampled target keeps edges as smooth as the plain antialiased render.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())
  }

  setSize(w: number, h: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
  }

  render(dt: number): void {
    if (this.bloom) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
  }
}

/** Vertical sky gradient (deep blue above → pale haze at the horizon, screen centre). */
export function skyTexture(top: number, horizon: number): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, `#${new THREE.Color(top).getHexString()}`)
  grad.addColorStop(0.5, `#${new THREE.Color(horizon).getHexString()}`)
  grad.addColorStop(1, `#${new THREE.Color(horizon).getHexString()}`)
  g.fillStyle = grad
  g.fillRect(0, 0, 2, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
