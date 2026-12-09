import type { SkillId } from '../skills'
import { handWord, type PlayHand } from '../tracking/playHand'
import { t } from '../i18n'

/** What the camera frame shows: searching, wrong hand, locked on, ready to strike, or calibrating. */
export type CamMode = 'search' | 'wrong' | 'locked' | 'ready' | 'calib'

export type CamInput = {
  hand: 'none' | 'left' | 'right'
  sign: boolean
  skill: SkillId
  calibrating: boolean
  hole?: { phase: 'idle' | 'charging' | 'active'; progress: number }
  playHand?: PlayHand
}

/** Frame mode and its short status text for the current tracking state. */
export function camStatus(s: CamInput): { mode: CamMode; text: string } {
  if (s.hand === 'none') return { mode: 'search', text: t('Mencari tangan', 'Looking for hand') }
  if (s.calibrating) return { mode: 'calib', text: t('Kalibrasi', 'Calibrating') }
  const play = s.playHand ?? 'right'
  if (s.hand !== play) return { mode: 'wrong', text: t(`Pakai tangan ${handWord(play)}`, `Use your ${handWord(play)} hand`) }
  if (s.hole?.phase === 'active') return { mode: 'ready', text: t('Genggam untuk meledakkan', 'Close to blast') }
  if (s.skill === 'hole') {
    if (s.hole?.phase === 'charging') return { mode: 'ready', text: `Vacío Eterno ${Math.round(s.hole.progress * 100)}%` }
    return { mode: 'locked', text: t('Buka telapak tangan', 'Open your palm') }
  }
  const text = {
    slice: [t('Satukan jempol + telunjuk', 'Thumb + index together'), t('Tarik, lalu lepas', 'Draw, then let go')],
    gun: [t('Buat pistol', 'Make a pistol'), t('Siap menembak', 'Ready to shoot')],
    lift: [t('Jepit untuk mengangkat', 'Pinch to lift'), t('Mengangkat', 'Lifting')],
    push: [t('Buka telapak tangan', 'Open your palm'), t('Dorong ke kamera!', 'Push toward the camera!')],
    grieta: [t('Rapatkan dua telapak', 'Bring both palms together'), t('Tarik melebar, lalu dorong!', 'Pull apart, then push!')],
  }[s.skill]
  return s.sign ? { mode: 'ready', text: text[1] } : { mode: 'locked', text: text[0] }
}
