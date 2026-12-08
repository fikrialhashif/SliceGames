import * as THREE from 'three'
import { removePiece, type SliceWorld } from '../slicing/applySwipe'
import type { Vec2 } from '../types'

/** How far ahead of the eye the hole opens (m). */
export const HOLE_DISTANCE = 26
/** The hole's centre stays between these heights (m). */
export const HOLE_MIN_Y = 7
export const HOLE_MAX_Y = 28
/** Everything within this distance (m) is torn loose and pulled in. */
export const PULL_RADIUS = 45
/** Radius of the black core (m): what reaches it is swallowed. */
export const CORE_RADIUS = 3
/** Most loose bodies pulled at once (the rest wait their turn). */
const MAX_CAUGHT = 30
const SWALLOW_S = 0.5
/** Outward speed (m/s) of the collapse blast at the centre. */
const BLAST_SPEED = 34
/** Ofrenda al Vacío: something thrown in within OFFERING_S (s) of leaving the hand makes the blast heavier… */
export const OFFERING_S = 6
const OFFERING_BOOST = 0.25
export const MAX_BLAST_BOOST = 2
/** …and a heavier blast tears loose standing things this far (m) per offering, up to TEAR_RADIUS_MAX… */
const TEAR_RADIUS_PER = 20
const TEAR_RADIUS_MAX = 45
/** Most things one blast tears loose (nearest first): keeps the physics and the frame time in check. */
const MAX_BLAST_TORN = 30
/** …if no bigger than this (m, box diagonal). */
const TEAR_SIZE = 60

/** Mark a thing as thrown by the player at `tSec` (Alzar Lumen, Mantra Ganda): swallowed soon after, it is an offering. */
export function markOffering(mesh: THREE.Mesh, tSec: number): void {
  mesh.userData.offeredAt = tSec
}

/** Point where the hole opens: HOLE_DISTANCE along the ray through screen point `p`, height clamped. */
export function holeSpot(camera: THREE.PerspectiveCamera, p: Vec2): THREE.Vector3 {
  camera.updateMatrixWorld()
  const eye = camera.getWorldPosition(new THREE.Vector3())
  const dir = new THREE.Vector3(p.x, p.y, 0.5).unproject(camera).sub(eye).normalize()
  const at = eye.addScaledVector(dir, HOLE_DISTANCE)
  at.y = Math.min(HOLE_MAX_Y, Math.max(HOLE_MIN_Y, at.y))
  return at
}

const UP = new THREE.Vector3(0, 1, 0)

/**
 * Acceleration (m/s²) on a body whose offset to the hole is `toHole`: inward,
 * stronger close in (but capped), always enough to lift things off the ground,
 * plus a sideways swirl so debris spirals in.
 */
export function pullAccel(toHole: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const r = toHole.length()
  if (r < 1e-6) return out.set(0, 0, 0)
  const mag = 14 + 900 / (r * r + 4)
  const dir = toHole.clone().divideScalar(r)
  out.copy(dir).multiplyScalar(mag)
  const swirl = new THREE.Vector3().crossVectors(dir, UP)
  if (swirl.lengthSq() > 1e-6) out.addScaledVector(swirl.normalize(), 0.45 * mag)
  return out
}

/** Seconds after the hole opens before something `dist` m away is torn loose (Infinity if out of reach). */
export function uprootDelay(dist: number): number {
  return dist > PULL_RADIUS ? Infinity : 0.25 + Math.max(0, dist) / 16
}

export type Swallowed = { kind: string; point: THREE.Vector3; size: number; color: THREE.Color; offering: boolean }
export type Uprooted = { kind: string; point: THREE.Vector3; size: number }
export type FieldEvents = { swallowed: Swallowed[]; uprooted: Uprooted[] }

type Caught = { mesh: THREE.Mesh; local: THREE.Vector3; size: number }
type Sinking = { mesh: THREE.Mesh; from: THREE.Vector3; scale: THREE.Vector3; age: number }

function colorOf(mesh: THREE.Mesh): THREE.Color {
  const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return ((m as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x777777)).clone()
}

