import * as THREE from 'three'
import { expect, test } from 'vitest'
import { isWeatherId, LightningClock, pickStrike, WEATHER_LOOK, WEATHERS } from '../../src/world/weather'

test('five weathers, clear first, each with a name and a look', () => {
  expect(WEATHERS.map((w) => w.id)).toEqual(['clear', 'rain', 'storm', 'fog', 'snow'])
  for (const w of WEATHERS) {
    expect(w.name.length).toBeGreaterThan(2)
    expect(WEATHER_LOOK[w.id]).toBeDefined()
  }
  expect(isWeatherId('storm')).toBe(true)
  expect(isWeatherId('hail')).toBe(false)
})

test('looks: clear is clear; rain and storm fall as rain, snow as snow; only the storm has lightning; fog closes in', () => {
  expect(WEATHER_LOOK.clear).toMatchObject({ cloud: 0, rain: 0, snow: 0, lightning: false, fogScale: 1 })
  expect(WEATHER_LOOK.rain.rain).toBeGreaterThan(0)
  expect(WEATHER_LOOK.storm.rain).toBeGreaterThan(WEATHER_LOOK.rain.rain)
  expect(WEATHER_LOOK.snow.snow).toBeGreaterThan(0)
  expect(WEATHERS.filter((w) => WEATHER_LOOK[w.id].lightning).map((w) => w.id)).toEqual(['storm'])
  expect(WEATHER_LOOK.fog.fogScale).toBeLessThan(0.5)
})

test('lightning comes every few seconds, sometimes striking the city', () => {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const clock = new LightningClock(rand)
  const times: number[] = []
  let strikes = 0
  for (let i = 0; i < 120 * 30; i++) {
    const e = clock.update(1 / 30)
    if (e) {
      times.push(i / 30)
      if (e.strike) strikes++
    }
  }
  expect(times[0]).toBeGreaterThan(2)
  for (let i = 1; i < times.length; i++) {
    expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(5 - 1e-6)
    expect(times[i] - times[i - 1]).toBeLessThanOrEqual(13)
  }
  expect(times.length).toBeGreaterThan(8)
  expect(strikes).toBeGreaterThan(0)
  expect(strikes).toBeLessThan(times.length)
})

test('a strike picks a standing building ahead, in reach; nothing else', () => {
  const thing = (kind: string, x: number, z: number, extra: object = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(8, 30, 8))
    mesh.position.set(x, 15, z)
    mesh.userData.kind = kind
    new THREE.Scene().add(mesh)
    return { mesh, cuttable: true, dynamic: false, ...extra }
  }
  const eye = new THREE.Vector3(0, 1.7, 0)
  const fwd = new THREE.Vector3(0, 0, -1)
  const ahead = thing('building', 5, -60)
  const objects = [
    thing('building', 0, 60), // behind
    thing('building', 0, -8), // too close
    thing('building', 0, -400), // too far
    thing('tree', 0, -50),
    thing('building', -3, -70, { dynamic: true }), // already falling
    ahead,
  ]
  expect(pickStrike(objects, eye, fwd, () => 0.3)).toBe(ahead)
  expect(pickStrike(objects.slice(0, 5), eye, fwd, () => 0.3)).toBe(null)
})
