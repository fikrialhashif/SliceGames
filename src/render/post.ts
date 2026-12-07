import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const BLOOM_STRENGTH = 0.55
const BLOOM_RADIUS = 0.4
/** Only very bright pixels (glowing fingertips, highlights) bloom; the sky stays clean. */
const BLOOM_THRESHOLD = 0.86

/**
 * Gravitational lens around a black hole: the picture is pulled toward the
 * core (stronger close in), with a slight colour split, plus an optional
 * expanding shock ripple. Positions are in uv, radii in uv-height units.
 */
const LensShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 1 },
    uRadius: { value: 0.05 },
    uStrength: { value: 0 },
    uRipple: { value: 0 },
    uRippleAmp: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uCenter;
uniform float uAspect;
uniform float uRadius;
uniform float uStrength;
uniform float uRipple;
uniform float uRippleAmp;
varying vec2 vUv;
void main() {
  vec2 d = vUv - uCenter;
  d.x *= uAspect;
  float r = length(d);
  vec2 dir = r > 1e-5 ? d / r : vec2(0.0);
  float bend = uStrength * uRadius * uRadius / max(r, uRadius * 0.7);
  bend = min(bend, r * 0.92);
  float rip = uRippleAmp * exp(-pow((r - uRipple) / 0.04, 2.0));
  vec2 off = dir * (bend + rip);
  off.x /= uAspect;
  float split = 0.08 * smoothstep(uRadius * 6.0, uRadius, r) * step(0.0001, uStrength) + 0.05 * step(0.0001, uRippleAmp);
  gl_FragColor = vec4(
    texture2D(tDiffuse, vUv - off * (1.0 + split)).r,
    texture2D(tDiffuse, vUv - off).g,
    texture2D(tDiffuse, vUv - off * (1.0 - split)).b,
    1.0
  );
}`,
}

export type LensState = { center: THREE.Vector2; radius: number; strength: number; ripple: number; rippleAmp: number }

/** Renders the scene either plainly or with a soft bloom pass (switchable at runtime). */
export class PostRenderer {
  bloom = true
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.Camera
  private readonly composer: EffectComposer
  private readonly bloomPass: UnrealBloomPass
  private readonly lensPass: ShaderPass
  private lensOn = false

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    // Multisampled target keeps edges as smooth as the plain antialiased render.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.lensPass = new ShaderPass(LensShader)
    this.lensPass.enabled = false
    this.composer.addPass(this.lensPass)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())
  }

  setSize(w: number, h: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
  }

  /** Black-hole lens (null turns it off). While on, the composer is used even without bloom. */
  setLens(l: LensState | null): void {
    this.lensOn = l !== null
    this.lensPass.enabled = this.lensOn
    if (!l) return
    const u = this.lensPass.uniforms
    u.uCenter.value.copy(l.center)
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    u.uAspect.value = size.x / Math.max(1, size.y)
    u.uRadius.value = l.radius
    u.uStrength.value = l.strength
    u.uRipple.value = l.ripple
    u.uRippleAmp.value = l.rippleAmp
  }

  render(dt: number): void {
    this.bloomPass.enabled = this.bloom
    if (this.bloom || this.lensOn) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
  }
}
