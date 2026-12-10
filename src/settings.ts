import { DEFAULT_STYLE, parseStyle, type Style } from './style'
import { isWeatherId, type WeatherId } from './world/weather'
import { isLang, type Lang } from './i18n'
import { t } from './i18n'
/** Player options chosen on the title screen; saved in localStorage. */

export type Quality = 'low' | 'medium' | 'high'
export type MapId = 'senja' | 'neon' | 'pelabuhan' | 'reruntuhan'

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
  /** Camera cutscenes: the story, the start and end of a game, Lluvia Astral. */
  cutscene: boolean
  /** Eco's voice reads the story aloud. */
  narration: boolean
}

/** Names and short notes of the features, for Opsi and the pause menu. */
export const FEATURE_INFO: { key: keyof Features; label: string; note: string }[] = [
  { key: 'skillMeter', get label() { return t('Indikator skill', 'Skill indicator') }, get note() { return t('Cincin di tombol skill: jeda Bala Ígnea/Golpe Ventis, isian Vacío Eterno, benda yang diangkat Alzar Lumen.', 'Rings on the skill buttons: Bala Ígnea/Golpe Ventis cooldown, Vacío Eterno charge, the object Alzar Lumen holds.') } },
  { key: 'tutorial', get label() { return t('Tutorial', 'Tutorial') }, get note() { return t('Panduan langkah demi langkah tiap skill saat pertama main.', 'Step-by-step guide to each skill on your first game.') } },
  { key: 'photoMode', get label() { return t('Mode foto', 'Photo mode') }, get note() { return t('Tombol P membekukan layar tanpa HUD untuk menyimpan foto kehancuran.', 'P freezes the view without the HUD so you can save a photo of the destruction.') } },
  { key: 'cinematic', get label() { return t('Replay sinematik', 'Cinematic replay') }, get note() { return t('Saat gedung besar runtuh, waktu melambat dan kamera bergeser sejenak.', 'When a big building falls, time slows and the camera swings around for a moment.') } },
  { key: 'cutscene', get label() { return t('Cutscene', 'Cutscenes') }, get note() { return t('Adegan kamera dengan bilah hitam: cerita di permainan pertama, pembuka dan penutup permainan, dan Lluvia Astral. Lewati dengan Spasi/Enter/Esc atau kepalkan tangan.', 'Camera scenes with black bars: the story on your first game, the start and end of a game, and Lluvia Astral. Skip with Space/Enter/Esc or a fist.') } },
  { key: 'narration', get label() { return t('Suara narasi', 'Narration voice') }, get note() { return t('Eco (suara pria tua) membacakan dialog cerita dan komentarnya. Memakai suara bawaan browser.', "Eco (an old man's voice) reads the story and his remarks aloud. Uses the browser's built-in voice.") } },
  { key: 'spellText', get label() { return t('Tulisan mantra', 'Spell text') }, get note() { return t('Nama mantra muncul sebentar dengan lingkaran rune saat skill dipakai.', 'The spell name appears briefly with a rune circle as a skill is cast.') } },
  { key: 'music', get label() { return t('Musik latar', 'Background music') }, get note() { return t('Musik tiap map yang makin ramai saat combo tinggi atau Vacío Eterno terbuka.', 'Music for each map that grows busier on high combos or while a Vacío Eterno is open.') } },
]

export const DEFAULT_FEATURES: Features = { skillMeter: true, tutorial: true, photoMode: true, cinematic: true, music: true, spellText: true, cutscene: true, narration: true }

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
  /** Language of every text (Opsi or the ID/EN button on the title). */
  lang: Lang
  /** Eco's narration volume 0..1. */
  narrationVolume: number
}

export const SETTINGS_KEY = 'tebas-jari.settings'
export const DEFAULT_SETTINGS: Settings = { volume: 0.8, quality: 'high', sensitivity: 1, map: 'senja', features: DEFAULT_FEATURES, autoQuality: true, hand: 'right', style: DEFAULT_STYLE, weather: 'clear', lang: 'id', narrationVolume: 0.9 }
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
  low: { get label() { return t('Rendah', 'Low') }, pixelRatio: 1, bloom: false, shadows: false, traffic: 6, flyers: 8 },
  medium: { get label() { return t('Sedang', 'Medium') }, pixelRatio: 1.5, bloom: true, shadows: false, traffic: 10, flyers: 14 },
  high: { get label() { return t('Tinggi', 'High') }, pixelRatio: 2, bloom: true, shadows: true, traffic: 12, flyers: 22 },
}

export interface MapInfo {
  id: MapId
  name: string
  blurb: string
}

export const MAPS: MapInfo[] = [
  { id: 'senja', get name() { return t('Kota Senja', 'Dusk City') }, get blurb() { return t('Kota tropis yang tenang saat matahari terbenam: ruko, taman, burung dan lalu lintas santai.', 'A calm tropical city at sunset: shophouses, parks, birds and easy traffic.') } },
  { id: 'neon', get name() { return t('Kota Neon', 'Neon City') }, get blurb() { return t('Metropolis malam penuh lampu neon, mobil terbang dari segala arah dan mobil sport yang melompat sambil berputar.', 'A night metropolis full of neon, flying cars from every direction and sports cars that jump and spin.') } },
  { id: 'pelabuhan', get name() { return t('Kota Pelabuhan', 'Harbor City') }, get blurb() { return t('Kota pelabuhan di pagi cerah: gudang, tumpukan kontainer, derek yang sibuk, kapal berlayar dan mercusuar di dermaga.', 'A port town on a bright morning: warehouses, container stacks, busy cranes, sailing ships and a lighthouse on the pier.') } },
  { id: 'reruntuhan', get name() { return t('Reruntuhan Rune', 'Rune Ruins') }, get blurb() { return t('Kota batu kuno di lembah berkabut. Musuh bangkit dari gerbang rune: 5 gelombang, lalu Raksasa Rune.', 'An ancient stone city in a misty valley. Enemies rise from the rune gates: 5 waves, then the Rune Colossus.') } },
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** Settings from stored JSON; unknown or broken fields fall back to the defaults. */
export function parseSettings(raw: string | null, firstLang: Lang = DEFAULT_SETTINGS.lang): Settings {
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
    lang: isLang(o.lang) ? o.lang : firstLang,
    narrationVolume: clamp(num(o.narrationVolume, d.narrationVolume), 0, 1),
  }
}

function parseFeatures(v: unknown): Features {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out = { ...DEFAULT_FEATURES }
  for (const k of Object.keys(out) as (keyof Features)[]) if (typeof o[k] === 'boolean') out[k] = o[k]
  return out
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

/** `firstLang`: the language for a player with no saved choice yet (from the browser). */
export function loadSettings(storage: Storage, firstLang: Lang = DEFAULT_SETTINGS.lang): Settings {
  try {
    return parseSettings(storage.getItem(SETTINGS_KEY), firstLang)
  } catch {
    return { ...DEFAULT_SETTINGS, features: { ...DEFAULT_FEATURES }, style: { ...DEFAULT_STYLE }, lang: firstLang }
  }
}

export function saveSettings(storage: Storage, s: Settings): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: settings last this session only */
  }
}
