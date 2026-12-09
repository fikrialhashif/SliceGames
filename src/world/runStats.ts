import { SKILLS, type SkillId } from '../skills'
import type { SpellId } from '../ui/spellText'

/** The results screen opens on its own once this much of the city is gone. */
export const RESULTS_AT = 0.9

export type Knocked = { building: number; tree: number; other: number }

/** What happened in one city, for the results screen. */
export class RunStats {
  /** Seconds actually played (pauses excluded). */
  playS = 0
  bestCombo = 0
  mantraGanda = 0
  /** Things thrown into Vacío Eterno (Ofrenda al Vacío). */
  offerings = 0
  /** Lluvia Astral casts. */
  astral = 0
  readonly casts: Record<SkillId, number> = { slice: 0, gun: 0, hole: 0, lift: 0, push: 0, grieta: 0 }
  readonly knocked: Knocked = { building: 0, tree: 0, other: 0 }

  tick(dt: number): void {
    this.playS += dt
  }

  cast(id: SpellId): void {
    if (id === 'combo') this.mantraGanda++
    else if (id === 'offering') this.offerings++
    else if (id === 'astral') this.astral++
    else this.casts[id]++
  }

  /** Something of `kind` was destroyed (null: points for something already down) while the combo stood at `combo`. */
  hit(kind: string | null, combo: number): void {
    if (kind === null) {
      /* already counted when it fell */
    } else if (kind === 'building' || kind === 'apartment') this.knocked.building++
    else if (kind === 'tree') this.knocked.tree++
    else this.knocked.other++
    this.bestCombo = Math.max(this.bestCombo, combo)
  }
}

/** The most used skill (first listed on a tie), or null before any cast. */
export function favoriteSkill(casts: Record<SkillId, number>): SkillId | null {
  let best: SkillId | null = null
  for (const s of SKILLS) if (casts[s.id] > 0 && (best === null || casts[s.id] > casts[best])) best = s.id
  return best
}

/** m:ss, or h:mm:ss from an hour. */
export function formatDuration(secs: number): string {
  const s = Math.floor(secs)
  const two = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}
