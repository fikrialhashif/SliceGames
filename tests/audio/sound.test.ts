import { expect, test } from 'vitest'
import { slashParams, sliceLayers } from '../../src/audio/sound'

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

test('a slice hit is made only of filtered noise (no ringing tones that sound like a sword clash)', () => {
  for (const n of [1, 3, 5]) {
    const layers = sliceLayers(n)
    expect(layers.length).toBeGreaterThan(0)
    for (const l of layers) expect(l.source).toBe('noise')
  }
})

test('the bright part of a slice is short and crisp', () => {
  const bright = sliceLayers(1).filter((l) => l.filter === 'highpass' || (l.filter === 'bandpass' && l.freqFrom > 2000))
  expect(bright.length).toBeGreaterThan(0)
  for (const l of bright) expect(l.attack + l.decay).toBeLessThan(0.16)
})

test('more objects cut sound fuller but never clip', () => {
  const g = (n: number) => sliceLayers(n).reduce((s, l) => s + l.gain, 0)
  expect(g(4)).toBeGreaterThan(g(1))
  for (const l of sliceLayers(10)) expect(l.gain).toBeLessThanOrEqual(1)
})
