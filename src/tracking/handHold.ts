import type { Landmark } from '../types'

/** Keeps the last seen hand for a short grace period so motion-blur dropouts don't make it blink. */
export class HandHold {
  private readonly grace: number
  private last: Landmark[] | null = null
  private lastSeen = -Infinity

  constructor(graceSec: number) {
    this.grace = graceSec
  }

  /** Landmarks to show now: the current ones, else the last ones within the grace period, else null. */
  update(lm: Landmark[] | null, tSec: number): Landmark[] | null {
    if (lm) {
      this.last = lm
      this.lastSeen = tSec
      return lm
    }
    if (this.last && tSec - this.lastSeen <= this.grace) return this.last
    this.last = null
    return null
  }

  /** True once the hand has been gone longer than the grace period. */
  lost(): boolean {
    return this.last === null
  }
}
