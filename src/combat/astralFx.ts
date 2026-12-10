import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import { additive, ENERGY_BASE, flat, HOT, NOISE, RIM_FS, Sparks, sphereGeo, surface, u } from '../fx/glowKit'
import { BIG_FALL_S, FALL_S, fallTime, type Meteor } from './astral'

export { BIG_FALL_S, FALL_S }

/**
 * Lluvia Astral's look (all procedural, no image assets), pooled and built up front:
 * - the summoning: sparks rush into the hands, a pillar of light climbs from them to the big rune;
 * - each meteor: a spinning dark rock with glowing cracks inside a hot halo, a flickering fire tail
 *   wrapped in smoke, sparks shed behind it, and its light growing on the ground (and the city) below;
 * - each impact: a white-hot flash, a shockwave racing over the ground, a column of fire turning to smoke,
 *   embers thrown up, and a glowing crater that cools to a scorch mark;
 * - the finale: the same, three times the size, with a smoke cap over its fire.
 */

/** Start height (m), and how far beyond the landing spot (away from the caster) a meteor starts. */
const SKY_Y = 80
const BACK = 110
const SIDE = 18
/** How much bigger the finale is. */
const BIG = 3.2

const MAX_METEORS = 14
const MAX_BLASTS = 8
const MAX_CRATERS = 14
const MAX_SPARKS = 1600

/** Impact timings (s): flash, shockwave, fire column, smoke, crater (glowing, then scorched, then gone). */
const FLASH_S = 0.32
const SHOCK_S = 0.7
const FIRE_S = 1.5
const SMOKE_S = 3.2
const HEAT_S = 3
const CRATER_S = 10
/** The summoning: sparks gather into the hands for this long, the pillar stands this long (s). */
const GATHER_S = 0.45
const PILLAR_S = 1.05

/** The meteor light on the city (a single point light, always in the scene so no shader recompiles). */
const LIGHT_DIST = 110

/** For built-in materials (recoloured on the CPU); shaders take ENERGY_BASE through uTint. */
const ENERGY = energyTint.track(ENERGY_BASE.clone())

/** The rock: dark basalt lit from above, glowing cracks and a hot rim. */
const ROCK_FS = /* glsl */ `
uniform float uHeat; uniform float uSeed; uniform vec3 uEnergy; uniform vec3 uHot; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  float lit = 0.25 + 0.75 * max(dot(n, normalize(vec3(0.3, 0.8, 0.5))), 0.0);
  float fres = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.0);
  float m = noise3(vP * 2.3 + uSeed) * 0.7 + noise3(vP * 5.1 - uSeed) * 0.3;
  float crack = 1.0 - smoothstep(0.0, 0.07, abs(m - 0.5));
  vec3 energy = uTint * uEnergy;
  vec3 rock = vec3(0.06, 0.045, 0.05) * lit * (0.7 + 0.6 * noise3(vP * 9.0));
  vec3 glow = mix(energy, uHot, 0.45) * crack * 2.6 + energy * fres * 1.6;
  gl_FragColor = vec4(rock + glow * uHeat, 1.0);
}`

/** A flame along a cylinder (uv.y 0 at the hot end): the meteor's tail, an impact's fire column. */
const FIRE_VS = /* glsl */ `
varying vec2 vUv; varying float vFace;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`

const FIRE_FS = /* glsl */ `
uniform float uTime; uniform float uOpacity; uniform float uSeed; uniform float uSpeed; uniform vec3 uEnergy; uniform vec3 uHot; uniform mat3 uTint;
varying vec2 vUv; varying float vFace;
${NOISE}
void main() {
  float a = vUv.x * 6.2831853;
  float along = vUv.y;
  vec3 q = vec3(cos(a) * 1.3, sin(a) * 1.3, along * 5.0 - uTime * uSpeed + uSeed);
  float n = noise3(q * 1.6) * 0.6 + noise3(q * 3.7) * 0.4;
  // Tongues of flame: soft at the silhouette, broken up more the further from the hot end.
  float tongue = smoothstep(0.15 + 0.45 * along, 0.75, n);
  float body = pow(1.0 - along, 1.4) * smoothstep(0.0, 0.04, along + 0.02) * (0.15 + 1.4 * tongue) * pow(vFace, 1.3);
  vec3 col = mix(uHot, uTint * uEnergy, smoothstep(0.0, 0.4, along + 0.15 * n));
  gl_FragColor = vec4(col * body * uOpacity, 1.0);
}`

