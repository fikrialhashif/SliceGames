import * as THREE from 'three'
import { PUSH_APART_SPEED, SLICE_PUSH_SPEED } from '../config'
import type { PhysicsWorld } from '../physics/world'
import type { Cuttable, Swipe } from '../types'
import { disposeOutline } from '../world/highlight'
import { buildCutPlane, cutPlaneAt, pickTargets } from './cutPlane'
import { decideFall } from './fallRules'
import type { PieceManager } from './pieceManager'
import { sliceMesh } from './sliceMesh'

export type SliceWorld = {
  scene: THREE.Scene
  physics: PhysicsWorld
  objects: Cuttable[]
  pieces: PieceManager
}

/** Take a mesh out of scene, physics and the object list (and optionally the piece manager). */
function detach(w: SliceWorld, mesh: THREE.Mesh, forgetPiece: boolean): void {
  w.scene.remove(mesh)
  w.physics.remove(mesh)
  const i = w.objects.findIndex((c) => c.mesh === mesh)
  if (i >= 0) w.objects.splice(i, 1)
  if (forgetPiece) w.pieces.forget(mesh)
  disposeOutline(mesh)
  if (mesh.userData.ownMaterials) for (const m of mesh.material as THREE.Material[]) m.dispose()
  mesh.geometry.dispose()
}

/**
 * Set a piece's opacity (0..1), first giving it private transparent copies of
 * its materials. A fading piece is no longer cuttable.
 */
export function fadePiece(w: SliceWorld, mesh: THREE.Mesh, k: number): void {
  if (!mesh.userData.ownMaterials) {
    const o = w.objects.find((c) => c.mesh === mesh)
    if (o) o.cuttable = false
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mesh.material = mats.map((m) => {
      const c = m.clone()
      c.transparent = true
      return c
    })
    mesh.userData.ownMaterials = true
  }
  for (const m of mesh.material as THREE.Material[]) m.opacity = k
}

/**
 * Fading pieces use transparent material copies, a separate shader variant.
 * Compiling it at start and keeping this one material forever stops the
 * shader from being freed after the last fade and recompiled at the next.
 */
const FADE_KEEPER = new THREE.MeshStandardMaterial({ flatShading: true, transparent: true, opacity: 0.5 })
const keeperTex = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
})()
// Facade pieces (window map + lit-window glow map, smooth) are their own variant.
const FADE_KEEPER_TEXTURED = new THREE.MeshStandardMaterial({
  transparent: true,
  opacity: 0.5,
  map: keeperTex,
  emissive: 0xffffff,
  emissiveMap: keeperTex,
})
// Walls, roofs and their caps are smooth-shaded (real face normals).
const FADE_KEEPER_SMOOTH = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 })
const FADE_KEEPERS = [FADE_KEEPER, FADE_KEEPER_TEXTURED, FADE_KEEPER_SMOOTH]

/** Mesh with the fading-piece shader variants (plain + textured), for warming shaders up. */
export function fadeWarmUpSample(): THREE.Mesh {
  // BoxGeometry has one group per face (materialIndex 0..5): faces 0..2 use the keepers.
  return new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), FADE_KEEPERS)
}

/** Swap a static object's mesh for `mesh` (e.g. after a crater), keeping its entry, data and shadows. */
export function replaceMesh(w: SliceWorld, entry: Cuttable, mesh: THREE.Mesh): void {
  const old = entry.mesh
  mesh.userData = { ...old.userData }
  mesh.castShadow = old.castShadow
  mesh.receiveShadow = old.receiveShadow
  w.scene.remove(old)
  w.physics.remove(old)
  disposeOutline(old)
  old.geometry.dispose()
  entry.mesh = mesh
  w.scene.add(mesh)
  w.physics.addStatic(mesh)
}

/** Remove an expired/overflow piece everywhere (PieceManager's onRemove). */
export function removePiece(w: SliceWorld, mesh: THREE.Mesh): void {
  detach(w, mesh, false)
}

/**
 * Cut every object the swipe covers: replace it by its two halves, keep a half
 * resting on the ground static, let the rest fall (pushed apart when both
 * halves stand). Returns the number of objects cut.
 */
export type CutInfo = {
  point: THREE.Vector3
  color: THREE.Color
  size: number
  kind: string
  /** Normal of the cut plane. */
  normal: THREE.Vector3
  /** Half the widest span of the object inside the cut plane (m): the size of the cut face. */
  radius: number
}

/** Span of a box of size `size` along unit direction `d`. */
function spanAlong(size: THREE.Vector3, d: THREE.Vector3): number {
  return Math.abs(d.x) * size.x + Math.abs(d.y) * size.y + Math.abs(d.z) * size.z
}

