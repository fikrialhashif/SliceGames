import { expect, test } from 'vitest'
import { DayClock, dayLook, START_PHASE } from '../../src/world/dayCycle'

test('Kota Senja starts in its golden hour and Kota Neon at night', () => {
  const senja = dayLook(START_PHASE.senja)
  expect(senja.elevation).toBeGreaterThan(15)
  expect(senja.elevation).toBeLessThan(25)
  expect(senja.daylight).toBe(1)
  expect(senja.golden).toBe(1)
  const neon = dayLook(START_PHASE.neon)
  expect(neon.night).toBe(1)
  expect(neon.daylight).toBe(0)
})

test('the senja start keeps the old sun direction (azimuth -55)', () => {
  expect(dayLook(START_PHASE.senja).azimuth).toBeCloseTo(-55)
})

test('noon is full day, not golden; midnight is full night', () => {
  const noon = dayLook(0.5)
  expect(noon.daylight).toBe(1)
  expect(noon.golden).toBe(0)
  expect(dayLook(0).night).toBe(1)
})

test('a full day takes 8 to 10 minutes, and the clock wraps around', () => {
  const c = new DayClock('senja')
  let s = 0
  let wrapped = false
  let last = c.phase
  while (s < 1200) {
    c.update(0.5)
    s += 0.5
    if (c.phase < last) wrapped = true
    if (wrapped && c.phase >= START_PHASE.senja) break
    last = c.phase
  }
  expect(s).toBeGreaterThan(480)
  expect(s).toBeLessThan(600)
  expect(c.phase).toBeLessThan(1)
})

test('twilight passes slower than midday', () => {
  const at = (phase: number) => {
    const c = new DayClock('senja')
    c.phase = phase
    c.update(1)
    return c.phase - phase
  }
  expect(at(0.74)).toBeLessThan(at(0.5))
})

test('a stopped clock does not move', () => {
  const c = new DayClock('neon', false)
  c.update(30)
  expect(c.phase).toBe(START_PHASE.neon)
})

test('Kota Pelabuhan starts on a clear morning, the sun still rising', () => {
  const l = dayLook(START_PHASE.pelabuhan)
  expect(l.daylight).toBe(1)
  expect(l.golden).toBeLessThan(0.05)
  expect(l.elevation).toBeGreaterThan(30)
  expect(dayLook(START_PHASE.pelabuhan + 0.02).elevation).toBeGreaterThan(l.elevation)
})
