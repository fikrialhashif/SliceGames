import { expect, test } from 'vitest'
import { parseSettings } from '../src/settings'
import { BADGES, readStyleProgress } from '../src/world/badges'
import { applyStyle } from '../src/fx/applyStyle'
import { energyTint, holeTint } from '../src/fx/palette'
import { DEFAULT_STYLE, effectiveStyle, ENERGY_COLORS, HOLE_COLORS, isUnlocked, parseStyle, SKIN_TONES, SLEEVE_COLORS, type StyleProgress, unlockText } from '../src/style'

const none: StyleProgress = { stars: 0, badges: new Set() }

test('eight energy colours, four of them open from the start', () => {
  expect(ENERGY_COLORS.map((c) => c.name)).toEqual(['Amber', 'Biru Es', 'Hijau Giok', 'Ungu', 'Merah Darah', 'Putih Bulan', 'Emas', 'Pelangi'])
  expect(ENERGY_COLORS.filter((c) => isUnlocked(c.unlock, none)).map((c) => c.id)).toEqual(['amber', 'ice', 'jade', 'violet'])
})

test('locked colours open with stars or a badge, and say how', () => {
  const blood = ENERGY_COLORS.find((c) => c.id === 'blood')!
  expect(isUnlocked(blood.unlock, { stars: 5, badges: new Set() })).toBe(false)
  expect(isUnlocked(blood.unlock, { stars: 6, badges: new Set() })).toBe(true)
  expect(unlockText(blood.unlock)).toContain('6')
  const gold = ENERGY_COLORS.find((c) => c.id === 'gold')!
  expect(isUnlocked(gold.unlock, { stars: 24, badges: new Set() })).toBe(false)
  expect(isUnlocked(gold.unlock, { stars: 0, badges: new Set(['buildings-250']) })).toBe(true)
  expect(unlockText(gold.unlock)).toContain('Peruntuh Kota')
})

test('every skin tone is open to everyone; sleeves and the Vacío have locked ones', () => {
  expect(SKIN_TONES.length).toBeGreaterThanOrEqual(5)
  expect(SKIN_TONES.every((s) => isUnlocked(s.unlock, none))).toBe(true)
  expect(SLEEVE_COLORS.some((s) => !isUnlocked(s.unlock, none))).toBe(true)
  expect(HOLE_COLORS.some((s) => !isUnlocked(s.unlock, none))).toBe(true)
  expect(HOLE_COLORS[0].id).toBe('violet')
})

test('a saved choice that is unknown or still locked plays as the default', () => {
  const s = parseStyle({ energy: 'gold', sleeve: 'nope', skin: 'deep', hole: 'blue' })
  expect(s).toEqual({ energy: 'gold', sleeve: DEFAULT_STYLE.sleeve, skin: 'deep', hole: 'blue' })
  expect(effectiveStyle(s, none).energy).toBe('amber')
  expect(effectiveStyle(s, { stars: 0, badges: new Set(['buildings-250']) }).energy).toBe('gold')
})

test('settings keep the style choice', () => {
  const s = parseSettings(JSON.stringify({ style: { energy: 'ice', sleeve: 'navy', skin: 'light', hole: 'blue' } }))
  expect(s.style).toEqual({ energy: 'ice', sleeve: 'navy', skin: 'light', hole: 'blue' })
  expect(parseSettings(null).style).toEqual(DEFAULT_STYLE)
})

test('badge names in unlock rules match the real badges', () => {
  for (const c of [...ENERGY_COLORS, ...HOLE_COLORS, ...SLEEVE_COLORS]) {
    if (c.unlock.kind === 'badge') expect(BADGES.find((b) => b.id === (c.unlock as { id: string }).id)?.name).toBe(c.unlock.name)
  }
})

test('progress for colours comes from saved mission stars (all maps) and badges', () => {
  const m = new Map<string, string>()
  const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  m.set('tebas-jari.missions.senja', JSON.stringify({ done: ['senja-trees', 'senja-cars'], progress: {} }))
  m.set('tebas-jari.missions.neon', JSON.stringify({ done: ['neon-cars'], progress: {} }))
  m.set('tebas-jari.badges', JSON.stringify(['combo-20']))
  const p = readStyleProgress(st)
  expect(p.stars).toBe(3)
  expect(p.badges.has('combo-20')).toBe(true)
})

test('applying a style recolours the shared tints; rainbow keeps turning', () => {
  applyStyle({ ...DEFAULT_STYLE, energy: 'ice', hole: 'red' })
  expect(energyTint.matrix.elements[0]).not.toBeCloseTo(1)
  expect(holeTint.matrix.elements[0]).not.toBeCloseTo(1)
  applyStyle({ ...DEFAULT_STYLE, energy: 'rainbow' }, null, 0)
  const a = energyTint.matrix.elements.slice()
  applyStyle({ ...DEFAULT_STYLE, energy: 'rainbow' }, null, 2)
  expect(energyTint.matrix.elements).not.toEqual(a)
  applyStyle(DEFAULT_STYLE)
  expect(energyTint.matrix.elements[0]).toBeCloseTo(1)
})
