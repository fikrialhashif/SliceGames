import * as THREE from 'three'
import { expect, test } from 'vitest'
import {
  ASTRAL_FULL,
  AstralMeter,
  BIG_FALL_S,
  DREAD_FADE_S,
  FINALE_RADIUS,
  lluviaDread,
  METEOR_COUNT,
  METEOR_RADIUS,
  meteorPortals,
  meteorStrike,
  OPEN_S,
  planMeteors,
  PORTAL_COUNT,
  RAIN_S,
  rainEnd,
  TWO_PALMS_S,
  TwoPalms,
} from '../../src/combat/astral'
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

test('meteors land ahead of the player, spread out over the rain that starts once the summoning is done', () => {
  const eye = new THREE.Vector3(5, 1.7, 5)
  const plan = planMeteors(eye, new THREE.Vector3(0, 0, -1), () => 0.5)
  const rand = planMeteors(eye, new THREE.Vector3(0, 0, -1), Math.random)
  expect(plan).toHaveLength(METEOR_COUNT + 1)
  const rain = rand.filter((m) => !m.big)
  expect(rain).toHaveLength(METEOR_COUNT)
  for (const m of rain) {
    expect(m.at.z).toBeLessThan(eye.z - 20)
    expect(Math.abs(m.at.x - eye.x)).toBeLessThan(45)
    expect(m.at.y).toBe(0)
    expect(m.delay).toBeGreaterThanOrEqual(OPEN_S)
    expect(m.delay).toBeLessThanOrEqual(OPEN_S + RAIN_S)
  }
  const delays = rand.map((m) => m.delay)
  expect(delays).toEqual([...delays].sort((a, b) => a - b))
})

test('the rain ends with one giant meteor, straight ahead in the middle, after all the others', () => {
  const eye = new THREE.Vector3(5, 1.7, 5)
  const plan = planMeteors(eye, new THREE.Vector3(0, 0, -1), Math.random)
  const last = plan[plan.length - 1]
  expect(last.big).toBe(true)
  expect(plan.filter((m) => m.big)).toHaveLength(1)
  expect(Math.abs(last.at.x - eye.x)).toBeLessThan(1e-6)
  expect(eye.z - last.at.z).toBeGreaterThan(35)
  expect(eye.z - last.at.z).toBeLessThan(70)
  expect(last.delay).toBeGreaterThan(plan[plan.length - 2].delay + 0.4)
  expect(rainEnd(plan)).toBeCloseTo(last.delay + BIG_FALL_S)
})

test('the sky darkens fast when summoned, stays dark through the rain and clears slowly after the finale', () => {
  const end = 7
  expect(lluviaDread(0, end)).toBe(0)
  expect(lluviaDread(0.4, end)).toBeCloseTo(1)
  expect(lluviaDread(end, end)).toBeCloseTo(1)
  expect(lluviaDread(end + DREAD_FADE_S / 2, end)).toBeGreaterThan(0.1)
  expect(lluviaDread(end + DREAD_FADE_S / 2, end)).toBeLessThan(0.9)
  expect(lluviaDread(end + DREAD_FADE_S, end)).toBe(0)
  expect(lluviaDread(end + 20, end)).toBe(0)
  let prev = 1
  for (let t = end; t <= end + DREAD_FADE_S; t += 0.1) {
    const d = lluviaDread(t, end)
    expect(d).toBeLessThanOrEqual(prev + 1e-9)
    prev = d
  }
  // Never a black-out: the city stays readable.
  for (let t = 0; t < end + 4; t += 0.05) expect(lluviaDread(t, end)).toBeLessThanOrEqual(1)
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
  // One small rune per share of the rain, and a big one for the finale.
  expect(portals).toHaveLength(PORTAL_COUNT + 1)
  expect(from).toHaveLength(plan.length)
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - eye.x, v.z - eye.z)
  const counts = portals.map(() => 0)
  plan.forEach((m, i) => {
    const p = portals[portalOf[i]]
    counts[portalOf[i]]++
    expect(p.big).toBe(!!m.big)
    // Leaves from inside its rune.
    expect(from[i].distanceTo(p.at)).toBeLessThan(p.radius * 0.5)
    // Open before this meteor leaves, and until it has.
    expect(p.open).toBeLessThan(m.delay)
    expect(p.life).toBeGreaterThan(m.delay)
  })
  expect(counts.filter((_, k) => !portals[k].big)).toEqual(Array(PORTAL_COUNT).fill(METEOR_COUNT / PORTAL_COUNT))
  for (const p of portals) {
    expect(p.at.y).toBeGreaterThan(50)
    // Seen from the eye: above the city, low enough to be on screen.
    const elevation = Math.atan2(p.at.y - eye.y, flat(p.at))
    expect(elevation).toBeGreaterThan((10 * Math.PI) / 180)
    expect(elevation).toBeLessThan((35 * Math.PI) / 180)
  }
  // Spread across the sky, not stacked.
  for (let a = 0; a < portals.length; a++)
    for (let b = a + 1; b < portals.length; b++) expect(portals[a].at.distanceTo(portals[b].at)).toBeGreaterThan(Math.min(portals[a].radius, portals[b].radius))
})

test('the runes open one after another during the summoning: the big middle one first, then outwards', () => {
  const eye = new THREE.Vector3(0, 1.7, 0)
  const plan = planMeteors(eye, new THREE.Vector3(0, 0, -1), mulberry(3))
  const { portals } = meteorPortals(plan, eye)
  const big = portals.find((p) => p.big)!
  const small = portals.filter((p) => !p.big)
  expect(big.radius).toBeGreaterThan(small[0].radius)
  for (const p of small) expect(p.open).toBeGreaterThan(big.open)
  const opens = portals.map((p) => p.open)
  expect(new Set(opens.map((o) => o.toFixed(3))).size).toBe(portals.length)
  for (const o of opens) {
    expect(o).toBeGreaterThan(0)
    expect(o).toBeLessThan(OPEN_S)
  }
  // The middle runes before the outer ones.
  const side = (p: { at: THREE.Vector3 }) => Math.abs(p.at.x - big.at.x)
  const bySide = [...small].sort((a, b) => side(a) - side(b))
  expect(bySide[0].open).toBeLessThan(bySide[bySide.length - 1].open)
})

test('the finale meteor tears up a much wider area', async () => {
  const mk = async () => {
    const o = box(0, -40 - METEOR_RADIUS - 6, 6)
    const scene = new THREE.Scene()
    const physics = await PhysicsWorld.create()
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
    const w: SliceWorld = { scene, physics, objects: [o], pieces: new PieceManager(40, 6, () => {}) }
    return w
  }
  expect(meteorStrike(await mk(), new THREE.Vector3(0, 0, -40), 0)).toHaveLength(0)
  expect(FINALE_RADIUS).toBeGreaterThan(METEOR_RADIUS + 6)
  expect(meteorStrike(await mk(), new THREE.Vector3(0, 0, -40), 0, FINALE_RADIUS)).toHaveLength(1)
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
