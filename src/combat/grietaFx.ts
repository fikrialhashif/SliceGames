import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import { GRIETA_SPEED } from './grieta'

/**
 * Grieta Abisal's look (all procedural, no image assets):
 * - the orb: a dark abyss core with swirling glowing cracks, an energy rim and
 *   two crossing rings, held between the hands with threads of energy running
 *   from every fingertip into it;
 * - its flight: a glowing trail and sparks shed behind it;
 * - the beat before the blast: it stops, shrinks and sucks sparks inward;
 * - the blast: a white-hot flash around a black rift, an energy dome, a
 *   shockwave ring racing over the ground, a burst of sparks, and glowing
 *   cracks with a scorch mark left on the ground that fade away.
 * Everything is pooled and built up front, so nothing compiles mid-game.
 */

/** Orb radius (m) held between the hands, at size 0 and 1. */
const HELD_MIN = 0.012
const HELD_MAX = 0.026
/** Orb radius (m) once thrown, at size 0 and 1. */
const FLY_MIN = 0.5
const FLY_MAX = 2.2
/** The pause at the target before it blows (s): sparks rush in. */
export const PULL_S = 0.22
/** How long each blast layer lasts (s). */
const FLASH_S = 0.18
const RIFT_S = 0.28
const DOME_S = 0.6
const SHOCK_S = 0.5
const SCAR_S = 2.6
/** A held orb that goes out shrinks away over this time (s). */
const FADE_S = 0.25

const MAX_FLIGHTS = 3
const MAX_BLASTS = 3
const MAX_SPARKS = 700
const THREADS = 10
const THREAD_SEGS = 7

/** Energy colours (linear, HDR so bloom picks them up), recoloured with the chosen energy colour. */
const ENERGY_BASE = new THREE.Color(1.6, 0.62, 0.12)
/** For built-in materials (recoloured on the CPU); shaders take ENERGY_BASE through uTint. */
const ENERGY = energyTint.track(ENERGY_BASE.clone())
const HOT = new THREE.Color(3.2, 2.7, 2.2)

const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`

const SURFACE_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

/** The abyss core: near-black, an energy rim, and thin glowing cracks that swirl over it. */
const CORE_FS = /* glsl */ `
uniform float uTime; uniform float uPower; uniform float uOpacity; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main() {
  float fres = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
  float a = uTime * 1.7;
  vec3 p = vP;
  p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
  float n = noise3(p * 3.2 + vec3(0.0, uTime * 0.9, 0.0)) * 0.65 + noise3(p * 7.0 - uTime * 1.3) * 0.35;
  float crack = 1.0 - smoothstep(0.0, 0.045, abs(n - 0.55));
  vec3 energy = uTint * uEnergy;
  vec3 col = vec3(0.018, 0.0, 0.04) + energy * (fres * 2.6 + crack * (0.5 + fres) * 1.8) * uPower;
  gl_FragColor = vec4(col, uOpacity);
}`

/** A soft glowing shell, brightest at its edge (halo, dome). */
const RIM_FS = /* glsl */ `
uniform float uOpacity; uniform float uPower; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
  gl_FragColor = vec4(uTint * uEnergy * fres * uOpacity, 1.0);
}`

const FLAT_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** Glowing cracks radiating from the blast over the ground. */
const SCAR_FS = /* glsl */ `
uniform float uOpacity; uniform float uSeed; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float ang = atan(vUv.y, vUv.x);
  float wob = noise3(vec3(vUv * 3.0, uSeed)) * 2.0 + noise3(vec3(r * 6.0, ang, uSeed)) * 0.6;
  float rays = abs(sin(ang * 5.5 + wob + uSeed));
  float ray = 1.0 - smoothstep(0.0, 0.07 + 0.05 * (1.0 - r), rays);
  float rings = 1.0 - smoothstep(0.0, 0.035, abs(fract(r * 3.2 + noise3(vec3(vUv * 4.0, uSeed + 3.0)) * 0.5) - 0.5));
  float c = max(ray * step(0.08, r), rings * 0.35 * step(0.15, r)) * pow(1.0 - r, 1.3);
  float core = smoothstep(0.35, 0.0, r) * 0.6;
  gl_FragColor = vec4(uTint * uEnergy * (c * 2.2 + core) * uOpacity, 1.0);
}`

/** Dark burnt ground under the cracks. */
const SCORCH_FS = /* glsl */ `
uniform float uOpacity; uniform float uSeed;
varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv) + (noise3(vec3(vUv * 5.0, uSeed)) - 0.5) * 0.25;
  float a = smoothstep(1.0, 0.2, r) * uOpacity * 0.6;
  gl_FragColor = vec4(0.03, 0.02, 0.03, a);
}`

const SPARK_VS = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute float aHot;
uniform float uHalfH;
varying float vAlpha; varying float vHot;
void main() {
  vAlpha = aAlpha; vHot = aHot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(1.0, aSize * projectionMatrix[1][1] * uHalfH / max(0.05, -mv.z));
  gl_Position = projectionMatrix * mv;
}`

