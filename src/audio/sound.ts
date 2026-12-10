// Synthesised blade sounds with Web Audio (no audio files): a bright airy
// swing, a sharp crack when the blade bites, and a crumbling rumble when a
// piece hits the ground.

import { SWIPE_MIN_SPEED } from '../config'
import { ALARM_S, alarmLevel, alarmPitch } from './carAlarm'

type LayerBase = { freqFrom: number; freqTo: number; gain: number; delay: number; attack: number; decay: number }
/** Filtered noise; the filter sweeps freqFrom → freqTo over attack + decay. */
export type NoiseLayer = LayerBase & { source: 'noise'; filter: BiquadFilterType; q: number }
/**
 * Oscillator whose pitch glides freqFrom → freqTo: a sine by default; buzzier
 * waves (the gun's laser zap) go through a lowpass at `lowpass` Hz.
 */
export type ToneLayer = LayerBase & { source: 'sine'; wave?: OscillatorType; lowpass?: number }
export type SoundLayer = NoiseLayer | ToneLayer

const gtone = (
  freqFrom: number,
  freqTo: number,
  gain: number,
  delay: number,
  attack: number,
  decay: number,
  wave?: OscillatorType,
  lowpass?: number,
): ToneLayer => ({ source: 'sine', freqFrom, freqTo, gain, delay, attack, decay, ...(wave ? { wave, lowpass } : {}) })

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

/**
 * Thunder: a close strike (`loud` 1) opens with a sharp crack; then a deep rumble rolls on in overlapping
 * waves for about three seconds. Far-off thunder (`loud` < 1) only rumbles, softer.
 */
export function thunderLayers(loud: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0.2, loud))
  const roll = [0, 0.35, 0.8, 1.35, 1.9].map((at, i) =>
    noise('lowpass', 420 - i * 50, 70, 0.7, (0.75 - i * 0.11) * k, at + (k < 0.9 ? 0.15 : 0.05), 0.12 + i * 0.04, 1.2 + i * 0.08),
  )
  const sub: ToneLayer = { source: 'sine', freqFrom: 48, freqTo: 26, gain: 0.6 * k, delay: 0.05, attack: 0.1, decay: 1.7 }
  if (k < 0.9) return [sub, ...roll]
  return [noise('highpass', 3000, 900, 0.7, 0.8, 0, 0.003, 0.25), noise('bandpass', 2200, 400, 0.9, 0.7, 0.01, 0.005, 0.4), sub, ...roll]
}

