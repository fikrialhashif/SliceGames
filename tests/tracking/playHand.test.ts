import { expect, test } from 'vitest'
import { acceptsHand, gestureLabel, handWord, mirrorLandmarks } from '../../src/tracking/playHand'
import { handPose } from '../../src/tracking/palm'
import type { Landmark } from '../../src/types'

/** Right hand, open palm, wrist at the bottom (same shape as the palm tests). */
function openRight(): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }))
  lm[0] = { x: 0.5, y: 0.9, z: 0 }
  lm[9] = { x: 0.5, y: 0.7, z: 0 }
  ;[6, 10, 14, 18].forEach((pip, i) => {
    const x = 0.44 + i * 0.04
    lm[pip] = { x, y: 0.6, z: 0 }
    lm[pip + 2] = { x, y: 0.45, z: 0.01 * i }
  })
  lm[4] = { x: 0.3, y: 0.7, z: 0 }
  return lm
}

test('mirroring flips the image left-right and keeps y and depth', () => {
  const m = mirrorLandmarks([{ x: 0.2, y: 0.3, z: -0.1 }])
  expect(m[0].x).toBeCloseTo(0.8)
  expect(m[0]).toMatchObject({ y: 0.3, z: -0.1 })
})

test('only the chosen hand is played with', () => {
  expect(acceptsHand('Right', 'right')).toBe(true)
  expect(acceptsHand('Left', 'right')).toBe(false)
  expect(acceptsHand('Left', 'left')).toBe(true)
  expect(acceptsHand('Right', 'left')).toBe(false)
})

test('the gesture rules (written for the right hand) read the chosen hand, and only that one', () => {
  const left = mirrorLandmarks(openRight())
  expect(handPose(left, gestureLabel('Left', 'left'))).toBe('open')
  expect(handPose(left, gestureLabel('Left', 'right'))).toBe('other')
  expect(handPose(openRight(), gestureLabel('Right', 'right'))).toBe('open')
  expect(handPose(openRight(), gestureLabel('Right', 'left'))).toBe('other')
})

test('texts name the chosen hand', () => {
  expect(handWord('right')).toBe('kanan')
  expect(handWord('left')).toBe('kiri')
})
