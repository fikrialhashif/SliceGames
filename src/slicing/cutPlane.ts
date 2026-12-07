import * as THREE from 'three'
import { MAX_TARGETS_PER_SWIPE, SLICE_REACH, SWIPE_WEDGE_MARGIN_RAD } from '../config'
import type { Cuttable, Landmark, Swipe, Vec2 } from '../types'

/** MediaPipe normalized image coords → mirrored screen NDC (−1..1, +y up). */
export function toScreen(lm: Landmark): Vec2 {
  return { x: -(lm.x * 2 - 1), y: -(lm.y * 2 - 1) }
}

/** World-space direction from the camera through an NDC point. */
function rayDir(camera: THREE.PerspectiveCamera, p: Vec2): THREE.Vector3 {
  const origin = camera.getWorldPosition(new THREE.Vector3())
  return new THREE.Vector3(p.x, p.y, -1).unproject(camera).sub(origin).normalize()
}

/** Plane through the camera position that contains both swipe rays; null if degenerate. */
export function buildCutPlane(camera: THREE.PerspectiveCamera, s: Swipe): THREE.Plane | null {
  camera.updateMatrixWorld()
  const a = rayDir(camera, s.from)
  const b = rayDir(camera, s.to)
  const n = new THREE.Vector3().crossVectors(a, b)
  if (n.lengthSq() < 1e-10) return null
  n.normalize()
  return new THREE.Plane().setFromNormalAndCoplanarPoint(n, camera.getWorldPosition(new THREE.Vector3()))
}

/**
 * Cut plane for the object at `through` (a point on the drawn line at that
 * object's depth): it holds the drawn line's direction and the view direction,
 * so a level line cuts level wherever it is drawn instead of tilting toward the
 * eye. Null for a zero-length line.
 */
export function cutPlaneAt(camera: THREE.PerspectiveCamera, s: Swipe, through: THREE.Vector3): THREE.Plane | null {
  camera.updateMatrixWorld()
  const line = rayDir(camera, s.to).sub(rayDir(camera, s.from))
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const n = new THREE.Vector3().crossVectors(line, forward)
  if (n.lengthSq() < 1e-12) return null
  return new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), through)
}

/**
 * Cuttable objects that the swipe actually crosses: bbox straddles the plane,
 * centre within `reach` and in front of the camera, and the bbox's angular
 * extent (measured inside the cut plane) overlaps the swipe's from→to wedge.
 * Nearest first, at most `max`.
 */
export function pickTargets(
  plane: THREE.Plane,
  s: Swipe,
  camera: THREE.PerspectiveCamera,
  objects: Cuttable[],
  reach = SLICE_REACH,
  max = MAX_TARGETS_PER_SWIPE,
): Cuttable[] {
  camera.updateMatrixWorld()
  const camPos = camera.getWorldPosition(new THREE.Vector3())
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const n = plane.normal
  const a = rayDir(camera, s.from).projectOnPlane(n).normalize()
  const b = rayDir(camera, s.to).projectOnPlane(n).normalize()
  const angleOf = (v: THREE.Vector3) => Math.atan2(n.dot(new THREE.Vector3().crossVectors(a, v)), a.dot(v))
  const wedgeEnd = angleOf(b)
  const lo = Math.min(0, wedgeEnd) - SWIPE_WEDGE_MARGIN_RAD
  const hi = Math.max(0, wedgeEnd) + SWIPE_WEDGE_MARGIN_RAD

  const hits: { o: Cuttable; d: number }[] = []
  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  const corner = new THREE.Vector3()
  for (const o of objects) {
    if (!o.cuttable) continue
    box.setFromObject(o.mesh)
    if (box.isEmpty() || !plane.intersectsBox(box)) continue
    box.getCenter(centre)
    const d = centre.distanceTo(camPos)
    if (d > reach) continue
    if (corner.copy(centre).sub(camPos).dot(forward) <= 0) continue
    let min = Infinity
    let max_ = -Infinity
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      corner.sub(camPos).projectOnPlane(n)
      if (corner.lengthSq() < 1e-12) continue
      const ang = angleOf(corner.normalize())
      min = Math.min(min, ang)
      max_ = Math.max(max_, ang)
    }
    if (max_ < lo || min > hi) continue
    hits.push({ o, d })
  }
  hits.sort((p, q) => p.d - q.d)
  return hits.slice(0, max).map((h) => h.o)
}
