import { GUN_COOLDOWN_S, GUN_KICK_MIN, GUN_KICK_SPEED, GUN_KICK_WINDOW_S, SIGN_CURL_RATIO, SIGN_EXTEND_RATIO } from '../config'
import type { Landmark, Vec2 } from '../types'
import { fingerRatios } from './sign'

/** Right hand shaped like a pistol: index straight, middle/ring/pinky curled (thumb ignored). */
export function isGunSign(
  lm: Landmark[],
  handedness: 'Left' | 'Right',
  th: { extend: number; curl: number } = { extend: SIGN_EXTEND_RATIO, curl: SIGN_CURL_RATIO },
): boolean {
  if (handedness !== 'Right' || lm.length !== 21) return false
  const r = fingerRatios(lm)
  return r.index >= th.extend && r.middle < th.curl && r.ring < th.curl && r.pinky < th.curl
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
    if (rise >= GUN_KICK_MIN && dt > 0 && rise / dt >= GUN_KICK_SPEED && Math.abs(p.x - low.p.x) < rise) {
      this.cooldownUntil = tSec + GUN_COOLDOWN_S
      this.trail = []
      return { aim: { ...low.p } }
    }
    return null
  }
}
