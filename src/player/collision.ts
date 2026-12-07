import * as THREE from 'three'
import type { Cuttable } from '../types'

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number }

const TRUNK_HALF = 0.35

/** Push a circle (player) of `radius` at p out of every rectangle on the ground plane. */
export function collide(p: { x: number; z: number }, radius: number, rects: Rect[]): { x: number; z: number } {
  let { x, z } = p
  for (const r of rects) {
    const cx = Math.min(Math.max(x, r.minX), r.maxX)
    const cz = Math.min(Math.max(z, r.minZ), r.maxZ)
    const dx = x - cx
    const dz = z - cz
    const d2 = dx * dx + dz * dz
    if (d2 >= radius * radius) continue
    if (d2 > 1e-12) {
      const d = Math.sqrt(d2)
      x = cx + (dx / d) * radius
      z = cz + (dz / d) * radius
    } else {
      // Centre inside the rectangle: leave by the nearest side.
      const exits = [
        { d: x - r.minX, x: r.minX - radius, z },
        { d: r.maxX - x, x: r.maxX + radius, z },
        { d: z - r.minZ, x, z: r.minZ - radius },
        { d: r.maxZ - z, x, z: r.maxZ + radius },
      ].sort((a, b) => a.d - b.d)
      x = exits[0].x
      z = exits[0].z
    }
  }
  return { x, z }
}

const box = new THREE.Box3()

/** Ground-plane rectangles the player can't walk through: static buildings, parked cars and tree trunks. */
export function obstacleBoxes(objects: Cuttable[]): Rect[] {
  const out: Rect[] = []
  for (const o of objects) {
    if (!o.cuttable || o.dynamic || o.mesh.userData.moving) continue
    const kind = o.mesh.userData.kind
    if (kind === 'tree') {
      const { x, z } = o.mesh.position
      out.push({ minX: x - TRUNK_HALF, maxX: x + TRUNK_HALF, minZ: z - TRUNK_HALF, maxZ: z + TRUNK_HALF })
    } else if (kind === 'building' || kind === 'apartment' || kind === 'car') {
      box.setFromObject(o.mesh)
      out.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z })
    }
  }
  return out
}
