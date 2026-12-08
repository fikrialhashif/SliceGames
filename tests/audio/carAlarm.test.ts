import { expect, test } from 'vitest'
import { ALARM_S, AlarmSlots, MAX_ALARMS, alarmVolume } from '../../src/audio/carAlarm'

test('an alarm sounds 4 s; at most 2 at once', () => {
  expect(ALARM_S).toBe(4)
  expect(MAX_ALARMS).toBe(2)
  const a = new AlarmSlots()
  expect(a.start('car1', 0)).toBe(true)
  expect(a.start('car2', 0.5)).toBe(true)
  expect(a.start('car3', 1)).toBe(false)
  // The first has ended by now: room for another.
  expect(a.start('car3', 4.1)).toBe(true)
})

test('the same car does not start its alarm again while it is still ringing', () => {
  const a = new AlarmSlots()
  expect(a.start('car1', 0)).toBe(true)
  expect(a.start('car1', 2)).toBe(false)
  expect(a.start('car1', ALARM_S + 0.1)).toBe(true)
})

test('far cars are quieter; beyond earshot they stay silent', () => {
  expect(alarmVolume(0)).toBe(1)
  expect(alarmVolume(40)).toBeLessThan(alarmVolume(10))
  expect(alarmVolume(40)).toBeGreaterThan(0)
  expect(alarmVolume(200)).toBe(0)
})

test('the alarm warbles, sweeps, then beeps within a shrill range, and fades out over its 4 s', async () => {
  const { alarmPitch, alarmLevel } = await import('../../src/audio/carAlarm')
  const pitches = Array.from({ length: 400 }, (_, i) => alarmPitch((i / 400) * ALARM_S))
  for (const f of pitches) expect(f).toBeGreaterThanOrEqual(650)
  for (const f of pitches) expect(f).toBeLessThanOrEqual(1500)
  expect(new Set(pitches.map((f) => Math.round(f / 50))).size).toBeGreaterThan(5)
  expect(alarmLevel(0.5)).toBeGreaterThan(0.6)
  expect(alarmLevel(3.6)).toBeLessThan(alarmLevel(0.5) * 0.5)
  expect(alarmLevel(ALARM_S)).toBe(0)
  // The beeping part has gaps of silence.
  expect(Array.from({ length: 50 }, (_, i) => alarmLevel(3 + i * 0.02)).some((g) => g === 0)).toBe(true)
})
