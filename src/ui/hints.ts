import type { SkillId } from '../skills'
import { HOLE_CHARGE_S } from '../tracking/palm'
import { handWord, type PlayHand } from '../tracking/playHand'

/** After this many successful cuts the pinch/drag hints are no longer needed. */
export const HINT_CUTS = 3

export type HintState = {
  /** Hand seen by the camera (after the short dropout hold). */
  hand: 'none' | 'left' | 'right'
  sign: boolean
  /** Swipes that cut something this session. */
  cuts: number
  calibrating: boolean
  /** Active skill (default slice); `cuts` counts its successful uses. */
  skill?: SkillId
  /** Black hole gesture state (charging / active), if any. */
  hole?: { phase: 'idle' | 'charging' | 'active'; progress: number }
  /** The hand played with (default right): the other one is the wrong hand. */
  playHand?: PlayHand
  /** Lluvia Astral: 'ready' when the meter is full, a number 0..1 while both palms are held up. */
  astral?: 'ready' | number
  /** Hands the camera sees right now (shown with the Lluvia Astral hint). */
  handsSeen?: number
}

/** Short on-screen instruction for what the player should do next, or null. */
export function hintFor(s: HintState): string | null {
  if (s.calibrating) return null
  if (typeof s.astral === 'number') return 'Tahan kedua telapak terbuka… Lluvia Astral!'
  if (s.astral === 'ready' && s.hole?.phase !== 'active') {
    const seen = s.handsSeen === undefined ? '' : ` · terlihat ${Math.min(2, s.handsSeen)}/2 tangan`
    return `Lluvia Astral siap! Angkat kedua telapak tangan terbuka${seen}`
  }
  const play = s.playHand ?? 'right'
  const wrong = s.hand !== 'none' && s.hand !== play
  if (s.hand === 'none') return `Angkat tangan ${handWord(play)} ke depan kamera`
  if (s.hole?.phase === 'active') return 'Genggam tangan untuk meledakkan Vacío Eterno'
  if (s.skill === 'hole') {
    if (wrong) return `Pakai tangan ${handWord(play)}`
    if (s.hole?.phase === 'charging') return `Tahan telapak terbuka… ${Math.max(1, Math.ceil(HOLE_CHARGE_S * (1 - s.hole.progress)))} detik lagi`
    return `Buka telapak tangan, lima jari terbuka, tahan ${HOLE_CHARGE_S} detik`
  }
  if (s.cuts >= HINT_CUTS) return null
  if (wrong) return `Pakai tangan ${handWord(play)}`
  if (s.skill === 'lift') {
    if (!s.sign) return 'Arahkan ke benda, lalu jepit jempol + telunjuk untuk mengangkatnya'
    return 'Gerakkan tangan, lalu lepas jepitan untuk melempar!'
  }
  if (s.skill === 'push') {
    if (!s.sign) return 'Buka telapak tangan ke arah kamera'
    return 'Dorong telapak cepat ke arah kamera!'
  }
  if (s.skill === 'gun') {
    if (!s.sign) return 'Buat pistol: telunjuk lurus + jempol tegak, jari lain ditekuk'
    return 'Hentakkan tangan sedikit ke atas untuk menembak!'
  }
  if (!s.sign) return 'Satukan jempol dan telunjuk'
  return 'Tarik garis, lalu lepas jarinya untuk memotong'
}
