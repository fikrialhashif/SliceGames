import type { MapId } from '../settings'
import { SKILLS, type SkillId } from '../skills'
import type { WeatherId } from './weather'
import type { Wave } from '../npc/waves'
import type { Rect } from '../player/collision'

/**
 * Mode Cerita, "Segel Kota": the Architects built the cities on ancient runes to seal their power. Eco, the
 * voice of the runes in the player's hand, leads the way; every city that falls frees a rune, which becomes a
 * new skill. Four chapters on the four maps, then the epilogue and the player's choice.
 */

export type ChapterId = 1 | 2 | 3 | 4 | 5
/** A line in both languages (shown with `t(line.id, line.en)`). */
export type Line = { id: string; en: string }
export type Unlock = SkillId | 'lluvia'
export type EcoCue = 'firstFall' | 'ratio25' | 'ratio50' | 'combo10' | 'guards' | 'guardsDown' | 'wave3' | 'beforeBoss' | 'bossPhase2'
export type Ending = 'free' | 'seal'

export interface StoryGoal {
  /** share of the city destroyed, 0..1 */
  ratio?: number
  /** a combo this high, once */
  combo?: number
  /** every guard of the chapter down */
  guards?: boolean
  /** the battle won */
  battle?: boolean
}

export interface Chapter {
  id: ChapterId
  map: MapId
  title: Line
  weather?: WeatherId
  /** Lluvia Astral from the start */
  lluvia: boolean
  goal: StoryGoal
  /** what the chapter's end frees */
  unlocks: Unlock[]
  opening: Line[]
  closing: Line[]
  comments: Partial<Record<EcoCue, Line>>
  epilogue?: boolean
}

const L = (id: string, en: string): Line => ({ id, en })

export const ECO = 'Eco'

/** Chapter 3's guards: they come mid-chapter, in the storm. */
export const GUARD_WAVES: Wave[] = [{ boss: false, spawns: ['soldier', 'wolf', 'soldier', 'wolf', 'archer', 'soldier'] }]
/** The guards come once this much of the harbour is down. */
export const GUARDS_AT = 0.25

