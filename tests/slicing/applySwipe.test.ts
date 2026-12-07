import * as THREE from 'three'
import { expect, test } from 'vitest'
import { PhysicsWorld } from '../../src/physics/world'
import { applySwipe, type CutInfo, fadePiece, fadeWarmUpSample, removePiece, type SliceWorld } from '../../src/slicing/applySwipe'
import { PieceManager } from '../../src/slicing/pieceManager'
import type { Cuttable, Swipe } from '../../src/types'

function tower(x: number, z: number, h = 30): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(8, h, 8).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ flatShading: true }))
  m.position.set(x, 0, z)
  m.userData.kind = 'building'
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic: false }
}

async function setup(objs: Cuttable[]): Promise<{ w: SliceWorld; removed: THREE.Mesh[] }> {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  const removed: THREE.Mesh[] = []
  for (const o of objs) {
    scene.add(o.mesh)
    physics.addStatic(o.mesh)
  }
  return { w: { scene, physics, objects: [...objs], pieces: new PieceManager(40, 6, (m) => removed.push(m)) }, removed }
}

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

const H: Swipe = { from: { x: -0.6, y: 0 }, to: { x: 0.6, y: 0 }, speed: 5 }
const V: Swipe = { from: { x: 0, y: 0.6 }, to: { x: 0, y: -0.6 }, speed: 5 }

test('horizontal swipe at a tower: top half falls, bottom half stays', async () => {
  const t = tower(0, -20)
  const { w } = await setup([t])
  expect(applySwipe(w, H, cam(), 1)).toBe(1)
  expect(t.mesh.parent).toBeNull()
  expect(w.objects).not.toContain(t)
  expect(w.objects).toHaveLength(2)
  const minY = (o: Cuttable) => new THREE.Box3().setFromObject(o.mesh).min.y
  const [top, bottom] = [...w.objects].sort((a, b) => minY(b) - minY(a))
  expect(top.dynamic).toBe(true)
  expect(bottom.dynamic).toBe(false)
  expect(top.cuttable && bottom.cuttable).toBe(true)
  expect(top.mesh.userData.kind).toBe('building')
  expect(w.pieces.count()).toBe(1)
  for (const o of w.objects) expect(o.mesh.parent).toBe(w.scene)
})

test('vertical swipe: both halves become dynamic pieces', async () => {
  const { w } = await setup([tower(0, -20)])
  expect(applySwipe(w, V, cam(), 1)).toBe(1)
  expect(w.objects.every((o) => o.dynamic)).toBe(true)
  expect(w.pieces.count()).toBe(2)
})

test('tower out of reach is not cut', async () => {
  const t = tower(0, -70)
  const { w } = await setup([t])
  expect(applySwipe(w, H, cam(), 1)).toBe(0)
  expect(w.objects).toEqual([t])
})

test('a falling piece can be cut again and is replaced in the piece manager', async () => {
  const { w } = await setup([tower(0, -20)])
  applySwipe(w, V, cam(), 1)
  const firstHalves = w.objects.map((o) => o.mesh)
  expect(w.pieces.count()).toBe(2)
  expect(applySwipe(w, H, cam(), 2)).toBe(2)
  // Halves of falling pieces stay dynamic; old halves forgotten.
  expect(w.objects).toHaveLength(4)
  expect(w.pieces.count()).toBe(4)
  for (const m of firstHalves) expect(w.objects.some((o) => o.mesh === m)).toBe(false)
})

test('pieces expiring are removed from scene and objects via removePiece', async () => {
  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  const w: SliceWorld = { scene, physics, objects: [], pieces: new PieceManager(40, 6, (m) => removePiece(w, m)) }
  const t = tower(0, -20)
  scene.add(t.mesh)
  physics.addStatic(t.mesh)
  w.objects.push(t)
  applySwipe(w, V, cam(), 0)
  w.pieces.update(7)
  expect(w.objects).toHaveLength(0)
  expect(scene.children).toHaveLength(0)
})

test('after a horizontal cut the top half visibly topples off in the swipe direction', async () => {
  const { w } = await setup([tower(0, -20)])
  applySwipe(w, H, cam(), 0)
  const top = w.objects.find((o) => o.dynamic)!
  for (let i = 0; i < 120; i++) w.physics.step(1 / 60)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(top.mesh.quaternion)
  expect(up.y).toBeLessThan(0.9)
  top.mesh.updateMatrixWorld()
  expect(new THREE.Box3().setFromObject(top.mesh).getCenter(new THREE.Vector3()).x).toBeGreaterThan(0.3)
})

test('halves only inherit the object kind, not per-mesh extras like outlines', async () => {
  const t = tower(0, -20)
  t.mesh.userData.highlight = new THREE.Group()
  const { w } = await setup([t])
  applySwipe(w, H, cam(), 0)
  for (const o of w.objects) expect(o.mesh.userData).toEqual({ kind: 'building' })
})

