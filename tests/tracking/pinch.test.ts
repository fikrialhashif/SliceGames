import { describe, expect, test } from 'vitest'
import { PINCH_MIN_LEN, PINCH_OFF, PINCH_ON, PinchCut, PinchHold, pinchPoint, pinchRatio } from '../../src/tracking/pinch'
import type { Landmark } from '../../src/types'

const DT = 1 / 30

/** 21 landmarks: wrist at (0.5, 0.8), index knuckle 0.2 above it, thumb and index tips `gap` apart. */
function hand(gap: number): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }))
  lm[0] = { x: 0.5, y: 0.8, z: 0 }
  lm[5] = { x: 0.5, y: 0.6, z: 0 }
  lm[4] = { x: 0.4, y: 0.5, z: 0 }
  lm[8] = { x: 0.4 + gap, y: 0.5, z: 0 }
  return lm
}

test('pinch ratio: thumb-index tip gap over palm length', () => {
  expect(pinchRatio(hand(0.02))).toBeCloseTo(0.1)
  expect(pinchRatio(hand(0.2))).toBeCloseTo(1)
  expect(PINCH_ON).toBeLessThan(PINCH_OFF)
})

test('pinch point sits between the thumb and index tips, mirrored to screen NDC', () => {
  const p = pinchPoint(hand(0.2))
  expect(p.x).toBeCloseTo(0)
  expect(p.y).toBeCloseTo(0)
})

/** Feed frames: ratio and point per frame. */
function feed(c: PinchCut, frames: [number | null, number, number][], t0 = 0) {
  let t = t0
  let last = c.push(null, null, t)
  for (const [r, x, y] of frames) {
    t += DT
    last = c.push(r, r === null ? null : { x, y }, t)
    if (last.cut) return { last, t }
  }
  return { last, t }
}

test('pinch, drag and let go makes one cut from the first to the last pinched point', () => {
  const c = new PinchCut()
  const drag: [number, number, number][] = []
  for (let i = 0; i <= 10; i++) drag.push([0.1, -0.5 + i * 0.1, 0.2])
  const { last: during } = feed(c, drag)
  expect(during.drawing).toBe(true)
  expect(during.from).toEqual({ x: -0.5, y: 0.2 })
  expect(during.to!.x).toBeCloseTo(0.5)
  const { last } = feed(c, [[0.9, 0.7, 0.4], [0.9, 0.7, 0.4], [0.9, 0.7, 0.4]], 1)
  expect(last.cut).not.toBeNull()
  expect(last.cut!.from).toEqual({ x: -0.5, y: 0.2 })
  // Opening the fingers moves the point; the cut ends where the pinch was.
  expect(last.cut!.to.x).toBeCloseTo(0.5)
  expect(last.cut!.to.y).toBeCloseTo(0.2)
  expect(last.drawing).toBe(false)
})

test('a short drag cancels instead of cutting', () => {
  const c = new PinchCut()
  feed(c, [[0.1, 0, 0], [0.1, PINCH_MIN_LEN / 3, 0]])
  const { last } = feed(c, [[0.9, 0, 0], [0.9, 0, 0], [0.9, 0, 0]], 1)
  expect(last.cut).toBeNull()
  expect(last.drawing).toBe(false)
})

test('hysteresis: between the two thresholds the state does not change', () => {
  const c = new PinchCut()
  const mid = (PINCH_ON + PINCH_OFF) / 2
  expect(feed(c, [[mid, 0, 0], [mid, 0.3, 0]]).last.drawing).toBe(false)
  feed(c, [[0.1, 0, 0]], 1)
  expect(feed(c, [[mid, 0.2, 0], [mid, 0.4, 0]], 2).last.drawing).toBe(true)
})

test('one open frame (tracking glitch) does not release the cut', () => {
  const c = new PinchCut()
  feed(c, [[0.1, -0.5, 0], [0.1, 0, 0]])
  const { last } = feed(c, [[0.9, 0.1, 0], [0.1, 0.4, 0]], 1)
  expect(last.cut).toBeNull()
  expect(last.drawing).toBe(true)
})

test('frames without a hand keep the stroke; cancel() drops it', () => {
  const c = new PinchCut()
  feed(c, [[0.1, -0.5, 0], [0.1, 0, 0]])
  expect(feed(c, [[null, 0, 0], [null, 0, 0]], 1).last.drawing).toBe(true)
  c.cancel()
  expect(c.push(0.9, { x: 0, y: 0 }, 2).cut).toBeNull()
})

describe('PinchHold (Angkat)', () => {
  test('holds while thumb and index stay joined, with the point following the fingers', () => {
    const h = new PinchHold()
    expect(h.push(0.8, { x: 0, y: 0 }, 0).holding).toBe(false)
    const g = h.push(0.2, { x: 0.1, y: 0.2 }, 0.03)
    expect(g).toMatchObject({ holding: true, grabbed: true, released: false })
    // In the hysteresis band it keeps holding.
    const m = h.push(0.38, { x: 0.3, y: 0.2 }, 0.06)
    expect(m).toMatchObject({ holding: true, grabbed: false, at: { x: 0.3, y: 0.2 } })
  })

  test('lets go only after the fingers stay apart briefly (one glitchy frame does not drop it)', () => {
    const h = new PinchHold()
    h.push(0.2, { x: 0, y: 0 }, 0)
    expect(h.push(0.9, { x: 0, y: 0 }, 0.03).holding).toBe(true)
    expect(h.push(0.2, { x: 0, y: 0 }, 0.06).holding).toBe(true)
    h.push(0.9, { x: 0, y: 0 }, 0.09)
    const r = h.push(0.9, { x: 0, y: 0 }, 0.2)
    expect(r).toMatchObject({ holding: false, released: true })
  })

  test('losing the hand lets go', () => {
    const h = new PinchHold()
    h.push(0.2, { x: 0, y: 0 }, 0)
    expect(h.push(null, null, 0.05)).toMatchObject({ holding: false, released: true })
  })
})
