import * as THREE from 'three'

const LIFE_S = 0.6
const TRAVEL = 26
const GROW = 34

/** Hentak's visible shockwave: a pale ring that races ahead, widening and fading. */
export class ShockwaveFx {
  readonly ring: THREE.Mesh
  private age = Infinity
  private strength = 1
  private readonly from = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1, 96),
      new THREE.MeshBasicMaterial({
        color: 0xd8ecff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    )
    this.ring.visible = false
    this.ring.frustumCulled = false
    scene.add(this.ring)
  }

  spawn(eye: THREE.Vector3, forward: THREE.Vector3, strength: number): void {
    this.from.copy(eye)
    this.dir.copy(forward).normalize()
    this.strength = strength
    this.age = 0
    this.ring.visible = true
    this.update(0)
  }

  /** Show or hide it (for compiling its shader up front). */
  warmUp(on: boolean): void {
    this.ring.visible = on
    if (!on) this.age = Infinity
  }

  update(dt: number): void {
    if (this.age === Infinity) return
    this.age += dt
    const x = this.age / LIFE_S
    if (x >= 1) {
      this.age = Infinity
      this.ring.visible = false
      return
    }
    const e = 1 - (1 - x) ** 3
    this.ring.position.copy(this.from).addScaledVector(this.dir, 4 + TRAVEL * e)
    this.ring.lookAt(this.ring.position.clone().add(this.dir))
    this.ring.scale.setScalar(1 + GROW * e * (0.6 + 0.4 * this.strength))
    ;(this.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - x) ** 2
  }
}
