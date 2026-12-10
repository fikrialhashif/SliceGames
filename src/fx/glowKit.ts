import * as THREE from 'three'
import { energyTint } from './palette'

/** Shared pieces for glowing energy effects (Grieta Abisal, Lluvia Astral): shaders, materials, a spark pool. */

/** Default energy colour (linear, HDR so bloom picks it up), recoloured with the chosen energy colour through uTint. */
export const ENERGY_BASE = new THREE.Color(1.6, 0.62, 0.12)
export const HOT = new THREE.Color(3.2, 2.7, 2.2)

export const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`

export const SURFACE_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

/** A soft glowing shell, brightest at its edge (halo, dome). */
export const RIM_FS = /* glsl */ `
uniform float uOpacity; uniform float uPower; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
  gl_FragColor = vec4(uTint * uEnergy * fres * uOpacity, 1.0);
}`

export const FLAT_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export const SPARK_VS = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute float aHot;
uniform float uHalfH;
varying float vAlpha; varying float vHot;
void main() {
  vAlpha = aAlpha; vHot = aHot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(1.0, aSize * projectionMatrix[1][1] * uHalfH / max(0.05, -mv.z));
  gl_Position = projectionMatrix * mv;
}`

export const SPARK_FS = /* glsl */ `
uniform vec3 uEnergy; uniform vec3 uHot; uniform mat3 uTint;
varying float vAlpha; varying float vHot;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(uTint * uEnergy, uHot, vHot) * a, 1.0);
}`

export const tintU = () => energyTint.uniform
export const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const

export function surface(fs: string, extra: Record<string, THREE.IUniform>, opts: THREE.ShaderMaterialParameters = additive): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uPower: { value: 1 }, uEnergy: { value: ENERGY_BASE }, uTint: tintU(), ...extra },
    vertexShader: SURFACE_VS,
    fragmentShader: fs,
    ...opts,
  })
}

export function flat(fs: string, opts: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uSeed: { value: 0 }, uEnergy: { value: ENERGY_BASE }, uTint: tintU() },
    vertexShader: FLAT_VS,
    fragmentShader: fs,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    ...opts,
  })
}

export const sphereGeo = new THREE.SphereGeometry(1, 40, 24)

export const u = (m: THREE.Material) => (m as THREE.ShaderMaterial).uniforms

/** Additive spark particles (trails, bursts, the inward rush), updated on the CPU. */
export class Sparks {
  readonly points: THREE.Points
  private readonly pos: Float32Array
  private readonly vel: Float32Array
  private readonly size: Float32Array
  private readonly alpha: Float32Array
  private readonly hot: Float32Array
  private readonly age: Float32Array
  private readonly life: Float32Array
  private readonly base: Float32Array
  private readonly drag: Float32Array
  private readonly grav: Float32Array
  private next = 0
  readonly halfH = { value: 360 }

  private readonly max: number

  /** `max` sparks at once (the oldest is reused); `energy`: base colour, recoloured through uTint. */
  constructor(max: number, energy: THREE.Color = ENERGY_BASE) {
    this.max = max
    this.pos = new Float32Array(max * 3)
    this.vel = new Float32Array(max * 3)
    this.size = new Float32Array(max)
    this.alpha = new Float32Array(max)
    this.hot = new Float32Array(max)
    this.age = new Float32Array(max)
    this.life = new Float32Array(max)
    this.base = new Float32Array(max)
    this.drag = new Float32Array(max)
    this.grav = new Float32Array(max)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aHot', new THREE.BufferAttribute(this.hot, 1).setUsage(THREE.DynamicDrawUsage))
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uEnergy: { value: energy }, uHot: { value: HOT }, uTint: tintU(), uHalfH: this.halfH },
        vertexShader: SPARK_VS,
        fragmentShader: SPARK_FS,
        ...additive,
      }),
    )
    this.points.frustumCulled = false
    this.life.fill(1)
    this.age.fill(1)
  }

  /** One spark at p moving at v (m/s): size (m), life (s), how white-hot (0..1), drag (1/s), gravity (m/s²). */
  emit(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, hot: number, drag = 0, grav = 0): void {
    const i = this.next
    this.next = (this.next + 1) % this.max
    p.toArray(this.pos, i * 3)
    v.toArray(this.vel, i * 3)
    this.base[i] = size
    this.life[i] = life
    this.age[i] = 0
    this.hot[i] = hot
    this.drag[i] = drag
    this.grav[i] = grav
  }

  update(dt: number): void {
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) {
        this.alpha[i] = 0
        continue
      }
      this.age[i] += dt
      const k = Math.min(1, this.age[i] / this.life[i])
      const f = Math.max(0, 1 - this.drag[i] * dt)
      const j = i * 3
      this.vel[j] *= f
      this.vel[j + 1] = this.vel[j + 1] * f - this.grav[i] * dt
      this.vel[j + 2] *= f
      this.pos[j] += this.vel[j] * dt
      this.pos[j + 1] += this.vel[j + 1] * dt
      this.pos[j + 2] += this.vel[j + 2] * dt
      this.alpha[i] = (1 - k) * (1 - k)
      this.size[i] = this.base[i] * (1 - 0.5 * k)
    }
    const a = this.points.geometry.attributes
    a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = a.aHot.needsUpdate = true
  }
}

