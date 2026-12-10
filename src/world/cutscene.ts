import * as THREE from 'three'
import { t } from '../i18n'

/**
 * Cutscenes: short camera moves with black bars and captions, for the start of a game, the end of one,
 * Lluvia Astral, and the story told on the very first game. A shot moves the camera from one key to the
 * next ('eye': where the player looks from right now, so a cutscene leaves and lands on the live view).
 */

export type CameraKey = { pos: THREE.Vector3; look: THREE.Vector3 }
export type Key = CameraKey | 'eye'
export type Caption = { title: string; sub?: string; story?: boolean }
export type Shot = {
  dur: number
  from: Key
  to: Key
  /** Bends the path through this point (a quadratic curve). */
  via?: THREE.Vector3
  caption?: Caption
  /** Show the caster's silhouette where the player stands. */
  figure?: boolean
}

export type CutFrame = {
  pos: THREE.Vector3
  quat: THREE.Quaternion
  /** Black bars 0..1. */
  bars: number
  caption: Caption | null
  captionAlpha: number
  figure: boolean
  /** True on the frame it ends (played out or skipped). */
  done: boolean
}

/** Bars slide in and out this fast (s); a skip glides back to the eye this fast. */
const BARS_IN_S = 0.35
const BARS_OUT_S = 0.4
const CAPTION_FADE_S = 0.45
const SKIP_S = 0.3

export const totalLength = (shots: readonly Shot[]): number => shots.reduce((a, s) => a + s.dur, 0)

const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10)
const clamp01 = (k: number) => Math.min(1, Math.max(0, k))

const UP = new THREE.Vector3(0, 1, 0)
const mat = new THREE.Matrix4()

function lookQuat(pos: THREE.Vector3, look: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromRotationMatrix(mat.lookAt(pos, look, UP))
}

/** Plays one list of shots at a time. */
export class CutscenePlayer {
  private shots: readonly Shot[] = []
  private start0 = 0
  private skipAt: number | null = null
  private readonly skipPos = new THREE.Vector3()
  private readonly skipQuat = new THREE.Quaternion()
  private playing = false
  private readonly frame: CutFrame = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), bars: 0, caption: null, captionAlpha: 0, figure: false, done: false }

  get active(): boolean {
    return this.playing
  }

  /** Whether the current shot shows the caster's silhouette. */
  get figure(): boolean {
    return this.playing && this.frame.figure
  }

  start(shots: readonly Shot[], now: number): void {
    this.shots = shots
    this.start0 = now
    this.skipAt = null
    this.playing = shots.length > 0
  }

  /** Seconds left in the shot playing at `now` (Infinity when nothing plays or it is being skipped). */
  shotLeft(now: number): number {
    if (!this.playing || this.skipAt !== null) return Infinity
    let at = Math.max(0, now - this.start0)
    for (const s of this.shots) {
      if (at < s.dur) return s.dur - at
      at -= s.dur
    }
    return 0
  }

  /** Stand still for `dt` (the narrator is still talking): the shot neither moves on nor fades. */
  hold(dt: number): void {
    if (this.playing && this.skipAt === null) this.start0 += dt
  }

  /** Cut it short: glide back to the eye. */
  skip(now: number): void {
    if (!this.playing || this.skipAt !== null) return
    this.skipAt = now
    this.skipPos.copy(this.frame.pos)
    this.skipQuat.copy(this.frame.quat)
  }

  /** The camera at `now`, given the live eye position and the point it looks at. */
  update(now: number, eye: THREE.Vector3, eyeLook: THREE.Vector3): CutFrame {
    const f = this.frame
    f.done = false
    if (!this.playing) {
      f.pos.copy(eye)
      lookQuat(eye, eyeLook, f.quat)
      f.bars = 0
      f.caption = null
      f.captionAlpha = 0
      f.figure = false
      return f
    }
    if (this.skipAt !== null) {
      const k = clamp01((now - this.skipAt) / SKIP_S)
      const e = ease(k)
      f.pos.copy(this.skipPos).lerp(eye, e)
      f.quat.copy(this.skipQuat).slerp(lookQuat(eye, eyeLook, new THREE.Quaternion()), e)
      f.bars = Math.min(f.bars, 1 - k)
      f.caption = null
      f.captionAlpha = 0
      if (k >= 1) this.finish(f)
      return f
    }
    const total = totalLength(this.shots)
    const since = now - this.start0
    if (since >= total) {
      const last = this.shots[this.shots.length - 1]
      this.place(f, last, 1, eye, eyeLook)
      f.bars = 0
      f.caption = null
      f.captionAlpha = 0
      this.finish(f)
      return f
    }
    let at = Math.max(0, since)
    let shot = this.shots[0]
    for (const s of this.shots) {
      shot = s
      if (at < s.dur) break
      at -= s.dur
    }
    const k = clamp01(at / shot.dur)
    this.place(f, shot, ease(k), eye, eyeLook)
    f.bars = clamp01(Math.min(since / BARS_IN_S, (total - since) / BARS_OUT_S))
    f.caption = shot.caption ?? null
    f.captionAlpha = shot.caption ? clamp01(Math.min(at / CAPTION_FADE_S, (shot.dur - at) / CAPTION_FADE_S)) : 0
    f.figure = !!shot.figure
    return f
  }

  private place(f: CutFrame, s: Shot, e: number, eye: THREE.Vector3, eyeLook: THREE.Vector3): void {
    const a = s.from === 'eye' ? { pos: eye, look: eyeLook } : s.from
    const b = s.to === 'eye' ? { pos: eye, look: eyeLook } : s.to
    if (s.via) {
      // Quadratic curve a → via → b.
      const u = 1 - e
      f.pos.copy(a.pos).multiplyScalar(u * u).addScaledVector(s.via, 2 * u * e).addScaledVector(b.pos, e * e)
    } else f.pos.copy(a.pos).lerp(b.pos, e)
    const look = a.look.clone().lerp(b.look, e)
    lookQuat(f.pos, look, f.quat)
  }

  private finish(f: CutFrame): void {
    f.done = true
    f.figure = false
    this.playing = false
    this.skipAt = null
  }
}

