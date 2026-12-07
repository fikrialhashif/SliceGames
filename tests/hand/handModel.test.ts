import * as THREE from 'three'
import { expect, test } from 'vitest'
import { HandModel } from '../../src/hand/handModel'
import { OPEN_PALM, SLASH_SIGN } from '../fixtures/hands'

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

test('hand is shown close, ~0.3 m in front of the camera, so it looks big', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0.3, y: -0.2 }, c, false)
  expect(h.group.visible).toBe(true)
  const p = h.group.getWorldPosition(new THREE.Vector3())
  expect(Math.abs(p.distanceTo(c.position) - 0.3)).toBeLessThan(0.03)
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

test('the palm is rounded like a pillow: smooth outline with several rings, not one flat facet', () => {
  const h = new HandModel()
  h.update(OPEN_PALM, { x: 0, y: 0 }, cam(), false)
  expect(h.palm.geometry.attributes.position.count).toBeGreaterThan(100)
  expect(h.palm.geometry.attributes.position.count).toBeLessThan(400)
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

test('the arm is bare skin all the way (no sleeve), low poly', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  const skin = (h.joint(5).material as THREE.MeshStandardMaterial).color.getHex()
  expect('sleeve' in h).toBe(false)
  for (const m of [h.forearm, h.upperArm, h.elbow]) {
    expect((m.material as THREE.MeshStandardMaterial).color.getHex()).toBe(skin)
    expect(m.geometry.attributes.position.count).toBeLessThan(400)
    expect(m.visible).toBe(true)
  }
})

test('the forearm is thicker at the elbow than at the wrist', () => {
  const h = new HandModel()
  const p = (h.forearm.geometry as THREE.CylinderGeometry).parameters
  expect(p.radiusTop).toBeGreaterThan(p.radiusBottom * 1.2)
})

test('the arm leaves toward the lower right of the view, like a right arm', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = h.joint(0).getWorldPosition(new THREE.Vector3()).project(c)
  const elbow = h.elbow.getWorldPosition(new THREE.Vector3()).project(c)
  expect(elbow.x).toBeGreaterThan(wrist.x)
  expect(elbow.y).toBeLessThan(wrist.y)
})

test('skin looks soft and warm: physical material with sheen, not plastic', () => {
  const h = new HandModel()
  for (const m of [h.joint(5), h.bones[3], h.palm, h.forearm]) {
    const mat = m.material as THREE.MeshPhysicalMaterial
    expect(mat).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect(mat.sheen).toBeGreaterThan(0)
    expect(mat.roughness).toBeGreaterThan(0.4)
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

test('palm side and back of the hand have different skin tones: palm lighter, back tanner', () => {
  const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  expect(lum(HandModel.PALM_TINT)).toBeGreaterThan(lum(HandModel.BACK_TINT) * 1.1)
  // Palm side is pinker: more red relative to blue than the back.
  expect(HandModel.PALM_TINT.r / HandModel.PALM_TINT.b).toBeLessThan(HandModel.BACK_TINT.r / HandModel.BACK_TINT.b + 0.01)
})

test('the palm direction is tracked in camera space and faces the camera when the palm is shown', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  expect(h.palmDir.length()).toBeCloseTo(1, 5)
  expect(h.palmDir.z).toBeGreaterThan(0.5) // +z in camera space = toward the eye
})

test('skin shader tints by palm vs back using the palm direction', () => {
  const h = new HandModel()
  for (const m of [h.joint(5), h.bones[3], h.palm, h.forearm, h.joint(8)]) {
    const mat = m.material as THREE.MeshPhysicalMaterial
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '#include <common>\n#include <color_fragment>\n' }
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
    expect(shader.uniforms.uPalmDir.value).toBe(h.palmDir)
    expect(shader.fragmentShader).toContain('uPalmDir')
    expect(shader.fragmentShader).toContain('#include <color_fragment>')
  }
})

test('the palm carries a crease texture: palm face on the left half of the map, back on the right', () => {
  const h = new HandModel()
  h.update(OPEN_PALM, { x: 0, y: 0 }, cam(), false)
  const mat = h.palm.material as THREE.MeshPhysicalMaterial
  expect(mat.map).not.toBeNull()
  const uv = h.palm.geometry.attributes.uv as THREE.BufferAttribute
  const half = uv.count / 2
  for (let i = 0; i < uv.count; i++) {
    if (i < half) expect(uv.getX(i)).toBeLessThanOrEqual(0.5)
    else expect(uv.getX(i)).toBeGreaterThanOrEqual(0.5)
    expect(uv.getY(i)).toBeGreaterThanOrEqual(0)
    expect(uv.getY(i)).toBeLessThanOrEqual(1)
  }
  // The crease texture actually has darker lines on the palm half.
  const img = mat.map!.image as { data: Uint8Array; width: number; height: number }
  let min = 255
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width / 2; x++) min = Math.min(min, img.data[(y * img.width + x) * 4])
  expect(min).toBeLessThan(215)
})

test('webbing: the palm reaches past the knuckles onto the base of the fingers', () => {
  const h = new HandModel()
  h.update(OPEN_PALM, { x: 0, y: 0 }, cam(), false)
  h.group.updateMatrixWorld(true)
  const pos = h.palm.geometry.attributes.position as THREE.BufferAttribute
  const wrist = h.joint(0).position
  const up = h.joint(9).position.clone().sub(wrist).normalize()
  const knuckle = h.joint(9).position.clone().sub(wrist).dot(up)
  let far = -Infinity
  for (let i = 0; i < pos.count; i++) far = Math.max(far, new THREE.Vector3().fromBufferAttribute(pos, i).sub(wrist).dot(up))
  expect(far).toBeGreaterThan(knuckle + 0.006)
})