/** Smoke along a cylinder: dark, billowing, thickest a little way from the hot end. */
const SMOKE_FS = /* glsl */ `
uniform float uTime; uniform float uOpacity; uniform float uSeed; uniform float uSpeed; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec2 vUv; varying float vFace;
${NOISE}
void main() {
  float a = vUv.x * 6.2831853;
  float along = vUv.y;
  vec3 q = vec3(cos(a), sin(a), along * 3.0 - uTime * uSpeed + uSeed);
  float n = noise3(q * 1.4) * 0.65 + noise3(q * 3.1) * 0.35;
  float alpha = smoothstep(0.02, 0.3, along) * (1.0 - along) * smoothstep(0.3, 0.75, n) * vFace * uOpacity;
  vec3 col = mix(uTint * uEnergy * 0.35, vec3(0.05, 0.04, 0.06), smoothstep(0.05, 0.45, along));
  gl_FragColor = vec4(col, alpha * 0.8);
}`

/** A beam of light: bright down its middle, streaks running up it. */
const PILLAR_FS = /* glsl */ `
uniform float uTime; uniform float uOpacity; uniform vec3 uEnergy; uniform vec3 uHot; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main() {
  float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
  float streak = noise3(vec3(vP.x * 3.0, vP.y * 2.5 - uTime * 6.0, vP.z * 3.0));
  vec3 col = mix(uTint * uEnergy, uHot, core * 0.7) * (core * 1.6 + 0.25) * (0.7 + 0.6 * streak);
  gl_FragColor = vec4(col * uOpacity, 1.0);
}`

/** The finale's smoke cap: a billowing dark cloud, lit from below by the fire. */
const CAP_FS = /* glsl */ `
uniform float uTime; uniform float uOpacity; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main() {
  float face = abs(dot(normalize(vN), normalize(vV)));
  float n = noise3(vP * 2.2 + vec3(0.0, -uTime * 0.6, 0.0)) * 0.6 + noise3(vP * 5.0 + uTime * 0.3) * 0.4;
  float a = smoothstep(0.05, 0.6, face) * smoothstep(0.25, 0.7, n) * uOpacity;
  vec3 col = mix(uTint * uEnergy * 0.5, vec3(0.06, 0.045, 0.06), smoothstep(-0.6, 0.2, vP.y));
  gl_FragColor = vec4(col, a);
}`

/** The glowing crater: molten cracks and a hot centre, cooling with uHeat. */
const CRATER_FS = /* glsl */ `
uniform float uOpacity; uniform float uSeed; uniform float uHeat; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float ang = atan(vUv.y, vUv.x);
  float m = noise3(vec3(vUv * 3.5, uSeed)) * 0.7 + noise3(vec3(vUv * 8.0, uSeed + 2.0)) * 0.3;
  float vein = 1.0 - smoothstep(0.0, 0.06, abs(m - 0.5));
  float rays = 1.0 - smoothstep(0.0, 0.09, abs(sin(ang * 4.5 + m * 3.0 + uSeed)));
  float c = max(vein, rays * 0.7 * step(0.2, r)) * pow(1.0 - r, 1.2) + smoothstep(0.45, 0.0, r) * 0.9;
  vec3 col = mix(uTint * uEnergy, vec3(3.0, 2.5, 2.0), smoothstep(0.6, 1.0, uHeat) * smoothstep(0.4, 0.0, r));
  gl_FragColor = vec4(col * c * uHeat * uOpacity, 1.0);
}`

/** Burnt ground with a ragged edge. */
const BURN_FS = /* glsl */ `
uniform float uOpacity; uniform float uSeed;
varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv) + (noise3(vec3(vUv * 4.0, uSeed)) - 0.5) * 0.35;
  float a = smoothstep(1.0, 0.35, r) * uOpacity * 0.78;
  gl_FragColor = vec4(0.025, 0.018, 0.022, a);
}`