const SPARK_FS = /* glsl */ `
uniform vec3 uEnergy; uniform vec3 uHot; uniform mat3 uTint;
varying float vAlpha; varying float vHot;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(uTint * uEnergy, uHot, vHot) * a, 1.0);
}`

const tintU = () => energyTint.uniform
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const

function surface(fs: string, extra: Record<string, THREE.IUniform>, opts: THREE.ShaderMaterialParameters = additive): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uPower: { value: 1 }, uEnergy: { value: ENERGY_BASE }, uTint: tintU(), ...extra },
    vertexShader: SURFACE_VS,
    fragmentShader: fs,
    ...opts,
  })
}

function flat(fs: string, opts: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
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

const sphereGeo = new THREE.SphereGeometry(1, 40, 24)
const domeGeo = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2)
const ringGeo = new THREE.TorusGeometry(1, 0.035, 6, 64)
const flatRingGeo = new THREE.RingGeometry(0.9, 1, 96).rotateX(-Math.PI / 2)
const planeGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)

const u = (m: THREE.Material) => (m as THREE.ShaderMaterial).uniforms

/** One orb: abyss core, halo, two crossing rings. */
class Orb {
  readonly group = new THREE.Group()
  private readonly core: THREE.Mesh
  private readonly halo: THREE.Mesh
  private readonly rings: THREE.Mesh[]

  constructor() {
    this.core = new THREE.Mesh(sphereGeo, surface(CORE_FS, { uTime: { value: 0 } }, { transparent: true }))
    this.halo = new THREE.Mesh(sphereGeo, surface(RIM_FS, {}))
    u(this.halo.material as THREE.Material).uPower.value = 1.6
    const ringMat = new THREE.MeshBasicMaterial({ color: ENERGY, ...additive, opacity: 0.9, fog: false })
    this.rings = [0, 1].map(() => new THREE.Mesh(ringGeo, ringMat))
    for (const m of [this.core, this.halo, ...this.rings]) m.frustumCulled = false
    this.group.add(this.core, this.halo, ...this.rings)
    this.group.visible = false
  }

  /** Place it with radius r (m) at time t (s); `power` brightens the cracks and rim. */
  show(at: THREE.Vector3, r: number, t: number, power: number, opacity = 1): void {
    this.group.visible = true
    this.group.position.copy(at)
    this.core.scale.setScalar(r)
    const cu = u(this.core.material as THREE.Material)
    cu.uTime.value = t
    cu.uPower.value = power
    cu.uOpacity.value = opacity
    this.halo.scale.setScalar(r * (1.5 + 0.1 * Math.sin(t * 9)))
    u(this.halo.material as THREE.Material).uOpacity.value = 0.55 * power * opacity
    const [a, b] = this.rings
    a.scale.setScalar(r * 1.35)
    b.scale.setScalar(r * 1.5)
    a.rotation.set(1.1 + t * 2.1, t * 1.3, 0)
    b.rotation.set(-0.6, t * -2.6, 0.9 + t * 1.7)
    ;(a.material as THREE.MeshBasicMaterial).opacity = 0.8 * opacity
  }

  hide(): void {
    this.group.visible = false
  }
}

