import { EYE_HEIGHT } from '../config'
import type { Keys } from './tankControls'

/**
 * Held keys: tank W/S/A/D, Q/E side steps, Shift (run), Space (jump), Z (crouch); plus counts so far of Space
 * presses and of Shift double taps (a quick tap may begin and end between two frames, so presses are counted
 * by the key binder, and double taps timed from the key events).
 */
export type MoveKeys = Keys & { q: boolean; e: boolean; run: boolean; jump: boolean; crouch: boolean; dashTaps: number; jumpPresses: number }
/** The keys that are held or not. */
export type HeldKey = Exclude<keyof MoveKeys, 'dashTaps' | 'jumpPresses'>

/** Ground speeds (m/s) and turn rate (rad/s). */
export const WALK_SPEED = 5
export const RUN_SPEED = 2 * WALK_SPEED
const CROUCH_SPEED = 0.5 * WALK_SPEED
const TURN_RATE = 2
/** Jump apex (m) and gravity (m/s²): about 0.7 s in the air. */
export const JUMP_HEIGHT = 1.2
const GRAVITY = 20
/** Eye height (m) when crouched, and how fast the body goes down / up (per s). */
export const CROUCH_EYE = 1.0
const CROUCH_RATE = 8
/** Dash: distance (m), how long it takes (s), the wait before the next one (s), and the Shift double-tap window (s). */
export const DASH_DIST = 6
const DASH_S = 0.18
export const DASH_COOLDOWN_S = 1.5
export const DOUBLE_TAP_S = 0.3
/** Distance (m) between footsteps, walking and running. */
const STEP_WALK = 0.9
const STEP_RUN = 1.4

/** What happened this frame, for sounds and effects. */
export type MoveEvents = {
  jumped: boolean
  /** Fall speed (m/s) on touching down this frame, else 0. */
  landed: number
  /** Landed with S held: a ground slam. */
  stomp: boolean
  dashed: boolean
  /** A foot came down. */
  step: boolean
}

/**
 * The player's body on the ground plane: tank turning, walking / running / crouching, side steps, a jump with
 * gravity, a short dash. Pure (no DOM); the game pushes `x`/`z` back out of obstacles after each update.
 */
export class Mover {
  x = 0
  z = 0
  /** Facing; 0 looks along −Z, A increases it. */
  yaw = 0
  /** Feet above the ground (m), and vertical speed (m/s). */
  height = 0
  private vy = 0
  /** 0 standing … 1 fully crouched. */
  private crouchK = 0
  private dashLeft = 0
  private dashDir = { x: 0, z: -1 }
  private dashReadyAt = 0
  private dashTaps = 0
  private jumpPresses = 0
  private stride = 0
  /** Moving fast on the ground this frame (for the camera's run feel). */
  running = false
  /** Inside a dash this frame. */
  dashing = false

  get grounded(): boolean {
    return this.height <= 0 && this.vy <= 0
  }

  /** Eye height above the ground (m). */
  get eye(): number {
    return EYE_HEIGHT - (EYE_HEIGHT - CROUCH_EYE) * this.crouchK + this.height
  }

  /** Walked distance (m), for the head bob. */
  get walked(): number {
    return this.stride
  }

  update(k: MoveKeys, dt: number, t: number): MoveEvents {
    const ev: MoveEvents = { jumped: false, landed: 0, stomp: false, dashed: false, step: false }
    const wasGrounded = this.grounded

    // Crouch eases in and out.
    const crouchGoal = k.crouch && wasGrounded ? 1 : 0
    this.crouchK += Math.sign(crouchGoal - this.crouchK) * Math.min(Math.abs(crouchGoal - this.crouchK), CROUCH_RATE * dt)
    const crouched = this.crouchK > 0.5

    this.yaw += ((k.a ? 1 : 0) - (k.d ? 1 : 0)) * TURN_RATE * dt

    // Input direction in the world: forward is (−sin yaw, −cos yaw), right is (cos yaw, −sin yaw).
    const fwd = (k.w ? 1 : 0) - (k.s ? 1 : 0)
    const right = (k.e ? 1 : 0) - (k.q ? 1 : 0)
    let dx = -Math.sin(this.yaw) * fwd + Math.cos(this.yaw) * right
    let dz = -Math.cos(this.yaw) * fwd - Math.sin(this.yaw) * right
    const len = Math.hypot(dx, dz)
    if (len > 0) {
      dx /= len
      dz /= len
    }

    // A new Shift double tap dashes, unless the last dash is still cooling down.
    const tapped = k.dashTaps > this.dashTaps
    this.dashTaps = k.dashTaps
    if (tapped && t >= this.dashReadyAt && !crouched) {
      this.dashLeft = DASH_S
      this.dashDir = len > 0 ? { x: dx, z: dz } : { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }
      this.dashReadyAt = t + DASH_COOLDOWN_S
      ev.dashed = true
    }

    let moved = 0
    this.dashing = this.dashLeft > 0
    if (this.dashing) {
      const step = Math.min(this.dashLeft, dt)
      this.dashLeft -= step
      const d = (DASH_DIST / DASH_S) * step
      this.x += this.dashDir.x * d
      this.z += this.dashDir.z * d
      moved = d
      this.running = false
    } else if (len > 0) {
      const sprint = k.run && !crouched
      const speed = crouched ? CROUCH_SPEED : sprint ? RUN_SPEED : WALK_SPEED
      this.x += dx * speed * dt
      this.z += dz * speed * dt
      moved = speed * dt
      this.running = sprint && wasGrounded
    } else this.running = false

    // Jump on a fresh Space press, from the ground, standing.
    const jumpDown = k.jumpPresses > this.jumpPresses
    this.jumpPresses = k.jumpPresses
    if (jumpDown && wasGrounded && !crouched) {
      this.vy = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT)
      ev.jumped = true
    }
    if (!this.grounded || ev.jumped) {
      this.vy -= GRAVITY * dt
      this.height += this.vy * dt
      if (this.height <= 0) {
        ev.landed = Math.max(0.01, -this.vy)
        ev.stomp = k.s
        this.height = 0
        this.vy = 0
      }
    }

    // Footsteps on the ground.
    if (this.grounded && !ev.landed && moved > 0) {
      const every = this.running ? STEP_RUN : STEP_WALK
      const before = Math.floor(this.stride / every)
      this.stride += moved
      ev.step = Math.floor(this.stride / every) > before
    }
    return ev
  }
}
