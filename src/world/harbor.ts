import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CITY_SIZE } from '../config'
import type { Cuttable } from '../types'

// Kota Pelabuhan: the sea along the north edge of the city (−z), its quay, cranes, ships and lighthouse.

/** z of the quay edge (the city's north edge); the sea lies beyond it. */
export const QUAY_Z = -CITY_SIZE / 2
/** Water surface height (just under the street). */
export const SEA_Y = -0.15
/** Cranes stand on the quay at these x. */
export const CRANE_X = [-50, 0, 50]
/** Container size (m): a 40-foot box. */
export const CONTAINER = { length: 12.2, height: 2.6, width: 2.44 }
/** Shipping lanes: z, heading (+1 east, −1 west) and speed range. */
export const LANES = [
  { z: QUAY_Z - 22, dir: 1 },
  { z: QUAY_Z - 48, dir: -1 },
  { z: QUAY_Z - 74, dir: 1 },
]
const LANE_END = 230

const flat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, ...extra })
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed()
const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!

/** Container colours: rust red, ocean blue, green, orange, yellow, grey-white. */
export const CONTAINER_COLORS = [0xb8432f, 0x2f6fb0, 0x3e8a4f, 0xe07a2a, 0xe2b83a, 0xc9ccd0]
const CONTAINER_MATS = CONTAINER_COLORS.map((c) => flat(c, { roughness: 0.7, metalness: 0.2 }))
const RIB = flat(0x2a2a2e, { roughness: 0.8 })
const CONCRETE = flat(0x9c9a94)
const QUAY_WALL = flat(0x77736c)
const CRANE_RED = flat(0xd9472b, { roughness: 0.6, metalness: 0.2 })
const CRANE_WHITE = flat(0xeeeeea, { roughness: 0.6 })
const DARK = flat(0x2c3138)
const HULL = [0x1f3a5a, 0x7a2a2a, 0x2a4a3a, 0x30343c].map((c) => flat(c, { roughness: 0.6, metalness: 0.2 }))
const HULL_RED = flat(0xa83a2c)
const SUPER = flat(0xf2f0ea)
const GLASS_BAND = flat(0x22303c, { roughness: 0.3, metalness: 0.3 })
const WAREHOUSE_WALLS = [0xbfc8cf, 0x9fb4c4, 0xc9b79a, 0xa8b49c, 0xd0c4b8].map((c) => flat(c, { roughness: 0.8 }))
const WAREHOUSE_ROOF = [0x6f7b86, 0x8a5a48, 0x5f7470].map((c) => flat(c, { roughness: 0.7, metalness: 0.2 }))
const DOOR = flat(0x5a646e, { roughness: 0.6, metalness: 0.3 })
const LIGHT_RED = flat(0xd23c2c)
const LIGHT_WHITE = flat(0xf4f2ec)
const LANTERN = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffd77a, emissiveIntensity: 1.8 })
const ROPE = new THREE.MeshBasicMaterial({ color: 0x222226 })

/** A stack of 1–3 containers along x (kind 'container'), feet at y=0. */
export function containerStackMesh(rand: () => number, levels = 1 + Math.floor(rand() * 3)): THREE.Mesh {
  const { length: L, height: H, width: W } = CONTAINER
  const byColor = new Map<number, THREE.BufferGeometry[]>()
  const ribs: THREE.BufferGeometry[] = []
  for (let i = 0; i < levels; i++) {
    const c = Math.floor(rand() * CONTAINER_MATS.length)
    const y = i * H + H / 2
    const off = (rand() - 0.5) * 0.3
    if (!byColor.has(c)) byColor.set(c, [])
    byColor.get(c)!.push(box(L, H - 0.04, W, off, y, 0))
    // Door ends and a few dark ribs along the sides.
    ribs.push(box(0.08, H * 0.9, W + 0.02, off + L / 2 - 0.05, y, 0), box(0.08, H * 0.9, W + 0.02, off - L / 2 + 0.05, y, 0))
    for (let k = -2; k <= 2; k++) ribs.push(box(0.1, H * 0.8, W + 0.03, off + k * 2.2, y, 0))
  }
  const keys = [...byColor.keys()]
  const geo = mergeGeometries([...keys.map((k) => merged(byColor.get(k)!)), merged(ribs)], true)!
  const m = new THREE.Mesh(geo, [...keys.map((k) => CONTAINER_MATS[k]), RIB])
  m.userData.levels = levels
  return m
}

