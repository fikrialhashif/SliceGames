import { expect, test } from 'vitest'
import { SWAP_HANDEDNESS } from '../../src/config'
import { distinctHands, nextTimestamp, normalizeHandedness, pickHand, trackerOptions } from '../../src/tracking/handTracker'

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
  // Two hands: the playing hand, and the other for Lluvia Astral's two open palms.
  expect(o.numHands).toBe(2)
  expect(o.runningMode).toBe('VIDEO')
  expect(o.minHandDetectionConfidence).toBeLessThanOrEqual(0.3)
  expect(o.minHandPresenceConfidence).toBeLessThanOrEqual(0.3)
  expect(o.minTrackingConfidence).toBeLessThanOrEqual(0.3)
})

test('with two hands in view the playing hand drives the skills; with one, that one is used', () => {
  const lm = [{ x: 0, y: 0, z: 0 }]
  const L = { landmarks: lm, handedness: 'Left' as const }
  const R = { landmarks: lm, handedness: 'Right' as const }
  expect(pickHand([L, R], 'right')).toBe(R)
  expect(pickHand([R, L], 'left')).toBe(L)
  expect(pickHand([L], 'right')).toBe(L)
  expect(pickHand([], 'right')).toBe(null)
})

test('two detections of the same hand count once; two separate hands stay two', () => {
  const at = (x: number) => Array.from({ length: 21 }, (_, i) => ({ x: x + (i % 5) * 0.02, y: 0.5 + i * 0.01, z: 0 }))
  const a = { landmarks: at(0.3), handedness: 'Right' as const }
  const sameAgain = { landmarks: at(0.31), handedness: 'Left' as const }
  const other = { landmarks: at(0.7), handedness: 'Left' as const }
  expect(distinctHands([a, sameAgain])).toEqual([a])
  expect(distinctHands([a, other])).toEqual([a, other])
})
