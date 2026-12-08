import * as THREE from 'three'
import { holeTint } from '../fx/palette'
import { CORE_RADIUS, PULL_RADIUS } from './blackhole'

/** Seconds the hole takes to open, to cave in on collapse, and for the blast to fade. */
export const GROW_S = 0.9
export const IMPLODE_S = 0.35
export const BLAST_S = 1.1

const DISK_INNER = CORE_RADIUS * 1.25
const DISK_OUTER = CORE_RADIUS * 4.6
const HALO_SIZE = CORE_RADIUS * 2.2
const AURA_R = PULL_RADIUS * 0.62
const STREAKS = 260
/** Disk tilt away from horizontal (rad), so it reads as an ellipse from the street. */
const DISK_TILT = 0.45
const LIGHT_MAX = 140

const BILLBOARD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/** Photon ring hugging the core, a lensed band of disk light arching around it, and a violet glow. */
const HALO_FS = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uCore;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float c = uCore;
  float ring = exp(-pow((r - c * 1.03) / (c * 0.03), 2.0));
  float band = smoothstep(c * 1.0, c * 1.1, r) * (1.0 - smoothstep(c * 1.2, c * 1.65, r));
  float swirl = 0.55 + 0.45 * sin(a * 7.0 - uTime * 3.2 + r * 20.0);
  float arc = band * swirl * (0.35 + 0.65 * abs(sin(a)));
  float glow = step(c, r) * exp(-(r - c) / (c * 0.45)) * 0.75;
  float edge = 1.0 - smoothstep(0.85, 1.0, r);
  vec3 col = vec3(0.55, 0.18, 1.0) * glow + vec3(0.9, 0.55, 1.0) * arc * 1.3 + vec3(1.0, 0.92, 1.0) * ring * 1.6;
  gl_FragColor = vec4(col * uOpacity * edge, 1.0);
}`

const DISK_VS = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/** Accretion disk: white-hot inner edge to deep violet, spiral streaks winding in, one side brighter. */
const DISK_FS = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uInner;
uniform float uOuter;
varying vec2 vP;
void main() {
  float L = length(vP);
  float t = clamp((L - uInner) / (uOuter - uInner), 0.0, 1.0);
  float a = atan(vP.y, vP.x);
  float lr = log(L);
  float streak = pow(0.5 + 0.5 * sin(a * 3.0 + lr * 8.0 - uTime * 2.6 / (0.35 + t)), 3.0);
  float fine = 0.5 + 0.5 * sin(a * 23.0 + lr * 33.0 - uTime * 6.0);
  vec3 hot = vec3(1.0, 0.88, 1.0);
  vec3 mid = vec3(0.78, 0.26, 1.0);
  vec3 cool = vec3(0.22, 0.04, 0.48);
  vec3 col = mix(mid, hot, (1.0 - t) * (1.0 - t));
  col = mix(cool, col, smoothstep(1.0, 0.25, t));
  float doppler = 0.6 + 0.4 * sin(a);
  float i = (0.3 + 0.7 * streak * (0.6 + 0.4 * fine)) * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.5, t) * doppler;
  gl_FragColor = vec4(col * i * uOpacity * 2.6, 1.0);
}`

/** Huge dim haze around the hole with spiral arms sweeping inward: darkens and tints the city. */
const AURA_FS = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float arms = 0.5 + 0.5 * sin(a * 2.0 + log(r + 0.02) * 6.0 + uTime * 1.6);
  float fall = smoothstep(1.0, 0.1, r);
  float alpha = fall * fall * (0.38 + 0.4 * arms) * uOpacity;
  vec3 col = mix(vec3(0.04, 0.0, 0.1), vec3(0.36, 0.08, 0.62), arms * fall);
  gl_FragColor = vec4(col, alpha * 0.85);
}`

/** Soft round glow (blast flash). */
const FLASH_FS = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float g = exp(-dot(p, p) * 5.0);
  gl_FragColor = vec4(mix(vec3(0.6, 0.25, 1.0), vec3(1.0, 0.95, 1.0), g) * g * uOpacity, 1.0);
}`

const SHELL_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

/** Expanding blast shell: bright violet rim, see-through middle. */
const SHELL_FS = /* glsl */ `
uniform float uOpacity;
varying vec3 vN;
varying vec3 vV;
void main() {
  float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
  gl_FragColor = vec4(mix(vec3(0.45, 0.12, 1.0), vec3(1.0, 0.85, 1.0), f) * f * uOpacity * 1.5, 1.0);
}`

