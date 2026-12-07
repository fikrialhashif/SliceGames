import { SIGN_CURL_RATIO, SIGN_EXTEND_RATIO } from '../config'
import type { Landmark } from '../types'

const WRIST = 0
const INDEX = [6, 8] as const
const MIDDLE = [10, 12] as const
const RING = [14, 16] as const
const PINKY = [18, 20] as const

function dist(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

/** dist(wrist, tip) / dist(wrist, pip): high when the finger is straight. */
function ratio(lm: Landmark[], [pip, tip]: readonly [number, number]): number {
  const d = dist(lm[WRIST], lm[pip])
  return d > 0 ? dist(lm[WRIST], lm[tip]) / d : 0
}

/** Straightness ratio of each long finger (≥ SIGN_EXTEND_RATIO = extended, < SIGN_CURL_RATIO = curled). */
export function fingerRatios(lm: Landmark[]): { index: number; middle: number; ring: number; pinky: number } {
  return { index: ratio(lm, INDEX), middle: ratio(lm, MIDDLE), ring: ratio(lm, RING), pinky: ratio(lm, PINKY) }
}

/** Right hand with index + middle extended and ring + pinky curled (thumb ignored). */
export function isSlashSign(
  lm: Landmark[],
  handedness: 'Left' | 'Right',
  th: { extend: number; curl: number } = { extend: SIGN_EXTEND_RATIO, curl: SIGN_CURL_RATIO },
): boolean {
  if (handedness !== 'Right' || lm.length !== 21) return false
  const extended = (f: readonly [number, number]) => ratio(lm, f) >= th.extend
  const curled = (f: readonly [number, number]) => ratio(lm, f) < th.curl
  return extended(INDEX) && extended(MIDDLE) && curled(RING) && curled(PINKY)
}
