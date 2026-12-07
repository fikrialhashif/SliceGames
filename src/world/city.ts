import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CITY_SIZE, FLOOR_HEIGHT, LOT_MARGIN, ROAD_SPACING, ROAD_WIDTH } from '../config'
import { benchMesh, carMesh, CAR_SIZE, groundMesh, hydrantMesh, lampMesh, newGroundExtras, parkingPad } from './street'
import type { Cuttable } from '../types'

export type CityKind = 'ground' | 'building' | 'apartment' | 'tree' | 'prop' | 'car'

/** Centre lines of the road grid (the same list for x- and z-roads); one runs through 0. */
export function roadCentres(): number[] {
  const half = CITY_SIZE / 2
  const roads: number[] = []
  for (let c = -Math.floor(half / ROAD_SPACING) * ROAD_SPACING; c <= half; c += ROAD_SPACING) roads.push(c)
  return roads
}

/** Small seeded PRNG (mulberry32) → floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const flat = (color: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color, flatShading: true })

const TRUNK = flat(0x7a5230)
const CROWNS = [0x4f9a4a, 0x3f8a5a, 0x6aa84f].map(flat)
// Box-shaped surfaces keep their exact face normals (no flatShading): see street.ts.
const ROOF = new THREE.MeshStandardMaterial({ color: 0x9a978f })

export type BuildingStyle = 'office' | 'ruko' | 'apartment'

/** Facade texture tile: FACADE_TILE_BAYS window bays × FACADE_TILE_FLOORS floors. */
export const FACADE_TILE_BAYS = 4
export const FACADE_TILE_FLOORS = 4
/** Tallest thing that may stand on a roof (antenna), in metres. */
export const ROOF_DETAIL_MAX = 4
const BAY_TARGET = 3
const CELL_PX = 32
const FACADE_VARIANTS = 3

const PALETTE: Record<BuildingStyle, number[]> = {
  office: [0xdfe8f0, 0xc5d5e2, 0xe8e2d6, 0xb6cfd6, 0xd6d0e6, 0xf0e6d0],
  ruko: [0xf2b5a0, 0xf5d77e, 0x9fd8c4, 0x9cc8ea, 0xf0a8b8, 0xe8c39e],
  apartment: [0xe9dcc5, 0xc98e6f, 0xa9b89a, 0xb5a5b8, 0x9aa8b8, 0xd8b4a0],
}

type Rgb = [number, number, number]
interface FacadeLook {
  wall: Rgb
  glass: Rgb
  /** window rectangle inside one cell, fractions [x0, x1, y0, y1] */
  win: [number, number, number, number]
  lit: number
  /** reflect a light sky gradient in the upper part of the glass */
  sheen: boolean
}
const LOOKS: Record<BuildingStyle, FacadeLook> = {
  office: { wall: [236, 238, 240], glass: [96, 128, 156], win: [0.06, 0.94, 0.12, 0.92], lit: 0.22, sheen: true },
  ruko: { wall: [250, 248, 244], glass: [70, 80, 92], win: [0.25, 0.75, 0.3, 0.82], lit: 0.3, sheen: false },
  apartment: { wall: [246, 244, 238], glass: [62, 76, 92], win: [0.22, 0.78, 0.35, 0.85], lit: 0.35, sheen: false },
}

