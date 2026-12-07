/** Player options chosen on the title screen; saved in localStorage. */

export type Quality = 'low' | 'medium' | 'high'
export type MapId = 'senja' | 'neon'

export interface Settings {
  /** master volume 0..1 */
  volume: number
  quality: Quality
  /** gesture sensitivity: >1 needs smaller/slower hand moves, <1 bigger/faster ones */
  sensitivity: number
  map: MapId
}

export const SETTINGS_KEY = 'tebas-jari.settings'
export const DEFAULT_SETTINGS: Settings = { volume: 0.8, quality: 'high', sensitivity: 1, map: 'senja' }
export const SENSITIVITY_MIN = 0.5
export const SENSITIVITY_MAX = 2

export interface QualityProfile {
  label: string
  pixelRatio: number
  bloom: boolean
  shadows: boolean
  /** ambient occlusion: soft contact shadows in corners and under things (GTAO) */
  ao: boolean
  /** cars on the roads */
  traffic: number
  /** flying cars (neon map) */
  flyers: number
}

export const QUALITY: Record<Quality, QualityProfile> = {
  low: { label: 'Rendah', pixelRatio: 1, bloom: false, shadows: false, ao: false, traffic: 6, flyers: 8 },
  medium: { label: 'Sedang', pixelRatio: 1.5, bloom: true, shadows: true, ao: false, traffic: 10, flyers: 14 },
  high: { label: 'Tinggi', pixelRatio: 2, bloom: true, shadows: true, ao: true, traffic: 12, flyers: 22 },
}

export interface MapInfo {
  id: MapId
  name: string
  blurb: string
}

export const MAPS: MapInfo[] = [
  { id: 'senja', name: 'Kota Senja', blurb: 'Kota tropis yang tenang saat matahari terbenam: ruko, taman, burung dan lalu lintas santai.' },
  { id: 'neon', name: 'Kota Neon', blurb: 'Metropolis malam penuh lampu neon, mobil terbang dari segala arah dan mobil sport yang melompat sambil berputar.' },
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** Settings from stored JSON; unknown or broken fields fall back to the defaults. */
export function parseSettings(raw: string | null): Settings {
  let o: Record<string, unknown> = {}
  try {
    const v: unknown = raw ? JSON.parse(raw) : {}
    if (v && typeof v === 'object') o = v as Record<string, unknown>
  } catch {
    /* corrupt: defaults */
  }
  const d = DEFAULT_SETTINGS
  return {
    volume: clamp(num(o.volume, d.volume), 0, 1),
    quality: o.quality === 'low' || o.quality === 'medium' || o.quality === 'high' ? o.quality : d.quality,
    sensitivity: clamp(num(o.sensitivity, d.sensitivity), SENSITIVITY_MIN, SENSITIVITY_MAX),
    map: MAPS.some((m) => m.id === o.map) ? (o.map as MapId) : d.map,
  }
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

export function loadSettings(storage: Storage): Settings {
  try {
    return parseSettings(storage.getItem(SETTINGS_KEY))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(storage: Storage, s: Settings): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: settings last this session only */
  }
}
