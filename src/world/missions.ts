import type { MapId } from '../settings'
import type { SkillId } from '../skills'
import { t } from '../i18n'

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
  /** One Grieta Abisal blast knocked down this many things. */
  | { type: 'grieta'; things: number }
  | { type: 'alarm' }
  /** Reruntuhan Rune: an enemy knocked out (its kind from the roster). */
  | { type: 'defeat'; enemy: string; by: KnockSource }
  /** A wave cleared (1-based; 6 is the boss), and whether the player took no hit in it. */
  | { type: 'wave'; wave: number; unhurt: boolean }
  /** The battle won, at a difficulty. */
  | { type: 'victory'; difficulty: 'easy' | 'normal' | 'hard' }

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

type Txt = readonly [id: string, en: string]

const knock = (id: string, text: Txt, goal: number, bonus: number, what: (k: string) => boolean, by?: KnockSource): MissionDef => ({
  id,
  get text() {
    return t(...text)
  },
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'knock' && what(e.kind) && (!by || e.by === by) ? 1 : 0),
})
const cast = (id: string, text: Txt, goal: number, bonus: number, spell: SkillId | 'combo' | 'offering'): MissionDef => ({
  id,
  get text() {
    return t(...text)
  },
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'cast' && e.spell === spell ? 1 : 0),
})
const peak = (id: string, text: Txt, goal: number, bonus: number, value: (e: MissionEvent) => number): MissionDef => ({
  id,
  get text() {
    return t(...text)
  },
  goal,
  bonus,
  measure: 'peak',
  count: value,
})
const comboOf = (e: MissionEvent) => (e.type === 'combo' ? e.count : 0)
const defeat = (id: string, text: Txt, goal: number, bonus: number, what: (k: string) => boolean, by?: KnockSource): MissionDef => ({
  id,
  get text() {
    return t(...text)
  },
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'defeat' && what(e.enemy) && (!by || e.by === by) ? 1 : 0),
})
const anyEnemy = () => true
const waveOf = (e: MissionEvent) => (e.type === 'wave' ? e.wave : 0)
const unhurtOf = (e: MissionEvent) => (e.type === 'wave' && e.unhurt ? 1 : 0)
const hardWinOf = (e: MissionEvent) => (e.type === 'victory' && e.difficulty === 'hard' ? 1 : 0)
const scoreOf = (e: MissionEvent) => (e.type === 'score' ? e.score : 0)
const ratioOf = (e: MissionEvent) => (e.type === 'ratio' ? Math.floor(e.ratio * 100) : 0)
const cutOf = (e: MissionEvent) => (e.type === 'cut' ? e.things : 0)
const holeOf = (e: MissionEvent) => (e.type === 'hole' ? e.buildings : 0)
const grietaOf = (e: MissionEvent) => (e.type === 'grieta' ? e.things : 0)
const alarms = (id: string, goal: number, bonus: number): MissionDef => ({
  id,
  get text() {
    return t(`Bunyikan ${goal} alarm mobil`, `Set off ${goal} car alarms`)
  },
  goal,
  bonus,
  measure: 'sum',
  count: (e) => (e.type === 'alarm' ? 1 : 0),
})

