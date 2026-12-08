import * as THREE from 'three'
import { expect, test } from 'vitest'
import {
  COMBO_WINDOW_S,
  ComboCounter,
  DestructionMeter,
  loadBest,
  MILESTONES,
  pointsFor,
  saveBest,
  standingVolume,
} from '../../src/world/destruction'
import type { Cuttable } from '../../src/types'

const box = (w: number, h: number, d: number, kind = 'building', x = 0): Cuttable => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d))
  mesh.position.set(x, h / 2, 0)
  mesh.userData.kind = kind
  mesh.updateMatrixWorld()
  return { mesh, cuttable: true, dynamic: false }
}

test('standing volume counts what still stands: not falling pieces, cars, the ground or faded pieces', () => {
  const objs = [box(2, 10, 2), box(1, 1, 1, 'tree', 5)]
  expect(standingVolume(objs)).toBeCloseTo(41, 5)
  const falling = { ...box(2, 2, 2, 'building', 9), dynamic: true }
  const faded = { ...box(2, 2, 2, 'building', 12), cuttable: false }
  expect(standingVolume([...objs, falling, faded, box(4, 2, 2, 'car', 20), box(40, 10, 10, 'ship', 50), box(100, 1, 100, 'ground')])).toBeCloseTo(41, 5)
})

test('the destruction meter rises as the city falls and announces each milestone once', () => {
  const m = new DestructionMeter(100)
  expect(m.update(100)).toEqual({ ratio: 0, milestone: null })
  const a = m.update(70)
  expect(a.ratio).toBeCloseTo(0.3, 5)
  expect(a.milestone).toBe(MILESTONES[0])
  expect(m.update(69).milestone).toBeNull()
  // Jumping past two milestones at once announces the highest.
  expect(m.update(10).milestone).toBe(MILESTONES[2])
  // Never goes down (e.g. a half that comes to rest standing again).
  expect(m.update(50).ratio).toBeCloseTo(0.9, 5)
})

test('an empty city does not divide by zero', () => {
  expect(new DestructionMeter(0).update(0).ratio).toBe(0)
})

test('combo grows with hits close together and drops after the window', () => {
  const c = new ComboCounter()
  expect(c.hit(0).count).toBe(1)
  expect(c.hit(1).count).toBe(2)
  expect(c.hit(1 + COMBO_WINDOW_S - 0.01).count).toBe(3)
  expect(c.current(1 + 2 * COMBO_WINDOW_S)).toBe(0)
  expect(c.hit(10).count).toBe(1)
})

test('combo multiplier climbs every 5 hits, capped at x5', () => {
  const c = new ComboCounter()
  const mults = Array.from({ length: 40 }, (_, i) => c.hit(i * 0.1).mult)
  expect(mults[0]).toBe(1)
  expect(mults[4]).toBe(2)
  expect(mults[9]).toBe(3)
  expect(Math.max(...mults)).toBe(5)
})

test('bigger things are worth more points, and the combo multiplies them', () => {
  expect(pointsFor(30, 1)).toBeGreaterThan(pointsFor(3, 1))
  expect(pointsFor(3, 1)).toBeGreaterThan(0)
  expect(pointsFor(10, 3)).toBe(pointsFor(10, 1) * 3)
})

function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}

test('best score is kept per map, only raised, and survives broken storage', () => {
  const s = memory()
  expect(loadBest(s, 'senja')).toBe(0)
  saveBest(s, 'senja', 500)
  saveBest(s, 'senja', 200)
  expect(loadBest(s, 'senja')).toBe(500)
  expect(loadBest(s, 'neon')).toBe(0)
  const broken = {
    getItem: () => {
      throw new Error('x')
    },
    setItem: () => {
      throw new Error('x')
    },
  }
  expect(loadBest(broken, 'senja')).toBe(0)
  expect(() => saveBest(broken, 'senja', 1)).not.toThrow()
})
