import * as THREE from 'three'
import { expect, test } from 'vitest'
import { BOLT_SPEED, EnergyBolts } from '../../src/combat/bolts'

const from = new THREE.Vector3(0, 1.5, 0)
const to = new THREE.Vector3(0, 1.5, -BOLT_SPEED / 2) // half a second away

test('a bolt flies from the finger to the target and reports arrival once', () => {
  const scene = new THREE.Scene()
  const bolts = new EnergyBolts(scene)
  let arrived = 0
  bolts.spawn(from, to, () => arrived++)
  expect(bolts.count).toBe(1)
  bolts.update(0.25)
  const p = bolts.positions()[0]
  expect(p.z).toBeLessThan(-BOLT_SPEED * 0.2)
  expect(p.z).toBeGreaterThan(to.z)
  expect(arrived).toBe(0)
  bolts.update(0.3)
  expect(arrived).toBe(1)
  expect(bolts.count).toBe(0)
  bolts.update(0.3)
  expect(arrived).toBe(1)
})

test('a bolt is long, glowing and points along its flight', () => {
  const scene = new THREE.Scene()
  const bolts = new EnergyBolts(scene)
  bolts.spawn(from, to, () => {})
  bolts.update(0.01)
  const m = bolts.meshes()[0]
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion)
  expect(Math.abs(axis.z)).toBeCloseTo(1, 4)
  const core = m.material as THREE.MeshBasicMaterial
  expect(Math.max(core.color.r, core.color.g, core.color.b)).toBeGreaterThan(1) // blooms
})

test('muzzle and impact flashes pop and fade quickly', () => {
  const scene = new THREE.Scene()
  const bolts = new EnergyBolts(scene)
  bolts.muzzle(from)
  bolts.spawn(from, from.clone().add(new THREE.Vector3(0, 0, -1)), () => {})
  bolts.update(0.05) // arrives: impact flash
  expect(bolts.flashes).toBe(2)
  bolts.update(0.6)
  expect(bolts.flashes).toBe(0)
})

test('pool is bounded', () => {
  const bolts = new EnergyBolts(new THREE.Scene(), 4)
  for (let i = 0; i < 10; i++) bolts.spawn(from, to, () => {})
  expect(bolts.count).toBe(4)
})

test('a flying bolt grows a long fading tail and sheds embers along its path', () => {
  const embers: THREE.Vector3[] = []
  const bolts = new EnergyBolts(new THREE.Scene(), 12, (p) => embers.push(p.clone()))
  bolts.spawn(from, to, () => {})
  bolts.update(0.005)
  const short = bolts.trailLength(0)
  for (let i = 0; i < 10; i++) bolts.update(0.02)
  expect(bolts.trailLength(0)).toBeGreaterThan(short)
  expect(bolts.trailLength(0)).toBeGreaterThan(4)
  expect(bolts.trailLength(0)).toBeLessThanOrEqual(8)
  expect(embers.length).toBeGreaterThanOrEqual(5)
  for (const e of embers) expect(Math.abs(e.x)).toBeLessThan(0.5)
})
