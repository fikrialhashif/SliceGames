import * as THREE from 'three'
import { expect, test } from 'vitest'
import { ASTRAL_FULL, AstralMeter, METEOR_COUNT, METEOR_RADIUS, meteorPortals, meteorStrike, planMeteors, PORTAL_COUNT, RAIN_S, TWO_PALMS_S, TwoPalms } from '../../src/combat/astral'
import { PhysicsWorld } from '../../src/physics/world'
import type { SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable } from '../../src/types'

test('the meter fills from points, caps at full, and empties when cast', () => {
  const m = new AstralMeter()
  expect(m.ready).toBe(false)
  m.add(ASTRAL_FULL * 0.4)
  expect(m.fill).toBeCloseTo(0.4)
  m.add(ASTRAL_FULL)
  expect(m.fill).toBe(1)
  expect(m.ready).toBe(true)
  expect(m.spend()).toBe(true)
  expect(m.fill).toBe(0)
  expect(m.spend()).toBe(false)
})

test('two open palms held together for a moment cast it; one hand or a break does not', () => {
  const g = new TwoPalms()
  let fired = 0
  const run = (poses: (string | null)[], secs: number, ready = true) => {
    for (let i = 0; i < Math.round(secs * 30); i++) if (g.push(poses, ready, 1 / 30)) fired++
    return g.progress
  }
  run(['open'], 2)
  expect(fired).toBe(0)
  expect(run(['open', 'open'], TWO_PALMS_S * 0.5)).toBeGreaterThan(0.3)
  run(['open', 'fist'], 0.1)
  expect(g.progress).toBe(0)
  run(['open', 'open'], TWO_PALMS_S + 0.1)
  expect(fired).toBe(1)
  // Holding on does not fire again until the hands drop.
  run(['open', 'open'], 2)
  expect(fired).toBe(1)
  run([], 0.2)
  run(['open', 'open'], TWO_PALMS_S + 0.1, false)
  expect(fired).toBe(1)
})

test('meteors land ahead of the player, spread out over the rain', () => {
  const eye = new THREE.Vector3(5, 1.7, 5)
  const plan = planMeteors(eye, new THREE.Vector3(0, 0, -1), () => 0.5)
  const rand = planMeteors(eye, new THREE.Vector3(0, 0, -1), Math.random)
  expect(plan).toHaveLength(METEOR_COUNT)
  for (const m of rand) {
    expect(m.at.z).toBeLessThan(eye.z - 20)
    expect(Math.abs(m.at.x - eye.x)).toBeLessThan(45)
    expect(m.at.y).toBe(0)
    expect(m.delay).toBeGreaterThanOrEqual(0)
    expect(m.delay).toBeLessThanOrEqual(RAIN_S)
  }
  const delays = rand.map((m) => m.delay)
  expect(delays).toEqual([...delays].sort((a, b) => a - b))
})

function box(x: number, z: number, size: number, kind = 'building'): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial())
  m.position.set(x, size / 2, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic: false }
}

test('a meteor tears loose and throws what stands near where it lands, nothing far away', async () => {
  const near = box(3, -40, 10)
  const tree = box(-4, -38, 4, 'tree')
  const far = box(0, -40 - METEOR_RADIUS - 15, 6)
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  for (const o of [near, tree, far]) {
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
  }
  const w: SliceWorld = { scene, physics, objects: [near, tree, far], pieces: new PieceManager(40, 6, () => {}) }
  const hits = meteorStrike(w, new THREE.Vector3(0, 0, -40), 0)
  expect(hits.map((h) => h.kind).sort()).toEqual(['building', 'tree'])
  expect(near.dynamic && tree.dynamic).toBe(true)
  expect(far.dynamic).toBe(false)
  for (let i = 0; i < 30; i++) physics.step(1 / 60)
  expect(near.mesh.position.y).toBeGreaterThan(5)
})

test('the meteors come out of a few sky runes: each rune sends its own share, from high up and beyond the targets', () => {
  const eye = new THREE.Vector3(4, 1.7, -2)
  const plan = planMeteors(eye, new THREE.Vector3(0, 0, -1), mulberry(7))
  const { portals, from, portalOf } = meteorPortals(plan, eye)
  expect(portals).toHaveLength(PORTAL_COUNT)
  expect(from).toHaveLength(plan.length)
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - eye.x, v.z - eye.z)
  const counts = portals.map(() => 0)
  plan.forEach((m, i) => {
    const p = portals[portalOf[i]]
    counts[portalOf[i]]++
    // Leaves from inside its rune.
    expect(from[i].distanceTo(p.at)).toBeLessThan(p.radius * 0.5)
    // The rune stays open until this meteor has left it.
    expect(p.life).toBeGreaterThan(m.delay)
  })
  expect(counts).toEqual(portals.map(() => METEOR_COUNT / PORTAL_COUNT))
  for (const p of portals) {
    expect(p.at.y).toBeGreaterThan(50)
    // Seen from the eye: above the city, low enough to be on screen.
    const elevation = Math.atan2(p.at.y - eye.y, flat(p.at))
    expect(elevation).toBeGreaterThan((10 * Math.PI) / 180)
    expect(elevation).toBeLessThan((35 * Math.PI) / 180)
  }
  // Spread across the sky, left to right, not stacked.
  for (let a = 0; a < portals.length; a++)
    for (let b = a + 1; b < portals.length; b++) expect(portals[a].at.distanceTo(portals[b].at)).toBeGreaterThan(portals[a].radius)
})

function mulberry(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
