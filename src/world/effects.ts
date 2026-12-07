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

const SHAKE_MAX = 0.25
const SHAKE_DECAY = 8

/** Camera shake: kick() adds strength, offset(dt) returns a random jitter that decays. */
export class Shake {
  private strength = 0
  private readonly v = new THREE.Vector3()

  kick(amount: number): void {
    this.strength = Math.min(SHAKE_MAX, this.strength + amount * 0.12)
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