/**
 * A black hole in the world: tears static things loose (nearest first),
 * drags every loose body in on a spiral, swallows what reaches the core and,
 * on collapse, flings what is still caught outward.
 */
export class BlackholeField {
  readonly center = new THREE.Vector3()
  active = false
  /** Offerings swallowed by this hole. */
  offerings = 0
  private age = 0
  private pending: { obj: SliceWorld['objects'][number]; delay: number }[] = []
  private caughtList: Caught[] = []
  private sinking: Sinking[] = []
  private readonly w: SliceWorld
  private readonly tmp = new THREE.Vector3()
  private readonly acc = new THREE.Vector3()

  constructor(w: SliceWorld) {
    this.w = w
  }

  spawn(at: THREE.Vector3, _tSec: number): void {
    this.center.copy(at)
    this.active = true
    this.age = 0
    this.offerings = 0
    this.caughtList = []
    const box = new THREE.Box3()
    this.pending = this.w.objects
      .filter((o) => o.cuttable && !o.dynamic)
      .map((obj) => ({ obj, delay: uprootDelay(box.setFromObject(obj.mesh).getCenter(this.tmp).distanceTo(at)) }))
      .filter((p) => p.delay < Infinity)
      .sort((a, b) => a.delay - b.delay)
  }

  /** How much harder the collapse blows, from the offerings (1..MAX_BLAST_BOOST). */
  get blastBoost(): number {
    return Math.min(MAX_BLAST_BOOST, 1 + OFFERING_BOOST * this.offerings)
  }

  /** Bodies currently being pulled. */
  caught(): number {
    return this.caughtList.length
  }

  /** Advance by world `dt`; returns what was torn loose and what was swallowed this frame. */
  update(dt: number, tSec: number): FieldEvents {
    const out: Swallowed[] = []
    const uprooted: Uprooted[] = []
    this.sink(dt)
    if (!this.active) return { swallowed: out, uprooted }
    this.age += dt
    const { w } = this
    // Tear loose whatever's turn it is.
    while (this.pending.length && this.pending[0].delay <= this.age && this.caughtList.length < MAX_CAUGHT) {
      const { obj } = this.pending.shift()!
      if (!w.objects.includes(obj) || obj.dynamic) continue
      obj.dynamic = true
      obj.mesh.userData.moving = false
      w.physics.addDynamic(obj.mesh)
      const c = this.catch(obj.mesh)
      const at = c.local.clone().applyQuaternion(obj.mesh.quaternion).add(obj.mesh.position)
      uprooted.push({ kind: obj.mesh.userData.kind ?? 'piece', point: at.setY(0), size: c.size })
    }
    // Loose pieces (cut halves, thrown debris) nearby are caught straight away.
    for (const o of w.objects) {
      if (!o.dynamic || this.caughtList.some((c) => c.mesh === o.mesh)) continue
      if (o.mesh.position.distanceTo(this.center) < PULL_RADIUS) this.catch(o.mesh)
    }
    const drag = Math.exp(-0.9 * dt)
    this.caughtList = this.caughtList.filter((c) => {
      if (c.mesh.parent === null || !w.objects.some((o) => o.mesh === c.mesh)) return false
      const p = this.tmp.copy(c.local).applyQuaternion(c.mesh.quaternion).add(c.mesh.position)
      const toHole = this.center.clone().sub(p)
      if (toHole.length() < CORE_RADIUS + 0.35 * c.size) {
        const at = c.mesh.userData.offeredAt
        const offering = typeof at === 'number' && tSec - at <= OFFERING_S
        if (offering) this.offerings++
        out.push({ kind: c.mesh.userData.kind ?? 'piece', point: p.clone(), size: c.size, color: colorOf(c.mesh), offering })
        this.swallow(c.mesh)
        return false
      }
      w.physics.accelerate(c.mesh, pullAccel(toHole, this.acc), dt)
      w.physics.damp(c.mesh, drag)
      return true
    })
    return { swallowed: out, uprooted }
  }

