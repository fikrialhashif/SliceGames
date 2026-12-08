import type { MapId } from '../settings'
import type { SkillId } from '../skills'

/** Missions shown (and counting) at once. */
export const ACTIVE_MISSIONS = 3

/** What a knock-down was done with: a skill, the Mantra Ganda combo, or plain physics. */
export type KnockSource = SkillId | 'combo' | 'astral' | 'physics' | 'storm' | 'stomp'

/** Things that happen in a city, fed to the mission book. */
export type MissionEvent =
  | { type: 'knock'; kind: string; by: KnockSource; night?: boolean }
  | { type: 'cast'; spell: SkillId | 'combo' | 'offering' | 'astral' }
  | { type: 'combo'; count: number }
  | { type: 'score'; score: number }
  | { type: 'ratio'; ratio: number }
  /** One Corte Arcano stroke hit this many things. */
  | { type: 'cut'; things: number }
  /** One Vacío Eterno knocked down this many buildings by the time it blew. */
  | { type: 'hole'; buildings: number }
  | { type: 'alarm' }

export type MissionDef = {
  id: string
  text: string
  goal: number
  /** Points added to the city's score when done. */
  bonus: number
  /** 'sum' adds up over time; 'peak' keeps the best single value. */
  measure: 'sum' | 'peak'
  /** Shown after the numbers ('%' for destruction). */
  unit?: string
  /** How much an event counts for this mission (0: not at all). */
  count: (e: MissionEvent) => number
}

const isBuilding = (k: string) => k === 'building' || k === 'apartment'

const knock = (id: string, text: string, goal: number, bonus: number, what: (k: string) => boolean, by?: KnockSource): MissionDef => ({
  id,
  text,
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'knock' && what(e.kind) && (!by || e.by === by) ? 1 : 0),
})
const cast = (id: string, text: string, goal: number, bonus: number, spell: SkillId | 'combo' | 'offering'): MissionDef => ({
  id,
  text,
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'cast' && e.spell === spell ? 1 : 0),
})
const peak = (id: string, text: string, goal: number, bonus: number, value: (e: MissionEvent) => number): MissionDef => ({ id, text, goal, bonus, measure: 'peak', count: value })
const comboOf = (e: MissionEvent) => (e.type === 'combo' ? e.count : 0)
const scoreOf = (e: MissionEvent) => (e.type === 'score' ? e.score : 0)
const ratioOf = (e: MissionEvent) => (e.type === 'ratio' ? Math.floor(e.ratio * 100) : 0)
const cutOf = (e: MissionEvent) => (e.type === 'cut' ? e.things : 0)
const holeOf = (e: MissionEvent) => (e.type === 'hole' ? e.buildings : 0)
const alarms = (id: string, goal: number, bonus: number): MissionDef => ({
  id,
  text: `Bunyikan ${goal} alarm mobil`,
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'alarm' ? 1 : 0),
})

/** Each map's missions, in the order they become active. */
export const MISSIONS: Record<MapId, MissionDef[]> = {
  senja: [
    knock('senja-trees', 'Robohkan 10 pohon', 10, 500, (k) => k === 'tree'),
    knock('senja-slice-buildings', 'Potong 3 gedung dengan Corte Arcano', 3, 800, isBuilding, 'slice'),
    peak('senja-combo10', 'Capai combo 10', 10, 800, comboOf),
    knock('senja-cars', 'Robohkan 5 mobil', 5, 600, (k) => k === 'car'),
    cast('senja-offering', 'Lempar 2 benda ke Vacío (Ofrenda al Vacío)', 2, 1200, 'offering'),
    { ...peak('senja-half', 'Hancurkan 50% kota dalam satu permainan', 50, 1500, ratioOf), unit: '%' },
    alarms('senja-alarms', 2, 600),
    peak('senja-cut4', 'Satu tebasan Corte Arcano mengenai 4 benda', 4, 1500, cutOf),
    cast('senja-ganda', 'Lakukan Mantra Ganda', 1, 1000, 'combo'),
    peak('senja-score', 'Dapatkan 8.000 poin dalam satu permainan', 8000, 1500, scoreOf),
    knock('senja-gun-buildings', 'Robohkan 5 gedung dengan Bala Ígnea', 5, 1200, isBuilding, 'gun'),
    peak('senja-hole3', 'Robohkan 3 gedung dengan satu Vacío Eterno', 3, 2000, holeOf),
  ],
  neon: [
    knock('neon-buildings', 'Robohkan 5 gedung', 5, 500, isBuilding),
    knock('neon-cars', 'Robohkan 8 mobil', 8, 600, (k) => k === 'car'),
    cast('neon-gun', 'Tembakkan Bala Ígnea 20 kali', 20, 500, 'gun'),
    peak('neon-combo15', 'Capai combo 15', 15, 1000, comboOf),
    knock('neon-push', 'Robohkan 10 benda dengan Golpe Ventis', 10, 1000, () => true, 'push'),
    alarms('neon-alarms', 3, 800),
    cast('neon-lift', 'Angkat 5 benda dengan Alzar Lumen', 5, 600, 'lift'),
    { ...peak('neon-ratio', 'Hancurkan 60% kota dalam satu permainan', 60, 1800, ratioOf), unit: '%' },
    cast('neon-ganda', 'Lakukan 3× Mantra Ganda', 3, 1500, 'combo'),
    peak('neon-cut5', 'Satu tebasan Corte Arcano mengenai 5 benda', 5, 1800, cutOf),
    peak('neon-score', 'Dapatkan 12.000 poin dalam satu permainan', 12000, 2000, scoreOf),
    peak('neon-hole4', 'Robohkan 4 gedung dengan satu Vacío Eterno', 4, 2500, holeOf),
  ],
  pelabuhan: [
    knock('pelabuhan-containers', 'Robohkan 6 tumpukan kontainer', 6, 600, (k) => k === 'container'),
    knock('pelabuhan-buildings', 'Robohkan 5 gedung atau gudang', 5, 600, isBuilding),
    peak('pelabuhan-combo12', 'Capai combo 12', 12, 900, comboOf),
    knock('pelabuhan-ship', 'Tenggelamkan 1 kapal', 1, 1200, (k) => k === 'ship'),
    knock('pelabuhan-crane', 'Robohkan 1 derek pelabuhan', 1, 1200, (k) => k === 'crane'),
    knock('pelabuhan-gun-containers', 'Robohkan 4 kontainer dengan Bala Ígnea', 4, 1000, (k) => k === 'container', 'gun'),
    cast('pelabuhan-lift', 'Angkat 4 benda dengan Alzar Lumen', 4, 700, 'lift'),
    { ...peak('pelabuhan-ratio', 'Hancurkan 55% kota dalam satu permainan', 55, 1700, ratioOf), unit: '%' },
    knock('pelabuhan-ships3', 'Tenggelamkan 3 kapal', 3, 2000, (k) => k === 'ship'),
    peak('pelabuhan-cut4', 'Satu tebasan Corte Arcano mengenai 4 benda', 4, 1600, cutOf),
    peak('pelabuhan-score', 'Dapatkan 10.000 poin dalam satu permainan', 10000, 1800, scoreOf),
    knock('pelabuhan-cranes3', 'Robohkan ketiga derek pelabuhan', 3, 2500, (k) => k === 'crane'),
  ],
}

