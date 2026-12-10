import { ENEMIES, type EnemyKind, type EnemySpec } from './roster'

/** Seconds an enemy takes to rise out of its rune gate; it cannot be hurt meanwhile. */
export const RISE_S = 1
/** A staggered enemy reels this long (s) and loses its windup. */
export const STAGGER_S = 0.45
/** A boar's charge speed (m/s) and how far past the player it runs (m). */
export const CHARGE_SPEED = 13
const CHARGE_OVERRUN = 4
/** Flyers start their dive from this horizontal distance (m) and dive this much faster than they fly. */
const DIVE_RANGE = 9
const DIVE_BOOST = 2.3
const HOVER: Partial<Record<EnemyKind, number>> = { bat: 3.5, hawk: 6.5 }
/** The boss throws a rock when the player is beyond its slam but within this range (m), at most this often (s). */
export const ROCK_RANGE = 50
const ROCK_EVERY_S = 5
export const ROCK_DAMAGE = 18
const GRAVITY = 20
/** Knockback fades by this factor per second. */
const KNOCK_DRAG = 4

export type NpcState = 'rise' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger' | 'held' | 'flung' | 'dead'

export interface Npc {
  id: number
  kind: EnemyKind
  spec: EnemySpec
  x: number
  y: number
  z: number
  /** facing: forward is (sin yaw, cos yaw) */
  yaw: number
  hp: number
  maxHp: number
  state: NpcState
  /** time left in the current timed state (s) */
  timer: number
  /** knockback (or flight, when flung) velocity, m/s */
  vx: number
  vy: number
  vz: number
  /** locked target of a charge or dive */
  lock: { x: number; y: number; z: number }
  /** the boss: 'rock' while winding up a throw */
  alt: 'rock' | null
  rockReady: number
  /** a strike already connected (a charge or dive hits once) */
  struck: boolean
  /** the boss's phase, 1..3 */
  phase: number
  /** distance run in the current charge */
  ran: number
}

export type NpcEvent =
  | { type: 'windup'; npc: Npc }
  | { type: 'hit'; npc: Npc; damage: number }
  | { type: 'shoot'; npc: Npc; from: { x: number; y: number; z: number }; to: { x: number; z: number }; damage: number; rock: boolean }
  | { type: 'charge'; npc: Npc }
  | { type: 'land'; npc: Npc; speed: number }
  | { type: 'phase'; npc: Npc; phase: number }

let nextId = 1

/** A fresh enemy at (x, z) facing `yaw`, its health scaled by `hpMul` (difficulty). */
export function makeNpc(kind: EnemyKind, x: number, z: number, yaw: number, hpMul: number): Npc {
  const spec = ENEMIES[kind]
  const hp = spec.hp * hpMul
  return { id: nextId++, kind, spec, x, y: 0, z, yaw, hp, maxHp: hp, state: 'rise', timer: RISE_S, vx: 0, vy: 0, vz: 0, lock: { x, y: 0, z }, alt: null, rockReady: 0, struck: false, phase: 1, ran: 0 }
}

/** The height a flyer hovers at (0 for walkers). */
export const hoverHeight = (n: Npc) => HOVER[n.kind] ?? 0

/** Hurt `n` by `damage` at time `t`, shoved by `knock` (m/s). True when this knocked it out. */
export function hitNpc(n: Npc, damage: number, knock: { x: number; z: number } | null, t: number): boolean {
  if (n.state === 'rise' || n.state === 'dead' || damage <= 0) return false
  n.hp = Math.max(0, n.hp - damage)
  if (knock) {
    n.vx += knock.x
    n.vz += knock.z
  }
  if (n.hp <= 0) {
    n.state = 'dead'
    return true
  }
  const heavy = damage >= n.maxHp * (n.kind === 'boss' ? 0.08 : 0.25)
  if ((heavy || knock) && n.state !== 'held' && n.state !== 'flung') {
    n.state = 'stagger'
    n.timer = STAGGER_S
    n.alt = null
  }
  void t
  return false
}

