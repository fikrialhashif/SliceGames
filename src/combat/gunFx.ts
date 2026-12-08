import * as THREE from 'three'
import { energyTint } from '../fx/palette'

const MAX_SPARKS = 600
const MAX_PUFFS = 160
const MAX_RINGS = 8
const MAX_DECALS = 24
const GRAVITY = 14
const DECAL_LIFE = 10
const DECAL_COOL_S = 1.2

const HOT = energyTint.track(new THREE.Color(4, 2.6, 1.2))
const EMBER = energyTint.track(new THREE.Color(1.4, 0.35, 0.05))
const FIRE = energyTint.track(new THREE.Color(5, 2.8, 1))
const FIRE_END = energyTint.track(new THREE.Color(1.2, 0.3, 0.05))
const SMOKE = new THREE.Color(0.035, 0.032, 0.03)
const RING = energyTint.track(new THREE.Color(3, 1.8, 0.7))
const SCORCH_HOT = energyTint.track(new THREE.Color(3, 1.1, 0.25))
const SCORCH = new THREE.Color(0.07, 0.06, 0.06)

const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const v = new THREE.Vector3()
const sc = new THREE.Vector3()
const col = new THREE.Color()
const Y = new THREE.Vector3(0, 1, 0)

interface Spark {
  p: THREE.Vector3
  vel: THREE.Vector3
  age: number
  life: number
  size: number
}
interface Puff {
  p: THREE.Vector3
  vel: THREE.Vector3
  age: number
  life: number
  delay: number
  from: number
  to: number
  fire: boolean
}
interface Ring {
  mesh: THREE.Mesh
  age: number
  life: number
  size: number
  face: 'camera' | 'surface'
}
interface Decal {
  mesh: THREE.Mesh
  age: number
}

/** A random unit vector within `spread` radians of `axis`. */
function cone(axis: THREE.Vector3, spread: number): THREE.Vector3 {
  const a = Math.random() * Math.PI * 2
  const r = Math.sqrt(Math.random()) * Math.tan(spread)
  const t = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 1).normalize()
  return t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize()))
}

/**
 * Energy-pistol effects: a pulsing charge orb on the fingertip, muzzle burst
 * (ring + sparks), and impacts with a white-hot fireball turning to smoke, a
 * shock ring on the surface, bouncing sparks and a glowing scorch mark that
 * cools and fades. Everything is pooled.
 */
