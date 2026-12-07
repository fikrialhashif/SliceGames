import { SWIPE_COOLDOWN_S, SWIPE_LOSS_GRACE_S, SWIPE_MIN_LENGTH, SWIPE_MIN_SPEED, SWIPE_WINDOW_S } from '../config'
import type { Swipe, Vec2 } from '../types'

type Sample = { p: Vec2; t: number }

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Turns a stream of fingertip positions into discrete swipes.
 * A stroke starts when the speed over the last SWIPE_WINDOW_S reaches
 * SWIPE_MIN_SPEED (sign active), and is emitted when the hand slows down
 * again, spanning the whole stroke. Fast swipes blur the camera image, so a
 * gap (hand lost or sign not recognised) during a fast stroke emits the
 * stroke right away up to the last seen point; a gap before a stroke starts
 * keeps the trail for SWIPE_LOSS_GRACE_S, after which it is discarded.
 */
export class SwipeDetector {
  private trail: Sample[] = []
  private strokeStart: Vec2 | null = null
  private peakSpeed = 0
  private cooldownUntil = -Infinity
  private gapStart: number | null = null
  private readonly minSpeed: number

  /** `sensitivity` > 1 lets slower strokes cut; < 1 needs faster ones. */
  constructor(sensitivity = 1) {
    this.minSpeed = SWIPE_MIN_SPEED / sensitivity
  }

  /** True while a fast stroke is in progress (started, not yet emitted). */
  get stroking(): boolean {
    return this.strokeStart !== null
  }

  push(p: Vec2 | null, tSec: number, signActive: boolean): Swipe | null {
    if (tSec < this.cooldownUntil) {
      this.clear()
      return null
    }
    if (p === null || !signActive) {
      const last = this.trail[this.trail.length - 1]
      if (this.strokeStart !== null && last) return this.emit(last.p, tSec)
      if (this.gapStart === null) this.gapStart = tSec
      if (tSec - this.gapStart > SWIPE_LOSS_GRACE_S) this.clear()
      return null
    }
    this.gapStart = null
    const prev = this.trail[this.trail.length - 1]
    this.trail.push({ p: { ...p }, t: tSec })
    while (this.trail.length > 2 && tSec - this.trail[0].t > SWIPE_WINDOW_S) this.trail.shift()
    if (!prev) return null

    const first = this.trail[0]
    const windowDt = tSec - first.t
    const windowSpeed = windowDt > 0 ? dist(first.p, p) / windowDt : 0
    const segDt = tSec - prev.t
    const segSpeed = segDt > 0 ? dist(prev.p, p) / segDt : 0

    if (this.strokeStart === null) {
      if (windowSpeed >= this.minSpeed) {
        this.strokeStart = { ...first.p }
        this.peakSpeed = windowSpeed
      }
      return null
    }

    this.peakSpeed = Math.max(this.peakSpeed, windowSpeed)
    if (segSpeed >= this.minSpeed) return null

    return this.emit(p, tSec)
  }

  /** End the stroke; strokes shorter than SWIPE_MIN_LENGTH are twitches and give null. */
  private emit(to: Vec2, tSec: number): Swipe | null {
    const from = this.strokeStart!
    const swipe: Swipe = { from, to: { ...to }, speed: this.peakSpeed }
    this.clear()
    if (dist(from, to) < SWIPE_MIN_LENGTH) return null
    this.cooldownUntil = tSec + SWIPE_COOLDOWN_S
    return swipe
  }

  reset(): void {
    this.clear()
    this.cooldownUntil = -Infinity
  }

  private clear(): void {
    this.gapStart = null
    this.trail = []
    this.strokeStart = null
    this.peakSpeed = 0
  }
}
