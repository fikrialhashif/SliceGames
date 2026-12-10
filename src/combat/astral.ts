import * as THREE from 'three'
import { runeRadius } from '../world/runeBurst'
import type { SliceWorld } from '../slicing/applySwipe'

/** Lluvia Astral: points needed to fill the meter. */
export const ASTRAL_FULL = 6000
/** Both palms open this long (s) to cast. */
export const TWO_PALMS_S = 0.8
export const METEOR_COUNT = 12
/** Meteors land over this long (s). */
export const RAIN_S = 4
/** A meteor tears loose what stands within this (m). */
export const METEOR_RADIUS = 14
/** The summoning (sky darkening, light pillar, runes opening) before the first meteor (s). */
export const OPEN_S = 0.9
/** Seconds a meteor takes from its rune to the ground; the finale falls slower, it is so big. */
export const FALL_S = 0.85
export const BIG_FALL_S = 1.35
/** The finale lands this long after the last of the rain sets off, this far ahead (m), and tears up this much (m). */
const FINALE_GAP = 0.9
const FINALE_D = 52
export const FINALE_RADIUS = 26
const FINALE_MAX = 26
/** After the finale, the darkened sky clears over this long (s). */
export const DREAD_FADE_S = 2.6
const DREAD_RISE_S = 0.35
/** Biggest thing (m, box diagonal) one meteor tears loose. */
const TEAR_SIZE = 90
const MAX_PER_STRIKE = 12
const THROW_SPEED = 26
const THROW_LIFT = 16
/** Where meteors land: this far ahead (m), up to SPREAD to either side. */
const NEAR = 28
const FAR = 100
const SPREAD = 40

/** Fills from points scored; full = ready to cast. */
export class AstralMeter {
  private pts = 0

  get fill(): number {
    return Math.min(1, this.pts / ASTRAL_FULL)
  }

  get ready(): boolean {
    return this.pts >= ASTRAL_FULL
  }

  add(points: number): void {
    this.pts = Math.min(ASTRAL_FULL, this.pts + Math.max(0, points))
  }

  /** Empty it to cast; false if it was not full. */
  spend(): boolean {
    if (!this.ready) return false
    this.pts = 0
    return true
  }
}

/** The cast gesture: two open palms at once, held for TWO_PALMS_S. Fires once per raise. */
export class TwoPalms {
  private held = 0
  private spent = false

  /** 0..1 while both palms are up (and the meter is full). */
  get progress(): number {
    return Math.min(1, this.held / TWO_PALMS_S)
  }

  /** `poses`: the pose of every hand seen this frame. True on the frame the spell is cast. */
  push(poses: readonly (string | null)[], ready: boolean, dt: number): boolean {
    const both = poses.length >= 2 && poses.filter((p) => p === 'open').length >= 2
    if (!both) {
      this.held = 0
      this.spent = false
      return false
    }
    if (!ready || this.spent) {
      this.held = 0
      return false
    }
    this.held += dt
    if (this.held < TWO_PALMS_S) return false
    this.held = 0
    this.spent = true
    return true
  }
}

/** Where a meteor lands, when it sets off (s after the cast), and whether it is the giant finale. */
export type Meteor = { at: THREE.Vector3; delay: number; big?: boolean }

/** How long this meteor falls (s). */
export const fallTime = (m: Meteor): number => (m.big ? BIG_FALL_S : FALL_S)

/** When the last meteor lands (s after the cast). */
export function rainEnd(plan: readonly Meteor[]): number {
  return plan.reduce((e, m) => Math.max(e, m.delay + fallTime(m)), 0)
}

/**
 * How dark the sky is (0..1) `since` s after the cast, the last meteor landing at `end`: it darkens fast,
 * stays dark through the rain, then clears slowly after the finale.
 */
export function lluviaDread(since: number, end: number): number {
  if (since <= 0) return 0
  if (since < end) return Math.min(1, since / DREAD_RISE_S)
  const k = (since - end) / DREAD_FADE_S
  if (k >= 1) return 0
  return 0.5 + 0.5 * Math.cos(Math.PI * k)
}

/** Sky runes the meteors come out of: how many, and each one's share of the rain. */
export const PORTAL_COUNT = 4
/** Rune size (as a cut-face radius for RuneBursts), how far beyond the targets (m), how high, and the gap between runes. */
const PORTAL_FACE = 12
const PORTAL_BACK = 100
const PORTAL_Y = 72
const PORTAL_GAP = 38
/** The finale's rune: bigger, higher, in the middle. */
const BIG_FACE = 22
const BIG_Y = 96
/** The runes open one after another: the big one first, then from the middle outwards. */
const OPEN_FIRST = 0.28
const OPEN_STEP = 0.11
/** A rune stays open this long after its last meteor has left it. */
const PORTAL_HOLD_S = 0.6

/** A sky rune: centre, rune size (`face`, for RuneBursts) and drawn radius (m), when it opens and closes (s after the cast), and whether it is the finale's. */
export type Portal = { at: THREE.Vector3; face: number; radius: number; open: number; life: number; big: boolean }

/**
 * Open {@link PORTAL_COUNT} runes in a row across the sky beyond the targets, and hand each the meteors
 * landing on its side (left-most rune, left-most meteors); the finale gets a big rune of its own above the
 * middle. Returns the runes, each meteor's start point (inside its rune) and which rune it leaves from.
 */