export class GunFx {
  private readonly scene: THREE.Scene
  private readonly sparkMesh: THREE.InstancedMesh
  private readonly puffMesh: THREE.InstancedMesh
  private readonly sparkList: Spark[] = []
  private readonly puffList: Puff[] = []
  private readonly ringList: Ring[] = []
  private readonly freeRings: THREE.Mesh[] = []
  private readonly decalList: Decal[] = []
  private readonly freeDecals: THREE.Mesh[] = []
  private readonly charge: THREE.Group
  private readonly chargeCore: THREE.Mesh
  private readonly chargeHalo: THREE.Mesh
  private readonly orbiters: THREE.Mesh[] = []
  private chargeAt: THREE.Vector3 | null = null
  private time = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.sparkMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX_SPARKS)
    this.sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 3), 3)
    this.sparkMesh.count = 0
    this.sparkMesh.frustumCulled = false
    this.sparkMesh.renderOrder = 14
    this.puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX_PUFFS)
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3)
    this.puffMesh.count = 0
    this.puffMesh.frustumCulled = false
    scene.add(this.sparkMesh, this.puffMesh)

    this.charge = new THREE.Group()
    this.chargeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.2) })))
    this.chargeHalo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.35, depthWrite: false })),
    )
    this.charge.add(this.chargeCore, this.chargeHalo)
    const orbMat = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.5) }))
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.006, 0), orbMat)
      this.orbiters.push(o)
      this.charge.add(o)
    }
    this.charge.visible = false
    this.charge.renderOrder = 13
    scene.add(this.charge)
  }

  get sparks(): number {
    return this.sparkList.length
  }
  get puffs(): number {
    return this.puffList.length
  }
  get rings(): number {
    return this.ringList.length
  }
  get decals(): number {
    return this.decalList.length
  }
  get chargeVisible(): boolean {
    return this.charge.visible
  }
  chargePosition(): THREE.Vector3 {
    return this.charge.position.clone()
  }
  chargeScale(): number {
    return this.chargeCore.scale.x
  }
  sparkPositions(): THREE.Vector3[] {
    return this.sparkList.map((s) => s.p.clone())
  }
  puffPositions(): THREE.Vector3[] {
    return this.puffList.map((p) => p.p.clone())
  }
  decalMeshes(): THREE.Mesh[] {
    return this.decalList.map((d) => d.mesh)
  }

  /** Fingertip position while the pistol sign is held, or null to hide the orb. */
  setCharge(at: THREE.Vector3 | null): void {
    this.chargeAt = at ? at.clone() : null
  }

  muzzle(at: THREE.Vector3, dir: THREE.Vector3, camera: THREE.Camera): void {
    this.ring(at, dir, 0.35, 0.22, 'camera', camera)
    for (let i = 0; i < 16; i++) this.spark(at, cone(dir, 0.35).multiplyScalar(5 + Math.random() * 7), 0.15 + Math.random() * 0.25, 0.018)
  }

  /** A slow ember shed by a flying bolt. */
  ember(at: THREE.Vector3): void {
    this.spark(at, new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5), 0.3 + Math.random() * 0.3, 0.025)
  }

  /** Bullet impact at `point` on a surface facing `normal`; `big` when it broke something; `decal` leaves a scorch mark. */
  impact(point: THREE.Vector3, normal: THREE.Vector3, big: boolean, decal: boolean): void {
    const n = normal.clone().normalize()
    const k = big ? 2.2 : 1
    const sparks = big ? 64 : 28
    for (let i = 0; i < sparks; i++) {
      this.spark(point.clone().addScaledVector(n, 0.05), cone(n, 1.1).multiplyScalar((5 + Math.random() * 11) * (big ? 1.3 : 1)), 0.5 + Math.random() * (big ? 1.4 : 0.9), 0.03 + Math.random() * 0.03)
    }
    // fireball: many small hot puffs bursting out of the surface
    const fires = big ? 18 : 9
    for (let i = 0; i < fires; i++) {
      const vel = cone(n, 1).multiplyScalar((1.5 + Math.random() * 3) * k).add(new THREE.Vector3(0, 1, 0))
      this.puff(point.clone().addScaledVector(n, 0.2), vel, 0.35 + Math.random() * 0.35, Math.random() * 0.05, (0.18 + Math.random() * 0.15) * k, (0.55 + Math.random() * 0.35) * k, true)
    }
    // dark smoke curling up afterwards
    const smokes = big ? 12 : 5
    for (let i = 0; i < smokes; i++) {
      const vel = cone(n, 1).multiplyScalar(0.6 * k).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 1 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4))
      this.puff(point.clone().addScaledVector(n, 0.4), vel, 1.6 + Math.random() * 1.4, 0.15 + Math.random() * 0.25, 0.25 * k, (0.8 + Math.random() * 0.5) * k, false)
    }
    this.ring(point.clone().addScaledVector(n, 0.06), n, big ? 4.5 : 2.2, big ? 0.55 : 0.4, 'surface')
    if (decal) this.decal(point, n, big ? 2.4 : 1.6)
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time += dt
    // charge orb
    this.charge.visible = this.chargeAt !== null
    if (this.chargeAt) {
      this.charge.position.copy(this.chargeAt)
      const pulse = 1 + 0.25 * Math.sin(this.time * 14)
      this.chargeCore.scale.setScalar(0.022 * pulse)
      this.chargeHalo.scale.setScalar(0.055 * (1.1 - 0.25 * Math.sin(this.time * 14)))
      this.orbiters.forEach((o, i) => {
        const a = this.time * 9 + (i * Math.PI) / 2
        const tilt = i % 2 ? 0.6 : -0.6
        o.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045 * tilt, Math.sin(a) * 0.045)
      })
    }
    this.updateSparks(dt)
    this.updatePuffs(dt)
    for (let i = this.ringList.length - 1; i >= 0; i--) {
      const r = this.ringList[i]
      r.age += dt
      if (r.age >= r.life) {
        this.scene.remove(r.mesh)
        this.freeRings.push(r.mesh)
        this.ringList.splice(i, 1)
        continue
      }
      const k = r.age / r.life
      r.mesh.scale.setScalar(r.size * (0.15 + 0.85 * (1 - (1 - k) * (1 - k))))
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9
      if (r.face === 'camera') r.mesh.quaternion.copy(camera.quaternion)
    }
    for (let i = this.decalList.length - 1; i >= 0; i--) {
      const d = this.decalList[i]
      d.age += dt
      if (d.age >= DECAL_LIFE) {
        this.scene.remove(d.mesh)
        this.freeDecals.push(d.mesh)
        this.decalList.splice(i, 1)
        continue
      }
      const m = d.mesh.material as THREE.MeshBasicMaterial
      m.color.copy(SCORCH_HOT).lerp(SCORCH, Math.min(1, d.age / DECAL_COOL_S) ** 0.6)
      m.opacity = 0.85 * Math.min(1, (DECAL_LIFE - d.age) / 1.5)
    }
  }

  /** Show every effect (true) so its shader compiles now, or clear everything (false). */
  warmUp(on: boolean): void {
    const far = new THREE.Vector3(0, -50, 0)
    if (on) {
      this.setCharge(far)
      this.charge.visible = true
      this.muzzle(far, new THREE.Vector3(0, 0, -1), new THREE.Camera())
      this.impact(far, new THREE.Vector3(0, 0, 1), true, true)
      this.updateSparks(0)
      this.updatePuffs(0)
      return
    }
    this.setCharge(null)
    this.charge.visible = false
    this.sparkList.length = 0
    this.puffList.length = 0
    this.sparkMesh.count = 0
    this.puffMesh.count = 0
    for (const r of this.ringList) {
      this.scene.remove(r.mesh)
      this.freeRings.push(r.mesh)
    }
    this.ringList.length = 0
    for (const d of this.decalList) {
      this.scene.remove(d.mesh)
      this.freeDecals.push(d.mesh)
    }
    this.decalList.length = 0
  }

  private spark(at: THREE.Vector3, vel: THREE.Vector3, life: number, size: number): void {
    if (this.sparkList.length >= MAX_SPARKS) return
    this.sparkList.push({ p: at.clone(), vel, age: 0, life, size })
  }

  private puff(at: THREE.Vector3, vel: THREE.Vector3, life: number, delay: number, from: number, to: number, fire: boolean): void {
    if (this.puffList.length >= MAX_PUFFS) return
    this.puffList.push({ p: at.clone(), vel, age: 0, life, delay, from, to, fire })
  }

  private ring(at: THREE.Vector3, normal: THREE.Vector3, size: number, life: number, face: Ring['face'], camera?: THREE.Camera): void {
    if (this.ringList.length >= MAX_RINGS) {
      const old = this.ringList.shift()!
      this.scene.remove(old.mesh)
      this.freeRings.push(old.mesh)
    }
    const mesh =
      this.freeRings.pop() ??
      new THREE.Mesh(
        new THREE.RingGeometry(0.78, 1, 40),
        new THREE.MeshBasicMaterial({ color: RING, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      )
    ;(mesh.material as THREE.MeshBasicMaterial).color.copy(RING)
    mesh.position.copy(at)
    if (face === 'camera' && camera) mesh.quaternion.copy(camera.quaternion)
    else mesh.lookAt(at.clone().add(normal))
    mesh.scale.setScalar(size * 0.15)
    mesh.renderOrder = 15
    this.scene.add(mesh)
    this.ringList.push({ mesh, age: 0, life, size, face })
  }

  private decal(point: THREE.Vector3, n: THREE.Vector3, radius: number): void {
    if (this.decalList.length >= MAX_DECALS) {
      const old = this.decalList.shift()!
      this.scene.remove(old.mesh)
      this.freeDecals.push(old.mesh)
    }
    const mesh =
      this.freeDecals.pop() ??
      new THREE.Mesh(
        // a ring, so the crater itself stays visible inside the scorch
        new THREE.RingGeometry(0.6, 1, 18),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      )
    mesh.position.copy(point).addScaledVector(n, 0.02)
    mesh.lookAt(mesh.position.clone().add(n))
    mesh.rotateZ(Math.random() * Math.PI)
    mesh.scale.setScalar(radius * (0.85 + Math.random() * 0.3))
    ;(mesh.material as THREE.MeshBasicMaterial).color.copy(SCORCH_HOT)
    ;(mesh.material as THREE.MeshBasicMaterial).opacity = 0.85
    this.scene.add(mesh)
    this.decalList.push({ mesh, age: 0 })
  }

  private updateSparks(dt: number): void {
    for (let i = this.sparkList.length - 1; i >= 0; i--) {
      const s = this.sparkList[i]
      s.age += dt
      if (s.age >= s.life) {
        this.sparkList[i] = this.sparkList[this.sparkList.length - 1]
        this.sparkList.pop()
        continue
      }
      s.vel.y -= GRAVITY * dt
      s.vel.multiplyScalar(Math.max(0, 1 - 1.2 * dt))
      s.p.addScaledVector(s.vel, dt)
      if (s.p.y < 0) {
        s.p.y = 0
        s.vel.y = -s.vel.y * 0.35
        s.vel.x *= 0.6
        s.vel.z *= 0.6
      }
    }
    this.sparkList.forEach((s, i) => {
      const k = s.age / s.life
      const speed = s.vel.length()
      if (speed > 1e-4) q.setFromUnitVectors(Y, v.copy(s.vel).divideScalar(speed))
      const w = s.size * (1 - k * 0.6)
      sc.set(w, w + speed * 0.012, w)
      this.sparkMesh.setMatrixAt(i, m4.compose(s.p, q, sc))
      this.sparkMesh.setColorAt(i, col.copy(HOT).lerp(EMBER, Math.min(1, k * 1.4)))
    })
    this.sparkMesh.count = this.sparkList.length
    this.sparkMesh.instanceMatrix.needsUpdate = true
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true
  }

  private updatePuffs(dt: number): void {
    for (let i = this.puffList.length - 1; i >= 0; i--) {
      const p = this.puffList[i]
      p.age += dt
      if (p.age >= p.delay + p.life) {
        this.puffList[i] = this.puffList[this.puffList.length - 1]
        this.puffList.pop()
        continue
      }
      if (p.age < p.delay) continue
      p.vel.multiplyScalar(Math.max(0, 1 - (p.fire ? 2.5 : 0.6) * dt))
      p.vel.y += (p.fire ? 1.5 : 0.8) * dt
      p.p.addScaledVector(p.vel, dt)
    }
    this.puffList.forEach((p, i) => {
      const k = Math.max(0, (p.age - p.delay) / p.life)
      const grow = p.from + (p.to - p.from) * (1 - (1 - k) * (1 - k))
      const shrink = p.age < p.delay ? 0 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1
      q.setFromEuler(new THREE.Euler(p.age * 0.7, p.age * 0.5, 0))
      this.puffMesh.setMatrixAt(i, m4.compose(p.p, q, sc.setScalar(grow * shrink)))
      if (p.fire) col.copy(FIRE).lerp(FIRE_END, Math.min(1, k * 1.6)).lerp(SMOKE, Math.max(0, k - 0.6) / 0.4)
      else col.copy(SMOKE).multiplyScalar(1 + 0.6 * (1 - k))
      this.puffMesh.setColorAt(i, col)
    })
    this.puffMesh.count = this.puffList.length
    this.puffMesh.instanceMatrix.needsUpdate = true
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true
  }
}
