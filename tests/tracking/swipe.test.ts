import { expect, test } from 'vitest'
import { SwipeDetector } from '../../src/tracking/swipe'
import type { Swipe, Vec2 } from '../../src/types'

const DT = 1 / 60

/** Feed a linear move from x0 to x1 (y=0) over `dur` seconds at 60 Hz, starting at t0. */
function move(d: SwipeDetector, x0: number, x1: number, t0: number, dur: number, sign = true): { out: Swipe[]; t: number } {
  const out: Swipe[] = []
  const n = Math.round(dur / DT)
  for (let i = 0; i <= n; i++) {
    const r = d.push({ x: x0 + ((x1 - x0) * i) / n, y: 0 }, t0 + i * DT, sign)
    if (r) out.push(r)
  }
  return { out, t: t0 + n * DT }
}

/** Hold the hand still at p for `frames` frames after t0. */
function hold(d: SwipeDetector, p: Vec2, t0: number, frames: number, sign = true): { out: Swipe[]; t: number } {
  const out: Swipe[] = []
  let t = t0
  for (let i = 0; i < frames; i++) {
    t += DT
    const r = d.push(p, t, sign)
    if (r) out.push(r)
  }
  return { out, t }
}

test('fast horizontal move emits one swipe spanning the whole stroke', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0.5, 0, 0.1)
  const b = hold(d, { x: 0.5, y: 0 }, a.t, 10)
  const all = [...a.out, ...b.out]
  expect(all).toHaveLength(1)
  expect(all[0].from.x).toBeLessThan(0)
  expect(all[0].to.x).toBeGreaterThan(0)
  expect(all[0].speed).toBeGreaterThan(1.8)
})

test('same move with sign off never emits', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0.5, 0, 0.1, false)
  const b = hold(d, { x: 0.5, y: 0 }, a.t, 10, false)
  expect([...a.out, ...b.out]).toHaveLength(0)
})

test('slow move never emits', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0.5, 0, 1)
  const b = hold(d, { x: 0.5, y: 0 }, a.t, 10)
  expect([...a.out, ...b.out]).toHaveLength(0)
})

test('hand lost mid-swipe discards the stale trail', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  expect(d.push(null, a.t + DT, true)).toBeNull()
  const b = hold(d, { x: 0.5, y: 0 }, a.t + DT, 10)
  expect([...a.out, ...b.out]).toHaveLength(0)
})

test('a fresh stroke after hand loss starts from the new position', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  d.push(null, a.t + DT, true)
  const b = move(d, 0.2, 0.9, a.t + 2 * DT, 0.08)
  const c = hold(d, { x: 0.9, y: 0 }, b.t, 10)
  const all = [...a.out, ...b.out, ...c.out]
  expect(all).toHaveLength(1)
  expect(all[0].from.x).toBeGreaterThanOrEqual(0.2)
})

test('releasing the sign mid-swipe discards the stroke', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  const b = move(d, 0, 0.5, a.t + DT, 0.05, false)
  const c = hold(d, { x: 0.5, y: 0 }, b.t, 10)
  expect([...a.out, ...b.out, ...c.out]).toHaveLength(0)
})

test('two fast moves within 0.25 s: only the first emits', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0.5, 0, 0.1)
  const h = hold(d, { x: 0.5, y: 0 }, a.t, 2)
  const b = move(d, 0.5, -0.5, h.t + DT, 0.1)
  const c = hold(d, { x: -0.5, y: 0 }, b.t, 10)
  expect(b.t).toBeLessThan(0.25 + 0.05)
  expect([...a.out, ...h.out, ...b.out, ...c.out]).toHaveLength(1)
})

test('reset clears an in-progress stroke', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  d.reset()
  const b = hold(d, { x: 0, y: 0 }, a.t, 10)
  expect([...a.out, ...b.out]).toHaveLength(0)
})
