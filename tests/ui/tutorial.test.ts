import { expect, test } from 'vitest'
import { loadTutorialDone, saveTutorialDone, Tutorial, TUTORIAL_STEPS } from '../../src/ui/tutorial'

test('the tutorial walks through every skill once, in key order', () => {
  expect(TUTORIAL_STEPS.map((s) => s.skill)).toEqual(['slice', 'gun', 'hole', 'hole', 'lift', 'push', 'grieta'])
  for (const s of TUTORIAL_STEPS) expect(s.text.length).toBeGreaterThan(20)
})

test('each step advances only on its own success; the rest is ignored', () => {
  const t = new Tutorial()
  expect(t.index).toBe(0)
  expect(t.feed('gun')).toBe(false)
  expect(t.feed('slice')).toBe(true)
  expect(t.index).toBe(1)
  t.feed('gun')
  expect(t.feed('hole-blast')).toBe(false)
  t.feed('hole-open')
  t.feed('hole-blast')
  t.feed('lift-grab')
  expect(t.current?.skill).toBe('lift')
  t.feed('lift-throw')
  expect(t.done).toBe(false)
  t.feed('push')
  expect(t.done).toBe(false)
  expect(t.current?.skill).toBe('grieta')
  t.feed('grieta')
  expect(t.done).toBe(true)
  expect(t.current).toBeNull()
  expect(t.feed('slice')).toBe(false)
})

test('skipping ends it at once', () => {
  const t = new Tutorial()
  t.skip()
  expect(t.done).toBe(true)
})

test('finishing is remembered, so it only runs on the first game', () => {
  const m = new Map<string, string>()
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  expect(loadTutorialDone(s)).toBe(false)
  saveTutorialDone(s, true)
  expect(loadTutorialDone(s)).toBe(true)
  saveTutorialDone(s, false)
  expect(loadTutorialDone(s)).toBe(false)
  const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
  expect(loadTutorialDone(broken)).toBe(false)
  expect(() => saveTutorialDone(broken, true)).not.toThrow()
})

test('tutorial steps are titled with the spell names', () => {
  expect(TUTORIAL_STEPS.map((s) => s.title)).toEqual(['Corte Arcano', 'Bala Ígnea', 'Vacío Eterno', 'Ledakkan', 'Alzar Lumen', 'Golpe Ventis', 'Grieta Abisal'])
})
