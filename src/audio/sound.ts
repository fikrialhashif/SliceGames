// Synthesised samurai-slash sounds with Web Audio (no audio files).

import { SWIPE_MIN_SPEED } from '../config'

export type SlashParams = { gain: number; duration: number; sweepFrom: number; sweepTo: number }

/** Whoosh shape from swipe speed (NDC/s): faster → louder, shorter, brighter. */
export function slashParams(speed: number): SlashParams {
  const s = Number.isFinite(speed) ? speed : SWIPE_MIN_SPEED
  const k = Math.min(1, Math.max(0, (s - SWIPE_MIN_SPEED) / 10))
  return { gain: 0.45 + 0.5 * k, duration: 0.22 - 0.1 * k, sweepFrom: 5000 + 4000 * k, sweepTo: 700 }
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
    bp.Q.value = 1.4
    bp.frequency.setValueAtTime(p.sweepFrom, t)
    bp.frequency.exponentialRampToValueAtTime(p.sweepTo, t + p.duration)
    const g = this.envelope(t, p.gain, 0.008, p.duration)
    src.connect(bp).connect(g).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + p.duration + 0.05)
  }

  /** Sharp metallic "shing" when the blade cuts something. */
  hit(count: number): void {
    const t = this.ctx.currentTime + 0.01
    const level = Math.min(1, 0.5 + 0.15 * count)
    const partials = [2960, 4140, 5320, 6650, 8100]
    partials.forEach((f, i) => {
      const o = this.ctx.createOscillator()
      o.type = i === 0 ? 'triangle' : 'sine'
      o.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.01), t)
      o.frequency.exponentialRampToValueAtTime(f * 0.985, t + 0.6)
      const g = this.envelope(t, (level * 0.22) / (1 + i * 0.5), 0.002, 0.7 - i * 0.1)
      o.connect(g).connect(this.out)
      o.start(t)
      o.stop(t + 0.8)
    })
    // Short bright "tsk" of the edge biting in.
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 6500
    const g = this.envelope(t, level * 0.6, 0.001, 0.06)
    src.connect(hp).connect(g).connect(this.out)
    src.start(t)
    src.stop(t + 0.1)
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