/** Plays slash / blade-hit / collapse sounds. Create from a user gesture (autoplay rules). */
/** Deterministic 0..1 jitter for layer i, so a given `rand` always gives the same sound. */
const jit = (i: number, rand: number) => {
  const x = Math.sin(i * 12.9898 + rand * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Energy pistol shot: an instant click, a buzzy laser zap gliding down, a sine
 * "pew", a sub kick and a noisy body; then three quieter slap-back echoes as
 * if bouncing off the buildings. `rand` (0..1) shifts the pitch a little.
 */
export function gunShotLayers(rand: number): SoundLayer[] {
  const r = Math.min(1, Math.max(0, Number.isFinite(rand) ? rand : 0.5))
  const p = 0.92 + 0.16 * r
  const out: SoundLayer[] = [
    noise('highpass', 6000, 9000, 0.7, 0.6, 0, 0.001, 0.03),
    noise('bandpass', 3000 * p, 1200, 1.2, 0.45, 0, 0.002, 0.07),
    gtone(2200 * p, 180, 0.32, 0, 0.003, 0.22, 'sawtooth', 5000),
    gtone(1100 * p, 120, 0.16, 0, 0.003, 0.18, 'square', 2500),
    gtone(1700 * p, 300, 0.3, 0, 0.003, 0.16),
    gtone(150, 45, 0.75, 0, 0.003, 0.18),
    noise('lowpass', 1200, 300, 0.8, 0.35, 0, 0.002, 0.25),
  ]
  const echoes: [number, number][] = [
    [0.13, 0.32],
    [0.27, 0.18],
    [0.43, 0.09],
  ]
  for (const [d, g] of echoes) {
    out.push(noise('bandpass', 2200 * p, 700, 1, g, d, 0.004, 0.18), gtone(1400 * p, 260, g * 0.6, d, 0.004, 0.14))
  }
  return out
}

/** Soft rising charge-up chime when the pistol sign is formed. */
export function gunReadyLayers(): SoundLayer[] {
  return [
    gtone(500, 1300, 0.18, 0, 0.05, 0.25),
    gtone(750, 1950, 0.1, 0.04, 0.05, 0.25),
    noise('highpass', 6000, 9000, 0.6, 0.08, 0, 0.1, 0.15),
  ]
}

/**
 * Bullet impact: a sharp crack, a thudding body, a two-part deep boom,
 * crumbling debris bursts and a hot sizzle. `big` (the hit broke something)
 * adds a long rumble and makes everything larger and longer.
 */
export function gunImpactLayers(big: boolean, rand: number): SoundLayer[] {
  const k = big ? 1 : 0
  const r = Math.min(1, Math.max(0, Number.isFinite(rand) ? rand : 0.5))
  const out: SoundLayer[] = [
    noise('highpass', 4000, 2500, 0.7, 0.7, 0, 0.001, 0.04),
    noise('bandpass', 1800, 400, 0.9, 0.6, 0, 0.002, 0.2 + 0.3 * k),
    gtone(95, 38, 0.8, 0, 0.004, 0.45 + 0.6 * k),
    gtone(60, 28, 0.5 + 0.3 * k, 0.02, 0.01, 0.6 + 0.8 * k),
    noise('highpass', 7000, 4000, 0.5, 0.18, 0.02, 0.05, 0.35 + 0.3 * k),
  ]
  const crumbs = 5 + 5 * k
  for (let i = 0; i < crumbs; i++) {
    const f = 2500 + 2000 * jit(i, r)
    const delay = 0.05 + i * 0.06 * (1 + k) + 0.03 * jit(i + 50, r)
    out.push(noise('bandpass', f, f * 0.5, 1.4, 0.25 + 0.15 * jit(i + 99, r), delay, 0.001, 0.04 + 0.04 * jit(i + 7, r)))
  }
  if (big) out.push(noise('lowpass', 500, 120, 0.8, 0.6, 0.05, 0.15, 1.4), gtone(45, 25, 0.7, 0.03, 0.05, 1.2))
  return out
}

/**
 * The player's body: a soft scuff per footstep (heavier when running), a puff on jumping, a thud on landing
 * that grows with the fall speed `k` (m/s), and an air rush for a dash. `rand` (0..1) varies each one.
 */
export function moveLayers(kind: 'step' | 'run' | 'jump' | 'land' | 'dash', k: number, rand: number): SoundLayer[] {
  const r = Math.min(1, Math.max(0, Number.isFinite(rand) ? rand : 0.5))
  if (kind === 'step' || kind === 'run') {
    const heavy = kind === 'run' ? 1 : 0
    const f = 700 + 500 * r
    return [noise('bandpass', f, f * 0.6, 1.2, 0.12 + 0.08 * heavy, 0, 0.003, 0.06 + 0.03 * heavy), gtone(110 + 30 * r, 70, 0.06 + 0.08 * heavy, 0, 0.004, 0.07)]
  }
  if (kind === 'jump') return [noise('bandpass', 900, 1600, 0.9, 0.12, 0, 0.01, 0.12), gtone(160, 120, 0.06, 0, 0.005, 0.08)]
  if (kind === 'land') {
    const g = Math.min(1, Math.max(0, (k - 3) / 10))
    return [noise('lowpass', 900, 200, 0.8, 0.2 + 0.4 * g, 0, 0.003, 0.15 + 0.1 * g), gtone(80, 40, 0.25 + 0.45 * g, 0, 0.004, 0.18 + 0.15 * g)]
  }
  return [noise('highpass', 1200, 4500, 0.7, 0.3, 0, 0.03, 0.28), noise('bandpass', 500 + 300 * r, 1800, 0.8, 0.18, 0, 0.02, 0.22)]
}

/** Master output level for a 0..1 volume setting. */
export function outputGain(volume: number, muted: boolean): number {
  return muted ? 0 : 0.8 * Math.min(1, Math.max(0, volume))
}

/** Title-menu feedback: a tick when moving between items, a chime on choosing, a swell on Start. */
export function menuLayers(kind: 'move' | 'select' | 'start'): SoundLayer[] {
  if (kind === 'move') return [gtone(1400, 1500, 0.06, 0, 0.004, 0.06), noise('highpass', 7000, 8000, 0.5, 0.03, 0, 0.002, 0.03)]
  if (kind === 'select')
    return [gtone(660, 990, 0.14, 0, 0.01, 0.22), gtone(990, 1480, 0.08, 0.05, 0.01, 0.25), noise('highpass', 5000, 9000, 0.6, 0.04, 0, 0.05, 0.12)]
  return [
    gtone(55, 110, 0.5, 0, 0.35, 0.9),
    gtone(220, 440, 0.16, 0.05, 0.3, 0.8),
    gtone(330, 660, 0.1, 0.12, 0.3, 0.8),
    noise('bandpass', 400, 6000, 0.8, 0.25, 0, 0.6, 0.5),
  ]
}

/** Black hole opening: air sucked inward (noise sweeping down) over a sub-bass drop. */
export function holeOpenLayers(): SoundLayer[] {
  return [
    gtone(90, 28, 1, 0, 0.004, 1.3),
    noise('lowpass', 3000, 300, 0.8, 0.7, 0, 0.004, 0.35),
    noise('bandpass', 3200, 160, 1.2, 0.5, 0.05, 0.25, 0.9),
    noise('lowpass', 900, 90, 0.8, 0.45, 0.1, 0.3, 1.0),
    gtone(120, 30, 0.7, 0.05, 0.12, 1.2),
    gtone(55, 26, 0.5, 0.15, 0.2, 1.4),
  ]
}

/** Implosion: air and pitch rushing up into the core, swelling until the blast. */
export function holeImplodeLayers(): SoundLayer[] {
  return [
    noise('bandpass', 180, 4200, 1.4, 0.55, 0, 0.32, 0.04),
    noise('highpass', 900, 7000, 0.7, 0.25, 0.05, 0.27, 0.04),
    gtone(40, 260, 0.5, 0, 0.33, 0.03),
  ]
}

/** Something swallowed by the core: a gulp of air and a pitch drop; bigger things take longer. */
export function holeSwallowLayers(size: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0, size) / 30)
  const len = 0.35 + 0.6 * k
  return [
    noise('bandpass', 1800, 140, 1.5, 0.35 + 0.3 * k, 0, len * 0.2, len * 0.8),
    gtone(160 - 60 * k, 35, 0.35 + 0.35 * k, 0, len * 0.15, len * 0.85),
  ]
}

