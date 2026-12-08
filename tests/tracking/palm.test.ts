import { expect, test } from 'vitest'
import { HOLE_CHARGE_S, HoleCaster, handPose, isFist, isOpenPalm, palmPose } from '../../src/tracking/palm'
import { mirrorLandmarks } from '../../src/tracking/playHand'
import { FIST as FIST_HAND, OPEN_PALM } from '../fixtures/hands'
import type { Landmark } from '../../src/types'

/** Right hand, wrist at the bottom; each long finger straight or curled, thumb out or tucked. */
function hand(fingers: [boolean, boolean, boolean, boolean], thumbOut: boolean): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }))
  lm[0] = { x: 0.5, y: 0.9, z: 0 }
  lm[9] = { x: 0.5, y: 0.7, z: 0 }
  const pips = [6, 10, 14, 18]
  fingers.forEach((straight, i) => {
    const x = 0.44 + i * 0.04
    lm[pips[i]] = { x, y: 0.6, z: 0 }
    lm[pips[i] + 2] = { x, y: straight ? 0.45 : 0.72, z: 0 }
  })
  lm[4] = thumbOut ? { x: 0.3, y: 0.7, z: 0 } : { x: 0.47, y: 0.72, z: 0 }
  return lm
}

const OPEN = hand([true, true, true, true], true)
const FIST = hand([false, false, false, false], false)

test('open palm: all five fingers out, right hand only', () => {
  expect(isOpenPalm(OPEN, 'Right')).toBe(true)
  expect(isOpenPalm(OPEN, 'Left')).toBe(false)
  expect(isOpenPalm(hand([true, true, false, true], true), 'Right')).toBe(false)
  expect(isOpenPalm(hand([true, true, true, true], false), 'Right')).toBe(false)
})

test('fist: all four long fingers curled', () => {
  expect(isFist(FIST, 'Right')).toBe(true)
  expect(isFist(hand([false, false, false, false], true), 'Right')).toBe(true)
  expect(isFist(hand([true, false, false, false], false), 'Right')).toBe(false)
  expect(isFist(FIST, 'Left')).toBe(false)
})

test('handPose names the pose', () => {
  expect(handPose(OPEN, 'Right')).toBe('open')
  expect(handPose(FIST, 'Right')).toBe('fist')
  expect(handPose(hand([true, true, false, false], false), 'Right')).toBe('other')
})

const DT = 1 / 30
type Pose = 'open' | 'fist' | 'other' | null
function run(c: HoleCaster, pose: Pose, secs: number, t0: number, canCharge = true) {
  let t = t0
  const events: string[] = []
  let last = c.push(pose, t, canCharge)
  for (let i = 0; i < Math.round(secs / DT); i++) {
    t += DT
    last = c.push(pose, t, canCharge)
    if (last.event) events.push(last.event)
  }
  return { last, t, events }
}

test('holding an open palm for the full charge time summons the black hole once', () => {
  const c = new HoleCaster()
  const half = run(c, 'open', HOLE_CHARGE_S / 2, 0)
  expect(half.last.phase).toBe('charging')
  expect(half.last.progress).toBeCloseTo(0.5, 1)
  expect(half.events).toEqual([])
  const rest = run(c, 'open', HOLE_CHARGE_S / 2 + 1, half.t)
  expect(rest.events).toEqual(['spawn'])
  expect(rest.last.phase).toBe('active')
})

test('closing the hand during the charge starts it over', () => {
  const c = new HoleCaster()
  const a = run(c, 'open', 3, 0)
  const b = run(c, 'other', 0.6, a.t)
  expect(b.last.phase).toBe('idle')
  expect(run(c, 'open', 1, b.t).last.progress).toBeLessThan(0.25)
})

test('a short tracking dropout does not lose the charge', () => {
  const c = new HoleCaster()
  const a = run(c, 'open', 3, 0)
  const b = run(c, null, 0.2, a.t)
  expect(b.last.phase).toBe('charging')
  expect(run(c, 'open', 0.1, b.t).last.progress).toBeGreaterThan(0.45)
})

test('no charging unless the skill allows it', () => {
  const c = new HoleCaster()
  expect(run(c, 'open', HOLE_CHARGE_S + 1, 0, false).last.phase).toBe('idle')
})

test('a fist collapses an active black hole, from any skill', () => {
  const c = new HoleCaster()
  const a = run(c, 'open', HOLE_CHARGE_S + 0.5, 0)
  const b = run(c, 'open', 2, a.t)
  expect(b.events).toEqual([])
  const f = run(c, 'fist', 0.5, b.t, false)
  expect(f.events).toEqual(['collapse'])
  expect(f.last.phase).toBe('idle')
})

test('after a collapse the palm must open again (fresh) to charge a new one', () => {
  const c = new HoleCaster()
  const a = run(c, 'open', HOLE_CHARGE_S + 0.5, 0)
  const f = run(c, 'fist', 0.5, a.t)
  const again = run(c, 'open', HOLE_CHARGE_S + 0.5, f.t)
  expect(again.events).toEqual(['spawn'])
})

test('a black hole is summoned after holding the open palm for 4 seconds', () => {
  expect(HOLE_CHARGE_S).toBe(4)
})

test('pausing mid-charge drops the charge, so it does not fire the moment play resumes', () => {
  const c = new HoleCaster()
  c.push('open', 0, true)
  expect(c.push('open', 1, true).phase).toBe('charging')
  c.cancelCharge()
  // Resumed much later with the palm still open: charging starts over.
  const s = c.push('open', 30, true)
  expect(s.event).toBeNull()
  expect(s.progress).toBe(0)
})

test('pausing keeps an open black hole open', () => {
  const c = new HoleCaster()
  for (let t = 0; t <= HOLE_CHARGE_S + 0.1; t += 0.1) c.push('open', t, true)
  c.cancelCharge()
  expect(c.push('other', HOLE_CHARGE_S + 1, true).phase).toBe('active')
})

test('palmPose reads the off hand too: a mirrored (left) open palm or fist counts', () => {
  expect(palmPose(OPEN_PALM)).toBe('open')
  expect(palmPose(mirrorLandmarks(OPEN_PALM))).toBe('open')
  expect(palmPose(mirrorLandmarks(FIST_HAND))).toBe('fist')
})
