import * as THREE from 'three'
import { afterEach, expect, test } from 'vitest'
import { setLang } from '../../src/i18n'
import {
  CutscenePlayer,
  endingShots,
  lluviaShots,
  markStorySeen,
  openingShots,
  storySeen,
  storyShots,
  totalLength,
  type Shot,
} from '../../src/world/cutscene'

afterEach(() => setLang('id'))

const eye = new THREE.Vector3(2, 1.7, 5)
const look = new THREE.Vector3(2, 1.7, -5)
const fwd = new THREE.Vector3(0, 0, -1)

function memStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

const shots: Shot[] = [
  { dur: 2, from: 'eye', to: { pos: new THREE.Vector3(0, 40, 30), look: new THREE.Vector3(0, 0, -20) }, caption: { title: 'Kota Senja', sub: 'Cerah' } },
  { dur: 1, from: { pos: new THREE.Vector3(0, 40, 30), look: new THREE.Vector3(0, 0, -20) }, to: 'eye' },
]

test('plays its shots in order from the eye and back to it, with bars in and out, then is done', () => {
  const p = new CutscenePlayer()
  expect(p.active).toBe(false)
  p.start(shots, 10)
  expect(p.active).toBe(true)
  const a = p.update(10, eye, look)
  expect(a.pos.distanceTo(eye)).toBeLessThan(1e-6)
  expect(a.bars).toBeCloseTo(0)
  const mid = p.update(11, eye, look)
  expect(mid.pos.y).toBeGreaterThan(5)
  expect(mid.bars).toBeCloseTo(1)
  expect(mid.caption?.title).toBe('Kota Senja')
  expect(mid.captionAlpha).toBeGreaterThan(0.5)
  const top = p.update(12, eye, look)
  expect(top.pos.distanceTo(new THREE.Vector3(0, 40, 30))).toBeLessThan(1e-6)
  const end = p.update(12.999, eye, look)
  expect(end.pos.distanceTo(eye)).toBeLessThan(0.01)
  expect(p.update(13.01, eye, look).done).toBe(true)
  expect(p.active).toBe(false)
  expect(totalLength(shots)).toBe(3)
})

test('the camera looks where the keys say, eased between them', () => {
  const p = new CutscenePlayer()
  p.start(shots, 0)
  const f = p.update(2, eye, look)
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(f.quat)
  const want = new THREE.Vector3(0, 0, -20).sub(new THREE.Vector3(0, 40, 30)).normalize()
  expect(dir.angleTo(want)).toBeLessThan(1e-3)
  // Ease in: barely moved a tenth of the way in.
  expect(p.update(0.2, eye, look).pos.distanceTo(eye)).toBeLessThan(2)
})

test('skipping glides back to the eye quickly and ends, from anywhere', () => {
  const p = new CutscenePlayer()
  p.start(shots, 0)
  p.update(1.5, eye, look)
  p.skip(1.5)
  const s = p.update(1.6, eye, look)
  expect(s.done).toBe(false)
  expect(s.caption).toBeNull()
  const e = p.update(2, eye, look)
  expect(e.done).toBe(true)
  expect(e.pos.distanceTo(eye)).toBeLessThan(1e-6)
  expect(p.active).toBe(false)
})

test('a new cutscene can follow straight away; skip does nothing when idle', () => {
  const p = new CutscenePlayer()
  p.skip(0)
  expect(p.active).toBe(false)
  p.start(shots, 0)
  p.update(5, eye, look)
  p.start(shots, 5)
  expect(p.active).toBe(true)
  expect(p.update(6, eye, look).pos.y).toBeGreaterThan(5)
})

test('opening: high over the city ahead, naming the map and weather, landing back at the eye', () => {
  const s = openingShots(eye, fwd, 'Kota Senja', 'Cerah')
  const len = totalLength(s)
  expect(len).toBeGreaterThan(3)
  expect(len).toBeLessThan(5.5)
  expect(s[0].from).not.toBe('eye')
  expect(s[s.length - 1].to).toBe('eye')
  const high = s.flatMap((x) => [x.from, x.to]).filter((k) => k !== 'eye') as { pos: THREE.Vector3 }[]
  expect(Math.max(...high.map((k) => k.pos.y))).toBeGreaterThan(30)
  expect(s.some((x) => x.caption?.title === 'Kota Senja' && x.caption.sub === 'Cerah')).toBe(true)
})

test('ending: from the eye up and around the wreck, with how much was destroyed', () => {
  const s = endingShots(eye, fwd, 'Kota Senja', 0.42)
  expect(s[0].from).toBe('eye')
  expect(s[s.length - 1].to).not.toBe('eye')
  expect(totalLength(s)).toBeGreaterThan(3)
  expect(totalLength(s)).toBeLessThan(6)
  expect(s.some((x) => x.caption?.sub?.includes('42%'))).toBe(true)
})

