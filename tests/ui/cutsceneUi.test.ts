import * as THREE from 'three'
import { afterEach, expect, test } from 'vitest'
import { setLang } from '../../src/i18n'
import { cutsceneView, FIST_SKIP_S, FistSkip } from '../../src/ui/cutsceneUi'
import type { CutFrame } from '../../src/world/cutscene'

afterEach(() => setLang('id'))

const frame = (over: Partial<CutFrame>): CutFrame => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), bars: 1, caption: null, captionAlpha: 0, figure: false, done: false, ...over })

test('bars grow to a tenth of the screen each; hidden when gone', () => {
  expect(cutsceneView(frame({ bars: 1 })).bar).toBeCloseTo(11)
  expect(cutsceneView(frame({ bars: 0.5 })).bar).toBeCloseTo(5.5)
  expect(cutsceneView(frame({ bars: 0 })).shown).toBe(false)
  expect(cutsceneView(frame({ bars: 0.2 })).shown).toBe(true)
})

test('a title caption shows its title and subtitle; a story caption is narrated text; text is escaped', () => {
  const v = cutsceneView(frame({ caption: { title: 'Kota <Senja>', sub: 'Cerah' }, captionAlpha: 0.6 }))
  expect(v.caption).toContain('Kota &lt;Senja&gt;')
  expect(v.caption).toContain('Cerah')
  expect(v.captionClass).toBe('title')
  expect(v.captionAlpha).toBeCloseTo(0.6)
  const s = cutsceneView(frame({ caption: { title: 'Rune…', story: true }, captionAlpha: 1 }))
  expect(s.captionClass).toBe('story')
  expect(cutsceneView(frame({})).caption).toBe('')
})

test('the skip hint names the keys and the fist, in the chosen language', () => {
  expect(cutsceneView(frame({})).skip).toMatch(/Lewati/)
  expect(cutsceneView(frame({})).skip).toMatch(/kepal/i)
  setLang('en')
  expect(cutsceneView(frame({})).skip).toMatch(/Skip/)
  expect(cutsceneView(frame({})).skip).toMatch(/fist/i)
})

test('a fist held a moment skips, but only a fist made after the cutscene began', () => {
  const f = new FistSkip()
  // Already a fist when it starts: ignored until the hand opens.
  f.reset()
  let t = 0
  for (; t < 1; t += 0.05) expect(f.push('fist', t)).toBe(false)
  f.push('open', t)
  t += 0.05
  expect(f.push('fist', t)).toBe(false)
  expect(f.push('fist', t + FIST_SKIP_S + 0.01)).toBe(true)
  // Fires once per fist.
  expect(f.push('fist', t + FIST_SKIP_S + 0.2)).toBe(false)
  // No hand counts as open.
  const g = new FistSkip()
  g.reset()
  g.push(null, 0)
  g.push('fist', 0.1)
  expect(g.push('fist', 0.1 + FIST_SKIP_S + 0.01)).toBe(true)
})
