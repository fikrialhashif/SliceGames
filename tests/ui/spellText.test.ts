import { expect, test } from 'vitest'
import { SKILLS } from '../../src/skills'
import { ASTRAL_SPELL, COMBO_SPELL, OFFERING_SPELL, SPELL_GAP_S, SpellAnnouncer, spellName } from '../../src/ui/spellText'

test('every skill is announced by its spell name, plus the Mantra Ganda combo', () => {
  for (const s of SKILLS) expect(spellName(s.id)).toBe(s.label)
  expect(spellName('combo')).toBe(COMBO_SPELL)
  expect(COMBO_SPELL).toBe('Mantra Ganda')
})

test('a spell is not announced again while it keeps being cast', () => {
  const a = new SpellAnnouncer()
  expect(a.cast('gun', 0)).toBe('Bala Ígnea')
  expect(a.cast('gun', 0.5)).toBeNull()
  // Still firing: the quiet time restarts with each cast.
  expect(a.cast('gun', SPELL_GAP_S)).toBeNull()
  expect(a.cast('gun', 2 * SPELL_GAP_S + 0.1)).toBe('Bala Ígnea')
})

test('switching spells announces the new one at once; the combo always shows', () => {
  const a = new SpellAnnouncer()
  a.cast('gun', 0)
  expect(a.cast('push', 0.2)).toBe('Golpe Ventis')
  expect(a.cast('combo', 0.3)).toBe('Mantra Ganda')
  expect(a.cast('combo', 0.4)).toBe('Mantra Ganda')
})

test('turned off, nothing is announced', () => {
  const a = new SpellAnnouncer()
  a.enabled = false
  expect(a.cast('hole', 0)).toBeNull()
})

test('an offering to Vacío Eterno is announced every time', () => {
  expect(spellName('offering')).toBe(OFFERING_SPELL)
  expect(OFFERING_SPELL).toBe('Ofrenda al Vacío')
  const a = new SpellAnnouncer()
  expect(a.cast('offering', 0)).toBe('Ofrenda al Vacío')
  expect(a.cast('offering', 0.4)).toBe('Ofrenda al Vacío')
})

test('Lluvia Astral is named and always announced, even straight after another cast', () => {
  expect(spellName('astral')).toBe(ASTRAL_SPELL)
  expect(ASTRAL_SPELL).toBe('Lluvia Astral')
  const a = new SpellAnnouncer()
  a.enabled = false
  expect(a.cast('astral', 0)).toBe('Lluvia Astral')
})
