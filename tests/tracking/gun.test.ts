import { expect, test } from 'vitest'
import { GUN_COOLDOWN_S, GUN_SIGN_GRACE_S } from '../../src/config'
import { GunSignLatch, GunTrigger, isGunSign, thumbOut } from '../../src/tracking/gun'
import { FIST, GUN_SIGN, OPEN_PALM, POINT_TUCKED, SLASH_SIGN } from '../fixtures/hands'

test('gun sign: index straight + thumb cocked up, middle/ring/pinky curled, right hand only', () => {
  expect(isGunSign(GUN_SIGN, 'Right')).toBe(true)
  expect(isGunSign(GUN_SIGN, 'Left')).toBe(false)
  expect(isGunSign(SLASH_SIGN, 'Right')).toBe(false)
  expect(isGunSign(OPEN_PALM, 'Right')).toBe(false)
  expect(isGunSign(FIST, 'Right')).toBe(false)
  expect(isGunSign(GUN_SIGN.slice(0, 20), 'Right')).toBe(false)
})

test('pointing with the thumb folded into the palm is not a pistol', () => {
  expect(isGunSign(POINT_TUCKED, 'Right')).toBe(false)
  expect(thumbOut(POINT_TUCKED)).toBeLessThan(thumbOut(GUN_SIGN))
})

test('thumb measure does not depend on hand size or distance from the camera', () => {
  const scaled = GUN_SIGN.map((p) => ({ x: 0.5 + (p.x - 0.5) * 0.5, y: 0.5 + (p.y - 0.5) * 0.5, z: p.z * 0.5 }))
  expect(thumbOut(scaled)).toBeCloseTo(thumbOut(GUN_SIGN), 6)
})

const FPS = 30
/** Feed a path of points (one per frame) and collect shots. */
function run(trigger: GunTrigger, pts: { x: number; y: number }[], t0 = 0, active = true) {
  const shots = []
  for (let i = 0; i < pts.length; i++) {
    const s = trigger.push(pts[i], t0 + i / FPS, active)
    if (s) shots.push({ ...s, frame: i })
  }
  return shots
}
const still = (n: number, x = 0.1, y = 0) => Array.from({ length: n }, () => ({ x, y }))
/** A quick upward kick of `dy` over `frames` frames, starting from (x, y). */
const kick = (frames: number, dy: number, x = 0.1, y = 0) => Array.from({ length: frames }, (_, i) => ({ x, y: y + (dy * (i + 1)) / frames }))

test('holding the gun still never fires', () => {
  expect(run(new GunTrigger(), still(90))).toHaveLength(0)
})

test('a quick upward kick fires once, aimed where the finger pointed before the kick', () => {
  const shots = run(new GunTrigger(), [...still(10, 0.2, -0.1), ...kick(3, 0.15, 0.2, -0.1), ...still(20, 0.2, 0.05)])
  expect(shots).toHaveLength(1)
  expect(shots[0].aim.x).toBeCloseTo(0.2, 5)
  expect(shots[0].aim.y).toBeCloseTo(-0.1, 5)
})

test('a slow raise, a downward kick or a sideways flick does not fire', () => {
  const slow = Array.from({ length: 60 }, (_, i) => ({ x: 0, y: (i * 0.3) / 60 }))
  expect(run(new GunTrigger(), slow)).toHaveLength(0)
  expect(run(new GunTrigger(), [...still(10), ...kick(3, -0.15), ...still(10, 0.1, -0.15)])).toHaveLength(0)
  const side = Array.from({ length: 4 }, (_, i) => ({ x: 0.1 + (0.3 * (i + 1)) / 4, y: (0.06 * (i + 1)) / 4 }))
  expect(run(new GunTrigger(), [...still(10), ...side, ...still(10, 0.4, 0.06)])).toHaveLength(0)
})

test('no shot without the sign or the hand', () => {
  expect(run(new GunTrigger(), [...still(10), ...kick(3, 0.15)], 0, false)).toHaveLength(0)
  const g = new GunTrigger()
  for (let i = 0; i < 10; i++) g.push(null, i / FPS, true)
  expect(g.push({ x: 0, y: 0.3 }, 10 / FPS, true)).toBeNull()
})

