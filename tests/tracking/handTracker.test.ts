import { expect, test } from 'vitest'
import { SWAP_HANDEDNESS } from '../../src/config'
import { nextTimestamp, normalizeHandedness, trackerOptions } from '../../src/tracking/handTracker'

test('timestamp never goes backwards', () => {
  expect(nextTimestamp(100, 50)).toBe(101)
})

test('timestamp follows the clock when it moves forward', () => {
  expect(nextTimestamp(100, 200)).toBe(200)
})

test('equal clock still advances', () => {
  expect(nextTimestamp(100, 100)).toBe(101)
})

test('handedness label is kept as-is when swap is off', () => {
  expect(normalizeHandedness('Right', false)).toBe('Right')
  expect(normalizeHandedness('Left', false)).toBe('Left')
})

test('handedness label is flipped when swap is on', () => {
  expect(normalizeHandedness('Right', true)).toBe('Left')
})

test('config does not swap: the real right hand arrives labelled Right (verified on device)', () => {
  expect(SWAP_HANDEDNESS).toBe(false)
})

test('tracker options keep a blurred fast hand (low confidence thresholds)', () => {
  const o = trackerOptions('GPU', '/')
  expect(o.numHands).toBe(1)
  expect(o.runningMode).toBe('VIDEO')
  expect(o.minHandDetectionConfidence).toBeLessThanOrEqual(0.3)
  expect(o.minHandPresenceConfidence).toBeLessThanOrEqual(0.3)
  expect(o.minTrackingConfidence).toBeLessThanOrEqual(0.3)
})
