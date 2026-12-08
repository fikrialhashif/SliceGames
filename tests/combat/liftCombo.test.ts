import * as THREE from 'three'
import { expect, test } from 'vitest'
import { COMBO_WINDOW_S, LiftCombo } from '../../src/combat/liftCombo'
import { PhysicsWorld } from '../../src/physics/world'
import type { SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable } from '../../src/types'

function box(x: number, z: number, size: number, kind = 'building'): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial())
  m.position.set(x, size / 2, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic: false }
}

async function world(objs: Cuttable[]): Promise<SliceWorld> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  for (const o of objs) {
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
  }
  return { scene, physics, objects: [...objs], pieces: new PieceManager(40, 6, () => {}) }
}

/** A loose crate floating 10 m ahead at eye height, as if just let go by Alzar Lumen. */
function floating(w: SliceWorld): Cuttable {
  const c = box(0, -10, 2, 'car')
  c.mesh.position.y = 3
  c.dynamic = true
  w.scene.add(c.mesh)
  w.objects.push(c)
  w.physics.addDynamic(c.mesh)
  return c
}

const AHEAD = new THREE.Vector3(0, 0, -1)

function run(w: SliceWorld, combo: LiftCombo, t0: number, secs: number) {
  const dt = 1 / 60
  const hits = []
  for (let i = 0; i < Math.round(secs / dt); i++) {
    w.physics.step(dt)
    hits.push(...combo.update(w, t0 + i * dt))
  }
  return hits
}

test('a push only counts within the window right after letting go', async () => {
  const w = await world([])
  const c = floating(w)
  const combo = new LiftCombo()
  expect(combo.ready(0)).toBe(false)
  combo.thrown(c, 10)
  expect(combo.ready(10 + COMBO_WINDOW_S * 0.9)).toBe(true)
  expect(combo.ready(10 + COMBO_WINDOW_S + 0.05)).toBe(false)
  expect(combo.launch(w, AHEAD, 1, 11)).toBeNull()
})

test('the floating thing is launched fast along the view, once', async () => {
  const w = await world([])
  const c = floating(w)
  const combo = new LiftCombo()
  combo.thrown(c, 0)
  expect(combo.launch(w, AHEAD, 0.5, 0.3)).toBe(c)
  const v = w.physics.velocity(c.mesh)!
  expect(-v.z).toBeGreaterThan(50)
  expect(Math.abs(v.x)).toBeLessThan(2)
  expect(combo.ready(0.35)).toBe(false)
  expect(combo.launch(w, AHEAD, 0.5, 0.35)).toBeNull()
})

test('a stronger push launches it faster', async () => {
  const speed = async (s: number) => {
    const w = await world([])
    const c = floating(w)
    const combo = new LiftCombo()
    combo.thrown(c, 0)
    combo.launch(w, AHEAD, s, 0.2)
    return -w.physics.velocity(c.mesh)!.z
  }
  expect(await speed(1)).toBeGreaterThan((await speed(0.25)) + 10)
})

test('the launched thing tears loose and knocks away what it flies into', async () => {
  const wall = box(0, -40, 12)
  const aside = box(30, -40, 12)
  const w = await world([wall, aside])
  const c = floating(w)
  const combo = new LiftCombo()
  combo.thrown(c, 0)
  combo.launch(w, AHEAD, 1, 0.2)
  const hits = run(w, combo, 0.2, 1.5)
  expect(hits.map((h) => h.size)).toHaveLength(1)
  expect(wall.dynamic).toBe(true)
  expect(w.physics.velocity(wall.mesh)!.z).toBeLessThan(-5)
  expect(aside.dynamic).toBe(false)
})

test('a launch is spent after a while and the ground is never hit', async () => {
  const w = await world([box(0, -2000, 12)])
  const ground = box(0, 0, 1, 'ground')
  w.objects.push(ground)
  const c = floating(w)
  const combo = new LiftCombo()
  combo.thrown(c, 0)
  combo.launch(w, AHEAD, 1, 0.2)
  expect(run(w, combo, 0.2, 4)).toEqual([])
  expect(combo.flying).toBe(false)
  expect(ground.dynamic).toBe(false)
})