export const CHAPTERS: Chapter[] = [
  {
    id: 1,
    map: 'senja',
    title: L('Bisikan Pertama', 'The First Whisper'),
    lluvia: false,
    goal: { ratio: 0.4 },
    unlocks: ['hole'],
    opening: [
      L('Kau bisa mendengarku, Nak? Bagus… sudah berabad-abad tak ada yang bisa.', 'Can you hear me, child? Good… no one has for centuries.'),
      L('Namaku Eco. Aku setua rune-rune ini, dan kini aku tinggal di tanganmu.', 'My name is Eco. I am as old as these runes, and now I dwell in your hands.'),
      L('Di bawah kota ini, sebuah rune terkunci. Runtuhkan kotanya, dan rune itu akan bebas.', 'Beneath this city a rune lies locked. Bring the city down, and it will be free.'),
    ],
    closing: [
      L('Satu rune telah bebas. Terimalah hadiahnya, Nak.', 'One rune is free. Accept its gift, child.'),
      L('Ada kota lain yang tak pernah tidur. Ke sanalah kita pergi.', 'There is another city that never sleeps. That is where we go.'),
    ],
    comments: {
      firstFall: L('Kau rasakan itu? Itulah suara segel yang retak.', 'Do you feel it? That is the sound of the seal cracking.'),
      ratio25: L('Rune di bawah sana mulai menggeliat.', 'The rune down there begins to stir.'),
    },
  },
  {
    id: 2,
    map: 'neon',
    title: L('Kota yang Tak Tidur', 'The City That Never Sleeps'),
    lluvia: false,
    goal: { ratio: 0.5, combo: 10 },
    unlocks: ['lift', 'push'],
    opening: [
      L('Lampu-lampu ini menyala ratusan tahun, Nak. Bukan untuk menerangi, melainkan untuk mengunci.', 'These lights have burned for centuries, child. Not to light the way, but to lock it.'),
      L('Ada pesan di papan neon: "JANGAN BANGUNKAN YANG TERTIDUR."', 'A neon sign reads: "DO NOT WAKE WHAT SLEEPS."'),
      L('Hmm… pesan para Arsitek. Mereka selalu takut pada apa yang tak mereka pahami.', 'Hmm… the Architects’ message. They always feared what they could not understand.'),
    ],
    closing: [
      L('Dua rune telah bebas. Tulang-tulangku yang tua terasa… lebih utuh.', 'Two runes free. My old bones feel… more whole.'),
      L('Badai datang dari pelabuhan. Rune di sana sudah lama tak sabar.', 'A storm rises from the harbour. The rune there has waited too long.'),
    ],
    comments: {
      combo10: L('Dengar! Rune itu bernyanyi. Teruskan, Nak!', 'Listen! The rune is singing. Keep going, child!'),
      ratio50: L('Pesan di papan neon berubah… mataku yang tua tak sanggup membacanya.', 'The neon message has changed… my old eyes cannot read it.'),
    },
  },
  {
    id: 3,
    map: 'pelabuhan',
    title: L('Badai di Pelabuhan', 'Storm at the Harbour'),
    weather: 'storm',
    lluvia: false,
    goal: { ratio: 0.6, guards: true },
    unlocks: ['grieta'],
    opening: [
      L('Badai ini bukan cuaca biasa. Segelnya melemah, dan rune itu mengamuk.', 'This storm is no mere weather. The seal weakens, and the rune rages.'),
      L('Bergegaslah, sebelum badai meratakan semuanya tanpa kita.', 'Make haste, before the storm levels it all without us.'),
    ],
    closing: [
      L('Tiga rune telah bebas. Kini, gunakanlah kedua tanganmu.', 'Three runes free. Now, use both your hands.'),
      L('Semua jalan menuju satu tempat: tempat rune-rune pertama kali tertidur.', 'Every road leads to one place: where the runes first fell asleep.'),
    ],
    comments: {
      guards: L('Para Penjaga Segel… sudah lama sekali aku tak melihat mereka.', 'The Keepers of the Seal… it has been a long, long time.'),
      guardsDown: L('Mereka menyebutku berbahaya. Aku? Aku hanyalah gema seorang tua.', "They call me dangerous. Me? I'm only an old man's echo."),
      ratio50: L('Petir pun ikut membantu. Rune ini sudah lama menunggu.', 'Even the lightning helps us. This rune has waited long.'),
    },
  },
  {
    id: 4,
    map: 'reruntuhan',
    title: L('Gerbang Terakhir', 'The Last Gate'),
    lluvia: false,
    goal: { battle: true },
    unlocks: ['lluvia'],
    opening: [
      L('Di sinilah semuanya bermula. Aku… masih ingat tempat ini.', 'This is where it all began. I… still remember this place.'),
      L('Gerbang rune menyala. Ordo Penjaga Segel sudah menunggu.', 'The rune gates light up. The Order of the Seal is waiting.'),
      L('Mereka tak akan membiarkan kita lewat begitu saja, Nak.', 'They will not let us pass so easily, child.'),
    ],
    closing: [
      L('Raksasa Rune runtuh. Di bawahnya, rune terakhir bersinar.', 'The Rune Colossus falls. Beneath it, the last rune shines.'),
    ],
    comments: {
      wave3: L('Mereka bertarung seolah dunia bergantung pada ini.', 'They fight as if the world depends on it.'),
      beforeBoss: L('Rune terakhir memberimu segalanya. Panggillah langit!', 'The last rune gives you everything. Call down the sky!'),
      bossPhase2: L('Raksasa itu… dibuat untuk menahanku. Aku ingat sekarang.', 'That giant… was made to hold me. I remember now.'),
    },
  },
  {
    id: 5,
    map: 'reruntuhan',
    title: L('Gema yang Utuh', 'The Whole Echo'),
    lluvia: true,
    goal: {},
    unlocks: [],
    epilogue: true,
    opening: [
      L('Ukiran di batu menyala: pesan terakhir para Arsitek.', "Carvings in the stone light up: the Architects' last message."),
      L('"Kami tidak mengurung kejahatan. Kami mengurung kekuatan yang tak bisa berhenti."', '"We did not imprison evil. We imprisoned a power that cannot stop."'),
      L('"Jika kau membaca ini, pecahannya telah menemukanmu."', '"If you are reading this, its shard has found you."'),
      L('Pecahan… Jadi itulah aku selama ini.', 'A shard… So that is what I have been all along.'),
      L('Keputusan ada di tanganmu, Nak. Apa pun pilihanmu, terima kasih telah mendengarkan orang tua ini.', 'The choice is yours, child. Whatever you choose, thank you for listening to this old man.'),
    ],
    closing: [],
    comments: {},
  },
]

