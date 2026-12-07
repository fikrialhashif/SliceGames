import { toScreen } from '../slicing/cutPlane'
import type { Landmark, Swipe, Vec2 } from '../types'

/** Thumb–index gap (over palm length) below which the fingers count as joined. */
export const PINCH_ON = 0.3
/** …and above which they count as apart again (hysteresis). */
export const PINCH_OFF = 0.45
/** Shortest line (screen NDC) that cuts; shorter strokes are dropped. */
export const PINCH_MIN_LEN = 0.12
/** The fingers must stay apart this long (s) before the cut fires: one glitchy frame doesn't count. */
const RELEASE_HOLD_S = 0.05

/** Thumb-tip to index-tip distance divided by wrist to index-knuckle distance (image plane). */
export function pinchRatio(lm: Landmark[]): number {
  const d = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y)
  return d(lm[4], lm[8]) / Math.max(1e-6, d(lm[0], lm[5]))
}

/** Screen NDC point between the thumb and index tips. */
export function pinchPoint(lm: Landmark[]): Vec2 {
  return toScreen({ x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2, z: 0 })
}

export type PinchState = {
  /** Fingers joined and a line is being drawn. */
  drawing: boolean
  from: Vec2 | null
  to: Vec2 | null
  /** The finished line, on the frame the fingers let go; null otherwise. */
  cut: Swipe | null
}

/**
 * Join thumb and index to start a line, move to draw it, let go to cut along it.
 * The cut runs from where the pinch began to the last point while still joined.
 */
export class PinchCut {
  private joined = false
  private from: Vec2 | null = null
  private to: Vec2 | null = null
  private startT = 0
  private lastT = 0
  private openSince: number | null = null
  private readonly minLen: number

  constructor(minLen = PINCH_MIN_LEN) {
    this.minLen = minLen
  }

  /** One tracking frame: pinch ratio and point, or nulls when no hand is seen. */
  push(ratio: number | null, at: Vec2 | null, t: number): PinchState {
    let cut: Swipe | null = null
    if (ratio !== null && at) {
      if (!this.joined) {
        if (ratio < PINCH_ON) {
          this.joined = true
          this.from = this.to = at
          this.startT = this.lastT = t
          this.openSince = null
        }
      } else if (ratio > PINCH_OFF) {
        this.openSince ??= t
        if (t - this.openSince >= RELEASE_HOLD_S) cut = this.release()
      } else {
        this.openSince = null
        this.to = at
        this.lastT = t
      }
    }
    return { drawing: this.joined, from: this.from, to: this.to, cut }
  }

  /** Drop the stroke without cutting (hand lost). */
  cancel(): void {
    this.joined = false
    this.from = this.to = null
    this.openSince = null
  }

  private release(): Swipe | null {
    const from = this.from!
    const to = this.to!
    const len = Math.hypot(to.x - from.x, to.y - from.y)
    const dur = Math.max(1e-3, this.lastT - this.startT)
    this.cancel()
    return len >= this.minLen ? { from, to, speed: len / dur } : null
  }
}

/** Fingers must stay apart this long (s) before a held thing is let go. */
const LET_GO_S = 0.08

export type HoldState = {
  /** Thumb and index joined: something can be held. */
  holding: boolean
  /** The fingers joined on this frame. */
  grabbed: boolean
  /** The fingers let go (or the hand was lost) on this frame. */
  released: boolean
  /** Screen NDC point between the fingers while holding. */
  at: Vec2 | null
}

/** Angkat: join thumb and index to hold, move to carry, open to let go. */
export class PinchHold {
  private joined = false
  private at: Vec2 | null = null
  private openSince: number | null = null

  push(ratio: number | null, at: Vec2 | null, t: number): HoldState {
    let grabbed = false
    let released = false
    if (ratio === null || !at) {
      released = this.joined
      this.joined = false
    } else if (!this.joined) {
      if (ratio < PINCH_ON) {
        this.joined = grabbed = true
        this.at = at
        this.openSince = null
      }
    } else if (ratio > PINCH_OFF) {
      this.openSince ??= t
      if (t - this.openSince >= LET_GO_S) {
        this.joined = false
        released = true
      }
    } else {
      this.openSince = null
      this.at = at
    }
    if (!this.joined) this.openSince = null
    return { holding: this.joined, grabbed, released, at: this.joined ? this.at : null }
  }

  /** Let go without a release event (skill switched, game paused). */
  cancel(): void {
    this.joined = false
    this.openSince = null
  }
}
