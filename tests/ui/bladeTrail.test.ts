import { expect, test } from 'vitest'
import { BladeTrail } from '../../src/ui/bladeTrail'

test('records fingertip points only while the sign is held', () => {
  const b = new BladeTrail(0.15)
  b.push({ x: 0, y: 0 }, 0, false)
  expect(b.points(0)).toHaveLength(0)
  b.push({ x: 0, y: 0 }, 0.01, true)
  b.push({ x: 0.1, y: 0 }, 0.02, true)
  expect(b.points(0.02)).toHaveLength(2)
})

test('newest point is brightest and points older than the life are dropped', () => {
  const b = new BladeTrail(0.15)
  b.push({ x: 0, y: 0 }, 0, true)
  b.push({ x: 0.1, y: 0 }, 0.1, true)
  const pts = b.points(0.1)
  expect(pts[1].a).toBeGreaterThan(pts[0].a)
  expect(pts[1].a).toBeCloseTo(1, 5)
  expect(b.points(0.2)).toHaveLength(1)
  expect(b.points(0.5)).toHaveLength(0)
})

test('losing the hand or the sign lets the tail fade out instead of vanishing', () => {
  const b = new BladeTrail(0.15)
  b.push({ x: 0, y: 0 }, 0, true)
  b.push({ x: 0.2, y: 0 }, 0.02, true)
  b.push(null, 0.04, true)
  b.push({ x: 0.3, y: 0 }, 0.05, false)
  expect(b.points(0.05)).toHaveLength(2)
})

test('a new stroke after a gap does not join the old tail', () => {
  const b = new BladeTrail(0.15)
  b.push({ x: 0, y: 0 }, 0, true)
  b.push(null, 0.02, true)
  b.push({ x: 0.5, y: 0 }, 0.04, true)
  expect(b.points(0.04).map((p) => p.p.x)).toEqual([0.5])
})
