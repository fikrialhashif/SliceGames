import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Cuttable } from '../types'
import { mulberry32 } from './city'

/** Reruntuhan Rune: an old stone city in a misty valley, overgrown, with rune gates the enemies rise from. */

export type RuinType = 'pillar' | 'arch' | 'wall' | 'tower' | 'obelisk' | 'tree' | 'rock'
export interface RuinSlot {
  type: RuinType
  x: number
  z: number
  rotY: number
  /** height (m) or size, by type */
  h: number
  /** missing its top: a broken pillar, a fallen lintel, a crumbled wall end */
  broken: boolean
}

const GATE_R = 42
/** Where enemies rise: six gates on the ring, the first straight ahead (the boss's). */
export const RUIN_GATES: { x: number; z: number; yaw: number }[] = Array.from({ length: 6 }, (_, i) => {
  const a = (i * Math.PI) / 3
  const x = Math.round(Math.sin(a) * GATE_R * 100) / 100
  const z = Math.round(-Math.cos(a) * GATE_R * 100) / 100
  // Facing the plaza.
  return { x, z, yaw: Math.atan2(-x, -z) }
})

const PATH_HALF = 3.2

/** Clear of the spawn and of every gate's path into the plaza. */
function clear(x: number, z: number, margin = 0): boolean {
  if (Math.hypot(x, z) <= 12 + margin) return false
  for (const g of RUIN_GATES) {
    const len = Math.hypot(g.x, g.z)
    const along = (x * g.x + z * g.z) / len
    const off = Math.abs(x * g.z - z * g.x) / len
    if (along > 10 - margin && along < len + 2 + margin && off <= PATH_HALF + margin) return false
  }
  return true
}

const round = (v: number) => Math.round(v * 100) / 100

export function ruinsLayout(seed: number): RuinSlot[] {
  const rand = mulberry32(seed + 101)
  const out: RuinSlot[] = []
  const at = (type: RuinType, r: number, a: number, h: number, broken: boolean, rotY = -a, margin = 0) => {
    const x = round(Math.sin(a) * r)
    const z = round(-Math.cos(a) * r)
    if (!clear(x, z, margin)) return
    if (out.some((s) => Math.hypot(s.x - x, s.z - z) < (type === 'tree' || type === 'rock' ? 4 : 3))) return
    out.push({ type, x, z, rotY: round(rotY), h: round(h), broken })
  }
  // A colonnade around the plaza: some whole, some snapped off.
  for (let i = 0; i < 16; i++) at('pillar', 25, (i / 16) * Math.PI * 2 + 0.1, 6 + rand() * 4, rand() < 0.4, 0, 1)
  // Rune obelisks and arches between the paths.
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3
    at('obelisk', 47, a, 9 + rand() * 3, false)
    at('arch', 36, a + 0.22, 7, rand() < 0.35, -a + Math.PI / 2, 4)
    at('arch', 36, a - 0.22, 7, rand() < 0.35, -a + Math.PI / 2, 4)
  }
  // The old city wall, in pieces.
  for (let i = 0; i < 22; i++) if (rand() > 0.25) at('wall', 78 + rand() * 4, (i / 22) * Math.PI * 2, 3 + rand() * 3.5, rand() < 0.5, -(i / 22) * Math.PI * 2 + Math.PI / 2, 5)
  // Watchtowers beyond it.
  for (let i = 0; i < 5; i++) at('tower', 96 + rand() * 10, ((i + 0.5) / 5) * Math.PI * 2 + rand() * 0.3, 16 + rand() * 6, rand() < 0.3, rand() * 6)
  // Gnarled trees and boulders everywhere else.
  for (let i = 0; i < 90 && out.filter((s) => s.type === 'tree').length < 34; i++) {
    const r = 30 + rand() * 85
    at('tree', r, rand() * Math.PI * 2, 6 + rand() * 4, false, rand() * 6, 1)
  }
  for (let i = 0; i < 40 && out.filter((s) => s.type === 'rock').length < 18; i++) at('rock', 16 + rand() * 95, rand() * Math.PI * 2, 0.8 + rand() * 1.6, false, rand() * 6, 0.5)
  return out
}

const nonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
const join = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(nonIdx))!
const groups = (...parts: THREE.BufferGeometry[][]) => mergeGeometries(parts.filter((p) => p.length).map(join), true)!

const STONE = new THREE.MeshStandardMaterial({ color: 0xa39d8f, roughness: 0.95, flatShading: true })
const DARK = new THREE.MeshStandardMaterial({ color: 0x6f6c63, roughness: 0.95, flatShading: true })
const MOSS = new THREE.MeshStandardMaterial({ color: 0x5b7a42, roughness: 1, flatShading: true })
const BARK = new THREE.MeshStandardMaterial({ color: 0x4a3b30, roughness: 0.95, flatShading: true })
const LEAF = new THREE.MeshStandardMaterial({ color: 0x3f6a45, roughness: 0.9, flatShading: true })
export const RUNE_GLOW = new THREE.MeshStandardMaterial({ color: 0x0f2a26, emissive: 0x4dffd2, emissiveIntensity: 1.6, roughness: 0.4 })
const GRASS = new THREE.MeshStandardMaterial({ color: 0x5d7250, roughness: 1 })
const PAVE = new THREE.MeshStandardMaterial({ color: 0x8c877b, roughness: 0.95 })