/** Low warehouse w × d with a shallow arched roof and a big roll-up door facing `front` (±z). */
export function warehouseMesh(rand: () => number, w: number, d: number, front: number): THREE.Mesh {
  const h = 6 + rand() * 3
  const walls = box(w, h, d, 0, h / 2, 0)
  const roof = new THREE.CylinderGeometry(d / 2, d / 2, w, 16, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .rotateX(Math.PI / 2)
    .scale(1, 0.35, 1)
    .translate(0, h, 0)
    .toNonIndexed()
  const door = box(Math.min(6, w * 0.4), h * 0.6, 0.2, (rand() - 0.5) * w * 0.3, h * 0.3, front * (d / 2 + 0.05))
  const wall = WAREHOUSE_WALLS[Math.floor(rand() * WAREHOUSE_WALLS.length)]
  const top = WAREHOUSE_ROOF[Math.floor(rand() * WAREHOUSE_ROOF.length)]
  const m = new THREE.Mesh(mergeGeometries([walls, roof, door], true)!, [wall, top, DOOR])
  m.userData.style = 'warehouse'
  return m
}

/** Crane height to the underside of the boom, and how far the boom reaches over the water (−z) and back. */
export const CRANE_BOOM_Y = 32
export const CRANE_REACH = 36
const CRANE_BACK = 14

/**
 * Ship-to-shore gantry crane: two A-frame leg pairs on the quay, a long boom reaching out over the sea (−z) and
 * the machinery house on top. Origin at the quay edge, feet at y=0. Kind 'crane'.
 */
export function craneMesh(): THREE.Mesh {
  const red: THREE.BufferGeometry[] = []
  const white: THREE.BufferGeometry[] = []
  const dark: THREE.BufferGeometry[] = []
  const span = 14 // between the leg pairs (along x)
  const legZ = [4, -1] // landside and seaside legs (local z; quay edge at 0)
  for (const x of [-span / 2, span / 2]) {
    for (const z of legZ) red.push(box(1.1, CRANE_BOOM_Y, 1.1, x, CRANE_BOOM_Y / 2, z))
    red.push(box(1, 1, legZ[0] - legZ[1] + 1, x, 1, (legZ[0] + legZ[1]) / 2)) // sill beam
    red.push(box(0.7, 0.7, legZ[0] - legZ[1], x, CRANE_BOOM_Y * 0.55, (legZ[0] + legZ[1]) / 2))
    dark.push(box(1.6, 0.8, legZ[0] - legZ[1] + 2.4, x, 0.4, (legZ[0] + legZ[1]) / 2)) // bogies
  }
  for (const z of legZ) red.push(box(span + 1.1, 1.2, 1.1, 0, CRANE_BOOM_Y * 0.55, z))
  // Boom: twin girders from behind the landside legs out over the water.
  const len = CRANE_REACH + CRANE_BACK
  const midZ = (CRANE_BACK - CRANE_REACH) / 2
  for (const x of [-2.2, 2.2]) white.push(box(1.2, 2, len, x, CRANE_BOOM_Y + 1, midZ))
  for (let z = CRANE_BACK - 2; z > -CRANE_REACH; z -= 6) white.push(box(5.6, 0.4, 0.4, 0, CRANE_BOOM_Y + 0.2, z))
  white.push(box(span + 1, 1.2, 2, 0, CRANE_BOOM_Y + 0.6, legZ[0]), box(span + 1, 1.2, 2, 0, CRANE_BOOM_Y + 0.6, legZ[1]))
  // Machinery house and the A-frame with its stays.
  white.push(box(6, 4, 8, 0, CRANE_BOOM_Y + 4, CRANE_BACK - 5))
  red.push(box(0.8, 12, 0.8, -2, CRANE_BOOM_Y + 8, 1), box(0.8, 12, 0.8, 2, CRANE_BOOM_Y + 8, 1))
  const stay = (toZ: number) => {
    const a = new THREE.Vector3(0, CRANE_BOOM_Y + 14, 1)
    const b = new THREE.Vector3(0, CRANE_BOOM_Y + 2, toZ)
    const l = a.distanceTo(b)
    const g = new THREE.BoxGeometry(0.35, l, 0.35).toNonIndexed()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    return g
  }
  dark.push(stay(-CRANE_REACH + 4), stay(-CRANE_REACH / 2), stay(CRANE_BACK - 1))
  const m = new THREE.Mesh(mergeGeometries([merged(red), merged(white), merged(dark)], true)!, [CRANE_RED, CRANE_WHITE, DARK])
  return m
}

/** Red-and-white striped lighthouse ~20 m tall with a glowing lantern; feet at y=0. Kind 'building'. */
export function lighthouseMesh(): THREE.Mesh {
  const red: THREE.BufferGeometry[] = []
  const white: THREE.BufferGeometry[] = []
  const bands = 5
  const H = 16
  for (let i = 0; i < bands; i++) {
    const r0 = 2.6 - (i / bands) * 0.9
    const r1 = 2.6 - ((i + 1) / bands) * 0.9
    const g = new THREE.CylinderGeometry(r1, r0, H / bands, 14).translate(0, (i + 0.5) * (H / bands), 0).toNonIndexed()
    ;(i % 2 ? white : red).push(g)
  }
  white.push(new THREE.CylinderGeometry(2.3, 2.3, 0.4, 14).translate(0, H + 0.2, 0).toNonIndexed())
  red.push(new THREE.ConeGeometry(1.6, 1.8, 14).translate(0, H + 3.3, 0).toNonIndexed())
  const lamp = new THREE.CylinderGeometry(1.2, 1.2, 2, 12).translate(0, H + 1.4, 0).toNonIndexed()
  return new THREE.Mesh(mergeGeometries([merged(red), merged(white), lamp], true)!, [LIGHT_RED, LIGHT_WHITE, LANTERN])
}

/** Container ship, bow along +x: hull, a deck stacked with containers, the white bridge house and a funnel aft. */
export function shipMesh(rand: () => number): THREE.Mesh {
  const L = 38 + rand() * 16
  const B = 9 + rand() * 2
  const D = 6 // hull depth; 2 m of it under water
  const shape = new THREE.Shape()
  shape.moveTo(-L / 2, -B / 2)
  shape.lineTo(L / 2 - B * 0.9, -B / 2)
  shape.quadraticCurveTo(L / 2, -B / 2, L / 2, 0)
  shape.quadraticCurveTo(L / 2, B / 2, L / 2 - B * 0.9, B / 2)
  shape.lineTo(-L / 2, B / 2)
  shape.closePath()
  const hull = new THREE.ExtrudeGeometry(shape, { depth: D - 1.2, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -2 + 1.2, 0)
  const keel = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -2, 0)
  const deckY = D - 2
  const cargo = new Map<number, THREE.BufferGeometry[]>()
  const { length: CL, height: CH, width: CW } = CONTAINER
  const rows = Math.floor((L * 0.62) / (CL * 0.55))
  for (let r = 0; r < rows; r++) {
    const x = -L / 2 + L * 0.3 + r * CL * 0.55
    const tiers = 1 + Math.floor(rand() * 3)
    for (let k = 0; k < 3; k++) {
      for (let t = 0; t < tiers; t++) {
        const c = Math.floor(rand() * CONTAINER_MATS.length)
        if (!cargo.has(c)) cargo.set(c, [])
        cargo.get(c)!.push(box(CW * 2.2, CH - 0.05, CW, x, deckY + t * CH + CH / 2, (k - 1) * (CW + 0.15)))
      }
    }
  }
  const bridgeX = -L / 2 + 5
  const supers = [box(7, 8, B - 1.6, bridgeX, deckY + 4, 0), box(5, 1.4, B + 1.5, bridgeX + 1, deckY + 7.3, 0)]
  const band = [box(7.05, 1, B - 1.5, bridgeX, deckY + 6, 0)]
  const funnel = [box(2.6, 4, 2.6, bridgeX - 2.4, deckY + 10, 0)]
  const keys = [...cargo.keys()]
  const hullMat = HULL[Math.floor(rand() * HULL.length)]
  const geo = mergeGeometries(
    [merged([hull]), merged([keel]), merged(supers), merged(band), merged(funnel), ...keys.map((k) => merged(cargo.get(k)!))],
    true,
  )!
  const m = new THREE.Mesh(geo, [hullMat, HULL_RED, SUPER, GLASS_BAND, HULL_RED, ...keys.map((k) => CONTAINER_MATS[k])])
  m.userData.length = L
  return m
}

/** The sea north of the quay (a big flat plane at SEA_Y) and the quay's concrete wall. */
export function seaMeshes(): THREE.Mesh[] {
  const W = 620
  const D = 320
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(0, SEA_Y, QUAY_Z - D / 2),
    new THREE.MeshStandardMaterial({ color: 0x2c6f8c, roughness: 0.22, metalness: 0.15 }),
  )
  sea.receiveShadow = true
  sea.userData.kind = 'sea'
  const wall = new THREE.Mesh(box(CITY_SIZE + 2, 2.4, 1.2, 0, -1.05, QUAY_Z - 0.6), QUAY_WALL)
  // Rows of fenders along the quay face.
  const fenders = merged(Array.from({ length: 34 }, (_, i) => box(0.6, 1, 0.5, -CITY_SIZE / 2 + 3 + i * 6, -0.4, QUAY_Z - 1.4)))
  wall.add(new THREE.Mesh(fenders, DARK))
  return [sea, wall]
}