/** Ground point ahead of the eye, and the flat forward and side directions. */
function frame(eye: THREE.Vector3, forward: THREE.Vector3) {
  const fwd = forward.clone().setY(0)
  if (fwd.lengthSq() < 1e-9) fwd.set(0, 0, -1)
  fwd.normalize()
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x)
  const ground = eye.clone().setY(0)
  const at = (d: number, s: number, h: number) => ground.clone().addScaledVector(fwd, d).addScaledVector(side, s).setY(h)
  return { fwd, side, at }
}

/** Start of a game: a sweep high over the city ahead naming the map and weather, then down to the eye. */
export function openingShots(eye: THREE.Vector3, forward: THREE.Vector3, mapName: string, weather: string): Shot[] {
  const { at } = frame(eye, forward)
  const centre = at(45, 0, 4)
  // Below the clouds (they float from 55 m up).
  // Below the clouds (they float from 55 m up), above the rooftops, then down the street the player stands in.
  const a: CameraKey = { pos: at(-10, 35, 48), look: centre }
  const b: CameraKey = { pos: at(-22, 0, 30), look: at(40, 0, 2) }
  return [
    { dur: 2.6, from: a, to: b, via: at(-32, 16, 46), caption: { title: mapName, sub: weather } },
    { dur: 1.6, from: b, to: 'eye' },
  ]
}

/** End of a game: up from the eye and around the wreck, with how much of it lies in ruins. */
export function endingShots(eye: THREE.Vector3, forward: THREE.Vector3, mapName: string, ratio: number): Shot[] {
  const { at } = frame(eye, forward)
  const centre = at(40, 0, 3)
  const up: CameraKey = { pos: at(-8, 0, eye.y + 7), look: centre }
  const round: CameraKey = { pos: at(70, 55, 32), look: centre }
  const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100)
  return [
    { dur: 0.9, from: 'eye', to: up },
    { dur: 3, from: up, to: round, via: at(5, 70, 26), caption: { title: mapName, sub: t(`${pct}% kota hancur`, `${pct}% of the city destroyed`) } },
    { dur: 0.7, from: round, to: { pos: round.pos.clone().add(new THREE.Vector3(0, 2, 0)), look: centre } },
  ]
}

/** Lluvia Astral: out behind and above the caster, watching the sky open over the city, then back. */
export function lluviaShots(eye: THREE.Vector3, forward: THREE.Vector3): Shot[] {
  const { at } = frame(eye, forward)
  // Close behind the caster's shoulder, low enough to keep the raised hands in view against the opening sky.
  const out: CameraKey = { pos: at(-5.5, 1.5, eye.y + 1.4), look: at(30, 0, 7) }
  const drift: CameraKey = { pos: at(-4.6, 0.6, eye.y + 1.7), look: at(30, 0, 9) }
  return [
    { dur: 0.45, from: 'eye', to: out, figure: true },
    { dur: 1.4, from: out, to: drift, figure: true, caption: { title: 'Lluvia Astral' } },
    { dur: 0.55, from: drift, to: 'eye', figure: true },
  ]
}

