import * as THREE from 'three'
import { expect, test } from 'vitest'
import { QUALITY } from '../../src/settings'
import { buildEnvironment } from '../../src/world/environment'

const cam = () => {
  const c = new THREE.PerspectiveCamera()
  c.position.set(0, 1.7, 0)
  c.lookAt(0, 1.7, -10)
  c.updateMatrixWorld()
  return c
}
const run = (env: ReturnType<typeof buildEnvironment>, seconds: number, c = cam()) => {
  for (let s = 0; s < seconds; s += 0.5) env.update(0.5, c, c.position)
}

test('the senja start keeps its golden look: warm sun, haze fog', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: 'clear' })
  run(env, 0.5)
  expect(env.sun.intensity).toBeGreaterThan(2.3)
  expect(env.sun.color.r).toBeGreaterThan(env.sun.color.b)
  expect((scene.fog as THREE.Fog).far).toBeCloseTo(230, 0)
})

test('as time runs, night falls on Kota Senja: the sun dims and turns cool, the light moves', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: 'clear' })
  run(env, 0.5)
  const dir0 = env.sunDir.clone()
  run(env, 150)
  expect(env.atmosphere.look.night).toBe(1)
  expect(env.sun.intensity).toBeLessThan(0.8)
  expect(env.sun.color.b).toBeGreaterThan(env.sun.color.r)
  expect(env.sunDir.angleTo(dir0)).toBeGreaterThan(0.1)
  expect(env.sunDir.y).toBeGreaterThan(0.2)
})

test('time can be stopped', () => {
  const env = buildEnvironment('neon', new THREE.Scene(), QUALITY.high, undefined, { weather: 'clear', timeFlows: false })
  const p = env.atmosphere.look.phase
  run(env, 60)
  expect(env.atmosphere.look.phase).toBe(p)
})

test('rain and snow fall, fog closes in, clouds dim the sun', () => {
  const clear = buildEnvironment('senja', new THREE.Scene(), QUALITY.high, undefined, { weather: 'clear', timeFlows: false })
  run(clear, 0.5)
  for (const w of ['rain', 'snow', 'fog'] as const) {
    const scene = new THREE.Scene()
    const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: w, timeFlows: false })
    run(env, 0.5)
    expect(env.sun.intensity).toBeLessThan(clear.sun.intensity)
    expect((scene.fog as THREE.Fog).far).toBeLessThan(230)
    const falling = scene.children.some((c) => (c instanceof THREE.LineSegments || c instanceof THREE.Points) && c.visible && c.renderOrder === 5)
    expect(falling).toBe(w !== 'fog')
  }
})

test('a storm throws lightning at a building it is given, and thunders', () => {
  const struck: THREE.Vector3[] = []
  const thunder: number[] = []
  const target = new THREE.Vector3(5, 40, -60)
  const env = buildEnvironment('neon', new THREE.Scene(), QUALITY.high, undefined, {
    weather: 'storm',
    timeFlows: false,
    hooks: { pickStrike: () => target, onStrike: (at) => struck.push(at), onThunder: (delay) => thunder.push(delay) },
  })
  run(env, 90)
  expect(struck.length).toBeGreaterThan(1)
  expect(struck[0].equals(target)).toBe(true)
  expect(thunder.length).toBeGreaterThanOrEqual(struck.length)
})

test('switching weather on the menu preview swaps the rain for snow', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: 'rain' })
  run(env, 0.5)
  env.atmosphere.setWeather('snow')
  run(env, 0.5)
  const falling = scene.children.filter((c) => c.renderOrder === 5 && c.visible)
  expect(falling).toHaveLength(1)
  expect(falling[0]).toBeInstanceOf(THREE.Points)
})
