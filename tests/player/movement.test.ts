import { expect, test } from 'vitest'
import { EYE_HEIGHT } from '../../src/config'
import { CROUCH_EYE, DASH_COOLDOWN_S, DASH_DIST, JUMP_HEIGHT, Mover, RUN_SPEED, WALK_SPEED, type MoveKeys } from '../../src/player/movement'

const keys = (k: Partial<MoveKeys> = {}): MoveKeys => ({ w: false, a: false, s: false, d: false, q: false, e: false, run: false, jump: false, crouch: false, dashTaps: 0, jumpPresses: 0, ...k })
/** Keys after pressing (and holding) Space once more. */
const press = (k: MoveKeys, _key: 'jump'): MoveKeys => ({ ...k, jump: true, jumpPresses: k.jumpPresses + 1 })
/** Keys after one more Shift double tap (timed from the key events themselves, see bindKeys). */
const doubleTap = (k: MoveKeys): MoveKeys => ({ ...k, run: true, dashTaps: k.dashTaps + 1 })
/** Run `seconds` of 1/60 s frames with the same keys; returns every event seen. */
function run(m: Mover, k: MoveKeys, seconds: number, t0 = 0) {
  const ev = { jumped: 0, landed: [] as number[], stomps: 0, dashes: 0, steps: 0 }
  const n = Math.round(seconds * 60)
  for (let i = 0; i < n; i++) {
    const e = m.update(k, 1 / 60, t0 + i / 60)
    if (e.jumped) ev.jumped++
    if (e.landed > 0) ev.landed.push(e.landed)
    if (e.stomp) ev.stomps++
    if (e.dashed) ev.dashes++
    if (e.step) ev.steps++
  }
  return ev
}

test('walking keeps the old pace; holding Shift runs twice as fast', () => {
  const a = new Mover()
  run(a, keys({ w: true }), 1)
  expect(a.z).toBeCloseTo(-WALK_SPEED, 1)
  const b = new Mover()
  run(b, keys({ w: true, run: true }), 1)
  expect(b.z).toBeCloseTo(-RUN_SPEED, 1)
  expect(RUN_SPEED).toBe(2 * WALK_SPEED)
  expect(b.running).toBe(true)
  // Shift alone, standing still, is not running.
  const c = new Mover()
  run(c, keys({ run: true }), 0.5)
  expect(c.running).toBe(false)
})

test('Q and E step sideways without turning; diagonals are not faster', () => {
  const m = new Mover()
  run(m, keys({ e: true }), 1)
  expect(m.x).toBeCloseTo(WALK_SPEED, 1)
  expect(m.z).toBeCloseTo(0, 5)
  expect(m.yaw).toBe(0)
  const q = new Mover()
  run(q, keys({ q: true }), 1)
  expect(q.x).toBeCloseTo(-WALK_SPEED, 1)
  const d = new Mover()
  run(d, keys({ w: true, e: true }), 1)
  expect(Math.hypot(d.x, d.z)).toBeCloseTo(WALK_SPEED, 1)
})

test('Space jumps about 1.2 m and comes back down; it needs a fresh press to jump again', () => {
  const m = new Mover()
  let top = 0
  const k = press(keys(), 'jump')
  const first = m.update(k, 1 / 60, 0)
  expect(first.jumped).toBe(true)
  let landed = 0
  for (let i = 1; i < 120; i++) {
    const e = m.update(k, 1 / 60, i / 60)
    top = Math.max(top, m.height)
    if (e.landed > 0) landed = e.landed
    expect(e.jumped).toBe(false) // still held: no bunny hop
  }
  expect(top).toBeGreaterThan(JUMP_HEIGHT * 0.9)
  expect(top).toBeLessThan(JUMP_HEIGHT * 1.1)
  expect(m.height).toBe(0)
  expect(landed).toBeGreaterThan(4) // fall speed, m/s
  expect(m.eye).toBeCloseTo(EYE_HEIGHT)
  // Released, then pressed again: jumps.
  m.update({ ...k, jump: false }, 1 / 60, 2)
  expect(m.update(press(k, 'jump'), 1 / 60, 2.02).jumped).toBe(true)
})

