import * as THREE from 'three'
import type { QualityLevel } from '../render/autoQuality'

/** Share of particles spawned at a graphics level: fewer when the graphics have been lowered. */
export function effectDensity(l: QualityLevel): number {
  if (l.pixelRatio <= 1 && !l.bloom) return 0.4
  if (!l.bloom) return 0.6
  return 1
}

/** `n` thinned by `density`, never to nothing. */
function thin(n: number, density: number): number {
  return n > 0 ? Math.max(1, Math.round(n * density)) : 0
}

const GRAVITY = 9.81
const LIFE_MIN = 1.0
const LIFE_MAX = 1.4
const SIZE_MIN = 0.15
const SIZE_MAX = 0.45

type Particle = { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: number; age: number; life: number; color: THREE.Color }

/** Small flat-shaded shards thrown from a cut, one InstancedMesh, no physics engine. */
export class Debris {
  /** 0..1: share of the asked-for pieces actually spawned (graphics level). */
  density = 1
  private readonly mesh: THREE.InstancedMesh
  private readonly max: number
  private parts: Particle[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()

  constructor(scene: THREE.Scene, max = 300) {
    this.max = max
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true }), max)
    // Allocate colours now: creating them at the first spawn switches shader variant (a recompile mid-game).
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  spawn(at: THREE.Vector3, color: THREE.Color, n: number): void {
    n = thin(n, this.density)
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.max) this.parts.shift()
      const dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.2, Math.random() * 2 - 1).normalize()
      this.parts.push({
        pos: at.clone(),
        vel: dir.multiplyScalar(4 + Math.random() * 6),
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
        spin: new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5),
        size: SIZE_MIN + Math.random() * (SIZE_MAX - SIZE_MIN),
        age: 0,
        life: LIFE_MIN + Math.random() * (LIFE_MAX - LIFE_MIN),
        color: color.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.15),
      })
    }
    this.sync()
  }

  update(dt: number): void {
    for (const p of this.parts) {
      p.age += dt
      p.vel.y -= GRAVITY * dt
      p.pos.addScaledVector(p.vel, dt)
      if (p.pos.y < 0) {
        p.pos.y = 0
        p.vel.y *= -0.3
        p.vel.x *= 0.6
        p.vel.z *= 0.6
      }
      p.rot.x += p.spin.x * dt
      p.rot.y += p.spin.y * dt
      p.rot.z += p.spin.z * dt
    }
    this.parts = this.parts.filter((p) => p.age < p.life)
    this.sync()
  }

  count(): number {
    return this.parts.length
  }

  /** Current particle heights (for tests). */
  heights(): number[] {
    return this.parts.map((p) => p.pos.y)
  }

  private sync(): void {
    this.parts.forEach((p, i) => {
      const shrink = Math.min(1, (p.life - p.age) / 0.3)
      this.s.setScalar(p.size * shrink)
      this.m.compose(p.pos, this.q.setFromEuler(p.rot), this.s)
      this.mesh.setMatrixAt(i, this.m)
      this.mesh.setColorAt(i, p.color)
    })
    this.mesh.count = this.parts.length
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}

type Puff = { pos: THREE.Vector3; vel: THREE.Vector3; from: number; to: number; age: number; life: number }

const DUST_COLOR = 0xc9bba4
const DUST_LIFE_MIN = 2.6
const DUST_LIFE_MAX = 3.6

/**
 * Soft low-poly dust clouds (cut line, pieces hitting the ground): puffs
 * swell, drift up and outward, then shrink away. One translucent InstancedMesh.
 */
export class Dust {
  density = 1
  private readonly mesh: THREE.InstancedMesh
  private readonly max: number
  private puffs: Puff[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()

  constructor(scene: THREE.Scene, max = 220) {
    this.max = max
    const mat = new THREE.MeshStandardMaterial({ color: DUST_COLOR, flatShading: true, transparent: true, opacity: 0.62, depthWrite: false })
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, max)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    scene.add(this.mesh)
  }