/** Dark rocks in the disk, lit faintly from within in the hole's colour. */
function rockMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x2e2636, roughness: 0.95, flatShading: true, emissive: 0x2a0a48, emissiveIntensity: 0.6 })
  holeTint.track(m.emissive)
  return m
}

type Uniforms = { uTime: { value: number }; uOpacity: { value: number } } & Record<string, { value: number }>

function shader(vs: string, fs: string, extra: Record<string, number>, additive: boolean, depthTest = true): THREE.ShaderMaterial {
  const uniforms: Uniforms = { uTime: { value: 0 }, uOpacity: { value: 1 } }
  for (const [k, v] of Object.entries(extra)) uniforms[k] = { value: v }
  // Every hole shader ends recoloured by the chosen Vacío colour.
  const tinted = fs.replace('void main()', 'uniform mat3 uTint;\nvoid main()').replace(/\}\s*$/, '  gl_FragColor.rgb = max(uTint * gl_FragColor.rgb, vec3(0.0));\n}')
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTint: holeTint.uniform },
    vertexShader: vs,
    fragmentShader: tinted,
    transparent: true,
    depthWrite: false,
    depthTest,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
}

/** Where the hole sits on screen (uv 0..1) and its core radius in uv-height units; null when behind the eye. */
export function screenLens(camera: THREE.Camera, at: THREE.Vector3, radius: number): { center: THREE.Vector2; radius: number } | null {
  camera.updateMatrixWorld()
  if (at.clone().applyMatrix4(camera.matrixWorldInverse).z >= -0.1) return null
  const c = at.clone().project(camera)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))
  const e = at.clone().addScaledVector(up, radius).project(camera)
  return { center: new THREE.Vector2((c.x + 1) / 2, (c.y + 1) / 2), radius: Math.abs(e.y - c.y) / 2 }
}

const ARCS = 7
const ARC_SEGS = 8
const ROCKS = 70

const UP = new THREE.Vector3(0, 1, 0)
const RIGHT = new THREE.Vector3(1, 0, 0)
const easeOutBack = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2

type Streak = { r: number; a: number; h: number }
type Rock = { r: number; a: number; h: number; size: number; spin: THREE.Euler; rate: number }
type Arc = { dir: THREE.Vector3; ttl: number; on: boolean }

export type HoleFxState = 'off' | 'grow' | 'live' | 'implode' | 'blast'

/**
 * Looks of the black hole: a pitch-black core with a photon ring and lensed
 * glow, a tilted accretion disk of violet light, a dark spiral aura, streaks
 * of matter spiralling in, a violet point light on the city; a growing
 * seed at its spot while charging; an implosion and a violet blast when it collapses.
 */
export class BlackholeFx {
  readonly group = new THREE.Group()
  readonly core: THREE.Mesh
  readonly seed = new THREE.Group()
  readonly blast = new THREE.Group()
  /** Offerings make the hole heavier (1..2): it swells a little and its blast reaches further. */
  private weight = 1
  readonly light: THREE.PointLight
  state: HoleFxState = 'off'
  private readonly body = new THREE.Group()
  private readonly disk: THREE.Group
  private readonly halo: THREE.Mesh
  private readonly aura: THREE.Mesh
  private readonly seedHalo: THREE.Mesh
  private readonly shell: THREE.Mesh
  private readonly ring: THREE.Mesh
  private readonly flash: THREE.Mesh
  private readonly lines: THREE.LineSegments
  private readonly streaks: Streak[] = []
  /** Crackling violet arcs around the core. */
  readonly arcs: THREE.LineSegments
  /** Rocks and rubble spiralling in. */
  readonly rocks: THREE.InstancedMesh
  private readonly arcList: Arc[] = []
  private readonly rockList: Rock[] = []
  private readonly m4 = new THREE.Matrix4()
  private readonly q4 = new THREE.Quaternion()
  private readonly v4 = new THREE.Vector3()
  private readonly s4 = new THREE.Vector3()
  private readonly mats: THREE.ShaderMaterial[] = []
  private time = 0
  private phaseAge = 0
  private size = 0
  private sizeFrom = 0
  private charge: { at: THREE.Vector3; k: number } | null = null

