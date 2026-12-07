import * as THREE from 'three'
import { expect, test } from 'vitest'
import { PhysicsWorld } from '../../src/physics/world'

test('a dynamic box dropped from 5 m lands on the ground', async () => {
  const w = await PhysicsWorld.create()
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  m.position.set(0, 5, 0)
  m.updateMatrixWorld()
  w.addDynamic(m)
  for (let i = 0; i < 120; i++) w.step(1 / 60)
  expect(m.position.y).toBeLessThan(1)
  expect(m.position.y).toBeGreaterThan(0.3)
})

test('a removed body no longer moves its mesh', async () => {
  const w = await PhysicsWorld.create()
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  m.position.set(0, 5, 0)
  w.addDynamic(m)
  w.remove(m)
  for (let i = 0; i < 30; i++) w.step(1 / 60)
  expect(m.position.y).toBe(5)
})

test('push at the top of a standing box makes it topple', async () => {
  const w = await PhysicsWorld.create()
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 6, 1).translate(0, 3, 0))
  w.addDynamic(m)
  w.push(m, new THREE.Vector3(2, 0, 0), new THREE.Vector3(0, 6, 0))
  for (let i = 0; i < 120; i++) w.step(1 / 60)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion)
  expect(up.y).toBeLessThan(0.7)
})

test('velocity reports a falling body and nothing for static or unknown meshes', async () => {
  const w = await PhysicsWorld.create()
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  m.position.set(0, 5, 0)
  m.updateMatrixWorld()
  w.addDynamic(m)
  for (let i = 0; i < 20; i++) w.step(1 / 60)
  expect(w.velocity(m)!.y).toBeLessThan(-2)
  const s = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  w.addStatic(s)
  expect(w.velocity(s)).toBeNull()
  expect(w.velocity(new THREE.Mesh())).toBeNull()
})

test('a kinematic body follows its mesh, so falling pieces land on a moving car where it is now', async () => {
  const w = await PhysicsWorld.create()
  const car = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4).translate(0, 1, 0))
  w.addKinematic(car)
  car.position.set(20, 0, 0)
  w.follow(car)
  w.step(1 / 60)
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  box.position.set(20, 6, 0)
  w.addDynamic(box)
  for (let i = 0; i < 120; i++) w.step(1 / 60)
  expect(box.position.y).toBeGreaterThan(2.2) // resting on the car's roof, not the ground
})
