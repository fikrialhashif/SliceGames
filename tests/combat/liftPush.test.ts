import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Telekinesis } from '../../src/combat/lift'
import { PUSH_RANGE, shockwave, STOMP_RADIUS, stompWave } from '../../src/combat/shockwave'
import { ShockwaveFx } from '../../src/combat/shockwaveFx'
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

async function world(objs: Cuttable[]): Promise<{ w: SliceWorld; pieces: PieceManager }> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  for (const o of objs) {
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
  }
  const pieces = new PieceManager(40, 6, () => {})
  return { w: { scene, physics, objects: [...objs], pieces }, pieces }
}

const EYE = new THREE.Vector3(0, 1.7, 0)
const AHEAD = new THREE.Vector3(0, 0, -1)

function carry(w: SliceWorld, tk: Telekinesis, dir: THREE.Vector3, secs: number) {
  const dt = 1 / 60
  for (let i = 0; i < Math.round(secs / dt); i++) {
    tk.hold(EYE, dir, dt)
    w.physics.step(dt)
  }
}

test('Angkat: grabbing a standing thing tears it loose and lifts it off the ground', async () => {
  const b = box(0, -20, 3)
  const { w } = await world([b])
  const tk = new Telekinesis(w)
  const g = tk.grab(b, new THREE.Vector3(0, 1.5, -18.5), EYE)
  expect(g).toMatchObject({ torn: true })
  expect(b.dynamic).toBe(true)
  carry(w, tk, AHEAD, 1.5)
  expect(b.mesh.position.y).toBeGreaterThan(2.5)
  expect(tk.held).toBe(b)
})

test('Angkat: the held thing follows where the hand points', async () => {
  const b = box(0, -20, 2)
  const { w } = await world([b])
  const tk = new Telekinesis(w)
  tk.grab(b, new THREE.Vector3(0, 1, -19), EYE)
  carry(w, tk, AHEAD, 1)
  const right = new THREE.Vector3(0.5, 0.15, -1).normalize()
  carry(w, tk, right, 1.5)
  expect(b.mesh.position.x).toBeGreaterThan(6)
})

test('Angkat: letting go throws it on with its speed and hands it to the piece manager', async () => {
  const b = box(0, -20, 2)
  const { w, pieces } = await world([b])
  const tk = new Telekinesis(w)
  tk.grab(b, new THREE.Vector3(0, 1, -19), EYE)
  carry(w, tk, AHEAD, 1)
  // Swing to the right quickly, then let go mid-swing.
  carry(w, tk, new THREE.Vector3(0.8, 0.1, -1).normalize(), 0.15)
  const v = w.physics.velocity(b.mesh)!.x
  expect(tk.release(5)).toBe(b)
  expect(tk.held).toBeNull()
  expect(w.physics.velocity(b.mesh)!.x).toBeGreaterThan(v)
  expect(pieces.count()).toBe(1)
})

test('Angkat: the ground and things already gone cannot be held', async () => {
  const ground = box(0, 0, 50, 'ground')
  const b = box(0, -20, 2)
  const { w } = await world([ground, b])
  const tk = new Telekinesis(w)
  expect(tk.grab(ground, new THREE.Vector3(), EYE)).toBeNull()
  tk.grab(b, new THREE.Vector3(0, 1, -19), EYE)
  w.objects.splice(w.objects.indexOf(b), 1)
  carry(w, tk, AHEAD, 0.1)
  expect(tk.held).toBeNull()
})

test('Hentak: things ahead are torn loose and shoved away, nearer ones harder', async () => {
  const near = box(0, -8, 2, 'prop')
  const far = box(1, -30, 2, 'prop')
  const { w } = await world([near, far])
  const hit = shockwave(w, EYE, AHEAD, 1, 0)
  expect(hit.map((h) => h.torn)).toEqual([true, true])
  w.physics.step(1 / 60)
  const vn = w.physics.velocity(near.mesh)!
  const vf = w.physics.velocity(far.mesh)!
  expect(vn.z).toBeLessThan(-1)
  expect(vf.z).toBeLessThan(-1)
  expect(-vn.z).toBeGreaterThan(-vf.z)
})

