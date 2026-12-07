import { expect, test } from 'vitest'
import { handScale, PalmPush, PUSH_COOLDOWN_S } from '../../src/tracking/push'
import { OPEN_PALM } from '../fixtures/hands'

const FPS = 30
/** Feed (pose, scale) per frame; returns the frames a push fired on and their strengths. */
function run(p: PalmPush, frames: [('open' | 'fist' | 'other' | null), number][], t0 = 0) {
  const out: { frame: number; strength: number }[] = []
  frames.forEach(([pose, s], i) => {
    const r = p.push(pose, s, t0 + i / FPS)
    if (r) out.push({ frame: i, ...r })
  })
  return out
}
const hold = (n: number, s = 0.2, pose: 'open' | 'fist' | 'other' = 'open') => Array.from({ length: n }, () => [pose, s] as [typeof pose, number])
/** Hand grows from s0 to s1 over n frames (moving toward the webcam). */
const grow = (n: number, s0: number, s1: number, pose: 'open' | 'fist' | 'other' = 'open') =>
  Array.from({ length: n }, (_, i) => [pose, s0 + ((s1 - s0) * (i + 1)) / n] as [typeof pose, number])

test('hand size is wrist to middle knuckle in the image, independent of where the hand is', () => {
  const moved = OPEN_PALM.map((p) => ({ ...p, x: p.x + 0.2 }))
  expect(handScale(OPEN_PALM)).toBeGreaterThan(0)
  expect(handScale(moved)).toBeCloseTo(handScale(OPEN_PALM), 6)
})

test('an open palm pushed quickly toward the camera fires once', () => {
  const shots = run(new PalmPush(), [...hold(10), ...grow(5, 0.2, 0.3), ...hold(15, 0.3)])
  expect(shots).toHaveLength(1)
  expect(shots[0].strength).toBeGreaterThan(0)
  expect(shots[0].strength).toBeLessThanOrEqual(1)
})

test('a harder push is stronger', () => {
  const soft = run(new PalmPush(), [...hold(10), ...grow(5, 0.2, 0.28)])[0]
  const hard = run(new PalmPush(), [...hold(10), ...grow(3, 0.2, 0.36)])[0]
  expect(hard.strength).toBeGreaterThan(soft.strength)
})

test('a slow approach, a fist, or pulling back does not fire', () => {
  expect(run(new PalmPush(), [...hold(5), ...grow(60, 0.2, 0.3)])).toHaveLength(0)
  expect(run(new PalmPush(), [...hold(10, 0.2, 'fist'), ...grow(5, 0.2, 0.3, 'fist')])).toHaveLength(0)
  expect(run(new PalmPush(), [...hold(10, 0.3), ...grow(5, 0.3, 0.2)])).toHaveLength(0)
})

test('after a push it waits for the cooldown', () => {
  const p = new PalmPush()
  const twice = [...hold(10), ...grow(4, 0.2, 0.3), ...hold(3, 0.3), ...grow(3, 0.3, 0.2), ...grow(4, 0.2, 0.3)]
  expect(run(p, twice)).toHaveLength(1)
  const later = run(p, [...hold(5), ...grow(4, 0.2, 0.3)], 2 + PUSH_COOLDOWN_S)
  expect(later).toHaveLength(1)
})

test('losing the hand forgets the motion', () => {
  const p = new PalmPush()
  run(p, [...hold(5), [null, 0], ...grow(1, 0.2, 0.3)])
  expect(run(p, [...hold(1, 0.3)], 1)).toHaveLength(0)
})

test('readiness for the skill ring refills over the cooldown', () => {
  const p = new PalmPush()
  expect(p.readiness(0)).toBe(1)
  const shots = run(p, [...hold(10), ...grow(4, 0.2, 0.3)])
  const at = shots[0].frame / FPS
  expect(p.readiness(at)).toBeLessThan(0.05)
  expect(p.readiness(at + PUSH_COOLDOWN_S / 2)).toBeCloseTo(0.5, 1)
  expect(p.readiness(at + PUSH_COOLDOWN_S)).toBe(1)
})