/** The two endings: what the cutscene says and the badge each gives. */
/** The very first story cutscene, read by the narrator. */
export const INTRO_LINES: Line[] = [
  L('Kota-kota ini berdiri di atas rune kuno yang tertidur.', 'These cities stand on ancient runes, fast asleep.'),
  L('Berabad-abad lamanya, tak seorang pun mendengar bisikannya.', 'For centuries, no one heard them whisper.'),
  L('Hingga suatu senja, rune-rune itu terbangun…', 'Until one dusk, the runes awoke…'),
  L('…dan memilihmu. Kini tanganmu memanggil energinya.', '…and chose you. Now your hands call on their power.'),
  L('Kota menunggu untuk diuji.', 'The city awaits its trial.'),
]

export const ENDINGS: Record<Ending, { title: Line; blurb: Line; lines: Line[] }> = {
  free: {
    title: L('Bebaskan rune terakhir', 'Free the last rune'),
    blurb: L('Eco kembali utuh. Kekuatan penuh, tapi kota-kota tak bisa dibangun lagi seperti dulu.', 'Eco becomes whole. Full power, but the cities can never be rebuilt as they were.'),
    lines: [
      L('Rune terakhir terlepas. Langit dipenuhi cahaya rune.', 'The last rune breaks free. The sky fills with rune light.'),
      L('Aku utuh kembali. Dunia ini akan berubah… bersama kita.', 'I am whole again. This world will change… together with us.'),
    ],
  },
  seal: {
    title: L('Segel kembali', 'Seal it again'),
    blurb: L('Kamu menjadi Penjaga Segel yang baru. Eco tertidur lagi, dan kota-kota dibangun ulang.', 'You become the new Keeper of the Seal. Eco sleeps again, and the cities are rebuilt.'),
    lines: [
      L('Kamu menutup segelnya. Kota-kota bangkit lagi dari cahaya.', 'You close the seal. The cities rise again out of light.'),
      L('Orang tua ini akan tidur lagi. Bangunkan aku bila dunia membutuhkanku.', 'This old man will sleep again. Wake me when the world needs me.'),
    ],
  },
}

export const chapter = (id: ChapterId): Chapter => CHAPTERS[id - 1]

const ORDER: SkillId[] = ['slice', 'gun', 'hole', 'lift', 'push', 'grieta']
const START: SkillId[] = ['slice', 'gun']

/** The skills on the bar when the chapter starts: the first two, plus everything earlier chapters freed. */
export function storySkills(id: ChapterId): SkillId[] {
  const got = new Set<SkillId>(START)
  for (const c of CHAPTERS) if (c.id < id) for (const u of c.unlocks) if (u !== 'lluvia') got.add(u)
  return ORDER.filter((s) => got.has(s))
}

export type GoalPart = { id: 'ratio' | 'combo' | 'guards' | 'battle'; text: Line; progress: number; goal: number; unit: string; done: boolean }
export interface GoalInput {
  ratio: number
  combo: number
  guards: { down: number; total: number } | null
  battle: { wave: number; total: number; won: boolean } | null
}

/** A chapter's goals as they are met (the best combo and guards down are kept). */
export class StoryGoals {
  private readonly goal: StoryGoal
  private bestCombo = 0
  private guardsDone = false

  constructor(goal: StoryGoal) {
    this.goal = goal
  }

  update(i: GoalInput): { done: boolean; parts: GoalPart[] } {
    this.bestCombo = Math.max(this.bestCombo, i.combo)
    const parts: GoalPart[] = []
    const g = this.goal
    if (g.ratio !== undefined) {
      const goal = Math.round(g.ratio * 100)
      const progress = Math.min(goal, Math.floor(i.ratio * 100 + 1e-6))
      parts.push({ id: 'ratio', text: L(`Hancurkan ${goal}% kota`, `Destroy ${goal}% of the city`), progress, goal, unit: '%', done: i.ratio >= g.ratio })
    }
    if (g.combo !== undefined) {
      const progress = Math.min(g.combo, this.bestCombo)
      parts.push({ id: 'combo', text: L(`Capai combo ×${g.combo}`, `Reach a ×${g.combo} combo`), progress, goal: g.combo, unit: '', done: this.bestCombo >= g.combo })
    }
    if (g.guards) {
      const total = i.guards?.total ?? GUARD_WAVES[0].spawns.length
      const down = Math.min(total, i.guards?.down ?? 0)
      if (i.guards && down >= total && total > 0) this.guardsDone = true
      parts.push({ id: 'guards', text: L('Kalahkan para Penjaga Segel', 'Defeat the Keepers of the Seal'), progress: this.guardsDone ? total : down, goal: total, unit: '', done: this.guardsDone })
    }
    if (g.battle) {
      const total = i.battle?.total ?? 6
      const won = i.battle?.won ?? false
      const progress = won ? total : Math.max(0, Math.min(total, (i.battle?.wave ?? 1) - 1))
      parts.push({ id: 'battle', text: L('Kalahkan 5 gelombang + Raksasa Rune', 'Beat 5 waves + the Rune Colossus'), progress, goal: total, unit: '', done: won })
    }
    return { done: parts.length > 0 && parts.every((p) => p.done), parts }
  }
}