/** Something torn out of the ground: a sharp crack, then a groaning rumble; bigger is longer. */
export function holeTearLayers(size: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0, size) / 30)
  return [
    noise('highpass', 3500, 1200, 0.8, 0.45 + 0.3 * k, 0, 0.004, 0.12),
    noise('bandpass', 900, 220, 1.1, 0.3 + 0.3 * k, 0.02, 0.06, 0.4 + 1.2 * k),
    gtone(70, 32, 0.25 + 0.4 * k, 0.03, 0.1, 0.5 + 1.0 * k),
  ]
}

/**
 * Grieta Abisal thrown: a deep kick in the chest, a tight punch, and the orb
 * whistling away (noise sweeping up); a bigger orb hits harder and rings longer.
 */
export function grietaReleaseLayers(size: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0, size))
  const g = 0.55 + 0.45 * k
  return [
    gtone(110, 38, 0.9 * g, 0, 0.003, 0.35 + 0.25 * k),
    gtone(220, 70, 0.35 * g, 0, 0.002, 0.12),
    noise('lowpass', 1800, 200, 0.8, 0.45 * g, 0, 0.002, 0.18),
    noise('bandpass', 600, 5200, 2.2, 0.4 * g, 0.02, 0.18, 0.22),
    noise('highpass', 3000, 9000, 0.8, 0.18 * g, 0.03, 0.12, 0.3),
    gtone(300, 900 + 500 * k, 0.12 * g, 0.02, 0.15, 0.2, 'sawtooth', 2400),
  ]
}

/** The beat before the blast: air and pitch sucked up into the point. */
export function grietaPullLayers(size: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0, size))
  return [
    noise('bandpass', 220, 3800, 1.6, 0.35 + 0.25 * k, 0, 0.24, 0.03),
    noise('highpass', 1200, 8000, 0.7, 0.15 + 0.1 * k, 0.04, 0.2, 0.03),
    gtone(45, 220, 0.3 + 0.2 * k, 0, 0.25, 0.03),
  ]
}

/**
 * Grieta Abisal blast at `dist` m: a sub-bass boom you feel, a sharp crack, a
 * splintering mid burst, a long rolling rumble, and two echoes off the city.
 * Bigger orbs are louder and longer; far blasts lose their crack and some level.
 */
export function grietaBlastLayers(size: number, dist: number): SoundLayer[] {
  const k = Math.min(1, Math.max(0, size))
  const d = Number.isFinite(dist) ? Math.max(0, dist) : 0
  const near = Math.max(0.25, 1 - d / 120)
  const bright = Math.max(0.1, 1 - d / 70)
  const g = (0.6 + 0.4 * k) * near
  const len = 1.6 + 1.6 * k
  return [
    gtone(95, 24, 1 * g, 0, 0.004, 1.2 + 0.8 * k),
    gtone(58, 21, 0.7 * g, 0.05, 0.01, len),
    noise('highpass', 5200, 2600, 0.8, 0.6 * g * bright, 0, 0.002, 0.08),
    noise('bandpass', 3400, 900, 1.0, 0.45 * g * bright, 0.01, 0.004, 0.35),
    noise('lowpass', 2400, 160, 0.7, 0.6 * g, 0, 0.005, 0.7),
    noise('lowpass', 420, 45, 0.9, 0.5 * g, 0.12, 0.35, len),
    noise('bandpass', 1500, 350, 1.4, 0.16 * g, 0.3 + 0.1 * k, 0.02, 0.35),
    noise('lowpass', 900, 120, 1.0, 0.18 * g, 0.55 + 0.15 * k, 0.03, 0.6),
    gtone(48, 24, 0.22 * g, 0.6 + 0.15 * k, 0.03, 0.9),
  ]
}

