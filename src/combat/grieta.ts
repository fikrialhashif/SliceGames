import * as THREE from 'three'
import { toScreen } from '../slicing/cutPlane'
import { palmCentre } from '../tracking/twoHands'
import type { Landmark, Vec2 } from '../types'

/**
 * Grieta Abisal (skill 6): bring both palms together, pull them apart to grow
 * an orb of energy between them (closing them again shrinks it), then push
 * both palms toward the camera to hurl it at the aim, where it explodes.
 */

/** Palm centres this close (hand lengths) count as joined. */
export const JOIN_GAP = 1.7
/** …and this far apart is a full-size orb. */
export const WIDE_GAP = 4.5
/** Smallest orb that can be thrown (0..1). */
export const MIN_SIZE = 0.15
/** Hands out of view (or not open) longer than this put the orb out. */
export const LOSS_S = 0.5
export const GRIETA_COOLDOWN_S = 6
/** How fast the orb follows the gap (1/s): smooth, but quick enough to feel held. */
const FOLLOW = 10
/** The push that throws it: both hands this much bigger in the picture within PUSH_WINDOW_S. */
const PUSH_GROWTH = 1.22
const PUSH_WINDOW_S = 0.3

export type GrietaPhase = 'idle' | 'joined' | 'growing'
/** One tracking frame: palm gap in hand lengths (null without both hands), both palms open, mean hand length in the image. */
export type GrietaInput = { gap: number | null; open: boolean; scale: number }

export class GrietaCast {
  phase: GrietaPhase = 'idle'
  /** Orb size 0..1. */
  size = 0
  private lostFor = 0
  private lastT: number | null = null
  private readyAt = -Infinity
  private samples: { t: number; s: number }[] = []

  /** 1 when it can be cast, refilling from 0 over the cooldown. */
  readiness(t: number): number {
    if (t >= this.readyAt) return 1
    return Math.max(0, 1 - (this.readyAt - t) / GRIETA_COOLDOWN_S)
  }

  private reset(): void {
    this.phase = 'idle'
    this.size = 0
    this.lostFor = 0
    this.samples = []
  }

  /** Returns `{ size }` on the frame the orb is thrown. */
  push(f: GrietaInput, t: number, enabled: boolean): { size: number } | null {
    const dt = this.lastT === null ? 0 : Math.min(0.2, Math.max(0, t - this.lastT))
    this.lastT = t
    if (!enabled) {
      this.reset()
      return null
    }
    const seen = f.open && f.gap !== null && f.scale > 0
    if (!seen) {
      this.samples = []
      if (this.phase === 'idle') return null
      this.lostFor += dt
      if (this.lostFor > LOSS_S) this.reset()
      return null
    }
    this.lostFor = 0
    const gap = f.gap!
    if (this.phase === 'idle') {
      if (t >= this.readyAt && gap <= JOIN_GAP) this.phase = 'joined'
      return null
    }
    const target = Math.min(1, Math.max(0, (gap - JOIN_GAP) / (WIDE_GAP - JOIN_GAP)))
    this.size += (target - this.size) * Math.min(1, FOLLOW * dt)
    if (this.size < 0.02 && target === 0) this.size = 0
    this.phase = this.size > 0.02 ? 'growing' : 'joined'

    this.samples = this.samples.filter((p) => t - p.t <= PUSH_WINDOW_S)
    this.samples.push({ t, s: f.scale })
    if (this.size < MIN_SIZE) return null
    const low = this.samples.reduce((a, p) => (p.s <= a.s ? p : a), this.samples[0])
    if (t <= low.t || f.scale / low.s < PUSH_GROWTH) return null
    const size = this.size
    this.reset()
    this.readyAt = t + GRIETA_COOLDOWN_S
    return { size }
  }
}

/** Blast radius (m) of an orb of size 0..1. */
export function grietaRadius(size: number): number {
  return 6 + 16 * Math.min(1, Math.max(0, size))
}

/** How far the orb flies when it hits nothing (m). */
export const GRIETA_REACH = 70
/** Flight speed (m/s). */
export const GRIETA_SPEED = 80

/** Where the orb explodes: `hitDist` along the aim if it hits something, else at the end of its reach. */
export function grietaTarget(eye: THREE.Vector3, dir: THREE.Vector3, hitDist: number | null): THREE.Vector3 {
  return eye.clone().addScaledVector(dir.clone().normalize(), hitDist ?? GRIETA_REACH)
}

/** Hands cover the screen a little faster than the picture, so the edges are reachable. */
const AIM_GAIN = 1.3
const AIM_EDGE = 0.95

/** Where the orb is aimed (screen NDC): the point between both palm centres, as the hands are seen on screen. */
export function grietaAim(play: Landmark[], off: Landmark[]): Vec2 {
  const a = palmCentre(play)
  const b = palmCentre(off)
  const s = toScreen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0 })
  const c = (v: number) => Math.max(-AIM_EDGE, Math.min(AIM_EDGE, v * AIM_GAIN)) + 0
  return { x: c(s.x), y: c(s.y) }
}

/** The throw uses the aim from this long before the push fired (the push itself moves the hands). */
export const AIM_LEAD_S = 0.3

/** Recent aims, to throw where the player was aiming rather than where the push ended. */
export class AimMemory {
  private samples: { t: number; aim: Vec2 }[] = []

  push(aim: Vec2, t: number): void {
    this.samples.push({ t, aim })
    // Keep a little more than the lead.
    while (this.samples.length > 2 && t - this.samples[1].t > AIM_LEAD_S * 2) this.samples.shift()
  }

  /** The latest aim at least `lead` s before t, else the oldest kept, or null when empty. */
  before(t: number, lead: number): Vec2 | null {
    let pick = this.samples[0] ?? null
    for (const s of this.samples) if (t - s.t >= lead) pick = s
    return pick ? pick.aim : null
  }

  clear(): void {
    this.samples = []
  }
}
