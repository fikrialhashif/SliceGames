import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Debris, Shake } from '../../src/world/effects'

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
