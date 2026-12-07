import * as THREE from 'three'
import { expect, test } from 'vitest'
import { PieceManager } from '../../src/slicing/pieceManager'

const mesh = () => new THREE.Mesh()

test('adding past the cap removes the oldest piece', () => {
  const removed: THREE.Mesh[] = []
  const pm = new PieceManager(3, 6, (m) => removed.push(m))
  const ms = [mesh(), mesh(), mesh(), mesh()]
  ms.forEach((m) => pm.add(m, 0))
  expect(removed).toEqual([ms[0]])
  expect(pm.count()).toBe(3)
})

test('pieces are removed after their lifetime', () => {
  const removed: THREE.Mesh[] = []
  const pm = new PieceManager(3, 6, (m) => removed.push(m))
  const m = mesh()
  pm.add(m, 0)
  pm.update(5.9)
  expect(removed).toEqual([])
  expect(pm.count()).toBe(1)
  pm.update(6.1)
  expect(removed).toEqual([m])
  expect(pm.count()).toBe(0)
})

test('forget drops a piece without calling onRemove', () => {
  const removed: THREE.Mesh[] = []
  const pm = new PieceManager(3, 6, (m) => removed.push(m))
  const m = mesh()
  pm.add(m, 0)
  pm.forget(m)
  pm.update(10)
  expect(pm.count()).toBe(0)
  expect(removed).toEqual([])
})

test('pieces fade out over the last second of their life', () => {
  const fades: number[] = []
  const pm = new PieceManager(3, 6, () => {}, (_m, k) => fades.push(k), 1)
  pm.add(mesh(), 0)
  pm.update(4)
  expect(fades).toEqual([])
  pm.update(5.5)
  expect(fades[0]).toBeCloseTo(0.5)
})