/** A soft round glow on the ground: a meteor's light before it lands. */
const POOL_FS = /* glsl */ `
uniform float uOpacity; uniform vec3 uEnergy; uniform mat3 uTint;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float g = pow(max(0.0, 1.0 - r), 2.2);
  gl_FragColor = vec4(uTint * uEnergy * g * uOpacity, 1.0);
}`

const uniforms = (extra: Record<string, THREE.IUniform> = {}) => ({
  uTime: { value: 0 },
  uOpacity: { value: 1 },
  uSeed: { value: 0 },
  uSpeed: { value: 9 },
  uEnergy: { value: ENERGY_BASE },
  uHot: { value: HOT },
  uTint: energyTint.uniform,
  ...extra,
})

function cylinderMat(fs: string, opts: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: FIRE_VS, fragmentShader: fs, side: THREE.DoubleSide, ...opts })
}

/** A lumpy rock: an icosphere pushed in and out by a fixed pattern (the same corner always moves the same way). */
function rockGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1.7, 3)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 1 + 0.16 * Math.sin(v.x * 2.1 + v.y * 1.3) * Math.cos(v.z * 1.7 - v.x) + 0.08 * Math.sin(v.y * 4.3 + v.z * 3.1)
    v.multiplyScalar(k)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

const rockGeo = rockGeometry()
// Unit-length tails hanging behind the meteor (local +y), scaled to its speed; uv.y 0 at the meteor.
const tailGeo = new THREE.CylinderGeometry(3.4, 0.9, 1, 20, 6, true).translate(0, 0.5, 0)
const smokeGeo = new THREE.CylinderGeometry(6, 1.4, 1, 18, 6, true).translate(0, 0.5, 0)
// Unit columns standing on the ground (uv.y 0 at the bottom: flip the cylinder's uv).
const columnGeo = new THREE.CylinderGeometry(0.75, 1, 1, 24, 6, true).translate(0, 0.5, 0)
const plumeGeo = new THREE.CylinderGeometry(1.5, 0.9, 1, 20, 6, true).translate(0, 0.5, 0)
for (const g of [columnGeo, plumeGeo]) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
}
const pillarGeo = new THREE.CylinderGeometry(1, 0.04, 1, 16, 1, true).translate(0, 0.5, 0)
const ringGeo = new THREE.RingGeometry(0.86, 1, 96).rotateX(-Math.PI / 2)
const planeGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)

const UP = new THREE.Vector3(0, 1, 0)
const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const randDir = (out: THREE.Vector3) => {
  do out.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
  while (out.lengthSq() > 1 || out.lengthSq() < 1e-4)
  return out.normalize()
}
const fade = (k: number) => Math.max(0, Math.min(1, k))

/** One falling meteor: rock, halo, fire and smoke tails, and its light pooling on the ground below. */
class MeteorSlot {
  readonly group = new THREE.Group()
  readonly rock = new THREE.Mesh(rockGeo, surface(ROCK_FS, { uHeat: { value: 1 }, uSeed: { value: 0 }, uHot: { value: HOT } }, {}))
  readonly halo = new THREE.Mesh(sphereGeo, surface(RIM_FS, {}))
  readonly fire = new THREE.Mesh(tailGeo, cylinderMat(FIRE_FS, additive))
  readonly smoke = new THREE.Mesh(smokeGeo, cylinderMat(SMOKE_FS, { transparent: true, depthWrite: false }))
  readonly pool = new THREE.Mesh(planeGeo, flat(POOL_FS, { ...additive }))
  from = new THREE.Vector3()
  to = new THREE.Vector3()
  start = 0
  fall = FALL_S
  big = false
  busy = false
  started = false
  spin = new THREE.Vector3()

  constructor() {
    u(this.halo.material as THREE.Material).uPower.value = 1.3
    this.smoke.renderOrder = 19
    this.fire.renderOrder = 21
    this.group.renderOrder = 20
    this.group.add(this.smoke, this.halo, this.rock, this.fire)
    for (const m of [this.rock, this.halo, this.fire, this.smoke, this.pool]) m.frustumCulled = false
    this.group.visible = this.pool.visible = false
  }
}

