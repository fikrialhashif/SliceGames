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
  expect(takeAutostart(s)).toBe(false)
  requestAutostart(s)
  expect(takeAutostart(s)).toBe(true)
  expect(takeAutostart(s)).toBe(false)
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
  expect(takeAutostart(broken)).toBe(false)
})

test('photos are saved with a sortable, dated file name', async () => {
  const { photoFileName } = await import('../../src/ui/photoMode')
  expect(photoFileName(new Date(2026, 11, 7, 9, 5, 3))).toBe('gestura-20261207-090503.png')
})
