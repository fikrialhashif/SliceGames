import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'

const GRAVITY = { x: 0, y: -9.81, z: 0 }
const GROUND_HALF = 1000

/** Local-space vertex positions with the mesh's scale baked in (Rapier bodies carry no scale). */
function hullPoints(mesh: THREE.Mesh): Float32Array {
  const pos = mesh.geometry.attributes.position
  const out = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    out[i * 3] = pos.getX(i) * mesh.scale.x
    out[i * 3 + 1] = pos.getY(i) * mesh.scale.y
    out[i * 3 + 2] = pos.getZ(i) * mesh.scale.z
  }
  return out
}

function colliderFor(mesh: THREE.Mesh): RAPIER.ColliderDesc {
  const hull = RAPIER.ColliderDesc.convexHull(hullPoints(mesh))
  if (hull) return hull
  // Degenerate hull (flat/empty geometry): fall back to the bounding box.
  mesh.geometry.computeBoundingBox()
  const b = mesh.geometry.boundingBox!
  const size = b.getSize(new THREE.Vector3()).multiply(mesh.scale)
  const c = b.getCenter(new THREE.Vector3()).multiply(mesh.scale)
  return RAPIER.ColliderDesc.cuboid(Math.max(size.x / 2, 0.01), Math.max(size.y / 2, 0.01), Math.max(size.z / 2, 0.01)).setTranslation(c.x, c.y, c.z)
}

/** Rapier world with a fixed ground at y=0. Meshes are assumed to sit at the scene root. */
export class PhysicsWorld {
  private readonly world: RAPIER.World
  private readonly bodies = new Map<THREE.Mesh, RAPIER.RigidBody>()
  private readonly dynamic = new Set<THREE.Mesh>()

  private constructor(world: RAPIER.World) {
    this.world = world
    const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0))
    world.createCollider(RAPIER.ColliderDesc.cuboid(GROUND_HALF, 0.5, GROUND_HALF), ground)
  }

  static async create(): Promise<PhysicsWorld> {
    await RAPIER.init()
    return new PhysicsWorld(new RAPIER.World(GRAVITY))
  }

  addStatic(mesh: THREE.Mesh): void {
    this.add(mesh, RAPIER.RigidBodyDesc.fixed())
  }

  /** A body moved by code (traffic): call follow() after moving the mesh. */
  addKinematic(mesh: THREE.Mesh): void {
    this.add(mesh, RAPIER.RigidBodyDesc.kinematicPositionBased())
  }

  /** Move a kinematic body to its mesh's current position/rotation (applied at the next step). */
  follow(mesh: THREE.Mesh): void {
    const body = this.bodies.get(mesh)
    if (!body || !body.isKinematic()) return
    const p = mesh.position
    const q = mesh.quaternion
    body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z })
    body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
  }

  addDynamic(mesh: THREE.Mesh, impulse?: THREE.Vector3): void {
    const body = this.add(mesh, RAPIER.RigidBodyDesc.dynamic())
    this.dynamic.add(mesh)
    if (impulse) body.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true)
  }

  /** Change a dynamic body's velocity by `deltaV` (m/s), applied at world `point` (adds spin off-centre). */
  push(mesh: THREE.Mesh, deltaV: THREE.Vector3, point: THREE.Vector3): void {
    const body = this.bodies.get(mesh)
    if (!body || !this.dynamic.has(mesh)) return
    const m = body.mass()
    body.applyImpulseAtPoint({ x: deltaV.x * m, y: deltaV.y * m, z: deltaV.z * m }, { x: point.x, y: point.y, z: point.z }, true)
  }

  /** Accelerate a dynamic body by `accel` (m/s²) for `dt` seconds, at its centre of mass. */
  accelerate(mesh: THREE.Mesh, accel: THREE.Vector3, dt: number): void {
    const body = this.bodies.get(mesh)
    if (!body || !this.dynamic.has(mesh)) return
    const k = body.mass() * dt
    body.applyImpulse({ x: accel.x * k, y: accel.y * k, z: accel.z * k }, true)
  }

  /** Scale a dynamic body's velocity and spin by `k` (0..1): drag. */
  damp(mesh: THREE.Mesh, k: number): void {
    const body = this.bodies.get(mesh)
    if (!body || !this.dynamic.has(mesh)) return
    const v = body.linvel()
    const w = body.angvel()
    body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true)
    body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true)
  }

  /** Scale only a dynamic body's spin by `k` (0..1). */
  dampSpin(mesh: THREE.Mesh, k: number): void {
    const body = this.bodies.get(mesh)
    if (!body || !this.dynamic.has(mesh)) return
    const w = body.angvel()
    body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true)
  }

  /** Linear velocity (m/s) of a dynamic body, or null for static/unknown meshes. */
  velocity(mesh: THREE.Mesh): THREE.Vector3 | null {
    const body = this.bodies.get(mesh)
    if (!body || !this.dynamic.has(mesh)) return null
    const v = body.linvel()
    return new THREE.Vector3(v.x, v.y, v.z)
  }

  remove(mesh: THREE.Mesh): void {
    const body = this.bodies.get(mesh)
    if (!body) return
    this.world.removeRigidBody(body)
    this.bodies.delete(mesh)
    this.dynamic.delete(mesh)
  }

  step(dt: number): void {
    // Small steps are fine: slow motion scales dt down to a fraction of a frame.
    this.world.timestep = Math.min(Math.max(dt, 1 / 4000), 1 / 20)
    this.world.step()
    for (const mesh of this.dynamic) {
      const body = this.bodies.get(mesh)!
      const t = body.translation()
      const r = body.rotation()
      mesh.position.set(t.x, t.y, t.z)
      mesh.quaternion.set(r.x, r.y, r.z, r.w)
    }
  }

  private add(mesh: THREE.Mesh, desc: RAPIER.RigidBodyDesc): RAPIER.RigidBody {
    this.remove(mesh)
    const q = mesh.quaternion
    desc.setTranslation(mesh.position.x, mesh.position.y, mesh.position.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    const body = this.world.createRigidBody(desc)
    this.world.createCollider(colliderFor(mesh), body)
    this.bodies.set(mesh, body)
    return body
  }
}
