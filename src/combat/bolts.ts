import * as THREE from 'three'
import { energyTint } from '../fx/palette'

/** Bolt flight speed (m/s): fast, but you still see it travel. */
export const BOLT_SPEED = 140
const BOLT_LEN = 1.8
const FLASH_LIFE = { muzzle: 0.09, impact: 0.32 }

const CORE = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1.8) }))
const GLOW = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.55, depthWrite: false }))
const coreGeo = new THREE.CylinderGeometry(0.045, 0.045, BOLT_LEN, 6)
const glowGeo = new THREE.CylinderGeometry(0.16, 0.05, BOLT_LEN * 1.25, 8)
const flashGeo = new THREE.IcosahedronGeometry(1, 1)
const TRAIL_MAX = 7
// Tails hang behind the bolt (local −y), unit length, scaled to the distance flown.
const trailGeo = new THREE.CylinderGeometry(0.1, 0.0, 1, 8, 1, true).translate(0, -0.5, 0)
const trailCoreGeo = new THREE.CylinderGeometry(0.035, 0.0, 1, 6, 1, true).translate(0, -0.5, 0)
const TRAIL = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }))
const TRAIL_CORE = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 1), transparent: true, opacity: 0.8, depthWrite: false }))
const HALO = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.18, depthWrite: false }))
const FLASH = energyTint.track(new THREE.Color(3, 1.9, 0.8))
const haloGeo = new THREE.IcosahedronGeometry(0.45, 1)

interface Bolt {
  mesh: THREE.Mesh
  from: THREE.Vector3
  dir: THREE.Vector3
  dist: number
  travelled: number
  onArrive: () => void
}

interface Flash {
  mesh: THREE.Mesh
  age: number
  life: number
  size: number
}

const Y = new THREE.Vector3(0, 1, 0)

/** Glowing energy bolts with a muzzle flash at the finger and an impact flash where they land. */
export class EnergyBolts {
  private readonly scene: THREE.Scene
  private readonly max: number
  private readonly active: Bolt[] = []
  private readonly free: THREE.Mesh[] = []
  private readonly flashList: Flash[] = []

  private readonly onFly: (p: THREE.Vector3) => void

  /** `onFly` gets each bolt's position every update (to shed embers). */
  constructor(scene: THREE.Scene, max = 12, onFly: (p: THREE.Vector3) => void = () => {}) {
    this.scene = scene
    this.max = max
    this.onFly = onFly
  }

  /** Current tail length (m) of the i-th flying bolt. */
  trailLength(i: number): number {
    return (this.active[i].mesh.getObjectByName('trail') as THREE.Mesh).scale.y
  }

  get count(): number {
    return this.active.length
  }

  get flashes(): number {
    return this.flashList.length
  }

  spawn(from: THREE.Vector3, to: THREE.Vector3, onArrive: () => void): void {
    if (this.active.length >= this.max) return
    const mesh = this.free.pop() ?? this.makeBolt()
    const dir = to.clone().sub(from)
    const dist = dir.length()
    dir.divideScalar(dist || 1)
    mesh.quaternion.setFromUnitVectors(Y, dir)
    mesh.position.copy(from)
    mesh.visible = true
    for (const t of mesh.children) if (t.name === 'trail' || t.name === 'trailCore') t.scale.set(1, 0.05, 1)
    this.scene.add(mesh)
    this.active.push({ mesh, from: from.clone(), dir, dist, travelled: 0, onArrive })
  }

  muzzle(at: THREE.Vector3): void {
    this.flash(at, 0.16, FLASH_LIFE.muzzle)
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const b = this.active[i]
      b.travelled += BOLT_SPEED * dt
      if (b.travelled >= b.dist) {
        const end = b.from.clone().addScaledVector(b.dir, b.dist)
        this.active.splice(i, 1)
        this.scene.remove(b.mesh)
        this.free.push(b.mesh)
        this.flash(end, 0.9, FLASH_LIFE.impact)
        b.onArrive()
        continue
      }
      // the bolt's tail starts at the finger, then the whole streak flies
      b.mesh.position.copy(b.from).addScaledVector(b.dir, Math.max(0, b.travelled - BOLT_LEN / 2))
      const tail = Math.min(TRAIL_MAX, Math.max(0.05, b.travelled))
      for (const t of b.mesh.children) if (t.name === 'trail' || t.name === 'trailCore') t.scale.set(1, tail, 1)
      this.onFly(b.mesh.position)
    }
    for (let i = this.flashList.length - 1; i >= 0; i--) {
      const f = this.flashList[i]
      f.age += dt
      if (f.age >= f.life) {
        this.scene.remove(f.mesh)
        ;(f.mesh.material as THREE.Material).dispose()
        this.flashList.splice(i, 1)
        continue
      }
      const k = f.age / f.life
      f.mesh.scale.setScalar(f.size * (0.4 + 1.6 * Math.sqrt(k)))
      ;(f.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k
    }
  }

  positions(): THREE.Vector3[] {
    return this.active.map((b) => b.mesh.position.clone())
  }

  meshes(): THREE.Mesh[] {
    return this.active.map((b) => b.mesh)
  }

  /** Show one bolt and one flash (true) or hide them (false), to compile their shaders up front. */
  warmUp(on: boolean): void {
    if (on) {
      this.spawn(new THREE.Vector3(0, -50, 0), new THREE.Vector3(0, -50, -100), () => {})
      this.flash(new THREE.Vector3(0, -50, 0), 0.1, 10)
    } else {
      this.update(10)
    }
  }

  private makeBolt(): THREE.Mesh {
    const core = new THREE.Mesh(coreGeo, CORE)
    core.add(new THREE.Mesh(glowGeo, GLOW))
    const halo = new THREE.Mesh(haloGeo, HALO)
    halo.scale.set(1, 2.2, 1)
    const trail = new THREE.Mesh(trailGeo, TRAIL)
    trail.name = 'trail'
    const trailCore = new THREE.Mesh(trailCoreGeo, TRAIL_CORE)
    trailCore.name = 'trailCore'
    for (const m of [halo, trail, trailCore]) {
      m.renderOrder = 15
      core.add(m)
    }
    core.renderOrder = 15
    return core
  }

  private flash(at: THREE.Vector3, size: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: FLASH, transparent: true, depthWrite: false })
    const mesh = new THREE.Mesh(flashGeo, mat)
    mesh.position.copy(at)
    mesh.scale.setScalar(size * 0.4)
    mesh.renderOrder = 16
    this.scene.add(mesh)
    this.flashList.push({ mesh, age: 0, life, size })
  }
}
