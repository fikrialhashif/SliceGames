import { afterEach, expect, test } from 'vitest'
import { setLang } from '../../src/i18n'
import {
  CHAPTERS,
  chapter,
  chapterUnlocked,
  completeChapter,
  EcoCues,
  emptyStory,
  GUARD_WAVES,
  loadStory,
  saveStory,
  STORY_KEY,
  StoryGoals,
  storySkills,
} from '../../src/world/story'

afterEach(() => setLang('id'))

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

test('four chapters on the four maps in order, then the epilogue on the ruins', () => {
  expect(CHAPTERS.map((c) => c.id)).toEqual([1, 2, 3, 4, 5])
  expect(CHAPTERS.map((c) => c.map)).toEqual(['senja', 'neon', 'pelabuhan', 'reruntuhan', 'reruntuhan'])
  expect(chapter(3).weather).toBe('storm')
  expect(chapter(5).epilogue).toBe(true)
  for (const c of CHAPTERS) {
    expect(c.title.id.length).toBeGreaterThan(3)
    expect(c.title.en.length).toBeGreaterThan(3)
  }
})

test('skills open up chapter by chapter; Lluvia Astral only in chapter 4 (before the boss)', () => {
  expect(storySkills(1)).toEqual(['slice', 'gun'])
  expect(storySkills(2)).toEqual(['slice', 'gun', 'hole'])
  expect(storySkills(3)).toEqual(['slice', 'gun', 'hole', 'lift', 'push'])
  expect(storySkills(4)).toEqual(['slice', 'gun', 'hole', 'lift', 'push', 'grieta'])
  expect(chapter(1).unlocks).toEqual(['hole'])
  expect(chapter(2).unlocks).toEqual(['lift', 'push'])
  expect(chapter(3).unlocks).toEqual(['grieta'])
  expect(chapter(4).unlocks).toEqual(['lluvia'])
  for (const c of [1, 2, 3] as const) expect(chapter(c).lluvia).toBe(false)
})

test('goals: chapter 1 is 40% destroyed', () => {
  const g = new StoryGoals(chapter(1).goal)
  expect(g.update({ ratio: 0.2, combo: 0, guards: null, battle: null }).done).toBe(false)
  const r = g.update({ ratio: 0.41, combo: 0, guards: null, battle: null })
  expect(r.done).toBe(true)
  expect(r.parts).toHaveLength(1)
  expect(r.parts[0]).toMatchObject({ id: 'ratio', progress: 40, goal: 40, unit: '%' })
})

test('goals: chapter 2 needs 50% and a ×10 combo, the best combo is remembered', () => {
  const g = new StoryGoals(chapter(2).goal)
  g.update({ ratio: 0.1, combo: 11, guards: null, battle: null })
  const r = g.update({ ratio: 0.55, combo: 2, guards: null, battle: null })
  expect(r.done).toBe(true)
  expect(r.parts.find((p) => p.id === 'combo')).toMatchObject({ progress: 10, goal: 10 })
  const h = new StoryGoals(chapter(2).goal)
  expect(h.update({ ratio: 0.9, combo: 9, guards: null, battle: null }).done).toBe(false)
})

test('goals: chapter 3 needs 60% and every guard down; chapter 4 needs the battle won', () => {
  const g = new StoryGoals(chapter(3).goal)
  expect(g.update({ ratio: 0.7, combo: 0, guards: { down: 3, total: 6 }, battle: null }).done).toBe(false)
  const r = g.update({ ratio: 0.7, combo: 0, guards: { down: 6, total: 6 }, battle: null })
  expect(r.done).toBe(true)
  expect(r.parts.find((p) => p.id === 'guards')).toMatchObject({ progress: 6, goal: 6 })
  const b = new StoryGoals(chapter(4).goal)
  expect(b.update({ ratio: 0, combo: 0, guards: null, battle: { wave: 3, total: 6, won: false } }).done).toBe(false)
  expect(b.update({ ratio: 0, combo: 0, guards: null, battle: { wave: 6, total: 6, won: true } }).done).toBe(true)
})

test('the guards of chapter 3: one wave of soldiers, wolves and an archer, no boss', () => {
  expect(GUARD_WAVES).toHaveLength(1)
  expect(GUARD_WAVES[0].boss).toBe(false)
  expect(GUARD_WAVES[0].spawns.length).toBeGreaterThanOrEqual(5)
  expect(new Set(GUARD_WAVES[0].spawns)).toEqual(new Set(['soldier', 'wolf', 'archer']))
})

test('Eco speaks each cue at most once, only cues the chapter has', () => {
  const e = new EcoCues(chapter(1))
  const a = e.fire('firstFall')
  expect(a?.id).toMatch(/segel/)
  expect(e.fire('firstFall')).toBeNull()
  expect(e.fire('bossPhase2')).toBeNull()
  const f = new EcoCues(chapter(4))
  expect(f.fire('beforeBoss')).not.toBeNull()
})

test('every line has both languages', () => {
  for (const c of CHAPTERS) {
    for (const l of [...c.opening, ...c.closing, ...Object.values(c.comments)]) {
      expect(l.id.length).toBeGreaterThan(0)
      expect(l.en.length).toBeGreaterThan(0)
    }
  }
})

test('progress: chapter 1 open from the start; each opens after the one before; saved and reloaded', () => {
  const s = mem()
  const p = loadStory(s)
  expect(p).toEqual(emptyStory())
  expect(chapterUnlocked(p, 1)).toBe(true)
  expect(chapterUnlocked(p, 2)).toBe(false)
  completeChapter(p, 1, 3200)
  completeChapter(p, 1, 1000)
  expect(p.scores[1]).toBe(3200)
  expect(chapterUnlocked(p, 2)).toBe(true)
  expect(chapterUnlocked(p, 3)).toBe(false)
  p.ending = 'seal'
  saveStory(s, p)
  const q = loadStory(s)
  expect(q.cleared).toEqual([1])
  expect(q.ending).toBe('seal')
  expect(q.endings).toEqual([])
})

test('progress: junk in storage falls back to a fresh story', () => {
  const s = mem()
  s.setItem(STORY_KEY, '{"cleared":[9,"x",2],"ending":"nope","scores":{"2":"a"}}')
  const p = loadStory(s)
  expect(p.cleared).toEqual([2])
  expect(p.ending).toBeNull()
  expect(p.scores).toEqual({})
  s.setItem(STORY_KEY, 'not json')
  expect(loadStory(s)).toEqual(emptyStory())
})

test('unlock names: skill labels, and Lluvia Astral', async () => {
  const { unlockLabel } = await import('../../src/world/story')
  expect(unlockLabel('hole')).toBe('Vacío Eterno')
  expect(unlockLabel('grieta')).toBe('Grieta Abisal')
  expect(unlockLabel('lluvia')).toBe('Lluvia Astral')
})

test('guardGates: points on a ring around the player that are clear of buildings', async () => {
  const { guardGates } = await import('../../src/world/story')
  const wall = { minX: -50, maxX: 50, minZ: -50, maxZ: -20 }
  const g = guardGates([wall], 30, 16)
  expect(g.length).toBeGreaterThan(4)
  for (const p of g) {
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(30, 0)
    expect(p.z > -20 + 2 || p.x < -52 || p.x > 52).toBe(true)
  }
  const blocked = guardGates([{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }], 30, 8)
  expect(blocked).toHaveLength(8)
})