test('a short cooldown: two kicks fire twice only when spaced out', () => {
  const g = new GunTrigger()
  const one = [...still(6), ...kick(3, 0.15), ...kick(3, 0.15, 0.1, 0.15)]
  expect(run(g, one)).toHaveLength(1)
  const g2 = new GunTrigger()
  const gap = Math.ceil(GUN_COOLDOWN_S * FPS) + 4
  const two = [...still(6), ...kick(3, 0.15), ...still(gap, 0.1, 0.15), ...kick(3, 0.15, 0.1, 0.15), ...still(6, 0.1, 0.3)]
  expect(run(g2, two)).toHaveLength(2)
})

test('sensitivity: a small kick fires only when sensitivity is raised; a big one not when lowered', () => {
  const small = [...still(10), ...kick(2, 0.065), ...still(20, 0.1, 0.065)]
  expect(run(new GunTrigger(), small)).toHaveLength(0)
  expect(run(new GunTrigger(2), small)).toHaveLength(1)
  const normal = [...still(10), ...kick(3, 0.15), ...still(20, 0.1, 0.15)]
  expect(run(new GunTrigger(), normal)).toHaveLength(1)
  expect(run(new GunTrigger(0.5), normal)).toHaveLength(0)
})

test('sensitivity can be changed mid-game (pause menu)', () => {
  const small = [...still(10), ...kick(2, 0.065), ...still(20, 0.1, 0.065)]
  const g = new GunTrigger()
  expect(run(g, small)).toHaveLength(0)
  g.setSensitivity(2)
  expect(run(g, small, 10)).toHaveLength(1)
})

test('readiness for the skill ring: 1 when ready, refilling during the cooldown after a shot', () => {
  const g = new GunTrigger()
  expect(g.readiness(0)).toBe(1)
  const shots = run(g, [...still(10), ...kick(3, 0.15), ...still(2, 0.1, 0.15)])
  const at = shots[0].frame / FPS
  expect(g.readiness(at + 0.001)).toBeLessThan(0.1)
  expect(g.readiness(at + GUN_COOLDOWN_S / 2)).toBeCloseTo(0.5, 1)
  expect(g.readiness(at + GUN_COOLDOWN_S + 0.01)).toBe(1)
})

/** The pistol with the index bent `deg` degrees at its middle knuckle and tilted `tilt` degrees toward the camera. */
function relaxed(deg: number, tilt = 0) {
  const lm = GUN_SIGN.map((p) => ({ ...p }))
  const bend = (pivot: number, ids: number[], a: number) => {
    const o = lm[pivot]
    const r = (a * Math.PI) / 180
    for (const i of ids) {
      const dy = lm[i].y - o.y
      lm[i] = { x: lm[i].x, y: o.y + dy * Math.cos(r), z: o.z + dy * Math.sin(r) }
    }
  }
  bend(5, [6, 7, 8], tilt)
  bend(6, [7, 8], deg)
  return lm
}

test('a relaxed pistol still reads: index slightly bent or pointing toward the camera', () => {
  expect(isGunSign(relaxed(30), 'Right')).toBe(true)
  expect(isGunSign(relaxed(0, 60), 'Right')).toBe(true)
  expect(isGunSign(relaxed(20, 45), 'Right')).toBe(true)
  expect(isGunSign(relaxed(25, 0), 'Right', { extend: 1.4, curl: 1.25 })).toBe(true)
})

test('a fist or a half-curled index is still not a pistol', () => {
  expect(isGunSign(relaxed(90), 'Right')).toBe(false)
  expect(isGunSign(FIST.map((p, i) => (i <= 4 ? GUN_SIGN[i] : p)), 'Right')).toBe(false)
})

test('the sign survives a brief tracking dropout, but not a real release', () => {
  const latch = new GunSignLatch()
  expect(latch.update(true, 0)).toBe(true)
  expect(latch.update(false, 1 / 30)).toBe(true)
  expect(latch.update(false, 2 / 30)).toBe(true)
  expect(latch.update(true, 3 / 30)).toBe(true)
  expect(latch.update(false, 3 / 30 + GUN_SIGN_GRACE_S + 0.01)).toBe(false)
  expect(new GunSignLatch().update(false, 0)).toBe(false)
})

test('a one-frame dropout during the kick still fires the shot', () => {
  const g = new GunTrigger()
  const latch = new GunSignLatch()
  const path = [...still(10, 0.2, -0.1), ...kick(4, 0.15, 0.2, -0.1), ...still(10, 0.2, 0.05)]
  const raw = path.map((_, i) => i !== 11)
  const shots = path.map((p, i) => g.push(p, i / FPS, latch.update(raw[i], i / FPS))).filter(Boolean)
  expect(shots).toHaveLength(1)
})