test('Lluvia Astral: short, from the eye to behind and above the caster looking up at the sky, and back', () => {
  const s = lluviaShots(eye, fwd)
  const len = totalLength(s)
  expect(len).toBeGreaterThan(1.5)
  expect(len).toBeLessThan(3)
  expect(s[0].from).toBe('eye')
  expect(s[s.length - 1].to).toBe('eye')
  const out = s[0].to as { pos: THREE.Vector3; look: THREE.Vector3 }
  // Behind the caster (against the facing) and above.
  expect(out.pos.clone().sub(eye).dot(fwd)).toBeLessThan(-3)
  expect(out.pos.y).toBeGreaterThan(eye.y + 1)
  // Looking ahead and up, at the sky.
  const d = out.look.clone().sub(out.pos)
  expect(d.dot(fwd)).toBeGreaterThan(0)
  expect(d.y).toBeGreaterThan(0)
})

test('story: a handful of narrated scenes in both languages, ending at the eye', () => {
  const s = storyShots(eye, fwd)
  const told = s.filter((x) => x.caption)
  expect(told.length).toBeGreaterThanOrEqual(4)
  expect(told.length).toBeLessThanOrEqual(6)
  expect(totalLength(s)).toBeGreaterThan(10)
  expect(totalLength(s)).toBeLessThan(25)
  expect(s[s.length - 1].to).toBe('eye')
  const id = told.map((x) => x.caption!.title)
  setLang('en')
  const en = storyShots(eye, fwd).filter((x) => x.caption).map((x) => x.caption!.title)
  expect(en).not.toEqual(id)
  expect(en.join(' ')).toMatch(/rune/i)
})

test('the story is told once: remembered after it has been seen', () => {
  const st = memStore()
  expect(storySeen(st)).toBe(false)
  markStorySeen(st)
  expect(storySeen(st)).toBe(true)
})

test('dialogueShots: a title card, then one shot per line (captioned, story style, speaker as sub), then back to the eye', async () => {
  const { dialogueShots } = await import('../../src/world/cutscene')
  const eye = new THREE.Vector3(0, 1.7, 0)
  const fwd = new THREE.Vector3(0, 0, -1)
  const lines = ['Satu baris pendek.', 'Baris kedua yang jauh lebih panjang dari baris pertama, supaya sempat dibaca dengan tenang.']
  const shots = dialogueShots(eye, fwd, { title: 'Babak 1', sub: 'Bisikan Pertama' }, lines, 'Eco', true)
  expect(shots[0].caption).toEqual({ title: 'Babak 1', sub: 'Bisikan Pertama' })
  expect(shots.slice(1, 3).map((s) => s.caption)).toEqual(lines.map((l) => ({ title: l, sub: 'Eco', story: true })))
  expect(shots[2].dur).toBeGreaterThan(shots[1].dur)
  for (const s of shots) expect(s.dur).toBeGreaterThan(0)
  expect(shots[shots.length - 1].to).toBe('eye')
  const stay = dialogueShots(eye, fwd, null, lines, 'Eco', false)
  expect(stay).toHaveLength(2)
  expect(stay[stay.length - 1].to).not.toBe('eye')
})

test('shotLeft and hold: a shot can be held (for the narrator) without the cutscene moving on', () => {
  const p = new CutscenePlayer()
  const eye = new THREE.Vector3(0, 1.7, 0)
  const look = new THREE.Vector3(0, 1.7, -10)
  const a = { pos: new THREE.Vector3(0, 10, 10), look: new THREE.Vector3() }
  const b = { pos: new THREE.Vector3(10, 10, 10), look: new THREE.Vector3() }
  const cap1 = { title: 'satu', story: true }
  const cap2 = { title: 'dua', story: true }
  p.start([{ dur: 2, from: a, to: b, caption: cap1 }, { dur: 2, from: b, to: a, caption: cap2 }], 0)
  expect(p.shotLeft(0.5)).toBeCloseTo(1.5)
  // Held for 3 s at 1.6 s in: still the first shot, still fully shown.
  let now = 1.6
  for (let i = 0; i < 30; i++) {
    p.hold(0.1)
    now += 0.1
  }
  const f = p.update(now, eye, look)
  expect(f.caption).toBe(cap1)
  expect(p.shotLeft(now)).toBeCloseTo(0.4)
  expect(p.update(now + 0.5, eye, look).caption).toBe(cap2)
  expect(new CutscenePlayer().shotLeft(1)).toBe(Infinity)
})
