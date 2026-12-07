import * as THREE from 'three'
import { expect, test } from 'vitest'
import { cloneMaterial, textureSet, TILE_METRES, triplanar, triplanarOf } from '../../src/render/pbr'

const compile = (m: THREE.Material) => {
  const shader = {
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
    uniforms: {} as Record<string, THREE.IUniform>,
  }
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
  return shader
}

test('texture sets: colour in sRGB, normal and AO/rough/metal maps linear, one copy each', () => {
  const s = textureSet('office')
  expect(s.diff.colorSpace).toBe(THREE.SRGBColorSpace)
  expect(s.nor.colorSpace).not.toBe(THREE.SRGBColorSpace)
  expect(textureSet('office')).toBe(s)
  for (const k of Object.keys(TILE_METRES)) expect(TILE_METRES[k as keyof typeof TILE_METRES]).toBeGreaterThan(0.5)
})

test('triplanar patch replaces the map, roughness, metalness and normal chunks of the real shader', () => {
  const m = triplanar(new THREE.MeshStandardMaterial(), 'road')
  const sh = compile(m)
  for (const chunk of ['map_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps']) {
    expect(sh.fragmentShader).not.toContain(`#include <${chunk}>`)
  }
  expect(sh.fragmentShader).toContain('tpSample(tpDiff)')
  expect(sh.vertexShader).toContain('vTpPos = position')
  expect(sh.uniforms.tpScale.value).toBeCloseTo(1 / TILE_METRES.road)
  expect(sh.uniforms.tpDiff.value).toBe(textureSet('road').diff)
  expect(sh.fragmentShader).not.toContain('#define TP_LAYOUT')
  expect(triplanarOf(m)).toEqual({ set: 'road', layout: false })
})

test('facade layout mode needs a window map; programs are keyed by mode', () => {
  const withMap = triplanar(new THREE.MeshStandardMaterial({ map: new THREE.Texture() }), 'office', { layout: true })
  const noMap = triplanar(new THREE.MeshStandardMaterial(), 'office', { layout: true })
  expect(compile(withMap).fragmentShader).toContain('#define TP_LAYOUT')
  expect(compile(noMap).fragmentShader).not.toContain('#define TP_LAYOUT')
  expect(withMap.customProgramCacheKey()).not.toBe(noMap.customProgramCacheKey())
})

test('cloning keeps the photo texture (plain Material.clone would drop it)', () => {
  const m = triplanar(new THREE.MeshStandardMaterial({ color: 0x808080 }), 'apartment', { metres: 4 })
  const c = cloneMaterial(m)
  expect(c).not.toBe(m)
  expect(triplanarOf(c)).toEqual({ set: 'apartment', layout: false })
  expect(compile(c).uniforms.tpScale.value).toBeCloseTo(0.25)
  expect(triplanarOf(m.clone())).toBeNull()
})