function tex(data: Uint8Array, size: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

/** Procedural window texture (+ matching glow map of lit windows); no DOM needed. */
function facadeTextures(style: BuildingStyle, seed: number): { map: THREE.DataTexture; glow: THREE.DataTexture } {
  const look = LOOKS[style]
  const rand = mulberry32(seed)
  const W = FACADE_TILE_BAYS * CELL_PX
  const H = FACADE_TILE_FLOORS * CELL_PX
  const size = Math.max(W, H)
  const col = new Uint8Array(size * size * 4)
  const glow = new Uint8Array(size * size * 4)
  const set = (a: Uint8Array, x: number, y: number, c: Rgb) => {
    const i = (y * size + x) * 4
    a[i] = c[0]
    a[i + 1] = c[1]
    a[i + 2] = c[2]
    a[i + 3] = 255
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) set(col, x, y, look.wall), set(glow, x, y, [0, 0, 0])
  for (let fy = 0; fy < FACADE_TILE_FLOORS; fy++) {
    for (let bx = 0; bx < FACADE_TILE_BAYS; bx++) {
      const shop = style === 'ruko' && fy === 0
      const [x0, x1, y0, y1] = shop ? [0.08, 0.92, 0.0, 0.78] : look.win
      const lit = rand() < (shop ? 0.6 : look.lit)
      const warm: Rgb = rand() < 0.7 ? [255, 196, 120] : [255, 232, 190]
      for (let py = Math.round(y0 * CELL_PX); py < Math.round(y1 * CELL_PX); py++) {
        for (let px = Math.round(x0 * CELL_PX); px < Math.round(x1 * CELL_PX); px++) {
          const x = bx * CELL_PX + px
          const y = fy * CELL_PX + py
          const k = (py - y0 * CELL_PX) / ((y1 - y0) * CELL_PX)
          let c: Rgb = look.glass
          if (look.sheen) {
            const s = Math.max(0, k - 0.45) * 1.3
            c = [c[0] + 110 * s, c[1] + 100 * s, c[2] + 80 * s].map((v) => Math.min(255, v)) as Rgb
          }
          if (shop && py % 4 === 0) c = [c[0] + 25, c[1] + 25, c[2] + 25] // rolling-shutter ribs
          // window frame: one pixel lighter rim
          const rim = px === Math.round(x0 * CELL_PX) || py === Math.round(y0 * CELL_PX)
          if (rim && !look.sheen) c = [180, 180, 176]
          set(col, x, y, c)
          if (lit && !rim) set(glow, x, y, warm)
        }
      }
    }
  }
  return { map: tex(col, size), glow: tex(glow, size) }
}

const textureCache = new Map<string, { map: THREE.DataTexture; glow: THREE.DataTexture }>()
const facadeCache = new Map<string, THREE.MeshStandardMaterial>()

function facadeMaterial(style: BuildingStyle, colorIdx: number, variant: number): THREE.MeshStandardMaterial {
  const key = `${style}:${colorIdx}:${variant}`
  let m = facadeCache.get(key)
  if (!m) {
    const tkey = `${style}:${variant}`
    let t = textureCache.get(tkey)
    if (!t) textureCache.set(tkey, (t = facadeTextures(style, 101 + variant * 7919 + style.length * 31)))
    m = new THREE.MeshStandardMaterial({
      color: PALETTE[style][colorIdx],
      map: t.map,
      emissive: 0xffffff,
      emissiveMap: t.glow,
      emissiveIntensity: 0.85,
      roughness: style === 'office' ? 0.45 : 0.85,
      metalness: style === 'office' ? 0.15 : 0,
    })
    facadeCache.set(key, m)
  }
  return m
}

/** Box face ranges in a non-indexed BoxGeometry: px, nx, py, ny, pz, nz (6 vertices each). */
function boxFaces(g: THREE.BufferGeometry, faces: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.attributes[name] as THREE.BufferAttribute
    const arr: number[] = []
    for (const f of faces) for (let v = f * 6; v < f * 6 + 6; v++) for (let c = 0; c < a.itemSize; c++) arr.push(a.array[v * a.itemSize + c])
    out.setAttribute(name, new THREE.Float32BufferAttribute(arr, a.itemSize))
  }
  return out
}

/** Four walls of a w×h×d box standing on y=0, UVs in facade tiles (whole bays, whole floors). */
function facadeWalls(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = boxFaces(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0).toNonIndexed(), [0, 1, 4, 5])
  const pos = g.attributes.position
  const nrm = g.attributes.normal
  const uv = g.attributes.uv
  const bayX = w / Math.max(1, Math.round(w / BAY_TARGET))
  const bayZ = d / Math.max(1, Math.round(d / BAY_TARGET))
  for (let i = 0; i < pos.count; i++) {
    const alongX = Math.abs(nrm.getZ(i)) > 0.5
    const u = alongX ? (pos.getX(i) + w / 2) / bayX : (pos.getZ(i) + d / 2) / bayZ
    uv.setXY(i, u / FACADE_TILE_BAYS, pos.getY(i) / FLOOR_HEIGHT / FACADE_TILE_FLOORS)
  }
  return g
}

const nonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  nonIdx(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z))

