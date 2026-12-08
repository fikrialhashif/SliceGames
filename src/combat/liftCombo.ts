import * as THREE from 'three'
import type { SliceWorld } from '../slicing/applySwipe'
import type { Cuttable } from '../types'

/** After letting go with Alzar Lumen, a palm push within this time (s) launches the thing. */
export const COMBO_WINDOW_S = 0.5
/** Launch speed (m/s): base plus extra at full push strength. */
const LAUNCH_SPEED = 55
const LAUNCH_EXTRA = 40
/** Slight upward aim so it flies flat over its range. */
const LAUNCH_LIFT = 0.04
/** A launch stops wrecking after this long (s) or once slower than SPENT_SPEED (m/s). */
const FLY_S = 2.5
const SPENT_SPEED = 8
/** Standing things up to this size (m, box diagonal) are torn loose by the impact. */
const TEAR_SIZE = 100
/** Share of the projectile's speed handed to what it hits, plus a little lift (m/s). */
const KNOCK_SHARE = 0.55
const KNOCK_LIFT = 4
/** The projectile keeps this much of its speed after each hit. */
const KEEP_AFTER_HIT = 0.75
/** Most things one launch can knock away. */
const MAX_HITS = 12
/** Only things whose origin is this close (m, squared) are checked each frame. */
const NEAR_SQ = 100 * 100

export type ComboHit = { kind: string; point: THREE.Vector3; size: number; torn: boolean }

const pBox = new THREE.Box3()
const oBox = new THREE.Box3()
const sizeV = new THREE.Vector3()

/**
 * Alzar Lumen + Golpe Ventis: a thing just let go of can be hit by a palm push
 * within COMBO_WINDOW_S, launching it as a wrecking projectile along the view.
 */
export class LiftCombo {
  private last: { obj: Cuttable; t: number } | null = null
  private shot: { obj: Cuttable; until: number; hit: Set<Cuttable> } | null = null

  /** A launched thing is still flying and wrecking. */
  get flying(): boolean {
    return this.shot !== null
  }

  /** Alzar Lumen just let go of `obj`. */
  thrown(obj: Cuttable | null, t: number): void {
    this.last = obj ? { obj, t } : null
  }

  /** A push now would launch the thing just let go of. */
  ready(t: number): boolean {
    return this.last !== null && t - this.last.t <= COMBO_WINDOW_S
  }

  /** Launch the thing just let go of along `dir` (strength 0..1); null if the window has passed. */
  launch(w: SliceWorld, dir: THREE.Vector3, strength: number, t: number): Cuttable | null {
    const last = this.last
    this.last = null
    if (!last || t - last.t > COMBO_WINDOW_S) return null
    const { obj } = last
    if (!w.objects.includes(obj) || obj.mesh.parent === null) return null
    const v = w.physics.velocity(obj.mesh)
    if (!v) return null
    // Fly from the eye's line toward where the view points, so it goes where the player looks.
    const aim = dir.clone().normalize()
    aim.y += LAUNCH_LIFT
    aim.normalize()
    const want = aim.multiplyScalar(LAUNCH_SPEED + LAUNCH_EXTRA * Math.min(1, Math.max(0, strength)))
    pBox.setFromObject(obj.mesh)
    w.physics.push(obj.mesh, want.sub(v), pBox.getCenter(new THREE.Vector3()))
    w.physics.dampSpin(obj.mesh, 0.2)
    this.shot = { obj, until: t + FLY_S, hit: new Set([obj]) }
    return obj
  }

  /** Each frame after the physics step: what the flying thing has just knocked away. */
  update(w: SliceWorld, t: number): ComboHit[] {
    const s = this.shot
    if (!s) return []
    const v = w.physics.velocity(s.obj.mesh)
    if (!v || t > s.until || !w.objects.includes(s.obj) || v.length() < SPENT_SPEED || s.hit.size > MAX_HITS) {
      this.shot = null
      return []
    }
    pBox.setFromObject(s.obj.mesh).expandByScalar(1 + v.length() / 60)
    const out: ComboHit[] = []
    const at = s.obj.mesh.position
    for (const o of w.objects) {
      if (s.hit.has(o) || !o.cuttable || o.mesh.userData.kind === 'ground' || o.mesh.parent === null) continue
      // Cheap skip for far things before measuring their box.
      if (o.mesh.position.distanceToSquared(at) > NEAR_SQ) continue
      oBox.setFromObject(o.mesh)
      if (!oBox.intersectsBox(pBox)) continue
      const size = oBox.getSize(sizeV).length()
      s.hit.add(o)
      const torn = !o.dynamic
      if (torn) {
        if (size > TEAR_SIZE) continue
        o.dynamic = true
        o.mesh.userData.moving = false
        w.physics.addDynamic(o.mesh)
        w.pieces.add(o.mesh, t)
      }
      const center = oBox.getCenter(new THREE.Vector3())
      const dv = v.clone().multiplyScalar(KNOCK_SHARE).add(new THREE.Vector3(0, KNOCK_LIFT, 0))
      w.physics.push(o.mesh, dv, center.clone().add(new THREE.Vector3(0, size * 0.15, 0)))
      out.push({ kind: String(o.mesh.userData.kind ?? 'piece'), point: center.setY(0), size, torn })
    }
    if (out.length > 0) w.physics.push(s.obj.mesh, v.multiplyScalar(KEEP_AFTER_HIT - 1), pBox.getCenter(new THREE.Vector3()))
    return out
  }
}
