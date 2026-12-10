import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Silhouette } from '../../src/world/silhouette'

test('hidden until shown; stands on the ground where the player stands, facing the way the player looks', () => {
  const scene = new THREE.Scene()
  const s = new Silhouette(scene)
  expect(s.group.visible).toBe(false)
  const eye = new THREE.Vector3(4, 1.7, 2)
  s.show(eye, new THREE.Vector3(1, -0.2, 0), 1)
  expect(s.group.visible).toBe(true)
  expect(s.group.position.y).toBe(0)
  expect(s.group.position.x).toBeCloseTo(4)
  expect(s.group.position.z).toBeCloseTo(2)
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(s.group.quaternion)
  expect(facing.x).toBeCloseTo(1)
  s.hide()
  expect(s.group.visible).toBe(false)
})

test('about a person tall; raised hands go above the head, lowered ones stay at the chest', () => {
  const s = new Silhouette(new THREE.Scene())
  const eye = new THREE.Vector3(0, 1.7, 0)
  s.show(eye, new THREE.Vector3(0, 0, -1), 0)
  const box = new THREE.Box3().setFromObject(s.group)
  expect(box.max.y).toBeGreaterThan(1.6)
  expect(box.max.y).toBeLessThan(2.1)
  expect(s.hands().y).toBeLessThan(1.5)
  s.show(eye, new THREE.Vector3(0, 0, -1), 1)
  expect(s.hands().y).toBeGreaterThan(1.9)
  // Hands held out in front.
  expect(s.hands().z).toBeLessThan(-0.1)
})
