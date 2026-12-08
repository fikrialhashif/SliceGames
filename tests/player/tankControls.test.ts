import { expect, test } from 'vitest'
import { bindKeys } from '../../src/player/tankControls'

type Ev = { code: string; repeat?: boolean; timeStamp?: number; preventDefault?: () => void }
function fake() {
  const listeners: Record<string, (e: Ev) => void> = {}
  const target = { addEventListener: (t: string, f: (e: Ev) => void) => (listeners[t] = f) }
  return { listeners, k: bindKeys(target as unknown as Window) }
}

test('bindKeys tracks the movement keys by physical code', () => {
  const { listeners, k } = fake()
  listeners.keydown({ code: 'KeyW' })
  listeners.keydown({ code: 'KeyD' })
  listeners.keydown({ code: 'KeyQ' })
  listeners.keydown({ code: 'ShiftLeft' })
  listeners.keydown({ code: 'KeyZ' })
  expect(k).toEqual({ w: true, a: false, s: false, d: true, q: true, e: false, run: true, jump: false, crouch: true, dashTaps: 0, jumpPresses: 0 })
  listeners.keyup({ code: 'KeyW' })
  listeners.keyup({ code: 'ShiftLeft' })
  expect(k.w).toBe(false)
  expect(k.run).toBe(false)
  listeners.keydown({ code: 'ShiftRight' })
  expect(k.run).toBe(true)
  listeners.keydown({ code: 'KeyX' })
  expect(k.crouch).toBe(true)
})

test('Space presses are counted, so a tap between two frames is not lost; key repeat is not a press', () => {
  const { listeners, k } = fake()
  const pd = () => {}
  listeners.keydown({ code: 'Space', preventDefault: pd })
  listeners.keyup({ code: 'Space', preventDefault: pd })
  listeners.keydown({ code: 'Space', repeat: true, preventDefault: pd })
  expect(k.jump).toBe(true)
  expect(k.jumpPresses).toBe(1)
})

test('a Shift double tap is timed from the key events, not from frames', () => {
  const { listeners, k } = fake()
  listeners.keydown({ code: 'ShiftLeft', timeStamp: 1000 })
  listeners.keyup({ code: 'ShiftLeft', timeStamp: 1080 })
  listeners.keydown({ code: 'ShiftLeft', timeStamp: 1200 })
  expect(k.dashTaps).toBe(1)
  // A third press right after does not make another double tap out of the same pair.
  listeners.keyup({ code: 'ShiftLeft', timeStamp: 1250 })
  listeners.keydown({ code: 'ShiftLeft', timeStamp: 1300 })
  expect(k.dashTaps).toBe(1)
  // Slow presses (and key repeat while held) are not double taps.
  listeners.keydown({ code: 'ShiftLeft', timeStamp: 1350, repeat: true })
  listeners.keyup({ code: 'ShiftLeft', timeStamp: 1400 })
  listeners.keydown({ code: 'ShiftRight', timeStamp: 2000 })
  expect(k.dashTaps).toBe(1)
})

test('Space jumps and does not scroll the page or press a focused button', () => {
  const { listeners, k } = fake()
  let prevented = false
  listeners.keydown({ code: 'Space', preventDefault: () => (prevented = true) })
  expect(k.jump).toBe(true)
  expect(prevented).toBe(true)
  prevented = false
  listeners.keydown({ code: 'Space', repeat: true, preventDefault: () => (prevented = true) })
  expect(prevented).toBe(true)
  listeners.keyup({ code: 'Space', preventDefault: () => {} })
  expect(k.jump).toBe(false)
})

test('leaving the window releases every key', () => {
  const { listeners, k } = fake()
  listeners.keydown({ code: 'KeyW' })
  listeners.keydown({ code: 'ShiftLeft' })
  listeners.keydown({ code: 'Space', preventDefault: () => {} })
  ;(listeners.blur as unknown as () => void)()
  expect([k.w, k.a, k.s, k.d, k.q, k.e, k.run, k.jump, k.crouch].some(Boolean)).toBe(false)
})