test('Hentak: things behind, beside, beyond range, or the ground are left alone', async () => {
  const behind = box(0, 10, 2, 'prop')
  const beside = box(25, -5, 2, 'prop')
  const beyond = box(0, -(PUSH_RANGE + 10), 2, 'prop')
  const ground = box(0, -10, 2, 'ground')
  const { w } = await world([behind, beside, beyond, ground])
  expect(shockwave(w, EYE, AHEAD, 1, 0)).toHaveLength(0)
  expect([behind, beside, beyond, ground].every((o) => !o.dynamic)).toBe(true)
})

test('Hentak: a huge tower only falls when the push is close and strong', async () => {
  const tower = box(0, -35, 40)
  const { w } = await world([tower])
  expect(shockwave(w, EYE, AHEAD, 0.3, 0)).toHaveLength(0)
  expect(tower.dynamic).toBe(false)
})

test('Hentak shockwave ring grows, fades and hides', () => {
  const fx = new ShockwaveFx(new THREE.Scene())
  fx.spawn(EYE, AHEAD, 1)
  expect(fx.ring.visible).toBe(true)
  fx.update(0.1)
  const r1 = fx.ring.scale.x
  const o1 = (fx.ring.material as THREE.MeshBasicMaterial).opacity
  fx.update(0.2)
  expect(fx.ring.scale.x).toBeGreaterThan(r1)
  expect((fx.ring.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(o1)
  fx.update(2)
  expect(fx.ring.visible).toBe(false)
})

test('Hentakan (landing slam): light things all around are thrown out and up; buildings, far things and the ground stay', async () => {
  const front = box(0, -4, 2, 'car')
  const back = box(-3, 3, 1.5, 'tree')
  const far = box(0, STOMP_RADIUS + 6, 2, 'prop')
  const house = box(5, 0, 8, 'building')
  const ground = box(0, 2, 2, 'ground')
  const { w } = await world([front, back, far, house, ground])
  const hit = stompWave(w, new THREE.Vector3(0, 0, 0), 0)
  expect(hit.map((h) => h.kind).sort()).toEqual(['car', 'tree'])
  expect(front.dynamic && back.dynamic).toBe(true)
  expect([far, house, ground].some((o) => o.dynamic)).toBe(false)
  w.physics.step(1 / 60)
  const vf = w.physics.velocity(front.mesh)!
  const vb = w.physics.velocity(back.mesh)!
  expect(vf.z).toBeLessThan(-1) // away from the player
  expect(vb.z).toBeGreaterThan(1)
  expect(vf.y).toBeGreaterThan(1)
})

test('Hentakan ring lies flat on the ground around the feet and widens to the slam reach', () => {
  const fx = new ShockwaveFx(new THREE.Scene())
  const feet = new THREE.Vector3(3, 0, -2)
  fx.spawnGround(feet, STOMP_RADIUS)
  fx.update(0.05)
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(fx.ring.quaternion)
  expect(Math.abs(normal.y)).toBeGreaterThan(0.99)
  expect(fx.ring.position.x).toBeCloseTo(3)
  expect(fx.ring.position.z).toBeCloseTo(-2)
  expect(fx.ring.position.y).toBeGreaterThan(0)
  expect(fx.ring.position.y).toBeLessThan(0.3)
  fx.update(0.5)
  expect(fx.ring.scale.x).toBeGreaterThan(STOMP_RADIUS * 0.8)
  expect(fx.ring.scale.x).toBeLessThan(STOMP_RADIUS * 1.2)
  fx.update(1)
  expect(fx.ring.visible).toBe(false)
  // A later forward push is a forward push again.
  fx.spawn(EYE, AHEAD, 1)
  fx.update(0.3)
  expect(fx.ring.position.z).toBeLessThan(-4)
})
