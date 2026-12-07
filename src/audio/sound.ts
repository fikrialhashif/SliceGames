// Synthesised blade sounds with Web Audio (no audio files): a bright airy
// swing, a sharp crack when the blade bites, and a crumbling rumble when a
// piece hits the ground.

import { SWIPE_MIN_SPEED } from '../config'

type LayerBase = { freqFrom: number; freqTo: number; gain: number; delay: number; attack: number; decay: number }
/** Filtered noise; the filter sweeps freqFrom → freqTo over attack + decay. */
export type NoiseLayer = LayerBase & { source: 'noise'; filter: BiquadFilterType; q: number }
/** Sine whose pitch glides freqFrom → freqTo (sub-bass, or the gun's "pew"). */
export type ToneLayer = LayerBase & { source: 'sine' }
export type SoundLayer = NoiseLayer | ToneLayer

const gtone = (freqFrom: number, freqTo: number, gain: number, delay: number, attack: number, decay: number): ToneLayer => ({
  source: 'sine',
  freqFrom,
  freqTo,
  gain,
  delay,
  attack,
  decay,
})

/** Time (s) at which a layer has died away. */
export const layerEnd = (l: SoundLayer): number => l.delay + l.attack + l.decay

const noise = (filter: BiquadFilterType, freqFrom: number, freqTo: number, q: number, gain: number, delay: number, attack: number, decay: number): NoiseLayer => ({
  source: 'noise',
  filter,
  freqFrom,
  freqTo,
  q,
  gain,
  delay,
  attack,
  decay,
})

/** 0 at the slowest swipe, 1 at a very fast one. */
function speedK(speed: number): number {
  const s = Number.isFinite(speed) ? speed : SWIPE_MIN_SPEED
  return Math.min(1, Math.max(0, (s - SWIPE_MIN_SPEED) / 10))
}

/**
 * Blade swing: a glittering high hiss on top of an airy body that rises then
 * falls, about 0.3–0.4 s. Faster swings are louder, brighter and shorter.
 */
export function whooshLayers(speed: number): NoiseLayer[] {
  const k = speedK(speed)
  const len = 0.4 - 0.08 * k
  const g = 0.55 + 0.45 * k
  return [
    noise('highpass', 7000, 9000 + 3000 * k, 0.7, 0.4 * g, 0, len * 0.3, len * 0.7),
    noise('bandpass', 1400, 4200 + 1800 * k, 1.3, 0.6 * g, 0, len * 0.35, len * 0.35),
    noise('bandpass', 4000 + 1500 * k, 900, 1.1, 0.45 * g, len * 0.35, len * 0.05, len * 0.6),
  ]
}

/** Silence at the start of the recorded swing file (s), skipped so it plays without delay. */
export const WHOOSH_SAMPLE_OFFSET_S = 0.04

/**
 * Playback of the recorded swing: faster swipes are louder and a touch higher;
 * `rand` (0..1) adds a small pitch wobble so repeats don't sound identical.
 */
export function whooshSampleParams(speed: number, rand: number): { gain: number; rate: number } {
  const k = speedK(speed)
  const r = Math.min(1, Math.max(0, Number.isFinite(rand) ? rand : 0.5))
  return { gain: 0.6 + 0.4 * k, rate: 0.95 + 0.1 * k + (r - 0.5) * 0.06 }
}

/**
 * Blade through an object: a sharp "krak" of a few very short splintering
 * bursts, a short tearing tail and a soft low thump for weight. Noise only:
 * tonal partials ring like swords clashing.
 */
export function sliceLayers(count: number): NoiseLayer[] {
  const k = Math.min(1, 0.6 + 0.1 * Math.max(1, count))
  return [
    noise('highpass', 1500, 2500, 0.7, 1.0 * k, 0, 0.001, 0.035),
    noise('bandpass', 3200, 1800, 0.9, 0.7 * k, 0.017, 0.001, 0.03),
    noise('bandpass', 2400, 1400, 0.9, 0.45 * k, 0.041, 0.001, 0.025),
    noise('bandpass', 5200, 2400, 1.1, 0.45 * k, 0.02, 0.01, 0.12),
    noise('lowpass', 260, 140, 0.8, 0.75 * k, 0, 0.004, 0.14),
  ]
}

/** Crumble burst times (fraction of the rumble length) and relative levels. */
const CRUMBS: [number, number][] = [
  [0.05, 1],
  [0.16, 0.7],
  [0.27, 0.85],
  [0.4, 0.55],
  [0.52, 0.6],
  [0.66, 0.4],
  [0.8, 0.3],
]

/**
 * A piece slamming down: a deep sub-bass drop, a low rolling rumble of about
 * 1–1.6 s, and crumbling bursts spread over it. Bigger pieces are louder and longer.
 */
export function collapseLayers(size: number): SoundLayer[] {
  const s = Number.isFinite(size) ? Math.max(0, size) : 0
  const k = Math.min(1, 0.25 + s / 30)
  const len = 0.8 + 0.8 * k
  const sub: ToneLayer = { source: 'sine', freqFrom: 70, freqTo: 32, gain: 0.75 * k, delay: 0, attack: 0.015, decay: len * 0.7 }
  return [
    sub,
    noise('lowpass', 600, 120, 0.7, 0.7 * k, 0, 0.04, len),
    noise('bandpass', 300, 150, 0.8, 0.5 * k, 0.05, 0.1, len * 0.8),
    ...CRUMBS.map(([at, lvl], i) => noise('bandpass', 1300 - i * 90, 700 - i * 50, 1.0, 0.45 * k * lvl, at * len, 0.004, 0.09)),
  ]
}

