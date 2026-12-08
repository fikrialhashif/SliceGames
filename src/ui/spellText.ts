import { SKILLS, type SkillId } from '../skills'

/** Name shown for the Alzar Lumen + Golpe Ventis combo. */
export const COMBO_SPELL = 'Mantra Ganda'
/** A spell cast again within this time (s) of its last cast is not announced again. */
export const SPELL_GAP_S = 3

export type SpellId = SkillId | 'combo'

export function spellName(id: SpellId): string {
  return id === 'combo' ? COMBO_SPELL : SKILLS.find((s) => s.id === id)!.label
}

/**
 * Decides when a spell's name is shown as it is cast: at once for a new
 * spell, but not over and over while the same one keeps being cast.
 * The combo is rare and always shown.
 */
export class SpellAnnouncer {
  enabled = true
  private lastId: SpellId | null = null
  private lastT = -Infinity

  /** A spell was cast at `t` (s): its name to show now, or null. */
  cast(id: SpellId, t: number): string | null {
    const repeat = id === this.lastId && t - this.lastT <= SPELL_GAP_S
    this.lastId = id
    this.lastT = t
    if (!this.enabled || (repeat && id !== 'combo')) return null
    return spellName(id)
  }
}
