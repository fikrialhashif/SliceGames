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

test('has 20 finger/palm bone segments, smooth skin, modest polygon count', () => {
  const h = new HandModel()
  expect(h.bones).toHaveLength(20)
  for (const b of h.bones) {
    expect((b.material as THREE.MeshStandardMaterial).flatShading).toBe(false)
    expect(b.geometry.attributes.position.count).toBeLessThan(100)
  }
})

const radiusAt = (b: THREE.Mesh) => (b.geometry as THREE.CylinderGeometry).parameters
/** Bone ending at landmark i (bones[i - 1]). */
const boneTo = (h: HandModel, i: number) => h.bones[i - 1]

test('fingers taper toward the tips', () => {
  const h = new HandModel()
  for (const [base, tip] of [[2, 4], [6, 8], [10, 12], [14, 16], [18, 20]]) {
    expect(radiusAt(boneTo(h, tip)).radiusTop).toBeLessThan(radiusAt(boneTo(h, base)).radiusTop)
    expect(radiusAt(boneTo(h, tip)).radiusTop).toBeLessThanOrEqual(radiusAt(boneTo(h, tip)).radiusBottom)
  }
})

test('the thumb is the thickest finger and the pinky the thinnest', () => {
  const h = new HandModel()
  const r = (i: number) => radiusAt(boneTo(h, i)).radiusTop
  expect(r(3)).toBeGreaterThan(r(7))
  expect(r(19)).toBeLessThan(r(15))
  expect(r(19)).toBeLessThan(r(7))
})

test('knuckles are as wide as the finger there (smooth joints, not knobs)', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  for (const i of [6, 7, 10, 11, 14, 15, 18, 19]) {
    expect(h.joint(i).scale.x).toBeCloseTo(radiusAt(boneTo(h, i)).radiusTop, 5)
  }
})

test('the palm is a solid volume, not a flat sheet', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  const g = h.palm.geometry
  g.computeBoundingBox()
  const size = g.boundingBox!.getSize(new THREE.Vector3())
  expect(Math.min(size.x, size.y, size.z)).toBeGreaterThan(0.015)
  expect((h.palm.material as THREE.Material).side).not.toBe(THREE.DoubleSide)
})

test('five nails sit on the back of the fingertips', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  expect(h.nails).toHaveLength(5)
  const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
  const skin = (h.joint(5).material as THREE.MeshStandardMaterial).color.getHex()
  for (const [k, tip] of [4, 8, 12, 16, 20].entries()) {
    expect(w(h.nails[k]).distanceTo(w(h.joint(tip)))).toBeLessThan(0.025)
    expect((h.nails[k].material as THREE.MeshStandardMaterial).color.getHex()).not.toBe(skin)
  }
  // This pose shows the palm to the camera, so nails are on the far side of the fingertip.
  const tip8 = w(h.joint(8))
  const toCam = c.position.clone().sub(tip8).normalize()
  expect(w(h.nails[1]).sub(tip8).dot(toCam)).toBeLessThan(0)
})

test('a forearm starts just inside the palm at the wrist and runs away from the fingers, down toward the player', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = h.joint(0).getWorldPosition(new THREE.Vector3())
  const tip = h.joint(8).getWorldPosition(new THREE.Vector3())
  const elbow = h.elbow.getWorldPosition(new THREE.Vector3())
  const start = h.forearm.getWorldPosition(new THREE.Vector3())
  expect(start.distanceTo(wrist)).toBeLessThan(0.025)
  expect(start.distanceTo(tip)).toBeLessThan(wrist.distanceTo(tip))
  expect(elbow.distanceTo(wrist)).toBeGreaterThan(0.2)
  expect(elbow.distanceTo(tip)).toBeGreaterThan(wrist.distanceTo(tip))
  expect(elbow.clone().project(c).y).toBeLessThan(wrist.clone().project(c).y)
})

test('the arm wears a sleeve in a different colour from the skin, low poly', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  const skin = (h.forearm.material as THREE.MeshStandardMaterial).color.getHex()
  for (const m of [h.sleeve, h.upperArm]) {
    const mat = m.material as THREE.MeshStandardMaterial
    expect(mat.color.getHex()).not.toBe(skin)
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
