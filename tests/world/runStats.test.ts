import { expect, test } from 'vitest'
import { favoriteSkill, formatDuration, RESULTS_AT, RunStats } from '../../src/world/runStats'

test('results open on their own once 90% of the city is gone', () => {
  expect(RESULTS_AT).toBe(0.9)
})

test('play time adds up only while the game runs', () => {
  const s = new RunStats()
  for (let i = 0; i < 120; i++) s.tick(1 / 60)
  expect(s.playS).toBeCloseTo(2, 5)
})

test('each cast is counted per spell; Mantra Ganda counted on its own', () => {
  const s = new RunStats()
  s.cast('gun')
  s.cast('gun')
  s.cast('slice')
  s.cast('combo')
  expect(s.casts).toEqual({ slice: 1, gun: 2, hole: 0, lift: 0, push: 0, grieta: 0 })
  expect(s.mantraGanda).toBe(1)
  expect(favoriteSkill(s.casts)).toBe('gun')
})

test('no cast yet: no favourite; a tie goes to the skill listed first', () => {
  expect(favoriteSkill({ slice: 0, gun: 0, hole: 0, lift: 0, push: 0, grieta: 0 })).toBeNull()
  expect(favoriteSkill({ slice: 0, gun: 2, hole: 2, lift: 0, push: 0, grieta: 0 })).toBe('gun')
})

test('things knocked down are sorted into buildings, trees and the rest; best combo kept', () => {
  const s = new RunStats()
  s.hit('building', 1)
  s.hit('building', 2)
  s.hit('tree', 7)
  s.hit('car', 3)
  s.hit('prop', 1)
  // Points for something already loose (swallowed by Vacío Eterno): combo only.
  s.hit(null, 9)
  expect(s.knocked).toEqual({ building: 2, tree: 1, other: 2 })
  expect(s.bestCombo).toBe(9)
})

test('durations read as m:ss, or h:mm:ss past an hour', () => {
  expect(formatDuration(0)).toBe('0:00')
  expect(formatDuration(65.7)).toBe('1:05')
  expect(formatDuration(3725)).toBe('1:02:05')
})

test('offerings are counted apart from the five spells', () => {
  const s = new RunStats()
  s.cast('offering')
  s.cast('offering')
  expect(s.offerings).toBe(2)
  expect(s.casts).toEqual({ slice: 0, gun: 0, hole: 0, lift: 0, push: 0, grieta: 0 })
})

test('apartments count as buildings', () => {
  const s = new RunStats()
  s.hit('apartment', 1)
  expect(s.knocked.building).toBe(1)
})

test('Lluvia Astral casts are counted', () => {
  const s = new RunStats()
  s.cast('astral')
  s.cast('astral')
  expect(s.astral).toBe(2)
})
