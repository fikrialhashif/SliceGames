import * as THREE from 'three'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const BLOOM_STRENGTH = 0.55
const BLOOM_RADIUS = 0.4
/** Only very bright pixels (glowing fingertips, highlights) bloom; the sky stays clean. */
const BLOOM_THRESHOLD = 0.86

/** Filmic tone mapping (ACES) for HDR light: bright skies and neon roll off like a camera. */
export function configureRenderer(renderer: THREE.WebGLRenderer, exposure = 1): void {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = exposure
}

/**
 * Renders the scene plainly or through a composer with ambient occlusion
 * (GTAO: soft contact shadows in corners, under cars and eaves) and a soft
 * bloom; both switchable at runtime.
 */
export class PostRenderer {
  bloom = true
  ao = false
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.Camera
  private readonly composer: EffectComposer
  private readonly bloomPass: UnrealBloomPass
  private readonly aoPass: GTAOPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    // Multisampled target keeps edges as smooth as the plain antialiased render.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.aoPass = new GTAOPass(scene, camera, size.x / 2, size.y / 2)
    this.aoPass.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.1, samples: 12 })
    this.aoPass.blendIntensity = 0.85
    this.aoPass.enabled = false
    this.composer.addPass(this.aoPass)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())
  }

  setSize(w: number, h: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
  }

  render(dt: number): void {
    this.aoPass.enabled = this.ao
    this.bloomPass.enabled = this.bloom
    if (this.bloom || this.ao) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
  }
}
