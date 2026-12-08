/** How long one car alarm sounds (s). */
export const ALARM_S = 4
/** Most alarms sounding at once. */
export const MAX_ALARMS = 2
/** Beyond this distance (m) an alarm is not heard. */
const EARSHOT = 120

/** Loudness 0..1 of an alarm `dist` m away. */
export function alarmVolume(dist: number): number {
  if (dist >= EARSHOT) return 0
  return Math.min(1, (1 - dist / EARSHOT) ** 1.5 * 1.15)
}

/** Which car alarms may start: a few at a time, and not again for a car already ringing. */
export class AlarmSlots {
  private ringing: { id: string; until: number }[] = []

  start(id: string, t: number): boolean {
    this.ringing = this.ringing.filter((r) => r.until > t)
    if (this.ringing.length >= MAX_ALARMS || this.ringing.some((r) => r.id === id)) return false
    this.ringing.push({ id, until: t + ALARM_S })
    return true
  }
}

/**
 * Pitch (Hz) of the alarm `t` s after it starts: a fast two-tone warble,
 * then a rising-falling sweep, then short beeps. An original pattern.
 */
export function alarmPitch(t: number): number {
  if (t < 1.4) return Math.floor(t * 7) % 2 === 0 ? 980 : 1240
  if (t < 2.8) {
    const k = ((t - 1.4) / 0.7) % 1
    return 760 + 640 * (k < 0.5 ? k * 2 : 2 - k * 2)
  }
  return 1120
}

/** Loudness 0..1 at `t`: on at once, fading toward the end; the beeps (last part) have gaps. */
export function alarmLevel(t: number): number {
  if (t < 0 || t >= ALARM_S) return 0
  const fade = Math.min(1, (ALARM_S - t) / 2.2) ** 1.4
  const attack = Math.min(1, t / 0.03)
  const beepOn = t < 2.8 || ((t - 2.8) / 0.2) % 1 < 0.55
  return beepOn ? attack * fade : 0
}
