import type { Features, MapId } from '../settings'
import { t } from '../i18n'

/** Lengths the player can pick for a "Tantangan Waktu" run, in seconds. */
export const CHALLENGE_DURATIONS = [60, 90, 120] as const
export type ChallengeSeconds = (typeof CHALLENGE_DURATIONS)[number]

/** Reruntuhan Rune's battle difficulties (the same ids as the roster's). */
export const BATTLE_DIFFICULTIES = ['easy', 'normal', 'hard'] as const
export type BattleDifficulty = (typeof BATTLE_DIFFICULTIES)[number]
export const isBattleDifficulty = (v: unknown): v is BattleDifficulty => typeof v === 'string' && (BATTLE_DIFFICULTIES as readonly string[]).includes(v)

/** Free play, a timed challenge of `seconds`, the gesture training room, Reruntuhan Rune's battle, or a story chapter (1–4, 5 the epilogue). */
export type GameMode =
  | { kind: 'free' }
  | { kind: 'timed'; seconds: ChallengeSeconds }
  | { kind: 'training' }
  | { kind: 'battle'; difficulty: BattleDifficulty }
  | { kind: 'story'; chapter: 1 | 2 | 3 | 4 | 5; difficulty: BattleDifficulty }
export const FREE_PLAY: GameMode = { kind: 'free' }
export const TRAINING: GameMode = { kind: 'training' }

/** The 3-2-1 before the clock starts. */
export const COUNTDOWN_S = 3
/** The timer flashes red from here down. */
export const WARNING_S = 10
const GO_SHOWN_S = 0.8

export type ClockEvent = { say?: string; ended?: boolean }

/** A countdown 3-2-1-"Mulai!", then `seconds` of play, then over. Advance it only while the game runs. */
export class ChallengeClock {
  readonly seconds: number
  private t = 0
  private said: string | null = null

  constructor(seconds: number) {
    this.seconds = seconds
  }

  /** Skills work only now (not during the 3-2-1, not after time is up). */
  get live(): boolean {
    return this.t >= COUNTDOWN_S && !this.over
  }

  get over(): boolean {
    return this.t >= COUNTDOWN_S + this.seconds
  }

  /** Seconds of play left (the full length during the countdown). */
  get remaining(): number {
    return Math.max(0, Math.min(this.seconds, COUNTDOWN_S + this.seconds - this.t))
  }

  get warning(): boolean {
    return this.live && this.remaining <= WARNING_S
  }

  /** The big countdown text to show now, or null. */
  get banner(): string | null {
    if (this.t < COUNTDOWN_S) return String(Math.ceil(COUNTDOWN_S - this.t))
    if (this.t < COUNTDOWN_S + GO_SHOWN_S) return t('Mulai!', 'Go!')
    return null
  }

  update(dt: number): ClockEvent {
    if (this.over) return {}
    this.t += dt
    const e: ClockEvent = {}
    const now = this.banner
    if (now && now !== this.said) e.say = this.said = now
    if (this.over) e.ended = true
    return e
  }
}

/** m:ss, rounded up, so 0:00 shows only once time is up. */
export function formatTimer(s: number): string {
  const whole = Math.ceil(Math.max(0, s) - 1e-6)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

const bestKey = (map: MapId, seconds: number) => `tebas-jari.challenge.${map}.${seconds}`

export function loadChallengeBest(s: Pick<Storage, 'getItem'>, map: MapId, seconds: number): number {
  try {
    const v = Number(s.getItem(bestKey(map, seconds)))
    return Number.isFinite(v) && v > 0 ? v : 0
  } catch {
    return 0
  }
}

/** Keep the higher of the stored best and `score`. */
export function saveChallengeBest(s: Pick<Storage, 'getItem' | 'setItem'>, map: MapId, seconds: number, score: number): void {
  try {
    if (score > loadChallengeBest(s, map, seconds)) s.setItem(bestKey(map, seconds), String(score))
  } catch {
    /* storage unavailable */
  }
}

export function isChallengeSeconds(v: number): v is ChallengeSeconds {
  return (CHALLENGE_DURATIONS as readonly number[]).includes(v)
}

/** Features switched off for a timed challenge (and not offered in its pause menu). */
export const CHALLENGE_OFF: readonly (keyof Features)[] = ['tutorial', 'photoMode', 'cinematic']

/** The features a run uses: the player's own, minus CHALLENGE_OFF in a timed challenge or the training room (the saved choice is kept). */
export function runFeatures(f: Features, mode: GameMode): Features {
  if (mode.kind === 'free') return f
  const out = { ...f }
  for (const k of CHALLENGE_OFF) out[k] = false
  return out
}
