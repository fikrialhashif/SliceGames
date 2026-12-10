/** World speed while a cut line is drawn. */
export const SLOWMO_DRAW = 0.25
/** Longest a single stroke keeps the world slowed (s, real time). */
export const SLOWMO_MAX_S = 4
/** World speed during the short freeze right after a cut. */
const BURST_SCALE = 0.08
const BURST_HOLD_S = 0.14
/** How fast the speed follows its target (1/s). */
const EASE = 14

/**
 * World time scale: slow while the player draws a cut line, a brief freeze when
 * the cut lands, otherwise normal. Updated with real (unscaled) frame time.
 */
export class SlowMo {
  private scale = 1
  private drawingFor = 0
  private burstLeft = 0

  /** Trigger the freeze-frame of a landed cut, or a longer, gentler slow-down (`hold` s real time at `scale`). */
  burst(hold = BURST_HOLD_S, scale = BURST_SCALE): void {
    this.burstLeft = hold
    this.scale = scale
  }

  /** Advance by real `dt`; returns the scale to multiply world dt by. */
  update(dt: number, drawing: boolean): number {
    this.drawingFor = drawing ? this.drawingFor + dt : 0
    if (this.burstLeft > 0) {
      this.burstLeft -= dt
      return this.scale
    }
    const target = drawing && this.drawingFor < SLOWMO_MAX_S ? SLOWMO_DRAW : 1
    this.scale += (target - this.scale) * (1 - Math.exp(-EASE * dt))
    if (Math.abs(this.scale - target) < 1e-3) this.scale = target
    return this.scale
  }
}
