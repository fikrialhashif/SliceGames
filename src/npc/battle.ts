import * as THREE from 'three'
import { collide } from '../player/collision'
import type { Rect } from '../player/collision'
import { RUIN_GATES } from '../world/ruins'
import { fling, hitNpc, makeNpc, stepNpc, type Npc } from './brain'
import { PlayerHealth } from './health'
import { damageFor, DIFFICULTIES, type DamageSource, type Difficulty, type DifficultyId, type EnemyKind } from './roster'
import { planWaves, WaveRunner, type Wave } from './waves'

/** Arrow and thrown-rock speeds (m/s), and how close to where they land still counts as a hit (m). */
const ARROW_SPEED = 26
const ROCK_SPEED = 17
const ARROW_HIT_R = 1.3
const ROCK_HIT_R = 2.6
/** Sources that blow a slime apart instead of splitting it. */
const AREA: readonly DamageSource[] = ['hole', 'grieta', 'astral', 'storm']
/** The boss calls these when it reaches phase 2 and phase 3. */
const BOSS_HELP: Record<number, EnemyKind[]> = { 2: ['golem', 'slime', 'wolf', 'wolf'], 3: ['golem', 'hawk', 'hawk', 'soldier', 'archer'] }

export type V3 = { x: number; y: number; z: number }
export interface Projectile {
  from: V3
  to: { x: number; z: number }
  /** launch time and flight time (s) */
  t0: number
  dur: number
  damage: number
  rock: boolean
}

export interface BattleFrame {
  spawned: Npc[]
  defeated: { npc: Npc; by: DamageSource }[]
  /** blows that landed on the player: damage taken and where it came from */
  hurt: { damage: number; from: { x: number; z: number } }[]
  windups: Npc[]
  charges: Npc[]
  shots: Projectile[]
  landed: Projectile[]
  /** thrown enemies hitting the ground */
  lands: { npc: Npc; speed: number }[]
  waveStarted: number | null
  waveCleared: { wave: number; unhurt: boolean } | null
  /** the boss entered this phase */
  phase: number | null
  won: boolean
  lost: boolean
}

const emptyFrame = (): BattleFrame => ({ spawned: [], defeated: [], hurt: [], windups: [], charges: [], shots: [], landed: [], lands: [], waveStarted: null, waveCleared: null, phase: null, won: false, lost: false })

/** Reruntuhan Rune's fight: the waves, every enemy, their arrows and rocks, and the player's health. */
export class Battle {
  readonly diff: Difficulty
  readonly difficulty: DifficultyId
  readonly health: PlayerHealth
  readonly runner: WaveRunner
  readonly npcs: Npc[] = []
  readonly projectiles: Projectile[] = []
  over: 'won' | 'lost' | null = null
  private readonly rand: () => number
  private pendingSpawn: Npc[] = []
  private pendingDefeat: { npc: Npc; by: DamageSource }[] = []
  private hurtThisWave = false

  private readonly gates: { x: number; z: number }[]

  /** `gates`: where enemies come out (the first one for the boss); the ruins' gates by default. */
  constructor(difficulty: DifficultyId, rand: () => number = Math.random, opts: { waves?: Wave[]; gates?: { x: number; z: number }[] } = {}) {
    this.gates = opts.gates?.length ? opts.gates : RUIN_GATES
    this.difficulty = difficulty
    this.diff = DIFFICULTIES[difficulty]
    this.rand = rand
    this.health = new PlayerHealth(this.diff)
    this.runner = new WaveRunner(opts.waves ?? planWaves(this.diff))
  }

  /** Bring an enemy out at (x, z), facing the plaza. */
  place(kind: EnemyKind, x: number, z: number): Npc {
    const n = makeNpc(kind, x, z, Math.atan2(-x, -z), this.diff.enemyHp)
    this.npcs.push(n)
    this.pendingSpawn.push(n)
    return n
  }

  /** The boss being fought, if it is up. */
  get boss(): Npc | null {
    return this.npcs.find((n) => n.kind === 'boss') ?? null
  }

  private spawnAtGate(kind: EnemyKind): void {
    const gs = this.gates
    const g = kind === 'boss' ? gs[0] : gs[Math.floor(this.rand() * gs.length) % gs.length]
    this.place(kind, g.x + (this.rand() - 0.5) * 3, g.z + (this.rand() - 0.5) * 3)
  }

  /** Hurt `n` with `source` at `power`, shoved by `knock` (m/s). True when it went down. */
  damage(n: Npc, source: DamageSource, power: number, knock: { x: number; z: number } | null, t: number): boolean {
    if (!this.npcs.includes(n) || n.state === 'dead') return false
    const down = hitNpc(n, damageFor(n.kind, source, power), knock, t)
    if (down) this.pendingDefeat.push({ npc: n, by: source })
    return down
  }

