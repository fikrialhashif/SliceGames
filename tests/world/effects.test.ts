import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Debris, Dust, ImpactWatcher, Shake } from '../../src/world/effects'

test('debris spawns pieces that fly, fall and vanish after their lifetime', () => {
  const scene = new THREE.Scene()
  const d = new Debris(scene, 100)
  d.spawn(new THREE.Vector3(0, 10, 0), new THREE.Color(0xff0000), 12)
  expect(d.count()).toBe(12)
  d.update(0.5)
  expect(d.count()).toBe(12)
  d.update(1.5)
  expect(d.count()).toBe(0)
})

test('debris never goes below the ground', () => {
  const d = new Debris(new THREE.Scene(), 100)
  d.spawn(new THREE.Vector3(0, 0.5, 0), new THREE.Color(), 20)
  for (let i = 0; i < 30; i++) {
    d.update(1 / 30)
    for (const y of d.heights()) expect(y).toBeGreaterThanOrEqual(0)
  }
})

test('debris total is capped', () => {
  const d = new Debris(new THREE.Scene(), 30)
  for (let i = 0; i < 5; i++) d.spawn(new THREE.Vector3(), new THREE.Color(), 12)
  expect(d.count()).toBeLessThanOrEqual(30)
})

test('shake gives an offset that decays to zero', () => {
  const s = new Shake()
  expect(s.offset(0).length()).toBe(0)
  s.kick(1)
  expect(s.offset(1 / 60).length()).toBeGreaterThan(0)
  for (let i = 0; i < 60; i++) s.offset(1 / 60)
  expect(s.offset(1 / 60).length()).toBeLessThan(1e-3)
})

test('shake strength is capped', () => {
  const s = new Shake()
  for (let i = 0; i < 20; i++) s.kick(1)
  expect(s.offset(1 / 60).length()).toBeLessThanOrEqual(0.3)
})

test('dust puffs grow, drift up and vanish', () => {
  const d = new Dust(new THREE.Scene(), 50)
  d.spawn(new THREE.Vector3(0, 0, 0), 6, 2)
  expect(d.count()).toBe(6)
  const s0 = Math.max(...d.sizes())
  d.update(0.4)
  expect(Math.max(...d.sizes())).toBeGreaterThan(s0)
  for (let i = 0; i < 40; i++) d.update(0.1)
  expect(d.count()).toBe(0)
})

test('bigger impacts make bigger dust', () => {
  const small = new Dust(new THREE.Scene(), 50)
  const big = new Dust(new THREE.Scene(), 50)
  small.spawn(new THREE.Vector3(), 4, 1)
  big.spawn(new THREE.Vector3(), 4, 6)
  small.update(0.3)
  big.update(0.3)
  expect(Math.max(...big.sizes())).toBeGreaterThan(Math.max(...small.sizes()))
})

test('dust total is capped', () => {
  const d = new Dust(new THREE.Scene(), 10)
  for (let i = 0; i < 5; i++) d.spawn(new THREE.Vector3(), 6, 1)
  expect(d.count()).toBeLessThanOrEqual(10)
})

test('a fast fall that suddenly stops is an impact; steady motion is not', () => {
  const w = new ImpactWatcher<string>()
  expect(w.update('a', -1, 0)).toBeNull()
  expect(w.update('a', -6, 0.1)).toBeNull()
  expect(w.update('a', -0.5, 0.12)).toBeCloseTo(6)
  expect(w.update('b', -6, 0)).toBeNull()
  expect(w.update('b', -6.2, 0.02)).toBeNull()
  expect(w.update('c', -1, 0)).toBeNull()
  expect(w.update('c', 0, 0.02)).toBeNull()
})

test('one piece does not report impacts back to back', () => {
  const w = new ImpactWatcher<string>()
  w.update('a', -6, 0)
  expect(w.update('a', 0, 0.02)).not.toBeNull()
  w.update('a', -5, 0.05)
  expect(w.update('a', 0, 0.07)).toBeNull()
  w.update('a', -5, 0.6)
  expect(w.update('a', 0, 0.62)).not.toBeNull()
})

test('debris has per-instance colours from the start (no shader variant switch at the first cut)', () => {
  const d = new Debris(new THREE.Scene(), 10)
  expect(d['mesh'].instanceColor).not.toBeNull()
})

test('a rumble keeps the shake going at a floor while it is held', () => {
  const s = new Shake()
  let max = 0
  for (let i = 0; i < 120; i++) {
    s.rumble(0.5)
    max = Math.max(max, s.offset(1 / 60).length())
  }
  expect(max).toBeGreaterThan(0.01)
  // Let go: it dies out.
  for (let i = 0; i < 240; i++) s.offset(1 / 60)
  expect(s.offset(1 / 60).length()).toBe(0)
})
