import { MAPS, type MapId } from '../settings'
import { type Ending, loadStory } from './story'
import { CHALLENGE_DURATIONS, loadChallengeBest } from './challenge'
import { loadMissions, MissionBook, MISSIONS } from './missions'
import type { SkillId } from '../skills'
import type { MissionEvent } from './missions'
import { WEATHERS, type WeatherId } from './weather'
import { LESSONS, loadTraining } from './training'
import { t } from '../i18n'

type SpellKey = SkillId | 'combo' | 'offering' | 'astral'

/** Totals over every session and map (saved). */
export type LifeData = {
  buildings: number
  trees: number
  cars: number
  casts: Record<SpellKey, number>
  bestCombo: number
  /** Most things hit by one Corte Arcano stroke. */
  bestCut: number
  /** Most buildings brought down by one Vacío Eterno. */
  bestHole: number
  /** Most things knocked down by one Grieta Abisal. */
  bestGrieta: number
  /** Best destruction in one city, percent. */
  bestRatio: number
  alarms: number
  playS: number
  /** 1 once all five skills were used in one session. */
  allSkills: number
  /** Things brought down by lightning. */
  stormKnocks: number
  /** Things brought down at night. */
  nightKnocks: number
  /** Weathers played in, one bit each (in WEATHERS order). */
  weathers: number
  /** Reruntuhan Rune: enemies knocked out, battles won, battles won on Hard. */
  defeats: number
  wins: number
  hardWins: number
}

const emptyCasts = (): Record<SpellKey, number> => ({ slice: 0, gun: 0, hole: 0, lift: 0, push: 0, grieta: 0, combo: 0, offering: 0, astral: 0 })
const emptyLife = (): LifeData => ({ buildings: 0, trees: 0, cars: 0, casts: emptyCasts(), bestCombo: 0, bestCut: 0, bestHole: 0, bestGrieta: 0, bestRatio: 0, alarms: 0, playS: 0, allSkills: 0, stormKnocks: 0, nightKnocks: 0, weathers: 0, defeats: 0, wins: 0, hardWins: 0 })
const SKILL_IDS: readonly SkillId[] = ['slice', 'gun', 'hole', 'lift', 'push', 'grieta']

/** Lifetime totals, fed the same events as the missions. */
export class LifeStats {
  readonly data: LifeData
  dirty = false
  private readonly usedNow = new Set<SkillId>()

  constructor(saved?: Partial<LifeData>) {
    const d = emptyLife()
    for (const k of Object.keys(d) as (keyof LifeData)[]) {
      const v = saved?.[k]
      if (k === 'casts') continue
      if (typeof v === 'number' && Number.isFinite(v)) (d[k] as number) = v
    }
    for (const k of Object.keys(d.casts) as SpellKey[]) {
      const v = saved?.casts?.[k]
      if (typeof v === 'number' && Number.isFinite(v)) d.casts[k] = v
    }
    this.data = d
  }

  feed(e: MissionEvent): void {
    const d = this.data
    this.dirty = true
    if (e.type === 'knock') {
      if (e.kind === 'building' || e.kind === 'apartment') d.buildings++
      else if (e.kind === 'tree') d.trees++
      else if (e.kind === 'car') d.cars++
      if (e.by === 'storm') d.stormKnocks++
      if (e.night) d.nightKnocks++
    } else if (e.type === 'cast') {
      d.casts[e.spell]++
      if ((SKILL_IDS as readonly string[]).includes(e.spell)) this.usedNow.add(e.spell as SkillId)
      if (this.usedNow.size === SKILL_IDS.length) d.allSkills = 1
    } else if (e.type === 'combo') d.bestCombo = Math.max(d.bestCombo, e.count)
    else if (e.type === 'cut') d.bestCut = Math.max(d.bestCut, e.things)
    else if (e.type === 'hole') d.bestHole = Math.max(d.bestHole, e.buildings)
    else if (e.type === 'grieta') d.bestGrieta = Math.max(d.bestGrieta, e.things)
    else if (e.type === 'ratio') d.bestRatio = Math.max(d.bestRatio, Math.floor(e.ratio * 100))
    else if (e.type === 'alarm') d.alarms++
    else if (e.type === 'defeat') d.defeats++
    else if (e.type === 'victory') {
      d.wins++
      if (e.difficulty === 'hard') d.hardWins++
    }
  }

  playedWeather(w: WeatherId): void {
    this.data.weathers |= 1 << WEATHERS.findIndex((x) => x.id === w)
    this.dirty = true
  }

  tick(dt: number): void {
    this.data.playS += dt
    this.dirty = true
  }
}