/** The held orb going out (hands lost, skill changed): a soft hiss falling away. */
export function grietaFizzleLayers(): SoundLayer[] {
  return [
    noise('bandpass', 3000, 400, 1.2, 0.25, 0, 0.01, 0.4),
    gtone(260, 70, 0.15, 0, 0.01, 0.35),
  ]
}

/** Reruntuhan Rune: a wave begins — two low horn calls (a fifth apart) over a drum thud. */
export function waveHornLayers(boss: boolean): SoundLayer[] {
  const root = boss ? 73 : 98
  return [
    gtone(root, root, 0.32, 0, 0.12, 1.1, 'sawtooth', 700),
    gtone(root * 1.5, root * 1.5, 0.22, 0.55, 0.12, 1.3, 'sawtooth', 800),
    gtone(90, 40, 0.6, 0, 0.005, 0.5),
    gtone(90, 40, 0.5, 0.55, 0.005, 0.5),
    ...(boss ? [gtone(55, 30, 0.6, 1.1, 0.3, 2.2, 'sawtooth', 300), noise('lowpass', 300, 80, 0.7, 0.4, 1.1, 0.4, 2)] : []),
  ]
}

/** An enemy winds up: a short rising warning whine, louder up close. */
export function windupLayers(near: number, heavy: boolean): SoundLayer[] {
  const g = 0.08 + 0.14 * near
  return [gtone(heavy ? 160 : 420, heavy ? 320 : 760, g, 0, 0.25, 0.15, 'triangle'), ...(heavy ? [noise('lowpass', 200, 600, 0.8, g * 1.5, 0, 0.4, 0.3)] : [])]
}

/** An arrow loosed (a twang and a hiss) or a rock hurled (a heave and a whoosh). */
export function enemyShotLayers(rock: boolean, near: number): SoundLayer[] {
  const g = 0.1 + 0.25 * near
  return rock
    ? [gtone(120, 60, g * 1.6, 0, 0.02, 0.4), noise('bandpass', 300, 900, 0.8, g, 0.05, 0.2, 0.5)]
    : [gtone(330, 180, g, 0, 0.002, 0.18, 'triangle'), noise('highpass', 4000, 2500, 0.7, g * 0.6, 0.02, 0.01, 0.35)]
}

/** The player is struck: a dull body thud and a sharp sting, deeper when it hurt more. */
export function playerHurtLayers(share: number): SoundLayer[] {
  const k = Math.min(1, share * 4)
  return [gtone(140 - 50 * k, 45, 0.5 + 0.3 * k, 0, 0.004, 0.3 + 0.2 * k), noise('bandpass', 1800, 600, 1, 0.3 + 0.2 * k, 0, 0.003, 0.2), gtone(900, 500, 0.08, 0.02, 0.01, 0.25, 'square', 2000)]
}

/** An enemy goes down: a rune-dust shimmer falling away, with a crumble for the heavy ones. */
export function enemyDownLayers(heavy: boolean, near: number): SoundLayer[] {
  const g = 0.12 + 0.25 * near
  return [
    gtone(1400, 500, g * 0.5, 0, 0.005, 0.5, 'triangle'),
    gtone(2100, 900, g * 0.3, 0.05, 0.005, 0.45, 'sine'),
    noise('highpass', 6000, 3000, 0.6, g * 0.4, 0, 0.01, 0.5),
    ...(heavy ? [noise('lowpass', 500, 120, 0.8, g * 1.5, 0, 0.01, 0.9), gtone(80, 35, g * 1.4, 0, 0.005, 0.7)] : []),
  ]
}

/** The colossus roars: a deep growl that swells and falls. */
export function bossRoarLayers(): SoundLayer[] {
  return [gtone(70, 48, 0.45, 0, 0.35, 1.6, 'sawtooth', 380), gtone(105, 70, 0.3, 0.05, 0.35, 1.5, 'sawtooth', 500), noise('bandpass', 400, 160, 1.2, 0.4, 0, 0.3, 1.6)]
}

/** The battle ends: a bright rising fanfare when won, a low falling chord when lost. */
export function battleEndLayers(won: boolean): SoundLayer[] {
  if (won) return [0, 4, 7, 12].map((s, i) => gtone(392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.2, i * 0.16, 0.02, 1.2 - i * 0.1, 'triangle'))
  return [0, 3, 7].map((s) => gtone(196 * 2 ** (s / 12), 98 * 2 ** (s / 12), 0.22, 0, 0.1, 2.2, 'sawtooth', 700))
}

