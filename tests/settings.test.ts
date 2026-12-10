import { expect, test } from 'vitest'
import { DEFAULT_STYLE } from '../src/style'
import { DEFAULT_FEATURES, DEFAULT_SETTINGS, MAPS, QUALITY, loadSettings, parseSettings, saveSettings, SETTINGS_KEY } from '../src/settings'

test('defaults: full volume, high quality, normal sensitivity, golden-hour city', () => {
  expect(DEFAULT_SETTINGS).toEqual({ volume: 0.8, quality: 'high', sensitivity: 1, map: 'senja', features: DEFAULT_FEATURES, autoQuality: true, hand: 'right', style: DEFAULT_STYLE, weather: 'clear', lang: 'id', narrationVolume: 0.9 })
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS)
})

test('stored values are kept, broken fields fall back and numbers are clamped', () => {
  expect(parseSettings(JSON.stringify({ volume: 0.3, quality: 'low', sensitivity: 1.4, map: 'neon' }))).toEqual({
    volume: 0.3,
    quality: 'low',
    sensitivity: 1.4,
    map: 'neon',
    features: DEFAULT_FEATURES,
    autoQuality: true,
    hand: 'right',
    style: DEFAULT_STYLE,
    weather: 'clear',
    lang: 'id',
    narrationVolume: 0.9,
  })
  const s = parseSettings(JSON.stringify({ volume: 7, quality: 'ultra', sensitivity: 0.01, map: 'moon' }))
  expect(s).toEqual({ volume: 1, quality: 'high', sensitivity: 0.5, map: 'senja', features: DEFAULT_FEATURES, autoQuality: true, hand: 'right', style: DEFAULT_STYLE, weather: 'clear', lang: 'id', narrationVolume: 0.9 })
  expect(parseSettings(JSON.stringify({ volume: 'loud' })).volume).toBe(0.8)
})

test('settings round-trip through storage; a throwing storage gives the defaults', () => {
  const mem = new Map<string, string>()
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
  const saved = { volume: 0.5, quality: 'medium' as const, sensitivity: 1.2, map: 'neon' as const, features: { ...DEFAULT_FEATURES, cinematic: false }, autoQuality: false, hand: 'left' as const, style: { ...DEFAULT_STYLE, energy: 'ice' }, weather: 'storm' as const, lang: 'en' as const, narrationVolume: 0.4 }
  saveSettings(storage, saved)
  expect(mem.has(SETTINGS_KEY)).toBe(true)
  expect(loadSettings(storage)).toEqual(saved)
  const broken = {
    getItem: () => {
      throw new Error('denied')
    },
    setItem: () => {
      throw new Error('denied')
    },
  }
  expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS)
  expect(() => saveSettings(broken, DEFAULT_SETTINGS)).not.toThrow()
})

test('quality tiers scale the expensive things up from low to high', () => {
  expect(QUALITY.low.bloom).toBe(false)
  expect(QUALITY.low.shadows).toBe(false)
  expect(QUALITY.high.bloom).toBe(true)
  expect(QUALITY.high.shadows).toBe(true)
  expect(QUALITY.low.pixelRatio).toBeLessThan(QUALITY.high.pixelRatio)
  expect(QUALITY.low.traffic).toBeLessThan(QUALITY.high.traffic)
  expect(QUALITY.low.flyers).toBeLessThan(QUALITY.high.flyers)
  for (const q of ['low', 'medium', 'high'] as const) expect(QUALITY[q].label.length).toBeGreaterThan(0)
})

test('four maps to pick from, each with a name and a description', () => {
  expect(MAPS.map((m) => m.id)).toEqual(['senja', 'neon', 'pelabuhan', 'reruntuhan'])
  for (const m of MAPS) {
    expect(m.name.length).toBeGreaterThan(0)
    expect(m.blurb.length).toBeGreaterThan(10)
  }
})

test('extra features are all on by default; each can be switched off; junk falls back per feature', () => {
  expect(Object.values(DEFAULT_FEATURES).every((v) => v === true)).toBe(true)
  expect(Object.keys(DEFAULT_FEATURES).sort()).toEqual(['cinematic', 'cutscene', 'music', 'narration', 'photoMode', 'skillMeter', 'spellText', 'tutorial'])
  const s = parseSettings(JSON.stringify({ features: { tutorial: false, photoMode: 'no', cinematic: false } }))
  expect(s.features).toEqual({ skillMeter: true, tutorial: false, photoMode: true, cinematic: false, music: true, spellText: true, cutscene: true, narration: true })
  // Older saves without features get the defaults.
  expect(parseSettings(JSON.stringify({ volume: 0.2 })).features).toEqual(DEFAULT_FEATURES)
})

test('automatic graphics are on by default and can be switched off', () => {
  expect(parseSettings(JSON.stringify({ autoQuality: false })).autoQuality).toBe(false)
  expect(parseSettings(JSON.stringify({ autoQuality: 'yes' })).autoQuality).toBe(true)
})

test('the playing hand is right by default; left can be chosen', () => {
  expect(parseSettings(JSON.stringify({ hand: 'left' })).hand).toBe('left')
  expect(parseSettings(JSON.stringify({ hand: 'both' })).hand).toBe('right')
})

test('weather is kept when known, else clear', () => {
  expect(parseSettings(JSON.stringify({ weather: 'snow' })).weather).toBe('snow')
  expect(parseSettings(JSON.stringify({ weather: 'hail' })).weather).toBe('clear')
})

test('narration volume: kept between 0 and 1, junk falls back', () => {
  expect(parseSettings(JSON.stringify({ narrationVolume: 0.3 })).narrationVolume).toBe(0.3)
  expect(parseSettings(JSON.stringify({ narrationVolume: 4 })).narrationVolume).toBe(1)
  expect(parseSettings(JSON.stringify({ narrationVolume: 'x' })).narrationVolume).toBe(0.9)
})
