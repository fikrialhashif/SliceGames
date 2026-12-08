import { expect, test } from 'vitest'
import { SKILLS } from '../../src/skills'
import { LESSONS, loadTraining, saveTraining, TrainingBook } from '../../src/world/training'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

test('one lesson per skill plus Lluvia Astral, each with a goal and an instruction', () => {
  expect(LESSONS.map((l) => l.id)).toEqual([...SKILLS.map((s) => s.id), 'astral'])
  for (const l of LESSONS) {
    expect(l.goal).toBeGreaterThan(0)
    expect(l.title.length).toBeGreaterThan(0)
    expect(l.text.length).toBeGreaterThan(20)
  }
})

test('doing a skill counts toward its lesson; reaching the goal passes it once', () => {
  const b = new TrainingBook([])
  const gun = LESSONS.find((l) => l.id === 'gun')!
  for (let i = 1; i < gun.goal; i++) expect(b.feed('gun')).toEqual({ id: 'gun', count: i, passed: false })
  expect(b.feed('gun')).toEqual({ id: 'gun', count: gun.goal, passed: true })
  expect(b.isPassed('gun')).toBe(true)
  // Further shots are fine but do not pass it again.
  expect(b.feed('gun')?.passed).toBe(false)
  expect(b.count('gun')).toBe(gun.goal)
  // Events that are only steps (opening the Vacío, grabbing) do not count; unknown ones are ignored.
  expect(b.feed('hole-open')).toBeNull()
  expect(b.feed('lift-grab')).toBeNull()
  expect(b.count('hole')).toBe(0)
})

test('the Vacío lesson counts blasts; Lluvia Astral counts casts', () => {
  const b = new TrainingBook([])
  b.feed('hole-blast')
  expect(b.count('hole')).toBe(1)
  expect(b.feed('astral')).toEqual({ id: 'astral', count: 1, passed: true })
})

test('passed lessons are saved and come back ticked; all six passed is the whole course', () => {
  const s = mem()
  const b = new TrainingBook(loadTraining(s))
  for (const l of LESSONS) for (let i = 0; i < l.goal; i++) b.feed(l.event)
  expect(b.passedCount).toBe(LESSONS.length)
  expect(b.allPassed).toBe(true)
  expect(b.dirty).toBe(true)
  saveTraining(s, b)
  expect(b.dirty).toBe(false)
  const again = new TrainingBook(loadTraining(s))
  expect(again.allPassed).toBe(true)
  expect(again.count('gun')).toBe(LESSONS.find((l) => l.id === 'gun')!.goal) // shown as full
})

test('bad or missing saves start fresh', () => {
  expect(loadTraining({ getItem: () => 'not json' })).toEqual([])
  expect(loadTraining({ getItem: () => '["gun", 3, "nope"]' })).toEqual(['gun'])
  expect(loadTraining({ getItem: () => { throw new Error('x') } })).toEqual([])
})