/** Lluvia Astral summoned: a majestic chord rising in note by note (sawtooth through a lowpass, a shimmer on top) over a deep sky rumble. */
export function astralSummonLayers(): SoundLayer[] {
  // A low D, its fifth, octave, major third above and ninth: a broad, bright chord.
  const notes = [73.4, 110, 146.8, 185, 220, 329.6]
  return [
    ...notes.map((f, i) => gtone(f * 0.94, f, 0.16 - i * 0.012, i * 0.09, 0.55, 1.9, 'sawtooth', 900 + i * 260)),
    gtone(587, 659, 0.05, 0.35, 0.6, 1.4),
    gtone(880, 988, 0.035, 0.45, 0.6, 1.3),
    gtone(36, 48, 0.5, 0, 0.5, 2.2),
    noise('lowpass', 90, 260, 0.8, 0.5, 0, 0.6, 2.4),
    noise('bandpass', 400, 1600, 1.2, 0.12, 0.2, 0.7, 1.2),
  ]
}

/**
 * A meteor falling for `fall` s, landing `dist` m away: a whistle that falls in pitch and swells until it lands
 * (louder when it lands near); the finale (`big`) roars lower.
 */
export function meteorWhistleLayers(dist: number, fall: number, big: boolean): SoundLayer[] {
  const d = Number.isFinite(dist) ? Math.max(0, dist) : 0
  const g = Math.max(0.15, 1 - d / 150) * (big ? 1.3 : 1)
  const up = fall * 0.92
  const pitch = big ? 0.55 : 1
  return [
    gtone(1700 * pitch, 380 * pitch, 0.1 * g, fall * 0.1, up - fall * 0.1, 0.12),
    gtone(1250 * pitch, 300 * pitch, 0.06 * g, fall * 0.2, up - fall * 0.2, 0.12, 'triangle', 2400),
    noise('bandpass', 3800 * pitch, 700 * pitch, 2.2, 0.22 * g, fall * 0.05, up - fall * 0.05, 0.15),
    noise('lowpass', 900 * pitch, 200 * pitch, 0.8, (big ? 0.5 : 0.2) * g, fall * 0.3, up - fall * 0.3, 0.2),
  ]
}

/**
 * A meteor landing `dist` m away: sub-bass boom, sharp crack, long rumble and an echo off the city; duller and
 * quieter far away. The finale (`big`) is far more powerful, deeper and longer.
 */
export function meteorBlastLayers(big: boolean, dist: number): SoundLayer[] {
  const d = Number.isFinite(dist) ? Math.max(0, dist) : 0
  const near = Math.max(0.25, 1 - d / 140)
  const bright = Math.max(0.1, 1 - d / 80)
  const g = (big ? 1 : 0.62) * near
  const len = big ? 4.2 : 1.9
  const out = [
    gtone(big ? 85 : 110, big ? 18 : 28, 1 * g, 0, 0.004, big ? 2.4 : 1.1),
    gtone(big ? 50 : 62, big ? 16 : 26, 0.7 * g, 0.05, 0.01, len),
    noise('highpass', 5600, 2800, 0.8, 0.55 * g * bright, 0, 0.002, 0.09),
    noise('bandpass', 3200, 700, 1.0, 0.4 * g * bright, 0.01, 0.004, big ? 0.6 : 0.35),
    noise('lowpass', 2600, 140, 0.7, 0.6 * g, 0, 0.005, big ? 1.4 : 0.7),
    noise('lowpass', 380, 38, 0.9, 0.5 * g, 0.1, big ? 0.6 : 0.3, len),
    noise('bandpass', 1400, 320, 1.4, 0.15 * g, 0.32, 0.02, 0.4),
  ]
  if (big)
    out.push(
      noise('lowpass', 1000, 110, 1.0, 0.25 * g, 0.65, 0.04, 0.9),
      gtone(44, 20, 0.3 * g, 0.7, 0.04, 1.6),
      noise('lowpass', 220, 30, 1.0, 0.35 * g, 1.2, 0.8, 3.5),
    )
  return out
}

/** Black hole collapse: a huge sub boom, a cracking blast and a long rolling rumble. */
export function holeBlastLayers(): SoundLayer[] {
  return [
    gtone(120, 22, 1, 0, 0.003, 1.8),
    gtone(62, 20, 0.6, 0.08, 0.01, 2.6),
    noise('lowpass', 2600, 180, 0.7, 0.55, 0, 0.004, 0.6),
    noise('bandpass', 5200, 500, 0.9, 0.3, 0, 0.003, 0.35),
    noise('lowpass', 450, 50, 0.9, 0.4, 0.15, 0.4, 3.2),
    noise('bandpass', 1600, 400, 1.8, 0.12, 0.6, 0.02, 0.25),
    noise('bandpass', 1200, 300, 1.8, 0.1, 1.1, 0.02, 0.3),
  ]
}