/** What badges are judged on. */
export type BadgeContext = {
  life: LifeStats
  missionStars: Record<MapId, { stars: number; total: number }>
  /** Best timed-challenge score on any map and length. */
  challengeTop: number
  /** Training lessons passed (out of LESSONS). */
  trainingPassed: number
  /** Story endings seen. */
  storyEndings?: Ending[]
}

export type BadgeTier = 'bronze' | 'silver' | 'gold'

export type BadgeDef = {
  id: string
  name: string
  text: string
  tier: BadgeTier
  /** SVG content for a 24×24 line icon. */
  icon: string
  goal: number
  value: (c: BadgeContext) => number
}

const ICON = {
  building: '<path d="M5 21V5l7-2v18M12 8l7 2v11M3 21h18M8 8h1M8 12h1M8 16h1M15 13h1M15 17h1"/>',
  tower: '<path d="M8 21V3h8v18M4 21h16M11 7h2M11 11h2M11 15h2"/><path d="M12 3V1"/>',
  crown: '<path d="M3 18 5 7l4.5 5L12 5l2.5 7L19 7l2 11ZM4 21h16"/>',
  tree: '<path d="M12 3 6 12h3l-4 6h14l-4-6h3ZM12 18v3"/>',
  car: '<path d="M3 16v-3l2-5h14l2 5v3ZM3 16h18M7 16v2M17 16v2"/><circle cx="7.5" cy="13" r="1"/><circle cx="16.5" cy="13" r="1"/>',
  wreck: '<path d="M3 17l3-6h8l3 3h4v3ZM6 17v2M17 17v2M9 7l2 2M14 5l-1 3M17 8l-2 1"/>',
  blade: '<path d="M4 20 18 6l2-2M4 20l3-1M14 4l6 6M9 15l-2-2"/>',
  bolt: '<path d="M13 2 5 13h6l-1 9 8-12h-6Z"/>',
  vortex: '<path d="M12 12m-2 0a2 2 0 1 0 4 0a4 4 0 1 0-8 0a6 6 0 1 0 12 0a8 8 0 1 0-16 0"/>',
  twin: '<path d="M4 18 10 6l3 6M14 18l6-12M9 14h12"/>',
  offering: '<path d="M12 3v8M8 7l4 4 4-4M4 15c2 4 14 4 16 0M7 19h10"/>',
  hand: '<path d="M7 12V5a1.5 1.5 0 0 1 3 0v6M10 10V3.5a1.5 1.5 0 0 1 3 0V10M13 10V5a1.5 1.5 0 0 1 3 0v7M16 11a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-2.5-4a1.5 1.5 0 0 1 2.5-1.5L7 13"/>',
  chain: '<path d="M9 15 15 9M10 6l1-1a4 4 0 0 1 6 6l-1 1M14 18l-1 1a4 4 0 0 1-6-6l1-1"/>',
  flame: '<path d="M12 21a6 6 0 0 1-6-6c0-4 3-5 3-9 3 2 4 4 4 6 1-1 2-2 2-4 2 2 3 4 3 7a6 6 0 0 1-6 6Z"/>',
  slashes: '<path d="M4 18 16 6M8 20 20 8M3 12l7-7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10Z"/><path d="M17 3v2M16 4h2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9"/>',
  siren: '<path d="M6 18v-6a6 6 0 0 1 12 0v6M4 18h16v3H4ZM12 2v2M3 7l1.5 1M21 7l-1.5 1"/>',
  star: '<path d="M12 2l2.6 6.6L21 9.3l-5 4.4 1.6 6.9L12 17l-5.6 3.6L8 13.7 3 9.3l6.4-.7Z"/><path d="M4 22l3-3M20 22l-3-3"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 14a8 8 0 0 0 16 0M4 14l-1.5 1.5M20 14l1.5 1.5"/>',
  storm: '<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1A3.5 3.5 0 0 1 17 15Z"/><path d="M12 13l-2 4h3l-2 4"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0Z"/><path d="M12 12v6a2 2 0 0 1-4 0M12 3V2"/>',
  owl: '<path d="M5 20V9a7 7 0 0 1 14 0v11Z"/><circle cx="9.5" cy="10" r="2"/><circle cx="14.5" cy="10" r="2"/><path d="M11.5 13.5 12 15l.5-1.5M5 5l2 2M19 5l-2 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="M17 7l4-4M18 3h3v3"/>',
  orb: '<circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.5"/><path d="M3 7v10M21 7v10M12 3v2M12 19v2M5.5 5.5 7 7M17 17l1.5 1.5"/>',
  rune: '<path d="M4 21V9a8 8 0 0 1 16 0v12M2 21h20"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5v7M9.5 12h5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/><path d="M8 12l3 3 5-6"/>',
  sword: '<path d="M14.5 3H21v6.5L10 20.5l-6.5-6.5ZM6 13l5 5M3 21l3-3M7.5 16.5 4 20"/>',
  all: '<circle cx="12" cy="5" r="2"/><circle cx="19" cy="10" r="2"/><circle cx="16" cy="19" r="2"/><circle cx="8" cy="19" r="2"/><circle cx="5" cy="10" r="2"/>',
}