function pillarMesh(s: RuinSlot): THREE.Mesh {
  const h = s.broken ? s.h * 0.55 : s.h
  const stone = [new THREE.BoxGeometry(2.6, 0.6, 2.6).translate(0, 0.3, 0), new THREE.CylinderGeometry(0.85, 1, h, 10).translate(0, 0.6 + h / 2, 0)]
  if (!s.broken) stone.push(new THREE.BoxGeometry(2.4, 0.6, 2.4).translate(0, 0.9 + h, 0))
  else stone.push(new THREE.CylinderGeometry(0.2, 0.85, 0.9, 10).translate(0, 1.05 + h, 0))
  const moss = [new THREE.CylinderGeometry(1.05, 1.12, 1.1, 10).translate(0, 1.1, 0)]
  return new THREE.Mesh(groups(stone, moss), [STONE, MOSS])
}

function obeliskMesh(s: RuinSlot): THREE.Mesh {
  const stone = [new THREE.BoxGeometry(2.8, 0.8, 2.8).translate(0, 0.4, 0), new THREE.CylinderGeometry(0.6, 1.1, s.h, 4).rotateY(Math.PI / 4).translate(0, 0.8 + s.h / 2, 0), new THREE.ConeGeometry(0.85, 1.2, 4).rotateY(Math.PI / 4).translate(0, 1.4 + s.h, 0)]
  const glyphs = [0.3, 0.55, 0.78].map((k) => new THREE.CylinderGeometry(1.08 - 0.5 * k, 1.1 - 0.5 * k, 0.22, 4).rotateY(Math.PI / 4).translate(0, 0.8 + s.h * k, 0))
  const moss = [new THREE.BoxGeometry(2.9, 0.3, 2.9).translate(0, 0.85, 0)]
  return new THREE.Mesh(groups(stone, glyphs, moss), [DARK, RUNE_GLOW, MOSS])
}

function archMesh(s: RuinSlot): THREE.Mesh {
  const post = (x: number) => new THREE.BoxGeometry(1.4, s.h, 1.6).translate(x, s.h / 2, 0)
  const stone = [post(-3), post(3)]
  if (!s.broken) stone.push(new THREE.BoxGeometry(8.2, 1.3, 1.8).translate(0, s.h + 0.65, 0), new THREE.BoxGeometry(2, 0.7, 1.9).translate(0, s.h + 1.6, 0))
  else stone.push(new THREE.BoxGeometry(3.4, 1.3, 1.8).translate(-2.4, s.h + 0.65, 0))
  const moss = [new THREE.BoxGeometry(1.5, 0.8, 1.7).translate(-3, 0.4, 0), new THREE.BoxGeometry(1.5, 0.8, 1.7).translate(3, 0.4, 0)]
  return new THREE.Mesh(groups(stone, moss), [STONE, MOSS])
}

function wallMesh(s: RuinSlot): THREE.Mesh {
  const len = 11
  const stone = [new THREE.BoxGeometry(len, s.h, 1.6).translate(0, s.h / 2, 0)]
  // Crenels along the top, the broken end stepped down.
  for (let i = 0; i < 5; i++) {
    const x = -len / 2 + 1 + i * 2.2
    if (s.broken && i >= 3) continue
    stone.push(new THREE.BoxGeometry(1.2, 0.9, 1.7).translate(x, s.h + 0.45, 0))
  }
  if (s.broken) stone.push(new THREE.BoxGeometry(3, s.h * 0.4, 1.7).translate(len / 2 + 1.5, s.h * 0.2, 0))
  const moss = [new THREE.BoxGeometry(len + 0.1, 0.6, 1.7).translate(0, 0.3, 0)]
  return new THREE.Mesh(groups(stone, moss), [DARK, MOSS])
}

function towerMesh(s: RuinSlot): THREE.Mesh {
  const h = s.broken ? s.h * 0.7 : s.h
  const stone: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(3, 3.5, h, 12).translate(0, h / 2, 0)]
  if (!s.broken) {
    stone.push(new THREE.CylinderGeometry(3.6, 3.2, 1.2, 12).translate(0, h + 0.6, 0))
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      stone.push(new THREE.BoxGeometry(1, 1, 0.8).rotateY(-a).translate(Math.sin(a) * 3.3, h + 1.7, Math.cos(a) * 3.3))
    }
  }
  const slits = [0.35, 0.6, 0.82].filter((k) => k * s.h < h - 1).map((k, i) => new THREE.BoxGeometry(0.4, 1.4, 0.4).translate(Math.sin(i * 2.1) * 3.05, k * s.h, Math.cos(i * 2.1) * 3.05))
  const moss = [new THREE.CylinderGeometry(3.55, 3.6, 1.6, 12).translate(0, 0.8, 0)]
  return new THREE.Mesh(groups(stone, slits, moss), [STONE, DARK, MOSS])
}

