import * as THREE from 'three'
import type { SliceWorld } from '../slicing/applySwipe'

/** Reach of the Hentak shockwave (m). */
export const PUSH_RANGE = 45
/** Half-angle of its cone ahead (cos); anything closer than POINT_BLANK is hit whatever the angle. */
const CONE_COS = Math.cos(THREE.MathUtils.degToRad(35))
const POINT_BLANK = 5
/** Outward and upward speed (m/s) at full strength, point blank. */
const SHOVE_SPEED = 32
const SHOVE_LIFT = 9
/** At strength × falloff k, standing things up to TEAR_SIZE × k across (m, box diagonal) are torn loose. */
const TEAR_SIZE = 80
/** Most bodies shoved by one push (nearest first). */
const MAX_SHOVED = 25

export type Shoved = { kind: string; point: THREE.Vector3; size: number; torn: boolean }

const box = new THREE.Box3()
const sizeV = new THREE.Vector3()

/**
 * Hentak: a cone-shaped shockwave from `eye` along `forward` (flattened).
 * Standing things small enough for the hit's strength are torn loose; every
 * loose thing in the cone is shoved away and up, nearer ones harder.
 */
export function shockwave(w: SliceWorld, eye: THREE.Vector3, forward: THREE.Vector3, strength: number, tSec: number): Shoved[] {
  const fwd = forward.clone().setY(0)
  if (fwd.lengthSq() < 1e-9) return []
  fwd.normalize()
  const hits: { o: SliceWorld['objects'][number]; center: THREE.Vector3; away: THREE.Vector3; d: number; size: number }[] = []
  for (const o of w.objects) {
    if (!o.cuttable || o.mesh.userData.kind === 'ground' || o.mesh.parent === null) continue
    box.setFromObject(o.mesh)
    const center = box.getCenter(new THREE.Vector3())
    const away = center.clone().sub(eye).setY(0)
    const d = away.length()
    if (d > PUSH_RANGE) continue
    away.divideScalar(Math.max(d, 1e-6))
    if (d > POINT_BLANK && away.dot(fwd) < CONE_COS) continue
    hits.push({ o, center, away, d, size: box.getSize(sizeV).length() })
  }
  hits.sort((a, b) => a.d - b.d)
  const out: Shoved[] = []
  for (const h of hits) {
    if (out.length >= MAX_SHOVED) break
    const k = strength * (1 - h.d / PUSH_RANGE)
    const { o } = h
    const torn = !o.dynamic
    if (torn) {
      if (h.size > TEAR_SIZE * k) continue
      o.dynamic = true
      o.mesh.userData.moving = false
      w.physics.addDynamic(o.mesh)
      w.pieces.add(o.mesh, tSec)
    }
    // Along the cone, spread a little outward, and lifted; pushed above the middle so tall things topple.
    const dir = fwd.clone().lerp(h.away, 0.5).normalize()
    const dv = dir.multiplyScalar(SHOVE_SPEED * k).add(new THREE.Vector3(0, SHOVE_LIFT * k, 0))
    w.physics.push(o.mesh, dv, h.center.clone().add(new THREE.Vector3(0, h.size * 0.15, 0)))
    out.push({ kind: String(o.mesh.userData.kind ?? 'piece'), point: h.center.clone().setY(0), size: h.size, torn })
  }
  return out
}

/** Landing slam: reach (m), the largest thing it throws (m, box diagonal), and its outward / upward speed (m/s). */
export const STOMP_RADIUS = 9
const STOMP_MAX_SIZE = 7
const STOMP_SPEED = 12
const STOMP_LIFT = 8
/** Never thrown by a slam, however small a piece of them is. */
const STOMP_SKIP = new Set(['ground', 'building', 'apartment', 'crane', 'ship', 'sea'])

/**
 * Hentakan: a ring-shaped slam where the player lands. Light things (cars, trees, street props, loose pieces)
 * within {@link STOMP_RADIUS} are torn loose and thrown outward and up, nearer ones harder; buildings stand.
 */
export function stompWave(w: SliceWorld, at: THREE.Vector3, tSec: number): Shoved[] {
  const out: Shoved[] = []
  for (const o of w.objects) {
    const kind = String(o.mesh.userData.kind ?? 'piece')
    if (!o.cuttable || STOMP_SKIP.has(kind) || o.mesh.parent === null) continue
    box.setFromObject(o.mesh)
    const center = box.getCenter(new THREE.Vector3())
    const away = center.clone().sub(at).setY(0)
    const d = away.length()
    const size = box.getSize(sizeV).length()
    if (d > STOMP_RADIUS || size > STOMP_MAX_SIZE) continue
    if (d > 1e-6) away.divideScalar(d)
    else away.set(0, 0, -1)
    const k = 1 - 0.6 * (d / STOMP_RADIUS)
    const torn = !o.dynamic
    if (torn) {
      o.dynamic = true
      o.mesh.userData.moving = false
      w.physics.addDynamic(o.mesh)
      w.pieces.add(o.mesh, tSec)
    }
    w.physics.push(o.mesh, away.multiplyScalar(STOMP_SPEED * k).setY(STOMP_LIFT * k), center)
    out.push({ kind, point: center.setY(0), size, torn })
    if (out.length >= MAX_SHOVED) break
  }
  return out
}
