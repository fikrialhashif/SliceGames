import { expect, test } from 'vitest'
import { Calibrator, computeThresholds, parseThresholds, type Ratios } from '../../src/tracking/calibration'
import { isSlashSign } from '../../src/tracking/sign'
import { SLASH_SIGN } from '../fixtures/hands'

const sign = (k = 0): Ratios => ({ index: 1.25 + k, middle: 1.28 + k, ring: 0.8 + k, pinky: 0.85 + k })

test('thresholds sit between the user’s straight and curled fingers', () => {
  const t = computeThresholds(Array.from({ length: 30 }, () => sign()))!
  expect(t.extend).toBeLessThan(1.25)
  expect(t.extend).toBeGreaterThan(0.85)
  expect(t.curl).toBeGreaterThan(0.85)
  expect(t.curl).toBeLessThan(t.extend)
})

test('no clear sign (fingers alike) gives null', () => {
  const flat: Ratios = { index: 1.3, middle: 1.3, ring: 1.25, pinky: 1.28 }
  expect(computeThresholds(Array.from({ length: 30 }, () => flat))).toBeNull()
})

test('too few samples gives null', () => {
  expect(computeThresholds([sign(), sign()])).toBeNull()
})

test('median ignores a few bad frames', () => {
  const samples = [...Array.from({ length: 27 }, () => sign()), ...Array.from({ length: 3 }, () => sign(-0.7))]
  expect(computeThresholds(samples)!.extend).toBeGreaterThan(1)
})

test('calibrator collects 2 s of right-hand frames, then reports done', () => {
  const c = new Calibrator(0)
  let s = c.feed(null, 0.5)
  expect(s.phase).toBe('collecting')
  for (let i = 0; i <= 66; i++) s = c.feed(sign(), 1 + i / 30)
  expect(s.phase).toBe('done')
  if (s.phase === 'done') expect(s.thresholds.curl).toBeLessThan(s.thresholds.extend)
})

test('calibrator reports progress while collecting', () => {
  const c = new Calibrator(0)
  c.feed(sign(), 0)
  const s = c.feed(sign(), 1)
  expect(s.phase).toBe('collecting')
  if (s.phase === 'collecting') expect(s.progress).toBeCloseTo(0.5, 1)
})

test('calibrator fails after a timeout without a usable sign', () => {
  const c = new Calibrator(0)
  expect(c.feed(null, 9).phase).toBe('failed')
})

test('saved thresholds are validated when loaded', () => {
  expect(parseThresholds('{"extend":1.2,"curl":1.0}')).toEqual({ extend: 1.2, curl: 1.0 })
  expect(parseThresholds('{"extend":1.0,"curl":1.2}')).toBeNull()
  expect(parseThresholds('nope')).toBeNull()
  expect(parseThresholds(null)).toBeNull()
})

test('isSlashSign uses custom thresholds when given', () => {
  expect(isSlashSign(SLASH_SIGN, 'Right', { extend: 1.5, curl: 1.25 })).toBe(false)
  expect(isSlashSign(SLASH_SIGN, 'Right', { extend: 1.3, curl: 1.25 })).toBe(true)
})