/** Roof slab + parapet, water tank, AC units, antenna, chimney (top written to `chimney`); anything plain (non-facade). */
function roofParts(
  style: BuildingStyle,
  w: number,
  h: number,
  d: number,
  rand: () => number,
  front: number,
  chimney?: THREE.Vector3,
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [boxFaces(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0).toNonIndexed(), [2, 3])]
  const sink = 0.02
  const top = h - sink
  const pH = style === 'ruko' ? 0.8 : 0.5
  const t = 0.22
  parts.push(
    slab(w, pH, t, 0, top, d / 2 - t / 2),
    slab(w, pH, t, 0, top, -d / 2 + t / 2),
    slab(t, pH, d - 2 * t + 0.02, w / 2 - t / 2, top, 0),
    slab(t, pH, d - 2 * t + 0.02, -w / 2 + t / 2, top, 0),
  )
  const spot = (m: number) => [(rand() * 2 - 1) * (w / 2 - m - 0.4), (rand() * 2 - 1) * (d / 2 - m - 0.4)]
  if (style !== 'ruko' || rand() < 0.5) {
    const r = 0.55 + rand() * 0.3
    const th = 1.2 + rand() * 0.5
    const [x, z] = spot(r)
    parts.push(nonIdx(new THREE.CylinderGeometry(r, r, th, 8).translate(x, top + 0.5 + th / 2, z)))
    parts.push(nonIdx(new THREE.ConeGeometry(r * 1.05, 0.35, 8).translate(x, top + 0.5 + th + 0.17, z)))
    parts.push(slab(r * 1.4, 0.52, r * 1.4, x, top, z)) // stand
  }
  const ac = 1 + Math.floor(rand() * 3)
  for (let i = 0; i < ac; i++) {
    const [x, z] = spot(0.5)
    parts.push(slab(0.9, 0.65, 0.6, x, top, z))
  }
  if (style !== 'ruko' && rand() < 0.6) {
    const ah = 2 + rand() * 1.8
    const [x, z] = spot(0.2)
    parts.push(nonIdx(new THREE.CylinderGeometry(0.05, 0.08, ah, 5).translate(x, top + ah / 2, z)))
    parts.push(slab(0.7, 0.05, 0.05, x, top + ah * 0.7, z))
  }
  if ((style === 'ruko' && rand() < 0.6) || (style === 'apartment' && rand() < 0.4)) {
    const [x, z] = spot(0.3)
    parts.push(slab(0.55, 1.4, 0.55, x, top, z), slab(0.7, 0.12, 0.7, x, top + 1.4, z))
    chimney?.set(x, top + 1.52, z)
  }
  if (style === 'ruko') {
    // shop awning over the ground floor on the street side
    parts.push(slab(w + 0.2, 0.18, 1.1, 0, FLOOR_HEIGHT - 0.2, front * (d / 2 + 0.5)))
  }
  if (style === 'apartment') {
    // balconies on both long faces, every floor above the ground floor
    const floors = Math.round(h / FLOOR_HEIGHT)
    const bw = Math.min(w * 0.55, 3.2)
    for (let f = 1; f < floors; f++) {
      for (const sgn of [1, -1]) parts.push(slab(bw, 1.0, 0.85, 0, f * FLOOR_HEIGHT, sgn * (d / 2 + 0.4)))
    }
  }
  return parts
}

/** One closed mesh: facade walls (group 0) + roof and details (group 1). */
function buildingMesh(style: BuildingStyle, floors: number, w: number, d: number, rand: () => number, front: number): THREE.Mesh {
  const h = floors * FLOOR_HEIGHT
  const chimney = new THREE.Vector3(NaN, 0, 0)
  const roof = mergeGeometries(roofParts(style, w, h, d, rand, front, chimney))!
  const geo = mergeGeometries([facadeWalls(w, h, d), roof], true)!
  const colorIdx = Math.floor(rand() * PALETTE[style].length)
  const variant = Math.floor(rand() * FACADE_VARIANTS)
  const m = new THREE.Mesh(geo, [facadeMaterial(style, colorIdx, variant), ROOF])
  m.userData.style = style
  m.userData.floors = floors
  if (!Number.isNaN(chimney.x)) m.userData.chimney = chimney // mesh-local top of the chimney
  return m
}

function place(scene: THREE.Scene, out: Cuttable[], mesh: THREE.Mesh, kind: CityKind, cuttable: boolean) {
  mesh.userData.kind = kind
  mesh.updateMatrixWorld()
  scene.add(mesh)
  out.push({ mesh, cuttable, dynamic: false })
}

/** Icosahedron scaled so its bbox is exactly crownH tall (vertices don't reach ±radius in y). */
function icoCrown(r: number, crownH: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0)
  g.computeBoundingBox()
  const b = g.boundingBox!
  return g.translate(0, -(b.min.y + b.max.y) / 2, 0).scale(r, crownH / (b.max.y - b.min.y), r)
}

function treeMesh(rand: () => number): THREE.Mesh {
  const h = 3 + rand() * 5
  const trunkH = h * 0.35
  const crownH = h - trunkH
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, trunkH, 6).translate(0, trunkH / 2, 0).toNonIndexed()
  const r = 0.9 + rand() * 1.2
  const crown =
    rand() < 0.5
      ? new THREE.ConeGeometry(r, crownH, 7).translate(0, trunkH + crownH / 2, 0).toNonIndexed()
      : icoCrown(r, crownH).translate(0, trunkH + crownH / 2, 0)
  return new THREE.Mesh(mergeGeometries([trunk, crown], true)!, [TRUNK, CROWNS[Math.floor(rand() * CROWNS.length)]])
}

/**
 * Build a seeded low-poly city on a road grid and add it to `scene`.
 * Returns every object; the first is the (non-cuttable) ground with roads.
 * Buildings: 3–8 floors. Apartments: 9–15 floors, darker. Trees: 3–8 m.
 */
