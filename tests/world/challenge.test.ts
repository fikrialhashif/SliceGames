import { expect, test } from 'vitest'
import { DEFAULT_FEATURES } from '../../src/settings'
import { TRAINING, CHALLENGE_DURATIONS, ChallengeClock, COUNTDOWN_S, FREE_PLAY, formatTimer, loadChallengeBest, runFeatures, saveChallengeBest } from '../../src/world/challenge'

function run(c: ChallengeClock, secs: number) {
  const said: string[] = []
  let ended = 0
  for (let i = 0; i < Math.round(secs * 60); i++) {
    const e = c.update(1 / 60)
    if (e.say) said.push(e.say)
    if (e.ended) ended++
  }
  return { said, ended }
}

test('the player picks 60, 90 or 120 seconds', () => {
  expect(CHALLENGE_DURATIONS).toEqual([60, 90, 120])
})

test('3-2-1, then "Mulai!": skills only count once it has started', () => {
  const c = new ChallengeClock(60)
  expect(COUNTDOWN_S).toBe(3)
  expect(c.live).toBe(false)
  const a = run(c, 2.9)
  expect(a.said).toEqual(['3', '2', '1'])
  expect(c.live).toBe(false)
  expect(c.remaining).toBe(60)
  const b = run(c, 0.2)
  expect(b.said).toEqual(['Mulai!'])
  expect(c.live).toBe(true)
})

test('the clock runs down, warns in the last 10 s, and ends exactly once', () => {
  const c = new ChallengeClock(60)
  run(c, COUNTDOWN_S)
  run(c, 49.5)
  expect(c.warning).toBe(false)
  run(c, 1)
  expect(c.warning).toBe(true)
  const end = run(c, 12)
  expect(end.ended).toBe(1)
  expect(c.remaining).toBe(0)
  expect(c.live).toBe(false)
  expect(c.over).toBe(true)
})

test('the timer reads m:ss, rounding up so it shows 0:00 only at the end', () => {
  expect(formatTimer(90)).toBe('1:30')
  expect(formatTimer(59.2)).toBe('1:00')
  expect(formatTimer(9.01)).toBe('0:10')
  expect(formatTimer(0)).toBe('0:00')
})

test('best scores are kept per map and per duration', () => {
  const mem = new Map<string, string>()
  const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
  expect(loadChallengeBest(st, 'senja', 90)).toBe(0)
  saveChallengeBest(st, 'senja', 90, 1200)
  expect(loadChallengeBest(st, 'senja', 90)).toBe(1200)
  expect(loadChallengeBest(st, 'senja', 60)).toBe(0)
  expect(loadChallengeBest(st, 'neon', 90)).toBe(0)
  const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
  expect(loadChallengeBest(broken, 'senja', 90)).toBe(0)
  expect(() => saveChallengeBest(broken, 'senja', 90, 5)).not.toThrow()
})

test('a challenge runs without tutorial, photo mode and cinematic, leaving the saved choice alone', () => {
  const saved = { ...DEFAULT_FEATURES }
  const f = runFeatures(saved, { kind: 'timed', seconds: 60 })
  expect(f.tutorial || f.photoMode || f.cinematic).toBe(false)
  expect(f.music).toBe(true)
  expect(f.spellText).toBe(true)
  expect(saved.tutorial && saved.photoMode && saved.cinematic).toBe(true)
  expect(runFeatures(saved, FREE_PLAY)).toBe(saved)
})

test('the training room also runs without tutorial, photo mode and cinematic', () => {
  const f = runFeatures({ ...DEFAULT_FEATURES }, TRAINING)
  expect(TRAINING).toEqual({ kind: 'training' })
  expect(f.tutorial || f.photoMode || f.cinematic).toBe(false)
})
