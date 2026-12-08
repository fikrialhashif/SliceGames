import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Cuttable } from '../types'

/** Side of the square training plaza (m). */
export const ARENA_SIZE = 140
/** Seconds a knocked-down target stays gone before a fresh one stands in its place. */
export const REFILL_S = 4

export type TargetType = 'block' | 'dummy' | 'pillar'
export interface ArenaSlot {
  type: TargetType
  x: number
  z: number
  rotY: number
}

/** Rings of targets around the spawn: blocks close by, dummies further, tall pillars at the edge. */
export function arenaLayout(): ArenaSlot[] {
  const ring = (type: TargetType, n: number, r: number, phase: number): ArenaSlot[] =>
    Array.from({ length: n }, (_, i) => {
      const a = phase + (i / n) * Math.PI * 2
      return { type, x: Math.round(Math.sin(a) * r * 100) / 100, z: Math.round(-Math.cos(a) * r * 100) / 100, rotY: -a }
    })
  return [...ring('block', 8, 14, 0), ...ring('dummy', 8, 24, Math.PI / 8), ...ring('pillar', 6, 38, 0)]
}

const nonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
const join = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(nonIdx))!

const BLOCK = new THREE.MeshStandardMaterial({ color: 0xe9a15a, roughness: 0.75 })
const STRIPE = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, roughness: 0.6 })
const DUMMY = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.9 })
const POST = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.85 })
const PILLAR = new THREE.MeshStandardMaterial({ color: 0xbfc6d1, roughness: 0.7 })
const BAND = new THREE.MeshStandardMaterial({ color: 0x4fb3c8, roughness: 0.5, emissive: 0x1d5866, emissiveIntensity: 0.4 })
const PLAZA = new THREE.MeshStandardMaterial({ color: 0x9a9490, roughness: 0.95 })
const LINE = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.8 })

function blockMesh(): THREE.Mesh {
  const body = join([new THREE.BoxGeometry(1.6, 1.6, 1.6).translate(0, 0.8, 0), new THREE.BoxGeometry(1.1, 1.1, 1.1).translate(0, 2.15, 0)])
  const bands = join([new THREE.BoxGeometry(1.64, 0.18, 1.64).translate(0, 0.8, 0), new THREE.BoxGeometry(1.14, 0.14, 1.14).translate(0, 2.15, 0)])
  return new THREE.Mesh(mergeGeometries([body, bands], true)!, [BLOCK, STRIPE])
}

function dummyMesh(): THREE.Mesh {
  const body = join([
    new THREE.CylinderGeometry(0.45, 0.55, 1.5, 10).translate(0, 1.55, 0),
    new THREE.SphereGeometry(0.38, 10, 8).translate(0, 2.7, 0),
    new THREE.CylinderGeometry(0.14, 0.14, 1.9, 6).rotateZ(Math.PI / 2).translate(0, 1.95, 0),
  ])
  const post = join([new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6).translate(0, 0.45, 0), new THREE.CylinderGeometry(0.6, 0.7, 0.12, 10).translate(0, 0.06, 0)])
  return new THREE.Mesh(mergeGeometries([body, post], true)!, [DUMMY, POST])
}

function pillarMesh(): THREE.Mesh {
  const shaft = join([new THREE.CylinderGeometry(1.1, 1.3, 11, 8).translate(0, 5.5, 0), new THREE.BoxGeometry(3, 0.6, 3).translate(0, 0.3, 0)])
  const bands = join([1, 2, 3].map((k) => new THREE.CylinderGeometry(1.2, 1.2, 0.3, 8).translate(0, k * 2.9, 0)))
  return new THREE.Mesh(mergeGeometries([shaft, bands], true)!, [PILLAR, BAND])
}

/** A fresh target standing in `slot`. */
export function arenaTarget(slot: ArenaSlot): Cuttable {
  const mesh = slot.type === 'block' ? blockMesh() : slot.type === 'dummy' ? dummyMesh() : pillarMesh()
  mesh.position.set(slot.x, 0, slot.z)
  mesh.rotation.y = slot.rotY
  mesh.userData.kind = slot.type === 'pillar' ? 'building' : 'prop'
  mesh.userData.arena = slot.type
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.updateMatrixWorld()
  return { mesh, cuttable: true, dynamic: false }
}

/** Paved plaza with painted rings and a cross through the centre. Groups: 0 paving, 1 paint. */
function plazaMesh(): THREE.Mesh {
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2)
  const paving = join([new THREE.BoxGeometry(ARENA_SIZE, 0.2, ARENA_SIZE).translate(0, -0.1, 0)])
  const lines = join([
    ...[6, 14, 24, 38].map((r) => flat(new THREE.RingGeometry(r - 0.15, r + 0.15, 64)).translate(0, 0.01, 0)),
    flat(new THREE.PlaneGeometry(0.25, ARENA_SIZE - 10)).translate(0, 0.01, 0),
    flat(new THREE.PlaneGeometry(ARENA_SIZE - 10, 0.25)).translate(0, 0.01, 0),
    ...[-1, 1].flatMap((s) => [
      flat(new THREE.PlaneGeometry(ARENA_SIZE - 6, 0.3)).translate(0, 0.01, (s * (ARENA_SIZE - 6)) / 2),
      flat(new THREE.PlaneGeometry(0.3, ARENA_SIZE - 6)).translate((s * (ARENA_SIZE - 6)) / 2, 0.01, 0),
    ]),
  ])
  const m = new THREE.Mesh(mergeGeometries([paving, lines], true)!, [PLAZA, LINE])
  m.userData.kind = 'ground'
  m.receiveShadow = true
  m.updateMatrixWorld()
  return m
}

/** Build the training plaza into `scene`: ground first, then every target. */
export function buildArena(scene: THREE.Scene): Cuttable[] {
  const ground = plazaMesh()
  scene.add(ground)
  const out: Cuttable[] = [{ mesh: ground, cuttable: false, dynamic: false }]
  for (const slot of arenaLayout()) {
    const o = arenaTarget(slot)
    scene.add(o.mesh)
    out.push(o)
  }
  return out
}

/** Tracks which slots are empty and says when each should be refilled. */
export class Refill {
  private downSince: (number | null)[]

  constructor(n: number) {
    this.downSince = Array.from({ length: n }, () => null)
  }

  /** `standing[i]`: slot i's target is still up. Returns the slots to refill now. */
  update(t: number, standing: readonly boolean[]): number[] {
    const out: number[] = []
    standing.forEach((up, i) => {
      if (up) {
        this.downSince[i] = null
        return
      }
      const since = (this.downSince[i] ??= t)
      if (t - since >= REFILL_S) {
        out.push(i)
        this.downSince[i] = null
      }
    })
    return out
  }
}