export function applySwipe(
  w: SliceWorld,
  s: Swipe,
  camera: THREE.PerspectiveCamera,
  tSec: number,
  onCut: (c: CutInfo) => void = () => {},
): number {
  const plane = buildCutPlane(camera, s)
  if (!plane) return 0
  // World-space direction of the swipe (from → to), flattened, to knock pieces along it.
  const a = new THREE.Vector3(s.from.x, s.from.y, -1).unproject(camera)
  const b = new THREE.Vector3(s.to.x, s.to.y, -1).unproject(camera)
  const swipeDir = b.sub(a).setY(0)
  if (swipeDir.lengthSq() < 1e-9) swipeDir.set(0, 0, 0)
  else swipeDir.normalize()
  let cut = 0
  const center = new THREE.Vector3()
  for (const target of pickTargets(plane, s, camera, w.objects)) {
    // Cut level/upright through the drawn line at this object's depth, not fanning out from the eye.
    const through = plane.projectPoint(new THREE.Box3().setFromObject(target.mesh).getCenter(center), new THREE.Vector3())
    const own = cutPlaneAt(camera, s, through)
    if ((own && splitTarget(w, target, own, swipeDir, tSec, onCut)) || splitTarget(w, target, plane, swipeDir, tSec, onCut)) cut++
  }
  return cut
}

/**
 * Replace one object by its two halves along `plane`: a half resting on the
 * ground stays static, the rest falls, knocked along `pushDir` (pushed apart
 * when both halves stand). Returns false when the plane misses or only grazes it.
 */
export function splitTarget(
  w: SliceWorld,
  target: Cuttable,
  plane: THREE.Plane,
  pushDir: THREE.Vector3,
  tSec: number,
  onCut: (c: CutInfo) => void = () => {},
): boolean {
  const halves = sliceMesh(target.mesh, plane)
  if (!halves) return false
  const tb = new THREE.Box3().setFromObject(target.mesh)
  const mat = Array.isArray(target.mesh.material) ? target.mesh.material[0] : target.mesh.material
  const size = tb.getSize(new THREE.Vector3())
  // In-plane axes: the horizontal-most one first, then its partner.
  const u = new THREE.Vector3().crossVectors(plane.normal, new THREE.Vector3(0, 1, 0))
  if (u.lengthSq() < 1e-6) u.set(1, 0, 0)
  u.normalize()
  const v = new THREE.Vector3().crossVectors(plane.normal, u).normalize()
  onCut({
    point: plane.projectPoint(tb.getCenter(new THREE.Vector3()), new THREE.Vector3()),
    color: ((mat as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x888888)).clone(),
    size: size.length(),
    kind: target.mesh.userData.kind,
    normal: plane.normal.clone(),
    radius: 0.5 * Math.max(spanAlong(size, u), spanAlong(size, v)),
  })
  detach(w, target.mesh, target.dynamic)
  const boxPos = new THREE.Box3().setFromObject(halves.positive)
  const boxNeg = new THREE.Box3().setFromObject(halves.negative)
  // Halves of a falling piece keep falling (a grounded half would freeze as permanent debris).
  const fall = target.dynamic ? { aDynamic: true, bDynamic: true, pushApart: false } : decideFall(boxPos, boxNeg)
  const parts: [THREE.Mesh, THREE.Box3, boolean, number][] = [
    [halves.positive, boxPos, fall.aDynamic, 1],
    [halves.negative, boxNeg, fall.bDynamic, -1],
  ]
  for (const [mesh, box, dynamic, side] of parts) {
    mesh.userData = { kind: target.mesh.userData.kind }
    mesh.castShadow = target.mesh.castShadow
    mesh.receiveShadow = target.mesh.receiveShadow
    w.scene.add(mesh)
    w.objects.push({ mesh, cuttable: true, dynamic })
    if (!dynamic) {
      w.physics.addStatic(mesh)
      continue
    }
    w.physics.addDynamic(mesh)
    const top = box.getCenter(new THREE.Vector3()).setY(box.max.y)
    const push = pushDir.clone().multiplyScalar(SLICE_PUSH_SPEED)
    if (fall.pushApart) {
      const apart = plane.normal.clone().setY(0)
      if (apart.lengthSq() < 1e-6) apart.set(1, 0, 0)
      push.addScaledVector(apart.normalize(), side * PUSH_APART_SPEED)
    }
    if (push.lengthSq() > 0) w.physics.push(mesh, push, top)
    w.pieces.add(mesh, tSec)
  }
  return true
}
