import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import type { Meteor } from './astral'

/** Seconds from appearing in the sky to hitting the ground. */
export const FALL_S = 0.85
/** Start height (m), and how far beyond the landing spot (away from the caster) a meteor starts. */
const SKY_Y = 80
const BACK = 110
const SIDE = 18

const coreGeo = new THREE.IcosahedronGeometry(1.6, 2)
const glowGeo = new THREE.IcosahedronGeometry(4, 2)
// Unit-length tail hanging behind the meteor (local +y), scaled to its speed.
const tailGeo = new THREE.CylinderGeometry(3.2, 0.2, 1, 12, 1, true).translate(0, 0.5, 0)
const tailCoreGeo = new THREE.CylinderGeometry(1, 0.05, 1, 8, 1, true).translate(0, 0.5, 0)

type Falling = { group: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; start: number; landed: boolean }
const UP = new THREE.Vector3(0, 1, 0)

/** Lluvia Astral's meteors: glowing rocks with long tails, in the energy colour, streaking down onto planned spots. */
export class AstralFx {
  private readonly list: Falling[] = []
  private readonly core = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4, 2) }))
  private readonly glow = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.55, depthWrite: false }))
  private readonly tail = energyTint.trackMaterial(
    new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
  )
  private readonly tailCore = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2), transparent: true, opacity: 0.8, depthWrite: false }))
  private readonly scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  get active(): boolean {
    return this.list.length > 0
  }

  /**
   * Start a rain at `t` (s); each meteor shows up `delay` later and streaks down onto its spot, from `from[i]`
   * (its sky rune) when given, else from beyond the spot as seen from `eye`.
   */
  launch(plan: readonly Meteor[], t: number, eye: THREE.Vector3 = new THREE.Vector3(), from?: readonly THREE.Vector3[]): void {
    plan.forEach((m, i) => {
      const group = new THREE.Group()
      const tail = new THREE.Mesh(tailGeo, this.tail)
      const tailCore = new THREE.Mesh(tailCoreGeo, this.tailCore)
      group.add(new THREE.Mesh(glowGeo, this.glow), new THREE.Mesh(coreGeo, this.core), tail, tailCore)
      group.visible = false
      group.renderOrder = 20
      const away = new THREE.Vector3(m.at.x - eye.x, 0, m.at.z - eye.z)
      if (away.lengthSq() < 1e-6) away.set(0, 0, -1)
      away.normalize()
      const side = new THREE.Vector3(-away.z, 0, away.x).multiplyScalar(SIDE * Math.sin(m.delay * 7.1))
      const start = from?.[i]?.clone() ?? m.at.clone().addScaledVector(away, BACK).add(side).setY(m.at.y + SKY_Y)
      this.scene.add(group)
      this.list.push({ group, from: start, to: m.at.clone(), start: t + m.delay, landed: false })
    })
  }

  /** Move the meteors; returns where any landed this frame. */
  update(t: number): THREE.Vector3[] {
    const landed: THREE.Vector3[] = []
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]
      const k = (t - f.start) / FALL_S
      if (k < 0) continue
      if (k >= 1) {
        landed.unshift(f.to.clone())
        this.scene.remove(f.group)
        this.list.splice(i, 1)
        continue
      }
      // Speeding up as it falls.
      const e = k * k
      f.group.visible = true
      f.group.position.lerpVectors(f.from, f.to, e)
      const back = f.from.clone().sub(f.to).normalize()
      f.group.quaternion.setFromUnitVectors(UP, back)
      const len = 30 + 50 * k
      for (const c of f.group.children.slice(2)) c.scale.set(1, len, 1)
    }
    return landed
  }

  /** Meteor positions (for tests). */
  positions(): THREE.Vector3[] {
    return this.list.map((f) => f.group.position)
  }

  clear(): void {
    for (const f of this.list) this.scene.remove(f.group)
    this.list.length = 0
  }
}
