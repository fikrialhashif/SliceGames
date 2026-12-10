import { expect, test } from 'vitest'
import { impulse, ttsText, voiceKey, voicePath } from '../../src/audio/voiceBank'
import { narrationLines } from '../../src/world/story'

test('voiceKey: stable, short, and different for different lines', () => {
  expect(voiceKey('Dengar, Nak.')).toBe(voiceKey('Dengar, Nak.'))
  expect(voiceKey('Dengar, Nak.')).toMatch(/^[0-9a-f]{8}$/)
  expect(voiceKey('Dengar, Nak.')).not.toBe(voiceKey('Dengar, Nak!'))
  expect(voicePath('en', 'Hello')).toBe(`voice/en/${voiceKey('Hello')}.mp3`)
})

test('narrationLines: every spoken story line once — the intro, each chapter, the endings — with no clashing keys', () => {
  const all = narrationLines()
  expect(all.length).toBeGreaterThan(40)
  expect(all.some((l) => l.id.startsWith('Kota-kota ini berdiri'))).toBe(true)
  expect(all.some((l) => l.id.includes('Nak'))).toBe(true)
  for (const lang of ['id', 'en'] as const) {
    const keys = new Set(all.map((l) => voiceKey(l[lang])))
    expect(keys.size).toBe(new Set(all.map((l) => l[lang])).size)
  }
})

test('ttsText: what the voice service reads — pauses kept, no quote marks, symbols as words', () => {
  expect(ttsText('…dan memilihmu.', 'id')).toBe('dan memilihmu.')
  expect(ttsText('Capai combo ×10', 'id')).toBe('Capai combo kali 10')
  expect(ttsText('"Kami" berkata… pelan.', 'en')).toBe('Kami berkata… pelan.')
})

test('impulse: a decaying stereo tail for the echo', () => {
  const [l, r] = impulse(48000, 1.5, 3)
  expect(l.length).toBe(72000)
  const head = l.slice(0, 2000).reduce((a, v) => a + Math.abs(v), 0)
  const tail = l.slice(-2000).reduce((a, v) => a + Math.abs(v), 0)
  expect(head).toBeGreaterThan(tail * 10)
  expect(r).not.toEqual(l)
})
