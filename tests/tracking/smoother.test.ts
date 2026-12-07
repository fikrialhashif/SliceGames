import { expect, test } from 'vitest'
import { LandmarkSmoother } from '../../src/tracking/smoother'
import type { Landmark } from '../../src/types'

const hand = (x: number): Landmark[] => Array.from({ length: 21 }, () => ({ x, y: 0.5, z: 0 }))

test('a fast swipe is followed closely (little lag when the hand stops)', () => {
  const s = new LandmarkSmoother()
  let out: Landmark[] = []
  // 0.6 of the image width in 0.25 s at 30 Hz, then stop.
  for (let i = 0; i <= 8; i++) out = s.smooth(hand(0.2 + (0.6 * i) / 8), i / 30)
  expect(Math.abs(out[8].x - 0.8)).toBeLessThan(0.06)
})

test('small jitter on a still hand is still smoothed', () => {
  const s = new LandmarkSmoother()
  let maxDev = 0
  for (let i = 0; i < 90; i++) {
    const out = s.smooth(hand(0.5 + (i % 2 ? 0.004 : -0.004)), i / 30)
    if (i > 15) maxDev = Math.max(maxDev, Math.abs(out[8].x - 0.5))
  }
  expect(maxDev).toBeLessThan(0.0035)
})
