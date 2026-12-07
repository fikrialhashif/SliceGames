import * as THREE from 'three'
import { expect, test } from 'vitest'
import { GunFx } from '../../src/combat/gunFx'

const cam = () => {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}
const run = (fx: GunFx, s: number, step = 1 / 60) => {
  for (let t = 0; t < s; t += step) fx.update(step, cam())
}
const WALL = new THREE.Vector3(0, 3, -20)
const N = new THREE.Vector3(0, 0, 1)

test('charge orb sits on the fingertip while the pistol is up, and pulses', () => {
  const fx = new GunFx(new THREE.Scene())
  const tip = new THREE.Vector3(0.1, 1.5, -0.4)
  fx.setCharge(tip)
  fx.update(0.016, cam())
  expect(fx.chargeVisible).toBe(true)
  expect(fx.chargePosition().distanceTo(tip)).toBeLessThan(1e-6)
  const s0 = fx.chargeScale()
  fx.update(0.13, cam())
  expect(fx.chargeScale()).not.toBeCloseTo(s0, 4)
  fx.setCharge(null)
  fx.update(0.016, cam())
  expect(fx.chargeVisible).toBe(false)
})

test('muzzle: a ring and a burst of sparks thrown forward', () => {
  const fx = new GunFx(new THREE.Scene())
  const at = new THREE.Vector3(0, 1.5, -0.4)
  fx.muzzle(at, new THREE.Vector3(0, 0, -1), cam())
  expect(fx.rings).toBe(1)
  expect(fx.sparks).toBeGreaterThanOrEqual(10)
  fx.update(0.05, cam())
  const fwd = fx.sparkPositions().filter((p) => p.z < at.z - 0.05).length
  expect(fwd / fx.sparks).toBeGreaterThan(0.7)
})

test('impact: sparks, a fireball turning to smoke, a shock ring and a scorch mark; bigger when it breaks', () => {
  const small = new GunFx(new THREE.Scene())
  small.impact(WALL, N, false, true)
  const big = new GunFx(new THREE.Scene())
  big.impact(WALL, N, true, true)
  expect(small.sparks).toBeGreaterThanOrEqual(20)
  expect(small.puffs).toBeGreaterThanOrEqual(4)
  expect(small.rings).toBe(1)
  expect(small.decals).toBe(1)
  expect(big.sparks).toBeGreaterThanOrEqual(2 * small.sparks)
  expect(big.puffs).toBeGreaterThan(small.puffs)
})

test('sparks fall, bounce on the ground and burn out', () => {
  const fx = new GunFx(new THREE.Scene())
  fx.impact(WALL, N, true, false)
  run(fx, 1.5)
  for (const p of fx.sparkPositions()) expect(p.y).toBeGreaterThanOrEqual(0)
  run(fx, 2)
  expect(fx.sparks).toBe(0)
})

test('fire and smoke rise, then clear', () => {
  const fx = new GunFx(new THREE.Scene())
  fx.impact(WALL, N, false, false)
  run(fx, 1)
  const ys = fx.puffPositions().map((p) => p.y)
  expect(ys.reduce((a, b) => a + b, 0) / ys.length).toBeGreaterThan(WALL.y)
  run(fx, 5)
  expect(fx.puffs).toBe(0)
  expect(fx.rings).toBe(0)
})

test('the scorch mark lies on the surface, glows then cools, and fades after a while', () => {
  const fx = new GunFx(new THREE.Scene())
  fx.impact(WALL, N, false, true)
  const d = fx.decalMeshes()[0]
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(d.quaternion)
  expect(facing.dot(N)).toBeCloseTo(1, 4)
  const off = d.position.clone().sub(WALL).dot(N)
  expect(off).toBeGreaterThan(0.005)
  expect(off).toBeLessThan(0.06)
  const hot = (d.material as THREE.MeshBasicMaterial).color.r
  run(fx, 2)
  expect((d.material as THREE.MeshBasicMaterial).color.r).toBeLessThan(hot / 4)
  run(fx, 3)
  expect(fx.decals).toBe(1)
  run(fx, 8)
  expect(fx.decals).toBe(0)
})

test('effects are pooled: lots of shots stay bounded', () => {
  const fx = new GunFx(new THREE.Scene())
  for (let i = 0; i < 60; i++) fx.impact(WALL, N, true, true)
  expect(fx.decals).toBeLessThanOrEqual(24)
  expect(fx.sparks).toBeLessThanOrEqual(600)
  expect(fx.rings).toBeLessThanOrEqual(8)
})

test('warm-up shows every effect for shader compiling, then clears it', () => {
  const fx = new GunFx(new THREE.Scene())
  fx.warmUp(true)
  expect(fx.chargeVisible && fx.sparks > 0 && fx.puffs > 0 && fx.rings > 0 && fx.decals > 0).toBe(true)
  fx.warmUp(false)
  expect(fx.chargeVisible || fx.sparks > 0 || fx.puffs > 0 || fx.rings > 0 || fx.decals > 0).toBe(false)
})
