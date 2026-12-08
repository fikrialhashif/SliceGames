import * as THREE from 'three'
import { expect, test } from 'vitest'
import { BOLT_S, LightningFx } from '../../src/fx/lightningFx'

test('a bolt joins the sky to its target, flashes, and is gone shortly after', () => {
  const scene = new THREE.Scene()
  const fx = new LightningFx(scene)
  const to = new THREE.Vector3(10, 30, -60)
  fx.strike(to, () => 0.5)
  expect(fx.active).toBe(true)
  const box = new THREE.Box3().setFromObject(scene)
  expect(box.max.y).toBeGreaterThan(100)
  expect(box.min.y).toBeLessThanOrEqual(to.y + 0.5)
  expect(fx.flash).toBeGreaterThan(0.5)
  fx.update(BOLT_S * 0.5)
  expect(fx.flash).toBeGreaterThan(0)
  fx.update(BOLT_S)
  fx.update(1.5)
  expect(fx.active).toBe(false)
  expect(fx.flash).toBe(0)
  expect(scene.children.filter((c) => c.visible)).toHaveLength(0)
})

test('a far flash without a strike only lights the sky', () => {
  const fx = new LightningFx(new THREE.Scene())
  fx.sheet()
  expect(fx.flash).toBeGreaterThan(0.2)
  expect(fx.active).toBe(false)
})