test('a press too quick to be seen held between two frames still counts', () => {
  const m = new Mover()
  // Space went down and up between frames: not held now, but one press happened.
  expect(m.update(keys({ jumpPresses: 1 }), 1 / 60, 0).jumped).toBe(true)
  // A Shift double tap seen during a slow frame is still a dash.
  const d = new Mover()
  d.update(keys(), 1 / 60, 1)
  expect(d.update(keys({ dashTaps: 1 }), 1 / 2, 1.5).dashed).toBe(true)
})

test('landing with S held is a stomp; a plain landing is not', () => {
  const plain = new Mover()
  plain.update(press(keys(), 'jump'), 1 / 60, 0)
  expect(run(plain, keys({ jumpPresses: 1 }), 2, 0.02).stomps).toBe(0)
  const m = new Mover()
  m.update(press(keys(), 'jump'), 1 / 60, 0)
  const ev = run(m, keys({ s: true, jumpPresses: 1 }), 2, 0.02)
  expect(ev.stomps).toBe(1)
  expect(ev.landed).toHaveLength(1)
})

test('a Shift double tap dashes about 6 m forward, then it must cool down', () => {
  const m = new Mover()
  let k = doubleTap(keys())
  expect(m.update(k, 1 / 60, 0.16).dashed).toBe(true)
  run(m, k, 0.5, 0.18)
  expect(m.z).toBeCloseTo(-DASH_DIST, 0)
  // Another double tap during the cooldown does nothing.
  const z = m.z
  k = doubleTap(k)
  expect(m.update(k, 1 / 60, 0.95).dashed).toBe(false)
  expect(m.z).toBeCloseTo(z, 5)
  // After the cooldown it works again.
  k = doubleTap(k)
  expect(m.update(k, 1 / 60, 0.16 + DASH_COOLDOWN_S + 0.1).dashed).toBe(true)
  // Holding Shift (no new double tap) never dashes.
  const held = new Mover()
  expect(run(held, keys({ run: true, w: true }), 1).dashes).toBe(0)
})

test('holding Z crouches: the eye drops, walking slows, no running or jumping', () => {
  const m = new Mover()
  run(m, keys({ crouch: true, w: true, run: true }), 1)
  expect(m.eye).toBeCloseTo(CROUCH_EYE, 2)
  expect(Math.abs(m.z)).toBeLessThan(WALK_SPEED * 0.6)
  expect(m.running).toBe(false)
  expect(m.update(keys({ crouch: true, jump: true, jumpPresses: 1 }), 1 / 60, 2).jumped).toBe(false)
  run(m, keys(), 1, 3)
  expect(m.eye).toBeCloseTo(EYE_HEIGHT, 2)
})

test('footsteps tick while walking on the ground, faster when running, none in the air', () => {
  const walk = run(new Mover(), keys({ w: true }), 3).steps
  const sprint = run(new Mover(), keys({ w: true, run: true }), 3).steps
  expect(walk).toBeGreaterThan(5)
  expect(sprint).toBeGreaterThan(walk)
  const air = new Mover()
  air.update(press(keys(), 'jump'), 1 / 60, 0)
  let steps = 0
  for (let i = 1; i < 20; i++) if (air.update(keys({ w: true, jumpPresses: 1 }), 1 / 60, i / 60).step) steps++
  expect(steps).toBe(0)
})

test('A and D still turn, and forward follows the facing', () => {
  const m = new Mover()
  run(m, keys({ a: true }), 1)
  expect(m.yaw).toBeCloseTo(2, 1)
  const f = new Mover()
  f.yaw = Math.PI / 2
  run(f, keys({ w: true }), 1)
  expect(f.x).toBeCloseTo(-WALK_SPEED, 1)
})