  /**
   * End the hole: fling what is still caught outward (harder with offerings,
   * which also tear loose standing things around it). How many were flung,
   * and what the heavier blast tore loose.
   */
  collapse(tSec: number): { flung: number; torn: Uprooted[] } {
    const { w } = this
    const boost = this.blastBoost
    let n = 0
    for (const c of this.caughtList) {
      if (c.mesh.parent === null) continue
      const p = c.mesh.position.clone()
      const dir = p.clone().sub(this.center)
      const d = dir.length()
      if (d < 1e-3) dir.set(0, 1, 0)
      dir.normalize()
      const k = Math.max(0.35, 1 - d / (PULL_RADIUS * 1.5))
      w.physics.push(c.mesh, dir.multiplyScalar(BLAST_SPEED * boost * k).addScaledVector(UP, 6 * k), p)
      w.pieces.forget(c.mesh)
      w.pieces.add(c.mesh, tSec)
      n++
    }
    const torn = boost > 1 ? this.tearAround(Math.min(TEAR_RADIUS_MAX, TEAR_RADIUS_PER * this.offerings), boost, tSec) : []
    for (const s of this.sinking) removePiece(w, s.mesh)
    this.sinking = []
    this.caughtList = []
    this.pending = []
    this.active = false
    return { flung: n, torn }
  }

  /** The heavier blast: standing things within `radius` are torn loose and thrown outward. */
  private tearAround(radius: number, boost: number, tSec: number): Uprooted[] {
    const { w } = this
    const box = new THREE.Box3()
    const size = new THREE.Vector3()
    const near: { o: SliceWorld['objects'][number]; at: THREE.Vector3; d: number; span: number }[] = []
    for (const o of w.objects) {
      if (o.dynamic || !o.cuttable || o.mesh.userData.kind === 'ground' || o.mesh.parent === null) continue
      box.setFromObject(o.mesh)
      const at = box.getCenter(new THREE.Vector3())
      const d = at.distanceTo(this.center)
      const span = box.getSize(size).length()
      if (d <= radius && span <= TEAR_SIZE) near.push({ o, at, d, span })
    }
    near.sort((a, b) => a.d - b.d)
    const out: Uprooted[] = []
    for (const { o, at, d, span } of near.slice(0, MAX_BLAST_TORN)) {
      o.dynamic = true
      o.mesh.userData.moving = false
      w.physics.addDynamic(o.mesh)
      w.pieces.add(o.mesh, tSec)
      const dir = at.clone().sub(this.center).setY(0)
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0)
      dir.normalize()
      const k = Math.max(0.35, 1 - d / radius)
      w.physics.push(o.mesh, dir.multiplyScalar(BLAST_SPEED * 0.6 * boost * k).addScaledVector(UP, 8 * k), at.clone().add(new THREE.Vector3(0, span * 0.2, 0)))
      out.push({ kind: o.mesh.userData.kind ?? 'piece', point: at.setY(0), size: span })
    }
    return out
  }

  private catch(mesh: THREE.Mesh): Caught {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const bb = mesh.geometry.boundingBox!
    const local = bb.getCenter(new THREE.Vector3()).multiply(mesh.scale)
    const size = bb.getSize(new THREE.Vector3()).multiply(mesh.scale).length()
    const c = { mesh, local, size }
    this.caughtList.push(c)
    return c
  }

  private swallow(mesh: THREE.Mesh): void {
    const { w } = this
    w.physics.remove(mesh)
    const i = w.objects.findIndex((o) => o.mesh === mesh)
    if (i >= 0) w.objects.splice(i, 1)
    w.pieces.forget(mesh)
    this.sinking.push({ mesh, from: mesh.position.clone(), scale: mesh.scale.clone(), age: 0 })
  }

  /** Swallowed things shrink and spiral into the centre, then are removed. */
  private sink(dt: number): void {
    this.sinking = this.sinking.filter((s) => {
      s.age += dt
      const k = Math.min(1, s.age / SWALLOW_S)
      const e = k * k
      s.mesh.position.lerpVectors(s.from, this.center, e)
      s.mesh.scale.copy(s.scale).multiplyScalar(Math.max(0.001, (1 - k) ** 1.5))
      s.mesh.rotation.y += dt * 9
      if (k < 1) return true
      removePiece(this.w, s.mesh)
      return false
    })
  }
}
