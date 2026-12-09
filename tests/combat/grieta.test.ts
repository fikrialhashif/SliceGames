import * as THREE from 'three'
import { expect, test } from 'vitest'
import { GRIETA_COOLDOWN_S, GrietaCast, grietaRadius, grietaTarget, JOIN_GAP, LOSS_S, WIDE_GAP } from '../../src/combat/grieta'

const DT = 1 / 30
type F = { gap: number | null; open: boolean; scale: number }
const hands = (gap: number, scale = 0.1): F => ({ gap, open: true, scale })
const gone: F = { gap: null, open: false, scale: 0 }

/** Feed frames from time t; returns the last event and the time after. */
function run(c: GrietaCast, frames: F[], t: number, enabled = true) {
  let ev = null
  for (const f of frames) {
    const e = c.push(f, t, enabled)
    if (e) ev = e
    t += DT
  }
  return { ev, t }
}
const repeat = (f: F, n: number) => Array.from({ length: n }, () => f)
const spread = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => hands(from + ((to - from) * (i + 1)) / n))

test('palms apart without joining first do nothing', () => {
  const c = new GrietaCast()
  run(c, repeat(hands(WIDE_GAP), 20), 0)
  expect(c.phase).toBe('idle')
  expect(c.size).toBe(0)
})

test('join, then spread: the orb grows with the gap, and shrinks when the hands close again', () => {
  const c = new GrietaCast()
  let { t } = run(c, repeat(hands(1), 5), 0)
  expect(c.phase).toBe('joined')
  ;({ t } = run(c, spread(1, WIDE_GAP, 15), t))
  ;({ t } = run(c, repeat(hands(WIDE_GAP), 15), t))
  expect(c.phase).toBe('growing')
  expect(c.size).toBeGreaterThan(0.9)
  ;({ t } = run(c, repeat(hands((JOIN_GAP + WIDE_GAP) / 2), 30), t))
  expect(c.size).toBeGreaterThan(0.35)
  expect(c.size).toBeLessThan(0.65)
})

test('push both palms toward the camera: fires once with the orb size, then cools down', () => {
  const c = new GrietaCast()
  let { t } = run(c, [...repeat(hands(1), 5), ...spread(1, WIDE_GAP, 10), ...repeat(hands(WIDE_GAP), 20)], 0)
  // Same gap in hand lengths, hands 40% bigger in the picture within 0.2 s.
  const push = Array.from({ length: 6 }, (_, i) => hands(WIDE_GAP, 0.1 * (1 + (0.4 * (i + 1)) / 6)))
  const r = run(c, push, t)
  expect(r.ev?.size).toBeGreaterThan(0.9)
  expect(c.phase).toBe('idle')
  expect(c.readiness(r.t)).toBeLessThan(0.1)
  // Joining again during the cooldown does nothing.
  ;({ t } = run(c, repeat(hands(1), 10), r.t))
  expect(c.phase).toBe('idle')
  expect(c.readiness(r.t + GRIETA_COOLDOWN_S)).toBe(1)
})

test('a tiny orb does not fire; a push before spreading does nothing', () => {
  const c = new GrietaCast()
  let { t } = run(c, repeat(hands(1), 5), 0)
  const r = run(c, Array.from({ length: 6 }, (_, i) => hands(1, 0.1 * (1 + (0.4 * (i + 1)) / 6))), t)
  expect(r.ev).toBeNull()
  expect(c.readiness(r.t)).toBe(1)
})

test('hands lost briefly keep the orb; lost longer, it fades with no cooldown', () => {
  const c = new GrietaCast()
  let { t } = run(c, [...repeat(hands(1), 5), ...spread(1, WIDE_GAP, 10), ...repeat(hands(WIDE_GAP), 10)], 0)
  ;({ t } = run(c, repeat(gone, Math.floor((LOSS_S * 0.5) / DT)), t))
  expect(c.phase).toBe('growing')
  ;({ t } = run(c, repeat(gone, Math.ceil(LOSS_S / DT) + 2), t))
  expect(c.phase).toBe('idle')
  expect(c.readiness(t)).toBe(1)
})

test('switched off (another skill, menus): it resets', () => {
  const c = new GrietaCast()
  const { t } = run(c, [...repeat(hands(1), 5), ...spread(1, WIDE_GAP, 10)], 0)
  run(c, [hands(WIDE_GAP)], t, false)
  expect(c.phase).toBe('idle')
  expect(c.size).toBe(0)
})

test('grietaRadius grows with the orb; grietaTarget explodes where the aim hits, else at the end of its reach', () => {
  expect(grietaRadius(1)).toBeGreaterThan(grietaRadius(0.2) * 2)
  const eye = new THREE.Vector3(0, 2, 0)
  const dir = new THREE.Vector3(0, 0, -1)
  expect(grietaTarget(eye, dir, 30).z).toBeCloseTo(-30)
  const far = grietaTarget(eye, dir, null)
  expect(far.z).toBeLessThan(-50)
})
