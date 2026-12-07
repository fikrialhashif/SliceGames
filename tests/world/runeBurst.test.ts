import * as THREE from 'three'
import { expect, test } from 'vitest'
import { runeAnim, runeGlyphs, runeRadius, RuneBursts, RUNE_LIFE_S, RUNE_MAX_RADIUS, RUNE_MIN_RADIUS } from '../../src/world/runeBurst'

const shown = (m: THREE.Object3D) => m.visible && m.parent!.visible
const tex = () => new THREE.DataTexture(new Uint8Array(4), 1, 1)
function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

test('the circle bursts open fast, keeps spinning, then fades out', () => {
  const a0 = runeAnim(0, RUNE_LIFE_S)
  const a1 = runeAnim(0.15, RUNE_LIFE_S)
  const a2 = runeAnim(RUNE_LIFE_S * 0.9, RUNE_LIFE_S)
  expect(a1.scale).toBeGreaterThan(a0.scale)
  expect(a1.scale).toBeGreaterThan(0.75)
  expect(a1.opacity).toBeGreaterThan(0.8)
  expect(a2.opacity).toBeLessThan(0.3)
  expect(a2.spin).toBeGreaterThan(a1.spin)
  expect(runeAnim(RUNE_LIFE_S, RUNE_LIFE_S).opacity).toBe(0)
})

test('the shockwave ring outruns the circle', () => {
  const a = runeAnim(0.2, RUNE_LIFE_S)
  expect(a.wave).toBeGreaterThan(a.scale)
})

test('bigger objects give a bigger circle, within limits', () => {
  expect(runeRadius(40)).toBeGreaterThan(runeRadius(5))
  expect(runeRadius(0)).toBe(RUNE_MIN_RADIUS)
  expect(runeRadius(1000)).toBe(RUNE_MAX_RADIUS)
  // A 30 m tower (diagonal ~35 m) gets a circle wider than the tower itself.
  expect(runeRadius(35)).toBeGreaterThan(20)
})

test('glyphs are deterministic, varied and stay inside their cell', () => {
  const a = runeGlyphs(7, 12)
  expect(a).toEqual(runeGlyphs(7, 12))
  expect(a).toHaveLength(12)
  expect(new Set(a.map((g) => JSON.stringify(g))).size).toBe(12)
  for (const g of a) {
    expect(g.length).toBeGreaterThanOrEqual(2)
    for (const s of g) for (const v of s) {
      expect(v).toBeGreaterThanOrEqual(-1)
      expect(v).toBeLessThanOrEqual(1)
    }
  }
})

test('a burst appears at the cut, parallel to the screen, and disappears after its life', () => {
  const scene = new THREE.Scene()
  const r = new RuneBursts(scene, tex(), tex())
  const c = cam()
  const at = new THREE.Vector3(3, 10, -40)
  r.spawn(at, 20)
  expect(r.count()).toBe(1)
  r.update(0.1, c)
  const m = r.meshes().find(shown)!
  expect(m.getWorldPosition(new THREE.Vector3()).distanceTo(at)).toBeLessThan(1e-6)
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()))
  const back = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion)
  expect(normal.dot(back)).toBeGreaterThan(0.999)
  r.update(RUNE_LIFE_S, c)
  expect(r.count()).toBe(0)
  expect(r.meshes().some(shown)).toBe(false)
})

test('at most a few bursts at once (oldest replaced)', () => {
  const r = new RuneBursts(new THREE.Scene(), tex(), tex(), 3)
  for (let i = 0; i < 6; i++) r.spawn(new THREE.Vector3(i, 0, 0), 10)
  expect(r.count()).toBe(3)
})

test('warm-up shows every layer so its shaders compile up front', () => {
  const r = new RuneBursts(new THREE.Scene(), tex(), tex())
  r.warmUp(true)
  expect(r.meshes().every((x) => x.visible)).toBe(true)
  r.warmUp(false)
  expect(r.meshes().some(shown)).toBe(false)
})
