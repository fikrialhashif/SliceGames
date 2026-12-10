import * as THREE from 'three'
import type { SlashSound } from '../audio/sound'
import { t as tx } from '../i18n'
import type { Rect } from '../player/collision'
import { BattleHud, BOSS_NAME, hurtAngle, waveLabel } from '../ui/battleHud'
import type { MissionEvent } from '../world/missions'
import { Battle, type V3 } from './battle'
import type { Npc } from './brain'
import type { DamageSource, DifficultyId } from './roster'
import { NpcView } from './npcView'

/** What the battle needs from the game around it. */
export interface DirectorHooks {
  /** Score (as a points "size") for an enemy knocked out, feeding the combo. */
  scored(size: number, t: number, kind: string, by: DamageSource): void
  mission(e: MissionEvent): void
  sound: SlashSound | null
  shake(k: number): void
  flash(k: number): void
  dust(at: THREE.Vector3, n: number, spread: number): void
  debris(at: THREE.Vector3, color: THREE.Color, n: number): void
  /** The battle is over. */
  ended(won: boolean): void
  /** A wave (1-based) started, out of `total`; `boss` when it brings the boss. */
  wave?(n: number, total: number, boss: boolean): void
  /** The boss reached phase 2 or 3. */
  phase?(n: number): void
}

/** The parts of the HUD the director drives (a stand-in in tests). */
export type HudLike = Pick<BattleHud, 'setHealth' | 'setWave' | 'setBoss' | 'hurt' | 'call' | 'show' | 'remove'>

/** How far Corte Arcano reaches enemies (m), and how close on screen the stroke must pass. */
const SLICE_REACH = 38
/** Alzar Lumen: an enemy within this screen distance (NDC) of the pinch is picked up; it is held this far out (m). */
const GRAB_NDC = 0.12
const HOLD_DIST = 6
const THROW_SPEED = 22
const RUNE_DUST = new THREE.Color(0x4dffd2)
const BODY_DUST: Partial<Record<string, number>> = { golem: 0x6f6c63, boss: 0x6f6c63, slime: 0x5fd26a, slimelet: 0x5fd26a, wolf: 0x7d7f86, boar: 0x6a4a34 }

/** Runs Reruntuhan Rune's battle inside the game: enemies, their looks and sounds, the HUD, and every skill's hits. */
export class BattleDirector {
  readonly battle: Battle
  readonly view: NpcView
  readonly hud: HudLike
  defeated = 0
  private readonly hooks: DirectorHooks
  private readonly tmp = new THREE.Vector3()
  private readonly ray = new THREE.Raycaster()
  private boss = false

  constructor(scene: THREE.Scene, difficulty: DifficultyId, hooks: DirectorHooks, hud?: HudLike, battle?: Battle) {
    this.battle = battle ?? new Battle(difficulty)
    this.view = new NpcView(scene)
    this.hud = hud ?? new BattleHud(difficulty)
    this.hooks = hooks
    this.hud.setHealth(this.battle.health.hp, this.battle.health.max)
  }

  /** The wave being fought (or next, while resting), 1-based. */
  get wave(): number {
    return this.battle.runner.index + 1
  }

  results(): { over: 'won' | 'lost' | null; wave: number; total: number; difficulty: DifficultyId; defeated: number } {
    return { over: this.battle.over, wave: this.wave, total: this.battle.runner.total, difficulty: this.battle.difficulty, defeated: this.defeated }
  }

  private near(at: { x: number; z: number }, camera: THREE.Camera, far = 45): number {
    return Math.max(0, 1 - Math.hypot(at.x - camera.position.x, at.z - camera.position.z) / far)
  }

