import { expect, test } from 'vitest'
import { SLOWMO_DRAW, SLOWMO_MAX_S, SlowMo } from '../../src/world/slowmo'

const DT = 1 / 60
function run(s: SlowMo, secs: number, drawing: boolean): number {
  let k = 1
  for (let i = 0; i < Math.round(secs / DT); i++) k = s.update(DT, drawing)
  return k
}

test('starts at normal speed', () => {
  expect(new SlowMo().update(DT, false)).toBeCloseTo(1)
})

test('slows down quickly while a cut line is being drawn', () => {
  const s = new SlowMo()
  expect(run(s, 0.4, true)).toBeCloseTo(SLOWMO_DRAW, 2)
})

test('the slow-down wears off after a while, even if the pinch is held', () => {
  const s = new SlowMo()
  expect(run(s, SLOWMO_MAX_S + 1, true)).toBeGreaterThan(0.95)
})

test('back to normal speed soon after letting go', () => {
  const s = new SlowMo()
  run(s, 1, true)
  expect(run(s, 0.6, false)).toBeGreaterThan(0.95)
})

test('a cut burst freezes time for a moment, then recovers', () => {
  const s = new SlowMo()
  s.burst()
  expect(run(s, 0.1, false)).toBeLessThan(0.2)
  expect(run(s, 1, false)).toBeGreaterThan(0.95)
})

test('a new stroke can start right after a long one', () => {
  const s = new SlowMo()
  run(s, SLOWMO_MAX_S + 1, true)
  run(s, 0.5, false)
  expect(run(s, 0.4, true)).toBeCloseTo(SLOWMO_DRAW, 2)
})

test('a longer, gentler burst for a big moment: slowed for its hold, then back to normal', () => {
  const s = new SlowMo()
  s.burst(0.8, 0.3)
  expect(s.update(0.1, false)).toBeCloseTo(0.3)
  for (let t = 0.1; t < 0.75; t += 0.1) expect(s.update(0.1, false)).toBeCloseTo(0.3)
  let k = 0
  for (let i = 0; i < 60; i++) k = s.update(1 / 60, false)
  expect(k).toBe(1)
})
