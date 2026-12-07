import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Cuttable } from '../types'
import { mulberry32, NEON_COLORS } from './city'

// The neon night city: its sky, the skyline on the horizon, sports roadsters
// that hop and turn over, and flying cars crossing the sky from every side.

const nonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(nonIdx))!
/** Box standing on y (bottom at y). */
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  nonIdx(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z))
const smoothstep = (x: number) => x * x * (3 - 2 * x)

// ---------------------------------------------------------------- stunts

export type Trick = 'roll' | 'spin' | 'flip'
export const TRICKS: Trick[] = ['roll', 'spin', 'flip']
/** Peak height of a stunt hop (m) and its time in the air (s). */
export const STUNT_HEIGHT = 4.5
export const STUNT_TIME = 1.25

export interface StuntPose {
  y: number
  /** about the car's nose axis (barrel roll) */
  roll: number
  /** about the vertical axis (360 spin) */
  yaw: number
  /** about the car's side axis (back flip) */
  pitch: number
}

/** Pose of a car `u` (0..1) of the way through a hop with one full turn of `trick`. */
export function stuntPose(u: number, trick: Trick): StuntPose {
  const k = Math.min(1, Math.max(0, u))
  const turn = 2 * Math.PI * smoothstep(k)
  return {
    y: 4 * STUNT_HEIGHT * k * (1 - k),
    roll: trick === 'roll' ? turn : 0,
    yaw: trick === 'spin' ? turn : 0,
    pitch: trick === 'flip' ? turn : 0,
  }
}

// ---------------------------------------------------------------- vehicles

const flat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, ...extra })
// A faint self-glow keeps the paint readable under the dim night light.
const paint = (c: number) => flat(c, { roughness: 0.3, metalness: 0.3, emissive: c, emissiveIntensity: 0.18 })
const ROADSTER_PAINT = [0xe8203a, 0xf4f4f8, 0x2a2c36, 0x1d5cff, 0xffc21a, 0x8a2be2].map(paint)
const DARK_GLASS = flat(0x10141c, { roughness: 0.15, metalness: 0.5 })
const TYRE = flat(0x141418)
const GLOWS = NEON_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.6 }))
const TAIL = new THREE.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff1020, emissiveIntensity: 2.5 })
const HEAD = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f4ff, emissiveIntensity: 2.5 })
const HOVER_BODY = [0x4a5068, 0xd8dce6, 0x6a3a8a, 0x2d6a8a, 0xb8283a].map(paint)

/** Wedge-shaped side profile (x = length, y = height) extruded across z. */
function wedge(profile: [number, number][], width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  return nonIdx(new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2))
}

/**
 * Low two-seat sports roadster (original design), nose along +x, wheels on y=0,
 * ~4.1 m long and ~1.15 m tall. Groups: paint, glass, tyres, underglow, tail lights, head lights.
 */
export function roadsterMesh(rand: () => number): THREE.Mesh {
  const W = 1.86
  const body = wedge(
    [
      [-2.05, 0.28],
      [2.05, 0.28],
      [2.08, 0.5],
      [1.2, 0.72],
      [-1.6, 0.86],
      [-2.05, 0.82],
    ],
    W,
  )
  const glass = wedge(
    [
      [0.55, 0.74],
      [-0.2, 1.12],
      [-0.9, 1.12],
      [-1.15, 0.84],
    ],
    W - 0.3,
  )
  const wheels: THREE.BufferGeometry[] = []
  for (const x of [-1.3, 1.32]) {
    for (const z of [-(W / 2 - 0.1), W / 2 - 0.1]) wheels.push(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 12).rotateX(Math.PI / 2).translate(x, 0.34, z))
  }
  const glow = merged([slab(3.0, 0.06, 0.06, 0, 0.2, W / 2 - 0.05), slab(3.0, 0.06, 0.06, 0, 0.2, -W / 2 + 0.05)])
  const tail = merged([slab(0.06, 0.08, W - 0.4, -2.07, 0.62, 0)])
  const head = merged([slab(0.06, 0.07, 0.42, 1.95, 0.52, 0.6), slab(0.06, 0.07, 0.42, 1.95, 0.52, -0.6)])
  const paint = ROADSTER_PAINT[Math.floor(rand() * ROADSTER_PAINT.length)]
  const g = GLOWS[Math.floor(rand() * GLOWS.length)]
  return new THREE.Mesh(mergeGeometries([body, glass, merged(wheels), glow, tail, head], true)!, [paint, DARK_GLASS, TYRE, g, TAIL, HEAD])
}