  private live(): Npc[] {
    return this.npcs.filter((n) => n.state !== 'dead' && n.state !== 'rise')
  }

  /** A blast at `c` of `radius`: hurts (more at the centre) and throws out what is inside. Returns who was hit. */
  blast(c: V3, radius: number, source: DamageSource, power: number, t: number): Npc[] {
    const out: Npc[] = []
    for (const n of this.live()) {
      const dx = n.x - c.x
      const dz = n.z - c.z
      const dy = n.y + n.spec.height / 2 - c.y
      const d = Math.hypot(dx, dz, dy * 0.5)
      if (d > radius + n.spec.radius) continue
      const f = 1 - 0.6 * Math.min(1, d / radius)
      const flat = Math.hypot(dx, dz) || 1
      const push = Math.min(14, 9 * f * power)
      this.damage(n, source, power * f, { x: (dx / flat) * push, z: (dz / flat) * push }, t)
      out.push(n)
    }
    return out
  }

  /** Golpe Ventis: a cone from `o` along `dir` (unit, flat). Shoves and hurts what is inside. */
  cone(o: { x: number; z: number }, dir: { x: number; z: number }, range: number, cosHalf: number, source: DamageSource, power: number, t: number): Npc[] {
    const out: Npc[] = []
    for (const n of this.live()) {
      const dx = n.x - o.x
      const dz = n.z - o.z
      const d = Math.hypot(dx, dz)
      if (d > range || d < 1e-6 || (dx * dir.x + dz * dir.z) / d < cosHalf) continue
      const f = 1 - 0.5 * (d / range)
      const push = 14 * power * f
      this.damage(n, source, power * f, { x: (dx / d) * push, z: (dz / d) * push }, t)
      out.push(n)
    }
    return out
  }

  /** The nearest enemy along a ray (unit `dir`) within `range`. */
  ray(o: THREE.Vector3, dir: THREE.Vector3, range: number): { npc: Npc; dist: number; point: THREE.Vector3 } | null {
    let best: { npc: Npc; dist: number; point: THREE.Vector3 } | null = null
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const onRay = new THREE.Vector3()
    const onSeg = new THREE.Vector3()
    const seg = new THREE.Ray()
    for (const n of this.live()) {
      const r = n.spec.radius
      a.set(n.x, n.y + Math.min(r, n.spec.height / 2), n.z)
      b.set(n.x, n.y + Math.max(n.spec.height - r, n.spec.height / 2), n.z)
      seg.set(o, dir)
      const d2 = seg.distanceSqToSegment(a, b, onRay, onSeg)
      const hitR = Math.max(r, 0.45) * 1.15
      if (d2 > hitR * hitR) continue
      const along = onRay.clone().sub(o).dot(dir) - Math.sqrt(hitR * hitR - d2)
      if (along < 0 || along > range || (best && along >= best.dist)) continue
      best = { npc: n, dist: along, point: o.clone().addScaledVector(dir, along) }
    }
    return best
  }

  /** Vacío Eterno's pull: draws enemies in toward `c` and wears them down. */
  pull(c: { x: number; z: number }, radius: number, dt: number, t: number): void {
    for (const n of this.live()) {
      if (n.state === 'held' || n.state === 'flung') continue
      const dx = c.x - n.x
      const dz = c.z - n.z
      const d = Math.hypot(dx, dz)
      if (d > radius || d < 0.5) continue
      const heavy = n.kind === 'boss' ? 0.15 : n.kind === 'golem' ? 0.5 : 1
      const step = Math.min(d - 0.5, 9 * heavy * (1 - d / radius) * dt)
      n.x += (dx / d) * step
      n.z += (dz / d) * step
      this.damage(n, 'hole', 0.15 * dt, null, t)
    }
  }

  /** Alzar Lumen picks up `n`; false for the heavy ones. */
  grab(n: Npc): boolean {
    if (!n.spec.liftable || n.state === 'dead' || n.state === 'rise' || !this.npcs.includes(n)) return false
    n.state = 'held'
    n.vx = n.vy = n.vz = 0
    return true
  }

  holdAt(n: Npc, p: V3): void {
    if (n.state !== 'held') return
    n.x = p.x
    n.y = p.y
    n.z = p.z
  }

  throwNpc(n: Npc, v: V3): void {
    if (n.state === 'held') fling(n, v)
  }

  /** Let go of a held enemy without throwing it: it drops. */
  drop(n: Npc): void {
    if (n.state === 'held') fling(n, { x: 0, y: 0, z: 0 })
  }

