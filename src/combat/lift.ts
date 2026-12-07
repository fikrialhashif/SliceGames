import * as THREE from 'three'
import type { SliceWorld } from '../slicing/applySwipe'
import type { Cuttable } from '../types'

/** How far (m) a thing can be grabbed from. */
export const GRAB_RANGE = 90
/** A grabbed thing is carried at this distance range from the eye (m): far ones are pulled in. */
const CARRY_MIN = 10
const CARRY_MAX = 40
/** Clearance (m) kept between the held thing and the ground. */
const LIFT_CLEARANCE = 1.5
/** Spring toward the hand's aim (1/s²) and its damping (1/s): snappy but not wobbly. */
const SPRING = 30
const DAMPING = 2 * Math.sqrt(SPRING)
const MAX_ACCEL = 140
/** Extra fling on letting go, as a fraction of the current speed. */
const THROW_BOOST = 0.6
const GRAVITY_UP = new THREE.Vector3(0, 9.81, 0)

/**
 * Angkat: hold one thing with the mind. Grabbing tears a standing thing loose;
 * while held it is sprung toward the point the hand aims at (kept off the
 * ground), and letting go throws it on with its speed.
 */
export class Telekinesis {
  held: Cuttable | null = null
  private readonly w: SliceWorld
  private distance = CARRY_MIN
  private readonly local = new THREE.Vector3()
  private halfSize = 1
  private readonly center = new THREE.Vector3()
  private readonly target = new THREE.Vector3()
  private readonly acc = new THREE.Vector3()

  constructor(w: SliceWorld) {
    this.w = w
  }

  /** Take hold of `target` (hit at `point`); null if it cannot be held. */
  grab(target: Cuttable, point: THREE.Vector3, eye: THREE.Vector3): { torn: boolean; size: number } | null {
    const { w } = this
    const mesh = target.mesh
    if (!target.cuttable || mesh.userData.kind === 'ground' || !w.objects.includes(target)) return null
    this.release(0, false)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const bb = mesh.geometry.boundingBox!
    this.local.copy(bb.getCenter(new THREE.Vector3())).multiply(mesh.scale)
    const size = bb.getSize(new THREE.Vector3()).multiply(mesh.scale)
    this.halfSize = 0.5 * Math.max(size.x, size.y, size.z)
    this.distance = THREE.MathUtils.clamp(point.distanceTo(eye), CARRY_MIN, CARRY_MAX)
    const torn = !target.dynamic
    if (torn) {
      target.dynamic = true
      mesh.userData.moving = false
      w.physics.addDynamic(mesh)
    }
    // Held things never fade out.
    w.pieces.forget(mesh)
    this.held = target
    return { torn, size: size.length() }
  }

  /** Carry toward the point `distance` along the aim ray (eye + dir); call every frame before the physics step. */
  hold(eye: THREE.Vector3, dir: THREE.Vector3, dt: number): void {
    const h = this.held
    if (!h) return
    const { w } = this
    if (!w.objects.includes(h) || h.mesh.parent === null) {
      this.held = null
      return
    }
    const mesh = h.mesh
    this.center.copy(this.local).applyQuaternion(mesh.quaternion).add(mesh.position)
    this.target.copy(eye).addScaledVector(dir, this.distance)
    this.target.y = Math.max(this.target.y, this.halfSize + LIFT_CLEARANCE)
    const v = w.physics.velocity(mesh) ?? new THREE.Vector3()
    this.acc.subVectors(this.target, this.center).multiplyScalar(SPRING).addScaledVector(v, -DAMPING)
    if (this.acc.length() > MAX_ACCEL) this.acc.setLength(MAX_ACCEL)
    w.physics.accelerate(mesh, this.acc.add(GRAVITY_UP), dt)
    w.physics.dampSpin(mesh, Math.exp(-3 * dt))
  }

  /** Let go: the thing flies on (boosted) and ages like any loose piece. Returns what was held. */
  release(tSec: number, fling = true): Cuttable | null {
    const h = this.held
    this.held = null
    if (!h || !this.w.objects.includes(h)) return null
    const { w } = this
    if (fling) {
      const v = w.physics.velocity(h.mesh)
      if (v) w.physics.push(h.mesh, v.multiplyScalar(THROW_BOOST), this.center.copy(this.local).applyQuaternion(h.mesh.quaternion).add(h.mesh.position))
    }
    w.pieces.add(h.mesh, tSec)
    return h
  }
}