export function generateCity(seed: number, scene: THREE.Scene): Cuttable[] {
  const rand = mulberry32(seed)
  const out: Cuttable[] = []
  const roads = roadCentres()
  const extras = newGroundExtras()
  const clearOfSpawn = (x: number, z: number) => Math.hypot(x, z) > 9
  const prop = (m: THREE.Mesh, type: 'lamp' | 'bench' | 'hydrant', x: number, z: number, rotY = 0) => {
    if (!clearOfSpawn(x, z)) return
    m.userData.prop = type
    m.position.set(x, 0, z)
    m.rotation.y = rotY
    place(scene, out, m, 'prop', true)
  }

  const inset = ROAD_WIDTH / 2 + LOT_MARGIN
  const kerbLine = ROAD_WIDTH / 2 + 1.1 // lamp/hydrant distance from the road centre
  for (let bi = 0; bi < roads.length - 1; bi++) {
    for (let bj = 0; bj < roads.length - 1; bj++) {
      const x0 = roads[bi] + inset
      const z0 = roads[bj] + inset
      const lot = (roads[bi + 1] - roads[bi] - 2 * inset) / 2 // 2×2 sub-lots per block
      for (let si = 0; si < 2; si++) {
        for (let sj = 0; sj < 2; sj++) {
          const cx = x0 + lot * (si + 0.5)
          const cz = z0 + lot * (sj + 0.5)
          const roll = rand()
          if (roll < 0.42) {
            const ruko = rand() < 0.4
            const floors = ruko ? 3 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 6)
            const w = lot * (ruko ? 0.8 + rand() * 0.1 : 0.6 + rand() * 0.3)
            const d = lot * (ruko ? 0.55 + rand() * 0.15 : 0.6 + rand() * 0.3)
            const m = buildingMesh(ruko ? 'ruko' : 'office', floors, w, d, rand, sj === 0 ? -1 : 1)
            m.position.set(cx, 0, cz)
            place(scene, out, m, 'building', true)
          } else if (roll < 0.64) {
            const floors = 9 + Math.floor(rand() * 7)
            const w = lot * (0.7 + rand() * 0.2)
            const d = lot * (0.6 + rand() * 0.15)
            const m = buildingMesh('apartment', floors, w, d, rand, 1)
            m.position.set(cx, 0, cz)
            place(scene, out, m, 'apartment', true)
          } else if (roll < 0.78) {
            // small parking lot: cars nose-to-road side by side
            const gap = CAR_SIZE.width + 0.8
            const n = 2 + Math.floor(rand() * 2)
            const stalls: number[] = []
            for (let k = 0; k <= n; k++) stalls.push(cx + (k - n / 2) * gap)
            parkingPad(extras, cx, cz, lot - 0.4, lot - 0.4, stalls)
            for (let k = 0; k < n; k++) {
              if (rand() < 0.15) continue // an empty stall
              const car = carMesh(rand)
              car.position.set(cx + (k - (n - 1) / 2) * gap, 0, cz)
              car.rotation.y = Math.PI / 2 + (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.08
              if (!clearOfSpawn(car.position.x, car.position.z)) continue
              place(scene, out, car, 'car', true)
            }
          } else {
            // small park: trees and a bench
            const n = 1 + Math.floor(rand() * 3)
            for (let k = 0; k < n; k++) {
              const t = treeMesh(rand)
              const spread = lot / 2 - 2.5
              t.position.set(cx + (rand() * 2 - 1) * spread, 0, cz + (rand() * 2 - 1) * spread)
              place(scene, out, t, 'tree', true)
            }
            if (rand() < 0.7) prop(benchMesh(), 'bench', cx, cz + lot / 2 - 0.8, Math.PI)
          }
        }
      }
      // street furniture on the sidewalks around this block
      const xa = (roads[bi] + roads[bi + 1]) / 2
      const za = (roads[bj] + roads[bj + 1]) / 2
      const off = (rand() - 0.5) * 8
      prop(lampMesh(), 'lamp', xa + off, roads[bj] + kerbLine, Math.PI) // arm towards -z (road)
      prop(lampMesh(), 'lamp', xa - off, roads[bj + 1] - kerbLine, 0)
      prop(lampMesh(), 'lamp', roads[bi] + kerbLine, za + off, -Math.PI / 2)
      if (rand() < 0.6) prop(hydrantMesh(), 'hydrant', roads[bi + 1] - kerbLine, za - 8 + rand() * 4)
      if (rand() < 0.35) prop(benchMesh(), 'bench', roads[bi + 1] - kerbLine - 0.1, za + 6, Math.PI / 2)
    }
  }
  const ground = groundMesh(roads, extras)
  ground.userData.kind = 'ground'
  ground.updateMatrixWorld()
  scene.add(ground)
  out.unshift({ mesh: ground, cuttable: false, dynamic: false })
  return out
}
