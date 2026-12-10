import * as THREE from 'three'
import { energyTint } from '../fx/palette'

/**
 * The caster seen from outside, for cutscenes only (play is first person): an original hooded, cloaked
 * figure in simple shapes, dark against the sky, with hands glowing in the energy colour.
 */

const BODY = new THREE.MeshStandardMaterial({ color: 0x17121f, roughness: 0.85, metalness: 0.05 })
const TRIM = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.7, 0.2) }))
const GLOW = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.9) }))
const HALO = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }))

const SHOULDER_Y = 1.42
const SHOULDER_X = 0.22
const ARM = 0.62

export class Silhouette {
  readonly group = new THREE.Group()
  private readonly arms: THREE.Group[] = []
  private readonly handMeshes: THREE.Mesh[] = []

  constructor(scene: THREE.Scene) {
    const g = this.group
    // Cloak: a long cone flaring to the ground, a narrower torso over it.
    const cloak = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 1.35, 18, 1), BODY)
    cloak.position.y = 0.675
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 14), BODY)
    torso.position.y = 1.28
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.015, 6, 40).rotateX(Math.PI / 2), TRIM)
    hem.position.y = 0.04
    // Hooded head.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), BODY)
    head.position.y = 1.64
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.42, 16), BODY)
    hood.position.set(0, 1.72, 0.03)
    hood.rotation.x = -0.18
    g.add(cloak, torso, hem, head, hood)
    // Arms: pivot at the shoulder, hanging down (−y) when lowered.
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.position.set(side * SHOULDER_X, SHOULDER_Y, 0)
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, ARM, 10).translate(0, -ARM / 2, 0), BODY)
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), GLOW)
      hand.position.y = -ARM - 0.03
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), HALO)
      hand.add(halo)
      pivot.add(sleeve, hand)
      g.add(pivot)
      this.arms.push(pivot)
      this.handMeshes.push(hand)
    }
    for (const m of [cloak, torso, head, hood]) m.castShadow = true
    g.visible = false
    scene.add(g)
  }

  /** Stand where the eye is (on the ground), facing along `forward`; `raise` 0 (hands at the chest) .. 1 (up to the sky). */
  show(eye: THREE.Vector3, forward: THREE.Vector3, raise: number): void {
    const g = this.group
    g.visible = true
    g.position.set(eye.x, 0, eye.z)
    g.rotation.set(0, Math.atan2(forward.x, forward.z), 0)
    const r = Math.min(1, Math.max(0, raise))
    // Lowered: forearms forward at chest height; raised: up and forward, spread a little.
    const pitch = THREE.MathUtils.lerp(1.15, 2.6, r)
    this.arms.forEach((a, i) => {
      const side = i === 0 ? -1 : 1
      a.rotation.set(-pitch, 0, side * THREE.MathUtils.lerp(0.05, 0.35, r), 'YXZ')
    })
    g.updateMatrixWorld(true)
  }

  hide(): void {
    this.group.visible = false
  }

  /** Midpoint of the hands (world), where the summoned light gathers. */
  hands(): THREE.Vector3 {
    const a = this.handMeshes[0].getWorldPosition(new THREE.Vector3())
    return a.lerp(this.handMeshes[1].getWorldPosition(new THREE.Vector3()), 0.5)
  }
}
