import { expect, test } from 'vitest'
import { nextTimestamp } from '../../src/tracking/handTracker'

test('timestamp never goes backwards', () => {
  expect(nextTimestamp(100, 50)).toBe(101)
})

test('timestamp follows the clock when it moves forward', () => {
  expect(nextTimestamp(100, 200)).toBe(200)
})

test('equal clock still advances', () => {
  expect(nextTimestamp(100, 100)).toBe(101)
})
