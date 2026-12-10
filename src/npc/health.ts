import type { Difficulty } from './roster'

/** After a hit, further hits are ignored this long (s): two enemies striking at once do not double up. */
export const HURT_GRACE_S = 0.35

/** The player's health in a battle: hits scaled by difficulty, slow regeneration when left alone. */
export class PlayerHealth {
  readonly max: number
  hp: number
  private readonly diff: Difficulty
  private lastHit = -Infinity

  constructor(diff: Difficulty) {
    this.diff = diff
    this.max = diff.playerHp
    this.hp = this.max
  }

  get down(): boolean {
    return this.hp <= 0
  }

  /** 0..1 for the health bar. */
  get fraction(): number {
    return this.hp / this.max
  }

  /** Take `raw` damage at time `t`; false when ignored (grace after a hit, or already down). */
  hurt(raw: number, t: number): boolean {
    if (this.down || t - this.lastHit < HURT_GRACE_S) return false
    this.lastHit = t
    this.hp = Math.max(0, this.hp - raw * this.diff.damage)
    return true
  }

  update(dt: number, t: number): void {
    if (this.down || t - this.lastHit < this.diff.regenDelay) return
    this.hp = Math.min(this.max, this.hp + this.diff.regenRate * dt)
  }
}