  constructor(scene: THREE.Scene) {
    const mat = (vs: string, fs: string, extra: Record<string, number>, additive: boolean, depthTest = true) => {
      const m = shader(vs, fs, extra, additive, depthTest)
      this.mats.push(m)
      return m
    }
    const plane = new THREE.PlaneGeometry(2, 2)
    this.core = new THREE.Mesh(new THREE.SphereGeometry(CORE_RADIUS, 40, 24), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }))
    this.core.renderOrder = 30
    this.halo = new THREE.Mesh(plane, mat(BILLBOARD_VS, HALO_FS, { uCore: CORE_RADIUS / HALO_SIZE }, true))
    this.halo.scale.setScalar(HALO_SIZE)
    this.halo.renderOrder = 32
    this.aura = new THREE.Mesh(plane, mat(BILLBOARD_VS, AURA_FS, {}, false))
    this.aura.scale.setScalar(AURA_R)
    this.aura.renderOrder = 29
    // Disk and streaks share the tilted frame.
    this.disk = new THREE.Group()
    this.disk.rotation.x = -Math.PI / 2 + DISK_TILT
    const diskMesh = new THREE.Mesh(new THREE.RingGeometry(DISK_INNER, DISK_OUTER, 160, 1), mat(DISK_VS, DISK_FS, { uInner: DISK_INNER, uOuter: DISK_OUTER }, true))
    diskMesh.renderOrder = 31
    const pos = new Float32Array(STREAKS * 6)
    const col = new Float32Array(STREAKS * 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
    this.lines = new THREE.LineSegments(
      geo,
      holeTint.patch(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })),
    )
    this.lines.frustumCulled = false
    this.lines.renderOrder = 31
    for (let i = 0; i < STREAKS; i++) this.streaks.push(this.newStreak(Math.random()))
    const arcGeo = new THREE.BufferGeometry()
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARCS * ARC_SEGS * 6), 3).setUsage(THREE.DynamicDrawUsage))
    this.arcs = new THREE.LineSegments(
      arcGeo,
      holeTint.trackMaterial(new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 0.9, 2.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })),
    )
    this.arcs.frustumCulled = false
    this.arcs.renderOrder = 33
    for (let i = 0; i < ARCS; i++) this.arcList.push({ dir: new THREE.Vector3(), ttl: 0, on: false })
    this.rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1, 0),
      rockMaterial(),
      ROCKS,
    )
    this.rocks.frustumCulled = false
    for (let i = 0; i < ROCKS; i++) this.rockList.push(this.newRock(Math.random()))
    this.disk.add(diskMesh, this.lines, this.rocks)
    this.body.add(this.arcs)
    this.body.add(this.core, this.halo, this.disk)
    this.group.add(this.aura, this.body)
    this.group.visible = false

    // Seed in the palm while charging.
    const seedCore = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), this.core.material)
    this.seedHalo = new THREE.Mesh(plane, mat(BILLBOARD_VS, HALO_FS, { uCore: 1 / 2.6 }, true))
    this.seedHalo.scale.setScalar(2.6)
    this.seed.add(seedCore, this.seedHalo)
    this.seed.visible = false

    // Blast.
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), mat(SHELL_VS, SHELL_FS, {}, true))
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 128), mat(BILLBOARD_VS, FLASH_FS, {}, true))
    this.ring.rotation.x = -Math.PI / 2
    this.flash = new THREE.Mesh(plane, mat(BILLBOARD_VS, FLASH_FS, {}, true, false))
    this.flash.renderOrder = 33
    this.blast.add(this.shell, this.ring, this.flash)
    this.blast.visible = false

    // Always in the scene (intensity 0 when idle): adding a light later recompiles every lit material.
    this.light = new THREE.PointLight(0xa64dff, 0, 110, 1.6)
    holeTint.track(this.light.color)
    scene.add(this.group, this.seed, this.blast, this.light)
  }

  /** Radius of the black core right now (m). */
  coreSize(): number {
    return CORE_RADIUS * this.body.scale.x * this.group.scale.x
  }

  setWeight(w: number): void {
    this.weight = w
  }

  open(at: THREE.Vector3): void {
    this.group.position.copy(at)
    this.light.position.copy(at)
    this.group.visible = true
    this.blast.visible = false
    this.state = 'grow'
    this.phaseAge = 0
    this.size = 0
    this.body.scale.setScalar(0.001)
    this.weight = 1
    this.group.scale.setScalar(1)
    this.blast.scale.setScalar(1)
  }

  /** Start the collapse: implode, then blast. */
  close(): void {
    if (this.state === 'off' || this.state === 'blast' || this.state === 'implode') return
    this.state = 'implode'
    this.phaseAge = 0
    this.sizeFrom = this.size
  }

  /** Seed while charging, at the spot the hole will open: world position and charge 0..1, or null to hide. */
  setCharge(at: THREE.Vector3 | null, k: number): void {
    this.charge = at ? { at: at.clone(), k } : null
  }

  /** Show everything (true) so shaders compile up front, then hide (false). */
  warmUp(on: boolean): void {
    this.group.visible = this.seed.visible = this.blast.visible = on
    if (on) this.body.scale.setScalar(1)
    else this.state = 'off'
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time += dt
    this.phaseAge += dt
    const q = camera.getWorldQuaternion(new THREE.Quaternion())
    for (const m of this.mats) m.uniforms.uTime.value = this.time

    // Seed.
    this.seed.visible = this.charge !== null
    if (this.charge) {
      this.seed.position.copy(this.charge.at)
      // Out at the hole's spot: from a small dark point to about half the core.
      this.seed.scale.setScalar(CORE_RADIUS * (0.15 + 0.4 * this.charge.k) * (0.92 + 0.08 * Math.sin(this.time * 14)))
      this.seedHalo.quaternion.copy(q)
      ;(this.seedHalo.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.5 + 0.5 * this.charge.k
    }

    if (this.state === 'grow') {
      const x = Math.min(1, this.phaseAge / GROW_S)
      this.size = easeOutBack(x)
      if (x >= 1) {
        this.size = 1
        this.state = 'live'
      }
    } else if (this.state === 'implode') {
      const x = Math.min(1, this.phaseAge / IMPLODE_S)
      this.size = this.sizeFrom * (1 - x * x)
      if (x >= 1) this.startBlast()
    } else if (this.state === 'blast') {
      this.updateBlast(q)
    }

    const shown = this.state === 'grow' || this.state === 'live' || this.state === 'implode'
    this.group.visible = shown
    const s = Math.max(0.001, this.size)
    this.body.scale.setScalar(s)
    // Swell toward the weight's size over about half a second.
    const swell = 1 + 0.25 * (this.weight - 1)
    this.group.scale.setScalar(this.group.scale.x + (swell - this.group.scale.x) * Math.min(1, dt * 6))
    this.light.intensity = shown ? LIGHT_MAX * Math.min(1, this.size) * (0.9 + 0.1 * Math.sin(this.time * 5)) : this.state === 'blast' ? this.light.intensity : 0
    if (!shown) return

    this.halo.quaternion.copy(q)
    this.aura.quaternion.copy(q)
    this.aura.scale.setScalar(AURA_R * (0.6 + 0.4 * Math.min(1, this.size)))
    const spin = this.state === 'implode' ? 3 : 1
    this.disk.rotation.z += dt * 0.6 * spin
    for (const m of this.mats) m.uniforms.uOpacity.value = Math.min(1, this.size * 1.2)
    this.updateStreaks(dt * spin)
    this.updateArcs(dt)
    this.updateRocks(dt * spin)
  }

  private newRock(spread: number): Rock {
    return {
      r: DISK_OUTER + (AURA_R * 0.75 - DISK_OUTER) * spread,
      a: Math.random() * Math.PI * 2,
      h: (Math.random() - 0.5) * 2,
      size: 0.25 + Math.random() ** 2 * 1.1,
      spin: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      rate: 1 + Math.random() * 4,
    }
  }

  /** Rubble spiralling in, shrinking as it nears the core. */
  private updateRocks(dt: number): void {
    this.rockList.forEach((k, i) => {
      const vr = -(2 + 50 / k.r)
      k.r += vr * dt
      k.a += (7 / k.r ** 0.8) * dt
      k.spin.x += k.rate * dt
      k.spin.y += k.rate * 0.7 * dt
      if (k.r < DISK_INNER) Object.assign(k, this.newRock(0.6 + 0.4 * Math.random()))
      const shrink = Math.min(1, (k.r - DISK_INNER) / (CORE_RADIUS * 2))
      this.v4.set(Math.cos(k.a) * k.r, Math.sin(k.a) * k.r, k.h * k.r * 0.18)
      this.s4.setScalar(Math.max(0.001, k.size * shrink))
      this.m4.compose(this.v4, this.q4.setFromEuler(k.spin), this.s4)
      this.rocks.setMatrixAt(i, this.m4)
    })
    this.rocks.instanceMatrix.needsUpdate = true
  }

  /** Jagged violet lightning crawling off the core, each bolt re-struck every few frames. */
  private updateArcs(dt: number): void {
    const pos = this.arcs.geometry.attributes.position as THREE.BufferAttribute
    const P = pos.array as Float32Array
    const side = new THREE.Vector3()
    const up = new THREE.Vector3()
    this.arcList.forEach((arc, i) => {
      arc.ttl -= dt
      if (arc.ttl > 0) return
      arc.ttl = 0.04 + Math.random() * 0.1
      arc.on = Math.random() < 0.65
      arc.dir.randomDirection()
      side.crossVectors(arc.dir, Math.abs(arc.dir.y) < 0.9 ? UP : RIGHT).normalize()
      up.crossVectors(arc.dir, side)
      const len = CORE_RADIUS * (0.8 + Math.random() * 1.8)
      let px = 0
      let py = 0
      let pz = 0
      for (let k = 0; k < ARC_SEGS; k++) {
        const o = (i * ARC_SEGS + k) * 6
        const t0 = k / ARC_SEGS
        const t1 = (k + 1) / ARC_SEGS
        const r1 = CORE_RADIUS * 1.02 + len * t1
        const j = CORE_RADIUS * 0.22 * t1
        const a = (Math.random() - 0.5) * 2 * j
        const b = (Math.random() - 0.5) * 2 * j
        if (k === 0) {
          const r0 = CORE_RADIUS * 1.02 + len * t0
          px = arc.dir.x * r0
          py = arc.dir.y * r0
          pz = arc.dir.z * r0
        }
        const nx = arc.dir.x * r1 + side.x * a + up.x * b
        const ny = arc.dir.y * r1 + side.y * a + up.y * b
        const nz = arc.dir.z * r1 + side.z * a + up.z * b
        if (arc.on) P.set([px, py, pz, nx, ny, nz], o)
        else P.fill(0, o, o + 6)
        px = nx
        py = ny
        pz = nz
      }
    })
    pos.needsUpdate = true
  }

  private startBlast(): void {
    this.state = 'blast'
    this.phaseAge = 0
    this.size = 0
    this.blast.position.copy(this.group.position)
    this.blast.scale.setScalar(this.weight)
    this.blast.visible = true
  }

  private updateBlast(q: THREE.Quaternion): void {
    const x = Math.min(1, this.phaseAge / BLAST_S)
    const ease = 1 - (1 - x) ** 3
    this.shell.scale.setScalar(2 + 60 * ease)
    this.ring.scale.setScalar(3 + 85 * ease)
    this.flash.scale.setScalar(18 + 30 * ease)
    this.flash.quaternion.copy(q)
    const fade = (1 - x) ** 1.5
    ;(this.shell.material as THREE.ShaderMaterial).uniforms.uOpacity.value = fade
    ;(this.ring.material as THREE.ShaderMaterial).uniforms.uOpacity.value = fade * 0.9
    ;(this.flash.material as THREE.ShaderMaterial).uniforms.uOpacity.value = Math.max(0, 1 - x * 3)
    this.light.position.copy(this.blast.position)
    this.light.intensity = LIGHT_MAX * 2.5 * Math.max(0, 1 - x * 1.6)
    if (x >= 1) {
      this.blast.visible = false
      this.state = 'off'
      this.light.intensity = 0
    }
  }

  private newStreak(spread: number): Streak {
    return { r: DISK_OUTER + (AURA_R * 0.9 - DISK_OUTER) * spread, a: Math.random() * Math.PI * 2, h: (Math.random() - 0.5) * 2 }
  }

  /** Matter spiralling in: fast near the core, slower far out; reborn at the rim. */
  private updateStreaks(dt: number): void {
    const pos = this.lines.geometry.attributes.position as THREE.BufferAttribute
    const col = this.lines.geometry.attributes.color as THREE.BufferAttribute
    const P = pos.array as Float32Array
    const C = col.array as Float32Array
    this.streaks.forEach((s, i) => {
      const vr = -(4 + 120 / s.r)
      const w = 14 / s.r ** 0.9
      s.r += vr * dt
      s.a += w * dt
      if (s.r < DISK_INNER * 0.9) Object.assign(s, this.newStreak(0.55 + 0.45 * Math.random()))
      const tail = 0.07
      const r0 = s.r - vr * tail
      const a0 = s.a - w * tail
      const z = s.h * s.r * 0.12
      const o = i * 6
      P[o] = Math.cos(s.a) * s.r
      P[o + 1] = Math.sin(s.a) * s.r
      P[o + 2] = z
      P[o + 3] = Math.cos(a0) * r0
      P[o + 4] = Math.sin(a0) * r0
      P[o + 5] = z * (r0 / s.r)
      const t = Math.min(1, (s.r - DISK_INNER) / (AURA_R * 0.9 - DISK_INNER))
      const b = (1 - t) ** 1.5
      const g = 0.35 + 0.65 * b
      C[o] = (0.5 + 0.5 * b) * g
      C[o + 1] = (0.12 + 0.6 * b) * g
      C[o + 2] = g
      C[o + 3] = C[o + 4] = C[o + 5] = 0
    })
    pos.needsUpdate = true
    col.needsUpdate = true
  }
}
