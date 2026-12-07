import type { Landmark } from '../types'
import type { HandPose } from './palm'

/** Growth of the hand's size in the image that counts as a push (×). */
const PUSH_GROWTH = 1.25
/** …within this time (s). */
const PUSH_WINDOW_S = 0.25
/** Growth rate (×/s above 1) that gives full strength. */
const FULL_RATE = 6
export const PUSH_COOLDOWN_S = 1

/** Wrist to middle-finger knuckle in the image: grows as the hand nears the webcam. */
export function handScale(lm: Landmark[]): number {
  return Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y)
}

/**
 * Hentak: an open palm pushed quickly toward the webcam (its image grows by
 * PUSH_GROWTH within PUSH_WINDOW_S). Fires once with a strength 0..1 from how
 * fast it was, then waits PUSH_COOLDOWN_S.
 */
export class PalmPush {
  private samples: { t: number; s: number }[] = []
  private readyAt = -Infinity

  /** 1 when a push can fire, refilling from 0 over the cooldown after one (for the skill ring). */
  readiness(t: number): number {
    if (t >= this.readyAt) return 1
    return Math.max(0, 1 - (this.readyAt - t) / PUSH_COOLDOWN_S)
  }

  /** One tracking frame: pose (null when no hand), hand scale and time. */
  push(pose: HandPose | null, scale: number, t: number): { strength: number } | null {
    if (pose !== 'open' || scale <= 0) {
      this.samples = []
      return null
    }
    this.samples = this.samples.filter((p) => t - p.t <= PUSH_WINDOW_S)
    this.samples.push({ t, s: scale })
    if (t < this.readyAt) return null
    let low = this.samples[0]
    // The latest lowest point: when the push actually began.
    for (const p of this.samples) if (p.s <= low.s) low = p
    const growth = scale / low.s
    if (growth < PUSH_GROWTH || t <= low.t) return null
    const rate = (growth - 1) / (t - low.t)
    this.samples = []
    this.readyAt = t + PUSH_COOLDOWN_S
    return { strength: Math.min(1, Math.max(0.25, rate / FULL_RATE)) }
  }
}
