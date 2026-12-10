import type { MapId } from '../settings'

/** Instruments of the background music. */
export type Voice = 'pad' | 'bass' | 'pluck' | 'bell' | 'arp' | 'lead' | 'kick' | 'snare' | 'hat'

/** One note: start and length in beats from the bar's start, pitch (MIDI) for tuned voices, loudness 0..1. */
export type NoteEvent = { t: number; dur: number; voice: Voice; midi?: number; vel: number }

type Phrase = [t: number, dur: number, midi: number][]

export interface Song {
  bpm: number
  /** Loop length in bars (4/4). */
  bars: number
  /** Notes of the key (any octave), for checking the parts stay in it. */
  scale: number[]
  /** Chord voicing per bar. */
  chords: number[][]
  /** Bass root per bar. */
  roots: number[]
  /** Melody per bar. */
  melody: Phrase[]
  /** Which voice carries the melody. */
  melodyVoice: 'pluck' | 'lead'
  /** Lowest intensity (0..1) at which each layer plays; missing = never. */
  layers: Partial<Record<Voice, number>>
  /** Drum pattern: beat positions per drum. */
  drums: Partial<Record<'kick' | 'snare' | 'hat', number[]>>
  /** Bass rhythm: note starts (beats) and length. */
  bassRhythm: { at: number[]; dur: number }
}

const D_MAJOR = [62, 64, 66, 67, 69, 71, 73]
const G_MAJOR = [67, 69, 71, 72, 74, 76, 78]
const A_MINOR = [57, 59, 60, 62, 64, 65, 67]
const E_MINOR = [64, 66, 67, 69, 71, 72, 74]

const DMAJ7 = [62, 66, 69, 73]
const BM7 = [59, 62, 66, 69]
const GMAJ7 = [55, 59, 62, 66]
const ASUS = [57, 62, 64, 69]

const AM = [57, 60, 64, 69]
const FMAJ = [53, 57, 60, 65]
const CMAJ = [55, 60, 64, 67]
const GMAJ = [55, 59, 62, 67]
const EM = [52, 55, 59, 64]
const DMAJ = [54, 57, 62, 66]
const BMIN = [54, 59, 62, 66]

/** Golden-hour city: slow and warm, a plucked pentatonic tune over soft pads, bells and a gentle beat when things heat up. */
const SENJA: Song = {
  bpm: 84,
  bars: 8,
  scale: D_MAJOR,
  chords: [DMAJ7, BM7, GMAJ7, ASUS, DMAJ7, BM7, GMAJ7, ASUS],
  roots: [38, 35, 43, 45, 38, 35, 43, 45],
  melody: [
    [[0, 1.5, 78], [1.5, 0.5, 76], [2, 1, 74], [3, 1, 69]],
    [[0, 1, 71], [1, 1, 74], [2, 2, 78]],
    [[0, 1.5, 83], [1.5, 0.5, 81], [2, 1, 78], [3, 1, 76]],
    [[0, 3, 76], [3, 1, 69]],
    [[0, 0.5, 74], [0.5, 0.5, 76], [1, 1, 78], [2, 1.5, 81], [3.5, 0.5, 78]],
    [[0, 2, 83], [2, 1, 81], [3, 1, 78]],
    [[0, 1, 81], [1, 1, 78], [2, 1, 76], [3, 1, 74]],
    [[0, 4, 74]],
  ],
  melodyVoice: 'pluck',
  layers: { pad: 0, bass: 0, pluck: 0.15, bell: 0.45, kick: 0.35, hat: 0.55, snare: 0.75 },
  drums: { kick: [0, 2], snare: [1, 3], hat: [0.5, 1.5, 2.5, 3.5] },
  bassRhythm: { at: [0, 2], dur: 1.8 },
}

/** Neon night: driving synthwave, pulsing bass and a running arpeggio; drums and a lead join as the action builds. */
const NEON: Song = {
  bpm: 104,
  bars: 8,
  scale: A_MINOR,
  chords: [AM, FMAJ, CMAJ, GMAJ, AM, FMAJ, CMAJ, GMAJ],
  roots: [33, 29, 36, 31, 33, 29, 36, 31],
  melody: [
    [[0, 1.5, 76], [1.5, 0.5, 74], [2, 2, 72]],
    [[0, 1, 72], [1, 1, 74], [2, 1, 76], [3, 1, 79]],
    [[0, 3, 76], [3, 1, 74]],
    [[0, 1, 74], [1, 1, 72], [2, 2, 71]],
    [[0, 0.5, 76], [0.5, 0.5, 79], [1, 1, 81], [2, 1, 79], [3, 1, 76]],
    [[0, 2, 77], [2, 1, 76], [3, 1, 74]],
    [[0, 1, 72], [1, 1, 76], [2, 2, 79]],
    [[0, 2, 74], [2, 1, 71], [3, 1, 69]],
  ],
  melodyVoice: 'lead',
  layers: { pad: 0, bass: 0, arp: 0.2, kick: 0.35, snare: 0.35, hat: 0.5, lead: 0.65 },
  drums: { kick: [0, 1, 2, 3], snare: [1, 3], hat: [0.5, 1.5, 2.5, 3.5] },
  bassRhythm: { at: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], dur: 0.4 },
}

