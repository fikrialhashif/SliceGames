import * as THREE from 'three'
import { expect, test } from 'vitest'
import { HandModel } from '../../src/hand/handModel'
import { SLASH_SIGN } from '../fixtures/hands'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 1000)
  c.position.set(3, 1.7, -2)
  c.rotation.y = 0.7
  c.updateMatrixWorld()
  return c
}

test('no landmarks hides the hand', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  h.update(null, { x: 0, y: 0 }, cam(), false)
  expect(h.group.visible).toBe(false)
})

test('hand is shown ~0.6 m in front of the camera', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0.3, y: -0.2 }, c, false)
  expect(h.group.visible).toBe(true)
  const p = h.group.getWorldPosition(new THREE.Vector3())
  expect(Math.abs(p.distanceTo(c.position) - 0.6)).toBeLessThan(0.05)
  const toHand = p.clone().sub(c.position).normalize()
  expect(toHand.dot(c.getWorldDirection(new THREE.Vector3()))).toBeGreaterThan(0.5)
})

test('hand follows the screen point', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0.5, y: 0 }, c, false)
  const projected = h.group.getWorldPosition(new THREE.Vector3()).project(c)
  expect(projected.x).toBeCloseTo(0.5, 3)
  expect(projected.y).toBeCloseTo(0, 3)
})

test('hand is scaled to ~0.1 m from wrist to middle knuckle', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  h.group.updateMatrixWorld(true)
  const wrist = h.joint(0).getWorldPosition(new THREE.Vector3())
  const mcp = h.joint(9).getWorldPosition(new THREE.Vector3())
  expect(wrist.distanceTo(mcp)).toBeCloseTo(0.1, 2)
})

test('glow lights the index and middle fingertips', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), true)
  expect((h.joint(8).material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0)
  expect((h.joint(12).material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0)
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  expect((h.joint(8).material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(0)
})

test('has 20 bone segments, low poly and flat shaded', () => {
  const h = new HandModel()
  expect(h.bones).toHaveLength(20)
  for (const b of h.bones) {
    expect((b.material as THREE.MeshStandardMaterial).flatShading).toBe(true)
    expect(b.geometry.attributes.position.count).toBeLessThan(100)
  }
})

test('a forearm starts at the wrist and runs away from the fingers, down toward the player', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = h.joint(0).getWorldPosition(new THREE.Vector3())
  const tip = h.joint(8).getWorldPosition(new THREE.Vector3())
  const elbow = h.elbow.getWorldPosition(new THREE.Vector3())
  expect(h.forearm.getWorldPosition(new THREE.Vector3()).distanceTo(wrist)).toBeLessThan(0.005)
  expect(elbow.distanceTo(wrist)).toBeGreaterThan(0.2)
  expect(elbow.distanceTo(tip)).toBeGreaterThan(wrist.distanceTo(tip))
  expect(elbow.clone().project(c).y).toBeLessThan(wrist.clone().project(c).y)
})

test('the arm wears a sleeve in a different colour from the skin, low poly and flat shaded', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  const skin = (h.forearm.material as THREE.MeshStandardMaterial).color.getHex()
  for (const m of [h.sleeve, h.upperArm]) {
    const mat = m.material as THREE.MeshStandardMaterial
    expect(mat.color.getHex()).not.toBe(skin)
    expect(mat.flatShading).toBe(true)
    expect(m.geometry.attributes.position.count).toBeLessThan(100)
    expect(m.visible).toBe(true)
  }
})

test('the arm hides together with the hand', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  h.update(null, { x: 0, y: 0 }, cam(), false)
  let parent: THREE.Object3D | null = h.forearm
  let shown = true
  while (parent) {
    shown &&= parent.visible
    parent = parent.parent
  }
  expect(shown).toBe(false)
})
