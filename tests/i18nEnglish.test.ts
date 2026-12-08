import { afterAll, beforeAll, expect, test } from 'vitest'
import { setLang } from '../src/i18n'
import { FEATURE_INFO, MAPS, QUALITY } from '../src/settings'
import { WEATHERS } from '../src/world/weather'
import { MISSIONS } from '../src/world/missions'
import { BADGES } from '../src/world/badges'
import { LESSONS } from '../src/world/training'
import { TUTORIAL_STEPS } from '../src/ui/tutorial'
import { hintFor } from '../src/ui/hints'
import { camStatus } from '../src/ui/camStatus'
import { coach } from '../src/tracking/coach'
import { DEFAULT_THRESHOLDS } from '../src/tracking/calibration'
import { resultsHtml } from '../src/ui/results'
import { creditsHtml } from '../src/ui/credits'
import { trainingHtml } from '../src/ui/trainingPanel'
import { ENERGY_COLORS, HOLE_COLORS, SKIN_TONES, SLEEVE_COLORS, unlockText } from '../src/style'
import { TIER_NAME } from '../src/ui/badgeArt'
import { RunStats } from '../src/world/runStats'
import { ChallengeClock } from '../src/world/challenge'
import { FIST, GUN_SIGN, OPEN_PALM, SLASH_SIGN } from './fixtures/hands'

beforeAll(() => setLang('en'))
afterAll(() => setLang('id'))

/** Common Indonesian words that should never show in the English game. */
const INDONESIAN = /\b(dan|untuk|tidak|belum|tekan|tangan|jari|detik|kota|gedung|benda|lagi|siap|tahan|buka|lalu|dengan|selesai|hancur\w*|robohkan|lempar|angkat|misi|lencana|rekor|kali|pohon|mobil|cahaya|suara|lurus|tekuk|jempol|telunjuk|ke|di|yang)\b/i

function english(texts: string[]): void {
  for (const s of texts) expect(s, s).not.toMatch(INDONESIAN)
}

test('settings, maps, weathers and quality read in English', () => {
  english([...FEATURE_INFO.flatMap((f) => [f.label, f.note]), ...MAPS.flatMap((m) => [m.name, m.blurb]), ...WEATHERS.flatMap((w) => [w.name, w.note]), ...Object.values(QUALITY).map((q) => q.label)])
  expect(MAPS[0].name).toBe('Dusk City')
})

test('missions, badges, lessons and tutorial read in English', () => {
  english([...Object.values(MISSIONS).flat().map((m) => m.text), ...BADGES.flatMap((b) => [b.name, b.text]), ...LESSONS.map((l) => l.text), ...TUTORIAL_STEPS.map((s) => s.text), ...Object.values(TIER_NAME)])
  expect(BADGES.find((b) => b.id === 'training-done')!.name).toBe('Training Graduate')
  // Spell names stay as they are.
  expect(LESSONS.map((l) => l.title)).toContain('Bala Ígnea')
})

test('hints, camera status and the finger coach read in English', () => {
  const hints: (string | null)[] = []
  for (const skill of ['slice', 'gun', 'hole', 'lift', 'push'] as const)
    for (const sign of [false, true]) {
      hints.push(hintFor({ hand: 'right', sign, cuts: 0, calibrating: false, skill }))
      hints.push(hintFor({ hand: 'left', sign, cuts: 0, calibrating: false, skill }))
      hints.push(camStatus({ hand: 'right', sign, skill, calibrating: false }).text)
    }
  hints.push(hintFor({ hand: 'none', sign: false, cuts: 0, calibrating: false }), hintFor({ hand: 'right', sign: false, cuts: 0, calibrating: false, astral: 'ready', handsSeen: 1 }))
  hints.push(hintFor({ hand: 'right', sign: false, cuts: 0, calibrating: false, skill: 'hole', hole: { phase: 'charging', progress: 0.5 } }))
  english(hints.filter((h): h is string => h !== null))
  expect(hintFor({ hand: 'left', sign: false, cuts: 0, calibrating: false, skill: 'gun' })).toBe('Use your right hand')
  const th = DEFAULT_THRESHOLDS
  const c = [coach('gun', [SLASH_SIGN], th), coach('gun', [GUN_SIGN], th), coach('hole', [FIST], th), coach('push', [FIST], th), coach('astral', [OPEN_PALM], th), coach('slice', [], th)]
  english(c.flatMap((x) => [x.hint, ...x.checks.map((k) => k.label)]))
  expect(coach('gun', [SLASH_SIGN], th).hint).toBe('Middle finger is not curled yet')
})

test('results, credits, training panel and colours read in English', () => {
  const html = (h: string) => h.replace(/<[^>]*>/g, ' ')
  const r = resultsHtml({ map: 'senja', ratio: 0.4, score: 12500, prevBest: 9000, stats: new RunStats(), auto: true, missions: { finished: 1, stars: 2, total: 12 } })
  english([html(r), html(creditsHtml())])
  expect(r).toContain('12,500')
  english([html(trainingHtml({ lessons: LESSONS.map((l) => ({ id: l.id, title: l.title, count: 0, goal: l.goal, passed: true, current: false })), text: LESSONS[0].text, checks: [], hint: 'x', ready: true }))])
  english([...ENERGY_COLORS, ...HOLE_COLORS, ...SKIN_TONES, ...SLEEVE_COLORS].flatMap((c) => [c.name, unlockText(c.unlock)]))
})

test('the challenge says Go', () => {
  const c = new ChallengeClock(60)
  let said = ''
  for (let i = 0; i < 200; i++) said = c.update(1 / 60).say ?? said
  expect(said).toBe('Go!')
})
