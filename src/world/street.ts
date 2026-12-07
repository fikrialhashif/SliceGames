import * as THREE from 'three'
import type { MapId } from '../settings'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CITY_SIZE, ROAD_WIDTH, SIDEWALK_WIDTH } from '../config'

const flat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, ...extra })

// Ground pieces are boxes/quads with exact per-face normals already. flatShading
// derives normals from screen derivatives, which turn NaN (black) on faces seen
// exactly edge-on, such as a kerb side when the eye is in its plane.
const smooth = (color: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color })
const GRASS = smooth(0x9cc472)
const ROAD = smooth(0x4a4a52)
const SIDEWALK = smooth(0xc9c4ba)
const MARKING = smooth(0xf4f4ee)
const METAL = flat(0x3d4148, { roughness: 0.5, metalness: 0.3 })
const LAMP_HEAD = flat(0xfff2cc, { emissive: 0xffd27a, emissiveIntensity: 1.3 })
const WOOD = flat(0xb07a48)
const HYDRANT = flat(0xd23c2c)
const GLASS = flat(0x2b3440, { roughness: 0.25, metalness: 0.2 })
const TYRE = flat(0x1e1e22)
/** Night-city versions: dark wet asphalt, slate plazas, glowing cyan road lines, neon lamp heads. */
const NEON_GROUND = {
  grass: smooth(0x23252f),
  road: Object.assign(smooth(0x1e1f27), { roughness: 0.4, metalness: 0.25 }),
  sidewalk: smooth(0x3a3c4a),
  marking: new THREE.MeshStandardMaterial({ color: 0x1d6f8a, emissive: 0x0e8fc0, emissiveIntensity: 0.55 }),
}
const NEON_LAMP_HEADS = [0xff3cd2, 0x2ee6ff, 0xa66bff].map((c) => flat(0xffffff, { emissive: c, emissiveIntensity: 2.2 }))

const CAR_COLORS = [0xd94a3d, 0x3b6fd9, 0xf2f2f2, 0x2d2d2d, 0xf2c23d, 0x5fb36b, 0x9aa3ad, 0xe07a2f].map((c) =>
  flat(c, { roughness: 0.35, metalness: 0.2 }),
)

/** Kerb height of the raised sidewalk / block plate (m). */
export const KERB = 0.15
const MARK_Y = 0.025

const nonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
/** Box standing on y (bottom at y). */
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  nonIdx(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z))
/** Flat rectangle facing up, w along x, d along z. */
const quad = (w: number, d: number, x: number, y: number, z: number) =>
  nonIdx(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z))
const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(nonIdx))!

/** Extra flat pieces a lot adds to the ground (parking pads). */
export interface GroundExtras {
  pads: THREE.BufferGeometry[]
  marks: THREE.BufferGeometry[]
}
export const newGroundExtras = (): GroundExtras => ({ pads: [], marks: [] })

/** Asphalt parking pad with white stall lines, on top of a block plate. */
export function parkingPad(extras: GroundExtras, cx: number, cz: number, w: number, d: number, stalls: number[]): void {
  extras.pads.push(quad(w, d, cx, KERB + 0.012, cz))
  for (const x of stalls) extras.marks.push(quad(0.12, d * 0.8, x, KERB + 0.02, cz))
}

/**
 * Ground: grass base, road strips, a raised kerb plate per block with grass on
 * top (the border left is the sidewalk), dashed centre lines and zebra crossings.
 * Groups: 0 grass, 1 road, 2 sidewalk, 3 marking.
 */
export function groundMesh(roads: number[], extras: GroundExtras = newGroundExtras(), theme: MapId = 'senja'): THREE.Mesh {
  const half = CITY_SIZE / 2
  const rh = ROAD_WIDTH / 2
  const grass: THREE.BufferGeometry[] = [nonIdx(new THREE.BoxGeometry(CITY_SIZE, 0.2, CITY_SIZE).translate(0, -0.1, 0))]
  const road: THREE.BufferGeometry[] = [...extras.pads]
  const walk: THREE.BufferGeometry[] = []
  const marks: THREE.BufferGeometry[] = [...extras.marks]
  for (const c of roads) {
    road.push(slab(ROAD_WIDTH, 0.02, CITY_SIZE, c, 0, 0), slab(CITY_SIZE, 0.02, ROAD_WIDTH, 0, 0.001, c))
  }
  for (let i = 0; i < roads.length - 1; i++) {
    for (let j = 0; j < roads.length - 1; j++) {
      const x0 = roads[i] + rh
      const x1 = roads[i + 1] - rh
      const z0 = roads[j] + rh
      const z1 = roads[j + 1] - rh
      walk.push(slab(x1 - x0, KERB, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2))
      const s = SIDEWALK_WIDTH
      grass.push(slab(x1 - x0 - 2 * s, 0.01, z1 - z0 - 2 * s, (x0 + x1) / 2, KERB - 0.005, (z0 + z1) / 2))
    }
  }
  const nearCross = (v: number) => roads.some((r) => Math.abs(v - r) < rh + 4)
  // dashed centre lines
  for (const c of roads) {
    for (let t = -half + 3; t < half - 3; t += 6) {
      if (nearCross(t - 1.25) || nearCross(t + 1.25)) continue
      marks.push(quad(0.18, 2.5, c, MARK_Y, t), quad(2.5, 0.18, t, MARK_Y, c))
    }
  }
  // zebra crossings on every approach that stays inside the map
  const STRIPE = 0.5
  const LEN = 3
  const at = rh + 0.5 + LEN / 2
  for (const rx of roads) {
    for (const rz of roads) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cx = rx + dx * at
        const cz = rz + dz * at
        if (Math.abs(cx) + LEN > half || Math.abs(cz) + LEN > half) continue
        for (let k = -rh + 0.6; k <= rh - 0.6 + 1e-6; k += 0.95) {
          if (dx !== 0) marks.push(quad(LEN, STRIPE, cx, MARK_Y, rz + k))
          else marks.push(quad(STRIPE, LEN, rx + k, MARK_Y, cz))
        }
      }
    }
  }
  const look = theme === 'neon' ? NEON_GROUND : { grass: GRASS, road: ROAD, sidewalk: SIDEWALK, marking: MARKING }
  return new THREE.Mesh(mergeGeometries([merged(grass), merged(road), merged(walk), merged(marks)], true)!, [
    look.grass,
    look.road,
    look.sidewalk,
    look.marking,
  ])
}

