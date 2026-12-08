import type { Landmark } from '../types'

/** The webcam shape every gesture threshold (and the 3D hand) was tuned for. */
const TUNED_ASPECT = 4 / 3

/**
 * Landmarks from a webcam of another shape (e.g. 16:9 HD), mapped into the 4:3 frame of the same width,
 * so distances and angles mean what they did at 640×480. x and z (scaled like x) keep; y squeezes about the centre.
 */
export function toFourThree(lm: readonly Landmark[], aspect: number): Landmark[] {
  const k = TUNED_ASPECT / aspect
  if (Math.abs(k - 1) < 1e-6) return lm.map(({ x, y, z }) => ({ x, y, z }))
  return lm.map(({ x, y, z }) => ({ x, y: 0.5 + (y - 0.5) * k, z }))
}

/** Back from the 4:3 frame to the webcam image's own y (0 top … 1 bottom), to draw over the preview. */
export function fromFourThree(y: number, aspect: number): number {
  return 0.5 + (y - 0.5) / (TUNED_ASPECT / aspect)
}
