import { expect, test } from 'vitest'
import { slashParams } from '../../src/audio/sound'

test('faster swipes are louder and snappier', () => {
  const slow = slashParams(2)
  const fast = slashParams(12)
  expect(fast.gain).toBeGreaterThan(slow.gain)
  expect(fast.duration).toBeLessThan(slow.duration)
  expect(fast.sweepFrom).toBeGreaterThan(slow.sweepFrom)
})

test('parameters stay in a safe range for any speed', () => {
  for (const v of [0, 1, 5, 50, 1000, Number.NaN]) {
    const p = slashParams(v)
    expect(p.gain).toBeGreaterThan(0)
    expect(p.gain).toBeLessThanOrEqual(1)
    expect(p.duration).toBeGreaterThanOrEqual(0.08)
    expect(p.duration).toBeLessThanOrEqual(0.3)
  }
})