export class SlashSound {
  private readonly ctx: AudioContext
  private readonly out: GainNode
  private readonly noise: AudioBuffer
  private whooshSample: AudioBuffer | null = null
  muted = false
  private volume = 1
  private ambience: { stop: () => void } | null = null
  private rain: { stop: () => void } | null = null
  private hole: { stop: () => void } | null = null
  private grieta: {
    gain: GainNode
    bp: BiquadFilterNode
    sawA: OscillatorNode
    sawB: OscillatorNode
    sub: OscillatorNode
    lfo: OscillatorNode
    nodes: AudioScheduledSourceNode[]
  } | null = null
  private charge: {
    gain: GainNode
    lp: BiquadFilterNode
    saw: OscillatorNode
    sub: OscillatorNode
    bp: BiquadFilterNode
    nodes: AudioScheduledSourceNode[]
  } | null = null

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

  /** Where background music plays: this context, through the master volume and mute. */
  musicOutput(): [AudioContext, AudioNode] {
    return [this.ctx, this.out]
  }

  /** Freeze every sound while the game is paused (and carry on where it was). */
  setPaused(on: boolean): void {
    void (on ? this.ctx.suspend() : this.ctx.resume())
  }

  setMuted(m: boolean): void {
    this.muted = m
    this.out.gain.setTargetAtTime(outputGain(this.volume, m), this.ctx.currentTime, 0.02)
  }

  /** Master volume 0..1 (the Options slider). */
  setVolume(v: number): void {
    this.volume = v
    this.setMuted(this.muted)
  }

  menu(kind: 'move' | 'select' | 'start'): void {
    this.play(menuLayers(kind))
  }

