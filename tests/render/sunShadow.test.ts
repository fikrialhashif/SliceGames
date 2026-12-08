import * as THREE from 'three'
import { expect, test } from 'vitest'
import { SunShadow } from '../../src/render/sunShadow'

const make = () => {
  const light = new THREE.DirectionalLight()
  const requests: number[] = []
  const s = new SunShadow(light, new THREE.Vector3(1, 1, 0).normalize(), () => requests.push(1))
  return { light, s, requests }
}

test('casts shadows from a light that follows the player in grid steps', () => {
  const { light, s } = make()
  expect(light.castShadow).toBe(true)
  s.update(3, 4, false)
  const t = light.target.position.clone()
  s.update(5, 6, false)
  expect(light.target.position.equals(t)).toBe(true)
  s.update(60, 6, false)
  expect(light.target.position.x).not.toBe(t.x)
  // light sits up the sun direction from its target
  const d = light.position.clone().sub(light.target.position).normalize()
  expect(d.dot(new THREE.Vector3(1, 1, 0).normalize())).toBeCloseTo(1, 5)
})

test('re-renders the shadow map only on a grid move or while pieces are moving', () => {
  const { s, requests } = make()
  s.update(0, 0, false)
  const n = requests.length
  expect(n).toBe(1)
  s.update(1, 1, false)
  expect(requests.length).toBe(n)
  s.update(1, 1, true)
  expect(requests.length).toBe(n + 1)
  s.update(100, 1, false)
  expect(requests.length).toBe(n + 2)
})

test('disabling clears the map once (no casters in view) and stops updating; enabling restores it', () => {
  const { light, s, requests } = make()
  s.update(0, 0, false)
  s.enabled = false
  s.update(0, 0, true)
  const n = requests.length
  s.update(50, 50, true)
  expect(requests.length).toBe(n)
  expect(light.target.position.length()).toBeGreaterThan(5000)
  s.enabled = true
  s.update(0, 0, false)
  expect(requests.length).toBe(n + 1)
  expect(light.target.position.length()).toBeLessThan(100)
  // the light keeps castShadow (toggling it would recompile every shader)
  expect(light.castShadow).toBe(true)
})

test('a new sun direction re-aims the light and re-renders once', () => {
  const { light, s, requests } = make()
  s.update(0, 0, false)
  const n = requests.length
  const dir = new THREE.Vector3(-1, 2, 0.5).normalize()
  s.setDir(dir)
  s.update(0, 0, false)
  expect(requests.length).toBe(n + 1)
  const d = light.position.clone().sub(light.target.position).normalize()
  expect(d.dot(dir)).toBeCloseTo(1, 5)
  s.update(0, 0, false)
  expect(requests.length).toBe(n + 1)
})
