import { expect, test } from 'vitest'
import { HINT_CUTS, hintFor, type HintState } from '../../src/ui/hints'

const base: HintState = { hand: 'right', sign: false, cuts: 0, calibrating: false }

test('guides step by step: show the hand, pinch, then drag and let go', () => {
  expect(hintFor({ ...base, hand: 'none' })).toMatch(/tangan kanan/i)
  expect(hintFor({ ...base, hand: 'left' })).toMatch(/tangan kanan/i)
  expect(hintFor(base)).toMatch(/jempol/i)
  expect(hintFor(base)).toMatch(/telunjuk/i)
  expect(hintFor({ ...base, sign: true })).toMatch(/lepas/i)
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

test('gun skill: explains the pistol sign, then the upward kick', () => {
  const gun: HintState = { ...base, skill: 'gun' }
  expect(hintFor(gun)).toMatch(/telunjuk/i)
  expect(hintFor(gun)).toMatch(/jempol/i)
  expect(hintFor(gun)).not.toBe(hintFor(base))
  expect(hintFor({ ...gun, sign: true })).toMatch(/ke atas/i)
  expect(hintFor({ ...gun, sign: true, cuts: HINT_CUTS })).toBeNull()
  expect(hintFor({ ...gun, hand: 'none' })).toMatch(/tangan kanan/i)
})
