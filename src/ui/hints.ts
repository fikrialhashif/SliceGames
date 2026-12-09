import type { SkillId } from '../skills'
import { HOLE_CHARGE_S } from '../tracking/palm'
import { handWord, type PlayHand } from '../tracking/playHand'
import { t } from '../i18n'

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
  /** Grieta Abisal: where the cast is (idle = palms not joined yet). */
  grieta?: 'idle' | 'joined' | 'growing' | 'cooldown'
}

/** Short on-screen instruction for what the player should do next, or null. */
export function hintFor(s: HintState): string | null {
  if (s.calibrating) return null
  if (typeof s.astral === 'number') return t('Tahan kedua telapak terbuka… Lluvia Astral!', 'Hold both palms open… Lluvia Astral!')
  if (s.astral === 'ready' && s.hole?.phase !== 'active') {
    const seen = s.handsSeen === undefined ? '' : t(` · terlihat ${Math.min(2, s.handsSeen)}/2 tangan`, ` · ${Math.min(2, s.handsSeen)}/2 hands seen`)
    return t(`Lluvia Astral siap! Angkat kedua telapak tangan terbuka${seen}`, `Lluvia Astral ready! Raise both open palms${seen}`)
  }
  const play = s.playHand ?? 'right'
  if (s.skill === 'grieta') {
    if ((s.handsSeen ?? 0) < 2 && s.grieta !== 'growing') return t(`Angkat kedua tangan ke depan kamera · terlihat ${Math.min(2, s.handsSeen ?? 0)}/2`, `Raise both hands in front of the camera · ${Math.min(2, s.handsSeen ?? 0)}/2 seen`)
    if (s.grieta === 'cooldown') return t('Grieta Abisal mengisi ulang…', 'Grieta Abisal recharging…')
    if (s.grieta === 'joined') return t('Tarik kedua tangan melebar agar bola membesar', 'Pull your hands apart to grow the orb')
    if (s.grieta === 'growing') return t('Dorong kedua tangan ke depan untuk melempar!', 'Push both hands forward to throw!')
    return t('Rapatkan kedua telapak tangan', 'Bring both palms together')
  }
  const wrong = s.hand !== 'none' && s.hand !== play
  if (s.hand === 'none') return t(`Angkat tangan ${handWord(play)} ke depan kamera`, `Raise your ${handWord(play)} hand in front of the camera`)
  if (s.hole?.phase === 'active') return t('Genggam tangan untuk meledakkan Vacío Eterno', 'Close your hand to blast the Vacío Eterno')
  if (s.skill === 'hole') {
    if (wrong) return t(`Pakai tangan ${handWord(play)}`, `Use your ${handWord(play)} hand`)
    if (s.hole?.phase === 'charging') return t(`Tahan telapak terbuka… ${Math.max(1, Math.ceil(HOLE_CHARGE_S * (1 - s.hole.progress)))} detik lagi`, `Keep your palm open… ${Math.max(1, Math.ceil(HOLE_CHARGE_S * (1 - s.hole.progress)))} s left`)
    return t(`Buka telapak tangan, lima jari terbuka, tahan ${HOLE_CHARGE_S} detik`, `Open your palm, all five fingers spread, hold ${HOLE_CHARGE_S} seconds`)
  }
  if (s.cuts >= HINT_CUTS) return null
  if (wrong) return t(`Pakai tangan ${handWord(play)}`, `Use your ${handWord(play)} hand`)
  if (s.skill === 'lift') {
    if (!s.sign) return t('Arahkan ke benda, lalu jepit jempol + telunjuk untuk mengangkatnya', 'Aim at an object, then pinch thumb + index to lift it')
    return t('Gerakkan tangan, lalu lepas jepitan untuk melempar!', 'Move your hand, then release the pinch to throw!')
  }
  if (s.skill === 'push') {
    if (!s.sign) return t('Buka telapak tangan ke arah kamera', 'Open your palm toward the camera')
    return t('Dorong telapak cepat ke arah kamera!', 'Push your palm quickly toward the camera!')
  }
  if (s.skill === 'gun') {
    if (!s.sign) return t('Buat pistol: telunjuk lurus + jempol tegak, jari lain ditekuk', 'Make a pistol: index straight + thumb up, other fingers curled')
    return t('Hentakkan tangan sedikit ke atas untuk menembak!', 'Flick your hand up a little to shoot!')
  }
  if (!s.sign) return t('Satukan jempol dan telunjuk', 'Touch your thumb and index finger together')
  return t('Tarik garis, lalu lepas jarinya untuk memotong', 'Draw a line, then let go to cut')
}