  /** Soft evolving pad behind the title screen; fades in, and out on stopAmbience. */
  startAmbience(): void {
    if (this.ambience) return
    const ctx = this.ctx
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0, ctx.currentTime)
    bus.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 3)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700
    lp.Q.value = 2
    bus.connect(lp).connect(this.out)
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.frequency.value = 0.07
    lfoGain.gain.value = 380
    lfo.connect(lfoGain).connect(lp.frequency)
    const oscs = [55, 82.4, 110.3, 164.8, 220.6].map((f, i) => {
      const o = ctx.createOscillator()
      o.type = i % 2 ? 'triangle' : 'sawtooth'
      o.frequency.value = f
      o.detune.value = (i - 2) * 6
      const g = ctx.createGain()
      g.gain.value = i === 0 ? 0.5 : 0.22
      o.connect(g).connect(bus)
      o.start()
      return o
    })
    lfo.start()
    this.ambience = {
      stop: () => {
        const t = ctx.currentTime
        bus.gain.cancelScheduledValues(t)
        bus.gain.setTargetAtTime(0, t, 0.4)
        for (const o of [...oscs, lfo]) o.stop(t + 2.5)
      },
    }
  }

  /** Steady hiss of rain (`level` 1 normal, more in a storm); fades in. */
  startRain(level: number): void {
    if (this.rain || level <= 0) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 900
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 7000
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, ctx.currentTime)
    g.gain.linearRampToValueAtTime(0.07 * Math.min(2, level), ctx.currentTime + 2)
    src.connect(hp).connect(lp).connect(g).connect(this.out)
    src.start()
    this.rain = {
      stop: () => {
        const t = ctx.currentTime
        g.gain.cancelScheduledValues(t)
        g.gain.setTargetAtTime(0, t, 0.3)
        src.stop(t + 1.5)
      },
    }
  }

  stopRain(): void {
    this.rain?.stop()
    this.rain = null
  }

  /** Thunder `delay` seconds from now (see thunderLayers). */
  thunder(delay: number, loud: number): void {
    this.play(thunderLayers(loud), delay)
  }

  stopAmbience(): void {
    this.ambience?.stop()
    this.ambience = null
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
    this.play(gunShotLayers(Math.random()))
  }

  /** Charge-up chime when the pistol sign is formed. */
  ready(): void {
    this.play(gunReadyLayers())
  }

  /** Bullet impact; `delay` (s) lets it land when the bolt arrives. */
  /** Footsteps, jump, landing (fall speed `k`, m/s) and dash. */
  move(kind: 'step' | 'run' | 'jump' | 'land' | 'dash', k = 0): void {
    this.play(moveLayers(kind, k, Math.random()))
  }

  impact(big: boolean, delay = 0): void {
    this.play(gunImpactLayers(big, Math.random()), delay)
  }

  /** A car alarm for ALARM_S seconds at loudness `volume` (0..1, from its distance). */
  carAlarm(volume: number): void {
    if (volume <= 0) return
    const ctx = this.ctx
    const t0 = ctx.currentTime + 0.01
    const a = ctx.createOscillator()
    a.type = 'square'
    const b = ctx.createOscillator()
    b.type = 'sawtooth'
    b.detune.value = 9
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1700
    bp.Q.value = 0.9
    const g = ctx.createGain()
    g.gain.value = 0
    const step = 0.02
    for (let t = 0; t <= ALARM_S; t += step) {
      const f = alarmPitch(t)
      a.frequency.setValueAtTime(f, t0 + t)
      b.frequency.setValueAtTime(f, t0 + t)
      g.gain.setValueAtTime(alarmLevel(t) * 0.11 * volume, t0 + t)
    }
    a.connect(bp)
    b.connect(bp)
    bp.connect(g).connect(this.out)
    for (const o of [a, b]) {
      o.start(t0)
      o.stop(t0 + ALARM_S + 0.05)
    }
  }

  runeBoom(size: number): void {
    this.play(runeBoomLayers(size))
  }

  /** Black hole summoned: the opening suck, then a low pulsing drone until stopHole(). */
  startHole(): void {
    this.play(holeOpenLayers())
    if (this.hole) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0.0001, t)
    bus.gain.exponentialRampToValueAtTime(0.55, t + 1.2)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(220, t)
    // Tension builds: the drone opens up over 20 s.
    lp.frequency.linearRampToValueAtTime(650, t + 20)
    lp.Q.value = 6
    // Throb like a slow heartbeat.
    const throb = ctx.createGain()
    throb.gain.value = 0.75
    const beat = ctx.createOscillator()
    beat.frequency.value = 1.4
    const beatDepth = ctx.createGain()
    beatDepth.gain.value = 0.25
    beat.connect(beatDepth).connect(throb.gain)
    beat.start(t)
    bus.connect(throb).connect(lp).connect(this.out)
    const wobble = ctx.createOscillator()
    const wobbleGain = ctx.createGain()
    wobble.frequency.value = 0.6
    wobbleGain.gain.value = 120
    wobble.connect(wobbleGain).connect(lp.frequency)
    const oscs = [32.7, 49, 65.4].map((f, i) => {
      const o = ctx.createOscillator()
      o.type = i === 0 ? 'sine' : 'sawtooth'
      o.frequency.value = f
      o.detune.value = i * 9
      const g = ctx.createGain()
      g.gain.value = i === 0 ? 0.9 : 0.3
      o.connect(g).connect(bus)
      o.start(t)
      return o
    })
    const hiss = ctx.createBufferSource()
    hiss.buffer = this.noise
    hiss.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.value = 700
    hp.Q.value = 0.7
    const hg = ctx.createGain()
    hg.gain.value = 0.25
    hiss.connect(hp).connect(hg).connect(bus)
    hiss.start(t)
    wobble.start(t)
    this.hole = {
      stop: () => {
        const now = ctx.currentTime
        bus.gain.cancelScheduledValues(now)
        bus.gain.setTargetAtTime(0.0001, now, 0.08)
        for (const o of [...oscs, wobble, hiss, beat]) o.stop(now + 0.6)
      },
    }
  }

  /** Black hole collapse: drone cut, the implosion riser, then the boom `blastDelay` s later. */
  stopHole(blast: boolean, blastDelay = 0): void {
    this.hole?.stop()
    this.hole = null
    if (!blast) return
    this.play(holeImplodeLayers(), Math.max(0, blastDelay - 0.33))
    this.play(holeBlastLayers(), blastDelay)
  }

  /** Something swallowed by the black hole. */
  holeSwallow(size: number): void {
    this.play(holeSwallowLayers(size))
  }

  /** Something torn loose by the black hole. */
  holeTear(size: number): void {
    this.play(holeTearLayers(size))
  }

  /**
   * Grieta Abisal's orb humming between the hands: call every frame with its size
   * 0..1, null to stop. A low drone of two beating saws through a resonant filter
   * that opens and rises with the orb, a sub underneath, and a crackle that
   * flutters faster as it grows.
   */
  grietaCharge(k: number | null): void {
    const ctx = this.ctx
    const now = ctx.currentTime
    if (k === null) {
      if (this.grieta) {
        this.grieta.gain.gain.setTargetAtTime(0.0001, now, 0.06)
        for (const o of this.grieta.nodes) o.stop(now + 0.4)
        this.grieta = null
      }
      return
    }
    if (!this.grieta) {
      const gain = ctx.createGain()
      gain.gain.value = 0.0001
      gain.connect(this.out)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = 5
      bp.connect(gain)
      const sawA = ctx.createOscillator()
      const sawB = ctx.createOscillator()
      sawA.type = sawB.type = 'sawtooth'
      sawB.detune.value = 14
      sawA.connect(bp)
      sawB.connect(bp)
      const sub = ctx.createOscillator()
      const subG = ctx.createGain()
      subG.gain.value = 0.7
      sub.connect(subG).connect(gain)
      const crackle = ctx.createBufferSource()
      crackle.buffer = this.noise
      crackle.loop = true
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 2500
      const flutter = ctx.createGain()
      flutter.gain.value = 0.12
      const lfo = ctx.createOscillator()
      const lfoDepth = ctx.createGain()
      lfoDepth.gain.value = 0.1
      lfo.connect(lfoDepth).connect(flutter.gain)
      crackle.connect(hp).connect(flutter).connect(gain)
      for (const o of [sawA, sawB, sub, crackle, lfo]) o.start(now)
      this.grieta = { gain, bp, sawA, sawB, sub, lfo, nodes: [sawA, sawB, sub, crackle, lfo] }
    }
    const c = this.grieta
    const kk = Math.min(1, Math.max(0, k))
    c.gain.gain.setTargetAtTime(0.05 + 0.22 * kk, now, 0.06)
    c.sawA.frequency.setTargetAtTime(55 + 75 * kk, now, 0.06)
    c.sawB.frequency.setTargetAtTime(55 + 75 * kk, now, 0.06)
    c.sub.frequency.setTargetAtTime(32 + 20 * kk, now, 0.06)
    c.bp.frequency.setTargetAtTime(220 + 1600 * kk * kk, now, 0.06)
    c.lfo.frequency.setTargetAtTime(6 + 16 * kk, now, 0.06)
  }

  /** The orb hurled (size 0..1). */
  grietaRelease(size: number): void {
    this.play(grietaReleaseLayers(size))
  }

  /** The beat before the blast. */
  grietaPull(size: number): void {
    this.play(grietaPullLayers(size))
  }

  /** The blast, `dist` m away. */
  grietaBlast(size: number, dist: number): void {
    this.play(grietaBlastLayers(size, dist))
  }

  /** The held orb going out. */
  grietaFizzle(): void {
    this.play(grietaFizzleLayers())
  }

  waveHorn(boss: boolean): void {
    this.play(waveHornLayers(boss))
  }

  windup(near: number, heavy: boolean): void {
    this.play(windupLayers(near, heavy))
  }

  enemyShot(rock: boolean, near: number): void {
    this.play(enemyShotLayers(rock, near))
  }

  playerHurt(share: number): void {
    this.play(playerHurtLayers(share))
  }

  enemyDown(heavy: boolean, near: number): void {
    this.play(enemyDownLayers(heavy, near))
  }

  bossRoar(): void {
    this.play(bossRoarLayers())
  }

  battleEnd(won: boolean): void {
    this.play(battleEndLayers(won))
  }

  /** Lluvia Astral summoned: the rising chord and sky rumble. */
  astralSummon(): void {
    this.play(astralSummonLayers())
  }

  /** A meteor sets off: its whistle swells until it lands `fall` s later, `dist` m away. */
  meteorWhistle(dist: number, fall: number, big: boolean): void {
    this.play(meteorWhistleLayers(dist, fall, big))
  }

  /** A meteor lands `dist` m away (`big`: the finale). */
  meteorBlast(big: boolean, dist: number): void {
    this.play(meteorBlastLayers(big, dist))
  }

  /** Charge riser while the palm is held open: call every frame with 0..1, null to stop. */
  holeCharge(k: number | null): void {
    const ctx = this.ctx
    const now = ctx.currentTime
    if (k === null) {
      if (this.charge) {
        this.charge.gain.gain.setTargetAtTime(0.0001, now, 0.05)
        for (const o of this.charge.nodes) o.stop(now + 0.3)
        this.charge = null
      }
      return
    }
    if (!this.charge) {
      const gain = ctx.createGain()
      gain.gain.value = 0.0001
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.Q.value = 8
      gain.connect(this.out)
      lp.connect(gain)
      const saw = ctx.createOscillator()
      saw.type = 'sawtooth'
      const sub = ctx.createOscillator()
      const subG = ctx.createGain()
      subG.gain.value = 0.8
      saw.connect(lp)
      sub.connect(subG).connect(gain)
      const hiss = ctx.createBufferSource()
      hiss.buffer = this.noise
      hiss.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = 3
      const hg = ctx.createGain()
      hg.gain.value = 0.3
      hiss.connect(bp).connect(hg).connect(gain)
      for (const o of [saw, sub, hiss]) o.start(now)
      this.charge = { gain, lp, saw, sub, bp, nodes: [saw, sub, hiss] }
    }
    const c = this.charge
    c.gain.gain.setTargetAtTime(0.04 + 0.3 * k * k, now, 0.05)
    c.saw.frequency.setTargetAtTime(45 + 140 * k, now, 0.05)
    c.sub.frequency.setTargetAtTime(30 + 30 * k, now, 0.05)
    c.lp.frequency.setTargetAtTime(150 + 2200 * k * k, now, 0.05)
    c.bp.frequency.setTargetAtTime(300 + 4000 * k, now, 0.05)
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
      o.type = l.wave ?? 'sine'
      o.frequency.setValueAtTime(l.freqFrom, t)
      o.frequency.exponentialRampToValueAtTime(l.freqTo, t + dur)
      if (l.wave && l.wave !== 'sine') {
        const lp = this.ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = l.lowpass ?? 4000
        o.connect(lp).connect(env)
      } else o.connect(env)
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
