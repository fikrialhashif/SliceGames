import { expect, test } from 'vitest'
import { Recoil } from '../../src/combat/recoil'

test('a shot kicks the view up and punches the FOV, then settles smoothly', () => {
  const r = new Recoil()
  expect(r.update(0.016)).toEqual({ pitch: 0, fov: 0 })
  r.kick(1)
  const peak = [0, 1, 2, 3, 4, 5].map(() => r.update(1 / 60))
  expect(Math.max(...peak.map((p) => p.pitch))).toBeGreaterThan(0.02)
  expect(Math.max(...peak.map((p) => p.pitch))).toBeLessThan(0.08)
  expect(Math.max(...peak.map((p) => p.fov))).toBeGreaterThan(1)
  for (let i = 0; i < 60; i++) r.update(1 / 60)
  const rest = r.update(1 / 60)
  expect(Math.abs(rest.pitch)).toBeLessThan(0.002)
  expect(Math.abs(rest.fov)).toBeLessThan(0.05)
})

test('rapid kicks stack but stay capped', () => {
  const r = new Recoil()
  for (let i = 0; i < 20; i++) {
    r.kick(1)
    r.update(1 / 60)
  }
  expect(r.update(1 / 60).pitch).toBeLessThan(0.15)
})

test('stays stable at a low frame rate (big time steps)', () => {
  const r = new Recoil()
  r.kick(1)
  let worst = 0
  for (let i = 0; i < 40; i++) worst = Math.max(worst, Math.abs(r.update(0.1).pitch))
  expect(worst).toBeLessThan(0.08)
  expect(Math.abs(r.update(0.1).pitch)).toBeLessThan(0.002)
})
