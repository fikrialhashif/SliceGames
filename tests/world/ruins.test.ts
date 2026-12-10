import * as THREE from 'three'
import { expect, test } from 'vitest'
import { generateRuins, RUIN_GATES, ruinsLayout } from '../../src/world/ruins'

const SEED = 1337

test('six rune gates around the plaza, one straight ahead for the boss', () => {
  expect(RUIN_GATES).toHaveLength(6)
  for (const g of RUIN_GATES) expect(Math.hypot(g.x, g.z)).toBeGreaterThan(35)
  expect(RUIN_GATES.some((g) => Math.abs(g.x) < 1 && g.z < -35)).toBe(true)
})

test('the layout is the same every time and leaves the spawn and the gate paths clear', () => {
  const a = ruinsLayout(SEED)
  expect(ruinsLayout(SEED)).toEqual(a)
  expect(a.length).toBeGreaterThan(60)
  for (const s of a) {
    expect(Math.hypot(s.x, s.z)).toBeGreaterThan(12)
    // Nothing stands on a path from a gate to the plaza.
    for (const g of RUIN_GATES) {
      const len = Math.hypot(g.x, g.z)
      const along = (s.x * g.x + s.z * g.z) / len
      const off = Math.abs(s.x * g.z - s.z * g.x) / len
      if (along > 10 && along < len + 2) expect(off).toBeGreaterThan(3.2)
    }
  }
  const kinds = new Set(a.map((s) => s.type))
  for (const k of ['pillar', 'arch', 'wall', 'tower', 'obelisk', 'tree', 'rock']) expect(kinds.has(k as never)).toBe(true)
})

test('builds ground first, then cuttable ruins; the gates are scenery, not targets', () => {
  const scene = new THREE.Scene()
  const objs = generateRuins(SEED, scene)
  expect(objs[0].mesh.userData.kind).toBe('ground')
  expect(objs[0].cuttable).toBe(false)
  expect(objs.slice(1).every((o) => o.cuttable)).toBe(true)
  expect(objs.length).toBe(ruinsLayout(SEED).length + 1)
  const kinds = new Set(objs.map((o) => o.mesh.userData.kind))
  expect(kinds.has('building') && kinds.has('tree')).toBe(true)
  expect(scene.getObjectByName('rune-gates')).toBeDefined()
})
