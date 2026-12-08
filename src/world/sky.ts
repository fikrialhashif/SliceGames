import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from './city'

const DEG = Math.PI / 180

/** Unit vector towards the sun. Azimuth 0 = +x, 90 = +z. */
export function sunDirection(elevationDeg: number, azimuthDeg: number): THREE.Vector3 {
  const e = elevationDeg * DEG
  const a = azimuthDeg * DEG
  return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a))
}

const ZENITH = new THREE.Color(0x4a7cc6)
const MID = new THREE.Color(0x8fb4e0)
const WARM = new THREE.Color(0xffb56e)
const COOL = new THREE.Color(0xe7c3c4)
const GLOW = new THREE.Color(0xfff0c0)
const DOME_RADIUS = 450

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Golden-hour gradient sky on a big sphere around the camera (vertex colours, no fog). */
export class SkyDome {
  readonly mesh: THREE.Mesh
  private readonly sun: THREE.Vector3

  constructor(sun: THREE.Vector3) {
    this.sun = sun.clone().normalize()
    const g = new THREE.SphereGeometry(DOME_RADIUS, 48, 24)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const d = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      d.fromBufferAttribute(pos, i).normalize()
      this.colorAt(d).toArray(colors, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false
  }

  /** Sky colour (linear) looking along unit direction `dir`. */
  colorAt(dir: THREE.Vector3): THREE.Color {
    const flatLen = Math.hypot(dir.x, dir.z) || 1
    const sunFlat = Math.hypot(this.sun.x, this.sun.z) || 1
    const facing = (dir.x * this.sun.x + dir.z * this.sun.z) / (flatLen * sunFlat) // -1..1
    const horizon = COOL.clone().lerp(WARM, Math.pow((facing + 1) / 2, 1.6))
    const up = Math.max(0, dir.y)
    const c = horizon.clone().lerp(MID, smooth(0.02, 0.3, up)).lerp(ZENITH, smooth(0.25, 0.9, up))
    if (dir.y < 0) c.multiplyScalar(1 - Math.min(0.25, -dir.y))
    const toSun = Math.max(0, dir.dot(this.sun))
    c.lerp(GLOW, Math.pow(toSun, 12) * 0.7)
    return c
  }

  /** A haze colour for the fog: the horizon a quarter-turn away from the sun. */
  hazeColor(): THREE.Color {
    const side = new THREE.Vector3(-this.sun.z, 0, this.sun.x).normalize()
    return this.colorAt(side)
  }

  update(camera: THREE.Camera): void {
    this.mesh.position.set(camera.position.x, 0, camera.position.z)
  }
}

/** Bright sun disc with a soft additive halo, `dist` metres along `dir` (add it to the dome to follow the camera). */
export function sunDisc(dir: THREE.Vector3, dist: number): THREE.Mesh {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(dist * 0.035, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 1.8), fog: false, depthWrite: false }),
  )
  const halo = new THREE.CircleGeometry(dist * 0.16, 32)
  const hc = new Float32Array(halo.attributes.position.count * 3)
  for (let i = 0; i < halo.attributes.position.count; i++) {
    const r = Math.hypot(halo.attributes.position.getX(i), halo.attributes.position.getY(i)) / (dist * 0.16)
    const k = Math.pow(1 - r, 2) * 0.55
    hc.set([k, k * 0.75, k * 0.45], i * 3)
  }
  halo.setAttribute('color', new THREE.BufferAttribute(hc, 3))
  const haloMesh = new THREE.Mesh(
    halo,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }),
  )
  haloMesh.position.z = -0.5
  disc.add(haloMesh)
  disc.position.copy(dir).normalize().multiplyScalar(dist)
  disc.lookAt(0, 0, 0)
  disc.renderOrder = -9
  haloMesh.renderOrder = -9
  return disc
}