const bits = (n: number) => {
  let c = 0
  for (let x = n; x; x &= x - 1) c++
  return c
}
const life = (pick: (d: LifeData) => number) => (c: BadgeContext) => pick(c.life.data)
type Txt = readonly [id: string, en: string]
const badge = (id: string, name: Txt, text: Txt, tier: BadgeTier, icon: keyof typeof ICON, goal: number, value: (c: BadgeContext) => number): BadgeDef => ({
  id,
  get name() {
    return t(...name)
  },
  get text() {
    return t(...text)
  },
  tier,
  icon: ICON[icon],
  goal,
  value,
})

/** Every badge, in the order shown. */
export const BADGES: BadgeDef[] = [
  badge('buildings-50', ['Peruntuh Pemula', 'Rookie Wrecker'], ['Robohkan 50 gedung', 'Knock down 50 buildings'], 'bronze', 'building', 50, life((d) => d.buildings)),
  badge('buildings-250', ['Peruntuh Kota', 'City Wrecker'], ['Robohkan 250 gedung', 'Knock down 250 buildings'], 'silver', 'tower', 250, life((d) => d.buildings)),
  badge('buildings-1000', ['Peruntuh Legenda', 'Legendary Wrecker'], ['Robohkan 1.000 gedung', 'Knock down 1,000 buildings'], 'gold', 'crown', 1000, life((d) => d.buildings)),
  badge('trees-100', ['Penebang Taman', 'Park Feller'], ['Robohkan 100 pohon', 'Knock down 100 trees'], 'bronze', 'tree', 100, life((d) => d.trees)),
  badge('cars-50', ['Pemburu Mobil', 'Car Hunter'], ['Robohkan 50 mobil', 'Knock down 50 cars'], 'bronze', 'car', 50, life((d) => d.cars)),
  badge('cars-300', ['Rongsok Massal', 'Mass Scrapyard'], ['Robohkan 300 mobil', 'Knock down 300 cars'], 'silver', 'wreck', 300, life((d) => d.cars)),
  badge('alarms-25', ['Paduan Sirene', 'Siren Choir'], ['Bunyikan 25 alarm mobil', 'Set off 25 car alarms'], 'bronze', 'siren', 25, life((d) => d.alarms)),
  badge('slice-200', ['Ahli Corte', 'Corte Expert'], ['Pakai Corte Arcano 200 kali', 'Cast Corte Arcano 200 times'], 'silver', 'blade', 200, life((d) => d.casts.slice)),
  badge('gun-500', ['Badai Ígnea', 'Ígnea Storm'], ['Tembakkan Bala Ígnea 500 kali', 'Fire Bala Ígnea 500 times'], 'silver', 'bolt', 500, life((d) => d.casts.gun)),
  badge('hole-50', ['Penguasa Vacío', 'Vacío Master'], ['Buka Vacío Eterno 50 kali', 'Open Vacío Eterno 50 times'], 'silver', 'vortex', 50, life((d) => d.casts.hole)),
  badge('lift-100', ['Tangan Lumen', 'Lumen Hands'], ['Angkat 100 benda dengan Alzar Lumen', 'Lift 100 objects with Alzar Lumen'], 'bronze', 'hand', 100, life((d) => d.casts.lift)),
  badge('ganda-25', ['Dalang Mantra', 'Spell Weaver'], ['Lakukan Mantra Ganda 25 kali', 'Cast Mantra Ganda 25 times'], 'silver', 'twin', 25, life((d) => d.casts.combo)),
  badge('offering-20', ['Ofrenda Setia', 'Faithful Ofrenda'], ['Lempar 20 benda ke Vacío', 'Throw 20 objects into the Vacío'], 'bronze', 'offering', 20, life((d) => d.casts.offering)),
  badge('astral-10', ['Pemanggil Bintang', 'Star Caller'], ['Panggil Lluvia Astral 10 kali', 'Call Lluvia Astral 10 times'], 'gold', 'star', 10, life((d) => d.casts.astral)),
  badge('all-skills', ['Serba Bisa', 'Jack of All Spells'], ['Pakai keenam mantra dalam satu permainan', 'Use all six spells in one game'], 'bronze', 'all', 1, life((d) => d.allSkills)),
  badge('grieta-8', ['Retakan Agung', 'Great Rift'], ['Robohkan 8 benda dengan satu Grieta Abisal', 'Knock down 8 objects with one Grieta Abisal'], 'gold', 'orb', 8, life((d) => d.bestGrieta)),
  badge('combo-20', ['Rantai Dua Puluh', 'Chain of Twenty'], ['Capai combo 20', 'Reach a 20 combo'], 'bronze', 'chain', 20, life((d) => d.bestCombo)),
  badge('combo-40', ['Rantai Api', 'Chain of Fire'], ['Capai combo 40', 'Reach a 40 combo'], 'gold', 'flame', 40, life((d) => d.bestCombo)),
  badge('cut-6', ['Satu Tebasan', 'One Cut'], ['Satu tebasan Corte Arcano mengenai 6 benda', 'Hit 6 objects with one Corte Arcano cut'], 'silver', 'slashes', 6, life((d) => d.bestCut)),
  badge('hole-6', ['Lubang Rakus', 'Greedy Hole'], ['Robohkan 6 gedung dengan satu Vacío Eterno', 'Knock down 6 buildings with one Vacío Eterno'], 'gold', 'vortex', 6, life((d) => d.bestHole)),
  badge('ratio-90', ['Kota Rata', 'Flattened City'], ['Hancurkan 90% satu kota', 'Destroy 90% of one city'], 'bronze', 'flag', 90, life((d) => d.bestRatio)),
  badge('senja-done', ['Senja Tuntas', 'Dusk Complete'], ['Selesaikan semua misi Kota Senja', 'Finish every Dusk City mission'], 'gold', 'sun', MISSIONS.senja.length, (c) => c.missionStars.senja.stars),
  badge('neon-done', ['Neon Tuntas', 'Neon Complete'], ['Selesaikan semua misi Kota Neon', 'Finish every Neon City mission'], 'gold', 'moon', MISSIONS.neon.length, (c) => c.missionStars.neon.stars),
  badge('pelabuhan-done', ['Pelabuhan Tuntas', 'Harbor Complete'], ['Selesaikan semua misi Kota Pelabuhan', 'Finish every Harbor City mission'], 'gold', 'anchor', MISSIONS.pelabuhan.length, (c) => c.missionStars.pelabuhan.stars),
  badge('reruntuhan-done', ['Reruntuhan Tuntas', 'Ruins Complete'], ['Selesaikan semua misi Reruntuhan Rune', 'Finish every Rune Ruins mission'], 'gold', 'rune', MISSIONS.reruntuhan.length, (c) => c.missionStars.reruntuhan.stars),
  badge('battle-win', ['Penjaga Lembah', 'Valley Warden'], ['Menangkan pertempuran di Reruntuhan Rune', 'Win the battle at Rune Ruins'], 'silver', 'shield', 1, life((d) => d.wins)),
  badge('battle-hard', ['Penakluk Raksasa', 'Colossus Breaker'], ['Menangkan pertempuran di tingkat Sulit', 'Win the battle on Hard'], 'gold', 'crown', 1, life((d) => d.hardWins)),
  badge('story-free', ['Gema yang Utuh', 'The Whole Echo'], ['Bebaskan rune terakhir di akhir Mode Cerita', 'Free the last rune at the end of Story Mode'], 'gold', 'rune', 1, (c) => (c.storyEndings?.includes('free') ? 1 : 0)),
  badge('story-seal', ['Penjaga Baru', 'New Keeper'], ['Segel kembali rune terakhir di akhir Mode Cerita', 'Seal the last rune again at the end of Story Mode'], 'gold', 'shield', 1, (c) => (c.storyEndings?.includes('seal') ? 1 : 0)),
  badge('defeat-200', ['Pemburu Monster', 'Monster Hunter'], ['Kalahkan 200 musuh', 'Defeat 200 enemies'], 'silver', 'sword', 200, life((d) => d.defeats)),
  badge('challenge-10k', ['Pacu Waktu', 'Race the Clock'], ['Dapatkan 10.000 poin di Tantangan Waktu', 'Score 10,000 points in a Time Challenge'], 'silver', 'clock', 10000, (c) => c.challengeTop),
  badge('storm-25', ['Penunggang Badai', 'Storm Rider'], ['Biarkan petir merobohkan 25 benda', 'Let lightning knock down 25 objects'], 'silver', 'storm', 25, life((d) => d.stormKnocks)),
  badge('night-300', ['Penjaga Malam', 'Night Watch'], ['Robohkan 300 benda saat malam', 'Knock down 300 objects at night'], 'silver', 'owl', 300, life((d) => d.nightKnocks)),
  badge('weather-all', ['Pengamat Langit', 'Sky Watcher'], ['Main di kelima cuaca', 'Play in all five weathers'], 'bronze', 'umbrella', WEATHERS.length, life((d) => bits(d.weathers))),
  badge('training-done', ['Lulus Latihan', 'Training Graduate'], ['Lulus semua pelajaran di Ruang Latihan', 'Pass every lesson in the Training Room'], 'bronze', 'target', LESSONS.length, (c) => c.trainingPassed),
  badge('play-60m', ['Maraton', 'Marathon'], ['Bermain total 60 menit', 'Play for 60 minutes in total'], 'silver', 'hourglass', 3600, life((d) => Math.floor(d.playS))),
]

