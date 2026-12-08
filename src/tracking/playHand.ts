import type { Landmark } from '../types'
import { t } from '../i18n'

/** The hand the player plays with (Opsi → Gestur). */
export type PlayHand = 'right' | 'left'

/** Image flipped left-right: a left hand becomes its mirror-image right hand (for the right-hand 3D model). */
export function mirrorLandmarks(lm: Landmark[]): Landmark[] {
  return lm.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }))
}

/** Whether a hand MediaPipe labels `label` is the one being played with. */
export function acceptsHand(label: 'Left' | 'Right', play: PlayHand): boolean {
  return label === (play === 'left' ? 'Left' : 'Right')
}

/**
 * Label for the gesture rules, which only read a 'Right' hand: the chosen
 * hand passes as 'Right', the other as 'Left'. The rules measure distances
 * only, so they read a left hand just as well.
 */
export function gestureLabel(label: 'Left' | 'Right', play: PlayHand): 'Left' | 'Right' {
  return acceptsHand(label, play) ? 'Right' : 'Left'
}

export function handWord(play: PlayHand): string {
  return play === 'left' ? t('kiri', 'left') : t('kanan', 'right')
}
