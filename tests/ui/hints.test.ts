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

test('black hole skill: open the palm, hold it (counting down), then a fist to blow it up', () => {
  const hole: HintState = { ...base, skill: 'hole' }
  expect(hintFor(hole)).toMatch(/telapak/i)
  expect(hintFor(hole)).toMatch(/4 detik/)
  expect(hintFor({ ...hole, hole: { phase: 'charging', progress: 0.5 } })).toMatch(/2 detik/)
  expect(hintFor({ ...hole, hole: { phase: 'active', progress: 1 } })).toMatch(/genggam/i)
  // Many uses later it still counts down: six seconds is long without feedback.
  expect(hintFor({ ...hole, cuts: 50, hole: { phase: 'charging', progress: 0.2 } })).not.toBeNull()
})

test('an active black hole reminds how to stop it, whatever skill is selected', () => {
  expect(hintFor({ ...base, cuts: 50, hole: { phase: 'active', progress: 1 } })).toMatch(/genggam/i)
})

test('Angkat skill: pinch over something to hold it, then move and open to throw', () => {
  const lift: HintState = { ...base, skill: 'lift' }
  expect(hintFor(lift)).toMatch(/jepit/i)
  expect(hintFor({ ...lift, sign: true })).toMatch(/lepas/i)
  expect(hintFor({ ...lift, cuts: 5 })).toBeNull()
})

test('Hentak skill: open palm, then push it quickly toward the camera', () => {
  const push: HintState = { ...base, skill: 'push' }
  expect(hintFor(push)).toMatch(/telapak/i)
  expect(hintFor({ ...push, sign: true })).toMatch(/dorong/i)
})

test('left-handed play: asks for the left hand, and the right hand is the wrong one', () => {
  expect(hintFor({ ...base, hand: 'none', playHand: 'left' })).toMatch(/tangan kiri/i)
  expect(hintFor({ ...base, hand: 'right', playHand: 'left' })).toMatch(/pakai tangan kiri/i)
  expect(hintFor({ ...base, hand: 'left', playHand: 'left' })).not.toMatch(/pakai tangan/i)
})

test('a full Lluvia Astral meter says how to cast it, and counts the hold', () => {
  expect(hintFor({ ...base, cuts: 99, astral: 'ready' })).toMatch(/kedua telapak/i)
  expect(hintFor({ ...base, cuts: 99, astral: 0.5 })).toMatch(/tahan/i)
  expect(hintFor({ ...base, cuts: 99 })).toBe(null)
  expect(hintFor({ ...base, hand: 'none', astral: 'ready' })).toMatch(/kedua telapak/i)
})

test('a ready Lluvia Astral hint tells how many hands the camera sees', () => {
  expect(hintFor({ ...base, cuts: 99, astral: 'ready', handsSeen: 1 })).toMatch(/1\/2 tangan/)
  expect(hintFor({ ...base, cuts: 99, astral: 'ready', handsSeen: 2 })).toMatch(/2\/2 tangan/)
})
