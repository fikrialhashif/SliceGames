import * as THREE from 'three'
import type { SliceWorld } from '../slicing/applySwipe'
import { replaceMesh, splitTarget } from '../slicing/applySwipe'
import { punchHole } from '../slicing/holeMesh'
import type { Cuttable, Vec2 } from '../types'

/** Shots a building/apartment takes (craters) before it breaks at the last hit. */
export const HITS_TO_BREAK: Record<string, number> = { building: 3, apartment: 4 }
const CRATER_RADIUS: Record<string, number> = { building: 1.1, apartment: 1.25 }
const KNOCK_SPEED = 10
const KNOCK_LIFT = 4
const BREAK_TILT = 0.25

/** `normal`: world-space normal of the surface hit (faces the shooter). */
export type Hit = { target: Cuttable; point: THREE.Vector3; dir: THREE.Vector3; normal: THREE.Vector3 }
export type HitEffect = 'hole' | 'break' | 'knock' | 'ground'
export type HitResult = { effect: HitEffect; point: THREE.Vector3; color: THREE.Color; size: number; kind: string }

const ray = new THREE.Raycaster()

/** First object (cuttable, or the ground) along the aim ray, within maxDist. */
export function findHit(camera: THREE.Camera, aim: Vec2, objects: Cuttable[], maxDist: number): Hit | null {
  ray.setFromCamera(new THREE.Vector2(aim.x, aim.y), camera)
  ray.far = maxDist
  const live = objects.filter((o) => o.cuttable || o.mesh.userData.kind === 'ground')
  const hits = ray.intersectObjects(
    live.map((o) => o.mesh),
    false,
  )
  if (hits.length === 0) return null
  const h = hits[0]
  const target = live.find((o) => o.mesh === h.object)!
  const normal = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : ray.ray.direction.clone().negate()
  if (normal.dot(ray.ray.direction) > 0) normal.negate()
  return { target, point: h.point.clone(), dir: ray.ray.direction.clone(), normal }
}

function colorOf(mesh: THREE.Mesh): THREE.Color {
  const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return ((m as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x888888)).clone()
}

/**
 * Apply a bullet hit: buildings get a crater and break at the last hit once
 * they took HITS_TO_BREAK shots; trees fall at once; cars, props and falling
 * pieces are knocked flying (a driving car leaves the traffic); the ground
 * only shows the impact.
 */
export function applyHit(w: SliceWorld, hit: Hit, tSec: number): HitResult {
  const { target, point, dir } = hit
  const mesh = target.mesh
  const kind = String(mesh.userData.kind)
  const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).length()
  const result = (effect: HitEffect): HitResult => ({ effect, point: point.clone(), color: colorOf(mesh), size, kind })
  if (!target.cuttable) return result('ground')

  const flat = dir.clone().setY(0)
  if (flat.lengthSq() > 1e-9) flat.normalize()

  if (target.dynamic) {
    w.physics.push(mesh, dir.clone().multiplyScalar(KNOCK_SPEED * 0.6), point)
    return result('knock')
  }
  const breakAt = () => {
    const normal = new THREE.Vector3(0, 1, 0).addScaledVector(flat, -BREAK_TILT).normalize()
    return splitTarget(w, target, new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point), flat, tSec)
  }
  if (kind === 'building' || kind === 'apartment') {
    const hits = (mesh.userData.hits ?? 0) + 1
    if (hits >= (HITS_TO_BREAK[kind] ?? 3) && breakAt()) return result('break')
    const holed = punchHole(mesh, point, CRATER_RADIUS[kind] ?? 1)
    if (holed) replaceMesh(w, target, holed)
    target.mesh.userData.hits = hits
    return result('hole')
  }
  if (kind === 'tree') return result(breakAt() ? 'break' : 'knock')

  // cars and street props: off their base and flying
  mesh.userData.moving = false
  target.dynamic = true
  w.physics.addDynamic(mesh)
  w.physics.push(mesh, dir.clone().multiplyScalar(KNOCK_SPEED).add(new THREE.Vector3(0, KNOCK_LIFT, 0)), point)
  w.pieces.add(mesh, tSec)
  return result('knock')
}
