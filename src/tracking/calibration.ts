import { SIGN_CURL_RATIO, SIGN_EXTEND_RATIO } from '../config'

export type Ratios = { index: number; middle: number; ring: number; pinky: number }
export type Thresholds = { extend: number; curl: number }

export const DEFAULT_THRESHOLDS: Thresholds = { extend: SIGN_EXTEND_RATIO, curl: SIGN_CURL_RATIO }
export const CALIBRATION_KEY = 'tebasjari.calibration'

const MIN_SAMPLES = 20
const MIN_GAP = 0.25
const MARGIN = 0.35
const HOLD_S = 2
const TIMEOUT_S = 8

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** Thresholds between this user's straight (index/middle) and curled (ring/pinky) fingers, or null if no clear sign. */
export function computeThresholds(samples: Ratios[]): Thresholds | null {
  if (samples.length < MIN_SAMPLES) return null
  const straight = Math.min(median(samples.map((s) => s.index)), median(samples.map((s) => s.middle)))
  const curled = Math.max(median(samples.map((s) => s.ring)), median(samples.map((s) => s.pinky)))
  const gap = straight - curled
  if (gap < MIN_GAP) return null
  return { extend: straight - MARGIN * gap, curl: curled + MARGIN * gap }
}

/** Validate thresholds loaded from storage. */
export function parseThresholds(raw: string | null): Thresholds | null {
  if (!raw) return null
  try {
    const t = JSON.parse(raw) as Partial<Thresholds>
    if (typeof t.extend !== 'number' || typeof t.curl !== 'number') return null
    if (!(t.curl < t.extend) || t.curl <= 0 || t.extend > 3) return null
    return { extend: t.extend, curl: t.curl }
  } catch {
    return null
  }
}

export type CalibrationStatus =
  | { phase: 'collecting'; progress: number }
  | { phase: 'done'; thresholds: Thresholds }
  | { phase: 'failed' }

/** Collects ~2 s of right-hand finger ratios while the user holds the sign. */
export class Calibrator {
  private readonly start: number
  private samples: Ratios[] = []
  private first: number | null = null

  constructor(startSec: number) {
    this.start = startSec
  }

  /** Feed the current right-hand ratios (null when no right hand is seen). */
  feed(r: Ratios | null, tSec: number): CalibrationStatus {
    if (r) {
      if (this.first === null) this.first = tSec
      this.samples.push(r)
    }
    const held = this.first === null ? 0 : tSec - this.first
    if (held >= HOLD_S && this.samples.length >= MIN_SAMPLES) {
      const t = computeThresholds(this.samples)
      return t ? { phase: 'done', thresholds: t } : { phase: 'failed' }
    }
    if (tSec - this.start > TIMEOUT_S) return { phase: 'failed' }
    return { phase: 'collecting', progress: Math.min(1, held / HOLD_S) }
  }
}