const speedOf = (n: Npc) => n.spec.speed * (1 + 0.25 * (n.phase - 1))

function face(n: Npc, x: number, z: number): void {
  if (Math.abs(x - n.x) + Math.abs(z - n.z) > 1e-6) n.yaw = Math.atan2(x - n.x, z - n.z)
}

/** Walk toward (or, with `dir` −1, away from) the point at the enemy's speed. */
function walk(n: Npc, x: number, z: number, dt: number, dir = 1): void {
  const dx = x - n.x
  const dz = z - n.z
  const d = Math.hypot(dx, dz)
  if (d < 1e-6) return
  const s = (speedOf(n) * dt * dir) / d
  n.x += dx * s
  n.z += dz * s
}

function startWindup(n: Npc, ev: NpcEvent[], alt: 'rock' | null = null): void {
  n.state = 'windup'
  n.timer = n.spec.windup
  n.alt = alt
  ev.push({ type: 'windup', npc: n })
}

/** One step of `n`'s behaviour at time `t` against the player standing at `p`. */
export function stepNpc(n: Npc, dt: number, t: number, p: { x: number; z: number }): NpcEvent[] {
  const ev: NpcEvent[] = []
  if (n.state === 'dead' || n.state === 'held') return ev
  const hover = hoverHeight(n)
  // Knockback (and a thrown enemy's flight).
  n.x += n.vx * dt
  n.z += n.vz * dt
  if (n.state === 'flung') {
    n.vy -= GRAVITY * dt
    n.y += n.vy * dt
    if (n.y <= 0) {
      const speed = Math.hypot(n.vx, n.vy, n.vz)
      n.y = 0
      n.vx = n.vy = n.vz = 0
      n.state = 'stagger'
      n.timer = STAGGER_S * 2
      ev.push({ type: 'land', npc: n, speed })
    }
    return ev
  }
  const drag = Math.exp(-KNOCK_DRAG * dt)
  n.vx *= drag
  n.vz *= drag
  if (n.kind === 'boss') {
    const next = n.hp <= n.maxHp / 3 ? 3 : n.hp <= (n.maxHp * 2) / 3 ? 2 : 1
    while (n.phase < next) {
      n.phase++
      ev.push({ type: 'phase', npc: n, phase: n.phase })
    }
  }
  const dist = Math.hypot(p.x - n.x, p.z - n.z)
  n.timer -= dt
  switch (n.state) {
    case 'rise':
      n.y = hover > 0 ? hover * (1 - Math.max(0, n.timer) / RISE_S) : -n.spec.height * Math.max(0, n.timer / RISE_S)
      if (n.timer <= 0) {
        n.y = hover
        n.state = 'chase'
        n.rockReady = t + 2
      }
      break
    case 'stagger':
    case 'recover':
      if (hover > 0) n.y += (hover - n.y) * Math.min(1, dt * 2)
      if (n.timer <= 0) n.state = 'chase'
      break
    case 'chase':
      chase(n, dt, t, p, dist, ev)
      break
    case 'windup':
      if (n.spec.attack !== 'charge' && n.spec.attack !== 'dive') face(n, p.x, p.z)
      if (n.spec.attack === 'dive') n.y += (hover + 0.8 - n.y) * Math.min(1, dt * 3)
      if (n.timer <= 0) release(n, t, p, dist, ev)
      break
    case 'strike':
      strike(n, dt, p, ev)
      break
  }
  if (hover === 0 && n.state !== 'rise') n.y = 0
  return ev
}

