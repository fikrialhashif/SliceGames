import { expect, test } from 'vitest'
import type { HandResult } from '../../src/tracking/handTracker'
import { bothHands, handGap, palmCentre, splitHands, TwoHands } from '../../src/tracking/twoHands'
import type { Landmark } from '../../src/types'

/** A flat hand: wrist at (x, y), middle knuckle 0.1 above, fingers spread around. */
function hand(x: number, y: number, handedness: 'Left' | 'Right'): HandResult {
  const landmarks: Landmark[] = Array.from({ length: 21 }, (_, i) => ({ x: x + ((i % 5) - 2) * 0.01, y: y - 0.1 * (i > 0 ? 1 : 0), z: 0 }))
  landmarks[0] = { x, y, z: 0 }
  landmarks[9] = { x, y: y - 0.1, z: 0 }
  return { landmarks, handedness }
}

test('splitHands: the playing hand drives, the other one is the off hand', () => {
  const r = hand(0.3, 0.6, 'Right')
  const l = hand(0.7, 0.6, 'Left')
  expect(splitHands([l, r], 'right')).toEqual({ play: r, off: l })
  expect(splitHands([r, l], 'left')).toEqual({ play: l, off: r })
  // One hand only: it drives whichever it is (as the tracker picks it), and there is no off hand.
  expect(splitHands([l], 'right')).toEqual({ play: l, off: null })
  expect(splitHands([], 'right')).toEqual({ play: null, off: null })
  // Both labelled the same: the first drives, the second is the off hand.
  const r2 = hand(0.7, 0.6, 'Right')
  expect(splitHands([r, r2], 'right')).toEqual({ play: r, off: r2 })
})

test('TwoHands smooths each side on its own and keeps a hand through a short dropout', () => {
  const th = new TwoHands(0.2)
  const r = hand(0.3, 0.6, 'Right')
  const l = hand(0.7, 0.6, 'Left')
  let p = th.update([r, l], 'right', 0)
  expect(p.play![0].x).toBeCloseTo(0.3)
  expect(p.off![0].x).toBeCloseTo(0.7)
  expect(p.offHandedness).toBe('Left')
  // The off hand blinks out for 0.1 s: still shown. Gone for longer: null.
  p = th.update([r], 'right', 0.1)
  expect(p.off![0].x).toBeCloseTo(0.7)
  p = th.update([r], 'right', 0.5)
  expect(p.off).toBeNull()
  // Moving a little is smoothed (lags behind), not copied.
  th.update([r, l], 'right', 0.6)
  p = th.update([r, hand(0.72, 0.6, 'Left')], 'right', 0.62)
  expect(p.off![0].x).toBeGreaterThan(0.7)
  expect(p.off![0].x).toBeLessThan(0.72)
})

test('TwoHands starts a side afresh when its hand jumps across the picture (a different hand took the slot)', () => {
  const th = new TwoHands(0.2)
  th.update([hand(0.3, 0.6, 'Right'), hand(0.8, 0.6, 'Left')], 'right', 0)
  const p = th.update([hand(0.3, 0.6, 'Right'), hand(0.2, 0.3, 'Left')], 'right', 0.03)
  expect(p.off![0].x).toBeCloseTo(0.2)
  expect(p.off![0].y).toBeCloseTo(0.3)
})

test('bothHands and handGap: two-hand poses read both hands and how far apart they are', () => {
  const th = new TwoHands(0.2)
  const one = th.update([hand(0.3, 0.6, 'Right')], 'right', 0)
  expect(bothHands(one)).toBe(false)
  expect(handGap(one)).toBeNull()
  const p = new TwoHands(0.2).update([hand(0.3, 0.6, 'Right'), hand(0.7, 0.6, 'Left')], 'right', 0)
  expect(bothHands(p)).toBe(true)
  // Palm centres 0.4 apart, each hand 0.1 from wrist to middle knuckle: 4 hand lengths.
  expect(handGap(p)).toBeCloseTo(4, 1)
  expect(palmCentre(p.play!).x).toBeCloseTo(0.3, 2)
})
