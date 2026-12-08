import { expect, test } from 'vitest'
import { barEvents, BarClock, SONGS } from '../../src/audio/music'

const pitchClasses = (scale: number[]) => new Set(scale.map((n) => ((n % 12) + 12) % 12))

test('each map has its own song: a different tempo, key and sound', () => {
  expect(SONGS.senja.bpm).toBeLessThan(SONGS.neon.bpm)
  expect(SONGS.senja.scale).not.toEqual(SONGS.neon.scale)
  const voices = (s: keyof typeof SONGS) => new Set(Array.from({ length: SONGS[s].bars }, (_, b) => barEvents(SONGS[s], b, 1).map((e) => e.voice)).flat())
  expect(voices('neon').has('arp')).toBe(true)
  expect(voices('senja').has('bell')).toBe(true)
  // The harbour: its own key and tempo, between the two.
  expect(new Set([SONGS.senja.bpm, SONGS.neon.bpm, SONGS.pelabuhan.bpm]).size).toBe(3)
  expect(SONGS.pelabuhan.scale).not.toEqual(SONGS.senja.scale)
  expect(SONGS.pelabuhan.scale).not.toEqual(SONGS.neon.scale)
})

for (const name of ['senja', 'neon', 'pelabuhan'] as const) {
  const song = SONGS[name]
  test(`${name}: melody and arpeggio stay in the key, everything fits inside its bar`, () => {
    const key = pitchClasses(song.scale)
    for (let b = 0; b < song.bars; b++) {
      for (const e of barEvents(song, b, 1)) {
        expect(e.t).toBeGreaterThanOrEqual(0)
        expect(e.t).toBeLessThan(4)
        expect(e.dur).toBeGreaterThan(0)
        if (e.voice === 'lead' || e.voice === 'pluck' || e.voice === 'arp' || e.voice === 'bell') expect(key.has(e.midi! % 12)).toBe(true)
        if (e.midi !== undefined) expect(e.midi).toBeGreaterThan(20)
      }
    }
  })

  test(`${name}: calm play is sparse; intense play adds drums and more layers`, () => {
    const calm = new Set(barEvents(song, 0, 0).map((e) => e.voice))
    const hot = new Set(barEvents(song, 0, 1).map((e) => e.voice))
    expect(calm.has('pad')).toBe(true)
    expect(calm.has('kick')).toBe(false)
    expect(hot.has('kick')).toBe(true)
    expect(hot.size).toBeGreaterThan(calm.size)
  })

  test(`${name}: the song loops and is the same every time (no randomness)`, () => {
    expect(barEvents(song, song.bars + 1, 0.5)).toEqual(barEvents(song, 1, 0.5))
    expect(barEvents(song, 3, 0.7)).toEqual(barEvents(song, 3, 0.7))
  })
}

test('the clock hands out each bar once, a little ahead of time', () => {
  const c = new BarClock(120) // 2 s per bar
  c.start(10)
  expect(c.due(10, 0.3)).toEqual([{ bar: 0, at: 10 }])
  expect(c.due(10.1, 0.3)).toEqual([])
  expect(c.due(11.8, 0.3)).toEqual([{ bar: 1, at: 12 }])
  expect(c.due(11.9, 0.3)).toEqual([])
})

test('after a long stall the clock skips ahead instead of firing a burst of old bars', () => {
  const c = new BarClock(120)
  c.start(0)
  c.due(0, 0.3)
  const late = c.due(30, 0.3)
  expect(late).toHaveLength(1)
  expect(late[0].at).toBeGreaterThanOrEqual(30)
})
