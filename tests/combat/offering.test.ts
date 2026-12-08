import * as THREE from 'three'
import { expect, test } from 'vitest'
import { BlackholeField, markOffering, MAX_BLAST_BOOST, OFFERING_S } from '../../src/combat/blackhole'
import { PhysicsWorld } from '../../src/physics/world'
import type { SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable } from '../../src/types'

const CENTER = new THREE.Vector3(0, 10, -26)

function box(x: number, y: number, z: number, size: number, kind = 'building', dynamic = false): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial())
  m.position.set(x, y, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic }
}

async function world(objs: Cuttable[]): Promise<SliceWorld> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  for (const o of objs) {
    scene.add(o.mesh)
    if (o.dynamic) physics.addDynamic(o.mesh)
    else physics.addStatic(o.mesh)
  }
  return { scene, physics, objects: [...objs], pieces: new PieceManager(40, 6, () => {}) }
}

/** Run the field until `secs`; the swallow events' offering flags. */
function step(w: SliceWorld, f: BlackholeField, secs: number, t0 = 0): boolean[] {
  const out: boolean[] = []
  const dt = 1 / 60
  for (let i = 0; i < Math.round(secs / dt); i++) {
    for (const s of f.update(dt, t0 + i * dt).swallowed) out.push(s.offering)
    w.physics.step(dt)
  }
  return out
}

/** A loose crate 2 m from the core: swallowed within a second. */
const crate = () => box(2, 10, -26, 1, 'car', true)

test('a thing thrown into Vacío Eterno is an offering: the blast grows by a quarter', async () => {
  const c = crate()
  const w = await world([c])
  const f = new BlackholeField(w)
  f.spawn(CENTER, 0)
  markOffering(c.mesh, 0)
  expect(step(w, f, 1)).toEqual([true])
  expect(f.offerings).toBe(1)
  expect(f.blastBoost).toBeCloseTo(1.25)
})

test('debris that just drifts in, or was thrown too long ago, is no offering', async () => {
  const a = crate()
  const b = box(-2, 10, -26, 1, 'prop', true)
  const w = await world([a, b])
  const f = new BlackholeField(w)
  markOffering(b.mesh, -OFFERING_S - 1)
  f.spawn(CENTER, 0)
  expect(step(w, f, 1)).toEqual([false, false])
  expect(f.blastBoost).toBe(1)
})

test('offerings add up to at most twice the blast, and a new hole starts light', async () => {
  const crates = Array.from({ length: 6 }, (_, i) => box(Math.cos(i) * 2, 10 + Math.sin(i), -26, 0.8, 'prop', true))
  const w = await world(crates)
  const f = new BlackholeField(w)
  f.spawn(CENTER, 0)
  for (const c of crates) markOffering(c.mesh, 0)
  step(w, f, 1.5)
  expect(f.offerings).toBe(6)
  expect(f.blastBoost).toBe(MAX_BLAST_BOOST)
  expect(MAX_BLAST_BOOST).toBe(2)
  f.collapse(2)
  f.spawn(CENTER, 3)
  expect(f.offerings).toBe(0)
  expect(f.blastBoost).toBe(1)
})

test('a heavier hole blows harder and tears loose standing things around it', async () => {
  const run = async (offer: boolean) => {
    const c = crate()
    // Standing 18 m from the centre: not yet reached by the pull when the hole collapses.
    const house = box(18, 4, -26, 6)
    const w = await world([c, house])
    const f = new BlackholeField(w)
    f.spawn(CENTER, 0)
    if (offer) markOffering(c.mesh, 0)
    step(w, f, 0.9)
    const blast = f.collapse(1)
    w.physics.step(1 / 60)
    return { blast, house, v: w.physics.velocity(house.mesh) }
  }
  const plain = await run(false)
  expect(plain.blast.torn).toEqual([])
  expect(plain.house.dynamic).toBe(false)
  const heavy = await run(true)
  expect(heavy.blast.torn).toHaveLength(1)
  expect(heavy.house.dynamic).toBe(true)
  expect(heavy.v!.x).toBeGreaterThan(3)
})

test('even the heaviest blast tears loose at most 30 things, nearest first', async () => {
  const houses = Array.from({ length: 60 }, (_, i) => box(Math.cos(i) * (6 + i * 0.6), 2, -26 + Math.sin(i) * (6 + i * 0.6), 3))
  const w = await world(houses)
  const f = new BlackholeField(w)
  f.spawn(CENTER, 0)
  f.offerings = 4
  const blast = f.collapse(0.1)
  expect(blast.torn).toHaveLength(30)
  expect(houses.slice(0, 30).every((h) => h.dynamic)).toBe(true)
  expect(houses.slice(40).some((h) => h.dynamic)).toBe(false)
})
