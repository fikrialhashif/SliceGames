import { GUN_THUMB_OUT } from '../config'
import type { Landmark } from '../types'
import type { LessonId } from '../world/training'
import type { Thresholds } from './calibration'
import { gunIndexExtend, thumbOut } from './gun'
import { isFist, palmPose } from './palm'
import { PINCH_ON, pinchRatio } from './pinch'
import { fingerRatios } from './sign'
import { t } from '../i18n'

/** One finger condition of a lesson's hand shape. */
export interface Check {
  label: string
  ok: boolean
}

export interface Coaching {
  checks: Check[]
  /** Every check passes: the hand shape is right. */
  ready: boolean
  /** First thing to fix, or the next step when the shape is right. */
  hint: string
}

type Rule = { label: string; fix: string; ok: boolean }

const FINGERS = [
  ['index', 'Telunjuk', 'Index finger'],
  ['middle', 'Jari tengah', 'Middle finger'],
  ['ring', 'Jari manis', 'Ring finger'],
  ['pinky', 'Kelingking', 'Little finger'],
] as const

/** All four long fingers straight and the thumb spread. */
function openRules(lm: Landmark[], th: Thresholds): Rule[] {
  const r = fingerRatios(lm)
  return [
    ...FINGERS.map(([k, name, en]) => ({ label: t(`${name} lurus`, `${en} straight`), fix: t(`${name} belum lurus`, `${en} is not straight yet`), ok: r[k] >= th.extend })),
    { label: t('Jempol terbuka', 'Thumb open'), fix: t('Jempol belum terbuka', 'Thumb is not open yet'), ok: thumbOut(lm) >= GUN_THUMB_OUT },
  ]
}

function gunRules(lm: Landmark[], th: Thresholds): Rule[] {
  const r = fingerRatios(lm)
  return [
    { label: t('Telunjuk lurus', 'Index finger straight'), fix: t('Telunjuk belum lurus', 'Index finger is not straight yet'), ok: r.index >= gunIndexExtend(th) },
    { label: t('Jempol keluar', 'Thumb out'), fix: t('Jempol belum keluar', 'Thumb is not out yet'), ok: thumbOut(lm) >= GUN_THUMB_OUT },
    ...FINGERS.slice(1).map(([k, name, en]) => ({ label: t(`${name} ditekuk`, `${en} curled`), fix: t(`${name} belum ditekuk`, `${en} is not curled yet`), ok: r[k] < th.curl })),
  ]
}

const pinchRule = (lm: Landmark[]): Rule => ({
  label: t('Jempol & telunjuk menjepit', 'Thumb & index pinched'),
  fix: t('Jempol dan telunjuk belum menjepit', 'Thumb and index are not pinched yet'),
  ok: pinchRatio(lm) < PINCH_ON,
})

/** Both hands in view, both palms open (Lluvia Astral, Grieta Abisal). */
function twoOpenRules(main: Landmark[], other: Landmark[] | undefined, th: Thresholds): Rule[] {
  const two = !!other && other.length === 21
  return [
    { label: t('Dua tangan terlihat', 'Two hands in view'), fix: t('Tunjukkan tangan kedua', 'Show your second hand'), ok: two },
    { label: t('Tangan pertama terbuka', 'First hand open'), fix: t('Tangan pertama belum terbuka', 'First hand is not open yet'), ok: palmPose(main, th) === 'open' },
    { label: t('Tangan kedua terbuka', 'Second hand open'), fix: t('Tangan kedua belum terbuka', 'Second hand is not open yet'), ok: two && palmPose(other!, th) === 'open' },
  ]
}

function result(rules: Rule[], next: string): Coaching {
  const bad = rules.find((x) => !x.ok)
  return { checks: rules.map(({ label, ok }) => ({ label, ok })), ready: !bad, hint: bad ? bad.fix : next }
}

/**
 * Live finger check for a lesson. `hands` are the tracked hands with the play hand first
 * (already in the gesture frame); the rules only measure distances, so either hand reads the same.
 */
export function coach(lesson: LessonId, hands: readonly Landmark[][], th: Thresholds): Coaching {
  const main = hands[0]
  if (!main || main.length !== 21) {
    return { checks: [{ label: t('Tangan terlihat', 'Hand in view'), ok: false }], ready: false, hint: t('Tangan belum terlihat kamera', 'The camera cannot see your hand yet') }
  }
  switch (lesson) {
    case 'slice':
      return result([pinchRule(main)], t('Sapukan tangan sambil menjepit untuk menebas', 'Sweep your hand while pinching to cut'))
    case 'lift':
      return result([pinchRule(main)], t('Jepit benda yang menyala, gerakkan, lalu lepas untuk melempar', 'Pinch the glowing object, move it, then let go to throw'))
    case 'gun':
      return result(gunRules(main, th), t('Bentuk pas! Hentakkan ujung jari ke atas untuk menembak', 'Shape is right! Flick your fingertip up to shoot'))
    case 'hole':
      if (isFist(main, 'Right', th)) {
        return { checks: [{ label: t('Tangan mengepal', 'Hand in a fist'), ok: true }], ready: true, hint: t('Kepalan terbaca: Vacío yang penuh akan meledak', 'Fist detected: a full Vacío will blast') }
      }
      return result(openRules(main, th), t('Tahan telapak terbuka sampai penuh, lalu kepalkan', 'Hold your palm open until full, then make a fist'))
    case 'push':
      return result(openRules(main, th), t('Dorong tangan cepat ke depan', 'Push your hand forward quickly'))
    case 'astral':
      return result(twoOpenRules(main, hands[1], th), t('Tahan kedua telapak terbuka sampai rune muncul', 'Hold both palms open until the runes appear'))
    case 'grieta':
      return result(twoOpenRules(main, hands[1], th), t('Rapatkan kedua telapak, tarik melebar, lalu dorong ke depan', 'Bring your palms together, pull them apart, then push forward'))
  }
}
