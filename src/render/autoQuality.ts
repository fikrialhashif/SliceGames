import type { QualityProfile } from '../settings'

/** Rendering slower than this (FPS) for DOWN_S seconds steps the quality down… */
export const AUTO_DOWN_FPS = 45
const DOWN_S = 3
/** …and faster than this for UP_S seconds steps it back up (aiming at about 50 FPS). */
export const AUTO_UP_FPS = 58
const UP_S = 8
/** First readings ignored (loading, shader compiles). */
const WARMUP = 2
/** A step down this soon (s) after a step up counts as a failed step up: the next one waits twice as long. */
const FAILED_UP_S = 30
const MAX_BACKOFF = 3
/** Resolution steps, highest first; never below the last one. */
const PIXEL_RATIOS = [1.5, 1.25, 1, 0.75]

export type QualityLevel = { pixelRatio: number; bloom: boolean; shadows: boolean }

/** Levels from the chosen quality down: shadows off, then bloom off, then lower resolution. */
export function qualityLadder(top: QualityProfile, deviceRatio: number): QualityLevel[] {
  const pr = Math.min(deviceRatio, top.pixelRatio)
  const out: QualityLevel[] = [{ pixelRatio: pr, bloom: top.bloom, shadows: top.shadows }]
  if (top.shadows) out.push({ pixelRatio: pr, bloom: top.bloom, shadows: false })
  if (top.bloom) out.push({ pixelRatio: pr, bloom: false, shadows: false })
  for (const r of PIXEL_RATIOS) if (r < pr) out.push({ pixelRatio: r, bloom: false, shadows: false })
  return out
}

/**
 * Grafis otomatis: fed one render-FPS reading per second, steps one level
 * down the ladder when rendering stays slow and back up when it stays smooth.
 * A step up that soon proves too slow makes the next try wait longer.
 */
export class AutoQuality {
  enabled = true
  private ladder: QualityLevel[]
  private index = 0
  private warmup = WARMUP
  private slow = 0
  private fast = 0
  private sinceChange = 0
  private lastChange: 'up' | 'down' | null = null
  private failedUps = 0
  private locked = false

  constructor(ladder: QualityLevel[]) {
    this.ladder = ladder
  }

  get level(): QualityLevel {
    return this.ladder[this.index]
  }

  /** The player chose effects themselves (B): only the resolution is adjusted from now on. */
  get effectsLocked(): boolean {
    return this.locked
  }

  lockEffects(): void {
    if (this.locked) return
    this.locked = true
    const cur = this.level
    const ratios = [...new Set(this.ladder.map((l) => l.pixelRatio))]
    this.ladder = ratios.map((pixelRatio) => ({ pixelRatio, bloom: cur.bloom, shadows: cur.shadows }))
    this.index = ratios.indexOf(cur.pixelRatio)
    this.slow = this.fast = 0
  }

  /** One reading per second; the new level when it changes, else null. */
  feed(fps: number): QualityLevel | null {
    if (!this.enabled) return null
    if (this.warmup > 0) {
      this.warmup--
      return null
    }
    this.sinceChange++
    this.slow = fps < AUTO_DOWN_FPS ? this.slow + 1 : 0
    this.fast = fps > AUTO_UP_FPS ? this.fast + 1 : 0
    if (this.slow >= DOWN_S && this.index < this.ladder.length - 1) {
      this.failedUps = this.lastChange === 'up' && this.sinceChange <= FAILED_UP_S ? Math.min(MAX_BACKOFF, this.failedUps + 1) : 0
      return this.step(1, 'down')
    }
    if (this.fast >= UP_S * 2 ** this.failedUps && this.index > 0) return this.step(-1, 'up')
    return null
  }

  private step(by: number, dir: 'up' | 'down'): QualityLevel {
    this.index += by
    this.slow = this.fast = this.sinceChange = 0
    this.lastChange = dir
    return this.level
  }
}