/** Additive spark particles (trails, bursts, the inward rush), updated on the CPU. */
class Sparks {
  readonly points: THREE.Points
  private readonly pos = new Float32Array(MAX_SPARKS * 3)
  private readonly vel = new Float32Array(MAX_SPARKS * 3)
  private readonly size = new Float32Array(MAX_SPARKS)
  private readonly alpha = new Float32Array(MAX_SPARKS)
  private readonly hot = new Float32Array(MAX_SPARKS)
  private readonly age = new Float32Array(MAX_SPARKS)
  private readonly life = new Float32Array(MAX_SPARKS)
  private readonly base = new Float32Array(MAX_SPARKS)
  private readonly drag = new Float32Array(MAX_SPARKS)
  private readonly grav = new Float32Array(MAX_SPARKS)
  private next = 0
  readonly halfH = { value: 360 }

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aHot', new THREE.BufferAttribute(this.hot, 1).setUsage(THREE.DynamicDrawUsage))
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uEnergy: { value: ENERGY_BASE }, uHot: { value: HOT }, uTint: tintU(), uHalfH: this.halfH },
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
    this.next = (this.next + 1) % MAX_SPARKS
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
    for (let i = 0; i < MAX_SPARKS; i++) {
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

type Flight = { orb: Orb; from: THREE.Vector3; to: THREE.Vector3; size: number; age: number; time: number; pull: number; busy: boolean }

class BlastSlot {
  readonly group = new THREE.Group()
  readonly flash = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: HOT, ...additive, fog: false }))
  readonly rift = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0x050008, transparent: true, fog: false }))
  readonly dome = new THREE.Mesh(domeGeo, surface(RIM_FS, {}, { ...additive, side: THREE.DoubleSide }))
  readonly shock = new THREE.Mesh(flatRingGeo, new THREE.MeshBasicMaterial({ color: ENERGY, ...additive, side: THREE.DoubleSide, fog: false }))
  readonly scar = new THREE.Mesh(planeGeo, flat(SCAR_FS, additive))
  readonly scorch = new THREE.Mesh(planeGeo, flat(SCORCH_FS, { transparent: true, depthWrite: false }))
  at = new THREE.Vector3()
  radius = 1
  age = Infinity

  constructor() {
    u(this.dome.material as THREE.Material).uPower.value = 2.4
    for (const m of [this.flash, this.rift, this.dome, this.shock, this.scar, this.scorch]) {
      m.frustumCulled = false
      this.group.add(m)
    }
    this.scorch.renderOrder = 1
    this.scar.renderOrder = 2
    this.group.visible = false
  }
}

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const randDir = (out: THREE.Vector3) => {
  const z = Math.random() * 2 - 1
  const a = Math.random() * Math.PI * 2
  const s = Math.sqrt(1 - z * z)
  return out.set(s * Math.cos(a), z, s * Math.sin(a))
}

export class GrietaFx {
  private readonly held = new Orb()
  private heldR = 0
  private fading = 0
  private readonly heldAt = new THREE.Vector3()
  private readonly flights: Flight[] = []
  private readonly blasts: BlastSlot[] = []
  private readonly sparks = new Sparks()
  /** Threads of energy from the fingertips into the held orb. */
  private readonly threads: THREE.LineSegments
  private readonly threadPos = new Float32Array(THREADS * THREAD_SEGS * 2 * 3)
  private threadSeed = 0
  private nextJolt = 0
  /** Aim guide: a thin line from the orb to the target, and a ring on the ground as wide as the blast. */
  private readonly line: THREE.Line
  private readonly ring: THREE.Mesh

