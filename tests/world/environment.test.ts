import * as THREE from 'three'
import { expect, test } from 'vitest'
import { QUALITY } from '../../src/settings'
import { buildEnvironment } from '../../src/world/environment'

const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b

test('golden-hour map: bright haze, warm sun, road traffic only', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high)
  expect(env.objects[0].mesh.userData.kind).toBe('ground')
  expect(env.movers).toHaveLength(QUALITY.high.traffic)
  expect(env.movers.every((o) => !o.mesh.userData.flying)).toBe(true)
  expect(lum((scene.fog as THREE.Fog).color)).toBeGreaterThan(0.3)
  expect(env.sun.color.r).toBeGreaterThan(env.sun.color.b)
  env.update(0.1, new THREE.PerspectiveCamera(), new THREE.Vector3())
})

test('neon map: dark night haze, cool moonlight, stunt roadsters plus flying cars per quality', () => {
  const scene = new THREE.Scene()
  const moved = new Set<THREE.Mesh>()
  const env = buildEnvironment('neon', scene, QUALITY.low, (m) => moved.add(m))
  const flying = env.movers.filter((o) => o.mesh.userData.flying)
  expect(flying).toHaveLength(QUALITY.low.flyers)
  expect(env.movers.length - flying.length).toBe(QUALITY.low.traffic)
  expect(lum((scene.fog as THREE.Fog).color)).toBeLessThan(0.1)
  expect(env.sun.color.b).toBeGreaterThan(env.sun.color.r)
  env.update(0.1, new THREE.PerspectiveCamera(), new THREE.Vector3(1e4, 0, 1e4))
  expect(moved.size).toBe(env.movers.length)
  for (const o of env.movers) expect(o.mesh.parent).toBe(scene)
})

test('training arena: calm golden sky over the plaza, no traffic, no city', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, () => {}, { arena: true })
  expect(env.movers).toHaveLength(0)
  expect(env.objects[0].mesh.userData.kind).toBe('ground')
  expect(env.objects.slice(1).every((o) => typeof o.mesh.userData.arena === 'string')).toBe(true)
  expect(env.sun.color.r).toBeGreaterThan(env.sun.color.b)
  env.update(0.1, new THREE.PerspectiveCamera(), new THREE.Vector3())
})
