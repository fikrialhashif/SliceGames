import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CITY_SIZE, ROAD_SPACING, ROAD_WIDTH } from '../../src/config'
import { generateCity } from '../../src/world/city'
import { Birds, LANE_OFFSET, Leaves, Smoke, Traffic } from '../../src/world/life'

const roads = () => {
  const out: number[] = []
  for (let c = -Math.floor(CITY_SIZE / 2 / ROAD_SPACING) * ROAD_SPACING; c <= CITY_SIZE / 2; c += ROAD_SPACING) out.push(c)
  return out
}

test('birds fly in flocks high above the city and flap', () => {
  const scene = new THREE.Scene()
  const birds = new Birds(scene, 5, 3, 6)
  expect(birds.mesh.count).toBe(18)
  expect(birds.mesh.parent).toBe(scene)
  const before = birds.positions()
  for (const p of before) {
    expect(p.y).toBeGreaterThan(25)
    expect(p.y).toBeLessThan(80)
  }
  const m0 = Array.from(birds.mesh.instanceMatrix.array)
  birds.update(0.5)
  const after = birds.positions()
  expect(after.some((p, i) => p.distanceTo(before[i]) > 2)).toBe(true)
  expect(Array.from(birds.mesh.instanceMatrix.array)).not.toEqual(m0)
})

test('leaves drift down from a crown, land, and disappear after their life', () => {
  const scene = new THREE.Scene()
  const leaves = new Leaves(scene, 50)
  leaves.spawn(new THREE.Vector3(0, 6, 0), 10, 1.5)
  expect(leaves.count).toBe(10)
  const y0 = leaves.heights()
  for (let i = 0; i < 30; i++) leaves.update(1 / 30)
  const y1 = leaves.heights()
  expect(y1.every((y, i) => y < y0[i])).toBe(true)
  // slow, fluttering fall: well under free-fall distance after 1 s
  expect(y1.every((y, i) => y0[i] - y < 3)).toBe(true)
  for (let i = 0; i < 30 * 20; i++) leaves.update(1 / 30)
  expect(leaves.count).toBe(0)
  for (let i = 0; i < 200; i++) leaves.spawn(new THREE.Vector3(), 1, 1)
  expect(leaves.count).toBe(50)
})

test('some roofs have chimneys; smoke rises from them and stops when the building is cut away', () => {
  const scene = new THREE.Scene()
  const objs = generateCity(42, scene)
  const withChimney = objs.filter((o) => o.mesh.userData.chimney)
  expect(withChimney.length).toBeGreaterThanOrEqual(5)
  for (const o of withChimney) {
    const top = (o.mesh.userData.chimney as THREE.Vector3).clone().applyMatrix4(o.mesh.matrixWorld)
    const b = new THREE.Box3().setFromObject(o.mesh)
    expect(top.y).toBeLessThanOrEqual(b.max.y + 1e-6)
    expect(top.y).toBeGreaterThan(o.mesh.userData.floors * 3)
  }
  const smoke = new Smoke(scene, objs, 200)
  for (let i = 0; i < 90; i++) smoke.update(1 / 30)
  expect(smoke.count).toBeGreaterThan(0)
  expect(smoke.emitters).toBe(withChimney.length)
  const h = smoke.heights()
  const lowest = Math.min(...withChimney.map((o) => o.mesh.userData.floors * 3))
  expect(Math.max(...h)).toBeGreaterThan(lowest)
  scene.remove(withChimney[0].mesh)
  smoke.update(1 / 30)
  expect(smoke.emitters).toBe(withChimney.length - 1)
})

const near = (v: number) => {
  const r = Math.round(v / ROAD_SPACING) * ROAD_SPACING
  return v - r
}

test('traffic cars drive in lanes on the roads, are cuttable and marked as moving', () => {
  const scene = new THREE.Scene()
  const t = new Traffic(scene, 3, roads(), 10)
  expect(t.objects).toHaveLength(10)
  for (const o of t.objects) {
    expect(o.cuttable).toBe(true)
    expect(o.dynamic).toBe(false)
    expect(o.mesh.userData.kind).toBe('car')
    expect(o.mesh.userData.moving).toBe(true)
    expect(o.mesh.castShadow).toBe(false)
    const { x, z } = o.mesh.position
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(o.mesh.quaternion)
    const off = Math.abs(fwd.x) > 0.5 ? near(z) : near(x) // across the road it drives along
    expect(Math.abs(off)).toBeLessThan(ROAD_WIDTH / 2)
    expect(Math.abs(Math.abs(off) - LANE_OFFSET)).toBeLessThan(1e-6)
  }
})

test('traffic moves forward along the heading and wraps at the map edge', () => {
  const scene = new THREE.Scene()
  const t = new Traffic(scene, 3, roads(), 6)
  const far = new THREE.Vector3(1e4, 0, 1e4)
  const p0 = t.objects.map((o) => o.mesh.position.clone())
  t.update(0.5, far)
  t.objects.forEach((o, i) => {
    const d = o.mesh.position.clone().sub(p0[i])
    expect(d.length()).toBeGreaterThan(2)
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(o.mesh.quaternion)
    expect(d.normalize().dot(fwd)).toBeGreaterThan(0.99)
  })
  for (let i = 0; i < 2000; i++) t.update(0.1, far)
  for (const o of t.objects) {
    expect(Math.abs(o.mesh.position.x)).toBeLessThanOrEqual(CITY_SIZE / 2 + 1e-6)
    expect(Math.abs(o.mesh.position.z)).toBeLessThanOrEqual(CITY_SIZE / 2 + 1e-6)
  }
})

test('cars brake for the player standing in their lane', () => {
  const scene = new THREE.Scene()
  const t = new Traffic(scene, 3, roads(), 1)
  const car = t.objects[0].mesh
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(car.quaternion)
  const player = car.position.clone().addScaledVector(fwd, 9)
  for (let i = 0; i < 60; i++) t.update(1 / 30, player)
  expect(car.position.distanceTo(player)).toBeGreaterThan(3)
})

test('a car that was cut away (removed from the scene) leaves the traffic; moves are reported', () => {
  const scene = new THREE.Scene()
  const moved: THREE.Mesh[] = []
  const t = new Traffic(scene, 3, roads(), 4, (m) => moved.push(m))
  t.update(0.1, new THREE.Vector3(1e4, 0, 1e4))
  expect(moved).toHaveLength(4)
  scene.remove(t.objects[1].mesh)
  t.update(0.1, new THREE.Vector3(1e4, 0, 1e4))
  expect(t.objects).toHaveLength(3)
})

test('a car knocked out of traffic (no longer moving) stops being driven', () => {
  const scene = new THREE.Scene()
  const t = new Traffic(scene, 3, roads(), 3)
  const shot = t.objects[0].mesh
  shot.userData.moving = false
  const p = shot.position.clone()
  t.update(0.5, new THREE.Vector3(1e4, 0, 1e4))
  expect(t.objects).toHaveLength(2)
  expect(shot.position.equals(p)).toBe(true)
})