/** Two jagged low-poly mountain ridges around the city, beyond the fog (hazy blue, no fog). */
export function mountainRing(seed: number): THREE.Mesh {
  const rand = mulberry32(seed)
  const parts: THREE.BufferGeometry[] = []
  const ridges = [
    { r: 250, depth: 14, lo: 22, hi: 55, n: 56, base: new THREE.Color(0x9aa2bb), peak: new THREE.Color(0xb9bdd0) },
    { r: 305, depth: 22, lo: 40, hi: 95, n: 44, base: new THREE.Color(0xbcc2d6), peak: new THREE.Color(0xeceaf0) },
  ]
  for (const ridge of ridges.reverse()) {
    const pos: number[] = []
    const col: number[] = []
    const heights = Array.from({ length: ridge.n }, () => ridge.lo + Math.pow(rand(), 1.4) * (ridge.hi - ridge.lo))
    const jitter = Array.from({ length: ridge.n }, () => (rand() - 0.5) * 0.6)
    const at = (i: number, top: boolean): [number, number, number] => {
      const k = ((i % ridge.n) + ridge.n) % ridge.n
      const a = ((i + (top ? 0.5 + jitter[k] : 0)) / ridge.n) * Math.PI * 2
      const r = top ? ridge.r + ridge.depth : ridge.r
      return [Math.cos(a) * r, top ? heights[k] : -4, Math.sin(a) * r]
    }
    const push = (p: [number, number, number], c: THREE.Color) => {
      pos.push(...p)
      col.push(c.r, c.g, c.b)
    }
    for (let i = 0; i < ridge.n; i++) {
      const b0 = at(i, false)
      const b1 = at(i + 1, false)
      const t0 = at(i, true)
      const t1 = at(i + 1, true)
      const k0 = (t0[1] - ridge.lo) / (ridge.hi - ridge.lo)
      const k1 = (t1[1] - ridge.lo) / (ridge.hi - ridge.lo)
      const c0 = ridge.base.clone().lerp(ridge.peak, k0)
      const c1 = ridge.base.clone().lerp(ridge.peak, k1)
      push(b0, ridge.base), push(t0, c0), push(b1, ridge.base)
      push(t0, c0), push(t1, c1), push(b1, ridge.base)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    parts.push(g)
  }
  // A little warm-grey emissive stands in for aerial haze (they sit beyond the fog).
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    fog: false,
    side: THREE.DoubleSide,
    roughness: 1,
    emissive: 0x6e6470,
    emissiveIntensity: 0.55,
  })
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, m)
  mesh.renderOrder = -8
  return mesh
}

export const CLOUD_MAT = new THREE.MeshStandardMaterial({
  color: 0xfff6ee,
  emissive: 0x8a6a5c,
  emissiveIntensity: 0.6,
  flatShading: true,
  fog: false,
  roughness: 1,
})

function cloudGeometry(rand: () => number): THREE.BufferGeometry {
  const puffs: THREE.BufferGeometry[] = []
  const n = 3 + Math.floor(rand() * 3)
  const len = 14 + rand() * 18
  for (let i = 0; i < n; i++) {
    const r = 4 + rand() * 5
    const g = new THREE.IcosahedronGeometry(1, 0).scale(r * 1.3, r * 0.7, r)
    g.translate((i / (n - 1) - 0.5) * len, (rand() - 0.3) * 2.5, (rand() - 0.5) * 6)
    puffs.push(g)
  }
  return mergeGeometries(puffs)!
}

/** Low-poly clouds drifting with the wind, wrapping inside ±range. */
export class Clouds {
  readonly meshes: THREE.Mesh[] = []
  readonly range = 260
  private readonly wind = new THREE.Vector3(2.4, 0, 1.1)
  private readonly speed: number[] = []

  constructor(scene: THREE.Scene, seed: number, n = 24) {
    const rand = mulberry32(seed)
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(cloudGeometry(rand), CLOUD_MAT)
      m.position.set((rand() * 2 - 1) * this.range, 55 + rand() * 35, (rand() * 2 - 1) * this.range)
      m.rotation.y = rand() * Math.PI
      m.renderOrder = -7
      this.speed.push(0.7 + rand() * 0.6)
      scene.add(m)
      this.meshes.push(m)
    }
  }

  update(dt: number): void {
    const R = this.range
    const wrap = (v: number) => (v > R ? v - 2 * R : v < -R ? v + 2 * R : v)
    this.meshes.forEach((m, i) => {
      m.position.x = wrap(m.position.x + this.wind.x * this.speed[i] * dt)
      m.position.z = wrap(m.position.z + this.wind.z * this.speed[i] * dt)
    })
  }
}

/** Grid cell of the shadow camera centre: the shadow map is re-rendered when it changes. */
export function shadowKey(x: number, z: number, step: number): string {
  return `${Math.floor(x / step)},${Math.floor(z / step)}`
}
