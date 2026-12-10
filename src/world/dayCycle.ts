import type { MapId } from '../settings'

/** Phase of the day: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset. Where each map starts. */
export const START_PHASE: Record<MapId, number> = { senja: 0.7, neon: 0.95, pelabuhan: 0.36, reruntuhan: 0.29 }
/** Seconds per day at full speed; twilight runs at half speed, so a day lasts about 9 minutes. */
const BASE_S = 480
const MAX_ELEVATION = 62

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type DayLook = {
  phase: number
  /** Sun height above the horizon, degrees (negative at night). */
  elevation: number
  azimuth: number
  /** 1 by day, 0 by night. */
  daylight: number
  /** 1 while the sun is low and warm (the Kota Senja look), 0 at midday and at night. */
  golden: number
  night: number
}

export function dayLook(phase: number): DayLook {
  const elevation = MAX_ELEVATION * Math.sin(2 * Math.PI * (phase - 0.25))
  const daylight = smooth(-7, 6, elevation)
  return {
    phase,
    elevation,
    azimuth: -55 + (phase - START_PHASE.senja) * 360,
    daylight,
    golden: daylight * (1 - smooth(22, 40, elevation)),
    night: 1 - daylight,
  }
}

/** Time of day moving on its own while the game runs (or standing still when `running` is false). */
export class DayClock {
  phase: number
  private readonly running: boolean

  constructor(map: MapId, running = true) {
    this.phase = START_PHASE[map]
    this.running = running
  }

  get look(): DayLook {
    return dayLook(this.phase)
  }

  update(dt: number): void {
    if (!this.running) return
    const e = Math.abs(dayLook(this.phase).elevation)
    const speed = 0.5 + 0.5 * Math.min(1, e / 25)
    this.phase = (this.phase + (speed * dt) / BASE_S) % 1
  }
}
