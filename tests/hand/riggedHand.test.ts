import * as THREE from 'three'
import { expect, test } from 'vitest'
import { applySkin, boneFrames, HAND_BONES } from '../../src/hand/handMesh'
import { HandModel } from '../../src/hand/handModel'
import { bindRiggedHand, HAND_CREDIT, parseRiggedHand, type RiggedHandMeta } from '../../src/hand/riggedHand'
import { OPEN_PALM } from '../fixtures/hands'
import metaText from '../../public/models/hand/hand.json?raw'
import binUrl from '../../public/models/hand/hand.bin?inline'


const meta = JSON.parse(metaText) as RiggedHandMeta
const bytes = Uint8Array.from(atob(binUrl.slice(binUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0))
const data = parseRiggedHand(meta, bytes.buffer)

test('the prepared hand model parses: realistic mesh, 21 rest landmarks, sized like our hand', () => {
  expect(data.positions.length).toBe(meta.vertices * 3)
  expect(data.indices.length).toBe(meta.indices)
  expect(data.rest).toHaveLength(21)
  expect(data.rest[0].distanceTo(data.rest[9])).toBeCloseTo(0.1, 3)
  for (let i = 0; i < data.indices.length; i++) expect(data.indices[i]).toBeLessThan(meta.vertices)
  for (const b of data.bones4) expect(b).toBeLessThan(HAND_BONES.length)
})

test('the model credit names the author and the CC BY licence', () => {
  expect(meta.credit).toMatch(/Tboneapple/)
  expect(meta.credit).toMatch(/CC BY 4\.0/)
})

test('rest landmarks have hand proportions: middle finger longest, pinky shortest, thumb beside the index', () => {
  const R = data.rest
  const len = (a: number, b: number) => R[a].distanceTo(R[b])
  const finger = (mcp: number) => len(mcp, mcp + 1) + len(mcp + 1, mcp + 2) + len(mcp + 2, mcp + 3)
  expect(finger(9)).toBeGreaterThan(finger(5))
  expect(finger(9)).toBeGreaterThan(finger(13))
  expect(finger(17)).toBeLessThan(finger(13))
  expect(R[4].distanceTo(R[5])).toBeLessThan(R[4].distanceTo(R[17]))
})

test('binding keeps three influences per vertex with weights summing to 1', () => {
  const skin = bindRiggedHand(data)
  const n = skin.positions.length / 3
  for (let i = 0; i < n; i++) {
    const s = skin.weights[3 * i] + skin.weights[3 * i + 1] + skin.weights[3 * i + 2]
    expect(s).toBeCloseTo(1, 4)
  }
  expect(skin.glow.length).toBe(n)
  expect(skin.uvs.length).toBe(n * 2)
})

test('posing the bound model with its own rest landmarks gives back the rest mesh', () => {
  const skin = bindRiggedHand(data)
  const P = new Float32Array(skin.positions.length)
  const Q = new Float32Array(skin.normals.length)
  applySkin(skin, boneFrames(data.rest, null), P, Q)
  let worst = 0
  for (let i = 0; i < P.length; i++) worst = Math.max(worst, Math.abs(P[i] - skin.positions[i]))
  expect(worst).toBeLessThan(1e-5)
})

test('a hand using the model follows the landmarks: fingertips are covered by the model skin', () => {
  const h = new HandModel()
  h.useRigged(bindRiggedHand(data), { wristHalfWidth: meta.wristHalfWidth, wristHalfDepth: meta.wristHalfDepth })
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 1000)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  h.update(OPEN_PALM, { x: 0, y: 0 }, c, false)
  h.group.updateMatrixWorld(true)
  const pos = h.skin.geometry.attributes.position as THREE.BufferAttribute
  expect(pos.count).toBe(meta.vertices)
  const pts = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(h.skin.matrixWorld))
  for (const tip of [4, 8, 12, 16, 20]) {
    const at = h.joint(tip).getWorldPosition(new THREE.Vector3())
    expect(Math.min(...pts.map((p) => p.distanceTo(at)))).toBeLessThan(0.02)
  }
})

test('with the model in use the sleeve is sized from the model wrist, a little looser and the nails come from the texture', () => {
  const h = new HandModel()
  h.useRigged(bindRiggedHand(data), { wristHalfWidth: meta.wristHalfWidth, wristHalfDepth: meta.wristHalfDepth })
  for (const n of h.nails) expect(n.visible).toBe(false)
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 1000)
  c.updateMatrixWorld()
  h.update(OPEN_PALM, { x: 0, y: 0 }, c, false)
  expect(h.forearm.scale.x).toBeGreaterThan(meta.wristHalfWidth)
  expect(h.forearm.scale.x).toBeLessThan(meta.wristHalfWidth * 1.4)
})

test('the on-screen credit names the model, its author, links and the licence', () => {
  expect(HAND_CREDIT.title).toBe('Hand Rigged Done')
  expect(HAND_CREDIT.author).toBe('Tboneapple')
  expect(HAND_CREDIT.source).toMatch(/^https:\/\/sketchfab\.com\//)
  expect(HAND_CREDIT.license).toBe('CC BY 4.0')
  expect(HAND_CREDIT.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/')
  expect(HAND_CREDIT.changes).toMatch(/dicerminkan/)
})
