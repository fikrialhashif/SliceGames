import * as THREE from 'three'
import { computeMeshVolume } from 'three-bvh-csg'
import { expect, test } from 'vitest'
import { punchHole } from '../../src/slicing/holeMesh'

const box = () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 6).translate(0, 5, 0), new THREE.MeshStandardMaterial({ color: 0x8899aa }))
  m.position.set(10, 0, -20)
  m.updateMatrixWorld()
  return m
}
const vol = (m: THREE.Mesh) => {
  m.updateMatrixWorld()
  return computeMeshVolume(m)
}

test('a hit on a wall carves a crater: less volume, same place, darker inside', () => {
  const m = box()
  const before = vol(m)
  const h = punchHole(m, new THREE.Vector3(10, 5, -17), 1)!
  expect(h).not.toBeNull()
  const removed = before - vol(h)
  // half a sphere of radius ~1 (low-poly) on the face
  expect(removed).toBeGreaterThan(1)
  expect(removed).toBeLessThan(2.5)
  expect(h.position.toArray()).toEqual([10, 0, -20])
  const mats = h.material as THREE.MeshStandardMaterial[]
  expect(mats).toHaveLength(2)
  expect(mats[1].color.getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(mats[0].color.getHSL({ h: 0, s: 0, l: 0 }).l)
})

test('the original mesh is left untouched and a miss gives null', () => {
  const m = box()
  const before = Array.from(m.geometry.attributes.position.array)
  punchHole(m, new THREE.Vector3(10, 5, -17), 1)
  expect(Array.from(m.geometry.attributes.position.array)).toEqual(before)
  expect(punchHole(m, new THREE.Vector3(30, 5, -17), 1)).toBeNull()
})

test('craters can stack on an already holed mesh', () => {
  const a = punchHole(box(), new THREE.Vector3(10, 5, -17), 1)!
  const b = punchHole(a, new THREE.Vector3(10, 7, -17), 1)!
  expect(vol(b)).toBeLessThan(vol(a) - 0.5)
  expect((b.material as THREE.Material[]).length).toBe(2)
})
