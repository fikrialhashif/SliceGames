import * as THREE from 'three'

const GRAVITY = 9.81
const LIFE_MIN = 1.0
const LIFE_MAX = 1.4
const SIZE_MIN = 0.15
const SIZE_MAX = 0.45

type Particle = { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: number; age: number; life: number; color: THREE.Color }

/** Small flat-shaded shards thrown from a cut, one InstancedMesh, no physics engine. */
export class Debris {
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
const DUST_LIFE_MIN = 1.4
const DUST_LIFE_MAX = 2.2

/**
 * Soft low-poly dust clouds (cut line, pieces hitting the ground): puffs
 * swell, drift up and outward, then shrink away. One translucent InstancedMesh.
 */
export class Dust {
  private readonly mesh: THREE.InstancedMesh
  private readonly max: number
  private puffs: Puff[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()

  constructor(scene: THREE.Scene, max = 160) {
    this.max = max
    const mat = new THREE.MeshStandardMaterial({ color: DUST_COLOR, flatShading: true, transparent: true, opacity: 0.55, depthWrite: false })
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, max)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    scene.add(this.mesh)
  }

  /** `n` puffs around `at`; `radius` (m) sets how big the cloud gets. */
  spawn(at: THREE.Vector3, n: number, radius: number): void {
    const r = Math.max(0.3, radius)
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
      p.vel.multiplyScalar(Math.exp(-2 * dt))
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
