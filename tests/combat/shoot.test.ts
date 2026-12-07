import * as THREE from 'three'
import { expect, test } from 'vitest'
import { applyHit, findHit, HITS_TO_BREAK } from '../../src/combat/shoot'
import { PhysicsWorld } from '../../src/physics/world'
import type { SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable } from '../../src/types'

function obj(kind: string, x: number, z: number, w = 6, h = 20, extra: Partial<Cuttable> = {}): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: 0x8899aa }))
  m.position.set(x, 0, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: kind !== 'ground', dynamic: false, ...extra }
}

async function setup(objs: Cuttable[]): Promise<SliceWorld> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  for (const o of objs) {
    scene.add(o.mesh)
    if (o.cuttable) physics.addStatic(o.mesh)
  }
  return { scene, physics, objects: [...objs], pieces: new PieceManager(40, 6, () => {}) }
}

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

const FWD = new THREE.Vector3(0, 0, -1)

test('the aim ray finds the first object in line, with the point and direction', async () => {
  const near = obj('building', 0, -20)
  const far = obj('building', 0, -40)
  const hit = findHit(cam(), { x: 0, y: 0 }, [far, near], 150)!
  expect(hit.target).toBe(near)
  expect(hit.point.z).toBeCloseTo(-17, 3)
  expect(hit.dir.dot(FWD)).toBeCloseTo(1, 4)
  expect(hit.normal.z).toBeCloseTo(1, 4) // the wall faces the shooter
  expect(findHit(cam(), { x: 0, y: 0 }, [obj('building', 30, 30)], 150)).toBeNull()
})

test('ground and fading pieces are hit for effect only', () => {
  const ground = obj('ground', 0, -20)
  const hit = findHit(cam(), { x: 0, y: 0 }, [ground], 150)!
  expect(hit.target).toBe(ground)
})

test('a shot carves a crater into a building and counts the hit', async () => {
  const b = obj('building', 0, -20)
  const w = await setup([b])
  const hit = findHit(cam(), { x: 0, y: 0 }, w.objects, 150)!
  const r = applyHit(w, hit, 0)
  expect(r.effect).toBe('hole')
  expect(w.objects).toHaveLength(1)
  const now = w.objects[0]
  expect(now).toBe(b) // same entry, new holed mesh
  expect(now.mesh.parent).toBe(w.scene)
  expect(now.mesh.userData.hits).toBe(1)
  expect(now.mesh.userData.kind).toBe('building')
  expect(Array.isArray(now.mesh.material) && now.mesh.material.length).toBe(2)
})

test('enough shots bring the building down at the last hit: the top falls', async () => {
  const w = await setup([obj('building', 0, -20)])
  let last = null
  for (let i = 0; i < HITS_TO_BREAK.building; i++) {
    const hit = findHit(cam(), { x: 0, y: 0 }, w.objects, 150)!
    last = applyHit(w, hit, i)
  }
  expect(last!.effect).toBe('break')
  expect(w.objects.length).toBe(2)
  expect(w.objects.filter((o) => o.dynamic)).toHaveLength(1)
  expect(HITS_TO_BREAK.apartment).toBeGreaterThan(HITS_TO_BREAK.building)
})

test('one shot fells a tree', async () => {
  const w = await setup([obj('tree', 0, -20, 1, 6)])
  const r = applyHit(w, findHit(cam(), { x: 0, y: 0 }, w.objects, 150)!, 0)
  expect(r.effect).toBe('break')
  expect(w.objects.some((o) => o.dynamic)).toBe(true)
})

test('cars and street props are knocked flying; a driving car leaves the traffic', async () => {
  const car = obj('car', 0, -20, 2, 1.6)
  car.mesh.userData.moving = true
  const w = await setup([car])
  const r = applyHit(w, findHit(cam(), { x: 0, y: -0.02 }, w.objects, 150)!, 0)
  expect(r.effect).toBe('knock')
  expect(car.dynamic).toBe(true)
  expect(car.mesh.userData.moving).toBe(false)
  expect(w.pieces.count()).toBe(1)
  for (let i = 0; i < 20; i++) w.physics.step(1 / 60)
  expect(car.mesh.position.z).toBeLessThan(-20.3) // shoved away from the shooter
})

test('shooting the ground only makes an impact', async () => {
  const g = obj('ground', 0, -20)
  const w = await setup([g])
  const r = applyHit(w, findHit(cam(), { x: 0, y: 0 }, w.objects, 150)!, 0)
  expect(r.effect).toBe('ground')
  expect(w.objects).toEqual([g])
})
