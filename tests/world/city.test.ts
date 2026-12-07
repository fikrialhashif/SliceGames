import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CITY_SIZE, FLOOR_HEIGHT, ROAD_SPACING, ROAD_WIDTH } from '../../src/config'
import { FACADE_TILE_BAYS, FACADE_TILE_FLOORS, generateCity, ROOF_DETAIL_MAX } from '../../src/world/city'

const build = (seed = 42) => {
  const scene = new THREE.Scene()
  return { scene, objs: generateCity(seed, scene) }
}
const bbox = (m: THREE.Object3D) => new THREE.Box3().setFromObject(m)

test('same seed gives the same city', () => {
  const a = build(7).objs
  const b = build(7).objs
  expect(a.length).toBe(b.length)
  expect(a[1].mesh.position.toArray()).toEqual(b[1].mesh.position.toArray())
  expect(a[0].mesh.position.toArray()).toEqual(b[0].mesh.position.toArray())
})

test('different seeds give different cities', () => {
  const pa = build(1).objs.map((o) => o.mesh.position.toArray().join()).join('|')
  const pb = build(2).objs.map((o) => o.mesh.position.toArray().join()).join('|')
  expect(pa).not.toBe(pb)
})

test('city has buildings, apartments and trees, all added to the scene', () => {
  const { scene, objs } = build()
  const kinds = new Set(objs.map((o) => o.mesh.userData.kind))
  expect(kinds).toEqual(new Set(['ground', 'building', 'apartment', 'tree']))
  for (const o of objs) expect(o.mesh.parent).toBe(scene)
})

test('object heights match their kind', () => {
  for (const o of build().objs) {
    const h = bbox(o.mesh).getSize(new THREE.Vector3()).y
    const kind = o.mesh.userData.kind
    if (kind === 'ground') continue
    if (kind === 'tree') {
      expect(h).toBeGreaterThanOrEqual(3)
      expect(h).toBeLessThanOrEqual(8)
    } else {
      const floors = o.mesh.userData.floors as number
      expect(floors).toBeGreaterThanOrEqual(3)
      expect(floors).toBeLessThanOrEqual(15)
      expect(h).toBeGreaterThanOrEqual(floors * FLOOR_HEIGHT - 1e-6)
      expect(h).toBeLessThanOrEqual(floors * FLOOR_HEIGHT + ROOF_DETAIL_MAX + 1e-6)
    }
    expect(bbox(o.mesh).min.y).toBeCloseTo(0, 5)
  }
})

test('exactly one non-cuttable object: the ground', () => {
  const fixed = build().objs.filter((o) => !o.cuttable)
  expect(fixed).toHaveLength(1)
  expect(fixed[0].mesh.userData.kind).toBe('ground')
})

test('no object sits on a road and the spawn point is clear', () => {
  const half = CITY_SIZE / 2
  const roads: number[] = []
  for (let c = 0; c <= half; c += ROAD_SPACING) roads.push(c, -c)
  for (const o of build().objs) {
    if (!o.cuttable) continue
    const b = bbox(o.mesh)
    for (const c of roads) {
      const lo = c - ROAD_WIDTH / 2
      const hi = c + ROAD_WIDTH / 2
      expect(b.max.x <= lo || b.min.x >= hi).toBe(true)
      expect(b.max.z <= lo || b.min.z >= hi).toBe(true)
    }
    const dx = Math.max(b.min.x, 0, -b.max.x)
    const dz = Math.max(b.min.z, 0, -b.max.z)
    expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(6)
    expect(b.min.x).toBeGreaterThanOrEqual(-half)
    expect(b.max.x).toBeLessThanOrEqual(half)
  }
})

test('all materials are flat shaded', () => {
  for (const o of build().objs) {
    const mats = Array.isArray(o.mesh.material) ? o.mesh.material : [o.mesh.material]
    for (const m of mats) expect((m as THREE.MeshStandardMaterial).flatShading).toBe(true)
  }
})

const blocks = (objs = build().objs) => objs.filter((o) => o.mesh.userData.kind === 'building' || o.mesh.userData.kind === 'apartment')
const mats = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial[]

test('buildings come in office, shophouse and apartment styles', () => {
  const styles = new Set(blocks().map((o) => o.mesh.userData.style))
  expect(styles).toEqual(new Set(['office', 'ruko', 'apartment']))
  for (const o of blocks()) {
    const kind = o.mesh.userData.kind
    expect(o.mesh.userData.style === 'apartment').toBe(kind === 'apartment')
  }
})

test('walls use a windowed facade texture with lit windows; the roof is plain', () => {
  for (const o of blocks()) {
    const [facade, roof] = mats(o.mesh)
    expect(facade.map).toBeTruthy()
    expect(facade.emissiveMap).toBeTruthy()
    expect(roof.map).toBeNull()
    const g = o.mesh.geometry
    expect(g.groups.length).toBe(2)
    expect(g.groups[0].materialIndex).toBe(0)
  }
})

test('facade texture is scaled to the building so windows line up with floors and bays', () => {
  for (const o of blocks()) {
    const g = o.mesh.geometry
    const uv = g.attributes.uv
    const grp = g.groups[0]
    let maxV = 0
    let minV = Infinity
    let maxU = 0
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      const k = g.index ? g.index.getX(i) : i
      maxV = Math.max(maxV, uv.getY(k))
      minV = Math.min(minV, uv.getY(k))
      maxU = Math.max(maxU, uv.getX(k))
    }
    expect(minV).toBeCloseTo(0, 5)
    // whole floors and whole bays: tile coordinates land on integers
    expect(maxV * FACADE_TILE_FLOORS).toBeCloseTo(o.mesh.userData.floors, 4)
    const bays = maxU * FACADE_TILE_BAYS
    expect(Math.abs(bays - Math.round(bays))).toBeLessThan(1e-4)
    expect(Math.round(bays)).toBeGreaterThanOrEqual(1)
  }
})

test('roofs carry details (tanks, AC units, antennas, parapets) merged into the same mesh', () => {
  const objs = blocks()
  const withDetails = objs.filter((o) => {
    const h = bbox(o.mesh).getSize(new THREE.Vector3()).y
    return h > o.mesh.userData.floors * FLOOR_HEIGHT + 0.3
  })
  expect(withDetails.length).toBeGreaterThan(objs.length * 0.6)
})

test('palette is varied: many distinct facade colours', () => {
  const colours = new Set(blocks().map((o) => mats(o.mesh)[0].color.getHexString()))
  expect(colours.size).toBeGreaterThanOrEqual(8)
})