export type SavedMissions = { done: string[]; progress: Record<string, number> }
export type MissionView = { id: string; text: string; progress: number; goal: number; bonus: number; unit: string }

/** A map's missions: which are done, how far the rest are, and which three count now. */
export class MissionBook {
  readonly map: MapId
  private readonly defs: MissionDef[]
  private readonly done: Set<string>
  private readonly progress: Map<string, number>
  /** Changed since the last save. */
  dirty = false

  constructor(map: MapId, saved: SavedMissions = { done: [], progress: {} }) {
    this.map = map
    this.defs = MISSIONS[map]
    const known = new Set(this.defs.map((d) => d.id))
    this.done = new Set(saved.done.filter((id) => known.has(id)))
    this.progress = new Map(Object.entries(saved.progress).filter(([id, v]) => known.has(id) && Number.isFinite(v)))
  }

  get stars(): number {
    return this.done.size
  }

  get total(): number {
    return this.defs.length
  }

  get active(): MissionView[] {
    return this.defs
      .filter((d) => !this.done.has(d.id))
      .slice(0, ACTIVE_MISSIONS)
      .map((d) => ({ id: d.id, text: d.text, progress: Math.min(d.goal, this.progressOf(d.id)), goal: d.goal, bonus: d.bonus, unit: d.unit ?? '' }))
  }

  progressOf(id: string): number {
    return this.progress.get(id) ?? 0
  }

  /** Count an event toward the active missions; returns the ones it finished. */
  feed(e: MissionEvent): MissionDef[] {
    const finished: MissionDef[] = []
    const active = new Set(this.active.map((m) => m.id))
    for (const d of this.defs) {
      if (!active.has(d.id)) continue
      const v = d.count(e)
      if (v <= 0) continue
      const before = this.progressOf(d.id)
      const now = d.measure === 'sum' ? before + v : Math.max(before, v)
      if (now === before) continue
      this.progress.set(d.id, now)
      this.dirty = true
      if (now >= d.goal) {
        this.done.add(d.id)
        this.progress.delete(d.id)
        finished.push(d)
      }
    }
    return finished
  }

  toJSON(): SavedMissions {
    return { done: [...this.done], progress: Object.fromEntries(this.progress) }
  }
}

const key = (map: MapId) => `tebas-jari.missions.${map}`

export function loadMissions(s: Pick<Storage, 'getItem'>, map: MapId): SavedMissions {
  try {
    const o = JSON.parse(s.getItem(key(map)) ?? 'null') as Partial<SavedMissions> | null
    return {
      done: Array.isArray(o?.done) ? o.done.filter((x) => typeof x === 'string') : [],
      progress: o?.progress && typeof o.progress === 'object' ? o.progress : {},
    }
  } catch {
    return { done: [], progress: {} }
  }
}

export function saveMissions(s: Pick<Storage, 'setItem'>, b: MissionBook): void {
  try {
    s.setItem(key(b.map), JSON.stringify(b))
    b.dirty = false
  } catch {
    /* storage unavailable: progress lasts this session */
  }
}
