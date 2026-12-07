import * as THREE from 'three'
import { expect, test } from 'vitest'
import { buildCutPlane, cutPlaneAt, pickTargets, toScreen } from '../../src/slicing/cutPlane'
import type { Cuttable, Swipe } from '../../src/types'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000)
  c.position.set(0, 0, 0)
  c.lookAt(0, 0, -1)
  c.updateMatrixWorld()
  return c
}

function box(x: number, y: number, z: number, size = 2, cuttable = true): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial())
  m.position.set(x, y, z)
  m.updateMatrixWorld()
  return { mesh: m, cuttable, dynamic: false }
}

const H: Swipe = { from: { x: -0.5, y: 0 }, to: { x: 0.5, y: 0 }, speed: 5 }
const V: Swipe = { from: { x: 0, y: 0.5 }, to: { x: 0, y: -0.5 }, speed: 5 }

test('toScreen mirrors and maps to NDC', () => {
  expect(toScreen({ x: 0, y: 0, z: 0 })).toEqual({ x: 1, y: 1 })
  expect(toScreen({ x: 1, y: 1, z: 0 })).toEqual({ x: -1, y: -1 })
})

test('horizontal swipe through centre gives a horizontal plane', () => {
  const p = buildCutPlane(cam(), H)!
  expect(Math.abs(p.normal.y)).toBeGreaterThan(0.99)
  expect(Math.abs(p.distanceToPoint(new THREE.Vector3(0, 0, 0)))).toBeLessThan(1e-6)
})

test('vertical swipe gives a vertical plane facing ±X', () => {
  const p = buildCutPlane(cam(), V)!
  expect(Math.abs(p.normal.x)).toBeGreaterThan(0.99)
})

test('zero-length swipe gives null', () => {
  expect(buildCutPlane(cam(), { from: { x: 0.2, y: 0.1 }, to: { x: 0.2, y: 0.1 }, speed: 5 })).toBeNull()
})

test('only boxes within reach are picked', () => {
  const c = cam()
  const objs = [box(0, 0, -80), box(0, 0, -30), box(0, 0, -10)]
  const picked = pickTargets(buildCutPlane(c, H)!, H, c, objs)
  expect(picked.map((o) => o.mesh.position.z)).toEqual([-10, -30])
})

test('caps at 5 targets, nearest first', () => {
  const c = cam()
  const objs = [-35, -5, -25, -15, -30, -10, -20].map((z) => box(0, 0, z))
  const picked = pickTargets(buildCutPlane(c, H)!, H, c, objs)
  expect(picked.map((o) => o.mesh.position.z)).toEqual([-5, -10, -15, -20, -25])
})

test('non-cuttable ground is never picked', () => {
  const c = cam()
  const ground = box(0, 0, -10, 40, false)
  expect(pickTargets(buildCutPlane(c, H)!, H, c, [ground])).toEqual([])
})

test('box behind the camera is not picked', () => {
  const c = cam()
  expect(pickTargets(buildCutPlane(c, H)!, H, c, [box(0, 0, 10)])).toEqual([])
})

test('box on the cut plane but outside the swipe wedge is not picked', () => {
  const c = cam()
  // Swipe covers only the right side of the screen; box sits far to the left.
  const s: Swipe = { from: { x: 0.2, y: 0 }, to: { x: 0.8, y: 0 }, speed: 5 }
  expect(pickTargets(buildCutPlane(c, s)!, s, c, [box(-8, 0, -10)])).toEqual([])
  expect(pickTargets(buildCutPlane(c, s)!, s, c, [box(5, 0, -10)])).toHaveLength(1)
})

test('box not crossed by the plane is not picked', () => {
  const c = cam()
  expect(pickTargets(buildCutPlane(c, H)!, H, c, [box(0, 5, -10)])).toEqual([])
})

test('cutPlaneAt: a level swipe below centre cuts level through the point, not tilted toward the eye', () => {
  const c = cam()
  const low: Swipe = { from: { x: -0.5, y: -0.3 }, to: { x: 0.5, y: -0.3 }, speed: 5 }
  const at = new THREE.Vector3(0.4, -3, -20)
  const p = cutPlaneAt(c, low, at)!
  expect(Math.abs(p.normal.y)).toBeGreaterThan(0.999)
  expect(p.distanceToPoint(at)).toBeCloseTo(0)
  // The eye is not on it (unlike buildCutPlane).
  expect(Math.abs(p.distanceToPoint(c.position))).toBeGreaterThan(2)
})

test('cutPlaneAt: the plane holds the swipe direction and the view direction', () => {
  const c = cam()
  const diag: Swipe = { from: { x: 0.1, y: 0.5 }, to: { x: 0.6, y: -0.2 }, speed: 5 }
  const p = cutPlaneAt(c, diag, new THREE.Vector3(3, 1, -15))!
  const fwd = c.getWorldDirection(new THREE.Vector3())
  expect(Math.abs(p.normal.dot(fwd))).toBeLessThan(1e-6)
  const camPlane = buildCutPlane(c, diag)!
  // Both planes share the drawn line's direction.
  const line = new THREE.Vector3().crossVectors(camPlane.normal, p.normal).normalize()
  expect(Math.abs(line.dot(fwd))).toBeLessThan(0.5)
})

test('cutPlaneAt: zero-length swipe gives null', () => {
  expect(cutPlaneAt(cam(), { from: { x: 0.2, y: 0.1 }, to: { x: 0.2, y: 0.1 }, speed: 5 }, new THREE.Vector3(0, 0, -5))).toBeNull()
})