/** Each map's missions, in the order they become active. */
export const MISSIONS: Record<MapId, MissionDef[]> = {
  senja: [
    knock('senja-trees', ['Robohkan 10 pohon', 'Knock down 10 trees'], 10, 500, (k) => k === 'tree'),
    knock('senja-slice-buildings', ['Potong 3 gedung dengan Corte Arcano', 'Cut 3 buildings with Corte Arcano'], 3, 800, isBuilding, 'slice'),
    peak('senja-combo10', ['Capai combo 10', 'Reach a 10 combo'], 10, 800, comboOf),
    knock('senja-cars', ['Robohkan 5 mobil', 'Knock down 5 cars'], 5, 600, (k) => k === 'car'),
    cast('senja-offering', ['Lempar 2 benda ke Vacío (Ofrenda al Vacío)', 'Throw 2 objects into the Vacío (Ofrenda al Vacío)'], 2, 1200, 'offering'),
    Object.assign(peak('senja-half', ['Hancurkan 50% kota dalam satu permainan', 'Destroy 50% of the city in one game'], 50, 1500, ratioOf), { unit: '%' }),
    alarms('senja-alarms', 2, 600),
    peak('senja-cut4', ['Satu tebasan Corte Arcano mengenai 4 benda', 'Hit 4 objects with one Corte Arcano cut'], 4, 1500, cutOf),
    cast('senja-ganda', ['Lakukan Mantra Ganda', 'Cast a Mantra Ganda'], 1, 1000, 'combo'),
    peak('senja-score', ['Dapatkan 8.000 poin dalam satu permainan', 'Score 8,000 points in one game'], 8000, 1500, scoreOf),
    knock('senja-gun-buildings', ['Robohkan 5 gedung dengan Bala Ígnea', 'Knock down 5 buildings with Bala Ígnea'], 5, 1200, isBuilding, 'gun'),
    peak('senja-hole3', ['Robohkan 3 gedung dengan satu Vacío Eterno', 'Knock down 3 buildings with one Vacío Eterno'], 3, 2000, holeOf),
    cast('senja-grieta', ['Lemparkan Grieta Abisal 3 kali', 'Throw Grieta Abisal 3 times'], 3, 1000, 'grieta'),
  ],
  neon: [
    knock('neon-buildings', ['Robohkan 5 gedung', 'Knock down 5 buildings'], 5, 500, isBuilding),
    knock('neon-cars', ['Robohkan 8 mobil', 'Knock down 8 cars'], 8, 600, (k) => k === 'car'),
    cast('neon-gun', ['Tembakkan Bala Ígnea 20 kali', 'Fire Bala Ígnea 20 times'], 20, 500, 'gun'),
    peak('neon-combo15', ['Capai combo 15', 'Reach a 15 combo'], 15, 1000, comboOf),
    knock('neon-push', ['Robohkan 10 benda dengan Golpe Ventis', 'Knock down 10 objects with Golpe Ventis'], 10, 1000, () => true, 'push'),
    alarms('neon-alarms', 3, 800),
    cast('neon-lift', ['Angkat 5 benda dengan Alzar Lumen', 'Lift 5 objects with Alzar Lumen'], 5, 600, 'lift'),
    Object.assign(peak('neon-ratio', ['Hancurkan 60% kota dalam satu permainan', 'Destroy 60% of the city in one game'], 60, 1800, ratioOf), { unit: '%' }),
    cast('neon-ganda', ['Lakukan 3× Mantra Ganda', 'Cast Mantra Ganda 3 times'], 3, 1500, 'combo'),
    peak('neon-cut5', ['Satu tebasan Corte Arcano mengenai 5 benda', 'Hit 5 objects with one Corte Arcano cut'], 5, 1800, cutOf),
    peak('neon-score', ['Dapatkan 12.000 poin dalam satu permainan', 'Score 12,000 points in one game'], 12000, 2000, scoreOf),
    peak('neon-hole4', ['Robohkan 4 gedung dengan satu Vacío Eterno', 'Knock down 4 buildings with one Vacío Eterno'], 4, 2500, holeOf),
    knock('neon-grieta', ['Robohkan 10 benda dengan Grieta Abisal', 'Knock down 10 objects with Grieta Abisal'], 10, 1200, () => true, 'grieta'),
  ],
  pelabuhan: [
    knock('pelabuhan-containers', ['Robohkan 6 tumpukan kontainer', 'Knock down 6 container stacks'], 6, 600, (k) => k === 'container'),
    knock('pelabuhan-buildings', ['Robohkan 5 gedung atau gudang', 'Knock down 5 buildings or warehouses'], 5, 600, isBuilding),
    peak('pelabuhan-combo12', ['Capai combo 12', 'Reach a 12 combo'], 12, 900, comboOf),
    knock('pelabuhan-ship', ['Tenggelamkan 1 kapal', 'Sink 1 ship'], 1, 1200, (k) => k === 'ship'),
    knock('pelabuhan-crane', ['Robohkan 1 derek pelabuhan', 'Knock down 1 harbor crane'], 1, 1200, (k) => k === 'crane'),
    knock('pelabuhan-gun-containers', ['Robohkan 4 kontainer dengan Bala Ígnea', 'Knock down 4 containers with Bala Ígnea'], 4, 1000, (k) => k === 'container', 'gun'),
    cast('pelabuhan-lift', ['Angkat 4 benda dengan Alzar Lumen', 'Lift 4 objects with Alzar Lumen'], 4, 700, 'lift'),
    Object.assign(peak('pelabuhan-ratio', ['Hancurkan 55% kota dalam satu permainan', 'Destroy 55% of the city in one game'], 55, 1700, ratioOf), { unit: '%' }),
    knock('pelabuhan-ships3', ['Tenggelamkan 3 kapal', 'Sink 3 ships'], 3, 2000, (k) => k === 'ship'),
    peak('pelabuhan-cut4', ['Satu tebasan Corte Arcano mengenai 4 benda', 'Hit 4 objects with one Corte Arcano cut'], 4, 1600, cutOf),
    peak('pelabuhan-score', ['Dapatkan 10.000 poin dalam satu permainan', 'Score 10,000 points in one game'], 10000, 1800, scoreOf),
    knock('pelabuhan-cranes3', ['Robohkan ketiga derek pelabuhan', 'Knock down all three harbor cranes'], 3, 2500, (k) => k === 'crane'),
    peak('pelabuhan-grieta5', ['Robohkan 5 benda dengan satu Grieta Abisal', 'Knock down 5 objects with one Grieta Abisal'], 5, 2000, grietaOf),
  ],
  reruntuhan: [
    defeat('reruntuhan-wolves', ['Kalahkan 6 serigala', 'Defeat 6 wolves'], 6, 500, (k) => k === 'wolf'),
    defeat('reruntuhan-slice', ['Kalahkan 10 musuh dengan Corte Arcano', 'Defeat 10 enemies with Corte Arcano'], 10, 700, anyEnemy, 'slice'),
    peak('reruntuhan-wave3', ['Bertahan sampai gelombang 3', 'Survive to wave 3'], 3, 800, waveOf),
    defeat('reruntuhan-archers', ['Kalahkan 5 pemanah dengan Bala Ígnea', 'Defeat 5 archers with Bala Ígnea'], 5, 900, (k) => k === 'archer', 'gun'),
    defeat('reruntuhan-golems', ['Kalahkan 2 golem dengan Vacío Eterno', 'Defeat 2 golems with Vacío Eterno'], 2, 1000, (k) => k === 'golem', 'hole'),
    defeat('reruntuhan-flyers', ['Kalahkan 8 musuh terbang', 'Defeat 8 flying enemies'], 8, 800, (k) => k === 'bat' || k === 'hawk'),
    defeat('reruntuhan-lift', ['Kalahkan 3 musuh dengan melemparnya (Alzar Lumen)', 'Defeat 3 enemies by throwing them (Alzar Lumen)'], 3, 1000, anyEnemy, 'lift'),
    defeat('reruntuhan-push', ['Kalahkan 5 musuh dengan Golpe Ventis', 'Defeat 5 enemies with Golpe Ventis'], 5, 900, anyEnemy, 'push'),
    peak('reruntuhan-combo12', ['Capai combo 12', 'Reach a 12 combo'], 12, 900, comboOf),
    defeat('reruntuhan-grieta', ['Kalahkan 5 musuh dengan Grieta Abisal', 'Defeat 5 enemies with Grieta Abisal'], 5, 1200, anyEnemy, 'grieta'),
    peak('reruntuhan-unhurt', ['Selesaikan satu gelombang tanpa terkena serangan', 'Clear a wave without getting hit'], 1, 1500, unhurtOf),
    defeat('reruntuhan-boss', ['Kalahkan Raksasa Rune', 'Defeat the Rune Colossus'], 1, 2500, (k) => k === 'boss'),
    peak('reruntuhan-hard', ['Menangkan pertempuran di tingkat Sulit', 'Win the battle on Hard'], 1, 3000, hardWinOf),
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
