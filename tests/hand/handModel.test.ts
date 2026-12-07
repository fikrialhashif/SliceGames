import * as THREE from 'three'
import { expect, test } from 'vitest'
import { buildHandSkin } from '../../src/hand/handMesh'
import { HandModel } from '../../src/hand/handModel'
import { FIST, OPEN_PALM, SLASH_SIGN } from '../fixtures/hands'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 1000)
  c.position.set(3, 1.7, -2)
  c.rotation.y = 0.7
  c.updateMatrixWorld()
  return c
}

const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
/** Skin vertices in world space after an update. */
function skinPoints(h: HandModel): THREE.Vector3[] {
  h.group.updateMatrixWorld(true)
  const pos = h.skin.geometry.attributes.position as THREE.BufferAttribute
  return Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(h.skin.matrixWorld))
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
  expect(w(h.joint(0)).distanceTo(w(h.joint(9)))).toBeCloseTo(0.1, 2)
})

test('the hand is one continuous, smooth skin mesh (no separate tubes and balls)', () => {
  const h = new HandModel()
  const g = h.skin.geometry
  expect(g.attributes.position.count).toBeGreaterThan(4000)
  for (const a of ['normal', 'uv', 'glow']) expect(g.attributes[a]).toBeDefined()
  expect((h.skin.material as THREE.MeshPhysicalMaterial).flatShading).toBe(false)
})

test('the skin follows the landmarks: every fingertip is covered by skin right at the tip', () => {
  const h = new HandModel()
  h.update(OPEN_PALM, { x: 0, y: 0 }, cam(), false)
  const pts = skinPoints(h)
  for (const tip of [4, 8, 12, 16, 20]) {
    const at = w(h.joint(tip))
    const best = Math.min(...pts.map((p) => p.distanceTo(at)))
    expect(best).toBeGreaterThan(0.002)
    expect(best).toBeLessThan(0.016)
  }
})

test('the skin bends with the fingers: a fist is much shorter than an open hand', () => {
  const h = new HandModel()
  const c = cam()
  const reach = (lm: typeof OPEN_PALM) => {
    h.update(lm, { x: 0, y: 0 }, c, false)
    const wrist = w(h.joint(0))
    const up = w(h.joint(9)).sub(wrist).normalize()
    return Math.max(...skinPoints(h).map((p) => p.clone().sub(wrist).dot(up)))
  }
  expect(reach(FIST)).toBeLessThan(reach(OPEN_PALM) - 0.04)
})

test('glow lights the index and middle fingertips', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), true)
  expect(h.glowLevel.value).toBeGreaterThan(0)
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  expect(h.glowLevel.value).toBe(0)
})

test('skin looks soft and warm: physical material with sheen, not plastic', () => {
  const h = new HandModel()
  for (const m of [h.skin]) {
    const mat = m.material as THREE.MeshPhysicalMaterial
    expect(mat).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect(mat.sheen).toBeGreaterThan(0)
    expect(mat.roughness).toBeGreaterThan(0.4)
  }
})

test('palm side and back of the hand have different skin tones: palm lighter, back tanner', () => {
  const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  expect(lum(HandModel.PALM_TINT)).toBeGreaterThan(lum(HandModel.BACK_TINT) * 1.1)
  expect(HandModel.PALM_TINT.r / HandModel.PALM_TINT.b).toBeLessThan(HandModel.BACK_TINT.r / HandModel.BACK_TINT.b + 0.01)
})

test('the palm direction is tracked in camera space and faces the camera when the palm is shown', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  expect(h.palmDir.length()).toBeCloseTo(1, 5)
  expect(h.palmDir.z).toBeGreaterThan(0.5)
})

test('skin shader tints palm vs back, maps creases per side and adds the tip glow', () => {
  const h = new HandModel()
  for (const m of [h.skin]) {
    const mat = m.material as THREE.MeshPhysicalMaterial
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <common>\n#include <begin_vertex>\n',
      fragmentShader: '#include <common>\n#include <map_fragment>\n#include <color_fragment>\n#include <emissivemap_fragment>\n',
    }
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
    expect(shader.uniforms.uPalmDir.value).toBe(h.palmDir)
    expect(shader.fragmentShader).toContain('uPalmDir')
    expect(shader.fragmentShader).toContain('uBackTint')
  }
})

test('the skin carries a crease texture with dark lines on the palm half', () => {
  const h = new HandModel()
  const mat = h.skin.material as THREE.MeshPhysicalMaterial
  expect(mat.map).not.toBeNull()
  const img = mat.map!.image as { data: Uint8Array; width: number; height: number }
  let min = 255
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width / 2; x++) min = Math.min(min, img.data[(y * img.width + x) * 4])
  expect(min).toBeLessThan(235) // subtle, but visibly darker than plain skin (255)
  // Borders are blank so clamped coordinates outside the palm stay clean.
  for (let y = 0; y < img.height; y++) expect(img.data[(y * img.width) * 4 + 1]).toBe(255)
})