/** Harbour morning: bright and bouncy, an oom-pah bass under a plucked tune; bells, a light arpeggio and drums join in. */
const PELABUHAN: Song = {
  bpm: 96,
  bars: 8,
  scale: G_MAJOR,
  chords: [GMAJ, EM, CMAJ, DMAJ, GMAJ, CMAJ, DMAJ, GMAJ],
  roots: [43, 40, 48, 38, 43, 48, 38, 43],
  melody: [
    [[0, 1, 74], [1, 0.5, 76], [1.5, 0.5, 74], [2, 1, 71], [3, 1, 67]],
    [[0, 1, 71], [1, 1, 76], [2, 1.5, 79], [3.5, 0.5, 76]],
    [[0, 1, 76], [1, 1, 72], [2, 1, 76], [3, 1, 79]],
    [[0, 2, 78], [2, 1, 74], [3, 1, 69]],
    [[0, 0.5, 74], [0.5, 0.5, 76], [1, 1, 79], [2, 1, 83], [3, 1, 81]],
    [[0, 1.5, 79], [1.5, 0.5, 76], [2, 2, 72]],
    [[0, 1, 74], [1, 1, 78], [2, 1, 81], [3, 1, 78]],
    [[0, 3, 79], [3, 1, 74]],
  ],
  melodyVoice: 'pluck',
  layers: { pad: 0, bass: 0, pluck: 0.15, bell: 0.4, arp: 0.6, kick: 0.35, hat: 0.5, snare: 0.7 },
  drums: { kick: [0, 2], snare: [1, 3], hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  bassRhythm: { at: [0, 1, 2, 3], dur: 0.45 },
}

/** Rune Ruins: an old, misty minor-key march; war drums and a bell call come in as the battle heats up. */
const RERUNTUHAN: Song = {
  bpm: 94,
  bars: 8,
  scale: E_MINOR,
  chords: [EM, CMAJ, DMAJ, BMIN, EM, CMAJ, DMAJ, EM],
  roots: [40, 36, 38, 35, 40, 36, 38, 40],
  melody: [
    [[0, 1.5, 76], [1.5, 0.5, 74], [2, 1, 71], [3, 1, 67]],
    [[0, 1, 72], [1, 1, 71], [2, 2, 67]],
    [[0, 1, 74], [1, 1, 76], [2, 1, 78], [3, 1, 74]],
    [[0, 3, 71], [3, 1, 66]],
    [[0, 0.5, 64], [0.5, 0.5, 67], [1, 1, 71], [2, 1.5, 76], [3.5, 0.5, 74]],
    [[0, 2, 72], [2, 1, 71], [3, 1, 69]],
    [[0, 1, 66], [1, 1, 69], [2, 1, 74], [3, 1, 71]],
    [[0, 4, 64]],
  ],
  melodyVoice: 'lead',
  layers: { pad: 0, bass: 0, bell: 0.25, lead: 0.4, kick: 0.3, snare: 0.55, hat: 0.7 },
  drums: { kick: [0, 1.5, 2, 3.5], snare: [1, 3], hat: [0, 1, 2, 3] },
  bassRhythm: { at: [0, 1.5, 2, 3], dur: 0.9 },
}

export const SONGS: Record<MapId, Song> = { senja: SENJA, neon: NEON, pelabuhan: PELABUHAN, reruntuhan: RERUNTUHAN }

const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1]

