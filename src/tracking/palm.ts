import { GUN_THUMB_OUT, SIGN_CURL_RATIO, SIGN_EXTEND_RATIO } from '../config'
import type { Landmark } from '../types'
import { thumbOut } from './gun'
import { fingerRatios } from './sign'

type Th = { extend: number; curl: number }
const DEFAULT_TH: Th = { extend: SIGN_EXTEND_RATIO, curl: SIGN_CURL_RATIO }

/** Seconds of open palm that summon a black hole. */
export const HOLE_CHARGE_S = 4
/** A charge survives the hand closing (or vanishing) for this long (s). */
const CHARGE_GRACE_S = 0.35
/** A fist must be held this long (s) to collapse the hole. */
const FIST_HOLD_S = 0.15

/** Right hand with all five fingers out: the four long fingers straight and the thumb spread. */
export function isOpenPalm(lm: Landmark[], handedness: 'Left' | 'Right', th: Th = DEFAULT_TH): boolean {
  if (handedness !== 'Right' || lm.length !== 21) return false
  const r = fingerRatios(lm)
  return r.index >= th.extend && r.middle >= th.extend && r.ring >= th.extend && r.pinky >= th.extend && thumbOut(lm) >= GUN_THUMB_OUT
}

/** Right hand closed into a fist: the four long fingers curled (thumb ignored). */
export function isFist(lm: Landmark[], handedness: 'Left' | 'Right', th: Th = DEFAULT_TH): boolean {
  if (handedness !== 'Right' || lm.length !== 21) return false
  const r = fingerRatios(lm)
  return r.index < th.curl && r.middle < th.curl && r.ring < th.curl && r.pinky < th.curl
}

export type HandPose = 'open' | 'fist' | 'other'

export function handPose(lm: Landmark[], handedness: 'Left' | 'Right', th: Th = DEFAULT_TH): HandPose {
  if (isOpenPalm(lm, handedness, th)) return 'open'
  if (isFist(lm, handedness, th)) return 'fist'
  return 'other'
}

/**
 * Pose of any hand, left or right: the rules only measure distances, so the off hand is read with them as is
 * (handPose with its real label would always say 'other' for it).
 */
export function palmPose(lm: Landmark[], th: Th = DEFAULT_TH): HandPose {
  return handPose(lm, 'Right', th)
}

export type HolePhase = 'idle' | 'charging' | 'active'
export type HoleState = { phase: HolePhase; progress: number; event: 'spawn' | 'collapse' | null }

/**
 * Black hole gesture: hold an open palm for HOLE_CHARGE_S to summon one (only
 * while the skill is selected); a fist, from any skill, makes it collapse.
 */
export class HoleCaster {
  private phase: HolePhase = 'idle'
  private chargeStart = 0
  private lastOpen = 0
  private fistSince: number | null = null
  /** After a collapse the palm must leave the open pose before charging again. */
  private needRelease = false

  /** One tracking frame: the hand pose (null when no hand is seen), time and whether charging is allowed. */
  push(pose: HandPose | null, t: number, canCharge: boolean): HoleState {
    let event: HoleState['event'] = null
    if (pose !== null && pose !== 'open') this.needRelease = false
    if (this.phase === 'active') {
      if (pose === 'fist') {
        this.fistSince ??= t
        if (t - this.fistSince >= FIST_HOLD_S) {
          this.phase = 'idle'
          this.fistSince = null
          this.needRelease = true
          event = 'collapse'
        }
      } else if (pose !== null) this.fistSince = null
    } else if (this.phase === 'charging') {
      if (!canCharge) this.phase = 'idle'
      else if (pose === 'open') {
        this.lastOpen = t
        if (t - this.chargeStart >= HOLE_CHARGE_S) {
          this.phase = 'active'
          event = 'spawn'
        }
      } else if (t - this.lastOpen > CHARGE_GRACE_S) this.phase = 'idle'
    } else if (pose === 'open' && canCharge && !this.needRelease) {
      this.phase = 'charging'
      this.chargeStart = this.lastOpen = t
    }
    const progress = this.phase === 'charging' ? Math.min(1, (t - this.chargeStart) / HOLE_CHARGE_S) : this.phase === 'active' ? 1 : 0
    return { phase: this.phase, progress, event }
  }

  /** Drop a charge in progress (game paused); an open hole stays open. */
  cancelCharge(): void {
    if (this.phase === 'charging') this.phase = 'idle'
  }

  /** Forget an active hole (e.g. it was removed by other means). */
  reset(): void {
    this.phase = 'idle'
    this.fistSince = null
  }
}
