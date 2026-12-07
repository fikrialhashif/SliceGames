/**
 * Decides when to switch an optional effect off because rendering is too slow:
 * `seconds` consecutive per-second readings below `minFps` (after skipping the
 * first `warmup` readings) trip it once. A player's own choice wins for good.
 */
export class FpsGuard {
  private readonly minFps: number
  private readonly seconds: number
  private warmup: number
  private slow = 0
  private done = false

  constructor(minFps: number, seconds: number, warmup = 0) {
    this.minFps = minFps
    this.seconds = seconds
    this.warmup = warmup
  }

  /** Feed one render-FPS reading per second; true exactly when the effect should be switched off. */
  feed(fps: number): boolean {
    if (this.done) return false
    if (this.warmup > 0) {
      this.warmup--
      return false
    }
    this.slow = fps < this.minFps ? this.slow + 1 : 0
    if (this.slow < this.seconds) return false
    this.done = true
    return true
  }

  userChose(): void {
    this.done = true
  }
}