/** Hover car: sleek body and canopy on two glowing thruster pods, nose along +x, centred at y=0. */
export function flyerMesh(rand: () => number): THREE.Mesh {
  const W = 1.9
  const body = wedge(
    [
      [-2.2, -0.25],
      [2.0, -0.2],
      [2.3, 0.05],
      [1.0, 0.3],
      [-2.2, 0.35],
    ],
    W - 0.4,
  )
  const pods = merged([slab(3.6, 0.4, 0.42, -0.2, -0.45, W / 2 - 0.2), slab(3.6, 0.4, 0.42, -0.2, -0.45, -W / 2 + 0.2)])
  const canopy = wedge(
    [
      [0.8, 0.28],
      [0.0, 0.75],
      [-1.1, 0.75],
      [-1.5, 0.34],
    ],
    W - 0.7,
  )
  const glow = merged([slab(3.0, 0.07, 0.36, -0.2, -0.53, W / 2 - 0.2), slab(3.0, 0.07, 0.36, -0.2, -0.53, -W / 2 + 0.2)])
  const tail = merged([slab(0.08, 0.16, 0.42, -2.04, -0.36, W / 2 - 0.2), slab(0.08, 0.16, 0.42, -2.04, -0.36, -W / 2 + 0.2)])
  const head = merged([slab(0.08, 0.08, 0.5, 2.18, -0.05, 0.4), slab(0.08, 0.08, 0.5, 2.18, -0.05, -0.4)])
  return new THREE.Mesh(mergeGeometries([merged([body, pods]), canopy, glow, tail, head], true)!, [
    HOVER_BODY[Math.floor(rand() * HOVER_BODY.length)],
    DARK_GLASS,
    GLOWS[Math.floor(rand() * GLOWS.length)],
    TAIL,
    HEAD,
  ])
}

/** Altitude band of the flying traffic (m). */
export const FLYER_ALT = { min: 16, max: 70 }
/** Flying cars enter and leave this far from the city centre (m). */
const SKY_RADIUS = 140
const SKY_LANE = 80

interface Flyer {
  obj: Cuttable
  dir: THREE.Vector3
  speed: number
  alt: number
  phase: number
}

const UP = new THREE.Vector3(0, 1, 0)
const NOSE = new THREE.Vector3(1, 0, 0)
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()

/**
 * Flying cars on straight sky lanes in every direction and at many heights;
 * one that leaves the city comes back in on a new lane. Cuttable and shootable
 * like road cars (kind 'car', userData.moving): once hit they drop out of the
 * sky traffic and physics takes over.
 */
export class SkyTraffic {
  private flyers: Flyer[] = []
  private readonly rand: () => number
  private readonly onMove: (mesh: THREE.Mesh) => void
  private time = 0

  constructor(scene: THREE.Scene, seed: number, n = 20, onMove: (mesh: THREE.Mesh) => void = () => {}) {
    this.rand = mulberry32(seed)
    this.onMove = onMove
    for (let i = 0; i < n; i++) {
      const mesh = flyerMesh(this.rand)
      mesh.userData.kind = 'car'
      mesh.userData.moving = true
      mesh.userData.flying = true
      mesh.castShadow = false
      mesh.receiveShadow = false
      scene.add(mesh)
      const f: Flyer = { obj: { mesh, cuttable: true, dynamic: false }, dir: new THREE.Vector3(), speed: 0, alt: 0, phase: this.rand() * 10 }
      this.newLane(f, (this.rand() * 2 - 1) * SKY_RADIUS)
      this.flyers.push(f)
    }
  }

