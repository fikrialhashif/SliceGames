import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CycleSky, type SkyLook } from '../../src/world/cycleSky'
import { dayLook, START_PHASE } from '../../src/world/dayCycle'
import { SkyDome, sunDirection } from '../../src/world/sky'

const dirs = [new THREE.Vector3(1, 0.02, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.5, 0.3, 0.6), new THREE.Vector3(0.3, -0.2, -0.9)].map((d) => d.normalize())
const look = (phase: number, extra: Partial<SkyLook> = {}): SkyLook => {
  const l = dayLook(phase)
  return { sun: sunDirection(l.elevation, l.azimuth), daylight: l.daylight, golden: l.golden, cloud: 0, flash: 0, ...extra }
}
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
const sat = (c: THREE.Color) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)

test('at the Kota Senja start it looks exactly like the old golden-hour sky', () => {
  const l = look(START_PHASE.senja)
  const old = new SkyDome(l.sun)
  const sky = new CycleSky('senja')
  for (const d of dirs) {
    const a = sky.colorAt(d, l)
    const b = old.colorAt(d)
    expect(a.r).toBeCloseTo(b.r, 4)
    expect(a.g).toBeCloseTo(b.g, 4)
    expect(a.b).toBeCloseTo(b.b, 4)
  }
})

test('night is dark, cloud greys it, lightning lights it up', () => {
  const sky = new CycleSky('senja')
  const up = new THREE.Vector3(0.2, 0.5, 0.1).normalize()
  const day = sky.colorAt(up, look(0.5))
  const night = sky.colorAt(up, look(0))
  expect(lum(night)).toBeLessThan(lum(day) * 0.2)
  const grey = sky.colorAt(up, look(0.5, { cloud: 1 }))
  expect(sat(grey)).toBeLessThan(sat(day) * 0.3)
  const flash = sky.colorAt(up, look(0, { flash: 1 }))
  expect(lum(flash)).toBeGreaterThan(lum(night) * 5)
})

test('setLook recolours the dome and the haze follows', () => {
  const sky = new CycleSky('neon')
  sky.setLook(look(0.5))
  const dayHaze = sky.hazeColor().clone()
  sky.setLook(look(0))
  expect(lum(sky.hazeColor())).toBeLessThan(lum(dayHaze))
  const col = sky.mesh.geometry.getAttribute('color')
  expect(col.count).toBeGreaterThan(100)
})
