import { t } from './i18n'
/** How a colour is opened: from the start, with mission stars (all maps), or with a badge. */
export type Unlock = { kind: 'free' } | { kind: 'stars'; n: number } | { kind: 'badge'; id: string; name: string }
export type StyleProgress = { stars: number; badges: ReadonlySet<string> }

const FREE: Unlock = { kind: 'free' }
const stars = (n: number): Unlock => ({ kind: 'stars', n })
const badge = (id: string, name: string, en: string): Unlock => ({
  kind: 'badge',
  id,
  get name() {
    return t(name, en)
  },
})

/** Energy colours recolour the amber spell effects: a hue shift (deg) and saturation; `cycle` keeps turning. */
export type EnergyColor = { id: string; name: string; shift: number; sat: number; cycle?: boolean; unlock: Unlock }
export const ENERGY_COLORS: EnergyColor[] = [
  { id: 'amber', name: 'Amber', shift: 0, sat: 1, unlock: FREE },
  { id: 'ice', get name() { return t('Biru Es', 'Ice Blue') }, shift: 178, sat: 1, unlock: FREE },
  { id: 'jade', get name() { return t('Hijau Giok', 'Jade Green') }, shift: 105, sat: 1, unlock: FREE },
  { id: 'violet', get name() { return t('Ungu', 'Violet') }, shift: 250, sat: 1.1, unlock: FREE },
  { id: 'blood', get name() { return t('Merah Darah', 'Blood Red') }, shift: -24, sat: 1.25, unlock: stars(6) },
  { id: 'moon', get name() { return t('Putih Bulan', 'Moon White') }, shift: 190, sat: 0.18, unlock: badge('combo-20', 'Rantai Dua Puluh', 'Chain of Twenty') },
  { id: 'gold', get name() { return t('Emas', 'Gold') }, shift: 14, sat: 0.9, unlock: badge('buildings-250', 'Peruntuh Kota', 'City Wrecker') },
  { id: 'rainbow', get name() { return t('Pelangi', 'Rainbow') }, shift: 0, sat: 1.1, cycle: true, unlock: stars(18) },
]

/** Vacío Eterno colours: a hue shift of its violet light. */
export type HoleColor = { id: string; name: string; shift: number; sat: number; unlock: Unlock }
export const HOLE_COLORS: HoleColor[] = [
  { id: 'violet', get name() { return t('Ungu', 'Violet') }, shift: 0, sat: 1, unlock: FREE },
  { id: 'blue', get name() { return t('Biru Samudra', 'Ocean Blue') }, shift: -55, sat: 1, unlock: FREE },
  { id: 'green', get name() { return t('Hijau Racun', 'Toxic Green') }, shift: -150, sat: 1, unlock: stars(9) },
  { id: 'red', get name() { return t('Merah Bara', 'Ember Red') }, shift: 95, sat: 1.1, unlock: badge('hole-50', 'Penguasa Vacío', 'Vacío Master') },
  { id: 'gold', get name() { return t('Emas Surya', 'Sun Gold') }, shift: 150, sat: 0.95, unlock: badge('hole-6', 'Lubang Rakus', 'Greedy Hole') },
]

export type Swatch = { id: string; name: string; hex: number; unlock: Unlock }
export const SLEEVE_COLORS: Swatch[] = [
  { id: 'black', get name() { return t('Hitam', 'Black') }, hex: 0x1d1e21, unlock: FREE },
  { id: 'grey', get name() { return t('Abu Arang', 'Charcoal') }, hex: 0x4a4d55, unlock: FREE },
  { id: 'navy', get name() { return t('Biru Laut', 'Navy') }, hex: 0x1f2f52, unlock: FREE },
  { id: 'maroon', get name() { return t('Marun', 'Maroon') }, hex: 0x5a1a22, unlock: stars(3) },
  { id: 'moss', get name() { return t('Hijau Lumut', 'Moss Green') }, hex: 0x34442a, unlock: badge('trees-100', 'Penebang Taman', 'Park Feller') },
  { id: 'night', get name() { return t('Ungu Malam', 'Night Purple') }, hex: 0x2d1f4a, unlock: stars(12) },
  { id: 'white', get name() { return t('Putih', 'White') }, hex: 0xd8d6d0, unlock: badge('all-skills', 'Serba Bisa', 'Jack of All Spells') },
]

/** Skin tones multiply the hand's skin texture (white = as modelled). All are open to everyone. */
export const SKIN_TONES: Swatch[] = [
  { id: 'default', get name() { return t('Bawaan', 'Default') }, hex: 0xffffff, unlock: FREE },
  { id: 'light', get name() { return t('Terang', 'Light') }, hex: 0xfff2ec, unlock: FREE },
  { id: 'tan', get name() { return t('Sawo Matang', 'Tan') }, hex: 0xd9ab8a, unlock: FREE },
  { id: 'brown', get name() { return t('Cokelat', 'Brown') }, hex: 0xae7c5c, unlock: FREE },
  { id: 'deep', get name() { return t('Gelap', 'Deep') }, hex: 0x7a5440, unlock: FREE },
]

export type Style = { energy: string; sleeve: string; skin: string; hole: string }
export const DEFAULT_STYLE: Style = { energy: 'amber', sleeve: 'black', skin: 'default', hole: 'violet' }

const lists = { energy: ENERGY_COLORS, sleeve: SLEEVE_COLORS, skin: SKIN_TONES, hole: HOLE_COLORS } as const

export function isUnlocked(u: Unlock, p: StyleProgress): boolean {
  if (u.kind === 'free') return true
  if (u.kind === 'stars') return p.stars >= u.n
  return p.badges.has(u.id)
}

export function unlockText(u: Unlock): string {
  if (u.kind === 'free') return ''
  if (u.kind === 'stars') return t(`Kumpulkan ${u.n} ★ misi`, `Collect ${u.n} mission ★`)
  return t(`Lencana “${u.name}”`, `Badge “${u.name}”`)
}

/** A saved style with unknown ids replaced by the defaults. */
export function parseStyle(v: unknown): Style {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out = { ...DEFAULT_STYLE }
  for (const k of Object.keys(lists) as (keyof Style)[]) {
    const id = o[k]
    if (typeof id === 'string' && lists[k].some((c) => c.id === id)) out[k] = id
  }
  return out
}

/** The style actually played: anything still locked falls back to its default. */
export function effectiveStyle(s: Style, p: StyleProgress): Style {
  const out = { ...s }
  for (const k of Object.keys(lists) as (keyof Style)[]) {
    const c = (lists[k] as readonly { id: string; unlock: Unlock }[]).find((x) => x.id === s[k])
    if (!c || !isUnlocked(c.unlock, p)) out[k] = DEFAULT_STYLE[k]
  }
  return out
}

export const energyColor = (id: string) => ENERGY_COLORS.find((c) => c.id === id) ?? ENERGY_COLORS[0]
export const holeColor = (id: string) => HOLE_COLORS.find((c) => c.id === id) ?? HOLE_COLORS[0]
export const sleeveColor = (id: string) => SLEEVE_COLORS.find((c) => c.id === id) ?? SLEEVE_COLORS[0]
export const skinTone = (id: string) => SKIN_TONES.find((c) => c.id === id) ?? SKIN_TONES[0]
