import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Debris, Dust, GlassShards, effectDensity, isGlassy } from '../../src/world/effects'

test('only buildings and apartments shed glass', () => {
  expect(isGlassy('building')).toBe(true)
  expect(isGlassy('apartment')).toBe(true)
  expect(isGlassy('tree')).toBe(false)
  expect(isGlassy('car')).toBe(false)
})

test('glass shards burst out, fall, glint, never sink below ground, then are gone', () => {
  const g = new GlassShards(new THREE.Scene(), 100)
  g.spawn(new THREE.Vector3(0, 10, 0), 20, 6)
  expect(g.count()).toBe(20)
  const glints = new Set<number>()
  for (let i = 0; i < 60; i++) {
    g.update(1 / 60)
    for (const y of g.heights()) expect(y).toBeGreaterThanOrEqual(0)
    for (const b of g.brightness()) glints.add(Math.round(b * 10))
  }
  // The light catches tumbling flakes now and then: dull and bright ones.
  expect(glints.size).toBeGreaterThan(4)
  expect(Math.max(...glints)).toBeGreaterThanOrEqual(12)
  for (let i = 0; i < 60 * 4; i++) g.update(1 / 60)
  expect(g.count()).toBe(0)
})

test('glass total is capped', () => {
  const g = new GlassShards(new THREE.Scene(), 30)
  for (let i = 0; i < 5; i++) g.spawn(new THREE.Vector3(), 20, 4)
  expect(g.count()).toBeLessThanOrEqual(30)
})

test('dust is thicker and settles slower than before: still there after 2.3 s', () => {
  const d = new Dust(new THREE.Scene(), 50)
  d.spawn(new THREE.Vector3(), 6, 3)
  for (let i = 0; i < 60 * 2.3; i++) d.update(1 / 60)
  expect(d.count()).toBe(6)
})

test('lower graphics thin out every particle effect', () => {
  expect(effectDensity({ pixelRatio: 2, bloom: true, shadows: true })).toBe(1)
  expect(effectDensity({ pixelRatio: 2, bloom: false, shadows: false })).toBeCloseTo(0.6)
  expect(effectDensity({ pixelRatio: 1, bloom: false, shadows: false })).toBeCloseTo(0.4)
  const scene = new THREE.Scene()
  const d = new Debris(scene)
  const u = new Dust(scene)
  const g = new GlassShards(scene)
  for (const fx of [d, u, g]) fx.density = 0.5
  d.spawn(new THREE.Vector3(), new THREE.Color(), 10)
  u.spawn(new THREE.Vector3(), 10, 2)
  g.spawn(new THREE.Vector3(0, 5, 0), 10, 3)
  expect([d.count(), u.count(), g.count()]).toEqual([5, 5, 5])
  // Never thinned to nothing.
  g.density = 0.1
  g.spawn(new THREE.Vector3(0, 5, 0), 2, 3)
  expect(g.count()).toBe(6)
})

test('glass bursts out of the face it is given, toward the viewer', () => {
  const g = new GlassShards(new THREE.Scene(), 100)
  const toward = new THREE.Vector3(0, 0, 1)
  g.spawn(new THREE.Vector3(0, 10, 0), 40, 6, toward)
  g.update(0.2)
  const zs = g.positions().map((p) => p.z)
  expect(zs.reduce((a, b) => a + b, 0) / zs.length).toBeGreaterThan(0.8)
  expect(zs.filter((z) => z > 0).length).toBeGreaterThan(34)
})