  /** `n` puffs around `at`; `radius` (m) sets how big the cloud gets. */
  spawn(at: THREE.Vector3, n: number, radius: number): void {
    const r = Math.max(0.3, radius)
    n = thin(n, this.density)
    for (let i = 0; i < n; i++) {
      if (this.puffs.length >= this.max) this.puffs.shift()
      const a = Math.random() * Math.PI * 2
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      this.puffs.push({
        pos: at.clone().addScaledVector(out, r * 0.3 * Math.random()),
        vel: out.multiplyScalar(r * (0.4 + 0.6 * Math.random())).setY(0.4 + Math.random() * 0.8),
        from: r * 0.25,
        to: r * (0.6 + 0.5 * Math.random()),
        age: 0,
        life: DUST_LIFE_MIN + Math.random() * (DUST_LIFE_MAX - DUST_LIFE_MIN),
      })
    }
    this.sync()
  }

  update(dt: number): void {
    for (const p of this.puffs) {
      p.age += dt
      p.pos.addScaledVector(p.vel, dt)
      // Slows quickly, then hangs in the air and settles.
      p.vel.multiplyScalar(Math.exp(-2.4 * dt))
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life)
    this.sync()
  }

  count(): number {
    return this.puffs.length
  }

  /** Current puff radii (for tests). */
  sizes(): number[] {
    return this.puffs.map((p) => this.size(p))
  }

  private size(p: Puff): number {
    const k = p.age / p.life
    const grow = p.from + (p.to - p.from) * (1 - Math.exp(-5 * k))
    return grow * Math.min(1, (1 - k) / 0.3)
  }

  private sync(): void {
    this.puffs.forEach((p, i) => {
      this.s.setScalar(this.size(p))
      this.m.compose(p.pos, this.q, this.s)
      this.mesh.setMatrixAt(i, this.m)
    })
    this.mesh.count = this.puffs.length
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** Downward speed (m/s) a piece must have had for a sudden stop to count as hitting something. */
const IMPACT_MIN_SPEED = 3
/** Minimum time (s) between two impacts of the same piece. */
const IMPACT_COOLDOWN_S = 0.4

/**
 * Detects pieces slamming into the ground (or other pieces) from their vertical
 * velocity: falling fast, then suddenly much slower. Returns the fall speed.
 */
export class ImpactWatcher<K> {
  private readonly last = new Map<K, { vy: number; quietUntil: number }>()

  update(key: K, vy: number, tSec: number): number | null {
    const prev = this.last.get(key)
    this.last.set(key, { vy, quietUntil: prev?.quietUntil ?? -Infinity })
    if (!prev || prev.vy > -IMPACT_MIN_SPEED || vy - prev.vy < IMPACT_MIN_SPEED * 0.6) return null
    if (tSec < prev.quietUntil) return null
    this.last.set(key, { vy, quietUntil: tSec + IMPACT_COOLDOWN_S })
    return -prev.vy
  }

  forget(key: K): void {
    this.last.delete(key)
  }
}

const SHAKE_MAX = 0.25
const SHAKE_DECAY = 8

/** Camera shake: kick() adds strength, offset(dt) returns a random jitter that decays. */
export class Shake {
  private strength = 0
  private readonly v = new THREE.Vector3()

  kick(amount: number): void {
    this.strength = Math.min(SHAKE_MAX, this.strength + amount * 0.12)
  }

  /** Keep shaking at least this much (same scale as kick) for as long as it is called each frame. */
  rumble(amount: number): void {
    this.strength = Math.max(this.strength, Math.min(SHAKE_MAX, amount * 0.12))
  }

  offset(dt: number): THREE.Vector3 {
    this.strength *= Math.exp(-SHAKE_DECAY * dt)
    if (this.strength < 1e-4) {
      this.strength = 0
      return this.v.set(0, 0, 0)
    }
    return this.v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, 0).normalize().multiplyScalar(this.strength * (0.5 + 0.5 * Math.random()))
  }
}

const GLASSY = new Set(['building', 'apartment'])

/** Whether breaking a thing of `kind` sheds window glass. */
export function isGlassy(kind: string): boolean {
  return GLASSY.has(kind)
}

const GLASS_LIFE_MIN = 2.2
const GLASS_LIFE_MAX = 3.4
const GLASS_TINT = new THREE.Color(0xbfe4ff)

type Shard = { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: number; age: number; life: number; phase: number; rest: boolean }

/**
 * Window glass from a broken building: thin shiny flakes that burst out,
 * tumble and glint as they catch the light, then lie on the ground and fade.
 * One InstancedMesh; brightness per flake through its instance colour.
 */
export class GlassShards {
  density = 1
  private readonly mesh: THREE.InstancedMesh
  private readonly max: number
  private shards: Shard[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()
  private readonly c = new THREE.Color()

  constructor(scene: THREE.Scene, max = 240) {
    this.max = max
    // Unlit: each flake's brightness is its glint (instance colour), so it sparkles whatever the light.
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, max)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  /**
   * `n` flakes from `at`, flung about `spread` m/s; with `toward` (unit, the
   * face's outward direction) they burst out of that face instead of all round.
   */
  spawn(at: THREE.Vector3, n: number, spread: number, toward?: THREE.Vector3): void {
    n = thin(n, this.density)
    for (let i = 0; i < n; i++) {
      if (this.shards.length >= this.max) this.shards.shift()
      const dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.9 - 0.1, Math.random() * 2 - 1).normalize()
      if (toward) dir.addScaledVector(toward, 1.6).normalize()
      const scatter = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).multiplyScalar(2.5)
      if (toward) scatter.addScaledVector(toward, -scatter.dot(toward))
      this.shards.push({
        pos: at.clone().add(scatter),
        vel: dir.multiplyScalar(spread * (0.5 + Math.random())),
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        spin: new THREE.Vector3(Math.random() * 16 - 8, Math.random() * 16 - 8, Math.random() * 16 - 8),
        size: 0.6 + Math.random() * 0.7,
        age: 0,
        life: GLASS_LIFE_MIN + Math.random() * (GLASS_LIFE_MAX - GLASS_LIFE_MIN),
        phase: Math.random() * Math.PI * 2,
        rest: false,
      })
    }
    this.sync()
  }