  get objects(): Cuttable[] {
    return this.flyers.map((f) => f.obj)
  }

  /** Put `f` on a fresh lane: random heading, height and speed, `along` m past the centre. */
  private newLane(f: Flyer, along: number): void {
    const r = this.rand
    const a = r() * Math.PI * 2
    f.dir.set(Math.cos(a), 0, Math.sin(a))
    f.speed = 16 + r() * 22
    f.alt = FLYER_ALT.min + r() * (FLYER_ALT.max - FLYER_ALT.min)
    const side = (r() * 2 - 1) * SKY_LANE
    const p = f.obj.mesh.position
    p.set(-f.dir.z * side, f.alt, f.dir.x * side).addScaledVector(f.dir, along)
    this.orient(f, 0)
  }

  private orient(f: Flyer, bank: number): void {
    qa.setFromAxisAngle(UP, Math.atan2(-f.dir.z, f.dir.x))
    qb.setFromAxisAngle(NOSE, bank)
    f.obj.mesh.quaternion.copy(qa).multiply(qb)
    f.obj.mesh.updateMatrixWorld()
  }

  update(dt: number): void {
    this.time += dt
    this.flyers = this.flyers.filter((f) => f.obj.mesh.parent !== null && f.obj.mesh.userData.moving)
    for (const f of this.flyers) {
      const p = f.obj.mesh.position
      p.addScaledVector(f.dir, f.speed * dt)
      if (p.x * f.dir.x + p.z * f.dir.z > SKY_RADIUS) this.newLane(f, -SKY_RADIUS)
      // gentle hover bob and sway
      p.y = Math.min(FLYER_ALT.max + 1, f.alt + Math.sin(this.time * 1.3 + f.phase) * 0.6)
      this.orient(f, Math.sin(this.time * 0.8 + f.phase) * 0.08)
      this.onMove(f.obj.mesh)
    }
  }
}

// ---------------------------------------------------------------- sky

const ZENITH = new THREE.Color(0x02020a)
const MID = new THREE.Color(0x0d0a2a)
const HORIZON = new THREE.Color(0x5a1f6e)
const GLOW = new THREE.Color(0xc03a8a)
const NIGHT_DOME = 450

/** Night sky: near-black zenith fading to a violet/magenta city glow on the horizon, stars and a pale moon. */
export class NightSky {
  readonly mesh: THREE.Mesh
  readonly stars: THREE.Points

  constructor(seed: number) {
    const rand = mulberry32(seed)
    const g = new THREE.SphereGeometry(NIGHT_DOME, 48, 24)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const d = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) this.colorAt(d.fromBufferAttribute(pos, i).normalize()).toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false