  update(dt: number, t: number, p: { x: number; z: number }, rects: Rect[]): BattleFrame {
    const f = emptyFrame()
    if (this.over) return f
    // Waves.
    const w = this.runner.update(t, this.npcs.filter((n) => n.state !== 'dead').length)
    for (const k of w.spawn) this.spawnAtGate(k)
    if (w.started !== null) {
      f.waveStarted = w.started
      this.hurtThisWave = false
    }
    // Every enemy acts.
    for (const n of this.npcs) {
      for (const e of stepNpc(n, dt, t, p)) {
        if (e.type === 'windup') f.windups.push(n)
        else if (e.type === 'charge') f.charges.push(n)
        else if (e.type === 'hit') {
          if (this.health.hurt(e.damage, t)) {
            f.hurt.push({ damage: e.damage * this.diff.damage, from: { x: n.x, z: n.z } })
            this.hurtThisWave = true
          }
        } else if (e.type === 'shoot') {
          const dist = Math.hypot(e.to.x - e.from.x, e.to.z - e.from.z)
          const pr: Projectile = { from: e.from, to: e.to, t0: t, dur: Math.max(0.3, dist / (e.rock ? ROCK_SPEED : ARROW_SPEED)), damage: e.damage, rock: e.rock }
          this.projectiles.push(pr)
          f.shots.push(pr)
        } else if (e.type === 'land') {
          f.lands.push({ npc: n, speed: e.speed })
          this.damage(n, 'lift', Math.min(2, Math.max(0.5, e.speed / 12)), null, t)
        } else if (e.type === 'phase') {
          f.phase = e.phase
          this.runner.add(BOSS_HELP[e.phase] ?? [])
        }
      }
    }
    this.separate(rects)
    // Arrows and rocks land where the player stood when they were loosed.
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]
      if (t - pr.t0 < pr.dur) continue
      this.projectiles.splice(i, 1)
      f.landed.push(pr)
      if (Math.hypot(p.x - pr.to.x, p.z - pr.to.z) <= (pr.rock ? ROCK_HIT_R : ARROW_HIT_R) && this.health.hurt(pr.damage, t)) {
        f.hurt.push({ damage: pr.damage * this.diff.damage, from: { x: pr.from.x, z: pr.from.z } })
        this.hurtThisWave = true
      }
    }
    // The fallen leave (a cut slime splits first).
    for (const d of this.pendingDefeat) {
      const i = this.npcs.indexOf(d.npc)
      if (i >= 0) this.npcs.splice(i, 1)
      f.defeated.push(d)
      if (d.npc.kind === 'slime' && !AREA.includes(d.by)) {
        for (const s of [-1, 1]) {
          const kid = this.place('slimelet', d.npc.x + s * 0.8, d.npc.z)
          kid.state = 'chase'
          kid.timer = 0
          kid.y = 0
        }
      }
    }
    this.pendingDefeat = []
    f.spawned = this.pendingSpawn
    this.pendingSpawn = []
    if (w.cleared !== null) f.waveCleared = { wave: w.cleared, unhurt: !this.hurtThisWave }
    if (w.won) {
      f.won = true
      this.over = 'won'
    }
    this.health.update(dt, t)
    if (this.health.down) {
      f.lost = true
      this.over = 'lost'
    }
    return f
  }

  /** Keep walkers out of the ruins and off each other. */
  private separate(rects: Rect[]): void {
    const walkers = this.npcs.filter((n) => n.state !== 'dead' && n.state !== 'held' && n.state !== 'flung')
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i]
      for (let j = i + 1; j < walkers.length; j++) {
        const b = walkers[j]
        if (a.spec.flying !== b.spec.flying) continue
        let dx = b.x - a.x
        let dz = b.z - a.z
        let d = Math.hypot(dx, dz)
        const min = a.spec.radius + b.spec.radius
        if (d >= min) continue
        if (d < 1e-6) {
          dx = a.id < b.id ? 1 : -1
          dz = 0.3
          d = Math.hypot(dx, dz)
        }
        const push = (min - d) / 2
        const wa = a.kind === 'boss' ? 0.1 : 1
        const wb = b.kind === 'boss' ? 0.1 : 1
        a.x -= (dx / d) * push * wa
        a.z -= (dz / d) * push * wa
        b.x += (dx / d) * push * wb
        b.z += (dz / d) * push * wb
      }
      if (!a.spec.flying && a.state !== 'rise' && a.kind !== 'boss') {
        const q = collide(a, a.spec.radius, rects)
        a.x = q.x
        a.z = q.z
      }
    }
  }
}
