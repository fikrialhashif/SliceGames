import * as THREE from 'three'
import { mulberry32 } from './city'

/** Seconds a rune burst stays on screen. */
export const RUNE_LIFE_S = 1.4
const OPEN_S = 0.18
export const RUNE_MIN_RADIUS = 6
export const RUNE_MAX_RADIUS = 40
const FADE_FROM = 0.55

export type RuneAnim = { scale: number; opacity: number; spin: number; wave: number; waveOpacity: number }

/**
 * Burst timeline: the circle snaps open in OPEN_S (scale → 1), keeps spinning
 * (fast, then slower), holds, then fades; a shockwave ring races outward ahead of it.
 */
export function runeAnim(age: number, life: number): RuneAnim {
  const t = Math.min(1, Math.max(0, age / life))
  const open = Math.min(1, age / OPEN_S)
  const fade = t < FADE_FROM ? 1 : Math.max(0, 1 - (t - FADE_FROM) / (1 - FADE_FROM))
  return {
    scale: 0.2 + 0.8 * (1 - (1 - open) ** 3),
    opacity: t >= 1 ? 0 : Math.min(1, age / 0.05) * fade,
    spin: 0.6 * age + 2.5 * (1 - Math.exp(-6 * age)),
    wave: 0.3 + 2.2 * (1 - Math.exp(-7 * age)),
    waveOpacity: Math.max(0, 1 - age / (life * 0.5)),
  }
}

/** Circle radius (m) for a cut object of the given size (bounding-box diagonal, m). */
export function runeRadius(size: number): number {
  return Math.min(RUNE_MAX_RADIUS, RUNE_MIN_RADIUS + Math.max(0, size) * 0.5)
}

/** A glyph is a few straight strokes [x1, y1, x2, y2] on a coarse grid inside [-1, 1]². */
export type Glyph = [number, number, number, number][]

/** `n` distinct angular glyphs (original, generated from `seed`). */
export function runeGlyphs(seed: number, n: number): Glyph[] {
  const rnd = mulberry32(seed)
  const grid = () => Math.round(rnd() * 4) / 2 - 1
  const out: Glyph[] = []
  const seen = new Set<string>()
  while (out.length < n) {
    // A vertical stem plus a few branches makes them read as runes.
    const stemX = grid() * 0.5
    const g: Glyph = [[stemX, -1, stemX, 1]]
    const strokes = 1 + Math.floor(rnd() * 3)
    for (let i = 0; i < strokes; i++) {
      const y = grid()
      g.push([stemX, y, grid(), grid()])
    }
    const key = JSON.stringify(g)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(g)
  }
  return out
}

type Burst = { group: THREE.Group; outer: THREE.Mesh; inner: THREE.Mesh; wave: THREE.Mesh; age: number; radius: number }

/**
 * Huge glowing rune circles that burst open where a cut lands: an outer glyph
 * ring and an inner star counter-rotating, plus a shockwave ring. Facing the
 * camera, drawn over everything. A small pool, oldest replaced.
 */
export class RuneBursts {
  private readonly pool: Burst[] = []
  private readonly mats: THREE.MeshBasicMaterial[] = []