export function meteorPortals(plan: readonly Meteor[], eye: THREE.Vector3, n = PORTAL_COUNT): { portals: Portal[]; from: THREE.Vector3[]; portalOf: number[] } {
  const rain = plan.map((_, i) => i).filter((i) => !plan[i].big)
  const big = plan.map((_, i) => i).filter((i) => plan[i].big)
  const mid = rain.reduce((a, i) => a.add(plan[i].at), new THREE.Vector3()).divideScalar(Math.max(1, rain.length))
  const away = mid.clone().sub(eye).setY(0)
  if (away.lengthSq() < 1e-9) away.set(0, 0, -1)
  away.normalize()
  const side = new THREE.Vector3(-away.z, 0, away.x)
  const centre = mid.clone().addScaledVector(away, PORTAL_BACK).setY(PORTAL_Y)
  const radius = runeRadius(PORTAL_FACE)
  // From the middle outwards: rank of each rune by its distance from the centre.
  const offs = Array.from({ length: n }, (_, k) => k - (n - 1) / 2)
  const rankOut = offs.map((o, k) => offs.filter((p, j) => Math.abs(p) < Math.abs(o) || (Math.abs(p) === Math.abs(o) && j < k)).length)
  const portals: Portal[] = offs.map((o, k) => ({
    at: centre.clone().addScaledVector(side, o * PORTAL_GAP),
    face: PORTAL_FACE,
    radius,
    open: OPEN_FIRST + (rankOut[k] + (big.length ? 1 : 0)) * OPEN_STEP,
    life: 0,
    big: false,
  }))
  const per = Math.ceil(rain.length / n)
  const from: THREE.Vector3[] = []
  const portalOf: number[] = []
  const order = [...rain].sort((a, b) => plan[a].at.dot(side) - plan[b].at.dot(side))
  order.forEach((i, rank) => {
    const k = Math.min(n - 1, Math.floor(rank / per))
    const j = rank % per
    const p = portals[k]
    portalOf[i] = k
    // Fanned a little across the rune so a rune's meteors do not share one line.
    from[i] = p.at.clone().addScaledVector(side, (j - (per - 1) / 2) * radius * 0.25)
    p.life = Math.max(p.life, plan[i].delay + PORTAL_HOLD_S)
  })
  if (big.length) {
    const p: Portal = { at: centre.clone().setY(BIG_Y), face: BIG_FACE, radius: runeRadius(BIG_FACE), open: OPEN_FIRST, life: 0, big: true }
    portals.push(p)
    for (const i of big) {
      portalOf[i] = portals.length - 1
      from[i] = p.at.clone()
      p.life = Math.max(p.life, plan[i].delay + PORTAL_HOLD_S)
    }
  }
  return { portals, from, portalOf }
}

/** Where and when the meteors land: ahead of `eye` along `forward`, in time order. */
export function planMeteors(eye: THREE.Vector3, forward: THREE.Vector3, rand: () => number): Meteor[] {
  const fwd = forward.clone().setY(0)
  if (fwd.lengthSq() < 1e-9) fwd.set(0, 0, -1)
  fwd.normalize()
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x)
  const out: Meteor[] = []
  for (let i = 0; i < METEOR_COUNT; i++) {
    // Even slots in time with a little jitter; depth and side at random.
    const delay = OPEN_S + Math.min(RAIN_S, ((i + 0.2 + rand() * 0.6) / METEOR_COUNT) * RAIN_S)
    const d = NEAR + (FAR - NEAR) * rand()
    const s = (rand() * 2 - 1) * SPREAD
    out.push({ at: eye.clone().setY(0).addScaledVector(fwd, d).addScaledVector(side, s), delay })
  }
  // The finale: one giant meteor straight ahead, after a breath.
  out.push({ at: eye.clone().setY(0).addScaledVector(fwd, FINALE_D), delay: out[out.length - 1].delay + FINALE_GAP, big: true })
  return out
}

export type Struck = { kind: string; point: THREE.Vector3; size: number }

const box = new THREE.Box3()
const sizeV = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** One meteor (or a lightning bolt, with a smaller `radius`) lands at `at` (ground): what stands near is torn loose and thrown out and up, nearest first. */
export function meteorStrike(w: SliceWorld, at: THREE.Vector3, tSec: number, radius = METEOR_RADIUS, max = radius >= FINALE_RADIUS ? FINALE_MAX : MAX_PER_STRIKE): Struck[] {
  const near: { o: SliceWorld['objects'][number]; c: THREE.Vector3; d: number; size: number }[] = []
  for (const o of w.objects) {
    if (!o.cuttable || o.mesh.userData.kind === 'ground' || o.mesh.parent === null) continue
    box.setFromObject(o.mesh)
    const c = box.getCenter(new THREE.Vector3())
    const size = box.getSize(sizeV).length()
    // Distance to the box footprint, so a big building next to the impact counts.
    const dx = Math.max(box.min.x - at.x, 0, at.x - box.max.x)
    const dz = Math.max(box.min.z - at.z, 0, at.z - box.max.z)
    const d = Math.hypot(dx, dz)
    if (d <= radius && (o.dynamic || size <= TEAR_SIZE)) near.push({ o, c, d, size })
  }
  near.sort((a, b) => a.d - b.d)
  const out: Struck[] = []
  for (const { o, c, d, size } of near.slice(0, max)) {
    const torn = !o.dynamic
    if (torn) {
      o.dynamic = true
      o.mesh.userData.moving = false
      w.physics.addDynamic(o.mesh)
      w.pieces.add(o.mesh, tSec)
    }
    const k = Math.max(0.4, 1 - d / radius)
    const dir = c.clone().sub(at).setY(0)
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0)
    dir.normalize()
    w.physics.push(o.mesh, dir.multiplyScalar(THROW_SPEED * k).addScaledVector(UP, THROW_LIFT * k), c.clone().add(new THREE.Vector3(0, size * 0.2, 0)))
    if (torn) out.push({ kind: o.mesh.userData.kind ?? 'piece', point: c.setY(0), size })
  }
  return out
}
