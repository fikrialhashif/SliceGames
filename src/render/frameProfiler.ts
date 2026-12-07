export type Stat = { avg: number; max: number }
export type ProfileSummary = { frames: number; frame: Stat; sections: Record<string, Stat> }

type Acc = { sum: number; max: number; n: number }

const add = (a: Acc | undefined, v: number): Acc => (a ? { sum: a.sum + v, max: Math.max(a.max, v), n: a.n + 1 } : { sum: v, max: v, n: 1 })
const stat = (a: Acc): Stat => ({ avg: a.sum / a.n, max: a.max })

/**
 * Measures how long each part of a frame takes (ms), so a frame-rate drop can
 * be traced to its cause on the player's own machine. mark(name) closes the
 * section that started at the previous mark (or at frameStart).
 */
export class FrameProfiler {
  private readonly now: () => number
  private frameT0 = 0
  private last = 0
  private inFrame = new Map<string, number>()
  private sections = new Map<string, Acc>()
  private frame: Acc | undefined
  private frames = 0

  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  frameStart(): void {
    this.frameT0 = this.last = this.now()
    this.inFrame.clear()
  }

  mark(name: string): void {
    const t = this.now()
    this.inFrame.set(name, (this.inFrame.get(name) ?? 0) + t - this.last)
    this.last = t
  }

  frameEnd(): void {
    for (const [k, v] of this.inFrame) this.sections.set(k, add(this.sections.get(k), v))
    this.frame = add(this.frame, this.now() - this.frameT0)
    this.frames++
  }

  /** Stats since the last summary, then start a new window. */
  summary(): ProfileSummary {
    const out: ProfileSummary = {
      frames: this.frames,
      frame: this.frame ? stat(this.frame) : { avg: 0, max: 0 },
      sections: Object.fromEntries([...this.sections].map(([k, a]) => [k, stat(a)])),
    }
    this.sections.clear()
    this.frame = undefined
    this.frames = 0
    return out
  }

  /** "frame 6.1/14.2 ms · deteksi 4.0/9.0 · …" (average/worst), slowest sections first. */
  static format(s: ProfileSummary): string {
    const parts = Object.entries(s.sections)
      .sort((a, b) => b[1].max - a[1].max)
      .map(([k, v]) => `${k} ${v.avg.toFixed(1)}/${v.max.toFixed(1)}`)
    return [`frame ${s.frame.avg.toFixed(1)}/${s.frame.max.toFixed(1)} ms`, ...parts].join('\n')
  }
}
