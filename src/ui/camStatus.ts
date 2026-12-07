import type { SkillId } from '../skills'

/** What the camera frame shows: searching, wrong hand, locked on, ready to strike, or calibrating. */
export type CamMode = 'search' | 'wrong' | 'locked' | 'ready' | 'calib'

export type CamInput = {
  hand: 'none' | 'left' | 'right'
  sign: boolean
  skill: SkillId
  calibrating: boolean
  hole?: { phase: 'idle' | 'charging' | 'active'; progress: number }
}

/** Frame mode and its short status text for the current tracking state. */
export function camStatus(s: CamInput): { mode: CamMode; text: string } {
  if (s.hand === 'none') return { mode: 'search', text: 'Mencari tangan' }
  if (s.calibrating) return { mode: 'calib', text: 'Kalibrasi' }
  if (s.hand === 'left') return { mode: 'wrong', text: 'Pakai tangan kanan' }
  if (s.hole?.phase === 'active') return { mode: 'ready', text: 'Genggam untuk meledakkan' }
  if (s.skill === 'hole') {
    if (s.hole?.phase === 'charging') return { mode: 'ready', text: `Vacío Eterno ${Math.round(s.hole.progress * 100)}%` }
    return { mode: 'locked', text: 'Buka telapak tangan' }
  }
  const text = {
    slice: ['Satukan jempol + telunjuk', 'Tarik, lalu lepas'],
    gun: ['Buat pistol', 'Siap menembak'],
    lift: ['Jepit untuk mengangkat', 'Mengangkat'],
    push: ['Buka telapak tangan', 'Dorong ke kamera!'],
  }[s.skill]
  return s.sign ? { mode: 'ready', text: text[1] } : { mode: 'locked', text: text[0] }
}