/** Eco's remarks during play: each cue at most once per chapter. */
export class EcoCues {
  private readonly lines: Partial<Record<EcoCue, Line>>
  private readonly said = new Set<EcoCue>()

  constructor(c: Chapter) {
    this.lines = c.comments
  }

  fire(cue: EcoCue): Line | null {
    const l = this.lines[cue]
    if (!l || this.said.has(cue)) return null
    this.said.add(cue)
    return l
  }
}

// Progress: which chapters are done, best scores, the ending chosen.
type Store = Pick<Storage, 'getItem' | 'setItem'>
export const STORY_KEY = 'tebas-jari.story'

export interface StoryProgress {
  cleared: ChapterId[]
  scores: Partial<Record<ChapterId, number>>
  /** the last ending chosen */
  ending: Ending | null
  /** every ending seen */
  endings: Ending[]
}

export const emptyStory = (): StoryProgress => ({ cleared: [], scores: {}, ending: null, endings: [] })
const isChapter = (v: unknown): v is ChapterId => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5
const isEnding = (v: unknown): v is Ending => v === 'free' || v === 'seal'

export function loadStory(s: Store): StoryProgress {
  const p = emptyStory()
  try {
    const raw = JSON.parse(s.getItem(STORY_KEY) ?? 'null') as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object') return p
    if (Array.isArray(raw.cleared)) p.cleared = [...new Set(raw.cleared.filter(isChapter))].sort()
    if (raw.scores && typeof raw.scores === 'object') {
      for (const [k, v] of Object.entries(raw.scores as Record<string, unknown>)) {
        const id = Number(k)
        if (isChapter(id) && typeof v === 'number' && Number.isFinite(v) && v >= 0) p.scores[id] = Math.round(v)
      }
    }
    if (isEnding(raw.ending)) p.ending = raw.ending
    if (Array.isArray(raw.endings)) p.endings = [...new Set(raw.endings.filter(isEnding))]
  } catch {
    return emptyStory()
  }
  return p
}

export function saveStory(s: Store, p: StoryProgress): void {
  try {
    s.setItem(STORY_KEY, JSON.stringify(p))
  } catch {
    /* storage unavailable */
  }
}

export const chapterUnlocked = (p: StoryProgress, id: ChapterId): boolean => id === 1 || p.cleared.includes((id - 1) as ChapterId)

/** Chapter `id` was finished with `score`: mark it, keep the best score. */
export function completeChapter(p: StoryProgress, id: ChapterId, score: number): void {
  if (!p.cleared.includes(id)) p.cleared = [...p.cleared, id].sort() as ChapterId[]
  p.scores[id] = Math.max(p.scores[id] ?? 0, Math.round(score))
}

/** The epilogue's choice was made. */
export function chooseEnding(p: StoryProgress, e: Ending): void {
  p.ending = e
  if (!p.endings.includes(e)) p.endings = [...p.endings, e]
  if (!p.cleared.includes(5)) p.cleared = [...p.cleared, 5 as ChapterId].sort() as ChapterId[]
}

/** What an unlock is called on screen (the spell names stay Spanish in both languages). */
export function unlockLabel(u: Unlock): string {
  return u === 'lluvia' ? 'Lluvia Astral' : (SKILLS.find((s) => s.id === u)?.label ?? u)
}

/** Where chapter 3's guards come from: points on a ring `radius` m around the start, clear of buildings (all of them if none is). */
export function guardGates(rects: readonly Rect[], radius = 30, count = 16): { x: number; z: number }[] {
  const ring = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    return { x: Math.sin(a) * radius, z: -Math.cos(a) * radius }
  })
  const m = 2
  const clear = ring.filter((p) => !rects.some((r) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m))
  return clear.length ? clear : ring
}

/** Every line the narrator reads aloud (for the recorded voice files), each once. */
export function narrationLines(): Line[] {
  const all: Line[] = [...INTRO_LINES]
  for (const c of CHAPTERS) all.push(...c.opening, ...c.closing, ...Object.values(c.comments).filter((l): l is Line => !!l))
  for (const e of Object.values(ENDINGS)) all.push(...e.lines)
  const seen = new Set<string>()
  return all.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)))
}