/**
 * Street lamp ~5.2 m tall; its arm points along +z (rotate the mesh to aim it at the road).
 * The neon city's lamps glow pink, cyan or violet (`variant`).
 */
export function lampMesh(theme: MapId = 'senja', variant = 0): THREE.Mesh {
  const h = 5
  const pole = merged([
    new THREE.CylinderGeometry(0.08, 0.13, h, 6).translate(0, h / 2, 0),
    slab(0.28, 0.35, 0.28, 0, 0, 0),
    slab(0.08, 0.08, 0.85, 0, h - 0.12, 0.4),
  ])
  const head = merged([slab(0.3, 0.16, 0.5, 0, h - 0.24, 0.72)])
  const lit = theme === 'neon' ? NEON_LAMP_HEADS[Math.abs(variant) % NEON_LAMP_HEADS.length] : LAMP_HEAD
  return new THREE.Mesh(mergeGeometries([pole, head], true)!, [METAL, lit])
}

/** Park bench, ~0.95 m tall, 1.6 m long along x, backrest towards -z. */
export function benchMesh(): THREE.Mesh {
  const wood = merged([slab(1.6, 0.08, 0.46, 0, 0.42, 0.02), slab(1.6, 0.36, 0.06, 0, 0.58, -0.2)])
  const metal = merged([slab(0.08, 0.42, 0.42, -0.65, 0, 0), slab(0.08, 0.42, 0.42, 0.65, 0, 0), slab(0.06, 0.95, 0.06, -0.65, 0, -0.2), slab(0.06, 0.95, 0.06, 0.65, 0, -0.2)])
  return new THREE.Mesh(mergeGeometries([wood, metal], true)!, [WOOD, METAL])
}

/** Fire hydrant, ~0.8 m tall. */
export function hydrantMesh(): THREE.Mesh {
  const red = merged([
    new THREE.CylinderGeometry(0.14, 0.16, 0.55, 8).translate(0, 0.275 + 0.08, 0),
    new THREE.ConeGeometry(0.17, 0.2, 8).translate(0, 0.63 + 0.1, 0),
    slab(0.42, 0.1, 0.1, 0, 0.42, 0),
  ])
  const metal = merged([slab(0.36, 0.08, 0.36, 0, 0, 0), slab(0.06, 0.08, 0.06, 0, 0.82, 0)])
  return new THREE.Mesh(mergeGeometries([red, metal], true)!, [HYDRANT, METAL])
}

/** Car length (x), width (z) and height in metres. */
export const CAR_SIZE = { length: 4.2, width: 1.8, height: 1.62 }

/** Low-poly car, nose along +x, wheels on y=0. Groups: body colour, glass, tyres. */
export function carMesh(rand: () => number): THREE.Mesh {
  const { length: L, width: W } = CAR_SIZE
  const body = merged([slab(L, 0.62, W, 0, 0.3, 0), slab(2.2, 0.08, W - 0.22, -0.25, 1.52, 0)])
  const glass = merged([slab(2.3, 0.62, W - 0.18, -0.25, 0.9, 0)])
  const wheels: THREE.BufferGeometry[] = []
  for (const x of [-1.35, 1.35]) {
    for (const z of [-(W / 2 - 0.12), W / 2 - 0.12]) {
      wheels.push(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10).rotateX(Math.PI / 2).translate(x, 0.34, z))
    }
  }
  const color = CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]
  return new THREE.Mesh(mergeGeometries([body, glass, merged(wheels)], true)!, [color, GLASS, TYRE])
}