/** The notes of bar `bar` (looping) at `intensity` 0..1: calm plays pads and bass, more action adds layers. */
export function barEvents(song: Song, bar: number, intensity: number): NoteEvent[] {
  const b = ((bar % song.bars) + song.bars) % song.bars
  const on = (v: Voice) => song.layers[v] !== undefined && intensity >= song.layers[v]!
  const out: NoteEvent[] = []
  const chord = song.chords[b]
  if (on('pad')) for (const midi of chord) out.push({ t: 0, dur: 4, voice: 'pad', midi, vel: 0.5 + 0.3 * intensity })
  if (on('bass')) {
    song.bassRhythm.at.forEach((t, i) => {
      // Octave jumps on the off-beats of a pulsing bass.
      const up = song.bassRhythm.at.length > 2 && i % 2 === 1 ? 12 : 0
      out.push({ t, dur: song.bassRhythm.dur, voice: 'bass', midi: song.roots[b] + up, vel: 0.8 })
    })
  }
  if (on(song.melodyVoice)) for (const [t, dur, midi] of song.melody[b]) out.push({ t, dur, voice: song.melodyVoice, midi, vel: 0.7 })
  if (on('bell')) for (let i = 0; i < 4; i++) out.push({ t: i, dur: 1, voice: 'bell', midi: chord[i % chord.length] + 12, vel: 0.45 })
  if (on('arp')) {
    ARP_ORDER.forEach((k, i) => out.push({ t: i / 4, dur: 0.25, voice: 'arp', midi: chord[k % chord.length] + 12, vel: i % 4 === 0 ? 0.8 : 0.55 }))
  }
  for (const d of ['kick', 'snare', 'hat'] as const) {
    if (!on(d)) continue
    for (const t of song.drums[d] ?? []) out.push({ t, dur: 0.25, voice: d, vel: d === 'hat' ? 0.5 : 0.9 })
  }
  return out
}

/** Hands out bar starts (audio-clock seconds) a little ahead of time, each once; skips ahead after a stall. */
export class BarClock {
  readonly barLen: number
  private next = 0
  private bar = 0

  constructor(bpm: number) {
    this.barLen = 240 / bpm
  }

  start(at: number): void {
    this.next = at
    this.bar = 0
  }

  due(now: number, ahead: number): { bar: number; at: number }[] {
    if (now > this.next + this.barLen) {
      const skip = Math.ceil((now - this.next) / this.barLen)
      this.bar += skip
      this.next += skip * this.barLen
    }
    const out: { bar: number; at: number }[] = []
    while (this.next < now + ahead) {
      out.push({ bar: this.bar, at: this.next })
      this.bar++
      this.next += this.barLen
    }
    return out
  }
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** Music level under the master volume. */
const LEVEL = 0.5
const LOOKAHEAD_S = 0.4

/**
 * Plays a Song with Web Audio synth voices, scheduled bar by bar ahead of
 * the audio clock. Intensity (0..1, from the action) picks the layers and
 * opens the filters; it rises fast and settles slowly.
 */
export class MusicPlayer {
  private readonly ctx: AudioContext
  private readonly bus: GainNode
  private readonly noise: AudioBuffer
  private song: Song | null = null
  private clock: BarClock | null = null
  private timer = 0
  private intensity = 0.15
  private target = 0.15
  private lastTick = 0
  private enabled = true

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx
    this.bus = ctx.createGain()
    this.bus.gain.value = 0
    this.bus.connect(out)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }

  play(song: Song): void {
    this.song = song
    this.clock = new BarClock(song.bpm)
    this.clock.start(this.ctx.currentTime + 0.2)
    this.lastTick = this.ctx.currentTime
    this.fade(this.enabled ? LEVEL : 0, 3)
    clearInterval(this.timer)
    this.timer = window.setInterval(() => this.tick(), 80)
  }

  /** Action level 0..1 (combo, black hole…). */
  setIntensity(x: number): void {
    this.target = Math.min(1, Math.max(0, x))
  }

  /** Music on or off (fades). */
  setEnabled(on: boolean): void {
    this.enabled = on
    this.fade(on ? this.level() : 0, on ? 2 : 0.8)
  }

  /** Quieter while the narrator speaks. */
  duck(on: boolean): void {
    if (this.ducked === on) return
    this.ducked = on
    if (this.enabled) this.fade(this.level(), on ? 0.35 : 1.2)
  }

  private ducked = false
  private level(): number {
    return this.ducked ? LEVEL * 0.35 : LEVEL
  }

  stop(): void {
    clearInterval(this.timer)
    this.fade(0, 0.5)
  }

