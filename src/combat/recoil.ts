const PITCH_PER_KICK = 0.045
const FOV_PER_KICK = 2.2
const MAX = 2.5
const STIFFNESS = 260
const DAMPING = 26
const SUBSTEP = 1 / 240

/**
 * Camera recoil as a damped spring: kick() jolts it, update() returns the
 * view pitch offset (rad, up) and FOV offset (deg) to add this frame.
 */
export class Recoil {
  private x = 0
  private v = 0

  kick(strength: number): void {
    this.v += 40 * strength
    if (this.x > MAX) this.x = MAX
  }

  update(dt: number): { pitch: number; fov: number } {
    // Small fixed sub-steps (semi-implicit Euler) keep the stiff spring stable at any frame rate.
    const n = Math.max(1, Math.ceil(dt / SUBSTEP))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (-STIFFNESS * this.x - DAMPING * this.v) * h
      this.x = Math.min(MAX, this.x + this.v * h)
    }
    if (Math.abs(this.x) < 1e-4 && Math.abs(this.v) < 1e-3) this.x = this.v = 0
    return { pitch: this.x * PITCH_PER_KICK, fov: this.x * FOV_PER_KICK }
  }
}
