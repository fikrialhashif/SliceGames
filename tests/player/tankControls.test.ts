import { expect, test } from 'vitest'
import { bindKeys, updatePlayer, type Keys, type PlayerState } from '../../src/player/tankControls'

const origin: PlayerState = { x: 0, z: 0, yaw: 0 }
const keys = (k: Partial<Keys>): Keys => ({ w: false, a: false, s: false, d: false, ...k })

test('W for 1 s moves forward along −Z', () => {
  const p = updatePlayer(origin, keys({ w: true }), 1)
  expect(p.z).toBeCloseTo(-5)
  expect(p.x).toBeCloseTo(0)
})

test('S for 1 s moves backward along +Z', () => {
  expect(updatePlayer(origin, keys({ s: true }), 1).z).toBeCloseTo(5)
})

test('A for 1 s turns left (yaw increases)', () => {
  expect(updatePlayer(origin, keys({ a: true }), 1).yaw).toBeCloseTo(2)
})

test('D for 1 s turns right (yaw decreases)', () => {
  expect(updatePlayer(origin, keys({ d: true }), 1).yaw).toBeCloseTo(-2)
})

test('forward follows the current yaw', () => {
  const p = updatePlayer({ x: 0, z: 0, yaw: Math.PI / 2 }, keys({ w: true }), 1)
  expect(p.x).toBeCloseTo(-5)
  expect(p.z).toBeCloseTo(0)
})

test('W+S cancel out', () => {
  const p = updatePlayer(origin, keys({ w: true, s: true }), 1)
  expect(p.x).toBeCloseTo(0)
  expect(p.z).toBeCloseTo(0)
})

test('no keys leaves the state unchanged', () => {
  const start = { x: 1, z: 2, yaw: 0.5 }
  expect(updatePlayer(start, keys({}), 1)).toEqual(start)
})

test('bindKeys tracks keydown/keyup by code', () => {
  const listeners: Record<string, (e: { code: string }) => void> = {}
  const target = { addEventListener: (t: string, f: (e: { code: string }) => void) => (listeners[t] = f) }
  const k = bindKeys(target as unknown as Window)
  listeners.keydown({ code: 'KeyW' })
  listeners.keydown({ code: 'KeyD' })
  expect(k).toEqual({ w: true, a: false, s: false, d: true })
  listeners.keyup({ code: 'KeyW' })
  expect(k.w).toBe(false)
  listeners.keydown({ code: 'KeyQ' })
  expect(k).toEqual({ w: false, a: false, s: false, d: true })
})

test('bindKeys releases all keys when the window loses focus', () => {
  const listeners: Record<string, (e: { code: string }) => void> = {}
  const target = { addEventListener: (t: string, f: (e: { code: string }) => void) => (listeners[t] = f) }
  const k = bindKeys(target as unknown as Window)
  listeners.keydown({ code: 'KeyW' })
  listeners.blur({ code: '' })
  expect(k.w).toBe(false)
})
