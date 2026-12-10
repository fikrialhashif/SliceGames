import { expect, test } from 'vitest'
import { CaptionVoice, maxSpeechMs, NARRATION_RATE, pickVoice, spokenText, voiceTone } from '../../src/audio/narrator'

const v = (name: string, lang: string) => ({ name, lang, localService: false, default: false, voiceURI: name })

const VOICES = [
  v('Google Bahasa Indonesia', 'id-ID'),
  v('Microsoft Gadis Online (Natural) - Indonesian (Indonesia)', 'id-ID'),
  v('Microsoft Ardi Online (Natural) - Indonesian (Indonesia)', 'id-ID'),
  v('Google US English', 'en-US'),
  v('Microsoft Guy Online (Natural) - English (United States)', 'en-US'),
  v('Microsoft Aria Online (Natural) - English (United States)', 'en-US'),
  v('Google UK English Male', 'en-GB'),
]

test('a male voice in the game language is preferred, natural ones first', () => {
  expect(pickVoice(VOICES, 'id')?.name).toMatch(/Ardi/)
  expect(pickVoice(VOICES, 'en')?.name).toMatch(/Guy/)
})

test('without a male voice the language still wins; with no voice in it, any male voice; nothing at all gives null', () => {
  const idOnly = VOICES.filter((x) => !/Ardi/.test(x.name))
  expect(pickVoice(idOnly, 'id')?.lang).toBe('id-ID')
  expect(pickVoice([v('Microsoft David - English (United States)', 'en-US'), v('Alice', 'it-IT')], 'id')?.name).toMatch(/David/)
  expect(pickVoice([], 'id')).toBeNull()
  // Language tags may use an underscore.
  expect(pickVoice([v('Some voice', 'id_ID'), v('Other', 'fr-FR')], 'id')?.name).toBe('Some voice')
})

test('the old man: a male voice pitched down a little, any other voice pitched down more; spoken slowly', () => {
  const male = voiceTone(v('Microsoft Ardi Online (Natural) - Indonesian (Indonesia)', 'id-ID'))
  const other = voiceTone(v('Google Bahasa Indonesia', 'id-ID'))
  expect(male.pitch).toBeLessThan(1)
  expect(other.pitch).toBeLessThan(male.pitch)
  expect(other.pitch).toBeGreaterThan(0)
  expect(male.rate).toBe(NARRATION_RATE)
  expect(NARRATION_RATE).toBeLessThan(1)
  expect(voiceTone(null).pitch).toBe(other.pitch)
})

test('spoken text: quotes and ellipses become pauses, extra spaces go', () => {
  expect(spokenText('"Kami tidak mengurung kejahatan."')).toBe('Kami tidak mengurung kejahatan.')
  expect(spokenText('…Pecahan. Itu aku, ya?')).toBe('Pecahan. Itu aku, ya?')
  expect(spokenText('Aku… ingat   tempat ini.')).toBe('Aku, ingat tempat ini.')
  expect(spokenText('Combo ×10!')).toBe('Combo kali 10!')
})

test('captionToSpeak: each new story caption is spoken once; title cards and repeats are not', () => {
  const v = new CaptionVoice()
  const a = { title: 'Dengar, Nak.', sub: 'Eco', story: true }
  expect(v.next(null)).toBeNull()
  expect(v.next(a)).toBe('Dengar, Nak.')
  expect(v.next(a)).toBeNull()
  expect(v.next({ title: 'Kota Senja', sub: 'Cerah' })).toBeNull()
  expect(v.next({ title: 'Lagi.', story: true })).toBe('Lagi.')
  v.reset()
  expect(v.next({ title: 'Lagi.', story: true })).toBe('Lagi.')
})

test('maxSpeechMs: a generous ceiling for one line, so a lost "end" event never stalls a cutscene', () => {
  const short = maxSpeechMs('Dengar, Nak.', 0.8)
  const long = maxSpeechMs('x'.repeat(200), 0.8)
  expect(short).toBeGreaterThan(2500)
  expect(long).toBeGreaterThan(short)
  expect(long).toBeLessThan(40000)
  expect(maxSpeechMs('x'.repeat(200), 0.6)).toBeGreaterThan(long)
})
