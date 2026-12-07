import { expect, test } from 'vitest'
import { collapseLayers, gunImpactLayers, gunShotLayers, layerEnd, runeBoomLayers, sliceLayers, whooshLayers, whooshSampleParams, type SoundLayer } from '../../src/audio/sound'

const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
const loud = (ls: SoundLayer[]) => ls.reduce((s, l) => s + l.gain, 0)

test('the swing is a bright, airy hiss of about a third of a second', () => {
  for (const v of [2, 6, 12]) {
    const w = whooshLayers(v)
    expect(end(w)).toBeGreaterThan(0.28)
    expect(end(w)).toBeLessThan(0.45)
    for (const l of w) expect(l.source).toBe('noise')
    expect(Math.max(...w.map((l) => Math.max(l.freqFrom, l.freqTo)))).toBeGreaterThanOrEqual(9000)
  }
})

test('faster swings are louder and a little snappier', () => {
  expect(loud(whooshLayers(12))).toBeGreaterThan(loud(whooshLayers(2)))
  expect(end(whooshLayers(12))).toBeLessThanOrEqual(end(whooshLayers(2)))
})

test('whoosh stays safe for any speed', () => {
  for (const v of [0, 1, 50, 1000, Number.NaN]) {
    const w = whooshLayers(v)
    for (const l of w) {
      expect(l.gain).toBeGreaterThan(0)
      expect(l.gain).toBeLessThanOrEqual(1)
    }
    expect(end(w)).toBeLessThan(0.5)
  }
})

test('a hit starts with a sharp crack made of a few very short bursts', () => {
  const h = sliceLayers(1)
  const bursts = h.filter((l) => l.attack <= 0.002 && l.attack + l.decay < 0.08)
  expect(bursts.length).toBeGreaterThanOrEqual(2)
  expect(new Set(bursts.map((l) => l.delay)).size).toBeGreaterThanOrEqual(2)
  expect(Math.min(...bursts.map((l) => l.delay))).toBe(0)
})

test('a slice hit is made only of filtered noise (no ringing tones that sound like a sword clash)', () => {
  for (const n of [1, 3, 5]) for (const l of sliceLayers(n)) expect(l.source).toBe('noise')
})

test('more objects cut sound fuller but never clip', () => {
  expect(loud(sliceLayers(4))).toBeGreaterThan(loud(sliceLayers(1)))
  for (const l of sliceLayers(10)) expect(l.gain).toBeLessThanOrEqual(1)
})

test('a collapse rumbles for over a second, longer and louder for bigger pieces', () => {
  const big = collapseLayers(30)
  const small = collapseLayers(2)
  expect(end(big)).toBeGreaterThanOrEqual(1.3)
  expect(end(big)).toBeLessThan(2.2)
  expect(end(big)).toBeGreaterThan(end(small))
  expect(loud(big)).toBeGreaterThan(loud(small))
  for (const l of [...big, ...small]) expect(l.gain).toBeLessThanOrEqual(1)
})

test('a collapse has crumbling bursts spread over time and only deep tones', () => {
  const c = collapseLayers(20)
  const crumbs = c.filter((l) => l.source === 'noise' && l.attack + l.decay < 0.2)
  expect(crumbs.length).toBeGreaterThanOrEqual(4)
  expect(Math.max(...crumbs.map((l) => l.delay))).toBeGreaterThan(0.5)
  for (const l of c) if (l.source === 'sine') expect(Math.max(l.freqFrom, l.freqTo)).toBeLessThan(100)
})

test('the recorded swing gets louder and a touch higher for faster swipes, within safe limits', () => {
  const slow = whooshSampleParams(2, 0.5)
  const fast = whooshSampleParams(12, 0.5)
  expect(fast.gain).toBeGreaterThan(slow.gain)
  expect(fast.rate).toBeGreaterThan(slow.rate)
  for (const v of [0, 50, Number.NaN])
    for (const r of [0, 1]) {
      const p = whooshSampleParams(v, r)
      expect(p.gain).toBeGreaterThan(0)
      expect(p.gain).toBeLessThanOrEqual(1)
      expect(p.rate).toBeGreaterThanOrEqual(0.9)
      expect(p.rate).toBeLessThanOrEqual(1.15)
    }
})

test('the recorded swing varies slightly so repeats do not sound identical', () => {
  expect(whooshSampleParams(6, 0).rate).not.toBe(whooshSampleParams(6, 1).rate)
})

test('the rune boom is a deep, sudden blast that rolls on for about a second', () => {
  const b = runeBoomLayers(20)
  expect(Math.min(...b.map((l) => l.delay))).toBe(0)
  const sub = b.filter((l) => l.source === 'sine')
  expect(sub.length).toBeGreaterThan(0)
  for (const l of sub) {
    expect(Math.max(l.freqFrom, l.freqTo)).toBeLessThan(120)
    expect(l.attack).toBeLessThanOrEqual(0.01)
  }
  expect(Math.max(...b.map(layerEnd))).toBeGreaterThanOrEqual(1)
  expect(Math.max(...b.map(layerEnd))).toBeLessThan(2.5)
})

test('a bigger rune booms louder, never clipping', () => {
  expect(loud(runeBoomLayers(35))).toBeGreaterThan(loud(runeBoomLayers(3)))
  for (const l of runeBoomLayers(1000)) expect(l.gain).toBeLessThanOrEqual(1)
})

test('energy shot: a quick downward "pew" glide with a sharp crack, well under a third of a second', () => {
  const l = gunShotLayers()
  expect(end(l)).toBeLessThan(0.3)
  const pew = l.find((x) => x.source === 'sine' && x.freqFrom > 1000)!
  expect(pew.freqTo).toBeLessThan(pew.freqFrom / 3)
  expect(l.some((x) => x.source === 'noise' && x.attack <= 0.002 && layerEnd(x) < 0.06)).toBe(true)
})

test('bullet impact: a deep thump and crunch, bigger for a breaking hit', () => {
  const small = gunImpactLayers(false)
  const big = gunImpactLayers(true)
  expect(small.some((x) => x.source === 'sine' && x.freqTo < 60)).toBe(true)
  expect(loud(big)).toBeGreaterThan(loud(small))
  expect(end(big)).toBeGreaterThan(end(small))
  for (const x of big) expect(x.gain).toBeLessThanOrEqual(1)
})
