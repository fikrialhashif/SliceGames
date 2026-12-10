import { expect, test } from 'vitest'
import { escapeAction, requestAutostart, takeAutostart } from '../../src/ui/pauseMenu'

test('Esc opens the pause menu, closes it again, and still skips a running calibration', () => {
  expect(escapeAction(false, false)).toBe('pause')
  expect(escapeAction(true, false)).toBe('resume')
  expect(escapeAction(false, true)).toBe('skip-calibration')
  expect(escapeAction(true, true)).toBe('resume')
})

function memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

test('restart asks the next page load to skip the title once', () => {
  const s = memory()
  expect(takeAutostart(s)).toBe(null)
  requestAutostart(s)
  expect(takeAutostart(s)).toEqual({ kind: 'free' })
  expect(takeAutostart(s)).toBe(null)
})

test('"Ulangi tantangan" restarts the same timed challenge', () => {
  const s = memory()
  requestAutostart(s, { kind: 'timed', seconds: 90 })
  expect(takeAutostart(s)).toEqual({ kind: 'timed', seconds: 90 })
  s.setItem('tebas-jari.autostart', 'timed:45')
  expect(takeAutostart(s)).toEqual({ kind: 'free' })
})

test('restarting from the training room goes back to the training room', () => {
  const s = memory()
  requestAutostart(s, { kind: 'training' })
  expect(takeAutostart(s)).toEqual({ kind: 'training' })
})

test('restart flag survives storage that throws', () => {
  const broken = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
    removeItem: () => {
      throw new Error('blocked')
    },
  }
  expect(() => requestAutostart(broken)).not.toThrow()
  expect(takeAutostart(broken)).toBe(null)
})

test('photos are saved with a sortable, dated file name', async () => {
  const { photoFileName } = await import('../../src/ui/photoMode')
  expect(photoFileName(new Date(2026, 11, 7, 9, 5, 3))).toBe('gestura-20261207-090503.png')
})

test('restarting a battle keeps its difficulty; a bad one falls back to free play', () => {
  const s = memory()
  requestAutostart(s, { kind: 'battle', difficulty: 'hard' })
  expect(takeAutostart(s)).toEqual({ kind: 'battle', difficulty: 'hard' })
  s.setItem('tebas-jari.autostart', 'battle:extreme')
  expect(takeAutostart(s)).toEqual({ kind: 'free' })
})

test('a story chapter restarts as the same chapter (and difficulty); junk falls back to free play', () => {
  const s = memory()
  requestAutostart(s, { kind: 'story', chapter: 4, difficulty: 'hard' })
  expect(takeAutostart(s)).toEqual({ kind: 'story', chapter: 4, difficulty: 'hard' })
  requestAutostart(s, { kind: 'story', chapter: 2, difficulty: 'normal' })
  expect(takeAutostart(s)).toEqual({ kind: 'story', chapter: 2, difficulty: 'normal' })
  s.setItem('tebas-jari.autostart', 'story:9:normal')
  expect(takeAutostart(s)).toEqual({ kind: 'free' })
  s.setItem('tebas-jari.autostart', 'story:3:weird')
  expect(takeAutostart(s)).toEqual({ kind: 'story', chapter: 3, difficulty: 'normal' })
})
