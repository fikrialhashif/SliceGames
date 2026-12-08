import { GUN_THUMB_OUT } from '../config'
import type { Landmark } from '../types'
import type { LessonId } from '../world/training'
import type { Thresholds } from './calibration'
import { thumbOut } from './gun'
import { isFist, palmPose } from './palm'
import { PINCH_ON, pinchRatio } from './pinch'
import { fingerRatios } from './sign'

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
  ['index', 'Telunjuk'],
  ['middle', 'Jari tengah'],
  ['ring', 'Jari manis'],
  ['pinky', 'Kelingking'],
] as const

/** All four long fingers straight and the thumb spread. */
function openRules(lm: Landmark[], th: Thresholds): Rule[] {
  const r = fingerRatios(lm)
  return [
    ...FINGERS.map(([k, name]) => ({ label: `${name} lurus`, fix: `${name} belum lurus`, ok: r[k] >= th.extend })),
    { label: 'Jempol terbuka', fix: 'Jempol belum terbuka', ok: thumbOut(lm) >= GUN_THUMB_OUT },
  ]
}

function gunRules(lm: Landmark[], th: Thresholds): Rule[] {
  const r = fingerRatios(lm)
  return [
    { label: 'Telunjuk lurus', fix: 'Telunjuk belum lurus', ok: r.index >= th.extend },
    { label: 'Jempol keluar', fix: 'Jempol belum keluar', ok: thumbOut(lm) >= GUN_THUMB_OUT },
    ...FINGERS.slice(1).map(([k, name]) => ({ label: `${name} ditekuk`, fix: `${name} belum ditekuk`, ok: r[k] < th.curl })),
  ]
}

const pinchRule = (lm: Landmark[]): Rule => ({
  label: 'Jempol & telunjuk menjepit',
  fix: 'Jempol dan telunjuk belum menjepit',
  ok: pinchRatio(lm) < PINCH_ON,
})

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
    return { checks: [{ label: 'Tangan terlihat', ok: false }], ready: false, hint: 'Tangan belum terlihat kamera' }
  }
  switch (lesson) {
    case 'slice':
      return result([pinchRule(main)], 'Sapukan tangan sambil menjepit untuk menebas')
    case 'lift':
      return result([pinchRule(main)], 'Jepit benda yang menyala, gerakkan, lalu lepas untuk melempar')
    case 'gun':
      return result(gunRules(main, th), 'Bentuk pas! Hentakkan ujung jari ke atas untuk menembak')
    case 'hole':
      if (isFist(main, 'Right', th)) {
        return { checks: [{ label: 'Tangan mengepal', ok: true }], ready: true, hint: 'Kepalan terbaca: Vacío yang penuh akan meledak' }
      }
      return result(openRules(main, th), 'Tahan telapak terbuka sampai penuh, lalu kepalkan')
    case 'push':
      return result(openRules(main, th), 'Dorong tangan cepat ke depan')
    case 'astral': {
      const other = hands[1]
      const two = !!other && other.length === 21
      return result(
        [
          { label: 'Dua tangan terlihat', fix: 'Tunjukkan tangan kedua', ok: two },
          { label: 'Tangan pertama terbuka', fix: 'Tangan pertama belum terbuka', ok: palmPose(main, th) === 'open' },
          { label: 'Tangan kedua terbuka', fix: 'Tangan kedua belum terbuka', ok: two && palmPose(other, th) === 'open' },
        ],
        'Tahan kedua telapak terbuka sampai rune muncul',
      )
    }
  }
}
