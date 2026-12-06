// One Euro filter (Casiez, Roussel, Vogel 2012): adaptive low-pass that
// smooths jitter at low speed and keeps lag low at high speed.

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dt)
}

export class OneEuroFilter {
  private readonly minCutoff: number
  private readonly beta: number
  private readonly dCutoff: number
  private prevX: number | null = null
  private prevDx = 0
  private prevT = 0

  constructor(minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff
    this.beta = beta
    this.dCutoff = dCutoff
  }

  filter(x: number, tSec: number): number {
    if (this.prevX === null) {
      this.prevX = x
      this.prevDx = 0
      this.prevT = tSec
      return x
    }
    const dt = tSec - this.prevT
    if (dt <= 0) return this.prevX
    const dx = (x - this.prevX) / dt
    const aD = alpha(this.dCutoff, dt)
    const dxHat = aD * dx + (1 - aD) * this.prevDx
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat)
    const a = alpha(cutoff, dt)
    const xHat = a * x + (1 - a) * this.prevX
    this.prevX = xHat
    this.prevDx = dxHat
    this.prevT = tSec
    return xHat
  }

  reset(): void {
    this.prevX = null
    this.prevDx = 0
  }
}
