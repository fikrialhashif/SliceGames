import { expect, test } from 'vitest'
import { SWAP_HANDEDNESS } from '../../src/config'
import { fromFourThree, toFourThree } from '../../src/tracking/frame'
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

test('landmarks from a 16:9 webcam are mapped into the 4:3 frame the gestures were tuned for', () => {
  // Same width; the 16:9 image is the middle band of a 4:3 one, so y squeezes by (4/3)/(16/9) = 0.75 about the centre.
  const lm = [{ x: 0.2, y: 0, z: -0.1 }, { x: 0.8, y: 1, z: 0.05 }, { x: 0.5, y: 0.5, z: 0 }]
  const out = toFourThree(lm, 16 / 9)
  expect(out[0]).toEqual({ x: 0.2, y: 0.125, z: -0.1 })
  expect(out[1].y).toBeCloseTo(0.875)
  expect(out[2].y).toBeCloseTo(0.5)
  // Shape-true: a square in the 16:9 picture (0.1 widths across, 0.1·16/9 heights down) is a square in the 4:3 frame (4 by 3 units).
  const sq = toFourThree([{ x: 0.4, y: 0.4, z: 0 }, { x: 0.5, y: 0.4 + 0.1 * (16 / 9), z: 0 }], 16 / 9)
  expect((sq[1].x - sq[0].x) * 4).toBeCloseTo((sq[1].y - sq[0].y) * 3)
  // A 4:3 webcam is left alone, and the preview can map points back.
  expect(toFourThree(lm, 4 / 3)).toEqual(lm)
  expect(fromFourThree(out[1].y, 16 / 9)).toBeCloseTo(1)
})