/** A breakwater pier running out from the quay to the lighthouse at (x, z). */
export function pierMesh(x: number, z: number): THREE.Mesh {
  const len = QUAY_Z - z + 4
  return new THREE.Mesh(box(6, 1.6, len, x, -0.65, QUAY_Z - len / 2), CONCRETE)
}

type Sailing = { obj: Cuttable; lane: (typeof LANES)[number]; speed: number; bob: number }

/** Container ships sailing along the lanes off the quay, wrapping round at the ends (kinematic, cuttable, kind 'ship'). */
export class Ships {
  private sailing: Sailing[] = []
  private readonly onMove: (mesh: THREE.Mesh) => void
  private time = 0

  constructor(scene: THREE.Scene, rand: () => number, n = 4, onMove: (mesh: THREE.Mesh) => void = () => {}) {
    this.onMove = onMove
    for (let i = 0; i < n; i++) {
      const mesh = shipMesh(rand)
      mesh.userData.kind = 'ship'
      mesh.userData.moving = true
      mesh.castShadow = false
      const lane = LANES[i % LANES.length]
      mesh.position.set(-LANE_END + rand() * 2 * LANE_END, SEA_Y, lane.z + (rand() - 0.5) * 4)
      mesh.rotation.y = lane.dir > 0 ? 0 : Math.PI
      scene.add(mesh)
      this.sailing.push({ obj: { mesh, cuttable: true, dynamic: false }, lane, speed: 3 + rand() * 2.5, bob: rand() * 10 })
    }
  }

