import { expect, test } from 'vitest'
import { HandHold } from '../../src/tracking/handHold'
import { SLASH_SIGN } from '../fixtures/hands'

test('a visible hand passes straight through', () => {
  const h = new HandHold(0.2)
  expect(h.update(SLASH_SIGN, 0)).toBe(SLASH_SIGN)
  expect(h.lost()).toBe(false)
})

test('a short loss keeps showing the last hand', () => {
  const h = new HandHold(0.2)
  h.update(SLASH_SIGN, 0)
  expect(h.update(null, 0.15)).toBe(SLASH_SIGN)
  expect(h.lost()).toBe(false)
})

test('a loss longer than the grace hides the hand', () => {
  const h = new HandHold(0.2)
  h.update(SLASH_SIGN, 0)
  expect(h.update(null, 0.25)).toBeNull()
  expect(h.lost()).toBe(true)
})

test('nothing seen yet means no hand', () => {
  expect(new HandHold(0.2).update(null, 0)).toBeNull()
})
