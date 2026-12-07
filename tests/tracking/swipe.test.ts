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

test('hand lost during a fast stroke cuts immediately up to the last seen point', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  expect(a.out).toHaveLength(0)
  const r = d.push(null, a.t + DT, true)
  expect(r).not.toBeNull()
  expect(r!.from.x).toBeCloseTo(-0.5)
  expect(r!.to.x).toBeCloseTo(0)
})

test('sign flickering off during a fast stroke also cuts immediately', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, 0, 0, 0.05)
  expect(d.push({ x: 0.1, y: 0 }, a.t + DT, false)).not.toBeNull()
})

test('a short tracking gap at the start of a swipe still counts as one stroke', () => {
  const d = new SwipeDetector()
  const h = hold(d, { x: -0.6, y: 0 }, 0, 5)
  d.push(null, h.t + DT, true)
  d.push(null, h.t + 2 * DT, true)
  const b = move(d, 0.1, 0.6, h.t + 4 * DT, 0.05)
  const c = hold(d, { x: 0.6, y: 0 }, b.t, 5)
  const all = [...h.out, ...b.out, ...c.out]
  expect(all).toHaveLength(1)
  expect(all[0].from.x).toBeCloseTo(-0.6)
})

test('a long tracking gap discards the stale trail', () => {
  const d = new SwipeDetector()
  const h = hold(d, { x: -0.6, y: 0 }, 0, 5)
  for (let i = 1; i <= 20; i++) d.push(null, h.t + i * DT, true)
  const b = hold(d, { x: 0.6, y: 0 }, h.t + 21 * DT, 10)
  expect([...h.out, ...b.out]).toHaveLength(0)
})

test('hand lost while moving slowly does not cut', () => {
  const d = new SwipeDetector()
  const a = move(d, -0.5, -0.4, 0, 0.5)
  expect(d.push(null, a.t + DT, true)).toBeNull()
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

test('a tiny fast twitch right after making the sign does not cut', () => {
  const d = new SwipeDetector()
  const h = hold(d, { x: 0, y: 0 }, 0, 5, false)
  const out = [d.push({ x: 0, y: 0 }, h.t + DT, true), d.push({ x: 0.06, y: 0 }, h.t + 2 * DT, true)]
  const b = hold(d, { x: 0.06, y: 0 }, h.t + 2 * DT, 10)
  expect([...out.filter(Boolean), ...b.out]).toHaveLength(0)
})

test('stroking is true while a fast stroke is in progress and false after it is emitted', () => {
  const d = new SwipeDetector()
  expect(d.stroking).toBe(false)
  const n = 6
  for (let i = 0; i <= n; i++) d.push({ x: -0.6 + (0.6 * i) / n, y: 0 }, i * DT, true)
  expect(d.stroking).toBe(true)
  const r = hold(d, { x: 0, y: 0 }, n * DT, 3)
  expect(r.out).toHaveLength(1)
  expect(d.stroking).toBe(false)
})

test('sensitivity: a move too slow at normal sensitivity cuts when sensitivity is high, and vice versa', () => {
  // 1.4 NDC/s: below SWIPE_MIN_SPEED (1.8)
  const slowish = (d: SwipeDetector) => {
    const a = move(d, -0.35, 0.35, 0, 0.5)
    return [...a.out, ...hold(d, { x: 0.35, y: 0 }, a.t, 10).out]
  }
  expect(slowish(new SwipeDetector())).toHaveLength(0)
  expect(slowish(new SwipeDetector(1.5))).toHaveLength(1)
  const fast = (d: SwipeDetector) => {
    const a = move(d, -0.5, 0.5, 0, 0.45) // 2.2 NDC/s
    return [...a.out, ...hold(d, { x: 0.5, y: 0 }, a.t, 10).out]
  }
  expect(fast(new SwipeDetector())).toHaveLength(1)
  expect(fast(new SwipeDetector(0.6))).toHaveLength(0)
})