function treeMesh(s: RuinSlot, rand: () => number): THREE.Mesh {
  const lean = (rand() - 0.5) * 0.5
  const trunk = [new THREE.CylinderGeometry(0.35, 0.6, s.h * 0.55, 7).translate(0, s.h * 0.275, 0), new THREE.CylinderGeometry(0.22, 0.35, s.h * 0.35, 6).rotateZ(lean).translate(-lean * s.h * 0.17, s.h * 0.72, 0)]
  const crowns = [0, 1, 2].map((i) => {
    const g = new THREE.IcosahedronGeometry(1.6 + rand() * 1.2, 0)
    return g.translate(Math.sin(i * 2.4) * 1.4 - lean * s.h * 0.35, s.h * (0.82 + 0.1 * (i % 2)), Math.cos(i * 2.4) * 1.4)
  })
  return new THREE.Mesh(groups(trunk, crowns), [BARK, LEAF])
}

function rockMesh(s: RuinSlot, rand: () => number): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(s.h, 0).scale(1 + rand() * 0.5, 0.7, 1).translate(0, s.h * 0.45, 0)
  const moss = new THREE.IcosahedronGeometry(s.h * 0.75, 0).scale(1.2, 0.25, 1.1).translate(0, s.h * 0.85, 0)
  return new THREE.Mesh(groups([g], [moss]), [DARK, MOSS])
}

/** Grass valley floor with a paved plaza and worn paths out to each gate. Groups: 0 grass, 1 paving. */
function groundMesh(): THREE.Mesh {
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2)
  const grass = [new THREE.BoxGeometry(420, 0.2, 420).translate(0, -0.1, 0)]
  const pave = [flat(new THREE.CircleGeometry(21, 40)).translate(0, 0.01, 0)]
  for (const g of RUIN_GATES) {
    const len = Math.hypot(g.x, g.z)
    pave.push(flat(new THREE.PlaneGeometry(PATH_HALF * 1.6, len)).rotateY(Math.atan2(g.x, g.z)).translate(g.x / 2, 0.012, g.z / 2))
    pave.push(flat(new THREE.CircleGeometry(5, 20)).translate(g.x, 0.013, g.z))
  }
  const m = new THREE.Mesh(groups(grass, pave), [GRASS, PAVE])
  m.userData.kind = 'ground'
  m.receiveShadow = true
  m.updateMatrixWorld()
  return m
}

/** The six rune gates (scenery: they stay standing so enemies always have somewhere to rise). */
function gatesGroup(): THREE.Group {
  const out = new THREE.Group()
  out.name = 'rune-gates'
  const stone = join([new THREE.BoxGeometry(1.3, 6.5, 1.3).translate(-2.8, 3.25, 0), new THREE.BoxGeometry(1.3, 6.5, 1.3).translate(2.8, 3.25, 0), new THREE.BoxGeometry(7.4, 1.1, 1.6).translate(0, 7, 0)])
  const ring = new THREE.TorusGeometry(2.1, 0.16, 8, 32).translate(0, 3.4, 0)
  const disc = new THREE.CircleGeometry(4.2, 32).rotateX(-Math.PI / 2).translate(0, 0.03, 0)
  const veil = new THREE.MeshBasicMaterial({ color: 0x4dffd2, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })
  for (const g of RUIN_GATES) {
    const gate = new THREE.Group()
    gate.add(new THREE.Mesh(stone, DARK), new THREE.Mesh(ring, RUNE_GLOW), new THREE.Mesh(disc, veil))
    gate.position.set(g.x, 0, g.z)
    gate.rotation.y = g.yaw
    out.add(gate)
  }
  return out
}

/** Build Reruntuhan Rune into `scene`: ground first, then every ruin (cuttable). */
export function generateRuins(seed: number, scene: THREE.Scene): Cuttable[] {
  const rand = mulberry32(seed + 202)
  const ground = groundMesh()
  scene.add(ground, gatesGroup())
  const out: Cuttable[] = [{ mesh: ground, cuttable: false, dynamic: false }]
  for (const s of ruinsLayout(seed)) {
    const mesh =
      s.type === 'pillar' ? pillarMesh(s) : s.type === 'obelisk' ? obeliskMesh(s) : s.type === 'arch' ? archMesh(s) : s.type === 'wall' ? wallMesh(s) : s.type === 'tower' ? towerMesh(s) : s.type === 'tree' ? treeMesh(s, rand) : rockMesh(s, rand)
    mesh.position.set(s.x, 0, s.z)
    mesh.rotation.y = s.rotY
    mesh.userData.kind = s.type === 'tree' ? 'tree' : s.type === 'rock' ? 'prop' : 'building'
    mesh.userData.ruin = s.type
    mesh.updateMatrixWorld()
    scene.add(mesh)
    out.push({ mesh, cuttable: true, dynamic: false })
  }
  return out
}
