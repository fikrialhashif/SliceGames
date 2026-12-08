import { afterEach, expect, test } from 'vitest'
import { detectLang, fmt, getLang, setLang, t } from '../src/i18n'
import { parseSettings } from '../src/settings'

afterEach(() => setLang('id'))

test('t picks the text of the current language; Indonesian by default', () => {
  expect(getLang()).toBe('id')
  expect(t('Mulai', 'Start')).toBe('Mulai')
  setLang('en')
  expect(t('Mulai', 'Start')).toBe('Start')
})

test('numbers are grouped the way each language writes them', () => {
  expect(fmt(12500)).toBe('12.500')
  setLang('en')
  expect(fmt(12500)).toBe('12,500')
})

test('browser language: Indonesian for id, English for anything else', () => {
  expect(detectLang(['id-ID', 'en'])).toBe('id')
  expect(detectLang(['in'])).toBe('id')
  expect(detectLang(['en-GB'])).toBe('en')
  expect(detectLang(['ja', 'id'])).toBe('en')
  expect(detectLang([])).toBe('id')
})

test('the language is saved with the settings; a first visit follows the browser', () => {
  expect(parseSettings(null, 'en').lang).toBe('en')
  expect(parseSettings(JSON.stringify({ lang: 'id' }), 'en').lang).toBe('id')
  expect(parseSettings(JSON.stringify({ lang: 'fr' }), 'en').lang).toBe('en')
  expect(parseSettings(null).lang).toBe('id')
})