test('five nails sit on the back of the fingertips', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  expect(h.nails).toHaveLength(5)
  const skin = (h.skin.material as THREE.MeshStandardMaterial).color.getHex()
  for (const [k, tip] of [4, 8, 12, 16, 20].entries()) {
    expect(w(h.nails[k]).distanceTo(w(h.joint(tip)))).toBeLessThan(0.02)
    expect((h.nails[k].material as THREE.MeshStandardMaterial).color.getHex()).not.toBe(skin)
  }
  const tip8 = w(h.joint(8))
  const toCam = c.position.clone().sub(tip8).normalize()
  expect(w(h.nails[1]).sub(tip8).dot(toCam)).toBeLessThan(0)
})

test('a forearm starts inside the wrist and runs away from the fingers, down toward the player', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = w(h.joint(0))
  const tip = w(h.joint(8))
  const elbow = w(h.elbow)
  const start = w(h.forearm)
  expect(start.distanceTo(wrist)).toBeLessThan(0.05)
  expect(start.distanceTo(tip)).toBeGreaterThan(wrist.distanceTo(tip))
  expect(elbow.distanceTo(wrist)).toBeGreaterThan(0.2)
  expect(elbow.clone().project(c).y).toBeLessThan(wrist.clone().project(c).y)
})

test('the arm wears a dark matte long sleeve from the wrist to the shoulder', () => {
  const h = new HandModel()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, cam(), false)
  const skin = (h.skin.material as THREE.MeshStandardMaterial).color.getHex()
  const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  for (const m of [h.forearm, h.upperArm, h.elbow, h.cuff]) {
    const mat = m.material as THREE.MeshPhysicalMaterial
    expect(mat).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect(mat.color.getHex()).not.toBe(skin)
    expect(lum(mat.color)).toBeLessThan(0.06)
    // Cloth: rough, with a soft fabric sheen, no skin shader.
    expect(mat.roughness).toBeGreaterThan(0.75)
    expect(mat.sheen).toBeGreaterThan(0)
    expect(m.visible).toBe(true)
  }
})

test('a sleeve keeps its dark cloth when the textured hand model loads', () => {
  const h = new HandModel()
  const before = (h.forearm.material as THREE.MeshStandardMaterial).color.getHex()
  h.useRigged(buildHandSkin(), { wristHalfWidth: 0.025, wristHalfDepth: 0.017 })
  expect((h.forearm.material as THREE.MeshStandardMaterial).color.getHex()).toBe(before)
})

test('a cuff wraps the wrist, a little wider than the sleeve, so the hand comes out of it', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = w(h.joint(0))
  expect(w(h.cuff).distanceTo(wrist)).toBeLessThan(0.03)
  // Sleeve opening is looser than the bare wrist it covers.
  expect(h.cuff.scale.x).toBeGreaterThan(h.forearm.scale.x)
  expect(h.forearm.scale.x).toBeGreaterThan(0.0235)
})

test('the forearm is thicker at the elbow than at the wrist, flatter than it is wide', () => {
  const h = new HandModel()
  const p = (h.forearm.geometry as THREE.CylinderGeometry).parameters
  expect(p.radiusTop).toBeGreaterThan(p.radiusBottom * 1.2)
  h.forearm.geometry.computeBoundingBox()
  const s = h.forearm.geometry.boundingBox!.getSize(new THREE.Vector3())
  expect(s.z).toBeLessThan(s.x * 0.85)
})

test('the arm leaves toward the lower right of the view, like a right arm', () => {
  const h = new HandModel()
  const c = cam()
  h.update(SLASH_SIGN, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const wrist = w(h.joint(0)).project(c)
  const elbow = w(h.elbow).project(c)
  expect(elbow.x).toBeGreaterThan(wrist.x)
  expect(elbow.y).toBeLessThan(wrist.y)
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

test('updating the hand every frame is cheap', () => {
  const h = new HandModel()
  const c = cam()
  h.update(OPEN_PALM, { x: 0, y: 0 }, c, false)
  const t = performance.now()
  for (let i = 0; i < 60; i++) h.update(i % 2 ? OPEN_PALM : FIST, { x: 0, y: 0 }, c, false)
  expect((performance.now() - t) / 60).toBeLessThan(6)
})

/**
 * A real right hand, palm toward the webcam: the fixtures are drawn as seen in
 * the unmirrored feed with the thumb on the image's left, which is a left hand;
 * mirroring x across the wrist gives the user's right hand.
 */
const rightHand = (lm: typeof FIST) => lm.map((p) => ({ x: 2 * lm[0].x - p.x, y: p.y, z: p.z }))

test('a real right hand closing into a fist curls its fingers toward its palm, away from the player', () => {
  const h = new HandModel()
  const c = cam()
  h.update(rightHand(FIST), { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const mcp = w(h.joint(9))
  const tip = w(h.joint(12))
  const palm = h.palmDir.clone().applyQuaternion(h.group.quaternion)
  // Fingertips move to the palm side of the knuckles…
  expect(tip.clone().sub(mcp).dot(palm)).toBeGreaterThan(0.01)
  // …and the palm faces the webcam, i.e. forward, away from the player.
  expect(palm.dot(c.getWorldDirection(new THREE.Vector3()))).toBeGreaterThan(0.5)
})
