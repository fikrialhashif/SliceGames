import { GUN_COOLDOWN_S, GUN_INDEX_EXTEND, GUN_KICK_MIN, GUN_SIGN_GRACE_S, GUN_THUMB_OUT, GUN_KICK_SPEED, GUN_KICK_WINDOW_S, SIGN_CURL_RATIO, SIGN_EXTEND_RATIO } from '../config'
import type { Landmark, Vec2 } from '../types'
import { fingerRatios } from './sign'

const d = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** Thumb tip distance from the middle-finger knuckle, in palm lengths: high when the thumb sticks out. */
export function thumbOut(lm: Landmark[]): number {
  const palm = d(lm[0], lm[9])
  return palm > 0 ? d(lm[4], lm[9]) / palm : 0
}

/** How straight the pistol's index must be: the looser of the gun limit and the user's calibration. */
export const gunIndexExtend = (th: { extend: number }) => Math.min(th.extend, GUN_INDEX_EXTEND)

/** Right hand shaped like a pistol: index straight, thumb cocked out, middle/ring/pinky curled. */
export function isGunSign(
  lm: Landmark[],
  handedness: 'Left' | 'Right',
  th: { extend: number; curl: number } = { extend: SIGN_EXTEND_RATIO, curl: SIGN_CURL_RATIO },
): boolean {
  if (handedness !== 'Right' || lm.length !== 21) return false
  const r = fingerRatios(lm)
  return r.index >= gunIndexExtend(th) && thumbOut(lm) >= GUN_THUMB_OUT && r.middle < th.curl && r.ring < th.curl && r.pinky < th.curl
}

/** Keeps the pistol sign on through brief dropouts (a frame or two of blur during the kick). */
export class GunSignLatch {
  private last = -Infinity

  update(raw: boolean, tSec: number): boolean {
    if (raw) this.last = tSec
    return tSec - this.last <= GUN_SIGN_GRACE_S
  }

  reset(): void {
    this.last = -Infinity
  }
}

/** One shot, aimed (screen NDC) where the finger pointed just before the kick. */
export type Shot = { aim: Vec2 }

type Sample = { p: Vec2; t: number }

/**
 * Fires when the fingertip kicks up quickly (recoil gesture) while the gun sign
 * is held: a rise of GUN_KICK_MIN within GUN_KICK_WINDOW_S at GUN_KICK_SPEED or
 * faster, mostly vertical. Then GUN_COOLDOWN_S before the next shot.
 */
export class GunTrigger {
  private trail: Sample[] = []
  private cooldownUntil = -Infinity
  private minRise = GUN_KICK_MIN
  private minSpeed = GUN_KICK_SPEED

  /** `sensitivity` > 1 lets a smaller, slower kick fire; < 1 needs a bigger one. */
  constructor(sensitivity = 1) {
    this.setSensitivity(sensitivity)
  }

  setSensitivity(sensitivity: number): void {
    this.minRise = GUN_KICK_MIN / sensitivity
    this.minSpeed = GUN_KICK_SPEED / sensitivity
  }

  /** 1 when a shot can fire, refilling from 0 over the cooldown after one (for the skill ring). */
  readiness(tSec: number): number {
    if (tSec >= this.cooldownUntil) return 1
    return Math.max(0, 1 - (this.cooldownUntil - tSec) / GUN_COOLDOWN_S)
  }

  push(p: Vec2 | null, tSec: number, signActive: boolean): Shot | null {
    if (p === null || !signActive) {
      this.trail = []
      return null
    }
    if (tSec < this.cooldownUntil) {
      this.trail = [{ p: { ...p }, t: tSec }]
      return null
    }
    this.trail.push({ p: { ...p }, t: tSec })
    while (this.trail.length > 2 && tSec - this.trail[0].t > GUN_KICK_WINDOW_S) this.trail.shift()
    let low: Sample | null = null
    for (let i = 0; i < this.trail.length - 1; i++) if (!low || this.trail[i].p.y < low.p.y) low = this.trail[i]
    if (!low) return null
    const rise = p.y - low.p.y
    const dt = tSec - low.t
    if (rise >= this.minRise && dt > 0 && rise / dt >= this.minSpeed && Math.abs(p.x - low.p.x) < rise) {
      this.cooldownUntil = tSec + GUN_COOLDOWN_S
      this.trail = []
      return { aim: { ...low.p } }
    }
    return null
  }
}
