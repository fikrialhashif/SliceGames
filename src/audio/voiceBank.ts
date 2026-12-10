/**
 * Eco's recorded voice: one mp3 per story line per language under public/voice/<lang>/<key>.mp3, listed in
 * public/voice/manifest.json (made by scripts/gen-voice.mjs). A line is found by a hash of its exact text,
 * so editing a line simply falls back to the browser's voice until its file is made again.
 * Played through Web Audio with a stone-hall echo and a faint rune hum underneath.
 */

/** 8 hex digits (FNV-1a) of the exact line. */
export function voiceKey(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export const voicePath = (lang: string, text: string): string => `voice/${lang}/${voiceKey(text)}.mp3`

/** The line as the voice service should read it: no quote marks or leading ellipsis, symbols as words. */
export function ttsText(line: string, lang: string): string {
  return line
    .replace(/["“”]/g, '')
    .replace(/^\s*…\s*/, '')
    .replace(/×\s*(\d)/g, `${lang === 'en' ? 'times' : 'kali'} $1`)
    .replace(/\s+/g, ' ')
    .trim()
}

/** A stereo impulse response: decaying noise, for a convolver echo. */
export function impulse(rate: number, secs: number, decay: number): [Float32Array, Float32Array] {
  const n = Math.floor(rate * secs)
  const out: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)]
  let seed = 12345
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1
  for (const ch of out) {
    for (let i = 0; i < n; i++) ch[i] = rnd() * Math.pow(1 - i / n, decay)
  }
  return out
}

export type VoiceManifest = Record<string, string[]>

/** The recorded lines and the little studio they play through. */
export class VoiceBank {
  private keys: VoiceManifest = {}
  private readonly cache = new Map<string, Promise<AudioBuffer | null>>()
  private chain: { input: GainNode; master: GainNode; hum: GainNode } | null = null
  private src: AudioBufferSourceNode | null = null
  private readonly ctx: AudioContext
  private readonly base: string

  constructor(ctx: AudioContext, base = '/') {
    this.ctx = ctx
    this.base = base
  }

  /** Settles once the manifest is read (or found missing). */
  loaded: Promise<void> | null = null
  /** True once the manifest is read (or found missing). */
  isLoaded = false

  /** Read the manifest (no files: every line falls back to the browser's voice). */
  load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const r = await fetch(`${this.base}voice/manifest.json`)
        if (r.ok) this.keys = (await r.json()) as VoiceManifest
      } catch {
        this.keys = {}
      }
      this.isLoaded = true
    })()
    return this.loaded
  }

  has(lang: string, text: string): boolean {
    return this.keys[lang]?.includes(voiceKey(text)) ?? false
  }

  /** Fetch and decode a line ahead of time. */
  prefetch(lang: string, text: string): Promise<AudioBuffer | null> {
    const path = voicePath(lang, text)
    let p = this.cache.get(path)
    if (!p) {
      p = fetch(this.base + path)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => this.ctx.decodeAudioData(b))
        .catch(() => null)
      this.cache.set(path, p)
    }
    return p
  }

  /** Play a line; `end(ok)` runs when it finishes (ok false: it could not be played). */
  play(lang: string, text: string, volume: number, end: (ok: boolean) => void): void {
    this.stop()
    const token = {}
    this.playing = token
    void this.prefetch(lang, text).then((buf) => {
      if (this.playing !== token) return
      if (!buf) {
        this.playing = null
        end(false)
        return
      }
      void this.ctx.resume()
      const c = this.studio()
      c.master.gain.value = volume
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.connect(c.input)
      src.onended = () => {
        if (this.src !== src) return
        this.src = null
        this.playing = null
        this.humTo(0, 1.2)
        end(true)
      }
      this.src = src
      this.humTo(0.05, 0.6)
      src.start()
    })
  }

  private playing: object | null = null

  stop(): void {
    this.playing = null
    const s = this.src
    this.src = null
    if (s) {
      s.onended = null
      try {
        s.stop()
      } catch {
        /* never started */
      }
      this.humTo(0, 0.4)
    }
  }

  private humTo(level: number, secs: number): void {
    if (!this.chain) return
    const g = this.chain.hum.gain
    const now = this.ctx.currentTime
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value, now)
    g.linearRampToValueAtTime(level, now + secs)
  }

  /** Dry voice + a stone-hall echo + a low rune hum, into the speakers. */
  private studio(): { input: GainNode; master: GainNode; hum: GainNode } {
    if (this.chain) return this.chain
    const ctx = this.ctx
    const master = ctx.createGain()
    master.connect(ctx.destination)
    const input = ctx.createGain()
    // A touch of warmth in the low end of the voice.
    const warm = ctx.createBiquadFilter()
    warm.type = 'lowshelf'
    warm.frequency.value = 220
    warm.gain.value = 3
    input.connect(warm)
    const dry = ctx.createGain()
    dry.gain.value = 0.92
    warm.connect(dry).connect(master)
    const verb = ctx.createConvolver()
    const [l, r] = impulse(ctx.sampleRate, 2.2, 3.2)
    const ir = ctx.createBuffer(2, l.length, ctx.sampleRate)
    ir.copyToChannel(l as Float32Array<ArrayBuffer>, 0)
    ir.copyToChannel(r as Float32Array<ArrayBuffer>, 1)
    verb.buffer = ir
    const pre = ctx.createDelay(0.2)
    pre.delayTime.value = 0.045
    const wet = ctx.createGain()
    wet.gain.value = 0.3
    warm.connect(pre).connect(verb).connect(wet).connect(master)
    // The hum: two low tones and a slow shimmer, very quiet, only while he speaks.
    const hum = ctx.createGain()
    hum.gain.value = 0
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    lp.connect(hum).connect(master)
    for (const [f, type, g] of [[55, 'sine', 0.7], [82.4, 'sine', 0.45], [110.3, 'triangle', 0.18]] as const) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      const og = ctx.createGain()
      og.gain.value = g
      o.connect(og).connect(lp)
      o.start()
    }
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.18
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 140
    lfo.connect(lfoGain).connect(lp.frequency)
    lfo.start()
    this.chain = { input, master, hum }
    return this.chain
  }
}
