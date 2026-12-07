import type { SkillId } from '../skills'

/** What the camera frame shows: searching, wrong hand, locked on, ready to strike, or calibrating. */
export type CamMode = 'search' | 'wrong' | 'locked' | 'ready' | 'calib'

export type CamInput = {
  hand: 'none' | 'left' | 'right'
  sign: boolean
  skill: SkillId
  calibrating: boolean
}

/** Frame mode and its short status text for the current tracking state. */
export function camStatus(s: CamInput): { mode: CamMode; text: string } {
  if (s.hand === 'none') return { mode: 'search', text: 'Mencari tangan' }
  if (s.calibrating) return { mode: 'calib', text: 'Kalibrasi' }
  if (s.hand === 'left') return { mode: 'wrong', text: 'Pakai tangan kanan' }
  if (!s.sign) return { mode: 'locked', text: s.skill === 'gun' ? 'Buat pistol' : 'Satukan jempol + telunjuk' }
  return { mode: 'ready', text: s.skill === 'gun' ? 'Siap menembak' : 'Tarik, lalu lepas' }
}