  constructor(scene: THREE.Scene) {
    scene.add(this.held.group, this.sparks.points)
    for (let i = 0; i < MAX_FLIGHTS; i++) {
      const orb = new Orb()
      scene.add(orb.group)
      this.flights.push({ orb, from: new THREE.Vector3(), to: new THREE.Vector3(), size: 0, age: 0, time: 1, pull: 0, busy: false })
    }
    for (let i = 0; i < MAX_BLASTS; i++) {
      const b = new BlastSlot()
      scene.add(b.group)
      this.blasts.push(b)
    }
    const tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.BufferAttribute(this.threadPos, 3).setUsage(THREE.DynamicDrawUsage))
    this.threads = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: ENERGY, ...additive, opacity: 0.8, fog: false }))
    this.threads.frustumCulled = false
    this.threads.visible = false
    this.line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3).setUsage(THREE.DynamicDrawUsage)),
      new THREE.LineBasicMaterial({ color: ENERGY, ...additive, opacity: 0.55, fog: false }),
    )
    this.line.frustumCulled = false
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: ENERGY, ...additive, opacity: 0.5, side: THREE.DoubleSide, fog: false }),
    )
    this.ring.frustumCulled = false
    this.line.visible = this.ring.visible = false
    scene.add(this.threads, this.line, this.ring)
  }

  /** Screen half-height in pixels, so sparks keep their size in metres. */
  setViewHeight(px: number): void {
    this.sparks.halfH.value = px / 2
  }

  /**
   * The orb between the hands (null: it goes out, shrinking away), size 0..1,
   * and the fingertips its threads run from.
   */
  hold(at: THREE.Vector3 | null, size: number, t: number, tips: readonly THREE.Vector3[] = []): void {
    if (!at || size <= 0) {
      this.threads.visible = false
      if (this.heldR > 0 && this.fading === 0) this.fading = 1e-6
      return
    }
    this.fading = 0
    this.heldAt.copy(at)
    this.heldR = HELD_MIN + (HELD_MAX - HELD_MIN) * size
    this.held.show(at, this.heldR, t, 0.7 + 0.6 * size)
    this.drawThreads(at, size, t, tips)
  }

  /** Jagged threads, re-jolted a few times a second, thicker in number as the orb grows. */
  private drawThreads(at: THREE.Vector3, size: number, t: number, tips: readonly THREE.Vector3[]): void {
    if (tips.length === 0) {
      this.threads.visible = false
      return
    }
    if (t >= this.nextJolt) {
      this.threadSeed = Math.random() * 1000
      this.nextJolt = t + 0.05 + Math.random() * 0.05
    }
    const shown = Math.min(tips.length, THREADS)
    const p = this.threadPos
    let o = 0
    for (let k = 0; k < THREADS; k++) {
      const tip = tips[k % tips.length]
      const on = k < shown && size > 0.02
      for (let s = 0; s < THREAD_SEGS; s++) {
        for (const e of [s, s + 1]) {
          const f = e / THREAD_SEGS
          // From the fingertip to the orb's surface, bowed and jittered sideways in the middle.
          tmp.copy(tip).lerp(at, f)
          tmp2.copy(at).sub(tip)
          const len = tmp2.length()
          tmp2.normalize()
          const surfK = f === 1 ? this.heldR / Math.max(len, 1e-4) : 0
          tmp.addScaledVector(tmp2, -surfK * len)
          const side = Math.sin(f * Math.PI)
          const n1 = Math.sin(this.threadSeed + k * 12.9 + e * 7.3) * 0.5
          const n2 = Math.cos(this.threadSeed * 0.7 + k * 4.1 + e * 3.7) * 0.5
          const amp = len * 0.06 * side * (0.6 + size)
          tmp.x += n1 * amp
          tmp.y += n2 * amp
          tmp.z += (n1 - n2) * amp * 0.5
          if (!on) tmp.copy(at)
          tmp.toArray(p, o)
          o += 3
        }
      }
    }
    this.threads.geometry.attributes.position.needsUpdate = true
    ;(this.threads.material as THREE.LineBasicMaterial).opacity = 0.35 + 0.5 * size
    this.threads.visible = true
  }

  /** Show where the held orb would go (null hides the guide): a line from `from` to `to`, and the blast's reach around `to`. */
  aim(from: THREE.Vector3 | null, to: THREE.Vector3, radius: number, t: number): void {
    if (!from) {
      this.line.visible = this.ring.visible = false
      return
    }
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute
    pos.setXYZ(0, from.x, from.y, from.z)
    pos.setXYZ(1, to.x, to.y, to.z)
    pos.needsUpdate = true
    // On the ground under the target: the blast reaches across, not up.
    this.ring.position.set(to.x, 0.15, to.z)
    this.ring.scale.setScalar(radius)
    ;(this.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.15 * Math.sin(t * 6)
    this.line.visible = this.ring.visible = true
  }

  /** Hurl an orb of `size` from `from` to `to`; a burst of sparks leaves the hands with it. */
  launch(from: THREE.Vector3, to: THREE.Vector3, size: number): void {
    const f = this.flights.find((x) => !x.busy) ?? this.flights[0]
    f.from.copy(from)
    f.to.copy(to)
    f.size = size
    f.age = 0
    f.pull = 0
    f.time = Math.max(0.12, from.distanceTo(to) / GRIETA_SPEED)
    f.busy = true
    this.held.hide()
    this.heldR = 0
    this.fading = 0
    this.threads.visible = false
    this.line.visible = this.ring.visible = false
    const dir = tmp2.copy(to).sub(from).normalize()
    for (let i = 0; i < 24; i++) {
      randDir(tmp).multiplyScalar(1.5).addScaledVector(dir, 4 + Math.random() * 6)
      this.sparks.emit(from, tmp, 0.02 + 0.02 * Math.random(), 0.25 + 0.2 * Math.random(), 0.6, 3)
    }
  }

  /**
   * Advance by dt (s) at time t. Returns the orbs that reached their target this
   * frame (`pulls`: the rush-in begins) and those that blow now (`blasts`).
   */
  update(dt: number, t: number): { pulls: { at: THREE.Vector3; size: number }[]; blasts: { at: THREE.Vector3; size: number }[] } {
    const pulls: { at: THREE.Vector3; size: number }[] = []
    const blasts: { at: THREE.Vector3; size: number }[] = []
    // A held orb going out: shrink and dim away.
    if (this.fading > 0) {
      this.fading += dt
      const k = this.fading / FADE_S
      if (k >= 1) {
        this.held.hide()
        this.heldR = 0
        this.fading = 0
      } else this.held.show(this.heldAt, this.heldR * (1 - k), t, 0.8 * (1 - k), 1 - k)
    }
    for (const f of this.flights) {
      if (!f.busy) continue
      const full = FLY_MIN + (FLY_MAX - FLY_MIN) * f.size
      if (f.pull > 0) {
        // At the target: it shrinks and burns brighter while sparks rush into it.
        f.pull += dt
        const k = Math.min(1, f.pull / PULL_S)
        f.orb.show(f.to, full * (1 - 0.55 * k), t, 1.3 + 1.5 * k)
        const n = Math.round(10 + 20 * f.size)
        for (let i = 0; i < n * dt * 30; i++) {
          randDir(tmp)
          const r = full * (3 + 3 * f.size)
          tmp2.copy(f.to).addScaledVector(tmp, r)
          this.sparks.emit(tmp2, tmp.multiplyScalar((-r / PULL_S) * 0.9), 0.06 + 0.08 * f.size, PULL_S, 0.4)
        }
        if (k >= 1) {
          f.busy = false
          f.orb.hide()
          blasts.push({ at: f.to.clone(), size: f.size })
          this.blast(f.to, f.size)
        }
        continue
      }
      f.age += dt
      const k = Math.min(1, f.age / f.time)
      // Swells as it leaves the hands.
      const r = HELD_MAX + (full - HELD_MAX) * Math.min(1, k * 3)
      const p = tmp.copy(f.from).lerp(f.to, k)
      f.orb.show(p, r, t, 1.1)
      // Trail: glowing motes left behind, and a few hot sparks thrown off.
      const back = tmp2.copy(f.from).sub(f.to).normalize()
      for (let i = 0; i < 3; i++) {
        const q = p.clone().addScaledVector(randDir(new THREE.Vector3()), r * 0.6)
        this.sparks.emit(q, back.clone().multiplyScalar(2 + Math.random() * 3), r * (0.5 + 0.4 * Math.random()), 0.3, 0.2, 2)
      }
      for (let i = 0; i < 2; i++) {
        const v = randDir(new THREE.Vector3()).multiplyScalar(4 + 6 * Math.random()).addScaledVector(back, 6)
        this.sparks.emit(p, v, 0.06 + 0.06 * f.size, 0.4, 0.9, 1.5, 9)
      }
      if (k >= 1) {
        f.pull = 1e-6
        pulls.push({ at: f.to.clone(), size: f.size })
      }
    }
    for (const b of this.blasts) if (b.age < SCAR_S) this.animateBlast(b, dt)
    this.sparks.update(dt)
    return { pulls, blasts }
  }

  /** Start every layer of a blast of `size` at `at`. */
  private blast(at: THREE.Vector3, size: number): void {
    const b = this.blasts.reduce((a, x) => (x.age > a.age ? x : a), this.blasts[0])
    b.at.copy(at)
    b.radius = 6 + 16 * size
    b.age = 0
    b.group.visible = true
    b.scar.visible = b.scorch.visible = true
    u(b.scar.material as THREE.Material).uSeed.value = Math.random() * 50
    u(b.scorch.material as THREE.Material).uSeed.value = Math.random() * 50
    // Sparks: a hot burst outward that arcs down, and slower embers.
    const n = Math.round(90 + 110 * size)
    for (let i = 0; i < n; i++) {
      randDir(tmp)
      tmp.y = Math.abs(tmp.y) * 0.8 + 0.1
      const sp = (10 + 22 * size) * (0.5 + Math.random())
      this.sparks.emit(at, tmp.multiplyScalar(sp), 0.12 + 0.18 * size * Math.random(), 0.6 + 0.6 * Math.random(), 0.8, 1.6, 14)
    }
    for (let i = 0; i < 30; i++) {
      randDir(tmp)
      tmp2.copy(at).addScaledVector(tmp, b.radius * 0.3 * Math.random())
      this.sparks.emit(tmp2, tmp.multiplyScalar(2 + 3 * Math.random()).setY(2 + 3 * Math.random()), 0.3 + 0.4 * size, 1.2 + Math.random(), 0.1, 0.8, -1)
    }
    this.animateBlast(b, 0)
  }

  private animateBlast(b: BlastSlot, dt: number): void {
    b.age += dt
    const R = b.radius
    // Just above the kerbs, so it shows on road and pavement alike.
    const ground = tmp.set(b.at.x, 0.17, b.at.z)
    // White-hot flash.
    const kf = b.age / FLASH_S
    b.flash.visible = kf < 1
    if (b.flash.visible) {
      b.flash.position.copy(b.at)
      b.flash.scale.setScalar(R * (0.12 + 0.3 * Math.sqrt(kf)))
      ;(b.flash.material as THREE.MeshBasicMaterial).opacity = (1 - kf) * (1 - kf)
    }
    // The black rift at the heart, swallowing back in.
    const kr = b.age / RIFT_S
    b.rift.visible = kr < 1
    if (b.rift.visible) {
      b.rift.position.copy(b.at)
      b.rift.scale.setScalar(R * 0.1 * (1 - kr * kr))
      ;(b.rift.material as THREE.MeshBasicMaterial).opacity = 1 - kr
    }
    // Energy dome rising over the blast.
    const kd = b.age / DOME_S
    b.dome.visible = kd < 1
    if (b.dome.visible) {
      b.dome.position.copy(ground)
      const s = R * (0.25 + 0.85 * (1 - (1 - kd) ** 3))
      b.dome.scale.set(s, s * 0.8, s)
      u(b.dome.material as THREE.Material).uOpacity.value = 1.6 * (1 - kd) ** 1.5
    }
    // Shockwave racing over the ground.
    const ks = b.age / SHOCK_S
    b.shock.visible = ks < 1
    if (b.shock.visible) {
      b.shock.position.copy(ground).setY(0.2)
      b.shock.scale.setScalar(R * (0.2 + 1.2 * Math.sqrt(ks)))
      ;(b.shock.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - ks)
    }
    // Glowing cracks and scorch, fading out.
    const kc = b.age / SCAR_S
    b.scar.position.copy(ground)
    b.scorch.position.copy(ground).setY(0.16)
    b.scar.scale.setScalar(R * 0.9 * Math.min(1, b.age / 0.12))
    b.scorch.scale.setScalar(R * 0.75)
    u(b.scar.material as THREE.Material).uOpacity.value = kc < 1 ? (1 - kc) ** 1.4 * 2 : 0
    u(b.scorch.material as THREE.Material).uOpacity.value = kc < 1 ? Math.min(1, b.age * 6) * (1 - kc * kc) : 0
    b.group.visible = kc < 1
  }

  /** Show or hide everything (for compiling every shader up front). */
  warmUp(on: boolean): void {
    this.held.group.visible = on
    this.threads.visible = on
    this.line.visible = this.ring.visible = on
    this.sparks.points.visible = true
    for (const f of this.flights) f.orb.group.visible = on && !f.busy ? true : f.busy
    for (const b of this.blasts) {
      b.group.visible = on
      for (const m of b.group.children) m.visible = on
      if (!on) b.age = Infinity
    }
    if (!on) for (const f of this.flights) if (!f.busy) f.orb.hide()
  }
}