    const sp: number[] = []
    const sc: number[] = []
    for (let i = 0; i < 700; i++) {
      const a = rand() * Math.PI * 2
      const y = 0.12 + Math.pow(rand(), 0.7) * 0.88
      const r = Math.sqrt(1 - y * y)
      sp.push(Math.cos(a) * r * 430, y * 430, Math.sin(a) * r * 430)
      const b = 0.4 + rand() * 0.9
      const tint = rand()
      sc.push(b * (tint < 0.2 ? 1 : 0.85), b * 0.9, b * (tint > 0.8 ? 1.1 : 0.95))
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
    sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3))
    this.stars = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.9 }),
    )
    this.stars.renderOrder = -9
    this.stars.frustumCulled = false
    this.mesh.add(this.stars)

    // pale moon with a soft halo, high in the back
    const moonDir = new THREE.Vector3(-0.55, 0.62, 0.56).normalize()
    const moon = new THREE.Mesh(new THREE.CircleGeometry(13, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 2.0), fog: false, depthWrite: false }))
    const halo = new THREE.CircleGeometry(60, 32)
    const hc = new Float32Array(halo.attributes.position.count * 3)
    for (let i = 0; i < halo.attributes.position.count; i++) {
      const k = Math.pow(1 - Math.hypot(halo.attributes.position.getX(i), halo.attributes.position.getY(i)) / 60, 2) * 0.35
      hc.set([k * 0.7, k * 0.75, k], i * 3)
    }
    halo.setAttribute('color', new THREE.BufferAttribute(hc, 3))
    const haloMesh = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }))
    haloMesh.position.z = -0.5
    moon.add(haloMesh)
    moon.position.copy(moonDir).multiplyScalar(420)
    moon.lookAt(0, 0, 0)
    moon.renderOrder = haloMesh.renderOrder = -9
    this.mesh.add(moon)
  }

  /** Sky colour (linear) looking along unit direction `dir`. */
  colorAt(dir: THREE.Vector3): THREE.Color {
    const up = Math.max(0, dir.y)
    const c = GLOW.clone()
      .lerp(HORIZON, Math.min(1, up / 0.06))
      .lerp(MID, Math.min(1, Math.max(0, (up - 0.04) / 0.3)))
      .lerp(ZENITH, Math.min(1, Math.max(0, (up - 0.3) / 0.6)))
    if (dir.y < 0) c.copy(HORIZON).multiplyScalar(0.5)
    return c
  }

  /** Fog / background colour: the glow just above the horizon. */
  hazeColor(): THREE.Color {
    return this.colorAt(new THREE.Vector3(1, 0.03, 0).normalize()).multiplyScalar(0.55)
  }

  update(camera: THREE.Camera): void {
    this.mesh.position.copy(camera.position)
  }
}

/** Far-off megacity silhouettes around the map: dark towers dotted with neon windows and red beacons (no fog). */
export function skylineRing(seed: number): THREE.Group {
  const rand = mulberry32(seed)
  const towers: THREE.BufferGeometry[] = []
  const lights: THREE.BufferGeometry[][] = NEON_COLORS.slice(0, 4).map(() => [])
  const beacons: THREE.BufferGeometry[] = []
  const n = 120
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.03
    const r = 235 + rand() * 90
    const w = 8 + rand() * 14
    const h = 25 + Math.pow(rand(), 1.6) * 110
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const face = Math.atan2(-z, -x) // towards the city
    const place = (g: THREE.BufferGeometry) => g.rotateY(-face - Math.PI / 2).translate(x, 0, z) // local -z faces the city
    towers.push(place(slab(w, h, w, 0, -2, 0)))
    // lit window dots on the city-facing side
    const set = lights[Math.floor(rand() * lights.length)]
    const dots = 6 + Math.floor(rand() * 14)
    for (let k = 0; k < dots; k++) {
      const dx = (rand() - 0.5) * (w - 1.5)
      const dy = 3 + rand() * (h - 6)
      set.push(place(nonIdx(new THREE.PlaneGeometry(0.9 + rand() * 1.6, 0.5)).rotateY(Math.PI).translate(dx, dy, -w / 2 - 0.05)))
    }
    if (h > 80) beacons.push(place(slab(0.8, 0.8, 0.8, 0, h - 2, 0)))
  }
  const group = new THREE.Group()
  const body = new THREE.Mesh(merged(towers), new THREE.MeshBasicMaterial({ color: 0x0b0a1a, fog: false }))
  group.add(body)
  lights.forEach((set, k) => {
    if (set.length === 0) return
    const c = NEON_COLORS[k]
    group.add(new THREE.Mesh(merged(set), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: c, emissiveIntensity: 1.2, fog: false, side: THREE.DoubleSide })))
  })
  if (beacons.length) group.add(new THREE.Mesh(merged(beacons), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2020, emissiveIntensity: 2, fog: false })))
  group.updateMatrixWorld(true)
  return group
}