export type BadgeView = { id: string; name: string; text: string; tier: BadgeTier; icon: string; earned: boolean; progress: number; goal: number }

/** Which badges are earned (saved), and checking for new ones. */
export class BadgeBook {
  private readonly got: Set<string>
  dirty = false

  constructor(saved: string[] = []) {
    const known = new Set(BADGES.map((b) => b.id))
    this.got = new Set(saved.filter((id) => known.has(id)))
  }

  get earned(): number {
    return this.got.size
  }

  get ids(): string[] {
    return [...this.got]
  }

  /** Badges newly earned in `c` (each only once). */
  check(c: BadgeContext): BadgeDef[] {
    const fresh = BADGES.filter((b) => !this.got.has(b.id) && b.value(c) >= b.goal)
    for (const b of fresh) this.got.add(b.id)
    if (fresh.length) this.dirty = true
    return fresh
  }

  view(c: BadgeContext): BadgeView[] {
    return BADGES.map((b) => ({
      id: b.id,
      name: b.name,
      text: b.text,
      tier: b.tier,
      icon: b.icon,
      earned: this.got.has(b.id),
      progress: Math.min(b.goal, Math.floor(b.value(c))),
      goal: b.goal,
    }))
  }
}

const LIFE_KEY = 'tebas-jari.life'
const BADGES_KEY = 'tebas-jari.badges'

