import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CORE_RADIUS } from '../../src/combat/blackhole'
import { BLAST_S, BlackholeFx, IMPLODE_S, screenLens } from '../../src/combat/blackholeFx'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

function run(fx: BlackholeFx, secs: number, c = cam()) {
  for (let i = 0; i < Math.round(secs * 60); i++) fx.update(1 / 60, c)
}

test('opens at the spot and grows to full size', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  const at = new THREE.Vector3(2, 9, -26)
  fx.open(at)
  expect(fx.group.visible).toBe(true)
  expect(fx.group.position.distanceTo(at)).toBeLessThan(1e-6)
  run(fx, 0.05)
  expect(fx.coreSize()).toBeLessThan(CORE_RADIUS * 0.5)
  run(fx, 1.5)
  expect(fx.coreSize()).toBeCloseTo(CORE_RADIUS, 1)
  expect(fx.state).toBe('live')
})

test('a violet light glows while it is open and goes dark once it is over', () => {
  const scene = new THREE.Scene()
  const fx = new BlackholeFx(scene)
  expect(scene.children).toContain(fx.light)
  expect(fx.light.intensity).toBe(0)
  fx.open(new THREE.Vector3(0, 9, -26))
  run(fx, 1)
  expect(fx.light.intensity).toBeGreaterThan(0)
  expect(fx.light.color.b).toBeGreaterThan(fx.light.color.g)
  fx.close()
  run(fx, IMPLODE_S + BLAST_S + 0.1)
  expect(fx.light.intensity).toBe(0)
  // Stays in the scene (removing a light would recompile every material).
  expect(scene.children).toContain(fx.light)
})

test('closing implodes, then blasts, then everything is hidden', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  fx.open(new THREE.Vector3(0, 9, -26))
  run(fx, 1)
  fx.close()
  expect(fx.state).toBe('implode')
  run(fx, IMPLODE_S * 0.9)
  expect(fx.coreSize()).toBeLessThan(CORE_RADIUS * 0.5)
  run(fx, IMPLODE_S * 0.2)
  expect(fx.state).toBe('blast')
  expect(fx.blast.visible).toBe(true)
  run(fx, BLAST_S + 0.05)
  expect(fx.state).toBe('off')
  expect(fx.group.visible).toBe(false)
  expect(fx.blast.visible).toBe(false)
})

test('the core is pitch black', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  expect((fx.core.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0x000000)
})

test('the charging seed shows where the hole will open, growing toward the hole size', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  const palm = new THREE.Vector3(0.1, 12, -26)
  fx.setCharge(palm, 0.2)
  run(fx, 0.02)
  expect(fx.seed.visible).toBe(true)
  expect(fx.seed.position.distanceTo(palm)).toBeLessThan(1e-6)
  const small = fx.seed.scale.x
  fx.setCharge(palm, 0.9)
  run(fx, 0.02)
  expect(fx.seed.scale.x).toBeGreaterThan(small)
  // Seen from far away: big enough to read, still smaller than the opened core.
  expect(small).toBeGreaterThan(CORE_RADIUS * 0.1)
  expect(fx.seed.scale.x).toBeLessThan(CORE_RADIUS)
  fx.setCharge(null, 0)
  run(fx, 0.02)
  expect(fx.seed.visible).toBe(false)
})

test('warm-up shows every part so their shaders compile up front', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  fx.warmUp(true)
  expect(fx.group.visible && fx.seed.visible && fx.blast.visible).toBe(true)
  fx.warmUp(false)
  expect(fx.group.visible || fx.seed.visible || fx.blast.visible).toBe(false)
})

test('screen lens: where the hole is on screen and how big its core looks', () => {
  const c = cam()
  const ahead = screenLens(c, new THREE.Vector3(0, 1.7, -26), CORE_RADIUS)!
  expect(ahead.center.x).toBeCloseTo(0.5)
  expect(ahead.center.y).toBeCloseTo(0.5)
  const near = screenLens(c, new THREE.Vector3(0, 1.7, -10), CORE_RADIUS)!
  expect(near.radius).toBeGreaterThan(ahead.radius)
  expect(ahead.radius).toBeGreaterThan(0)
  expect(screenLens(c, new THREE.Vector3(0, 1.7, 20), CORE_RADIUS)).toBeNull()
})

test('the hole has crackling arcs and a swirl of rocks while it is open', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  fx.open(new THREE.Vector3(0, 9, -26))
  run(fx, 1)
  expect(fx.arcs.visible).toBe(true)
  expect(fx.rocks.count).toBeGreaterThan(20)
})

test('a heavier hole (offerings) swells a little and blasts wider; a new one starts light', () => {
  const fx = new BlackholeFx(new THREE.Scene())
  fx.open(new THREE.Vector3(0, 9, -26))
  run(fx, 1.5)
  fx.setWeight(2)
  run(fx, 1)
  expect(fx.group.scale.x).toBeGreaterThan(1.15)
  expect(fx.coreSize()).toBeGreaterThan(CORE_RADIUS * 1.15)
  fx.close()
  run(fx, IMPLODE_S + 0.05)
  expect(fx.blast.scale.x).toBeCloseTo(2)
  run(fx, BLAST_S + 0.2)
  fx.open(new THREE.Vector3(0, 9, -26))
  run(fx, 1.5)
  expect(fx.group.scale.x).toBeCloseTo(1)
  expect(fx.blast.scale.x).toBeCloseTo(1)
})
