import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Precipitation } from '../../src/fx/precipitation'

const cam = (x: number, z: number) => {
  const c = new THREE.PerspectiveCamera()
  c.position.set(x, 1.7, z)
  return c
}

test('rain falls fast and snow slowly, both staying around the camera as it walks', () => {
  for (const [kind, minDrop, maxDrop] of [
    ['rain', 10, 40],
    ['snow', 0.5, 3],
  ] as const) {
    const scene = new THREE.Scene()
    const p = new Precipitation(scene, kind, 1, 1)
    expect(scene.children).toContain(p.object)
    const c = cam(0, 0)
    p.update(0, c)
    const before = p.sample(0).clone()
    p.update(0.05, c)
    const fell = (before.y - p.sample(0).y) / 0.05
    if (fell > 0) {
      expect(fell).toBeGreaterThan(minDrop)
      expect(fell).toBeLessThan(maxDrop)
    }
    const far = cam(500, -300)
    for (let i = 0; i < 40; i++) p.update(1 / 30, far)
    for (let i = 0; i < p.count; i += 97) {
      const s = p.sample(i)
      expect(Math.abs(s.x - 500)).toBeLessThan(40)
      expect(Math.abs(s.z + 300)).toBeLessThan(40)
    }
  }
})

test('more weather and better graphics mean more drops; none means nothing', () => {
  const s = new THREE.Scene()
  const a = new Precipitation(s, 'rain', 1, 1).count
  expect(new Precipitation(s, 'rain', 1.7, 1).count).toBeGreaterThan(a)
  expect(new Precipitation(s, 'rain', 1, 0.4).count).toBeLessThan(a)
  const off = new Precipitation(s, 'rain', 0, 1)
  expect(off.count).toBe(0)
  expect(off.object.visible).toBe(false)
})