  get objects(): Cuttable[] {
    return this.sailing.map((s) => s.obj)
  }

  update(dt: number): void {
    this.time += dt
    this.sailing = this.sailing.filter((s) => s.obj.mesh.parent !== null && s.obj.mesh.userData.moving && !s.obj.dynamic)
    for (const s of this.sailing) {
      const p = s.obj.mesh.position
      p.x += s.lane.dir * s.speed * dt
      if (p.x * s.lane.dir > LANE_END) p.x = -s.lane.dir * LANE_END
      p.y = SEA_Y + Math.sin(this.time * 0.7 + s.bob) * 0.12
      s.obj.mesh.rotation.x = Math.sin(this.time * 0.5 + s.bob) * 0.012
      s.obj.mesh.updateMatrixWorld()
      this.onMove(s.obj.mesh)
    }
  }
}

/** Crane work cycle (s): lift off the ship, run in along the boom, lower onto the quay, and back. */
export const CRANE_CYCLE_S = 22
const LIFT_Y = 24
const SHIP_Z = -26 // local z of the pick-up spot under the boom (over the water)
const QUAY_DROP_Z = 2.5 // local z of the drop spot between the legs

/** Where a crane's load hangs (local to the crane) at time `t`: y is the container's bottom. */
export function craneLoad(t: number): { z: number; y: number } {
  const u = (((t / CRANE_CYCLE_S) % 1) + 1) % 1
  const ease = (x: number) => x * x * (3 - 2 * x)
  const seg = (a: number, b: number) => ease(Math.min(1, Math.max(0, (u - a) / (b - a))))
  // 0–.15 raise from the ship, .15–.4 run in, .4–.55 lower to the quay, .55–.65 raise, .65–.9 run out, .9–1 lower to the ship.
  const lowShip = 3.2
  const lowQuay = 0.2
  let y = lowShip + (LIFT_Y - lowShip) * seg(0, 0.15)
  if (u >= 0.4) y = LIFT_Y - (LIFT_Y - lowQuay) * seg(0.4, 0.55)
  if (u >= 0.55) y = lowQuay + (LIFT_Y - lowQuay) * seg(0.55, 0.65)
  if (u >= 0.9) y = LIFT_Y - (LIFT_Y - lowShip) * seg(0.9, 1)
  let z = SHIP_Z + (QUAY_DROP_Z - SHIP_Z) * seg(0.15, 0.4)
  if (u >= 0.65) z = QUAY_DROP_Z + (SHIP_Z - QUAY_DROP_Z) * seg(0.65, 0.9)
  return { z, y }
}