  update(dt: number, t: number, camera: THREE.Camera, yaw: number, rects: Rect[]): void {
    const b = this.battle
    const p = { x: camera.position.x, z: camera.position.z }
    const f = b.update(dt, t, p, rects)
    const s = this.hooks.sound
    for (const n of f.spawned) if (n.state === 'rise') this.hooks.dust(new THREE.Vector3(n.x, 0.2, n.z), 6, 2.5)
    for (const n of f.windups) s?.windup(this.near(n, camera), n.kind === 'golem' || n.kind === 'boss' || n.kind === 'boar')
    for (const pr of f.shots) s?.enemyShot(pr.rock, this.near(pr.from, camera))
    for (const pr of f.landed) {
      const at = new THREE.Vector3(pr.to.x, 0.2, pr.to.z)
      if (pr.rock) {
        this.hooks.dust(at, 10, 3)
        this.hooks.debris(at, new THREE.Color(0x5d5a52), 10)
        this.hooks.shake(0.2 + 0.4 * this.near(pr.to, camera, 20))
      }
    }
    for (const l of f.lands) this.hooks.dust(new THREE.Vector3(l.npc.x, 0.2, l.npc.z), 8, 2)
    for (const h of f.hurt) {
      const share = h.damage / b.health.max
      this.hud.hurt(hurtAngle(yaw, p, h.from), share)
      s?.playerHurt(share)
      this.hooks.shake(0.3 + share * 3)
      this.hooks.flash(0.15)
    }
    for (const d of f.defeated) this.down(d.npc, d.by, t, camera)
    if (f.waveStarted !== null) {
      const total = b.runner.total
      const bossWave = b.runner.hasBoss && f.waveStarted === total
      const fights = b.runner.hasBoss ? total - 1 : total
      this.hooks.wave?.(f.waveStarted, total, bossWave)
      s?.waveHorn(bossWave)
      if (bossWave) {
        this.hud.call(BOSS_NAME(), tx('Bos datang!', 'The boss is coming!'))
        setTimeout(() => s?.bossRoar(), 900)
      } else this.hud.call(tx(`Gelombang ${f.waveStarted}`, `Wave ${f.waveStarted}`), tx(`dari ${fights}`, `of ${fights}`))
    }
    if (f.waveCleared) {
      this.hooks.mission({ type: 'wave', wave: f.waveCleared.wave, unhurt: f.waveCleared.unhurt })
      if (!f.won) this.hud.call(tx('Gelombang bersih!', 'Wave cleared!'), f.waveCleared.unhurt ? tx('Tanpa terluka', 'Unhurt') : '')
    }
    if (f.phase !== null) {
      this.hooks.phase?.(f.phase)
      s?.bossRoar()
      this.hooks.shake(0.6)
      this.hud.call(tx('Raksasa Rune mengamuk!', 'The Rune Colossus rages!'), tx('Ia memanggil bantuan', 'It calls for help'))
    }
    if (f.won) {
      this.hooks.mission({ type: 'victory', difficulty: b.difficulty })
      s?.battleEnd(true)
      this.hud.call(tx('Menang!', 'Victory!'))
      this.hooks.ended(true)
    }
    if (f.lost) {
      s?.battleEnd(false)
      this.hud.call(tx('Tumbang', 'Fallen'))
      this.hooks.ended(false)
    }
    // HUD.
    const boss = b.boss
    if (boss && !this.boss) this.boss = true
    this.hud.setBoss(boss ? boss.hp / boss.maxHp : null)
    this.hud.setHealth(b.health.hp, b.health.max)
    const left = b.npcs.filter((n) => n.state !== 'dead').length + b.runner.waiting
    this.hud.setWave(b.over ? '' : waveLabel(this.wave, b.runner.total, left, b.runner.restLeft(t), b.runner.hasBoss))
    this.view.update(b.npcs, b.projectiles, t, dt, camera)
  }

  private down(n: Npc, by: DamageSource, t: number, camera: THREE.Camera): void {
    this.defeated++
    this.view.fall(n, t)
    const at = new THREE.Vector3(n.x, n.y + n.spec.height * 0.5, n.z)
    const heavy = n.kind === 'golem' || n.kind === 'boss'
    this.hooks.debris(at, new THREE.Color(BODY_DUST[n.kind] ?? 0x8a7a68), heavy ? 26 : 10)
    this.hooks.debris(at, RUNE_DUST, heavy ? 18 : 8)
    this.hooks.dust(at.clone().setY(0.3), heavy ? 12 : 5, heavy ? 4 : 1.5)
    this.hooks.sound?.enemyDown(heavy, this.near(n, camera))
    this.hooks.scored(n.spec.points, t, n.kind, by)
    this.hooks.mission({ type: 'defeat', enemy: n.kind, by })
    if (n.kind === 'boss') {
      this.hooks.shake(1.2)
      this.hooks.flash(0.6)
    }
  }

  private hit(ns: Npc[]): void {
    for (const n of ns) this.view.flash(n)
  }

  /** The nearest enemy on the ray through screen point `aim` (NDC), for Bala Ígnea. */
  bolt(camera: THREE.Camera, aim: { x: number; y: number }, range: number): { npc: Npc; dist: number; point: THREE.Vector3 } | null {
    this.ray.setFromCamera(new THREE.Vector2(aim.x, aim.y), camera)
    return this.battle.ray(this.ray.ray.origin, this.ray.ray.direction, range)
  }

