import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CITY_SIZE, FLOOR_HEIGHT, LOT_MARGIN, ROAD_SPACING, ROAD_WIDTH } from '../config'
import type { Cuttable } from '../types'

export type CityKind = 'ground' | 'building' | 'apartment' | 'tree'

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

const BUILDING_COLORS = [0xe8d5b7, 0xd9a07b, 0xc9c1b6, 0xb7c9d9, 0xe3c86f, 0xa6c48a].map(flat)
const APARTMENT_COLORS = [0x7d8a99, 0x8a7a6d, 0x6f7f7a, 0x8c8c9e].map(flat)
const TRUNK = flat(0x7a5230)
const CROWNS = [0x4f9a4a, 0x3f8a5a, 0x6aa84f].map(flat)
const GRASS = flat(0x9cc472)
const ROAD = flat(0x4a4a52)

function place(scene: THREE.Scene, out: Cuttable[], mesh: THREE.Mesh, kind: CityKind, cuttable: boolean) {
  mesh.userData.kind = kind
  mesh.updateMatrixWorld()
  scene.add(mesh)
  out.push({ mesh, cuttable, dynamic: false })
}

function box(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)
}

/** Grass square with road strips on top, merged into one mesh (2 material groups). */
function groundMesh(roadCentres: number[]): THREE.Mesh {
  const grass = new THREE.BoxGeometry(CITY_SIZE, 0.2, CITY_SIZE).translate(0, -0.1, 0)
  const strips: THREE.BufferGeometry[] = []
  for (const c of roadCentres) {
    strips.push(new THREE.BoxGeometry(ROAD_WIDTH, 0.02, CITY_SIZE).translate(c, 0.01, 0))
    strips.push(new THREE.BoxGeometry(CITY_SIZE, 0.02, ROAD_WIDTH).translate(0, 0.011, c))
  }
  const roads = mergeGeometries(strips)!
  return new THREE.Mesh(mergeGeometries([grass, roads], true)!, [GRASS, ROAD])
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
  const half = CITY_SIZE / 2
  const roads: number[] = []
  for (let c = -Math.floor(half / ROAD_SPACING) * ROAD_SPACING; c <= half; c += ROAD_SPACING) roads.push(c)

  place(scene, out, groundMesh(roads), 'ground', false)

  const inset = ROAD_WIDTH / 2 + LOT_MARGIN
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
          if (roll < 0.45) {
            const floors = 3 + Math.floor(rand() * 6)
            const w = lot * (0.6 + rand() * 0.3)
            const d = lot * (0.6 + rand() * 0.3)
            const m = new THREE.Mesh(box(w, floors * FLOOR_HEIGHT, d), BUILDING_COLORS[Math.floor(rand() * BUILDING_COLORS.length)])
            m.position.set(cx, 0, cz)
            place(scene, out, m, 'building', true)
          } else if (roll < 0.7) {
            const floors = 9 + Math.floor(rand() * 7)
            const w = lot * (0.7 + rand() * 0.25)
            const d = lot * (0.7 + rand() * 0.25)
            const m = new THREE.Mesh(box(w, floors * FLOOR_HEIGHT, d), APARTMENT_COLORS[Math.floor(rand() * APARTMENT_COLORS.length)])
            m.position.set(cx, 0, cz)
            place(scene, out, m, 'apartment', true)
          } else {
            const n = 1 + Math.floor(rand() * 3)
            for (let k = 0; k < n; k++) {
              const t = treeMesh(rand)
              const spread = lot / 2 - 2.5
              t.position.set(cx + (rand() * 2 - 1) * spread, 0, cz + (rand() * 2 - 1) * spread)
              place(scene, out, t, 'tree', true)
            }
          }
        }
      }
    }
  }
  return out
}
