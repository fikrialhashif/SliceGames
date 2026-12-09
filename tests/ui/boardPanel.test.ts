import { afterEach, expect, test } from 'vitest'
import { boardHtml } from '../../src/ui/boardPanel'
import type { RunEntry } from '../../src/world/leaderboard'
import { setLang } from '../../src/i18n'

const at = new Date(2026, 11, 9).getTime()
const e = (score: number, over: Partial<RunEntry> = {}): RunEntry => ({ score, at, ratio: 0.42, combo: 12, fav: 'gun', weather: 'rain', name: 'Fikri', ...over })

afterEach(() => setLang('id'))

test('each row: place, name, score, then date, destruction, best combo, favourite spell and weather', () => {
  const h = boardHtml([e(12500), e(800, { at: at + 1, name: '', fav: null, weather: 'clear' })])
  expect(h).toMatch(/1.*Fikri.*12\.500/s)
  expect(h).toContain('9 Des 2026')
  expect(h).toContain('42%')
  expect(h).toMatch(/Combo 12/)
  expect(h).toContain('Bala Ígnea')
  expect(h).toContain('Hujan')
  // No name and no spell: placeholders, not blanks.
  expect(h).toContain('Tanpa nama')
  expect(h).toContain('Cerah')
})

test('empty board, highlighted row and escaped names', () => {
  expect(boardHtml([])).toContain('Belum ada rekor')
  expect(boardHtml([e(10), e(5, { at: 99 })], 99)).toMatch(/class="tt-run me p2"/)
  expect(boardHtml([e(10, { name: '<i>x</i>' })])).toContain('&lt;i&gt;x&lt;/i&gt;')
})

test('English board', () => {
  setLang('en')
  const h = boardHtml([e(12500, { name: '' })])
  expect(h).toContain('12,500')
  expect(h).toContain('9 Dec 2026')
  expect(h).toContain('No name')
  expect(h).toContain('Rain')
  expect(boardHtml([])).toContain('No records yet')
})
