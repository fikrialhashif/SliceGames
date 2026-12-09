import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import { GRIETA_SPEED } from './grieta'

/** Orb radius (m) held between the hands: from a spark to a fist-sized ball. */
const HELD_MIN = 0.012
const HELD_MAX = 0.04
/** Orb radius (m) once thrown, at size 0 and 1. */
const FLY_MIN = 0.5
const FLY_MAX = 2.2
/** Blast shell: lifetime (s). */
const BLAST_S = 0.7

/** Hot core and soft halo colours (linear, HDR so bloom picks them up), recoloured with the energy colour. */
const CORE = energyTint.track(new THREE.Color(1.7, 0.9, 0.28))
const HALO = energyTint.track(new THREE.Color(1.2, 0.45, 0.08))

function glowMaterial(color: THREE.Color, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
}

/** One orb: a white-hot core in a pulsing halo. */
class Orb {
  readonly group = new THREE.Group()
  private readonly core: THREE.Mesh
  private readonly halo: THREE.Mesh
  private readonly shell: THREE.Mesh

  constructor(geo: THREE.SphereGeometry) {
    this.core = new THREE.Mesh(geo, glowMaterial(CORE, 1))
    this.halo = new THREE.Mesh(geo, glowMaterial(HALO, 0.3))
    this.shell = new THREE.Mesh(geo, glowMaterial(HALO, 0.1))
    for (const m of [this.core, this.halo, this.shell]) m.frustumCulled = false
    this.group.add(this.core, this.halo, this.shell)
    this.group.visible = false
  }

  /** Place it with radius r (m) at time t (s): the halo breathes, the outer shell flickers. */
  show(at: THREE.Vector3, r: number, t: number): void {
    this.group.visible = true
    this.group.position.copy(at)
    this.core.scale.setScalar(r * 0.55)
    this.halo.scale.setScalar(r * (1 + 0.08 * Math.sin(t * 9)))
    this.shell.scale.setScalar(r * (1.45 + 0.12 * Math.sin(t * 23 + 1.3)))
  }
}

type Flight = { orb: Orb; from: THREE.Vector3; to: THREE.Vector3; size: number; age: number; time: number }
type Blast = { mesh: THREE.Mesh; at: THREE.Vector3; radius: number; age: number }

/**
 * Grieta Abisal's look: the orb growing between the hands, its flight to the
 * aim, and the bright shell of the blast.
 */
export class GrietaFx {
  private readonly scene: THREE.Scene
  private readonly geo = new THREE.SphereGeometry(1, 32, 20)
  private readonly held: Orb
  private flights: Flight[] = []
  private blasts: Blast[] = []
  /** Aim guide: a thin line from the orb to the target, and a ring on the ground as wide as the blast. */
  private readonly line: THREE.Line
  private readonly ring: THREE.Mesh

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.held = new Orb(this.geo)
    scene.add(this.held.group)
    this.line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3).setUsage(THREE.DynamicDrawUsage)),
      new THREE.LineBasicMaterial({ color: HALO, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    )
    this.line.frustumCulled = false
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: HALO, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    )
    this.ring.frustumCulled = false
    this.line.visible = this.ring.visible = false
    scene.add(this.line, this.ring)
  }

  /** Show where the held orb would go (null hides the guide): a line from `from` to `to`, and the blast's reach around `to`. */
  aim(from: THREE.Vector3 | null, to: THREE.Vector3, radius: number, t: number): void {
    if (!from) {
      this.line.visible = this.ring.visible = false
      return
    }
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute
    pos.setXYZ(0, from.x, from.y, from.z)
    pos.setXYZ(1, to.x, to.y, to.z)
    pos.needsUpdate = true
    // On the ground under the target: the blast reaches across, not up.
    this.ring.position.set(to.x, 0.15, to.z)
    this.ring.scale.setScalar(radius)
    ;(this.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.15 * Math.sin(t * 6)
    this.line.visible = this.ring.visible = true
  }

  /** The orb between the hands (null hides it), size 0..1. */
  hold(at: THREE.Vector3 | null, size: number, t: number): void {
    if (!at || size <= 0) {
      this.held.group.visible = false
      return
    }
    this.held.show(at, HELD_MIN + (HELD_MAX - HELD_MIN) * size, t)
  }

  /** Hurl an orb of `size` from `from` to `to`. */
  launch(from: THREE.Vector3, to: THREE.Vector3, size: number): void {
    const orb = new Orb(this.geo)
    this.scene.add(orb.group)
    this.flights.push({ orb, from: from.clone(), to: to.clone(), size, age: 0, time: Math.max(0.12, from.distanceTo(to) / GRIETA_SPEED) })
    this.held.group.visible = false
    this.line.visible = this.ring.visible = false
  }

  /** A blast shell at `at` widening to `radius` (m). */
  blast(at: THREE.Vector3, radius: number): void {
    const mesh = new THREE.Mesh(this.geo, glowMaterial(HALO, 0.6))
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.blasts.push({ mesh, at: at.clone(), radius, age: 0 })
  }

  /** Advance by dt (s) at time t; returns the orbs that arrived this frame (where, and their size). */
  update(dt: number, t: number): { at: THREE.Vector3; size: number }[] {
    const arrived: { at: THREE.Vector3; size: number }[] = []
    this.flights = this.flights.filter((f) => {
      f.age += dt
      const k = Math.min(1, f.age / f.time)
      // Swells as it leaves the hands.
      const r = HELD_MAX + (FLY_MIN + (FLY_MAX - FLY_MIN) * f.size - HELD_MAX) * Math.min(1, k * 3)
      f.orb.show(f.from.clone().lerp(f.to, k), r, t)
      if (k < 1) return true
      arrived.push({ at: f.to, size: f.size })
      this.scene.remove(f.orb.group)
      f.orb.group.traverse((o) => {
        if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose()
      })
      return false
    })
    this.blasts = this.blasts.filter((b) => {
      b.age += dt
      const k = b.age / BLAST_S
      if (k >= 1) {
        this.scene.remove(b.mesh)
        ;(b.mesh.material as THREE.Material).dispose()
        return false
      }
      b.mesh.position.copy(b.at)
      b.mesh.scale.setScalar(b.radius * (0.2 + 0.8 * Math.sqrt(k)))
      ;(b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k) * (1 - k)
      return true
    })
    return arrived
  }

  /** Show or hide the held orb (for compiling its shader up front). */
  warmUp(on: boolean): void {
    this.held.group.visible = on
    this.line.visible = this.ring.visible = on
  }
}
