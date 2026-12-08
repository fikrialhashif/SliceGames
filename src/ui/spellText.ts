import { SKILLS, type SkillId } from '../skills'

/** Name shown for the Alzar Lumen + Golpe Ventis combo. */
export const COMBO_SPELL = 'Mantra Ganda'
/** Name shown when a thrown thing is swallowed by Vacío Eterno. */
export const OFFERING_SPELL = 'Ofrenda al Vacío'
/** The ultimate spell: two open palms when its meter is full. */
export const ASTRAL_SPELL = 'Lluvia Astral'
/** A spell cast again within this time (s) of its last cast is not announced again. */
export const SPELL_GAP_S = 3

export type SpellId = SkillId | 'combo' | 'offering' | 'astral'

export function spellName(id: SpellId): string {
  if (id === 'combo') return COMBO_SPELL
  if (id === 'offering') return OFFERING_SPELL
  if (id === 'astral') return ASTRAL_SPELL
  return SKILLS.find((s) => s.id === id)!.label
}

/**
 * Decides when a spell's name is shown as it is cast: at once for a new
 * spell, but not over and over while the same one keeps being cast.
 * Combos (Mantra Ganda, Ofrenda al Vacío) are rare and always shown.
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
    // The ultimate is always named: it is the moment of the game.
    if (id === 'astral') return spellName(id)
    if (!this.enabled || (repeat && id !== 'combo' && id !== 'offering')) return null
    return spellName(id)
  }
}
