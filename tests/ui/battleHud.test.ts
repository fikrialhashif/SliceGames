import { expect, test } from 'vitest'
import { hurtAngle, waveLabel } from '../../src/ui/battleHud'

test('wave chip: waves, the rest countdown and the boss fight', () => {
  expect(waveLabel(2, 6, 7, 0)).toBe('Gelombang 2/5 · 7 musuh')
  expect(waveLabel(3, 6, 0, 3.2)).toBe('Gelombang 3 dalam 4')
  expect(waveLabel(6, 6, 1, 0)).toBe('Pertarungan bos · 1 musuh')
  expect(waveLabel(6, 6, 0, 2)).toBe('Bos datang dalam 2')
})

test('hurt angle: ahead is 0, right is +90°, behind is 180°, whichever way the view turns', () => {
  const p = { x: 0, z: 0 }
  expect(hurtAngle(0, p, { x: 0, z: -5 })).toBeCloseTo(0)
  expect(hurtAngle(0, p, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2)
  expect(Math.abs(hurtAngle(0, p, { x: 0, z: 5 }))).toBeCloseTo(Math.PI)
  // Turned to face +x (yaw −90°): something at +x is ahead.
  expect(hurtAngle(-Math.PI / 2, p, { x: 5, z: 0 })).toBeCloseTo(0)
})

test('a fight without a boss counts every wave and never says boss', () => {
  expect(waveLabel(1, 1, 6, 0, false)).toBe('Gelombang 1/1 · 6 musuh')
  expect(waveLabel(1, 1, 0, 3, false)).toBe('Gelombang 1 dalam 3')
})
