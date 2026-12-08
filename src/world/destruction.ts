import * as THREE from 'three'
import type { MapId } from '../settings'
import type { Cuttable } from '../types'

/** Hits closer together than this (s) keep the combo going. */
export const COMBO_WINDOW_S = 3
/** Every this many hits in a row raise the score multiplier by one… */
const HITS_PER_STEP = 5
/** …up to this. */
const MAX_MULT = 5
/** Destruction ratios announced with a banner, in order. */
export const MILESTONES = [0.25, 0.5, 0.75] as const

/** Kinds that do not count as the city: they drive or sail around, or are the ground itself. */
const NOT_CITY = new Set(['ground', 'car', 'ship'])
const tmpBox = new THREE.Box3()
const tmpSize = new THREE.Vector3()

/** Volume (m³, bounding boxes) of the city still standing: static, cuttable buildings, trees and props. */
export function standingVolume(objects: Cuttable[]): number {
  let v = 0
  for (const o of objects) {
    if (o.dynamic || !o.cuttable || NOT_CITY.has(String(o.mesh.userData.kind))) continue
    tmpBox.setFromObject(o.mesh).getSize(tmpSize)
    v += tmpSize.x * tmpSize.y * tmpSize.z
  }
  return v
}

/** How much of the city is gone (0..1), never going back down, with a milestone the first time each is passed. */
export class DestructionMeter {
  private readonly initial: number
  private best = 0
  private announced = 0

  constructor(initialVolume: number) {
    this.initial = initialVolume
  }

  update(standing: number): { ratio: number; milestone: number | null } {
    const r = this.initial > 0 ? Math.min(1, Math.max(0, 1 - standing / this.initial)) : 0
    this.best = Math.max(this.best, r)
    let milestone: number | null = null
    while (this.announced < MILESTONES.length && this.best >= MILESTONES[this.announced]) milestone = MILESTONES[this.announced++]
    return { ratio: this.best, milestone }
  }
}

/** Things destroyed in quick succession: count and score multiplier. */
export class ComboCounter {
  private count = 0
  private lastHit = -Infinity

  hit(t: number): { count: number; mult: number } {
    this.count = t - this.lastHit <= COMBO_WINDOW_S ? this.count + 1 : 1
    this.lastHit = t
    return { count: this.count, mult: Math.min(MAX_MULT, 1 + Math.floor(this.count / HITS_PER_STEP)) }
  }

  /** Combo still running at time t (0 once the window has passed). */
  current(t: number): number {
    return t - this.lastHit <= COMBO_WINDOW_S ? this.count : 0
  }
}

/** Points for destroying something `size` m across (bounding-box diagonal), times the combo multiplier. */
export function pointsFor(size: number, mult: number): number {
  return Math.max(1, Math.round(size)) * 10 * mult
}

const bestKey = (map: MapId) => `tebas-jari.best.${map}`

export function loadBest(s: Pick<Storage, 'getItem'>, map: MapId): number {
  try {
    const v = Number(s.getItem(bestKey(map)))
    return Number.isFinite(v) && v > 0 ? v : 0
  } catch {
    return 0
  }
}

/** Keep the higher of the stored best and `score`. */
export function saveBest(s: Pick<Storage, 'getItem' | 'setItem'>, map: MapId, score: number): void {
  try {
    if (score > loadBest(s, map)) s.setItem(bestKey(map), String(score))
  } catch {
    /* storage unavailable */
  }
}
