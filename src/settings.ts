import { DEFAULT_STYLE, parseStyle, type Style } from './style'
import { isWeatherId, type WeatherId } from './world/weather'
/** Player options chosen on the title screen; saved in localStorage. */

export type Quality = 'low' | 'medium' | 'high'
export type MapId = 'senja' | 'neon' | 'pelabuhan'

/** Optional extras, each switchable in Opsi and the pause menu. */
export interface Features {
  /** Rings on the skill chips: cooldowns and charge. */
  skillMeter: boolean
  /** Step-by-step tutorial on the first game. */
  tutorial: boolean
  /** P freezes the view without the HUD to take a picture. */
  photoMode: boolean
  /** Slow-motion camera move when a big building comes down. */
  cinematic: boolean
  /** Background music per map. */
  music: boolean
  /** The spell's name and a rune circle shown as a skill is cast. */
  spellText: boolean
}

/** Names and short notes of the features, for Opsi and the pause menu. */
export const FEATURE_INFO: { key: keyof Features; label: string; note: string }[] = [
  { key: 'skillMeter', label: 'Indikator skill', note: 'Cincin di tombol skill: jeda Bala Ígnea/Golpe Ventis, isian Vacío Eterno, benda yang diangkat Alzar Lumen.' },
  { key: 'tutorial', label: 'Tutorial', note: 'Panduan langkah demi langkah tiap skill saat pertama main.' },
  { key: 'photoMode', label: 'Mode foto', note: 'Tombol P membekukan layar tanpa HUD untuk menyimpan foto kehancuran.' },
  { key: 'cinematic', label: 'Replay sinematik', note: 'Saat gedung besar runtuh, waktu melambat dan kamera bergeser sejenak.' },
  { key: 'spellText', label: 'Tulisan mantra', note: 'Nama mantra muncul sebentar dengan lingkaran rune saat skill dipakai.' },
  { key: 'music', label: 'Musik latar', note: 'Musik tiap map yang makin ramai saat combo tinggi atau Vacío Eterno terbuka.' },
]

export const DEFAULT_FEATURES: Features = { skillMeter: true, tutorial: true, photoMode: true, cinematic: true, music: true, spellText: true }

export interface Settings {
  /** master volume 0..1 */
  volume: number
  quality: Quality
  /** Lower the graphics on their own while the game runs slowly (never above `quality`). */
  autoQuality: boolean
  /** The hand played with. */
  hand: 'right' | 'left'
  /** gesture sensitivity: >1 needs smaller/slower hand moves, <1 bigger/faster ones */
  sensitivity: number
  map: MapId
  features: Features
  /** Colours of the energy, sleeve, skin and Vacío (see style.ts). */
  style: Style
  /** Weather of the city (picked in Pilih Map). */
  weather: WeatherId
}

export const SETTINGS_KEY = 'tebas-jari.settings'
export const DEFAULT_SETTINGS: Settings = { volume: 0.8, quality: 'high', sensitivity: 1, map: 'senja', features: DEFAULT_FEATURES, autoQuality: true, hand: 'right', style: DEFAULT_STYLE, weather: 'clear' }
export const SENSITIVITY_MIN = 0.5
export const SENSITIVITY_MAX = 2

export interface QualityProfile {
  label: string
  pixelRatio: number
  bloom: boolean
  shadows: boolean
  /** cars on the roads */
  traffic: number
  /** flying cars (neon map) */
  flyers: number
}

export const QUALITY: Record<Quality, QualityProfile> = {
  low: { label: 'Rendah', pixelRatio: 1, bloom: false, shadows: false, traffic: 6, flyers: 8 },
  medium: { label: 'Sedang', pixelRatio: 1.5, bloom: true, shadows: false, traffic: 10, flyers: 14 },
  high: { label: 'Tinggi', pixelRatio: 2, bloom: true, shadows: true, traffic: 12, flyers: 22 },
}

export interface MapInfo {
  id: MapId
  name: string
  blurb: string
}

export const MAPS: MapInfo[] = [
  { id: 'senja', name: 'Kota Senja', blurb: 'Kota tropis yang tenang saat matahari terbenam: ruko, taman, burung dan lalu lintas santai.' },
  { id: 'neon', name: 'Kota Neon', blurb: 'Metropolis malam penuh lampu neon, mobil terbang dari segala arah dan mobil sport yang melompat sambil berputar.' },
  { id: 'pelabuhan', name: 'Kota Pelabuhan', blurb: 'Kota pelabuhan di pagi cerah: gudang, tumpukan kontainer, derek yang sibuk, kapal berlayar dan mercusuar di dermaga.' },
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
    features: parseFeatures(o.features),
    autoQuality: typeof o.autoQuality === 'boolean' ? o.autoQuality : d.autoQuality,
    hand: o.hand === 'left' || o.hand === 'right' ? o.hand : d.hand,
    style: parseStyle(o.style),
    weather: isWeatherId(o.weather) ? o.weather : d.weather,
  }
}

function parseFeatures(v: unknown): Features {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out = { ...DEFAULT_FEATURES }
  for (const k of Object.keys(out) as (keyof Features)[]) if (typeof o[k] === 'boolean') out[k] = o[k]
  return out
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

export function loadSettings(storage: Storage): Settings {
  try {
    return parseSettings(storage.getItem(SETTINGS_KEY))
  } catch {
    return { ...DEFAULT_SETTINGS, features: { ...DEFAULT_FEATURES }, style: { ...DEFAULT_STYLE } }
  }
}

export function saveSettings(storage: Storage, s: Settings): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: settings last this session only */
  }
}
