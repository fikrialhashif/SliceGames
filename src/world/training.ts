import type { SkillId } from '../skills'
import { t } from '../i18n'

/** Lesson ids: one per skill plus the two-hand Lluvia Astral. */
export type LessonId = SkillId | 'astral'

export interface Lesson {
  id: LessonId
  title: string
  /** Game event (see tutEvent) that counts toward the lesson. */
  event: string
  goal: number
  /** How to do it, shown in the lesson panel. */
  text: string
}

export const LESSONS: Lesson[] = [
  { id: 'slice', title: 'Corte Arcano', event: 'slice', goal: 3, get text() { return t('Jepit ibu jari dan telunjuk, lalu sapukan tangan untuk menebas. Tebas 3 kali.', 'Pinch your thumb and index finger, then sweep your hand to cut. Cut 3 times.') } },
  { id: 'gun', title: 'Bala Ígnea', event: 'gun', goal: 5, get text() { return t('Telunjuk lurus, jempol keluar, tiga jari lain ditekuk, lalu hentakkan ke atas. Tembak 5 kali.', 'Index straight, thumb out, the other three fingers curled, then flick up. Shoot 5 times.') } },
  { id: 'hole', title: 'Vacío Eterno', event: 'hole-blast', goal: 2, get text() { return t('Buka telapak tangan dan tahan sampai penuh, lalu kepalkan untuk meledakkan. Ledakkan 2 kali.', 'Open your palm and hold until it is full, then make a fist to blast. Blast 2 times.') } },
  { id: 'lift', title: 'Alzar Lumen', event: 'lift-throw', goal: 3, get text() { return t('Arahkan ke benda yang menyala, jepit untuk mengangkat, lalu lepas untuk melempar. Lempar 3 kali.', 'Aim at the glowing object, pinch to lift, then let go to throw. Throw 3 times.') } },
  { id: 'push', title: 'Golpe Ventis', event: 'push', goal: 3, get text() { return t('Buka telapak tangan menghadap kamera, lalu dorong cepat ke depan. Dorong 3 kali.', 'Open your palm toward the camera, then push forward quickly. Push 3 times.') } },
  { id: 'grieta', title: 'Grieta Abisal', event: 'grieta', goal: 3, get text() { return t('Rapatkan kedua telapak, tarik melebar agar bola membesar, lalu dorong kedua tangan ke depan. Ledakkan 3 kali.', 'Bring both palms together, pull them apart to grow the orb, then push both hands forward. Blast 3 times.') } },
  { id: 'astral', title: 'Lluvia Astral', event: 'astral', goal: 1, get text() { return t('Angkat kedua tangan dengan telapak terbuka sampai rune muncul. Panggil hujan meteor 1 kali.', 'Raise both hands with open palms until the runes appear. Call the meteor rain once.') } },
]

export interface LessonProgress {
  id: LessonId
  count: number
  /** True only on the event that reached the goal. */
  passed: boolean
}

/** Progress through the training lessons; passed lessons persist. */
export class TrainingBook {
  private counts = new Map<LessonId, number>()
  private passed = new Set<LessonId>()
  dirty = false

  constructor(passed: readonly LessonId[]) {
    for (const id of passed) this.passed.add(id)
  }

  /** Count a game event; null when no lesson uses it. */
  feed(event: string): LessonProgress | null {
    const l = LESSONS.find((x) => x.event === event)
    if (!l) return null
    const count = Math.min(l.goal, (this.counts.get(l.id) ?? 0) + 1)
    this.counts.set(l.id, count)
    const passedNow = count >= l.goal && !this.passed.has(l.id)
    if (passedNow) {
      this.passed.add(l.id)
      this.dirty = true
    }
    return { id: l.id, count, passed: passedNow }
  }

  /** Progress shown for a lesson; a passed lesson shows as full. */
  count(id: LessonId): number {
    const goal = LESSONS.find((l) => l.id === id)?.goal ?? 0
    return this.passed.has(id) ? goal : (this.counts.get(id) ?? 0)
  }

  isPassed(id: LessonId): boolean {
    return this.passed.has(id)
  }

  get passedIds(): LessonId[] {
    return LESSONS.map((l) => l.id).filter((id) => this.passed.has(id))
  }

  get passedCount(): number {
    return this.passed.size
  }

  get allPassed(): boolean {
    return this.passed.size === LESSONS.length
  }
}

const TRAINING_KEY = 'tebas-jari.training'

export function loadTraining(s: Pick<Storage, 'getItem'>): LessonId[] {
  try {
    const raw: unknown = JSON.parse(s.getItem(TRAINING_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    const ids = LESSONS.map((l) => l.id) as string[]
    return raw.filter((x): x is LessonId => typeof x === 'string' && ids.includes(x))
  } catch {
    return []
  }
}

export function saveTraining(s: Pick<Storage, 'setItem'>, b: TrainingBook): void {
  try {
    s.setItem(TRAINING_KEY, JSON.stringify(b.passedIds))
    b.dirty = false
  } catch {
    // Storage unavailable: progress lasts for this session only.
  }
}
