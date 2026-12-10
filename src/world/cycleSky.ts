import * as THREE from 'three'
import type { MapId } from '../settings'

/** What the sky shows right now. */
export type SkyLook = {
  /** Unit vector towards the sun. */
  sun: THREE.Vector3
  daylight: number
  golden: number
  /** Overcast 0..1. */
  cloud: number
  /** Lightning flash 0..1. */
  flash: number
  /** Lluvia Astral's darkened sky 0..1. */
  dread?: number
}

/** The summoned dark: a deep violet night over the city. */
const DREAD = new THREE.Color(0x150c26)

type Palette = { zenith: THREE.Color; mid: THREE.Color; warm: THREE.Color; cool: THREE.Color; glow: THREE.Color }
const pal = (zenith: number, mid: number, warm: number, cool: number, glow: number): Palette => ({
  zenith: new THREE.Color(zenith),
  mid: new THREE.Color(mid),
  warm: new THREE.Color(warm),
  cool: new THREE.Color(cool),
  glow: new THREE.Color(glow),
})

/** The Kota Senja golden hour (the original sky). */
const GOLD = pal(0x4a7cc6, 0x8fb4e0, 0xffb56e, 0xe7c3c4, 0xfff0c0)
const DAY = pal(0x2f6cc8, 0x86b6ea, 0xeadfcf, 0xc6dbf0, 0xfff8e6)
const NIGHT: Record<MapId, Palette> = {
  senja: pal(0x03050e, 0x0a1230, 0x2a2246, 0x141a3a, 0x000000),
  neon: pal(0x02020a, 0x0d0a2a, 0x5a1f6e, 0x5a1f6e, 0x000000),
  pelabuhan: pal(0x020610, 0x081634, 0x1c2a48, 0x10203c, 0x000000),
  reruntuhan: pal(0x020807, 0x0a1e1e, 0x1e3a36, 0x10282a, 0x000000),
}
const GREY_DAY = new THREE.Color(0x8a9099)
const GREY_NIGHT = new THREE.Color(0x0b0c12)
const FLASH = new THREE.Color(0.95, 1.0, 1.25)
const DOME_RADIUS = 440

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a: Palette, b: Palette, k: number): Palette => ({
  zenith: a.zenith.clone().lerp(b.zenith, k),
  mid: a.mid.clone().lerp(b.mid, k),
  warm: a.warm.clone().lerp(b.warm, k),
  cool: a.cool.clone().lerp(b.cool, k),
  glow: a.glow.clone().lerp(b.glow, k),
})

/**
 * Sky dome that follows the time of day and the weather: night, golden hour and midday palettes blended by the
 * sun, greyed by cloud, lit up by lightning. Vertex colours, recoloured on setLook.
 */
export class CycleSky {
  readonly mesh: THREE.Mesh
  private readonly night: Palette
  private look: SkyLook | null = null
  private palette: Palette = GOLD

  constructor(map: MapId) {
    this.night = NIGHT[map]
    const g = new THREE.SphereGeometry(DOME_RADIUS, 48, 24)
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3))
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, transparent: true })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false
  }

  private paletteFor(l: SkyLook): Palette {
    return mix(this.night, mix(DAY, GOLD, l.golden), l.daylight)
  }

  /** Sky colour (linear) looking along unit direction `dir` under look `l`. */
  colorAt(dir: THREE.Vector3, l: SkyLook, p: Palette = this.paletteFor(l)): THREE.Color {
    const sun = l.sun
    const flatLen = Math.hypot(dir.x, dir.z) || 1
    const sunFlat = Math.hypot(sun.x, sun.z) || 1
    const facing = (dir.x * sun.x + dir.z * sun.z) / (flatLen * sunFlat)
    const horizon = p.cool.clone().lerp(p.warm, Math.pow((facing + 1) / 2, 1.6))
    const up = Math.max(0, dir.y)
    const c = horizon.lerp(p.mid, smooth(0.02, 0.3, up)).lerp(p.zenith, smooth(0.25, 0.9, up))
    if (dir.y < 0) c.multiplyScalar(1 - Math.min(0.25, -dir.y))
    const toSun = Math.max(0, dir.dot(sun))
    c.lerp(p.glow, Math.pow(toSun, 12) * 0.7 * (1 - l.cloud))
    if (l.cloud > 0) {
      const grey = GREY_NIGHT.clone().lerp(GREY_DAY, l.daylight).multiplyScalar(0.85 + 0.25 * up)
      c.lerp(grey, l.cloud)
    }
    if (l.dread) c.lerp(DREAD, l.dread * (0.8 + 0.12 * up))
    if (l.flash > 0) c.lerp(FLASH, l.flash * 0.7)
    return c
  }

  /** Recolour the dome for look `l`. */
  setLook(l: SkyLook): void {
    this.look = { ...l, sun: l.sun.clone().normalize() }
    this.palette = this.paletteFor(this.look)
    const g = this.mesh.geometry
    const pos = g.attributes.position
    const col = g.getAttribute('color') as THREE.BufferAttribute
    const d = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const c = this.colorAt(d.fromBufferAttribute(pos, i).normalize(), this.look, this.palette)
      col.setXYZ(i, c.r, c.g, c.b)
    }
    col.needsUpdate = true
  }

  /** Fog colour: the horizon a quarter-turn from the sun. */
  hazeColor(): THREE.Color {
    const l = this.look
    if (!l) return GOLD.cool.clone()
    const side = new THREE.Vector3(-l.sun.z, 0, l.sun.x).normalize()
    return this.colorAt(side, l, this.palette)
  }

  /** Dome opacity (the neon map shows its starry night sky behind it). */
  set opacity(v: number) {
    const m = this.mesh.material as THREE.MeshBasicMaterial
    m.opacity = v
    this.mesh.visible = v > 0.002
  }

  update(camera: THREE.Camera): void {
    this.mesh.position.set(camera.position.x, 0, camera.position.z)
  }
}
