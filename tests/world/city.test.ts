import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CITY_SIZE, FLOOR_HEIGHT, ROAD_SPACING, ROAD_WIDTH, SIDEWALK_WIDTH } from '../../src/config'
import { FACADE_TILE_BAYS, FACADE_TILE_FLOORS, generateCity, ROOF_DETAIL_MAX, setCityGlow } from '../../src/world/city'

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

test('city has buildings, apartments, trees, street props and parked cars, all added to the scene', () => {
  const { scene, objs } = build()
  const kinds = new Set(objs.map((o) => o.mesh.userData.kind))
  expect(kinds).toEqual(new Set(['ground', 'building', 'apartment', 'tree', 'prop', 'car']))
  for (const o of objs) expect(o.mesh.parent).toBe(scene)
})

test('object heights match their kind', () => {
  for (const o of build().objs) {
    const h = bbox(o.mesh).getSize(new THREE.Vector3()).y
    const kind = o.mesh.userData.kind
    if (kind === 'ground' || kind === 'prop' || kind === 'car') continue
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

test('trees and props are flat shaded; box surfaces (ground, walls, roofs) use real face normals', () => {
  // flatShading derives normals from screen derivatives, which go NaN (black) on a
  // face seen exactly edge-on, e.g. a kerb or wall when the eye is in its plane.
  for (const o of build().objs) {
    const kind = o.mesh.userData.kind
    const mats = (Array.isArray(o.mesh.material) ? o.mesh.material : [o.mesh.material]) as THREE.MeshStandardMaterial[]
    if (kind === 'ground' || kind === 'building' || kind === 'apartment') {
      for (const m of mats) expect(m.flatShading).toBe(false)
      expect(o.mesh.geometry.attributes.normal).toBeTruthy()
    } else {
      for (const m of mats) expect(m.flatShading).toBe(true)
    }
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

const ofKind = (k: string, objs = build().objs) => objs.filter((o) => o.mesh.userData.kind === k)
const distToRoad = (v: number) => {
  const r = Math.round(v / ROAD_SPACING) * ROAD_SPACING
  return Math.abs(v - r)
}

test('street props: lamps, benches and hydrants of sensible sizes, all cuttable, standing on y=0', () => {
  const props = ofKind('prop')
  const types = new Set(props.map((o) => o.mesh.userData.prop))
  expect(types).toEqual(new Set(['lamp', 'bench', 'hydrant']))
  const range: Record<string, [number, number]> = { lamp: [4, 6.5], bench: [0.7, 1.3], hydrant: [0.6, 1.2] }
  for (const o of props) {
    expect(o.cuttable).toBe(true)
    const b = bbox(o.mesh)
    const [lo, hi] = range[o.mesh.userData.prop]
    expect(b.max.y - b.min.y).toBeGreaterThanOrEqual(lo)
    expect(b.max.y - b.min.y).toBeLessThanOrEqual(hi)
    expect(b.min.y).toBeCloseTo(0, 5)
  }
  expect(props.filter((o) => o.mesh.userData.prop === 'lamp').length).toBeGreaterThanOrEqual(30)
})

test('street lamps stand on the sidewalk and their heads glow', () => {
  for (const o of ofKind('prop').filter((p) => p.mesh.userData.prop === 'lamp')) {
    const { x, z } = o.mesh.position
    const d = Math.min(distToRoad(x), distToRoad(z))
    expect(d).toBeGreaterThan(ROAD_WIDTH / 2)
    expect(d).toBeLessThan(ROAD_WIDTH / 2 + SIDEWALK_WIDTH)
    const glow = (o.mesh.material as THREE.MeshStandardMaterial[]).some((m) => m.emissiveIntensity > 0.5 && m.emissive.getHex() !== 0)
    expect(glow).toBe(true)
  }
})

test('parked cars: car-sized, cuttable, several colours', () => {
  const cars = ofKind('car')
  expect(cars.length).toBeGreaterThanOrEqual(10)
  const colours = new Set<string>()
  for (const o of cars) {
    const s = bbox(o.mesh).getSize(new THREE.Vector3())
    expect(s.y).toBeGreaterThan(1.2)
    expect(s.y).toBeLessThan(2.1)
    expect(Math.max(s.x, s.z)).toBeGreaterThan(3.5)
    expect(Math.max(s.x, s.z)).toBeLessThan(5)
    expect(o.cuttable).toBe(true)
    colours.add((o.mesh.material as THREE.MeshStandardMaterial[])[0].color.getHexString())
  }
  expect(colours.size).toBeGreaterThanOrEqual(4)
})

test('ground has grass, road, raised sidewalks and white road markings', () => {
  const g = ofKind('ground')[0].mesh
  const ms = g.material as THREE.MeshStandardMaterial[]
  expect(ms).toHaveLength(4)
  expect(new Set(g.geometry.groups.map((gr) => gr.materialIndex))).toEqual(new Set([0, 1, 2, 3]))
  const marking = ms[3].color.getHSL({ h: 0, s: 0, l: 0 })
  expect(marking.l).toBeGreaterThan(0.8)
  const b = bbox(g)
  expect(b.max.y).toBeGreaterThan(0.1) // kerb height
  expect(b.max.y).toBeLessThan(0.3)
})

test('zebra crossings sit next to every intersection away from the map edge', () => {
  const g = ofKind('ground')[0].mesh.geometry
  const grp = g.groups.find((gr) => gr.materialIndex === 3)!
  const pos = g.attributes.position
  // marking vertices within the crossing band of the intersection at (ROAD_SPACING, ROAD_SPACING)
  let near = 0
  for (let i = grp.start; i < grp.start + grp.count; i++) {
    const k = g.index ? g.index.getX(i) : i
    const dx = Math.abs(pos.getX(k) - ROAD_SPACING)
    const dz = Math.abs(pos.getZ(k) - ROAD_SPACING)
    if (dx < ROAD_WIDTH / 2 && dz > ROAD_WIDTH / 2 && dz < ROAD_WIDTH / 2 + 4) near++
  }
  expect(near).toBeGreaterThanOrEqual(4 * 2 * 3) // at least four stripes on each side
})

test('setCityGlow scales the lit windows from their built brightness, and back', () => {
  const objects = generateCity(5, new THREE.Scene())
  const lit = objects.flatMap((o) => (Array.isArray(o.mesh.material) ? o.mesh.material : [o.mesh.material])).find((m) => m instanceof THREE.MeshStandardMaterial && m.emissiveMap) as THREE.MeshStandardMaterial
  const base = lit.emissiveIntensity
  setCityGlow(2)
  expect(lit.emissiveIntensity).toBeCloseTo(base * 2)
  setCityGlow(0.5)
  expect(lit.emissiveIntensity).toBeCloseTo(base * 0.5)
  setCityGlow(1)
  expect(lit.emissiveIntensity).toBeCloseTo(base)
})

test('Kota Pelabuhan: three cranes on the quay, container yards and warehouses by the water, a lighthouse', async () => {
  const { CRANE_X, QUAY_Z } = await import('../../src/world/harbor')
  const objects = generateCity(1337, new THREE.Scene(), 'pelabuhan')
  const kind = (k: string) => objects.filter((o) => o.mesh.userData.kind === k)
  const cranes = kind('crane')
  expect(cranes.map((c) => c.mesh.position.x).sort((a, b) => a - b)).toEqual([...CRANE_X].sort((a, b) => a - b))
  for (const c of cranes) expect(c.mesh.position.z).toBeCloseTo(QUAY_Z)
  const containers = kind('container')
  expect(containers.length).toBeGreaterThan(8)
  // The block row by the water is a yard: containers and warehouses, no tall towers.
  const byWater = objects.filter((o) => o.mesh.position.z < -60 && o.mesh.position.z > QUAY_Z && (o.mesh.userData.kind === 'apartment' || o.mesh.userData.style === 'office'))
  expect(byWater).toHaveLength(0)
  expect(objects.filter((o) => o.mesh.userData.style === 'warehouse').length).toBeGreaterThan(1)
  expect(objects.filter((o) => o.mesh.userData.lighthouse)).toHaveLength(1)
  // Still a city behind it, and nothing in the spawn.
  expect(kind('building').length + kind('apartment').length).toBeGreaterThan(20)
  for (const o of objects.slice(1)) expect(Math.hypot(o.mesh.position.x, o.mesh.position.z)).toBeGreaterThan(5)
})
