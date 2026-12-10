import { getLang } from '../i18n'
import type { MapId } from '../settings'
import type { SkillId } from '../skills'
import { isWeatherId, type WeatherId } from './weather'
import type { BattleDifficulty, ChallengeSeconds } from './challenge'

/** Rows kept per board. */
export const BOARD_SIZE = 5
/** Longest player name kept. */
export const NAME_MAX = 12

/** One finished (or left) game on a board. `at` (ms) is when it started: it identifies the game. */
export interface RunEntry {
  score: number
  at: number
  /** Destruction 0..1. */
  ratio: number
  combo: number
  fav: SkillId | null
  weather: WeatherId
  name: string
}

/** Free play, a timed challenge, or a battle difficulty (Reruntuhan Rune). */
export type BoardMode = 'free' | ChallengeSeconds | BattleDifficulty
export const boardKey = (map: MapId, mode: BoardMode): string => `${map}.${mode}`

const KEY = 'tebas-jari.leaderboard'
const NAME_KEY = 'tebas-jari.playerName'
const SKILL_IDS: readonly string[] = ['slice', 'gun', 'hole', 'lift', 'push', 'grieta']

type Store = Pick<Storage, 'getItem' | 'setItem'>

/** Trimmed, single-line, at most NAME_MAX characters. */
export function cleanName(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim()
}

function parseEntry(v: unknown): RunEntry | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const score = num(o.score)
  const at = num(o.at)
  if (score === null || at === null || score <= 0) return null
  return {
    score,
    at,
    ratio: Math.min(1, Math.max(0, num(o.ratio) ?? 0)),
    combo: Math.max(0, num(o.combo) ?? 0),
    fav: typeof o.fav === 'string' && SKILL_IDS.includes(o.fav) ? (o.fav as SkillId) : null,
    weather: isWeatherId(o.weather) ? o.weather : 'clear',
    name: typeof o.name === 'string' ? cleanName(o.name) : '',
  }
}

const order = (a: RunEntry, b: RunEntry) => b.score - a.score || a.at - b.at

/** Top-five runs per map and mode, kept in localStorage. */
export class Leaderboard {
  private boards: Record<string, RunEntry[]> = {}
  private readonly store: Store

  constructor(store: Store) {
    this.store = store
    try {
      const raw: unknown = JSON.parse(store.getItem(KEY) ?? '{}')
      if (raw && typeof raw === 'object') {
        for (const [k, list] of Object.entries(raw as Record<string, unknown>)) {
          if (!Array.isArray(list)) continue
          this.boards[k] = list.map(parseEntry).filter((e): e is RunEntry => e !== null).sort(order).slice(0, BOARD_SIZE)
        }
      }
    } catch {
      this.boards = {}
    }
  }

  list(board: string): RunEntry[] {
    return (this.boards[board] ?? []).map((e) => ({ ...e }))
  }

  /**
   * Add a game, or raise its own row when the same game (same `at`) is recorded again.
   * Returns its place (1 = best) or null when it is not in the top five.
   */
  record(board: string, entry: RunEntry): number | null {
    if (!(entry.score > 0)) return null
    const list = [...(this.boards[board] ?? [])]
    const mine = list.find((e) => e.at === entry.at)
    if (mine) {
      if (entry.score > mine.score) Object.assign(mine, { ...entry, name: entry.name || mine.name })
    } else list.push({ ...entry, name: cleanName(entry.name) })
    list.sort(order)
    this.boards[board] = list.slice(0, BOARD_SIZE)
    this.save()
    const i = this.boards[board].findIndex((e) => e.at === entry.at)
    return i < 0 ? null : i + 1
  }

  setName(board: string, at: number, name: string): void {
    const e = this.boards[board]?.find((x) => x.at === at)
    if (!e) return
    e.name = cleanName(name)
    this.save()
  }

  private save(): void {
    try {
      this.store.setItem(KEY, JSON.stringify(this.boards))
    } catch {
      /* storage unavailable: the board lasts this session */
    }
  }
}

/** The name typed last time, offered again. */
export function loadName(s: Pick<Storage, 'getItem'>): string {
  try {
    return cleanName(s.getItem(NAME_KEY) ?? '')
  } catch {
    return ''
  }
}

export function saveName(s: Pick<Storage, 'setItem'>, name: string): void {
  try {
    s.setItem(NAME_KEY, cleanName(name))
  } catch {
    /* storage unavailable */
  }
}

const MONTHS = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}

/** Day the game was played, e.g. "9 Des 2026" / "9 Dec 2026" (local time). */
export function formatDay(at: number): string {
  const d = new Date(at)
  return `${d.getDate()} ${MONTHS[getLang()][d.getMonth()]} ${d.getFullYear()}`
}