function chase(n: Npc, dt: number, t: number, p: { x: number; z: number }, dist: number, ev: NpcEvent[]): void {
  const s = n.spec
  const hover = hoverHeight(n)
  face(n, p.x, p.z)
  if (hover > 0) n.y += (hover - n.y) * Math.min(1, dt * 2)
  if (n.kind === 'boss' && dist > s.reach * 0.9 && dist <= ROCK_RANGE && t >= n.rockReady) {
    startWindup(n, ev, 'rock')
    return
  }
  switch (s.attack) {
    case 'melee':
      if (dist <= s.reach * 0.9) startWindup(n, ev)
      else if (dist > s.reach * 0.85) walk(n, p.x, p.z, dt)
      return
    case 'ranged':
      if (dist < s.reach * 0.5) walk(n, p.x, p.z, dt, -1)
      else if (dist > s.reach * 0.85) walk(n, p.x, p.z, dt)
      else startWindup(n, ev)
      return
    case 'charge':
      if (dist <= s.reach * 0.9) startWindup(n, ev)
      else walk(n, p.x, p.z, dt)
      return
    case 'dive':
      if (dist <= DIVE_RANGE) startWindup(n, ev)
      else walk(n, p.x, p.z, dt)
      return
  }
}

function release(n: Npc, t: number, p: { x: number; z: number }, dist: number, ev: NpcEvent[]): void {
  const s = n.spec
  if (n.alt === 'rock') {
    n.alt = null
    n.rockReady = t + ROCK_EVERY_S
    ev.push({ type: 'shoot', npc: n, from: { x: n.x, y: s.height * 0.9, z: n.z }, to: { x: p.x, z: p.z }, damage: ROCK_DAMAGE, rock: true })
    n.state = 'recover'
    n.timer = s.recover
    return
  }
  switch (s.attack) {
    case 'melee':
      if (dist <= s.reach + 0.4) ev.push({ type: 'hit', npc: n, damage: s.damage })
      n.state = 'recover'
      n.timer = s.recover
      return
    case 'ranged':
      ev.push({ type: 'shoot', npc: n, from: { x: n.x, y: s.height * 0.8, z: n.z }, to: { x: p.x, z: p.z }, damage: s.damage, rock: false })
      n.state = 'recover'
      n.timer = s.recover
      return
    case 'charge': {
      // Locked along the line to where the player stands now, running a little past.
      face(n, p.x, p.z)
      n.lock = { x: p.x, y: 0, z: p.z }
      n.ran = 0
      n.struck = false
      n.state = 'strike'
      n.timer = (dist + CHARGE_OVERRUN) / CHARGE_SPEED
      ev.push({ type: 'charge', npc: n })
      return
    }
    case 'dive':
      n.lock = { x: p.x, y: 1.3, z: p.z }
      n.struck = false
      n.state = 'strike'
      n.timer = 3
      ev.push({ type: 'charge', npc: n })
      return
  }
}

function strike(n: Npc, dt: number, p: { x: number; z: number }, ev: NpcEvent[]): void {
  const s = n.spec
  if (s.attack === 'charge') {
    const step = CHARGE_SPEED * dt
    n.x += Math.sin(n.yaw) * step
    n.z += Math.cos(n.yaw) * step
    if (!n.struck && Math.hypot(p.x - n.x, p.z - n.z) <= s.radius + 0.9) {
      n.struck = true
      ev.push({ type: 'hit', npc: n, damage: s.damage })
    }
  } else {
    // Dive: straight at the locked point, faster than it flies.
    const dx = n.lock.x - n.x
    const dy = n.lock.y - n.y
    const dz = n.lock.z - n.z
    const d = Math.hypot(dx, dy, dz)
    const step = Math.min(d, s.speed * DIVE_BOOST * dt)
    if (d > 1e-6) {
      n.x += (dx / d) * step
      n.y += (dy / d) * step
      n.z += (dz / d) * step
    }
    if (!n.struck && Math.hypot(p.x - n.x, 1.3 - n.y, p.z - n.z) <= s.reach) {
      n.struck = true
      ev.push({ type: 'hit', npc: n, damage: s.damage })
    }
    if (d - step < 0.05) n.timer = 0
  }
  if (n.timer <= 0) {
    n.state = 'recover'
    n.timer = s.recover
  }
}

/** Alzar Lumen let go of a held enemy: it flies with velocity `v` until it lands. */
export function fling(n: Npc, v: { x: number; y: number; z: number }): void {
  n.state = 'flung'
  n.vx = v.x
  n.vy = v.y
  n.vz = v.z
}
