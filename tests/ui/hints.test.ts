import { expect, test } from 'vitest'
import { HINT_CUTS, hintFor, type HintState } from '../../src/ui/hints'

const base: HintState = { hand: 'right', sign: false, cuts: 0, calibrating: false }

test('guides step by step: show the hand, make the sign, then swipe', () => {
  expect(hintFor({ ...base, hand: 'none' })).toMatch(/tangan kanan/i)
  expect(hintFor({ ...base, hand: 'left' })).toMatch(/tangan kanan/i)
  expect(hintFor(base)).toMatch(/sign/i)
  expect(hintFor({ ...base, sign: true })).toMatch(/kibas/i)
})

test('every state gets a different hint', () => {
  const all = [hintFor({ ...base, hand: 'none' }), hintFor({ ...base, hand: 'left' }), hintFor(base), hintFor({ ...base, sign: true })]
  expect(new Set(all).size).toBe(4)
})

test('sign and swipe hints go away once the player has cut a few times', () => {
  expect(hintFor({ ...base, cuts: HINT_CUTS })).toBeNull()
  expect(hintFor({ ...base, sign: true, cuts: HINT_CUTS })).toBeNull()
  expect(hintFor({ ...base, hand: 'left', cuts: HINT_CUTS })).toBeNull()
})

test('a missing hand is always pointed out', () => {
  expect(hintFor({ ...base, hand: 'none', cuts: 100 })).not.toBeNull()
})

test('no hints during calibration (it has its own banner)', () => {
  expect(hintFor({ ...base, hand: 'none', calibrating: true })).toBeNull()
  expect(hintFor({ ...base, calibrating: true })).toBeNull()
})