  /** A bolt arrived at `npc`. */
  boltHit(npc: Npc, from: THREE.Vector3, t: number): void {
    const dx = npc.x - from.x
    const dz = npc.z - from.z
    const d = Math.hypot(dx, dz) || 1
    this.battle.damage(npc, 'gun', 1, { x: (dx / d) * 3, z: (dz / d) * 3 }, t)
    this.hit([npc])
  }

  blast(c: V3, radius: number, source: DamageSource, power: number, t: number): number {
    const ns = this.battle.blast(c, radius, source, power, t)
    this.hit(ns)
    return ns.length
  }

  cone(o: { x: number; z: number }, dir: { x: number; z: number }, range: number, cosHalf: number, source: DamageSource, power: number, t: number): number {
    const ns = this.battle.cone(o, dir, range, cosHalf, source, power, t)
    this.hit(ns)
    return ns.length
  }

  pull(c: { x: number; z: number }, radius: number, dt: number, t: number): void {
    this.battle.pull(c, radius, dt, t)
  }

  /** Corte Arcano drawn on screen from `a` to `b` (NDC): every enemy the stroke crosses is cut. */
  slice(a: { x: number; y: number }, b: { x: number; y: number }, camera: THREE.PerspectiveCamera, t: number): number {
    const aspect = camera.aspect
    const ax = a.x * aspect
    const bx = b.x * aspect
    const dx = bx - ax
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
    const fwd = camera.getWorldDirection(new THREE.Vector3())
    const hit: Npc[] = []
    for (const n of this.battle.npcs) {
      if (n.state === 'dead' || n.state === 'rise') continue
      const c = this.tmp.set(n.x, n.y + n.spec.height / 2, n.z)
      const toN = c.clone().sub(camera.position)
      const dist = toN.length()
      if (dist > SLICE_REACH || toN.dot(fwd) <= 0) continue
      const sc = c.clone().project(camera)
      const edge = c.clone().addScaledVector(right, Math.max(n.spec.radius, n.spec.height / 2)).project(camera)
      const r = Math.abs(edge.x - sc.x) * aspect
      const px = sc.x * aspect
      const k = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (sc.y - a.y) * dy) / len2)) : 0
      const off = Math.hypot(px - (ax + k * dx), sc.y - (a.y + k * dy))
      if (off > r) continue
      // Knocked along the stroke, in the world.
      const sw = right.clone().multiplyScalar(dx).add(new THREE.Vector3(0, dy, 0)).setY(0)
      const sl = sw.length() || 1
      this.battle.damage(n, 'slice', 1, { x: (sw.x / sl) * 4, z: (sw.z / sl) * 4 }, t)
      hit.push(n)
    }
    this.hit(hit)
    return hit.length
  }

  /** Alzar Lumen pinched at screen point `at` (NDC): picks up the liftable enemy nearest it on screen, if any. */
  grabAt(at: { x: number; y: number }, camera: THREE.PerspectiveCamera): Npc | null {
    let best: Npc | null = null
    let bestD = GRAB_NDC
    for (const n of this.battle.npcs) {
      if (!n.spec.liftable || n.state === 'dead' || n.state === 'rise') continue
      const sc = this.tmp.set(n.x, n.y + n.spec.height / 2, n.z).project(camera)
      if (sc.z > 1) continue
      if (camera.position.distanceTo(new THREE.Vector3(n.x, n.y, n.z)) > 30) continue
      const d = Math.hypot((sc.x - at.x) * camera.aspect, sc.y - at.y)
      if (d < bestD) {
        bestD = d
        best = n
      }
    }
    if (best && this.battle.grab(best)) {
      this.hit([best])
      return best
    }
    return null
  }

  /** Hold `n` out where the pinch points, `HOLD_DIST` m from the eye. */
  holdAt(n: Npc, at: { x: number; y: number }, camera: THREE.Camera): void {
    this.ray.setFromCamera(new THREE.Vector2(at.x, at.y), camera)
    const p = this.ray.ray.at(HOLD_DIST, this.tmp)
    this.battle.holdAt(n, { x: p.x, y: Math.max(0.5, p.y - n.spec.height / 2), z: p.z })
  }

  /** Let go: thrown along the view. */
  throwHeld(n: Npc, camera: THREE.Camera): void {
    const fwd = camera.getWorldDirection(new THREE.Vector3())
    this.battle.throwNpc(n, { x: fwd.x * THROW_SPEED, y: Math.max(4, fwd.y * THROW_SPEED + 5), z: fwd.z * THROW_SPEED })
  }

  isHeld(n: Npc | null): boolean {
    return !!n && n.state === 'held' && this.battle.npcs.includes(n)
  }

  show(on: boolean): void {
    this.hud.show(on)
  }

  dispose(): void {
    this.hud.remove()
    this.view.clear()
  }
}
