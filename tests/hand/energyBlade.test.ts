import * as THREE from 'three'
import { expect, test } from 'vitest'
import { bladeTarget, EnergyBlade } from '../../src/hand/energyBlade'
import type { TrailPoint } from '../../src/ui/bladeTrail'

const pts = (...xy: [number, number][]): TrailPoint[] => xy.map(([x, y], i) => ({ p: { x, y }, a: (i + 1) / xy.length }))

test('the blade lines up with the direction the fingertip moves', () => {
  expect(bladeTarget(pts([0, 0], [0.3, 0]), true, true, 0).angle).toBeCloseTo(0)
  expect(bladeTarget(pts([0, 0], [0, -0.3]), true, true, 0).angle).toBeCloseTo(-Math.PI / 2)
  expect(bladeTarget(pts([0, 0], [-0.2, 0.2]), true, true, 0).angle).toBeCloseTo((3 * Math.PI) / 4)
})

test('a still hand keeps the previous direction', () => {
  expect(bladeTarget(pts([0, 0], [0.001, 0.001]), true, false, 1.2).angle).toBe(1.2)
  expect(bladeTarget([], true, false, -0.5).angle).toBe(-0.5)
})

test('no sign: no blade; sign held: dim; fast stroke: full brightness', () => {
  expect(bladeTarget(pts([0, 0], [0.3, 0]), false, false, 0).intensity).toBe(0)
  const dim = bladeTarget(pts([0, 0], [0.01, 0]), true, false, 0).intensity
  const full = bladeTarget(pts([0, 0], [0.3, 0]), true, true, 0).intensity
  expect(dim).toBeGreaterThan(0)
  expect(dim).toBeLessThan(0.6)
  expect(full).toBe(1)
})

test('a stroke makes the blade longer', () => {
  expect(bladeTarget(pts([0, 0], [0.4, 0]), true, true, 0).length).toBeGreaterThan(bladeTarget(pts([0, 0], [0.01, 0]), true, false, 0).length)
})

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(2, 1.7, -3)
  c.rotation.y = 0.6
  c.updateMatrixWorld()
  return c
}

test('lights up fast and fades out after release, then hides', () => {
  const b = new EnergyBlade()
  const c = cam()
  const at = new THREE.Vector3(0, 0, -0.6).applyMatrix4(c.matrixWorld)
  b.update({ angle: 0, intensity: 1, length: 0.3 }, at, c, 0.03)
  expect(b.intensity).toBeGreaterThan(0.6)
  expect(b.group.visible).toBe(true)
  b.update({ angle: 0, intensity: 0, length: 0.3 }, at, c, 0.1)
  expect(b.intensity).toBeGreaterThan(0)
  expect(b.intensity).toBeLessThan(0.7)
  for (let i = 0; i < 10; i++) b.update({ angle: 0, intensity: 0, length: 0.3 }, at, c, 0.05)
  expect(b.group.visible).toBe(false)
})

test('sits at the fingertip, facing the camera, long axis along the motion on screen', () => {
  const b = new EnergyBlade()
  const c = cam()
  const at = new THREE.Vector3(0.05, 0.02, -0.6).applyMatrix4(c.matrixWorld)
  b.update({ angle: Math.PI / 4, intensity: 1, length: 0.3 }, at, c, 1)
  b.group.updateMatrixWorld(true)
  expect(b.group.getWorldPosition(new THREE.Vector3()).distanceTo(at)).toBeLessThan(1e-6)
  const tipA = b.tip(1).project(c)
  const tipB = b.tip(-1).project(c)
  const dir = new THREE.Vector2(tipA.x - tipB.x, (tipA.y - tipB.y) * (9 / 16)).normalize()
  expect(Math.abs(dir.x - Math.SQRT1_2)).toBeLessThan(0.03)
  expect(Math.abs(dir.y - Math.SQRT1_2)).toBeLessThan(0.03)
  expect(b.tip(1).distanceTo(b.tip(-1))).toBeCloseTo(0.3, 2)
})
