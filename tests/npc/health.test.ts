import { expect, test } from 'vitest'
import { PlayerHealth } from '../../src/npc/health'
import { DIFFICULTIES } from '../../src/npc/roster'

test('damage lowers health, scaled by difficulty, with a short grace after each hit', () => {
  const h = new PlayerHealth(DIFFICULTIES.normal)
  expect(h.hp).toBe(DIFFICULTIES.normal.playerHp)
  expect(h.hurt(10, 0)).toBe(true)
  expect(h.hp).toBe(DIFFICULTIES.normal.playerHp - 10)
  expect(h.hurt(10, 0.1)).toBe(false)
  expect(h.hp).toBe(DIFFICULTIES.normal.playerHp - 10)
  const hard = new PlayerHealth(DIFFICULTIES.hard)
  hard.hurt(10, 0)
  expect(hard.max - hard.hp).toBeCloseTo(10 * DIFFICULTIES.hard.damage)
})

test('health slowly comes back once not hit for a while, never above max', () => {
  const h = new PlayerHealth(DIFFICULTIES.normal)
  h.hurt(40, 0)
  const low = h.hp
  h.update(1, 1)
  expect(h.hp).toBe(low)
  for (let t = 1; t < 60; t += 0.1) h.update(0.1, t)
  expect(h.hp).toBe(h.max)
})

test('falls at zero and stays down', () => {
  const h = new PlayerHealth(DIFFICULTIES.normal)
  for (let i = 0; i < 50 && !h.down; i++) h.hurt(30, i)
  expect(h.down).toBe(true)
  expect(h.hp).toBe(0)
  h.update(10, 100)
  expect(h.hp).toBe(0)
  expect(h.hurt(5, 200)).toBe(false)
})
