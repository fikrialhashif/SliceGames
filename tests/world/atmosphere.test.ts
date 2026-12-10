import * as THREE from 'three'
import { expect, test } from 'vitest'
import { QUALITY } from '../../src/settings'
import { buildEnvironment } from '../../src/world/environment'
import { CLOUD_MAT } from '../../src/world/sky'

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

test('Kota Pelabuhan: morning light, the sea, ships and working cranes among the movers', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('pelabuhan', scene, QUALITY.high, undefined, { weather: 'clear' })
  run(env, 0.5)
  expect(env.atmosphere.look.golden).toBeLessThan(0.05)
  expect(env.atmosphere.look.daylight).toBe(1)
  expect(scene.children.some((c) => c.userData.kind === 'sea')).toBe(true)
  const kinds = env.movers.map((m) => m.mesh.userData.kind)
  expect(kinds.filter((k) => k === 'ship').length).toBeGreaterThanOrEqual(3)
  expect(kinds.filter((k) => k === 'container')).toHaveLength(3)
  const ship = env.movers.find((m) => m.mesh.userData.kind === 'ship')!
  const x = ship.mesh.position.x
  run(env, 2)
  expect(ship.mesh.position.x).not.toBe(x)
})

test('when a crane falls, its load is handed over to fall freely', () => {
  const released: unknown[] = []
  const env = buildEnvironment('pelabuhan', new THREE.Scene(), QUALITY.high, undefined, { weather: 'clear', onRelease: (o) => released.push(o) })
  const crane = env.objects.find((o) => o.mesh.userData.kind === 'crane')!
  crane.dynamic = true
  run(env, 0.5)
  expect(released).toHaveLength(1)
})

test('harbor morning clouds are a cool white, the dusk clouds stay warm', () => {
  const harbor = buildEnvironment('pelabuhan', new THREE.Scene(), QUALITY.high, undefined, { weather: 'clear' })
  run(harbor, 0.5)
  const cool = CLOUD_MAT.emissive.clone()
  expect(cool.b).toBeGreaterThanOrEqual(cool.r)
  const senja = buildEnvironment('senja', new THREE.Scene(), QUALITY.high, undefined, { weather: 'clear' })
  run(senja, 0.5)
  expect(CLOUD_MAT.emissive.r).toBeGreaterThan(CLOUD_MAT.emissive.b)
})

test('Lluvia Astral darkens the sky: dimmer sun and sky light, a darker horizon, and it all comes back', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: 'clear', timeFlows: false })
  run(env, 0.5)
  const sun0 = env.sun.intensity
  const fog0 = (scene.fog as THREE.Fog).color.clone()
  env.atmosphere.dread = 1
  run(env, 0.5)
  expect(env.sun.intensity).toBeLessThan(sun0 * 0.5)
  const fog1 = (scene.fog as THREE.Fog).color
  expect(fog1.r + fog1.g + fog1.b).toBeLessThan((fog0.r + fog0.g + fog0.b) * 0.6)
  env.atmosphere.dread = 0
  run(env, 0.5)
  expect(env.sun.intensity).toBeCloseTo(sun0)
  expect((scene.fog as THREE.Fog).color.getHex()).toBe(fog0.getHex())
})

test('a flare (meteor light) brightens and tints the sky light, then it is gone', () => {
  const scene = new THREE.Scene()
  const env = buildEnvironment('senja', scene, QUALITY.high, undefined, { weather: 'clear', timeFlows: false })
  run(env, 0.5)
  const hemi = scene.getObjectsByProperty('type', 'HemisphereLight')[0] as THREE.HemisphereLight
  const i0 = hemi.intensity
  env.atmosphere.flare = 1
  env.atmosphere.flareColor.setRGB(1, 0.3, 0)
  run(env, 0.5)
  expect(hemi.intensity).toBeGreaterThan(i0 + 0.3)
  expect(hemi.intensity).toBeLessThan(i0 + 2)
  env.atmosphere.flare = 0
  run(env, 0.5)
  expect(hemi.intensity).toBeCloseTo(i0)
})
