import type { SkillId } from '../skills'
import { HOLE_CHARGE_S } from '../tracking/palm'

/** Things the player pulled off, fed to the tutorial. */
export type TutorialEvent = 'slice' | 'gun' | 'hole-open' | 'hole-blast' | 'lift-grab' | 'lift-throw' | 'push'

export type TutorialStep = { skill: SkillId; title: string; text: string; until: TutorialEvent }

/** First-game walkthrough: one step per skill, each finished by doing it once. */
export const TUTORIAL_STEPS: TutorialStep[] = [
  { skill: 'slice', title: 'Tebas', until: 'slice', text: 'Satukan ujung jempol + telunjuk, tarik garis melintasi gedung, lalu lepaskan jarinya.' },
  { skill: 'gun', title: 'Tembak', until: 'gun', text: 'Tekan 2. Buat pistol (telunjuk lurus, jempol tegak), lalu hentakkan tangan sedikit ke atas.' },
  { skill: 'hole', title: 'Blackhole', until: 'hole-open', text: `Tekan 3. Buka telapak, lima jari terbuka, tahan ${HOLE_CHARGE_S} detik sampai blackhole muncul.` },
  { skill: 'hole', title: 'Ledakkan', until: 'hole-blast', text: 'Kepalkan tangan untuk meledakkan blackhole dan menghempas semua yang tertarik.' },
  { skill: 'lift', title: 'Angkat', until: 'lift-throw', text: 'Tekan 4. Arahkan ke benda yang tersorot, jepit untuk mengangkat, ayunkan, lalu lepas untuk melempar.' },
  { skill: 'push', title: 'Hentak', until: 'push', text: 'Tekan 5. Buka telapak ke arah kamera, lalu dorong cepat ke depan.' },
]

export class Tutorial {
  index = 0

  get done(): boolean {
    return this.index >= TUTORIAL_STEPS.length
  }

  get current(): TutorialStep | null {
    return TUTORIAL_STEPS[this.index] ?? null
  }

  /** Report something the player did; true when it finished the current step. */
  feed(ev: TutorialEvent): boolean {
    if (this.current?.until !== ev) return false
    this.index++
    return true
  }

  skip(): void {
    this.index = TUTORIAL_STEPS.length
  }
}

const DONE_KEY = 'tebas-jari.tutorialDone'

export function loadTutorialDone(s: Pick<Storage, 'getItem'>): boolean {
  try {
    return s.getItem(DONE_KEY) === '1'
  } catch {
    return false
  }
}

export function saveTutorialDone(s: Pick<Storage, 'setItem'>, done: boolean): void {
  try {
    s.setItem(DONE_KEY, done ? '1' : '0')
  } catch {
    /* storage unavailable: it shows again next time */
  }
}
