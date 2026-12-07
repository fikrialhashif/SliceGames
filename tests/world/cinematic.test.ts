import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Cinematic, CINE_COOLDOWN_S, CINE_S } from '../../src/world/cinematic'

const EYE = new THREE.Vector3(0, 1.7, 0)
const FOCUS = new THREE.Vector3(0, 10, -40)

test('idle: normal speed, camera where the player is', () => {
  const c = new Cinematic()
  const s = c.update(0)
  expect(s.timeScale).toBe(1)
  expect(s.offset.length()).toBe(0)
})

test('a big collapse slows time and swings the camera aside and back, then hands control back', () => {
  const c = new Cinematic()
  expect(c.trigger(FOCUS, EYE, 10)).toBe(true)
  const mid = c.update(10 + CINE_S / 2)
  expect(mid.timeScale).toBeLessThan(0.4)
  expect(mid.offset.length()).toBeGreaterThan(2)
  // Pulled up and back from the collapse, never in front of the player toward it.
  expect(mid.offset.y).toBeGreaterThan(0)
  expect(mid.offset.z).toBeGreaterThan(0)
  const end = c.update(10 + CINE_S + 0.01)
  expect(end.timeScale).toBe(1)
  expect(end.offset.length()).toBe(0)
  expect(c.active).toBe(false)
})

test('it eases in and out (no jump on the first or last frame)', () => {
  const c = new Cinematic()
  c.trigger(FOCUS, EYE, 0)
  expect(c.update(0.01).offset.length()).toBeLessThan(0.3)
  expect(c.update(CINE_S - 0.01).offset.length()).toBeLessThan(0.3)
})

test('not again while playing, nor right after (cooldown)', () => {
  const c = new Cinematic()
  c.trigger(FOCUS, EYE, 0)
  expect(c.trigger(FOCUS, EYE, 0.5)).toBe(false)
  expect(c.trigger(FOCUS, EYE, CINE_S + 1)).toBe(false)
  expect(c.trigger(FOCUS, EYE, CINE_S + CINE_COOLDOWN_S + 0.1)).toBe(true)
})
