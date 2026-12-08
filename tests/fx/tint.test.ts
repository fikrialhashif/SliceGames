import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Tint, tintHex } from '../../src/fx/tint'

const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b

test('no shift and full saturation leaves colours as they were', () => {
  const t = new Tint()
  const c = t.track(new THREE.Color(4, 2.6, 1.2))
  t.set(0, 1)
  expect(c.r).toBeCloseTo(4)
  expect(c.g).toBeCloseTo(2.6)
  expect(c.b).toBeCloseTo(1.2)
})

test('shifting the hue turns amber blue and keeps its brightness, HDR included', () => {
  const t = new Tint()
  const c = t.track(new THREE.Color(4, 2.6, 1.2))
  const before = lum(c.clone())
  t.set(180, 1)
  expect(c.b).toBeGreaterThan(c.r)
  expect(lum(c)).toBeCloseTo(before, 1)
  // Back again: the original, not a drift.
  t.set(0, 1)
  expect(c.r).toBeCloseTo(4)
})

test('low saturation goes nearly white, and materials follow too', () => {
  const t = new Tint()
  const mat = new THREE.MeshBasicMaterial({ color: 0xff8a1f })
  t.trackMaterial(mat)
  t.set(0, 0)
  expect(Math.abs(mat.color.r - mat.color.b)).toBeLessThan(1e-6)
  expect(t.matrix.elements.some((v) => v !== 0)).toBe(true)
})

test('a css swatch can be worked out for any palette', () => {
  expect(tintHex(0xff8a1f, 0, 1)).toBe('#ff8a1f')
  expect(tintHex(0xff8a1f, 180, 1)).not.toBe('#ff8a1f')
})

test('a patched material recolours its whole output in the shader', () => {
  const t = new Tint()
  const m = t.patch(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  const shader = { uniforms: {} as Record<string, unknown>, fragmentShader: 'void main() {\n#include <opaque_fragment>\n}', vertexShader: '' }
  m.onBeforeCompile(shader as never, null as never)
  expect(shader.uniforms.uTint).toBe(t.uniform)
  expect(shader.fragmentShader).toContain('uTint * gl_FragColor.rgb')
  expect(m.customProgramCacheKey()).toContain('tint')
  expect(m.color.getHex()).toBe(0xffffff)
})
