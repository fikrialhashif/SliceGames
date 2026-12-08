import * as THREE from 'three'
import { expect, test } from 'vitest'
import { FALL_S } from '../../src/combat/astralFx'
import { AstralFx } from '../../src/combat/astralFx'

test('each meteor falls from the sky and reports its landing once, at its time', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  const plan = [
    { at: new THREE.Vector3(0, 0, -40), delay: 0 },
    { at: new THREE.Vector3(20, 0, -70), delay: 1 },
  ]
  fx.launch(plan, 10)
  expect(fx.active).toBe(true)
  expect(fx.update(10)).toEqual([])
  const p0 = fx.positions()[0].clone()
  expect(p0.y).toBeGreaterThan(60)
  fx.update(10 + FALL_S * 0.5)
  expect(fx.positions()[0].y).toBeLessThan(p0.y)
  const first = fx.update(10 + FALL_S + 0.01)
  expect(first).toHaveLength(1)
  expect(first[0].distanceTo(plan[0].at)).toBeLessThan(1e-6)
  expect(fx.update(10 + FALL_S + 0.02)).toEqual([])
  const second = fx.update(11 + FALL_S + 0.01)
  expect(second).toHaveLength(1)
  expect(fx.active).toBe(false)
})

test('meteors come in from beyond their landing spot, low enough to be seen from the eye', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  const eye = new THREE.Vector3(5, 1.7, 3)
  const at = new THREE.Vector3(5, 0, -37)
  fx.launch([{ at, delay: 0 }], 0, eye)
  fx.update(0)
  const p = fx.positions()[0]
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - eye.x, v.z - eye.z)
  expect(flat(p)).toBeGreaterThan(flat(at) + 40)
  const elevation = Math.atan2(p.y - eye.y, flat(p))
  expect(elevation).toBeLessThan((35 * Math.PI) / 180)
})

test('a meteor given a start point leaves from exactly there (its sky rune)', () => {
  const fx = new AstralFx(new THREE.Scene())
  const from = new THREE.Vector3(-30, 75, -180)
  fx.launch([{ at: new THREE.Vector3(-10, 0, -50), delay: 0 }], 0, new THREE.Vector3(), [from])
  fx.update(0)
  expect(fx.positions()[0].distanceTo(from)).toBeLessThan(1e-6)
})
