import type { SkillId } from '../skills'

export type EnemyKind = 'golem' | 'slime' | 'slimelet' | 'bat' | 'soldier' | 'archer' | 'wolf' | 'boar' | 'hawk' | 'boss'
/** What hurt an enemy: a skill, or a power that is not on the skill bar. */
export type DamageSource = SkillId | 'astral' | 'stomp' | 'combo' | 'storm'
/** How an enemy attacks once its windup (the telegraph) is over. */
export type AttackKind = 'melee' | 'ranged' | 'charge' | 'dive'

export interface EnemySpec {
  hp: number
  /** walking (or flying) speed, m/s */
  speed: number
  /** body radius and height (m) */
  radius: number
  height: number
  /** distance from which it attacks (m); a ranged one keeps between half of it and all of it */
  reach: number
  /** damage of one hit on the player, before difficulty */
  damage: number
  /** telegraph before the blow lands (s): the player's chance to step away */
  windup: number
  /** pause after the blow before it moves again (s) */
  recover: number
  attack: AttackKind
  flying: boolean
  /** Alzar Lumen can pick it up and throw it */
  liftable: boolean
  /** damage multipliers by source; missing = 1 */
  weak: Partial<Record<DamageSource, number>>
  /** score for knocking it out (as a "size" for the points curve) */
  points: number
}

export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  golem: { hp: 140, speed: 1.7, radius: 1.1, height: 3.2, reach: 3, damage: 18, windup: 1.1, recover: 1.2, attack: 'melee', flying: false, liftable: false, weak: { gun: 0.4, slice: 0.6, hole: 1.8, grieta: 1.6, astral: 1.5, push: 0.5 }, points: 22 },
  slime: { hp: 45, speed: 2.3, radius: 0.8, height: 1.2, reach: 1.9, damage: 8, windup: 0.6, recover: 0.8, attack: 'melee', flying: false, liftable: true, weak: { slice: 1.5, gun: 0.7 }, points: 8 },
  slimelet: { hp: 14, speed: 3.2, radius: 0.45, height: 0.6, reach: 1.3, damage: 4, windup: 0.4, recover: 0.6, attack: 'melee', flying: false, liftable: true, weak: { slice: 1.5 }, points: 3 },
  bat: { hp: 16, speed: 5, radius: 0.5, height: 0.6, reach: 1.6, damage: 6, windup: 0.5, recover: 1, attack: 'dive', flying: true, liftable: true, weak: { gun: 1.8, push: 2 }, points: 6 },
  soldier: { hp: 55, speed: 3, radius: 0.5, height: 1.9, reach: 2.1, damage: 12, windup: 0.7, recover: 0.9, attack: 'melee', flying: false, liftable: true, weak: { slice: 1.3 }, points: 10 },
  archer: { hp: 38, speed: 2.6, radius: 0.45, height: 1.85, reach: 28, damage: 10, windup: 0.9, recover: 1.4, attack: 'ranged', flying: false, liftable: true, weak: { gun: 1.3, slice: 1.3 }, points: 10 },
  wolf: { hp: 32, speed: 6.5, radius: 0.6, height: 1, reach: 1.9, damage: 9, windup: 0.4, recover: 0.8, attack: 'melee', flying: false, liftable: true, weak: { push: 1.5, slice: 1.2 }, points: 8 },
  boar: { hp: 65, speed: 3, radius: 0.8, height: 1.2, reach: 14, damage: 20, windup: 0.9, recover: 1.3, attack: 'charge', flying: false, liftable: true, weak: { hole: 1.3, lift: 1.4 }, points: 14 },
  hawk: { hp: 22, speed: 6, radius: 0.6, height: 0.5, reach: 2, damage: 10, windup: 0.7, recover: 1.4, attack: 'dive', flying: true, liftable: true, weak: { gun: 1.6, push: 1.5 }, points: 9 },
  boss: { hp: 1600, speed: 1.5, radius: 2.4, height: 9, reach: 6.5, damage: 26, windup: 1.3, recover: 1.5, attack: 'melee', flying: false, liftable: false, weak: { push: 0.3, stomp: 0.5 }, points: 80 },
}

/** Damage of one hit of each source at full power, before the target's weakness. */
export const SKILL_DAMAGE: Record<DamageSource, number> = {
  slice: 45,
  gun: 22,
  hole: 75,
  lift: 40,
  push: 22,
  grieta: 60,
  astral: 95,
  stomp: 16,
  combo: 55,
  storm: 60,
}

/** Damage `source` does to `kind` at `power` (0..1+, e.g. distance falloff or orb size). */
export function damageFor(kind: EnemyKind, source: DamageSource, power = 1): number {
  return SKILL_DAMAGE[source] * (ENEMIES[kind].weak[source] ?? 1) * power
}

export type DifficultyId = 'easy' | 'normal' | 'hard'
export interface Difficulty {
  playerHp: number
  /** multiplier on enemy damage */
  damage: number
  /** multiplier on enemy numbers per wave */
  count: number
  /** multiplier on enemy health */
  enemyHp: number
  /** seconds without a hit before health returns, and how fast (hp/s) */
  regenDelay: number
  regenRate: number
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  easy: { playerHp: 150, damage: 0.6, count: 0.7, enemyHp: 0.8, regenDelay: 4, regenRate: 9 },
  normal: { playerHp: 100, damage: 1, count: 1, enemyHp: 1, regenDelay: 5, regenRate: 6 },
  hard: { playerHp: 80, damage: 1.4, count: 1.35, enemyHp: 1.25, regenDelay: 6, regenRate: 4 },
}
export const DIFFICULTY_IDS: DifficultyId[] = ['easy', 'normal', 'hard']
