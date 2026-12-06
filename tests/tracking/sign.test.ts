import { expect, test } from 'vitest'
import { fingerRatios, isSlashSign } from '../../src/tracking/sign'
import { FIST, OPEN_PALM, POINT_ONE, SLASH_SIGN } from '../fixtures/hands'

test('fixtures have 21 points', () => {
  for (const h of [SLASH_SIGN, OPEN_PALM, FIST, POINT_ONE]) expect(h).toHaveLength(21)
})
test('slash sign with right hand is detected', () => {
  expect(isSlashSign(SLASH_SIGN, 'Right')).toBe(true)
})
test('open palm is not the sign', () => {
  expect(isSlashSign(OPEN_PALM, 'Right')).toBe(false)
})
test('fist is not the sign', () => {
  expect(isSlashSign(FIST, 'Right')).toBe(false)
})
test('pointing with one finger is not the sign', () => {
  expect(isSlashSign(POINT_ONE, 'Right')).toBe(false)
})
test('slash sign with the left hand is ignored', () => {
  expect(isSlashSign(SLASH_SIGN, 'Left')).toBe(false)
})
test('landmark array of wrong length is rejected', () => {
  expect(isSlashSign(SLASH_SIGN.slice(0, 20), 'Right')).toBe(false)
  expect(isSlashSign([], 'Right')).toBe(false)
})

test('fingerRatios reports straight fingers high and curled fingers low', () => {
  const r = fingerRatios(SLASH_SIGN)
  expect(r.index).toBeGreaterThanOrEqual(1.3)
  expect(r.middle).toBeGreaterThanOrEqual(1.3)
  expect(r.ring).toBeLessThan(1.25)
  expect(r.pinky).toBeLessThan(1.25)
})
