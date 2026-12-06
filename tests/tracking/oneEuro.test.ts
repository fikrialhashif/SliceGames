import { expect, test } from 'vitest'
import { OneEuroFilter } from '../../src/tracking/oneEuro'

test('first sample passes through', () => {
  expect(new OneEuroFilter().filter(5, 0)).toBe(5)
})

test('reduces jitter on a constant signal with noise', () => {
  const f = new OneEuroFilter()
  let maxDev = 0
  for (let i = 0; i < 120; i++) {
    const y = f.filter(1 + (i % 2 ? 0.05 : -0.05), i / 60)
    if (i > 30) maxDev = Math.max(maxDev, Math.abs(y - 1))
  }
  expect(maxDev).toBeLessThan(0.03)
})

test('reset makes next sample pass through', () => {
  const f = new OneEuroFilter()
  f.filter(0, 0)
  f.filter(0, 0.016)
  f.reset()
  expect(f.filter(9, 1)).toBe(9)
})
