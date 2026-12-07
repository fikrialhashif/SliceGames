import * as THREE from 'three'
import { expect, test } from 'vitest'
import { disposeOutline, Highlighter } from '../../src/world/highlight'

const mesh = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
const marker = (m: THREE.Mesh) => m.userData.highlight as THREE.Group | undefined

test('highlighted meshes show an outline + tint, others hide it', () => {
  const h = new Highlighter()
  const a = mesh()
  const b = mesh()
  h.set([a, b])
  expect(marker(a)?.visible).toBe(true)
  expect(marker(a)?.children.some((c) => c instanceof THREE.LineSegments)).toBe(true)
  expect(marker(a)?.children.some((c) => c instanceof THREE.Mesh && c.geometry === a.geometry)).toBe(true)
  h.set([b])
  expect(marker(a)?.visible).toBe(false)
  expect(marker(b)?.visible).toBe(true)
  h.set([])
  expect(marker(b)?.visible).toBe(false)
})

test('marker is created once per mesh and never changes the mesh material', () => {
  const h = new Highlighter()
  const a = mesh()
  const mat = a.material
  h.set([a])
  h.set([])
  h.set([a])
  expect(a.children).toHaveLength(1)
  expect(a.material).toBe(mat)
})

test('disposeOutline removes the marker', () => {
  const h = new Highlighter()
  const a = mesh()
  h.set([a])
  disposeOutline(a)
  expect(a.children).toHaveLength(0)
  expect(marker(a)).toBeUndefined()
})

test('warm-up sample uses the same outline and tint materials as real markers', () => {
  const real = mesh()
  new Highlighter().set([real])
  const mats = (o: THREE.Object3D) => {
    const out: THREE.Material[] = []
    o.traverse((c) => {
      if (c instanceof THREE.Mesh || c instanceof THREE.LineSegments) out.push(c.material as THREE.Material)
    })
    return out
  }
  const sample = Highlighter.warmUpSample()
  for (const m of mats(marker(real)!)) expect(mats(sample)).toContain(m)
})