  private fade(to: number, secs: number): void {
    const g = this.bus.gain
    const now = this.ctx.currentTime
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value, now)
    g.linearRampToValueAtTime(to, now + secs)
  }

  private tick(): void {
    if (!this.song || !this.clock || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const dt = Math.max(0, now - this.lastTick)
    this.lastTick = now
    const rate = this.target > this.intensity ? 1.5 : 0.12
    this.intensity += (this.target - this.intensity) * Math.min(1, rate * dt)
    for (const { bar, at } of this.clock.due(now, LOOKAHEAD_S)) {
      if (!this.enabled) continue
      const beat = 60 / this.song.bpm
      for (const e of barEvents(this.song, bar, this.intensity)) this.voice(e, at + e.t * beat, e.dur * beat)
    }
  }

  /** A gain node with an attack/decay envelope, connected to `dest`. */
  private env(at: number, attack: number, peak: number, end: number, dest: AudioNode = this.bus): GainNode {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    g.connect(dest)
    return g
  }

  private osc(type: OscillatorType, freq: number, at: number, end: number, dest: AudioNode, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.value = freq
    o.detune.value = detune
    o.connect(dest)
    o.start(at)
    o.stop(end + 0.05)
    return o
  }

  private filter(type: BiquadFilterType, freq: number, dest: AudioNode, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    f.connect(dest)
    return f
  }

  /** Filtered noise burst (snare, hats, shaker). */
  private noiseHit(at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 0.7): void {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.connect(this.filter(type, freq, this.env(at, 0.002, gain, at + dur), q))
    src.start(at, Math.random() * 0.5)
    src.stop(at + dur + 0.05)
  }

  private voice(e: NoteEvent, at: number, len: number): void {
    const neon = this.song === SONGS.neon
    const I = this.intensity
    const v = e.vel
    const f = e.midi !== undefined ? hz(e.midi) : 0
    switch (e.voice) {
      case 'pad': {
        const end = at + len + 0.8
        const g = this.env(at, 0.7, 0.05 * v, end)
        const lp = this.filter('lowpass', neon ? 700 + 1600 * I : 900 + 900 * I, g)
        const type: OscillatorType = neon ? 'sawtooth' : 'triangle'
        this.osc(type, f, at, end, lp, -7)
        this.osc(type, f, at, end, lp, 7)
        break
      }
      case 'bass': {
        const end = at + len
        const g = this.env(at, 0.01, (neon ? 0.16 : 0.22) * v, end)
        if (neon) this.osc('sawtooth', f, at, end, this.filter('lowpass', 380 + 500 * I, g, 4))
        else {
          this.osc('sine', f, at, end, g)
          this.osc('triangle', f * 2, at, end, this.filter('lowpass', 600, g))
        }
        break
      }
      case 'pluck': {
        const end = at + Math.max(0.5, len * 1.4)
        const g = this.env(at, 0.008, 0.1 * v, end)
        this.osc('triangle', f, at, end, this.filter('lowpass', 2400, g))
        break
      }
      case 'bell': {
        const end = at + 1.6
        const g = this.env(at, 0.004, 0.05 * v, end)
        this.osc('sine', f, at, end, g)
        // Inharmonic partial: a glassy, bell-like shimmer.
        this.osc('sine', f * 2.76, at, at + 0.5, this.env(at, 0.004, 0.02 * v, at + 0.5))
        break
      }
      case 'arp': {
        const end = at + Math.min(0.16, len)
        const g = this.env(at, 0.004, 0.045 * v, end)
        this.osc('square', f, at, end, this.filter('lowpass', 1300 + 1800 * I, g))
        break
      }
      case 'lead': {
        const end = at + len + 0.15
        const g = this.env(at, 0.03, 0.055 * v, end)
        const lp = this.filter('lowpass', 2600, g)
        const a = this.osc('sawtooth', f, at, end, lp, -5)
        const b = this.osc('sawtooth', f, at, end, lp, 5)
        // Gentle vibrato.
        const lfo = this.ctx.createOscillator()
        lfo.frequency.value = 5.5
        const depth = this.ctx.createGain()
        depth.gain.value = 9
        lfo.connect(depth)
        depth.connect(a.detune)
        depth.connect(b.detune)
        lfo.start(at)
        lfo.stop(end + 0.05)
        break
      }
      case 'kick': {
        const end = at + 0.35
        const g = this.env(at, 0.002, (neon ? 0.5 : 0.32) * v, end)
        const o = this.osc('sine', 140, at, end, g)
        o.frequency.setValueAtTime(140, at)
        o.frequency.exponentialRampToValueAtTime(44, at + 0.13)
        break
      }
      case 'snare':
        if (neon) {
          this.noiseHit(at, 0.22, 0.22 * v, 'bandpass', 1900, 0.8)
          this.osc('triangle', 190, at, at + 0.1, this.env(at, 0.002, 0.1 * v, at + 0.1))
        } else this.noiseHit(at, 0.08, 0.08 * v, 'bandpass', 3200, 2)
        break
      case 'hat':
        this.noiseHit(at, neon ? 0.045 : 0.07, (neon ? 0.06 : 0.045) * v, neon ? 'highpass' : 'bandpass', neon ? 7500 : 6000)
        break
    }
  }
}
