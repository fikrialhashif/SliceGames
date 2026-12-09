import type { Landmark } from '../types'
import type { HandResult } from './handTracker'
import { HandHold } from './handHold'
import { acceptsHand, type PlayHand } from './playHand'
import { LandmarkSmoother } from './smoother'

/**
 * Both hands, ready for two-hand skills: the playing hand (the one that drives
 * the skills, as the tracker picks it) and the other one, each smoothed on its
 * own and kept through short dropouts. Landmarks are in the tracker's 4:3 image
 * space (0..1).
 */
export interface HandPair {
  play: Landmark[] | null
  off: Landmark[] | null
  /** Which real hand the off hand is (as MediaPipe labels it), or null. */
  offHandedness: 'Left' | 'Right' | null
}

/** The playing hand (if in view, else whichever hand is) and the other hand in view, if any. */
export function splitHands(hands: readonly HandResult[], play: PlayHand): { play: HandResult | null; off: HandResult | null } {
  const main = hands.find((h) => acceptsHand(h.handedness, play)) ?? hands[0] ?? null
  return { play: main, off: hands.find((h) => h !== main) ?? null }
}

/** A side whose wrist moves this far (image widths) between two frames is a different hand: start it afresh. */
const JUMP = 0.25

class Side {
  private readonly smoother = new LandmarkSmoother()
  private readonly hold: HandHold
  private lastWrist: Landmark | null = null

  constructor(graceSec: number) {
    this.hold = new HandHold(graceSec)
  }

  update(lm: Landmark[] | null, t: number): Landmark[] | null {
    if (lm && this.lastWrist && Math.hypot(lm[0].x - this.lastWrist.x, lm[0].y - this.lastWrist.y) > JUMP) this.smoother.reset()
    const shown = this.hold.update(lm ? this.smoother.smooth(lm, t) : null, t)
    if (lm) this.lastWrist = lm[0]
    if (this.hold.lost()) {
      this.smoother.reset()
      this.lastWrist = null
    }
    return shown
  }
}

export class TwoHands {
  private readonly play: Side
  private readonly off: Side
  private offLabel: 'Left' | 'Right' | null = null

  constructor(graceSec: number) {
    this.play = new Side(graceSec)
    this.off = new Side(graceSec)
  }

  /** Feed this frame's hands (tracker.all) at time t (s). */
  update(hands: readonly HandResult[], playHand: PlayHand, t: number): HandPair {
    const s = splitHands(hands, playHand)
    if (s.off) this.offLabel = s.off.handedness
    const off = this.off.update(s.off?.landmarks ?? null, t)
    if (!off) this.offLabel = null
    return { play: this.play.update(s.play?.landmarks ?? null, t), off, offHandedness: off ? this.offLabel : null }
  }
}

/** Whether both hands are in view. */
export function bothHands(p: HandPair): p is HandPair & { play: Landmark[]; off: Landmark[] } {
  return p.play !== null && p.off !== null
}

const PALM = [0, 5, 9, 13, 17]

/** Middle of the palm (wrist and four knuckles). */
export function palmCentre(lm: Landmark[]): Landmark {
  const c = { x: 0, y: 0, z: 0 }
  for (const i of PALM) {
    c.x += lm[i].x / PALM.length
    c.y += lm[i].y / PALM.length
    c.z += lm[i].z / PALM.length
  }
  return c
}

/** Wrist to middle knuckle: a hand length, whatever its distance from the camera. */
const handLength = (lm: Landmark[]) => Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y)

/**
 * Distance between the two palm centres, in hand lengths (so it reads the same
 * near or far from the camera): about 1 = palms together, 4+ = arms apart. Null
 * unless both hands are in view.
 */
export function handGap(p: HandPair): number | null {
  if (!bothHands(p)) return null
  const a = palmCentre(p.play)
  const b = palmCentre(p.off)
  const size = (handLength(p.play) + handLength(p.off)) / 2
  return size > 1e-6 ? Math.hypot(a.x - b.x, a.y - b.y) / size : null
}
