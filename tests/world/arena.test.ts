import * as THREE from 'three'
import { expect, test } from 'vitest'
import { ARENA_SIZE, arenaLayout, arenaTarget, buildArena, REFILL_S, Refill } from '../../src/world/arena'

test('layout: blocks, dummies and pillars in rings, clear of the spawn point and inside the plaza', () => {
  const slots = arenaLayout()
  const kinds = new Set(slots.map((s) => s.type))
  expect(kinds).toEqual(new Set(['block', 'dummy', 'pillar']))
  for (const s of slots) {
    const r = Math.hypot(s.x, s.z)
    expect(r).toBeGreaterThan(9)
    expect(r).toBeLessThan(ARENA_SIZE / 2 - 5)
  }
  // Deterministic.
  expect(arenaLayout()).toEqual(slots)
})

test('targets are cuttable, stand on the ground and carry a kind the game knows', () => {
  for (const slot of arenaLayout()) {
    const o = arenaTarget(slot)
    expect(o.cuttable).toBe(true)
    expect(o.dynamic).toBe(false)
    const box = new THREE.Box3().setFromObject(o.mesh)
    expect(box.min.y).toBeCloseTo(0, 3)
    expect(o.mesh.position.x).toBeCloseTo(slot.x)
    expect(['prop', 'building']).toContain(o.mesh.userData.kind)
    expect(o.mesh.userData.arena).toBe(slot.type)
  }
  // Light targets (blocks, dummies) are small enough for the landing stomp; pillars are not.
  const size = (t: 'block' | 'dummy' | 'pillar') => {
    const slot = arenaLayout().find((s) => s.type === t)!
    return new THREE.Box3().setFromObject(arenaTarget(slot).mesh).getSize(new THREE.Vector3())
  }
  expect(Math.max(size('block').x, size('block').y)).toBeLessThanOrEqual(7)
  expect(size('dummy').y).toBeLessThanOrEqual(7)
  expect(size('pillar').y).toBeGreaterThan(7)
})

test('buildArena: plaza ground first (not cuttable, with painted lines), then every target', () => {
  const scene = new THREE.Scene()
  const objs = buildArena(scene)
  expect(objs[0].mesh.userData.kind).toBe('ground')
  expect(objs[0].cuttable).toBe(false)
  expect(Array.isArray(objs[0].mesh.material) && objs[0].mesh.material.length).toBe(2)
  expect(objs.length).toBe(arenaLayout().length + 1)
  for (const o of objs) expect(o.mesh.parent).toBe(scene)
})

test('a knocked-down target comes back after a pause', () => {
  const r = new Refill(3)
  expect(r.update(0, [true, true, true])).toEqual([])
  expect(r.update(1, [true, false, true])).toEqual([])
  expect(r.update(1 + REFILL_S - 0.1, [true, false, true])).toEqual([])
  expect(r.update(1 + REFILL_S, [true, false, true])).toEqual([1])
  // Once refilled the slot waits for its next fall.
  expect(r.update(1 + REFILL_S + 5, [true, true, true])).toEqual([])
  expect(r.update(20, [false, false, true])).toEqual([])
  expect(r.update(20 + REFILL_S, [false, false, true])).toEqual([0, 1])
})
