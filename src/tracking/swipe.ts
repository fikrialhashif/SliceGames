import { SWIPE_COOLDOWN_S, SWIPE_MIN_SPEED, SWIPE_WINDOW_S } from '../config'
import type { Swipe, Vec2 } from '../types'

type Sample = { p: Vec2; t: number }

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Turns a stream of fingertip positions into discrete swipes.
 * A stroke starts when the speed over the last SWIPE_WINDOW_S reaches
 * SWIPE_MIN_SPEED (sign active), and is emitted when the hand slows down
 * again, spanning the whole stroke. Hand loss or sign release discards it.
 */
export class SwipeDetector {
  private trail: Sample[] = []
  private strokeStart: Vec2 | null = null
  private peakSpeed = 0
  private cooldownUntil = -Infinity

  push(p: Vec2 | null, tSec: number, signActive: boolean): Swipe | null {
    if (p === null || !signActive || tSec < this.cooldownUntil) {
      this.clear()
      return null
    }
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
      if (windowSpeed >= SWIPE_MIN_SPEED) {
        this.strokeStart = { ...first.p }
        this.peakSpeed = windowSpeed
      }
      return null
    }

    this.peakSpeed = Math.max(this.peakSpeed, windowSpeed)
    if (segSpeed >= SWIPE_MIN_SPEED) return null

    const swipe: Swipe = { from: this.strokeStart, to: { ...p }, speed: this.peakSpeed }
    this.clear()
    this.cooldownUntil = tSec + SWIPE_COOLDOWN_S
    return swipe
  }

  reset(): void {
    this.clear()
    this.cooldownUntil = -Infinity
  }

  private clear(): void {
    this.trail = []
    this.strokeStart = null
    this.peakSpeed = 0
  }
}
