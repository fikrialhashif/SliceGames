import * as THREE from 'three'
import { expect, test } from 'vitest'
import {
  BlackholeField,
  CORE_RADIUS,
  HOLE_DISTANCE,
  HOLE_MAX_Y,
  HOLE_MIN_Y,
  PULL_RADIUS,
  holeSpot,
  pullAccel,
  uprootDelay,
} from '../../src/combat/blackhole'
import { PhysicsWorld } from '../../src/physics/world'
import type { SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable } from '../../src/types'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

test('the hole opens ahead where the palm points, kept off the ground and not too high', () => {
  const ahead = holeSpot(cam(), { x: 0, y: 0 })
  expect(ahead.z).toBeLessThan(-HOLE_DISTANCE * 0.9)
  expect(ahead.y).toBe(HOLE_MIN_Y)
  const right = holeSpot(cam(), { x: 0.6, y: 0 })
  expect(right.x).toBeGreaterThan(5)
  expect(holeSpot(cam(), { x: 0, y: 1 }).y).toBeLessThanOrEqual(HOLE_MAX_Y)
  expect(holeSpot(cam(), { x: 0, y: -1 }).y).toBe(HOLE_MIN_Y)
})

test('pull points at the hole, grows closer in, is capped, and swirls around it', () => {
  const far = pullAccel(new THREE.Vector3(30, 0, 0))
  const near = pullAccel(new THREE.Vector3(6, 0, 0))
  const touching = pullAccel(new THREE.Vector3(0.01, 0, 0))
  expect(far.x).toBeGreaterThan(0)
  expect(near.length()).toBeGreaterThan(far.length())
  expect(Number.isFinite(touching.length())).toBe(true)
  expect(touching.length()).toBeLessThan(500)
  // Far out it still beats gravity, so things lift off.
  expect(far.length()).toBeGreaterThan(9.81)
  expect(Math.abs(near.z)).toBeGreaterThan(0.1 * near.length())
  expect(far.clone().normalize().x).toBeGreaterThan(0.8)
})

test('closer things are torn loose first; nothing beyond the pull radius', () => {
  expect(uprootDelay(5)).toBeLessThan(uprootDelay(25))
  expect(uprootDelay(PULL_RADIUS + 1)).toBe(Infinity)
  expect(uprootDelay(0)).toBeGreaterThanOrEqual(0)
})

function box(x: number, y: number, z: number, size: number, kind = 'building'): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial())
  m.position.set(x, y, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic: false }
}

async function world(objs: Cuttable[]): Promise<{ w: SliceWorld; faded: THREE.Mesh[] }> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  const faded: THREE.Mesh[] = []
  for (const o of objs) {
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
  }
  return { w: { scene, physics, objects: [...objs], pieces: new PieceManager(40, 6, (m) => faded.push(m)) }, faded }
}

function step(w: SliceWorld, f: BlackholeField, secs: number, t0 = 0) {
  const swallowed: string[] = []
  const dt = 1 / 60
  for (let i = 0; i < Math.round(secs / dt); i++) {
    for (const s of f.update(dt, t0 + i * dt).swallowed) swallowed.push(s.kind)
    w.physics.step(dt)
  }
  return swallowed
}

test('a building near the hole is torn loose and dragged toward it', async () => {
  const b = box(14, 4, -26, 8)
  const { w } = await world([b])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  step(w, f, uprootDelay(14) + 0.1)
  expect(w.objects[0].dynamic).toBe(true)
  const d0 = b.mesh.position.distanceTo(f.center)
  step(w, f, 0.8, 2)
  expect(b.mesh.position.distanceTo(f.center)).toBeLessThan(d0)
})

test('things that reach the core are swallowed: gone from the world and the scene', async () => {
  const crate = box(4, 9, -26, 1, 'prop')
  const { w } = await world([crate])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  const swallowed = step(w, f, 4)
  expect(swallowed).toEqual(['prop'])
  expect(w.objects).toHaveLength(0)
  expect(crate.mesh.parent).toBeNull()
})

test('things beyond the pull radius are left alone', async () => {
  const far = box(PULL_RADIUS + 10, 4, -26, 4)
  const { w } = await world([far])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  step(w, f, 3)
  expect(w.objects[0].dynamic).toBe(false)
})

test('a car is taken off the road when it is torn loose', async () => {
  const car = box(6, 0.8, -26, 2, 'car')
  car.mesh.userData.moving = true
  const { w } = await world([car])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  step(w, f, uprootDelay(10) + 0.1)
  expect(car.mesh.userData.moving).toBe(false)
})

test('collapse throws what is still caught outward and hands it to the piece manager', async () => {
  const b = box(20, 4, -26, 6)
  const { w, faded } = await world([b])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  step(w, f, uprootDelay(20) + 0.3)
  expect(f.caught()).toBe(1)
  const blast = f.collapse(3)
  expect(blast.flung).toBe(1)
  expect(blast.torn).toEqual([])
  expect(f.active).toBe(false)
  w.physics.step(1 / 60)
  const v = w.physics.velocity(b.mesh)!
  expect(v.x).toBeGreaterThan(5)
  // Pieces fade out later like cut halves.
  w.pieces.update(3 + 7)
  expect(faded).toContain(b.mesh)
})

test('the core radius is smaller than the pull radius', () => {
  expect(CORE_RADIUS).toBeLessThan(PULL_RADIUS / 5)
})

test('tearing something loose is reported (for its sound and dust)', async () => {
  const b = box(10, 4, -26, 6)
  const { w } = await world([b])
  const f = new BlackholeField(w)
  f.spawn(new THREE.Vector3(0, 10, -26), 0)
  const torn: number[] = []
  for (let i = 0; i < 120; i++) for (const u of f.update(1 / 60, i / 60).uprooted) torn.push(u.size)
  expect(torn).toHaveLength(1)
  expect(torn[0]).toBeGreaterThan(5)
})
