import * as THREE from 'three'

/** Bolt flight speed (m/s): fast, but you still see it travel. */
export const BOLT_SPEED = 140
const BOLT_LEN = 1.8
const FLASH_LIFE = { muzzle: 0.09, impact: 0.32 }

const CORE = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1.8) })
const GLOW = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.55, depthWrite: false })
const coreGeo = new THREE.CylinderGeometry(0.045, 0.045, BOLT_LEN, 6)
const glowGeo = new THREE.CylinderGeometry(0.16, 0.05, BOLT_LEN * 1.25, 8)
const flashGeo = new THREE.IcosahedronGeometry(1, 1)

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

  constructor(scene: THREE.Scene, max = 12) {
    this.scene = scene
    this.max = max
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
    core.renderOrder = 15
    return core
  }

  private flash(at: THREE.Vector3, size: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.8), transparent: true, depthWrite: false })
    const mesh = new THREE.Mesh(flashGeo, mat)
    mesh.position.copy(at)
    mesh.scale.setScalar(size * 0.4)
    mesh.renderOrder = 16
    this.scene.add(mesh)
    this.flashList.push({ mesh, age: 0, life, size })
  }
}
