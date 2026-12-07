import type { SkillId } from '../skills'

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
}

/** Short on-screen instruction for what the player should do next, or null. */
export function hintFor(s: HintState): string | null {
  if (s.calibrating) return null
  if (s.hand === 'none') return 'Angkat tangan kanan ke depan kamera'
  if (s.cuts >= HINT_CUTS) return null
  if (s.hand === 'left') return 'Pakai tangan kanan'
  if (s.skill === 'gun') {
    if (!s.sign) return 'Buat pistol: telunjuk lurus + jempol tegak, jari lain ditekuk'
    return 'Hentakkan tangan sedikit ke atas untuk menembak!'
  }
  if (!s.sign) return 'Satukan jempol dan telunjuk'
  return 'Tarik garis, lalu lepas jarinya untuk memotong'
}
