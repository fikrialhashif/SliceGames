import { BLADE_TRAIL_LIFE_S } from '../config'
import type { Vec2 } from '../types'

/** One point of the trail with its opacity (1 = newest, → 0 at the end of its life). */
export type TrailPoint = { p: Vec2; a: number }

/**
 * Recent fingertip positions while the slash sign is held, drawn as a glowing
 * blade so the player sees the cut line while swiping. A gap (hand or sign
 * lost) stops recording; the existing tail fades out and a new stroke starts
 * a fresh line.
 */
export class BladeTrail {
  private trail: { p: Vec2; t: number }[] = []
  private open = false

  private readonly life: number

  constructor(life = BLADE_TRAIL_LIFE_S) {
    this.life = life
  }

  push(p: Vec2 | null, tSec: number, armed: boolean): void {
    if (!p || !armed) {
      this.open = false
      return
    }
    if (!this.open) this.trail = []
    this.open = true
    this.trail.push({ p: { ...p }, t: tSec })
  }

  /** Live points (oldest first) of the current or last stroke. */
  points(tSec: number): TrailPoint[] {
    while (this.trail.length && tSec - this.trail[0].t > this.life) this.trail.shift()
    return this.trail.map((s) => ({ p: s.p, a: Math.max(0, 1 - (tSec - s.t) / this.life) }))
  }
}