test('fading a piece uses its own transparent material copies, leaving shared ones intact', async () => {
  const t = tower(0, -20)
  const shared = t.mesh.material as THREE.Material
  const { w } = await setup([t])
  applySwipe(w, H, cam(), 0)
  const piece = w.objects.find((o) => o.dynamic)!.mesh
  fadePiece(w, piece, 0.4)
  const mats = piece.material as THREE.Material[]
  for (const m of mats) {
    expect(m).not.toBe(shared)
    expect(m.transparent).toBe(true)
    expect(m.opacity).toBeCloseTo(0.4)
  }
  expect(shared.transparent).toBe(false)
  expect(shared.opacity).toBe(1)
})

test('a fading piece can no longer be cut', async () => {
  const { w } = await setup([tower(0, -20)])
  applySwipe(w, V, cam(), 0)
  for (const o of [...w.objects]) fadePiece(w, o.mesh, 0.5)
  expect(applySwipe(w, H, cam(), 1)).toBe(0)
})

test('onCut reports a point on the cut, the object colour, its size and kind', async () => {
  const t = tower(0, -20)
  ;(t.mesh.material as THREE.MeshStandardMaterial).color.set(0x336699)
  const { w } = await setup([t])
  const cuts: CutInfo[] = []
  applySwipe(w, H, cam(), 0, (c) => cuts.push(c))
  expect(cuts[0].kind).toBe('building')
  expect(cuts).toHaveLength(1)
  expect(cuts[0].point.y).toBeCloseTo(1.7, 1)
  expect(cuts[0].point.z).toBeCloseTo(-20, 0)
  expect(cuts[0].color.getHex()).toBe(0x336699)
  expect(cuts[0].size).toBeGreaterThan(20)
})

test('cutting a falling piece keeps both halves dynamic (no frozen static debris)', async () => {
  const { w } = await setup([tower(0, -20)])
  applySwipe(w, V, cam(), 0)
  applySwipe(w, H, cam(), 1)
  expect(w.objects.every((o) => o.dynamic)).toBe(true)
  expect(w.pieces.count()).toBe(4)
})

test('the fade warm-up sample matches the shader variant of a fading piece', async () => {
  const t = tower(0, -20)
  const { w } = await setup([t])
  applySwipe(w, V, cam(), 0)
  const piece = w.objects.find((o) => o.dynamic)!.mesh
  fadePiece(w, piece, 0.5)
  const faded = (piece.material as THREE.MeshStandardMaterial[])[0]
  const sample = (fadeWarmUpSample().material as THREE.MeshStandardMaterial[])[0]
  expect(sample.type).toBe(faded.type)
  expect(sample.transparent).toBe(true)
  expect(sample.flatShading).toBe(faded.flatShading)
  expect(sample.vertexColors).toBe(faded.vertexColors)
  expect(sample.side).toBe(faded.side)
})

test('the fade warm-up sample keeps one material alive for good (its shader is never released)', () => {
  expect(fadeWarmUpSample().material).toBe(fadeWarmUpSample().material)
})

test('the fade warm-up sample also covers fading facades (map + glow map) and plain wall/roof/cap pieces', () => {
  const mats = fadeWarmUpSample().material as THREE.MeshStandardMaterial[]
  const textured = mats.find((m) => m.map && m.emissiveMap)!
  expect(textured).toBeTruthy()
  expect(textured.transparent).toBe(true)
  expect(textured.flatShading).toBe(false)
  expect(textured.map!.colorSpace).toBe(THREE.SRGBColorSpace)
  expect(mats.some((m) => !m.map && !m.flatShading && m.transparent)).toBe(true)
  const g = fadeWarmUpSample().geometry
  for (const m of mats) expect(g.groups.some((gr) => gr.materialIndex === mats.indexOf(m))).toBe(true)
})

test('cut pieces keep casting and receiving shadows like the object they came from', async () => {
  const t = tower(0, -20)
  t.mesh.castShadow = true
  t.mesh.receiveShadow = true
  const { w } = await setup([t])
  applySwipe(w, H, cam(), 1)
  for (const o of w.objects) {
    expect(o.mesh.castShadow).toBe(true)
    expect(o.mesh.receiveShadow).toBe(true)
  }
})

test('a level swipe above centre cuts the tower level at the drawn height and reports the cut disc', async () => {
  const t = tower(0, -20)
  const { w } = await setup([t])
  const cuts: CutInfo[] = []
  const high: Swipe = { from: { x: -0.6, y: 0.2 }, to: { x: 0.6, y: 0.2 }, speed: 5 }
  expect(applySwipe(w, high, cam(), 1, (c) => cuts.push(c))).toBe(1)
  const c = cuts[0]
  expect(Math.abs(c.normal.y)).toBeGreaterThan(0.999)
  // Height of the drawn line at the tower's depth: eye + 0.2 · tan(35°) · 20.
  expect(c.point.y).toBeCloseTo(1.7 + 0.2 * Math.tan((35 * Math.PI) / 180) * 20, 0)
  // Cross-section of an 8 × 8 tower.
  expect(c.radius).toBeCloseTo(4, 0)
})
