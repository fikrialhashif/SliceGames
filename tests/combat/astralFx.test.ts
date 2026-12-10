import * as THREE from 'three'
import { expect, test } from 'vitest'
import { BIG_FALL_S, FALL_S } from '../../src/combat/astral'
import { AstralFx } from '../../src/combat/astralFx'

test('each meteor falls from the sky and reports when it sets off and when it lands, once each, at its time', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  const plan = [
    { at: new THREE.Vector3(0, 0, -40), delay: 0 },
    { at: new THREE.Vector3(20, 0, -70), delay: 1 },
  ]
  fx.launch(plan, 10)
  expect(fx.active).toBe(true)
  const s0 = fx.update(10, 0.016)
  expect(s0.landed).toEqual([])
  expect(s0.started).toHaveLength(1)
  expect(s0.started[0].at.distanceTo(plan[0].at)).toBeLessThan(1e-6)
  expect(fx.update(10.01, 0.01).started).toEqual([])
  const p0 = fx.positions()[0].clone()
  expect(p0.y).toBeGreaterThan(60)
  fx.update(10 + FALL_S * 0.5, 0.016)
  expect(fx.positions()[0].y).toBeLessThan(p0.y)
  const first = fx.update(10 + FALL_S + 0.01, 0.016).landed
  expect(first).toHaveLength(1)
  expect(first[0].at.distanceTo(plan[0].at)).toBeLessThan(1e-6)
  expect(first[0].big).toBe(false)
  expect(fx.update(10 + FALL_S + 0.02, 0.016).landed).toEqual([])
  expect(fx.update(11.001, 0.016).started).toHaveLength(1)
  const second = fx.update(11 + FALL_S + 0.01, 0.016).landed
  expect(second).toHaveLength(1)
  expect(fx.positions()).toHaveLength(0)
})

test('the giant finale falls slower and says it is the big one', () => {
  const fx = new AstralFx(new THREE.Scene())
  fx.launch([{ at: new THREE.Vector3(0, 0, -50), delay: 0, big: true }], 0)
  expect(fx.update(0, 0.016).started[0].big).toBe(true)
  expect(fx.update(FALL_S + 0.05, 0.016).landed).toEqual([])
  const l = fx.update(BIG_FALL_S + 0.01, 0.016).landed
  expect(l).toHaveLength(1)
  expect(l[0].big).toBe(true)
})

test('meteors come in from beyond their landing spot, low enough to be seen from the eye', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  const eye = new THREE.Vector3(5, 1.7, 3)
  const at = new THREE.Vector3(5, 0, -37)
  fx.launch([{ at, delay: 0 }], 0, eye)
  fx.update(0, 0.016)
  const p = fx.positions()[0]
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - eye.x, v.z - eye.z)
  expect(flat(p)).toBeGreaterThan(flat(at) + 40)
  const elevation = Math.atan2(p.y - eye.y, flat(p))
  expect(elevation).toBeLessThan((35 * Math.PI) / 180)
})

test('a meteor given a start point leaves from exactly there (its sky rune)', () => {
  const fx = new AstralFx(new THREE.Scene())
  const from = new THREE.Vector3(-30, 75, -180)
  fx.launch([{ at: new THREE.Vector3(-10, 0, -50), delay: 0 }], 0, new THREE.Vector3(), [from])
  fx.update(0, 0.016)
  expect(fx.positions()[0].distanceTo(from)).toBeLessThan(1e-6)
})

test('meshes are pooled: casting again and again adds nothing to the scene', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  const count = () => {
    let n = 0
    scene.traverse(() => n++)
    return n
  }
  const before = count()
  const plan = Array.from({ length: 13 }, (_, i) => ({ at: new THREE.Vector3(i, 0, -40), delay: i * 0.1, big: i === 12 }))
  for (let round = 0; round < 3; round++) {
    const t0 = round * 20
    fx.summon(new THREE.Vector3(0, 1.4, -0.5), new THREE.Vector3(0, 96, -150), t0)
    fx.launch(plan, t0)
    for (let t = t0; t < t0 + 15; t += 0.05) for (const l of fx.update(t, 0.05).landed) fx.impact(l.at, l.big, t)
  }
  expect(count()).toBe(before)
  expect(fx.active).toBe(false)
})

test('impacts stay active a while (fire, smoke, craters cooling), then settle', () => {
  const fx = new AstralFx(new THREE.Scene())
  fx.impact(new THREE.Vector3(0, 0, -40), true, 0)
  fx.update(0, 0.016)
  expect(fx.active).toBe(true)
  fx.update(1, 0.016)
  expect(fx.active).toBe(true)
  for (let t = 1; t < 30; t += 0.1) fx.update(t, 0.1)
  expect(fx.active).toBe(false)
})

test('no lights are added to the scene: the glow on the city is a bounded flare value, highest at an impact', () => {
  const scene = new THREE.Scene()
  const fx = new AstralFx(scene)
  let lights = 0
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) lights++
  })
  expect(lights).toBe(0)
  fx.update(0, 0.016)
  expect(fx.flare).toBe(0)
  fx.launch([{ at: new THREE.Vector3(0, 0, -40), delay: 0 }], 0)
  fx.update(0.8, 0.016)
  const falling = fx.flare
  expect(falling).toBeGreaterThan(0)
  fx.impact(new THREE.Vector3(0, 0, -40), true, 1)
  fx.update(1, 0.016)
  expect(fx.flare).toBeGreaterThan(falling)
  expect(fx.flare).toBeLessThanOrEqual(1)
  for (let t = 1; t < 6; t += 0.1) fx.update(t, 0.1)
  expect(fx.flare).toBe(0)
})
