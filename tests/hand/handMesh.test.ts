import * as THREE from 'three'
import { expect, test } from 'vitest'
import { boneFrames, buildHandSkin, HAND_BONES, REST, surfaceNets } from '../../src/hand/handMesh'

test('surface nets turns a sphere SDF into a closed surface on the sphere, faces pointing out', () => {
  const r = 0.05
  const g = surfaceNets((x, y, z) => Math.hypot(x, y, z) - r, new THREE.Vector3(-0.07, -0.07, -0.07), new THREE.Vector3(0.07, 0.07, 0.07), 0.004)
  const n = g.positions.length / 3
  expect(n).toBeGreaterThan(500)
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(g.positions[3 * i], g.positions[3 * i + 1], g.positions[3 * i + 2])
    expect(Math.abs(d - r)).toBeLessThan(0.004)
  }
  let outward = 0
  const tri = g.indices.length / 3
  const p = (k: number) => new THREE.Vector3().fromArray(g.positions, 3 * g.indices[k])
  for (let t = 0; t < tri; t++) {
    const a = p(3 * t), b = p(3 * t + 1), c = p(3 * t + 2)
    const nrm = b.clone().sub(a).cross(c.clone().sub(a))
    if (nrm.dot(a.add(b).add(c)) > 0) outward++
  }
  expect(outward / tri).toBeGreaterThan(0.99)
})

test('rest pose: right hand, palm toward +z, fingers up, wrist to middle knuckle 0.1 m', () => {
  expect(REST).toHaveLength(21)
  expect(REST[0].distanceTo(REST[9])).toBeCloseTo(0.1, 2)
  expect(REST[12].y).toBeGreaterThan(REST[9].y)
  expect(REST[5].x).toBeGreaterThan(REST[17].x) // index on +x, thumb side
  expect(REST[4].x).toBeGreaterThan(REST[5].x)
})

test('bone frames: each bone frame y axis runs along its bone', () => {
  const f = boneFrames(REST, null)
  expect(f).toHaveLength(HAND_BONES.length)
  HAND_BONES.forEach((b, k) => {
    if (b.to < 0) return
    const axis = REST[b.to].clone().sub(REST[b.from]).normalize()
    const y = new THREE.Vector3(0, 1, 0).applyQuaternion(f[k].q)
    expect(y.dot(axis)).toBeGreaterThan(0.999)
    expect(f[k].len).toBeCloseTo(REST[b.from].distanceTo(REST[b.to]), 6)
  })
})

test('hand skin: one smooth continuous surface around the rest hand, bound to bones with normalized weights', () => {
  const s = buildHandSkin()
  const n = s.positions.length / 3
  expect(n).toBeGreaterThan(4000)
  expect(n).toBeLessThan(40000)
  expect(s.normals.length).toBe(n * 3)
  expect(s.uvs.length).toBe(n * 2)
  for (let i = 0; i < n; i++) {
    let sum = 0
    for (let k = 0; k < 3; k++) sum += s.weights[3 * i + k]
    expect(sum).toBeCloseTo(1, 4)
  }
  // Fingertips are covered: some surface point lies just beyond each tip landmark.
  for (const tip of [4, 8, 12, 16, 20]) {
    let best = Infinity
    for (let i = 0; i < n; i++) best = Math.min(best, REST[tip].distanceTo(new THREE.Vector3().fromArray(s.positions, 3 * i)))
    expect(best).toBeGreaterThan(0.004)
    expect(best).toBeLessThan(0.012)
  }
})

test('hand skin: glow weight is high on the index and middle fingertips, zero at the wrist', () => {
  const s = buildHandSkin()
  const n = s.positions.length / 3
  let tip = 0
  let wrist = 0
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector3().fromArray(s.positions, 3 * i)
    if (p.distanceTo(REST[8]) < 0.012) tip = Math.max(tip, s.glow[i])
    if (p.distanceTo(REST[0]) < 0.03) wrist = Math.max(wrist, s.glow[i])
  }
  expect(tip).toBeGreaterThan(0.6)
  expect(wrist).toBeLessThan(0.01)
})
