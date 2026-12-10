import { expect, test } from 'vitest'
import { coach } from '../../src/tracking/coach'
import { DEFAULT_THRESHOLDS } from '../../src/tracking/calibration'
import { FIST, GUN_SIGN, OPEN_PALM, POINT_ONE, SLASH_SIGN } from '../fixtures/hands'

const th = DEFAULT_THRESHOLDS
/** The same hand with the thumb tip moved onto the index tip. */
const pinched = (lm: typeof OPEN_PALM) => lm.map((p, i) => (i === 4 ? { ...lm[8] } : p))

test('no hand in view: a single failing check asking to show it', () => {
  const c = coach('gun', [], th)
  expect(c.checks).toEqual([{ label: 'Tangan terlihat', ok: false }])
  expect(c.ready).toBe(false)
  expect(c.hint).toMatch(/belum terlihat/)
})

test('gun: every finger gets a check and the first wrong one names the finger', () => {
  const good = coach('gun', [GUN_SIGN], th)
  expect(good.checks.map((x) => x.label)).toEqual(['Telunjuk lurus', 'Jempol keluar', 'Jari tengah ditekuk', 'Jari manis ditekuk', 'Kelingking ditekuk'])
  expect(good.checks.every((x) => x.ok)).toBe(true)
  expect(good.ready).toBe(true)
  expect(good.hint).toMatch(/hentakkan/i)

  const slash = coach('gun', [SLASH_SIGN], th) // middle finger still straight
  expect(slash.checks.find((x) => x.label === 'Jari tengah ditekuk')?.ok).toBe(false)
  expect(slash.ready).toBe(false)
  expect(slash.hint).toBe('Jari tengah belum ditekuk')

  const palm = coach('gun', [OPEN_PALM], th)
  expect(palm.hint).toBe('Jari tengah belum ditekuk')
  expect(palm.checks.filter((x) => !x.ok).map((x) => x.label)).toEqual(['Jari tengah ditekuk', 'Jari manis ditekuk', 'Kelingking ditekuk'])
})

test('slice and lift ask for a pinch', () => {
  expect(coach('slice', [OPEN_PALM], th).hint).toBe('Jempol dan telunjuk belum menjepit')
  const s = coach('slice', [pinched(OPEN_PALM)], th)
  expect(s.ready).toBe(true)
  expect(s.hint).toMatch(/sapukan/i)
  expect(coach('lift', [pinched(OPEN_PALM)], th).hint).toMatch(/lempar/i)
})

test('Vacío and Ventis want an open palm; a fist during the Vacío lesson is the blast', () => {
  expect(coach('hole', [OPEN_PALM], th).ready).toBe(true)
  expect(coach('hole', [POINT_ONE], th).hint).toBe('Jari tengah belum lurus')
  const fist = coach('hole', [FIST], th)
  expect(fist.ready).toBe(true)
  expect(fist.hint).toMatch(/kepal/i)
  expect(coach('push', [OPEN_PALM], th).hint).toMatch(/dorong/i)
  expect(coach('push', [FIST], th).hint).toBe('Telunjuk belum lurus')
})

test('Lluvia Astral needs two hands, both open', () => {
  expect(coach('astral', [OPEN_PALM], th).hint).toBe('Tunjukkan tangan kedua')
  expect(coach('astral', [OPEN_PALM, FIST], th).hint).toBe('Tangan kedua belum terbuka')
  const two = coach('astral', [OPEN_PALM, OPEN_PALM], th)
  expect(two.ready).toBe(true)
  expect(two.checks.map((x) => x.label)).toEqual(['Dua tangan terlihat', 'Tangan pertama terbuka', 'Tangan kedua terbuka'])
})

test('calibrated thresholds are used', () => {
  // An impossible "curled" bar: the other fingers can never count as curled.
  expect(coach('gun', [GUN_SIGN], { extend: th.extend, curl: 0.1 }).hint).toBe('Jari tengah belum ditekuk')
  // A strict calibrated "straight" bar is capped for the pistol, so a straight index still passes.
  expect(coach('gun', [GUN_SIGN], { extend: 99, curl: th.curl }).ready).toBe(true)
})
