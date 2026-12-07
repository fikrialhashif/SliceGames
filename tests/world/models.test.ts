import * as THREE from 'three'
import { afterEach, expect, test } from 'vitest'
import { generateCity } from '../../src/world/city'
import { clearModels, modelGeometry, modelMesh, registerModel, type ModelData } from '../../src/world/models'

// a 0.6 × 1 × 0.4 box, off-centre and below ground, as a scanned model might come
const boxData = (): ModelData => {
  const g = new THREE.BoxGeometry(0.6, 1, 0.4).translate(3, -2, 1)
  return {
    name: 'box',
    size: [0.6, 1, 0.4],
    position: Array.from(g.attributes.position.array),
    normal: Array.from(g.attributes.normal.array),
    uv: Array.from(g.attributes.uv.array),
    index: Array.from(g.index!.array),
  }
}

afterEach(() => clearModels())

test('model geometry stands on the ground, centred', () => {
  const g = modelGeometry(boxData())
  const b = g.boundingBox!
  expect(b.min.y).toBeCloseTo(0)
  expect(b.max.y).toBeCloseTo(1)
  expect((b.min.x + b.max.x) / 2).toBeCloseTo(0)
  expect((b.min.z + b.max.z) / 2).toBeCloseTo(0)
})

test('no model loaded: no mesh (the city falls back to its own props)', () => {
  expect(modelMesh('trash')).toBeNull()
  const city = generateCity(7, new THREE.Scene())
  expect(city.some((o) => ['trash', 'aircon', 'barrier'].includes(o.mesh.userData.prop))).toBe(false)
  expect(city.some((o) => o.mesh.userData.prop === 'hydrant')).toBe(true)
})

test('with the scanned models loaded the streets get trash cans, AC units, barriers and real hydrants, all cuttable', () => {
  for (const n of ['trash', 'aircon', 'hydrant', 'barrier'] as const) registerModel(n, boxData())
  const a = modelMesh('trash')!
  const b = modelMesh('trash')!
  expect(a.geometry).not.toBe(b.geometry) // each its own copy: cut pieces dispose theirs
  const city = generateCity(7, new THREE.Scene())
  for (const p of ['trash', 'aircon', 'barrier', 'hydrant']) {
    const props = city.filter((o) => o.mesh.userData.prop === p)
    expect(props.length).toBeGreaterThan(0)
    expect(props.every((o) => o.cuttable && o.mesh.userData.kind === 'prop')).toBe(true)
  }
})
