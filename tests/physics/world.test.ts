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
