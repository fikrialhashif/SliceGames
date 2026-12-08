import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import type { TrailPoint } from '../ui/bladeTrail'

/** What the blade should look like now: screen angle (rad, 0 = right), brightness 0..1, length (m). */
export type BladeTarget = { angle: number; intensity: number; length: number }

/** Brightness while the sign is held but the hand is not slashing. */
const IDLE_INTENSITY = 0.35
const IDLE_LENGTH = 0.2
const MAX_LENGTH = 0.42
/** Fingertip travel (NDC) below which the direction is too noisy to follow. */
const MIN_TRAVEL = 0.02
/** Seconds to fade out after the stroke ends or the sign is lost. */
const FADE_S = 0.25
const FOLLOW_RATE = 25
const RISE_RATE = 40

/**
 * From the recent fingertip trail (screen NDC, oldest first): align the blade
 * with the motion, dim while merely armed, full while a fast stroke is on.
 * `aspect` (width/height) turns NDC motion into true on-screen direction.
 */
export function bladeTarget(trail: TrailPoint[], armed: boolean, stroking: boolean, prevAngle: number, aspect = 1): BladeTarget {
  const first = trail[0]?.p
  const last = trail[trail.length - 1]?.p
  const dx = first && last ? (last.x - first.x) * aspect : 0
  const dy = first && last ? last.y - first.y : 0
  const travel = Math.hypot(dx, dy)
  const angle = travel >= MIN_TRAVEL ? Math.atan2(dy, dx) : prevAngle
  if (!armed) return { angle, intensity: 0, length: IDLE_LENGTH }
  return {
    angle,
    intensity: stroking ? 1 : IDLE_INTENSITY,
    length: Math.min(MAX_LENGTH, IDLE_LENGTH + (stroking ? 0.12 : 0) + travel * 0.25),
  }
}

/** Crescent along local x from -0.5 to 0.5: pointed ends, thickest in the middle, bulging to +y. */
function crescent(thickness: number, bulge: number): THREE.ShapeGeometry {
  const s = new THREE.Shape()
  s.moveTo(-0.5, 0)
  s.quadraticCurveTo(0, bulge + thickness, 0.5, 0)
  s.quadraticCurveTo(0, bulge - thickness, -0.5, 0)
  return new THREE.ShapeGeometry(s, 16)
}

const shortestTurn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/**
 * Glowing crescent energy blade held at the fingertip, in the camera plane,
 * drawn over everything (the bright core blooms). Eases toward its target.
 */
export class EnergyBlade {
  readonly group = new THREE.Group()
  intensity = 0
  /** Current on-screen angle (rad). */
  angle = 0
  private length = IDLE_LENGTH
  private readonly core: THREE.MeshBasicMaterial
  private readonly glow: THREE.MeshBasicMaterial
  private readonly aura: THREE.MeshBasicMaterial
  private readonly blades = new THREE.Group()

  constructor() {
    const common = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }
    // Wide translucent golden aura, a saturated orange halo (both keep their
    // colour against a bright sky) and a crisp white edge that blooms.
    this.aura = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ ...common, color: 0xffb040 }))
    this.glow = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ ...common, color: 0xff8a1f }))
    this.core = energyTint.trackMaterial(new THREE.MeshBasicMaterial({ ...common, color: 0xfffbee }))
    const aura = new THREE.Mesh(crescent(0.11, 0.05), this.aura)
    const glow = new THREE.Mesh(crescent(0.05, 0.05), this.glow)
    const core = new THREE.Mesh(crescent(0.018, 0.05), this.core)
    aura.renderOrder = 10
    glow.renderOrder = 11
    core.renderOrder = 12
    this.blades.add(aura, glow, core)
    this.group.add(this.blades)
    this.group.visible = false
  }

  update(target: BladeTarget, at: THREE.Vector3, camera: THREE.Camera, dt: number): void {
    if (target.intensity > this.intensity) this.intensity += (target.intensity - this.intensity) * (1 - Math.exp(-RISE_RATE * dt))
    else this.intensity = Math.max(target.intensity, this.intensity - dt / FADE_S)
    const k = 1 - Math.exp(-FOLLOW_RATE * dt)
    this.angle += shortestTurn(this.angle, target.angle) * k
    this.length += (target.length - this.length) * k

    this.group.visible = this.intensity > 0.01
    if (!this.group.visible) return
    this.group.position.copy(at)
    camera.getWorldQuaternion(this.group.quaternion)
    this.blades.rotation.set(0, 0, this.angle)
    this.blades.scale.set(this.length, this.length, 1)
    this.core.opacity = Math.min(1, this.intensity * 1.2)
    this.glow.opacity = 0.5 * this.intensity
    this.aura.opacity = 0.3 * this.intensity
  }

  /** World position of one end of the blade (side = +1 front, -1 back). */
  tip(side: 1 | -1): THREE.Vector3 {
    this.group.updateMatrixWorld(true)
    return this.blades.localToWorld(new THREE.Vector3(side * 0.5, 0, 0))
  }
}
