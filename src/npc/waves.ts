import type { Difficulty, EnemyKind } from './roster'

/** Five waves, then the boss. */
export const WAVES = 6
/** Breather before each wave (s). */
export const REST_S = 6
/** At most this many enemies up at once; the rest wait at the gates. */
export const MAX_ALIVE = 12
/** One enemy steps out of a gate this often (s). */
export const SPAWN_GAP_S = 0.5

export interface Wave {
  boss: boolean
  /** in the order they come out */
  spawns: EnemyKind[]
}

type Mix = Partial<Record<EnemyKind, number>>
// Normal difficulty; others scale the counts (never below one of each).
const MIXES: Mix[] = [
  { soldier: 3, slime: 2, wolf: 1 },
  { wolf: 4, archer: 2, bat: 3 },
  { golem: 2, soldier: 3, archer: 2, slime: 2, hawk: 1 },
  { boar: 3, wolf: 4, bat: 3, hawk: 2, archer: 2 },
  { golem: 2, soldier: 4, archer: 3, boar: 3, hawk: 3, slime: 3 },
  { soldier: 2, archer: 2 },
]

/** Interleave the kinds so a wave does not come out as one block of each. */
function interleave(mix: Mix, k: number): EnemyKind[] {
  const left = (Object.entries(mix) as [EnemyKind, number][]).map(([kind, n]) => ({ kind, n: Math.max(1, Math.round(n * k)) }))
  const out: EnemyKind[] = []
  while (left.some((l) => l.n > 0)) for (const l of left) if (l.n-- > 0) out.push(l.kind)
  return out
}

export function planWaves(diff: Difficulty): Wave[] {
  return MIXES.map((mix, i) => {
    const boss = i === WAVES - 1
    const spawns = interleave(mix, diff.count)
    return { boss, spawns: boss ? ['boss', ...spawns] : spawns }
  })
}

export type WavePhase = 'rest' | 'fight' | 'won'
export interface WaveUpdate {
  /** enemies to bring out now */
  spawn: EnemyKind[]
  /** a wave (1-based) just started */
  started: number | null
  /** a wave (1-based) was just cleared */
  cleared: number | null
  won: boolean
}

/** Runs the waves: rest, bring enemies out a few at a time, next wave once all are down. */
export class WaveRunner {
  phase: WavePhase = 'rest'
  /** 0-based index of the current (or next, while resting) wave */
  index = 0
  private readonly waves: Wave[]
  private queue: EnemyKind[] = []
  private restUntil: number | null = null
  private nextSpawn = 0

  constructor(waves: Wave[]) {
    this.waves = waves
  }

  get total(): number {
    return this.waves.length
  }

  /** The last wave brings the boss. */
  get hasBoss(): boolean {
    return this.waves[this.waves.length - 1]?.boss ?? false
  }

  get current(): Wave | null {
    return this.waves[this.index] ?? null
  }

  /** Seconds left of the rest before the next wave, or 0. */
  restLeft(t: number): number {
    return this.phase === 'rest' && this.restUntil !== null ? Math.max(0, this.restUntil - t) : 0
  }

  /** Enemies waiting at the gates. */
  get waiting(): number {
    return this.queue.length
  }

  /** More enemies join the current wave (the boss calling for help). */
  add(kinds: EnemyKind[]): void {
    this.queue.push(...kinds)
  }

  update(t: number, alive: number): WaveUpdate {
    const out: WaveUpdate = { spawn: [], started: null, cleared: null, won: false }
    if (this.phase === 'won') {
      out.won = true
      return out
    }
    if (this.waves.length === 0) return out
    if (this.phase === 'rest') {
      this.restUntil ??= t + REST_S
      if (t < this.restUntil) return out
      this.phase = 'fight'
      this.restUntil = null
      this.queue = [...this.waves[this.index].spawns]
      this.nextSpawn = t
      out.started = this.index + 1
    }
    let up = alive
    if (this.queue.length > 0 && t >= this.nextSpawn && up < MAX_ALIVE) {
      out.spawn.push(this.queue.shift()!)
      up++
      this.nextSpawn = t + SPAWN_GAP_S
    }
    if (this.queue.length === 0 && up === 0) {
      out.cleared = this.index + 1
      if (this.index === this.waves.length - 1) {
        this.phase = 'won'
        out.won = true
      } else {
        this.index++
        this.phase = 'rest'
      }
    }
    return out
  }
}