export function loadLife(s: Pick<Storage, 'getItem'>): Partial<LifeData> {
  try {
    const o = JSON.parse(s.getItem(LIFE_KEY) ?? 'null') as unknown
    return o && typeof o === 'object' ? (o as Partial<LifeData>) : {}
  } catch {
    return {}
  }
}

export function saveLife(s: Pick<Storage, 'setItem'>, l: LifeStats): void {
  try {
    s.setItem(LIFE_KEY, JSON.stringify(l.data))
    l.dirty = false
  } catch {
    /* storage unavailable */
  }
}

export function loadBadges(s: Pick<Storage, 'getItem'>): string[] {
  try {
    const o = JSON.parse(s.getItem(BADGES_KEY) ?? '[]') as unknown
    return Array.isArray(o) ? o.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function saveBadges(s: Pick<Storage, 'setItem'>, b: BadgeBook): void {
  try {
    s.setItem(BADGES_KEY, JSON.stringify(b.ids))
    b.dirty = false
  } catch {
    /* storage unavailable */
  }
}

/** Badge context from saved progress; `live` replaces a map's saved missions with the book in play. */
export function readBadgeContext(s: Pick<Storage, 'getItem'>, life: LifeStats, live?: MissionBook): BadgeContext {
  const missionStars = {} as BadgeContext['missionStars']
  let challengeTop = 0
  for (const m of MAPS) {
    const b = live?.map === m.id ? live : new MissionBook(m.id, loadMissions(s, m.id))
    missionStars[m.id] = { stars: b.stars, total: b.total }
    for (const sec of CHALLENGE_DURATIONS) challengeTop = Math.max(challengeTop, loadChallengeBest(s, m.id, sec))
  }
  return { life, missionStars, challengeTop, trainingPassed: loadTraining(s).length, storyEndings: loadStory(s as Pick<Storage, 'getItem' | 'setItem'>).endings }
}

/** Stars over all maps and earned badges, for unlocking colours. */
export function readStyleProgress(s: Pick<Storage, 'getItem'>): { stars: number; badges: Set<string> } {
  let stars = 0
  for (const m of MAPS) stars += new MissionBook(m.id, loadMissions(s, m.id)).stars
  return { stars, badges: new Set(loadBadges(s)) }
}