/** One impact: flash, shockwave, fire column, smoke plume (and a smoke cap on the finale). */
class BlastSlot {
  readonly group = new THREE.Group()
  readonly flash = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: HOT, ...additive, fog: false }))
  readonly shock = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ENERGY, ...additive, side: THREE.DoubleSide, fog: false }))
  readonly fire = new THREE.Mesh(columnGeo, cylinderMat(FIRE_FS, additive))
  readonly plume = new THREE.Mesh(plumeGeo, cylinderMat(SMOKE_FS, { transparent: true, depthWrite: false }))
  readonly cap = new THREE.Mesh(sphereGeo, surface(CAP_FS, { uTime: { value: 0 } }, { transparent: true, depthWrite: false }))
  start = -Infinity
  scale = 1
  big = false

  constructor() {
    for (const m of [this.flash, this.shock, this.fire, this.plume, this.cap]) m.frustumCulled = false
    this.plume.renderOrder = 19
    this.fire.renderOrder = 21
    this.group.add(this.plume, this.cap, this.fire, this.shock, this.flash)
    this.group.visible = false
  }
}

/** A crater left on the ground: a scorch mark under molten cracks that cool. */
class CraterSlot {
  readonly burn = new THREE.Mesh(planeGeo, flat(BURN_FS, { transparent: true, depthWrite: false }))
  readonly glow = new THREE.Mesh(planeGeo, flat(CRATER_FS, { ...additive }))
  start = -Infinity

  constructor() {
    u(this.glow.material as THREE.Material).uHeat = { value: 1 }
    for (const m of [this.burn, this.glow]) {
      m.frustumCulled = false
      m.visible = false
    }
    this.burn.renderOrder = 1
    this.glow.renderOrder = 2
  }
}

export type MeteorEvent = { at: THREE.Vector3; big: boolean }

