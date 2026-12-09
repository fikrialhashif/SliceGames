import { afterEach, expect, test } from 'vitest'
import { boardKey, BOARD_SIZE, cleanName, formatDay, Leaderboard, loadName, saveName, type RunEntry } from '../../src/world/leaderboard'
import { setLang } from '../../src/i18n'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}
const run = (score: number, at: number, over: Partial<RunEntry> = {}): RunEntry => ({ score, at, ratio: 0.3, combo: 7, fav: 'gun', weather: 'rain', name: '', ...over })

afterEach(() => setLang('id'))

test('one board per map and per mode: free play and each challenge length', () => {
  expect(boardKey('senja', 'free')).toBe('senja.free')
  expect(boardKey('neon', 90)).toBe('neon.90')
})

test('keeps the five best runs, highest first; a run outside the top five is not kept', () => {
  const s = mem()
  const b = new Leaderboard(s)
  const ranks = [500, 900, 300, 700, 100].map((sc, i) => b.record('senja.free', run(sc, i + 1)))
  expect(ranks).toEqual([1, 1, 3, 2, 5])
  expect(b.list('senja.free').map((e) => e.score)).toEqual([900, 700, 500, 300, 100])
  expect(BOARD_SIZE).toBe(5)
  expect(b.record('senja.free', run(50, 9))).toBeNull()
  expect(b.record('senja.free', run(800, 10))).toBe(2)
  expect(b.list('senja.free').map((e) => e.score)).toEqual([900, 800, 700, 500, 300])
  // Boards are separate, and survive a reload.
  expect(new Leaderboard(s).list('senja.free')).toHaveLength(5)
  expect(new Leaderboard(s).list('senja.60')).toEqual([])
})

test('the same game recorded again updates its own row instead of adding one', () => {
  const b = new Leaderboard(mem())
  expect(b.record('neon.free', run(400, 77, { name: 'Fikri' }))).toBe(1)
  b.record('neon.free', run(200, 5))
  expect(b.record('neon.free', run(1200, 77))).toBe(1)
  const rows = b.list('neon.free')
  expect(rows.map((e) => e.score)).toEqual([1200, 200])
  expect(rows[0].name).toBe('Fikri') // the name typed earlier stays
  // A lower score for the same game does not lower the row.
  b.record('neon.free', run(100, 77))
  expect(b.list('neon.free')[0].score).toBe(1200)
})

test('ties: the earlier run ranks higher; zero scores are not recorded', () => {
  const b = new Leaderboard(mem())
  b.record('senja.free', run(500, 1))
  expect(b.record('senja.free', run(500, 2))).toBe(2)
  expect(b.record('senja.free', run(0, 3))).toBeNull()
})

test('a name can be set on a recorded row, cleaned to 12 characters', () => {
  const s = mem()
  const b = new Leaderboard(s)
  b.record('senja.90', run(900, 42))
  b.setName('senja.90', 42, '  Fikri Al Hashif  ')
  expect(new Leaderboard(s).list('senja.90')[0].name).toBe('Fikri Al Has')
  expect(cleanName('<b>x</b>\n')).toBe('<b>x</b>')
  saveName(s, 'Fikri')
  expect(loadName(s)).toBe('Fikri')
})

test('broken or missing storage starts empty and never throws', () => {
  const bad = { getItem: () => '{"senja.free":[{"score":"x"},{"score":10,"at":1}]}', setItem: () => { throw new Error('full') } }
  const b = new Leaderboard(bad)
  expect(b.list('senja.free').map((e) => e.score)).toEqual([10])
  expect(() => b.record('senja.free', run(20, 2))).not.toThrow()
  expect(new Leaderboard({ getItem: () => { throw new Error('x') }, setItem: () => {} }).list('senja.free')).toEqual([])
  expect(loadName({ getItem: () => null })).toBe('')
})

test('dates are written in the game language', () => {
  const at = new Date(2026, 11, 9).getTime()
  expect(formatDay(at)).toBe('9 Des 2026')
  setLang('en')
  expect(formatDay(at)).toBe('9 Dec 2026')
})
