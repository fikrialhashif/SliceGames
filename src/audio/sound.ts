// Synthesised samurai-slash sounds with Web Audio (no audio files).

import { SWIPE_MIN_SPEED } from '../config'

export type SlashParams = { gain: number; duration: number; sweepFrom: number; sweepTo: number }

/** Whoosh shape from swipe speed (NDC/s): faster → louder, shorter, brighter. */
export function slashParams(speed: number): SlashParams {
  const s = Number.isFinite(speed) ? speed : SWIPE_MIN_SPEED
  const k = Math.min(1, Math.max(0, (s - SWIPE_MIN_SPEED) / 10))
  return { gain: 0.45 + 0.5 * k, duration: 0.22 - 0.1 * k, sweepFrom: 5000 + 4000 * k, sweepTo: 700 }
}

/** One filtered-noise layer of a sound: filter sweeps freqFrom → freqTo over attack+decay. */
export type NoiseLayer = {
  source: 'noise'
  filter: BiquadFilterType
  freqFrom: number
  freqTo: number
  q: number
  gain: number
  delay: number
  attack: number
  decay: number
}

/**
 * Blade cutting through an object: a crisp, very short high "shhk" (edge
 * biting in), a quick tearing tail, and a soft low thump for weight.
 * Noise only — tonal partials ring like swords clashing.
 */
export function sliceLayers(count: number): NoiseLayer[] {
  const k = Math.min(1, 0.6 + 0.1 * Math.max(1, count))
  return [
    { source: 'noise', filter: 'highpass', freqFrom: 3500, freqTo: 7000, q: 0.7, gain: 0.9 * k, delay: 0, attack: 0.003, decay: 0.07 },
    { source: 'noise', filter: 'bandpass', freqFrom: 5200, freqTo: 2400, q: 1.1, gain: 0.55 * k, delay: 0.025, attack: 0.01, decay: 0.12 },
    { source: 'noise', filter: 'lowpass', freqFrom: 260, freqTo: 140, q: 0.8, gain: 0.7 * k, delay: 0.01, attack: 0.004, decay: 0.12 },
  ]
}

/** Plays slash / blade-hit / collapse sounds. Create from a user gesture (autoplay rules). */
export class SlashSound {
  private readonly ctx: AudioContext
  private readonly out: GainNode
  private readonly noise: AudioBuffer
  muted = false

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.connect(ctx.destination)
    this.out = ctx.createGain()
    this.out.gain.value = 0.8
    this.out.connect(comp)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }

  setMuted(m: boolean): void {
    this.muted = m
    this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02)
  }

  /** Air whoosh of the blade, on every swipe. */
  whoosh(speed: number): void {
    const p = slashParams(speed)
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2.2
    bp.frequency.setValueAtTime(p.sweepTo * 2, t)
    bp.frequency.exponentialRampToValueAtTime(p.sweepFrom, t + p.duration * 0.3)
    bp.frequency.exponentialRampToValueAtTime(p.sweepTo, t + p.duration)
    const g = this.envelope(t, p.gain, p.duration * 0.3, p.duration * 0.7)
    src.connect(bp).connect(g).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + p.duration + 0.05)
  }

  /** Crisp blade-through-object "shhk" when the blade cuts something. */
  hit(count: number): void {
    for (const l of sliceLayers(count)) this.playNoise(l)
  }

  private playNoise(l: NoiseLayer): void {
    const t = this.ctx.currentTime + l.delay
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = l.filter
    f.Q.value = l.q
    f.frequency.setValueAtTime(l.freqFrom, t)
    f.frequency.exponentialRampToValueAtTime(l.freqTo, t + l.attack + l.decay)
    src.connect(f).connect(this.envelope(t, l.gain, l.attack, l.decay)).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + l.attack + l.decay + 0.05)
  }

  /** Low rumble of a falling piece, after `delay` seconds. */
  collapse(size: number, delay = 0.5): void {
    const t = this.ctx.currentTime + delay
    const level = Math.min(1, 0.3 + size * 0.02)
    const o = this.ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(75, t)
    o.frequency.exponentialRampToValueAtTime(38, t + 0.6)
    o.connect(this.envelope(t, level * 0.7, 0.01, 0.7)).connect(this.out)
    o.start(t)
    o.stop(t + 0.8)
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 400
    src.connect(lp).connect(this.envelope(t, level * 0.5, 0.01, 0.6)).connect(this.out)
    src.start(t)
    src.stop(t + 0.7)
  }

  private envelope(t: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    return g
  }
}
