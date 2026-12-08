import * as THREE from 'three'
import { expect, test } from 'vitest'
import { mulberry32 } from '../../src/world/city'
import {
  CONTAINER,
  containerStackMesh,
  CRANE_BOOM_Y,
  CRANE_CYCLE_S,
  craneLoad,
  craneMesh,
  CraneWork,
  lighthouseMesh,
  QUAY_Z,
  SEA_Y,
  seaMeshes,
  shipMesh,
  Ships,
  warehouseMesh,
} from '../../src/world/harbor'

const size = (m: THREE.Object3D) => new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())

test('containers stack up to their level count; buildings stand on the ground', () => {
  const rand = mulberry32(3)
  for (const levels of [1, 2, 3]) {
    const s = size(containerStackMesh(rand, levels))
    expect(s.y).toBeCloseTo(levels * CONTAINER.height, 0)
    expect(s.x).toBeGreaterThan(12)
  }
  for (const m of [warehouseMesh(rand, 20, 14, 1), craneMesh(), lighthouseMesh()]) {
    const b = new THREE.Box3().setFromObject(m)
    expect(b.min.y).toBeCloseTo(0, 1)
  }
  expect(size(craneMesh()).y).toBeGreaterThan(CRANE_BOOM_Y)
  expect(size(lighthouseMesh()).y).toBeGreaterThan(16)
})

test('the sea lies beyond the quay, just under street level', () => {
  const [sea] = seaMeshes()
  const b = new THREE.Box3().setFromObject(sea)
  expect(b.max.z).toBeLessThanOrEqual(QUAY_Z + 1e-6)
  expect(b.max.y).toBeCloseTo(SEA_Y)
  const hull = new THREE.Box3().setFromObject(shipMesh(mulberry32(1)))
  expect(hull.min.y).toBeLessThan(0) // sits in the water
  expect(hull.max.x - hull.min.x).toBeGreaterThan(35)
})

test('ships sail their lane, wrap round, and stop once they are hit', () => {
  const moved: THREE.Mesh[] = []
  const ships = new Ships(new THREE.Scene(), mulberry32(5), 3, (m) => moved.push(m))
  const [a] = ships.objects
  const x0 = a.mesh.position.x
  const z0 = a.mesh.position.z
  ships.update(1)
  expect(Math.abs(a.mesh.position.x - x0)).toBeGreaterThan(2)
  expect(a.mesh.position.z).toBeCloseTo(z0)
  expect(a.mesh.position.z).toBeLessThan(QUAY_Z)
  for (let i = 0; i < 400; i++) ships.update(1)
  expect(Math.abs(a.mesh.position.x)).toBeLessThan(240)
  a.dynamic = true
  const x1 = a.mesh.position.x
  ships.update(1)
  expect(a.mesh.position.x).toBe(x1)
  expect(moved.length).toBeGreaterThan(0)
})

test('a crane lifts its container off the water, sets it down on the quay, and goes back', () => {
  const at = (t: number) => craneLoad(t)
  expect(at(0).z).toBeLessThan(-20)
  const mid = at(CRANE_CYCLE_S * 0.55)
  expect(mid.z).toBeGreaterThan(0)
  expect(mid.y).toBeLessThan(0.5)
  expect(at(CRANE_CYCLE_S * 0.3).y).toBeGreaterThan(20)
  for (let t = 0; t < CRANE_CYCLE_S * 2; t += 0.05) {
    const a = at(t)
    const b = at(t + 0.05)
    expect(Math.hypot(a.z - b.z, a.y - b.y)).toBeLessThan(1)
    expect(a.y).toBeGreaterThanOrEqual(0.1)
    expect(a.y).toBeLessThanOrEqual(CRANE_BOOM_Y)
  }
})

test('the load hangs under its crane; when the crane comes down the load is let go once', () => {
  const scene = new THREE.Scene()
  const crane = { mesh: craneMesh(), cuttable: true, dynamic: false }
  crane.mesh.position.set(50, 0, QUAY_Z)
  scene.add(crane.mesh)
  const released: unknown[] = []
  const work = new CraneWork(scene, [crane], mulberry32(1), undefined, (o) => released.push(o))
  const [load] = work.objects
  work.update(3)
  expect(load.mesh.position.x).toBeCloseTo(50)
  crane.dynamic = true
  work.update(0.1)
  work.update(0.1)
  expect(released).toEqual([load])
  const rope = scene.children.find((c) => c instanceof THREE.Mesh && c !== crane.mesh && c !== load.mesh)
  expect(rope).toBeUndefined()
})