/** Lluvia Astral's summoning, meteors and impacts, in the energy colour. */
export class AstralFx {
  private readonly meteors: MeteorSlot[] = []
  private readonly blasts: BlastSlot[] = []
  private readonly craters: CraterSlot[] = []
  private readonly sparks = new Sparks(MAX_SPARKS)
  private readonly pillar = new THREE.Mesh(pillarGeo, surface(PILLAR_FS, { uTime: { value: 0 }, uHot: { value: HOT } }))
  /** The meteors' light on the city. */
  readonly light = new THREE.PointLight(ENERGY_BASE.clone(), 0, LIGHT_DIST, 1.4)
  private readonly lightColor = energyTint.track(new THREE.Color(1, 0.55, 0.22))
  private summonAt = -Infinity
  private readonly hands = new THREE.Vector3()
  private readonly sky = new THREE.Vector3()
  private nextBlast = 0
  private nextCrater = 0
  private lastT = 0
  private readonly lightPos = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < MAX_METEORS; i++) {
      const m = new MeteorSlot()
      this.meteors.push(m)
      scene.add(m.group, m.pool)
    }
    for (let i = 0; i < MAX_BLASTS; i++) {
      const b = new BlastSlot()
      this.blasts.push(b)
      scene.add(b.group)
    }
    for (let i = 0; i < MAX_CRATERS; i++) {
      const c = new CraterSlot()
      this.craters.push(c)
      scene.add(c.burn, c.glow)
    }
    this.pillar.frustumCulled = false
    this.pillar.visible = false
    this.pillar.renderOrder = 22
    scene.add(this.sparks.points, this.pillar, this.light)
  }

  /** Meteors falling, the summoning or an impact still burning (not the cooling craters). */
  get active(): boolean {
    const t = this.lastT
    return this.meteors.some((m) => m.busy) || this.blasts.some((b) => t - b.start < SMOKE_S) || t - this.summonAt < PILLAR_S
  }

  /** Screen half-height in pixels, so sparks keep their size in metres. */
  setViewHeight(px: number): void {
    this.sparks.halfH.value = px / 2
  }

  /** The summoning at `t`: sparks rush into `hands`, then a pillar of light climbs from them to `sky` (the big rune). */
  summon(hands: THREE.Vector3, sky: THREE.Vector3, t: number): void {
    this.summonAt = t
    this.hands.copy(hands)
    this.sky.copy(sky)
  }

  /**
   * Start a rain at `t` (s); each meteor shows up `delay` later and streaks down onto its spot, from `from[i]`
   * (its sky rune) when given, else from beyond the spot as seen from `eye`.
   */
  launch(plan: readonly Meteor[], t: number, eye: THREE.Vector3 = new THREE.Vector3(), from?: readonly THREE.Vector3[]): void {
    plan.forEach((m, i) => {
      const s = this.meteors.find((x) => !x.busy)
      if (!s) return
      const away = new THREE.Vector3(m.at.x - eye.x, 0, m.at.z - eye.z)
      if (away.lengthSq() < 1e-6) away.set(0, 0, -1)
      away.normalize()
      const side = new THREE.Vector3(-away.z, 0, away.x).multiplyScalar(SIDE * Math.sin(m.delay * 7.1))
      s.from.copy(from?.[i] ?? m.at.clone().addScaledVector(away, BACK).add(side).setY(m.at.y + SKY_Y))
      s.to.copy(m.at)
      s.start = t + m.delay
      s.fall = fallTime(m)
      s.big = !!m.big
      s.busy = true
      s.started = false
      s.spin.set(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2)
      u(s.rock.material as THREE.Material).uSeed.value = Math.random() * 50
      for (const mesh of [s.fire, s.smoke]) u(mesh.material as THREE.Material).uSeed.value = Math.random() * 50
    })
  }

  /** A meteor landed at `at` (ground) at `t`: flash, shockwave, fire and smoke, embers, a glowing crater. */
  impact(at: THREE.Vector3, big: boolean, t: number): void {
    const b = this.blasts[this.nextBlast]
    this.nextBlast = (this.nextBlast + 1) % MAX_BLASTS
    b.start = t
    b.big = big
    b.scale = big ? BIG : 1
    b.group.position.copy(at).setY(0)
    b.group.visible = true
    for (const m of [b.fire, b.plume]) u(m.material as THREE.Material).uSeed.value = Math.random() * 50
    b.cap.visible = big
    const c = this.craters[this.nextCrater]
    this.nextCrater = (this.nextCrater + 1) % MAX_CRATERS
    c.start = t
    const r = big ? 20 : 7
    c.burn.position.set(at.x, 0.13, at.z)
    c.glow.position.set(at.x, 0.15, at.z)
    c.burn.scale.setScalar(r * 1.25)
    c.glow.scale.setScalar(r)
    c.burn.rotation.y = c.glow.rotation.y = Math.random() * Math.PI * 2
    const seed = Math.random() * 50
    u(c.burn.material as THREE.Material).uSeed.value = seed
    u(c.glow.material as THREE.Material).uSeed.value = seed
    c.burn.visible = c.glow.visible = true
    // Embers and burning chunks flung up and out.
    const n = big ? 260 : 70
    for (let i = 0; i < n; i++) {
      randDir(tmp)
      tmp.y = Math.abs(tmp.y) * 1.6 + 0.3
      tmp.normalize().multiplyScalar((10 + Math.random() * 22) * (big ? 1.7 : 1))
      tmp2.copy(at).setY(0.6 + Math.random())
      this.sparks.emit(tmp2, tmp, (0.25 + Math.random() * 0.5) * (big ? 1.6 : 1), 0.9 + Math.random() * 1.4, Math.random() * 0.8, 0.5, 14)
    }
  }

  /** Advance to play time `t` (`dt`: real frame time for the sparks). Returns which meteors set off and which landed. */
  update(t: number, dt: number): { started: MeteorEvent[]; landed: MeteorEvent[] } {
    this.lastT = t
    const started: MeteorEvent[] = []
    const landed: MeteorEvent[] = []
    let lightAt = false
    const lightPos = this.lightPos
    let lightPower = 0

    // The summoning: sparks gather into the hands, then the pillar climbs to the sky.
    const since = t - this.summonAt
    if (since >= 0 && since < GATHER_S) {
      for (let i = 0; i < 10; i++) {
        const p = tmp2.copy(this.hands).addScaledVector(randDir(tmp), 0.5 + Math.random() * 0.6)
        const life = 0.18 + Math.random() * 0.16
        this.sparks.emit(p, tmp.copy(this.hands).sub(p).divideScalar(life), 0.012 + Math.random() * 0.015, life, 0.8)
      }
    }
    const pk = (since - GATHER_S * 0.6) / (PILLAR_S - GATHER_S * 0.6)
    if (pk >= 0 && pk < 1) {
      const p = this.pillar
      p.visible = true
      const grow = fade(pk / 0.3)
      tmp.copy(this.sky).sub(this.hands)
      const len = tmp.length()
      p.position.copy(this.hands)
      p.quaternion.setFromUnitVectors(UP, tmp.normalize())
      const w = 1.4 * (1 - Math.pow(pk, 3))
      p.scale.set(w, len * grow, w)
      const pu = u(p.material as THREE.Material)
      pu.uTime.value = t
      pu.uOpacity.value = Math.min(1, grow * 2) * (1 - fade((pk - 0.7) / 0.3))
      lightAt = true
      lightPos.copy(this.hands).lerp(this.sky, 0.06)
      lightPower = 0.4 * (1 - pk)
    } else this.pillar.visible = false

    // Meteors.
    let lowest = Infinity
    for (const s of this.meteors) {
      if (!s.busy) continue
      const k = (t - s.start) / s.fall
      if (k < 0) continue
      if (!s.started) {
        s.started = true
        started.push({ at: s.to.clone(), big: s.big })
      }
      if (k >= 1) {
        landed.push({ at: s.to.clone(), big: s.big })
        s.busy = false
        s.group.visible = s.pool.visible = false
        continue
      }
      // Speeding up as it falls.
      const e = k * k
      const sc = s.big ? BIG : 1
      s.group.visible = true
      s.group.position.lerpVectors(s.from, s.to, e)
      const back = tmp.copy(s.from).sub(s.to).normalize()
      s.group.quaternion.setFromUnitVectors(UP, back)
      s.rock.rotation.set(s.spin.x * t, s.spin.y * t, s.spin.z * t)
      s.rock.scale.setScalar(sc)
      s.halo.scale.setScalar(sc * (4.2 + 0.3 * Math.sin(t * 23)))
      u(s.halo.material as THREE.Material).uOpacity.value = 0.9
      const len = (30 + 55 * k) * (s.big ? 1.6 : 1)
      s.fire.scale.set(sc, len, sc)
      s.smoke.scale.set(sc, len * 1.25, sc)
      for (const m of [s.fire, s.smoke]) u(m.material as THREE.Material).uTime.value = t
      u(s.fire.material as THREE.Material).uOpacity.value = 1.6
      u(s.smoke.material as THREE.Material).uOpacity.value = 0.9
      // Its light, growing on the ground below as it comes in.
      s.pool.visible = true
      s.pool.position.set(s.to.x, 0.18, s.to.z)
      s.pool.scale.setScalar((12 + 10 * e) * sc)
      u(s.pool.material as THREE.Material).uOpacity.value = 0.15 + 0.85 * e * e
      // Sparks shed behind it.
      const shed = s.big ? 8 : 3
      for (let i = 0; i < shed; i++) {
        tmp2.copy(s.group.position).addScaledVector(randDir(tmp), 1.5 * sc)
        tmp.copy(back).multiplyScalar(8 + Math.random() * 10).addScaledVector(randDir(new THREE.Vector3()), 6)
        this.sparks.emit(tmp2, tmp, (0.35 + Math.random() * 0.4) * sc, 0.4 + Math.random() * 0.5, 0.6, 1.2, 4)
      }
      if (s.group.position.y < lowest) {
        lowest = s.group.position.y
        if (!lightAt || 0.5 + 0.5 * e > lightPower) {
          lightAt = true
          lightPos.copy(s.group.position)
          lightPower = (0.5 + 0.5 * e) * (s.big ? 1.6 : 1)
        }
      }
    }

    // Impacts.
    for (const b of this.blasts) {
      const age = t - b.start
      if (!b.group.visible) continue
      if (age > SMOKE_S) {
        b.group.visible = false
        continue
      }
      const sc = b.scale
      const fk = age / FLASH_S
      b.flash.visible = fk < 1
      if (fk < 1) {
        b.flash.position.y = 2 * sc
        b.flash.scale.setScalar(sc * (3 + 9 * Math.sqrt(fk)))
        ;(b.flash.material as THREE.MeshBasicMaterial).opacity = 1 - fk
        if (1 - fk > lightPower * 0.5) {
          lightAt = true
          lightPos.copy(b.group.position).setY(4 * sc)
          lightPower = (1 - fk) * 2.4 * (b.big ? 2 : 1)
        }
      }
      const sk = age / SHOCK_S
      b.shock.visible = sk < 1
      if (sk < 1) {
        b.shock.position.y = 0.3
        b.shock.scale.setScalar(sc * (2 + 30 * (1 - Math.pow(1 - sk, 2.5))))
        ;(b.shock.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - sk, 1.3) * 1.4
      }
      const ck = age / FIRE_S
      b.fire.visible = ck < 1
      if (ck < 1) {
        const rise = 1 - Math.pow(1 - fade(ck / 0.35), 2)
        b.fire.scale.set(sc * (3 + 2 * ck), sc * (4 + 16 * rise), sc * (3 + 2 * ck))
        const fu = u(b.fire.material as THREE.Material)
        fu.uTime.value = t
        fu.uOpacity.value = 1.3 * (1 - Math.pow(ck, 1.5))
      }
      const mk = age / SMOKE_S
      const rise = 1 - Math.pow(1 - mk, 2)
      b.plume.scale.set(sc * (3.5 + 5 * rise), sc * (6 + 22 * rise), sc * (3.5 + 5 * rise))
      const pu = u(b.plume.material as THREE.Material)
      pu.uTime.value = t
      pu.uSpeed.value = 2.2
      pu.uOpacity.value = Math.min(1, age / 0.25) * (1 - mk)
      if (b.big) {
        b.cap.position.y = sc * (6 + 22 * rise)
        b.cap.scale.set(sc * (4 + 7 * rise), sc * (2.2 + 3 * rise), sc * (4 + 7 * rise))
        const cu = u(b.cap.material as THREE.Material)
        cu.uTime.value = t
        cu.uOpacity.value = 0.55 * Math.min(1, age / 0.4) * (1 - mk)
      }
    }

    // Craters: glowing, cooling, then a scorch mark that fades away.
    for (const c of this.craters) {
      if (!c.burn.visible) continue
      const age = t - c.start
      if (age > CRATER_S) {
        c.burn.visible = c.glow.visible = false
        continue
      }
      const out = 1 - fade((age - (CRATER_S - 2)) / 2)
      u(c.burn.material as THREE.Material).uOpacity.value = Math.min(1, age / 0.15) * out
      const heat = 1 - fade(age / HEAT_S)
      c.glow.visible = heat > 0
      const gu = u(c.glow.material as THREE.Material)
      gu.uHeat.value = heat * heat
      gu.uOpacity.value = 1.4
    }

    // One light on the city: the brightest thing right now.
    this.light.color.copy(this.lightColor)
    if (lightAt && lightPower > 0) {
      this.light.position.copy(lightPos)
      this.light.intensity = 900 * lightPower
    } else this.light.intensity = 0

    this.sparks.update(dt)
    return { started, landed }
  }

  /** Falling meteor positions (for tests). */
  positions(): THREE.Vector3[] {
    return this.meteors.filter((m) => m.busy && m.group.visible).map((m) => m.group.position)
  }

  /** Stop everything at once (leaving the game). */
  clear(): void {
    for (const m of this.meteors) {
      m.busy = false
      m.group.visible = m.pool.visible = false
    }
    for (const b of this.blasts) {
      b.group.visible = false
      b.start = -Infinity
    }
    for (const c of this.craters) c.burn.visible = c.glow.visible = false
    this.summonAt = -Infinity
    this.pillar.visible = false
    this.light.intensity = 0
  }

  /** Show or hide everything (for compiling every shader up front). */
  warmUp(on: boolean): void {
    for (const m of this.meteors) {
      m.group.visible = m.pool.visible = on
      if (!on) m.busy = false
    }
    for (const b of this.blasts) {
      b.group.visible = on
      for (const c of b.group.children) c.visible = on
      if (!on) b.start = -Infinity
    }
    for (const c of this.craters) c.burn.visible = c.glow.visible = on
    this.pillar.visible = on
    this.sparks.points.visible = true
  }
}