/**
 * The rune circle bursting open: a deep falling sub-bass blast, a low noise
 * thump with a short crack of air, a long rolling rumble and a faint magical
 * sparkle. Bigger runes boom louder.
 */
export function runeBoomLayers(size: number): SoundLayer[] {
  const s = Number.isFinite(size) ? Math.max(0, size) : 0
  const k = Math.min(1, 0.4 + s / 40)
  const sine = (freqFrom: number, freqTo: number, gain: number, attack: number, decay: number): ToneLayer => ({
    source: 'sine',
    freqFrom,
    freqTo,
    gain,
    delay: 0,
    attack,
    decay,
  })
  return [
    sine(95, 28, 0.95 * k, 0.004, 1.1),
    sine(55, 24, 0.7 * k, 0.01, 1.4),
    noise('lowpass', 900, 80, 0.7, 0.9 * k, 0, 0.003, 0.5),
    noise('bandpass', 2500, 600, 0.8, 0.35 * k, 0, 0.002, 0.15),
    noise('lowpass', 300, 60, 0.7, 0.5 * k, 0.05, 0.08, 1.5),
    noise('highpass', 6000, 9000, 0.7, 0.12 * k, 0.05, 0.2, 0.6),
  ]
}

/** Plays slash / blade-hit / collapse sounds. Create from a user gesture (autoplay rules). */
/** Energy pistol shot: a bright downward "pew" glide, a sharp crack and a small kick. */
export function gunShotLayers(): SoundLayer[] {
  return [
    gtone(1900, 260, 0.45, 0, 0.004, 0.17),
    gtone(950, 140, 0.3, 0, 0.004, 0.14),
    noise('highpass', 3500, 6000, 0.8, 0.55, 0, 0.001, 0.035),
    gtone(140, 55, 0.6, 0, 0.003, 0.11),
  ]
}

/** Bullet impact: deep thump + crunchy debris; `big` when the hit breaks something. */
export function gunImpactLayers(big: boolean): SoundLayer[] {
  const k = big ? 1 : 0
  return [
    gtone(110, 40, 0.6 + 0.3 * k, 0, 0.004, 0.22 + 0.35 * k),
    noise('bandpass', 2200, 500, 1.1, 0.5 + 0.2 * k, 0, 0.002, 0.16 + 0.25 * k),
    noise('highpass', 5000, 3000, 0.7, 0.3, 0.01, 0.001, 0.05),
    noise('lowpass', 900, 200, 0.8, 0.35 * k, 0.05, 0.05, 0.9 * k + 0.01),
  ]
}

export class SlashSound {
  private readonly ctx: AudioContext
  private readonly out: GainNode
  private readonly noise: AudioBuffer
  private whooshSample: AudioBuffer | null = null
  muted = false

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.connect(ctx.destination)
    this.out = ctx.createGain()
    this.out.gain.value = 0.8
    this.out.connect(comp)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }

  setMuted(m: boolean): void {
    this.muted = m
    this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02)
  }

  /** Load the recorded swing; until it is ready (or if it fails) a synthesised one is used. */
  async loadWhoosh(url: string): Promise<void> {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: ${res.status}`)
    this.whooshSample = await this.ctx.decodeAudioData(await res.arrayBuffer())
  }

  /** Blade swing, on every swipe. */
  whoosh(speed: number): void {
    if (!this.whooshSample) {
      this.play(whooshLayers(speed))
      return
    }
    const p = whooshSampleParams(speed, Math.random())
    const src = this.ctx.createBufferSource()
    src.buffer = this.whooshSample
    src.playbackRate.value = p.rate
    const g = this.ctx.createGain()
    g.gain.value = p.gain
    src.connect(g).connect(this.out)
    src.start(this.ctx.currentTime, WHOOSH_SAMPLE_OFFSET_S)
  }

  /** Sharp crack when the blade cuts something. */
  hit(count: number): void {
    this.play(sliceLayers(count))
  }

  /** Rumble of a piece (`size` m) hitting the ground, after `delay` seconds. */
  collapse(size: number, delay = 0): void {
    this.play(collapseLayers(size), delay)
  }

  /** Deep boom as a rune circle bursts open. */
  shot(): void {
    this.play(gunShotLayers())
  }

  impact(big: boolean): void {
    this.play(gunImpactLayers(big))
  }

  runeBoom(size: number): void {
    this.play(runeBoomLayers(size))
  }

  private play(layers: SoundLayer[], delay = 0): void {
    for (const l of layers) this.playLayer(l, delay)
  }

  private playLayer(l: SoundLayer, delay: number): void {
    const t = this.ctx.currentTime + delay + l.delay
    const dur = l.attack + l.decay
    const env = this.envelope(t, l.gain, l.attack, l.decay)
    env.connect(this.out)
    if (l.source === 'sine') {
      const o = this.ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(l.freqFrom, t)
      o.frequency.exponentialRampToValueAtTime(l.freqTo, t + dur)
      o.connect(env)
      o.start(t)
      o.stop(t + dur + 0.05)
      return
    }
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = l.filter
    f.Q.value = l.q
    f.frequency.setValueAtTime(l.freqFrom, t)
    f.frequency.exponentialRampToValueAtTime(l.freqTo, t + dur)
    src.connect(f).connect(env)
    src.start(t, Math.random() * Math.max(0, this.noise.duration - dur - 0.1))
    src.stop(t + dur + 0.05)
  }

  private envelope(t: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    return g
  }
}
