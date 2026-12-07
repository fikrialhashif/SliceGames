import { expect, test } from 'vitest'
import { FpsGuard } from '../../src/render/fpsGuard'

test('trips after several slow seconds in a row', () => {
  const g = new FpsGuard(45, 3)
  expect(g.feed(30)).toBe(false)
  expect(g.feed(30)).toBe(false)
  expect(g.feed(30)).toBe(true)
})

test('a fast second resets the count', () => {
  const g = new FpsGuard(45, 3)
  g.feed(30)
  g.feed(30)
  g.feed(60)
  expect(g.feed(30)).toBe(false)
  expect(g.feed(30)).toBe(false)
  expect(g.feed(30)).toBe(true)
})

test('trips only once, and never after the player chose the setting', () => {
  const g = new FpsGuard(45, 2)
  g.feed(10)
  expect(g.feed(10)).toBe(true)
  expect(g.feed(10)).toBe(false)
  expect(g.feed(10)).toBe(false)
  const h = new FpsGuard(45, 2)
  h.userChose()
  h.feed(10)
  expect(h.feed(10)).toBe(false)
})

test('ignores the first second (start-up hitch)', () => {
  const g = new FpsGuard(45, 1, 1)
  expect(g.feed(5)).toBe(false)
  expect(g.feed(5)).toBe(true)
})
