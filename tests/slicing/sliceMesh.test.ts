import * as THREE from 'three'
import { computeMeshVolume } from 'three-bvh-csg'
import { expect, test } from 'vitest'
import { sliceMesh } from '../../src/slicing/sliceMesh'

function unitBox(x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8899aa, flatShading: true }))
  m.position.set(x, y, z)
  m.updateMatrixWorld()
  return m
}

const plane = (nx: number, ny: number, nz: number, c: number) => new THREE.Plane(new THREE.Vector3(nx, ny, nz), -c)
const vol = (m: THREE.Mesh) => {
  m.updateMatrixWorld()
  return computeMeshVolume(m)
}

test('unit box cut at y=0 gives two halves of ~0.5', () => {
  const r = sliceMesh(unitBox(), plane(0, 1, 0, 0))!
  expect(r).not.toBeNull()
  expect(vol(r.positive)).toBeCloseTo(0.5, 2)
  expect(vol(r.negative)).toBeCloseTo(0.5, 2)
})

test('positive half lies on the normal side of the plane', () => {
  const r = sliceMesh(unitBox(), plane(0, 1, 0, 0))!
  const b = new THREE.Box3().setFromObject(r.positive)
  expect(b.min.y).toBeGreaterThan(-1e-4)
  expect(new THREE.Box3().setFromObject(r.negative).max.y).toBeLessThan(1e-4)
})

test('plane that misses the box gives null', () => {
  expect(sliceMesh(unitBox(), plane(0, 1, 0, 5))).toBeNull()
})

test('plane that only grazes the box gives null', () => {
  expect(sliceMesh(unitBox(), plane(0, 1, 0, 0.499))).toBeNull()
})

test('translated box cut through its centre keeps world placement', () => {
  const r = sliceMesh(unitBox(10, 0, 0), plane(1, 0, 0, 10))!
  expect(vol(r.positive)).toBeCloseTo(0.5, 2)
  expect(vol(r.negative)).toBeCloseTo(0.5, 2)
  const b = new THREE.Box3().setFromObject(r.positive)
  expect(b.min.x).toBeCloseTo(10, 3)
  expect(b.max.x).toBeCloseTo(10.5, 3)
})

test('a slice result can be sliced again', () => {
  const r = sliceMesh(unitBox(), plane(0, 1, 0, 0))!
  const r2 = sliceMesh(r.positive, plane(0, 0, 1, 0))!
  expect(r2).not.toBeNull()
  expect(vol(r2.positive)).toBeCloseTo(0.25, 2)
  expect(vol(r2.negative)).toBeCloseTo(0.25, 2)
})

test('original mesh is not mutated', () => {
  const m = unitBox()
  const before = Array.from(m.geometry.attributes.position.array)
  sliceMesh(m, plane(0, 1, 0, 0))
  expect(Array.from(m.geometry.attributes.position.array)).toEqual(before)
  expect(m.position.toArray()).toEqual([0, 0, 0])
})

test('cut face uses a darker cap material', () => {
  const m = unitBox()
  const r = sliceMesh(m, plane(0, 1, 0, 0))!
  const mats = r.positive.material as THREE.MeshStandardMaterial[]
  expect(Array.isArray(mats)).toBe(true)
  expect(mats).toHaveLength(2)
  const base = (m.material as THREE.MeshStandardMaterial).color
  expect(mats[1].color.getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(base.getHSL({ h: 0, s: 0, l: 0 }).l)
})

test('cap material drops facade textures so the cut face is a plain colour', () => {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x8899aa, map: tex, emissiveMap: tex, emissive: 0xffaa00, flatShading: true }),
  )
  m.updateMatrixWorld()
  const r = sliceMesh(m, plane(0, 1, 0, 0))!
  const cap = (r.positive.material as THREE.MeshStandardMaterial[])[1]
  expect(cap.map).toBeNull()
  expect(cap.emissiveMap).toBeNull()
  expect(cap.emissive.getHex()).toBe(0)
})