/** The story, told once on the very first game: how the runes beneath the city chose the player. */
export function storyShots(eye: THREE.Vector3, forward: THREE.Vector3): Shot[] {
  const { at } = frame(eye, forward)
  const centre = at(45, 0, 4)
  const s1a: CameraKey = { pos: at(-15, -45, 46), look: centre }
  const s1b: CameraKey = { pos: at(-30, -10, 40), look: centre }
  const s2a: CameraKey = { pos: at(8, 0, 2.2), look: at(70, 0, 3) }
  const s2b: CameraKey = { pos: at(28, 0, 3), look: at(90, 0, 4) }
  const s3a: CameraKey = { pos: at(40, 0, 6), look: at(140, 0, 70) }
  const s3b: CameraKey = { pos: at(44, 0, 14), look: at(140, 0, 80) }
  const s4a: CameraKey = { pos: at(5.5, -1.2, eye.y + 0.2), look: at(0, 0, eye.y - 0.1) }
  const s4b: CameraKey = { pos: at(4, 1.4, eye.y + 0.5), look: at(0, 0, eye.y) }
  const s5a: CameraKey = { pos: at(-4, 0, eye.y + 2), look: centre }
  const s5b: CameraKey = { pos: at(-12, 0, eye.y + 22), look: centre }
  const say = (id: string, en: string): Caption => ({ title: t(id, en), story: true })
  return [
    { dur: 3.8, from: s1a, to: s1b, caption: say('Kota-kota ini berdiri di atas rune kuno yang tertidur.', 'These cities stand on ancient runes, fast asleep.') },
    { dur: 3.4, from: s2a, to: s2b, caption: say('Berabad-abad lamanya, tak seorang pun mendengar bisikannya.', 'For centuries, no one heard them whisper.') },
    { dur: 3.4, from: s3a, to: s3b, caption: say('Hingga suatu senja, rune-rune itu terbangun…', 'Until one dusk, the runes awoke…') },
    { dur: 3.6, from: s4a, to: s4b, figure: true, caption: say('…dan memilihmu. Kini tanganmu memanggil energinya.', '…and chose you. Now your hands call on their power.') },
    { dur: 3.2, from: s5a, to: s5b, caption: say('Kota menunggu untuk diuji.', 'The city awaits its trial.') },
    { dur: 1.6, from: s5b, to: 'eye' },
  ]
}

/** Long enough to read a line: about 3 s, more for longer ones. */
const readTime = (line: string) => Math.min(6.5, Math.max(3, 2.2 + line.length * 0.045))

/**
 * Mode Cerita: an optional title card, then one slow camera drift per spoken line (the speaker under it),
 * then back to the eye (`back`) or held high over the city for the card that follows.
 */
export function dialogueShots(eye: THREE.Vector3, forward: THREE.Vector3, title: { title: string; sub?: string } | null, lines: readonly string[], speaker: string, back: boolean): Shot[] {
  const { at } = frame(eye, forward)
  const centre = at(40, 0, 4)
  const shots: Shot[] = []
  let k: CameraKey = { pos: at(-12, 18, 30), look: centre }
  if (title) {
    const next: CameraKey = { pos: at(-20, 6, 24), look: centre }
    shots.push({ dur: 2.6, from: k, to: next, via: at(-22, 16, 30), caption: { title: title.title, sub: title.sub } })
    k = next
  }
  lines.forEach((line, i) => {
    // Alternate sides, slowly closing in on the street ahead.
    const side = i % 2 === 0 ? -1 : 1
    const next: CameraKey = { pos: at(-14 + i * 3, side * (10 - i), 18 - Math.min(10, i * 2.5)), look: centre }
    shots.push({ dur: readTime(line), from: k, to: next, caption: { title: line, sub: speaker, story: true } })
    k = next
  })
  if (back) shots.push({ dur: 1.5, from: k, to: 'eye' })
  return shots
}

type Store = Pick<Storage, 'getItem' | 'setItem'>
const STORY_KEY = 'tebas-jari.storySeen'

export function storySeen(s: Store): boolean {
  try {
    return s.getItem(STORY_KEY) === '1'
  } catch {
    return false
  }
}

export function markStorySeen(s: Store): void {
  try {
    s.setItem(STORY_KEY, '1')
  } catch {
    /* storage unavailable */
  }
}
