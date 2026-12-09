import type { SkillId } from '../skills'
import { HOLE_CHARGE_S } from '../tracking/palm'
import { t } from '../i18n'

/** Things the player pulled off, fed to the tutorial. */
export type TutorialEvent = 'slice' | 'gun' | 'hole-open' | 'hole-blast' | 'lift-grab' | 'lift-throw' | 'push' | 'grieta'

export type TutorialStep = { skill: SkillId; title: string; text: string; until: TutorialEvent }

/** First-game walkthrough: one step per skill, each finished by doing it once. */
export const TUTORIAL_STEPS: TutorialStep[] = [
  { skill: 'slice', title: 'Corte Arcano', until: 'slice', get text() { return t('Satukan ujung jempol + telunjuk, tarik garis melintasi gedung, lalu lepaskan jarinya.', 'Touch your thumb and index tips together, draw a line across a building, then let go.') } },
  { skill: 'gun', title: 'Bala Ígnea', until: 'gun', get text() { return t('Tekan 2. Buat pistol (telunjuk lurus, jempol tegak), lalu hentakkan tangan sedikit ke atas.', 'Press 2. Make a pistol (index straight, thumb up), then flick your hand up a little.') } },
  { skill: 'hole', title: 'Vacío Eterno', until: 'hole-open', get text() { return t(`Tekan 3. Buka telapak, lima jari terbuka, tahan ${HOLE_CHARGE_S} detik sampai Vacío Eterno muncul.`, `Press 3. Open your palm, all five fingers spread, and hold ${HOLE_CHARGE_S} seconds until the Vacío Eterno appears.`) } },
  { skill: 'hole', get title() { return t('Ledakkan', 'Blast') }, until: 'hole-blast', get text() { return t('Kepalkan tangan untuk meledakkan Vacío Eterno dan menghempas semua yang tertarik.', 'Make a fist to blast the Vacío Eterno and fling everything it pulled in.') } },
  { skill: 'lift', title: 'Alzar Lumen', until: 'lift-throw', get text() { return t('Tekan 4. Arahkan ke benda yang tersorot, jepit untuk mengangkat, ayunkan, lalu lepas untuk melempar.', 'Press 4. Aim at the highlighted object, pinch to lift it, swing, then let go to throw.') } },
  { skill: 'push', title: 'Golpe Ventis', until: 'push', get text() { return t('Tekan 5. Buka telapak ke arah kamera, lalu dorong cepat ke depan.', 'Press 5. Open your palm toward the camera, then push forward quickly.') } },
  { skill: 'grieta', title: 'Grieta Abisal', until: 'grieta', get text() { return t('Tekan 6. Rapatkan kedua telapak, tarik melebar agar bola membesar, lalu dorong kedua tangan ke depan.', 'Press 6. Bring both palms together, pull them apart to grow the orb, then push both hands forward.') } },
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
