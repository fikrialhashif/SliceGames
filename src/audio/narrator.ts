import type { VoiceBank } from './voiceBank'

/**
 * Eco's voice: an old man reading the story aloud. A recorded line (VoiceBank) is played when there is one;
 * otherwise the browser's own speech (Web Speech API) reads it. A male voice in the game's language is picked when there is one, pitched down and slowed; any other voice
 * is pitched down further so it still sounds old.
 */

export type VoiceLike = Pick<SpeechSynthesisVoice, 'name' | 'lang'>

/** Slow and unhurried. */
export const NARRATION_RATE = 0.84
const MALE_PITCH = 0.72
const OTHER_PITCH = 0.48

const MALE = /\b(male|man|ardi|andika|guy|davis|david|christopher|eric|roger|ryan|thomas|george|james|mark|daniel|alex|fred|brian|andrew|william|liam|tony|jason|steffan|guillaume)\b/i
const FEMALE = /\b(female|woman|gadis|damayanti|aria|jenny|zira|samantha|susan|hazel|libby|sonia|emma|michelle|ana|karen|moira|tessa|victoria|fiona)\b/i

const langOf = (v: VoiceLike) => v.lang.toLowerCase().replace('_', '-')
const isMale = (v: VoiceLike) => MALE.test(v.name) && !FEMALE.test(v.name)

/** The best voice for the old man in `lang` ('id' or 'en'), or null when the browser has none. */
export function pickVoice(voices: readonly VoiceLike[], lang: string): VoiceLike | null {
  let best: VoiceLike | null = null
  let bestScore = -Infinity
  for (const v of voices) {
    let s = 0
    if (langOf(v).startsWith(lang)) s += 100
    if (isMale(v)) s += 40
    if (FEMALE.test(v.name)) s -= 20
    if (/natural|neural|online|premium|enhanced/i.test(v.name)) s += 10
    if (s > bestScore) {
      bestScore = s
      best = v
    }
  }
  return best
}

/** Pitch and rate that make `v` sound like an old man. */
export function voiceTone(v: VoiceLike | null): { pitch: number; rate: number } {
  return { pitch: v && isMale(v) ? MALE_PITCH : OTHER_PITCH, rate: NARRATION_RATE }
}

/** A line as it should be read: no quote marks, ellipses as short pauses, symbols in words. */
export function spokenText(line: string, lang = 'id'): string {
  return line
    .replace(/["“”]/g, '')
    .replace(/^\s*…\s*/, '')
    .replace(/\s*…\s*/g, ', ')
    .replace(/×\s*(\d)/g, `${lang === 'en' ? 'times' : 'kali'} $1`)
    .replace(/\s+/g, ' ')
    .trim()
}

/** Reads lines aloud one at a time; a new line cuts the one being read. */
/** The longest one line may take before it is treated as over (some browsers lose the 'end' event). */
export function maxSpeechMs(line: string, rate: number): number {
  return 3000 + (line.length * 95) / Math.max(0.3, rate)
}

export class Narrator {
  enabled = true
  volume = 0.9
  lang = 'id'
  /** Called when it starts and stops talking (to duck the music). */
  onTalk: ((talking: boolean) => void) | null = null
  private voice: SpeechSynthesisVoice | null = null
  /** Recorded lines, when the game has them. */
  bank: VoiceBank | null = null
  private current: SpeechSynthesisUtterance | null = null
  private fileLine: object | null = null
  private guard = 0
  private readonly synth: SpeechSynthesis | null

  constructor() {
    this.synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null
    this.choose()
    this.synth?.addEventListener?.('voiceschanged', () => this.choose())
  }

  get available(): boolean {
    return this.synth !== null
  }

  /** Still reading a line. */
  get speaking(): boolean {
    return this.current !== null || this.fileLine !== null
  }

  private choose(): void {
    if (!this.synth) return
    const all = this.synth.getVoices()
    this.voice = (pickVoice(all, this.lang) as SpeechSynthesisVoice | null) ?? null
  }

  setLang(l: string): void {
    this.lang = l
    this.choose()
  }

  /** Read `text`; `done` runs when it ends (or at once when narration is off or impossible). */
  say(text: string, done?: () => void): void {
    this.stop()
    if (!this.enabled || this.volume <= 0) {
      done?.()
      return
    }
    const bank = this.bank
    // The list of recorded lines is still on its way: wait for it (talking already, so shots hold).
    if (bank && !bank.isLoaded) {
      const token = {}
      this.fileLine = token
      this.onTalk?.(true)
      void bank.load().then(() => {
        if (this.fileLine !== token) return
        this.fileLine = null
        this.say(text, done)
      })
      return
    }
    if (bank?.has(this.lang, text)) {
      const token = {}
      this.fileLine = token
      this.onTalk?.(true)
      bank.play(this.lang, text, this.volume, (ok) => {
        if (this.fileLine !== token) return
        this.fileLine = null
        this.onTalk?.(false)
        if (ok) done?.()
        else this.speak(text, done)
      })
      return
    }
    this.speak(text, done)
  }

  private speak(text: string, done?: () => void): void {
    const line = spokenText(text, this.lang)
    if (!this.synth || !this.enabled || this.volume <= 0 || !line) {
      done?.()
      return
    }
    const u = new SpeechSynthesisUtterance(line)
    const tone = voiceTone(this.voice)
    u.voice = this.voice
    u.lang = this.voice?.lang ?? (this.lang === 'id' ? 'id-ID' : 'en-US')
    u.pitch = tone.pitch
    u.rate = tone.rate
    u.volume = this.volume
    const end = () => {
      if (this.current !== u) return
      clearTimeout(this.guard)
      this.current = null
      this.onTalk?.(false)
      done?.()
    }
    u.onend = end
    u.onerror = end
    this.current = u
    this.onTalk?.(true)
    this.synth.speak(u)
    this.guard = window.setTimeout(() => {
      if (this.current !== u) return
      this.synth?.cancel()
      end()
    }, maxSpeechMs(line, tone.rate))
  }

  /** Stop reading at once. */
  stop(): void {
    if (this.fileLine) {
      this.fileLine = null
      this.bank?.stop()
      this.onTalk?.(false)
    }
    if (!this.current) return
    const u = this.current
    clearTimeout(this.guard)
    this.current = null
    u.onend = u.onerror = null
    this.synth?.cancel()
    this.onTalk?.(false)
  }

  pause(on: boolean): void {
    if (!this.synth || !this.current) return
    if (on) this.synth.pause()
    else this.synth.resume()
  }
}

/** Picks which cutscene captions the narrator reads: each new story caption once (title cards stay silent). */
export class CaptionVoice {
  private last: { title: string } | null = null

  next(c: { title: string; sub?: string; story?: boolean } | null): string | null {
    if (!c || c === this.last) return null
    this.last = c
    return c.story ? c.title : null
  }

  reset(): void {
    this.last = null
  }
}
