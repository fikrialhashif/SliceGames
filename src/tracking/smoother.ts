import { ONE_EURO_BETA, ONE_EURO_MIN_CUTOFF } from '../config'
import type { Landmark } from '../types'
import { OneEuroFilter } from './oneEuro'

/** Per-landmark, per-axis One Euro smoothing tuned for normalised (0..1) coordinates. */
export class LandmarkSmoother {
  private readonly f = Array.from({ length: 21 * 3 }, () => new OneEuroFilter(ONE_EURO_MIN_CUTOFF, ONE_EURO_BETA))

  smooth(lm: Landmark[], t: number): Landmark[] {
    return lm.map((p, i) => ({
      x: this.f[i * 3].filter(p.x, t),
      y: this.f[i * 3 + 1].filter(p.y, t),
      z: this.f[i * 3 + 2].filter(p.z, t),
    }))
  }

  reset(): void {
    this.f.forEach((f) => f.reset())
  }
}