  constructor(scene: THREE.Scene, outerTex: THREE.Texture, innerTex: THREE.Texture, max = 4) {
    const plane = new THREE.PlaneGeometry(2, 2)
    const ring = new THREE.RingGeometry(0.94, 1, 64)
    const common = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, color: 0xffe3a0 }
    for (let i = 0; i < max; i++) {
      const outerMat = new THREE.MeshBasicMaterial({ ...common, map: outerTex })
      const innerMat = new THREE.MeshBasicMaterial({ ...common, map: innerTex })
      const waveMat = new THREE.MeshBasicMaterial({ ...common, color: 0xfff6dc })
      this.mats.push(outerMat, innerMat, waveMat)
      const outer = new THREE.Mesh(plane, outerMat)
      const inner = new THREE.Mesh(plane, innerMat)
      const wave = new THREE.Mesh(ring, waveMat)
      outer.renderOrder = 20
      inner.renderOrder = 21
      wave.renderOrder = 19
      const group = new THREE.Group()
      group.add(wave, outer, inner)
      group.visible = false
      scene.add(group)
      this.pool.push({ group, outer, inner, wave, age: Infinity, radius: 1 })
    }
  }

  spawn(at: THREE.Vector3, size: number): void {
    const b = this.pool.find((p) => p.age >= RUNE_LIFE_S) ?? this.pool.reduce((a, p) => (p.age > a.age ? p : a))
    b.age = 0
    b.radius = runeRadius(size)
    b.group.position.copy(at)
    b.group.visible = true
  }

  update(dt: number, camera: THREE.Camera): void {
    const q = camera.getWorldQuaternion(new THREE.Quaternion())
    for (const b of this.pool) {
      if (b.age >= RUNE_LIFE_S) continue
      b.age += dt
      if (b.age >= RUNE_LIFE_S) {
        b.group.visible = false
        continue
      }
      const a = runeAnim(b.age, RUNE_LIFE_S)
      b.group.quaternion.copy(q)
      b.outer.scale.setScalar(b.radius * a.scale)
      b.outer.rotation.z = a.spin
      b.inner.scale.setScalar(b.radius * 0.62 * a.scale)
      b.inner.rotation.z = -1.6 * a.spin
      b.wave.scale.setScalar(b.radius * a.wave)
      ;(b.outer.material as THREE.MeshBasicMaterial).opacity = a.opacity
      ;(b.inner.material as THREE.MeshBasicMaterial).opacity = a.opacity
      ;(b.wave.material as THREE.MeshBasicMaterial).opacity = 0.8 * a.waveOpacity
    }
  }

  count(): number {
    return this.pool.filter((b) => b.age < RUNE_LIFE_S).length
  }

  /** All layer meshes (for tests); a layer shows when its burst group is visible. */
  meshes(): THREE.Mesh[] {
    return this.pool.flatMap((b) => [b.outer, b.inner, b.wave])
  }

  /** Make every layer drawable (true) so its shaders compile at start, then hide again (false). */
  warmUp(on: boolean): void {
    for (const b of this.pool) {
      b.group.visible = on
      if (!on) b.age = Infinity
    }
  }
}

/** Gold-white strokes with a warm glow on a transparent canvas texture. */
function canvasTexture(draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.translate(256, 256)
  g.strokeStyle = '#fffaf0'
  g.fillStyle = '#fffaf0'
  g.shadowColor = '#ff9a2e'
  g.shadowBlur = 14
  g.lineCap = 'round'
  g.lineJoin = 'round'
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const circle = (g: CanvasRenderingContext2D, r: number, w: number) => {
  g.lineWidth = w
  g.beginPath()
  g.arc(0, 0, r, 0, Math.PI * 2)
  g.stroke()
}

/** Outer ring of glyphs and ticks, and the inner star, drawn once. */
export function makeRuneTextures(): { outer: THREE.CanvasTexture; inner: THREE.CanvasTexture } {
  const outer = canvasTexture((g) => {
    circle(g, 238, 7)
    circle(g, 224, 2.5)
    circle(g, 172, 2.5)
    circle(g, 158, 5)
    g.lineWidth = 2
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2
      const r0 = i % 6 === 0 ? 150 : 158
      g.beginPath()
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
      g.lineTo(Math.cos(a) * 144, Math.sin(a) * 144)
      g.stroke()
    }
    const glyphs = runeGlyphs(1337, 16)
    g.lineWidth = 4
    glyphs.forEach((gl, i) => {
      g.save()
      g.rotate((i / glyphs.length) * Math.PI * 2)
      g.translate(0, -198)
      for (const [x1, y1, x2, y2] of gl) {
        g.beginPath()
        g.moveTo(x1 * 11, y1 * 15)
        g.lineTo(x2 * 11, y2 * 15)
        g.stroke()
      }
      g.restore()
    })
  })
  const inner = canvasTexture((g) => {
    circle(g, 236, 5)
    g.lineWidth = 5
    for (const off of [0, Math.PI]) {
      g.beginPath()
      for (let k = 0; k <= 3; k++) {
        const a = off + (k / 3) * Math.PI * 2 - Math.PI / 2
        g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 232, Math.sin(a) * 232)
      }
      g.stroke()
    }
    circle(g, 116, 3)
    circle(g, 60, 6)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2
      g.beginPath()
      g.arc(Math.cos(a) * 116, Math.sin(a) * 116, 9, 0, Math.PI * 2)
      g.fill()
    }
  })
  return { outer, inner }
}