  update(dt: number): void {
    for (const p of this.shards) {
      p.age += dt
      if (p.rest) continue
      p.vel.y -= GRAVITY * dt
      // Flat flakes flutter: air drag slows them more than heavy debris.
      p.vel.multiplyScalar(Math.exp(-0.6 * dt))
      p.pos.addScaledVector(p.vel, dt)
      if (p.pos.y <= 0.02) {
        // Lands flat and stays.
        p.pos.y = 0.02
        p.rest = true
        p.rot.set(-Math.PI / 2, 0, p.rot.z)
        continue
      }
      p.rot.x += p.spin.x * dt
      p.rot.y += p.spin.y * dt
      p.rot.z += p.spin.z * dt
    }
    this.shards = this.shards.filter((p) => p.age < p.life)
    this.sync()
  }

  count(): number {
    return this.shards.length
  }

  heights(): number[] {
    return this.shards.map((p) => p.pos.y)
  }

  positions(): THREE.Vector3[] {
    return this.shards.map((p) => p.pos.clone())
  }

  /** Current brightness of each flake (for tests). */
  brightness(): number[] {
    return this.shards.map((p) => this.glint(p))
  }

  /** Bright when a tumbling flake turns its face to the light, dull on the ground. */
  private glint(p: Shard): number {
    if (p.rest) return 0.6
    const turn = Math.abs(Math.sin(p.rot.x + p.phase) * Math.cos(p.rot.y))
    return 0.6 + 2 * turn ** 4
  }

  private sync(): void {
    this.shards.forEach((p, i) => {
      const fade = Math.min(1, (p.life - p.age) / 0.5)
      this.s.set(p.size * fade, p.size * 0.7 * fade, 1)
      this.m.compose(p.pos, this.q.setFromEuler(p.rot), this.s)
      this.mesh.setMatrixAt(i, this.m)
      this.mesh.setColorAt(i, this.c.copy(GLASS_TINT).multiplyScalar(this.glint(p)))
    })
    this.mesh.count = this.shards.length
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
