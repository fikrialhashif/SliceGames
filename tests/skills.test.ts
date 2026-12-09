import { expect, test } from 'vitest'
import { SKILLS, skillForKey } from '../src/skills'

test('skills are chosen with the number keys: 1 slice, 2 gun, 3 black hole', () => {
  expect(SKILLS.map((s) => s.id)).toEqual(['slice', 'gun', 'hole', 'lift', 'push', 'grieta'])
  expect(skillForKey('Digit1')).toBe('slice')
  expect(skillForKey('Numpad1')).toBe('slice')
  expect(skillForKey('Digit2')).toBe('gun')
  expect(skillForKey('Numpad2')).toBe('gun')
  expect(skillForKey('Digit3')).toBe('hole')
  expect(skillForKey('Digit4')).toBe('lift')
  expect(skillForKey('Digit5')).toBe('push')
  expect(skillForKey('Digit6')).toBe('grieta')
  expect(skillForKey('Digit7')).toBeNull()
  expect(skillForKey('KeyW')).toBeNull()
})

test('every skill has a short label and a key shown in the HUD', () => {
  for (const [i, s] of SKILLS.entries()) {
    expect(s.label.length).toBeGreaterThan(2)
    expect(s.key).toBe(String(i + 1))
  }
})

test('skills carry their Spanish-style spell names', () => {
  expect(SKILLS.map((s) => s.label)).toEqual(['Corte Arcano', 'Bala Ígnea', 'Vacío Eterno', 'Alzar Lumen', 'Golpe Ventis', 'Grieta Abisal'])
})