type Working = { crane: Cuttable; load: Cuttable; rope: THREE.Mesh; phase: number }

/**
 * Each crane moves a container between the water and the quay on a hanging rope. If a crane comes down, its
 * container is let go (`onRelease`) to fall with it.
 */
export class CraneWork {
  private working: Working[] = []
  private readonly onMove: (mesh: THREE.Mesh) => void
  private readonly onRelease: (o: Cuttable) => void
  private time = 0

  constructor(
    scene: THREE.Scene,
    cranes: Cuttable[],
    rand: () => number,
    onMove: (mesh: THREE.Mesh) => void = () => {},
    onRelease: (o: Cuttable) => void = () => {},
  ) {
    this.onMove = onMove
    this.onRelease = onRelease
    cranes.forEach((crane, i) => {
      const mesh = containerStackMesh(rand, 1)
      mesh.rotation.y = Math.PI / 2 // lengthwise along the boom
      mesh.userData.kind = 'container'
      mesh.userData.moving = true
      mesh.castShadow = false
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 4).translate(0, 0.5, 0), ROPE)
      scene.add(mesh, rope)
      this.working.push({ crane, load: { mesh, cuttable: true, dynamic: false }, rope, phase: i * 7.3 })
    })
    this.update(0)
  }

  get objects(): Cuttable[] {
    return this.working.map((w) => w.load)
  }

  update(dt: number): void {
    this.time += dt
    for (const w of [...this.working]) {
      const load = w.load.mesh
      const craneDown = w.crane.dynamic || w.crane.mesh.parent === null
      const loadGone = load.parent === null || !load.userData.moving || w.load.dynamic
      if (craneDown || loadGone) {
        w.rope.removeFromParent()
        this.working.splice(this.working.indexOf(w), 1)
        if (craneDown && !loadGone) this.onRelease(w.load)
        continue
      }
      const c = w.crane.mesh.position
      const { z, y } = craneLoad(this.time + w.phase)
      load.position.set(c.x, y, c.z + z)
      load.updateMatrixWorld()
      const top = y + CONTAINER.height
      w.rope.position.set(c.x, top, c.z + z)
      w.rope.scale.set(1, CRANE_BOOM_Y - top, 1)
      this.onMove(load)
    }
  }
}
