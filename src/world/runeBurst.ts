import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import { mulberry32 } from './city'

/** Seconds a rune burst stays on screen. */
export const RUNE_LIFE_S = 1.4
export const RUNE_MIN_RADIUS = 1.5
export const RUNE_MAX_RADIUS = 40
/** The disc lies in the cut plane, but is tipped toward the eye by at least this much (rad). */
export const RUNE_MIN_TILT = (22 * Math.PI) / 180
const OPEN_S = 0.22
const FADE_FROM = 0.55
const WAVE2_DELAY_S = 0.12
const FLARE_S = 0.5

/** Gold palette: pale gold lines, warm amber aura and glow. */
const LINE_TINT = 0xffe6a8
const WAVE_TINT = 0xffc965
const FLARE_TINT = 0xfff3d9
const AURA_TINT = 0xffb03a
const GLOW = '#ffab2e'

export type RuneAnim = {
  /** Circle size (1 = full radius), snapping open with a small overshoot. */
  scale: number
  opacity: number
  spin: number
  wave: number
  waveOpacity: number
  wave2: number
  wave2Opacity: number
  /** Centre flare brightness (0..1) and its size. */
  flare: number
  flareScale: number
  /** Breathing aura opacity (0..1). */
  aura: number
}

/** Ease-out with overshoot (goes a little past 1, settles at 1). */
function backOut(x: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
}

/**
 * Burst timeline: a bright centre flare pops, the circle snaps open with a
 * little overshoot and keeps spinning (fast, then slower) inside a breathing
 * aura, two shockwaves race outward, then everything fades.
 */
export function runeAnim(age: number, life: number): RuneAnim {
  const t = Math.min(1, Math.max(0, age / life))
  const open = Math.min(1, age / OPEN_S)
  // Fade over the last stretch, never longer than a plain burst's fade (a long-lived rune stays lit until then).
  const fadeLen = Math.min(life, RUNE_LIFE_S) * (1 - FADE_FROM)
  const fade = Math.max(0, Math.min(1, (life - age) / fadeLen))
  const opacity = t >= 1 ? 0 : Math.min(1, age / 0.05) * fade
  const a2 = age - WAVE2_DELAY_S
  return {
    scale: 0.2 + 0.8 * backOut(open),
    opacity,
    spin: 0.6 * age + 2.5 * (1 - Math.exp(-6 * age)),
    wave: 0.3 + 2.2 * (1 - Math.exp(-7 * age)),
    waveOpacity: Math.max(0, 1 - age / (life * 0.5)),
    wave2: a2 < 0 ? 0.3 : 0.3 + 1.8 * (1 - Math.exp(-6 * a2)),
    wave2Opacity: a2 < 0 ? 0 : Math.max(0, 1 - a2 / (life * 0.5)),
    flare: age < FLARE_S ? (1 - age / FLARE_S) ** 1.5 : 0,
    flareScale: 0.6 + 1.2 * (1 - Math.exp(-10 * age)),
    aura: opacity * (0.75 + 0.2 * Math.sin(age * 9)),
  }
}

/** Circle radius (m) for a cut face of the given radius (m): a little wider than the face. */
export function runeRadius(face: number): number {
  return Math.min(RUNE_MAX_RADIUS, Math.max(RUNE_MIN_RADIUS, face * 1.25))
}

/**
 * Normal for a rune disc in a cut plane with normal `n`, seen along `view`
 * (unit): the plane's own normal, unless that shows the disc nearly edge-on;
 * then tipped toward the eye until it is RUNE_MIN_TILT off edge-on.
 */
export function discNormal(n: THREE.Vector3, view: THREE.Vector3): THREE.Vector3 {
  const c = n.dot(view)
  if (Math.abs(c) >= Math.sin(RUNE_MIN_TILT)) return n.clone()
  const p = n.clone().addScaledVector(view, -c)
  if (p.lengthSq() < 1e-9) return n.clone()
  p.normalize()
  const side = c < 0 ? -1 : 1
  return p.multiplyScalar(Math.cos(RUNE_MIN_TILT)).addScaledVector(view, side * Math.sin(RUNE_MIN_TILT)).normalize()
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

type Spark = { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: number; size: number; age: number; life: number; color: THREE.Color }

const SPARK_DARK = energyTint.track(new THREE.Color(0xffa22a))
const SPARK_LIGHT = energyTint.track(new THREE.Color(0xfff4d8))

/** Glowing golden shards flung outward from a rune, in the plane of `q` (its local x/y). */
export class RuneSparks {
  readonly mesh: THREE.InstancedMesh
  private readonly max: number
  private parts: Spark[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()

  constructor(scene: THREE.Scene, max = 240) {
    this.max = max
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), mat, max)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 25
    scene.add(this.mesh)
  }

  spawn(at: THREE.Vector3, radius: number, q: THREE.Quaternion, n: number): void {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.max) this.parts.shift()
      const a = Math.random() * Math.PI * 2
      const dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      this.parts.push({
        pos: at.clone().addScaledVector(dir, radius * (0.3 + 0.7 * Math.random())),
        vel: dir.multiplyScalar(radius * (0.8 + 1.6 * Math.random())).addScaledVector(up, radius * 0.2 * Math.random()),
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
        spin: 4 + Math.random() * 8,
        size: radius * (0.025 + 0.035 * Math.random()),
        age: 0,
        life: 0.7 + 0.6 * Math.random(),
        color: SPARK_DARK.clone().lerp(SPARK_LIGHT, Math.random()),
      })
    }
    this.sync()
  }

  update(dt: number): void {
    const drag = Math.exp(-2.5 * dt)
    for (const p of this.parts) {
      p.age += dt
      p.pos.addScaledVector(p.vel, dt)
      p.vel.multiplyScalar(drag)
      p.rot.x += p.spin * dt
      p.rot.y += p.spin * 0.7 * dt
    }
    this.parts = this.parts.filter((p) => p.age < p.life)
    this.sync()
  }

  count(): number {
    return this.parts.length
  }

  /** Distances of the sparks from a point (for tests). */
  distances(from: THREE.Vector3): number[] {
    return this.parts.map((p) => p.pos.distanceTo(from))
  }

  positions(): THREE.Vector3[] {
    return this.parts.map((p) => p.pos.clone())
  }

  private sync(): void {
    this.parts.forEach((p, i) => {
      const k = p.age / p.life
      this.s.setScalar(p.size * (k < 0.6 ? 1 : (1 - k) / 0.4))
      this.m.compose(p.pos, this.q.setFromEuler(p.rot), this.s)
      this.mesh.setMatrixAt(i, this.m)
      this.mesh.setColorAt(i, p.color)
    })
    this.mesh.count = this.parts.length
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

export type RuneTextures = { outer: THREE.Texture; band: THREE.Texture; inner: THREE.Texture; aura: THREE.Texture; flare: THREE.Texture }

type Layers = { aura: THREE.Mesh; wave: THREE.Mesh; wave2: THREE.Mesh; outer: THREE.Mesh; band: THREE.Mesh; inner: THREE.Mesh; flare: THREE.Mesh }
type Burst = Layers & { group: THREE.Group; flareGroup: THREE.Group; age: number; life: number; radius: number }

const LAYER_ORDER: (keyof Layers)[] = ['aura', 'wave', 'wave2', 'outer', 'band', 'inner', 'flare']
const DISC_LAYERS: (keyof Layers)[] = ['aura', 'wave', 'wave2', 'outer', 'band', 'inner']

/**
 * Golden rune circles that burst open in the cut itself: the disc lies in the
 * cut plane between the two halves (an outer glyph ring, a middle band and a
 * star core spinning at different speeds, a warm aura, two shockwaves and a
 * spray of sparks), with a starburst flare facing the eye at its centre.
 * Drawn over everything. Pooled.
 */
export class RuneBursts {
  readonly sparks: RuneSparks
  private readonly pool: Burst[] = []

  constructor(scene: THREE.Scene, tex: RuneTextures, max = 4) {
    this.sparks = new RuneSparks(scene)
    const plane = new THREE.PlaneGeometry(2, 2)
    const ring = new THREE.RingGeometry(0.94, 1, 64)
    const common = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }
    const mat = (color: number, map?: THREE.Texture) => energyTint.patch(new THREE.MeshBasicMaterial({ ...common, color, map: map ?? null }))
    for (let i = 0; i < max; i++) {
      const layers: Layers = {
        aura: new THREE.Mesh(plane, mat(AURA_TINT, tex.aura)),
        wave: new THREE.Mesh(ring, mat(WAVE_TINT)),
        wave2: new THREE.Mesh(ring, mat(WAVE_TINT)),
        outer: new THREE.Mesh(plane, mat(LINE_TINT, tex.outer)),
        band: new THREE.Mesh(plane, mat(LINE_TINT, tex.band)),
        inner: new THREE.Mesh(plane, mat(LINE_TINT, tex.inner)),
        flare: new THREE.Mesh(plane, mat(FLARE_TINT, tex.flare)),
      }
      const group = new THREE.Group()
      group.userData.disc = true
      const flareGroup = new THREE.Group()
      LAYER_ORDER.forEach((k, j) => {
        layers[k].renderOrder = 18 + j
        ;(DISC_LAYERS.includes(k) ? group : flareGroup).add(layers[k])
      })
      group.visible = flareGroup.visible = false
      scene.add(group, flareGroup)
      this.pool.push({ ...layers, group, flareGroup, age: Infinity, life: RUNE_LIFE_S, radius: 1 })
    }
  }

  /** A burst in the cut plane (normal `normal`) at `at`, sized to a cut face of radius `face` (m), open for `life` s. */
  spawn(at: THREE.Vector3, face: number, normal: THREE.Vector3, camera: THREE.Camera, life = RUNE_LIFE_S): void {
    const b = this.pool.find((p) => p.age >= p.life) ?? this.pool.reduce((a, p) => (p.age / p.life > a.age / a.life ? p : a))
    b.age = 0
    b.life = life
    b.radius = runeRadius(face)
    const view = at.clone().sub(camera.getWorldPosition(new THREE.Vector3()))
    if (view.lengthSq() < 1e-9) view.set(0, 0, -1)
    const n = discNormal(normal.clone().normalize(), view.normalize())
    b.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
    b.group.position.copy(at)
    b.flareGroup.position.copy(at)
    b.group.visible = b.flareGroup.visible = true
    this.sparks.spawn(at, b.radius, b.group.quaternion, 48)
  }

  update(dt: number, camera: THREE.Camera): void {
    this.sparks.update(dt)
    const q = camera.getWorldQuaternion(new THREE.Quaternion())
    for (const b of this.pool) {
      if (b.age >= b.life) continue
      b.age += dt
      if (b.age >= b.life) {
        b.group.visible = b.flareGroup.visible = false
        continue
      }
      const a = runeAnim(b.age, b.life)
      const R = b.radius
      b.flareGroup.quaternion.copy(q)
      const set = (m: THREE.Mesh, scale: number, rot: number, opacity: number) => {
        m.scale.setScalar(scale)
        m.rotation.z = rot
        ;(m.material as THREE.MeshBasicMaterial).opacity = opacity
      }
      set(b.aura, R * 1.5 * a.scale, 0, 0.4 * a.aura)
      set(b.wave, R * a.wave, 0, 0.8 * a.waveOpacity)
      set(b.wave2, R * a.wave2, 0, 0.6 * a.wave2Opacity)
      set(b.outer, R * a.scale, a.spin, a.opacity)
      set(b.band, R * 0.8 * a.scale, -0.7 * a.spin, a.opacity)
      set(b.inner, R * 0.58 * a.scale, -1.6 * a.spin, a.opacity)
      set(b.flare, R * 1.3 * a.flareScale, 0.15 * a.spin, a.flare)
    }
  }

  count(): number {
    return this.pool.filter((b) => b.age < b.life).length
  }

  /** All layer meshes (for tests); a layer shows when its burst group is visible. */
  meshes(): THREE.Mesh[] {
    return this.pool.flatMap((b) => LAYER_ORDER.map((k) => b[k]))
  }

  /** Make every layer drawable (true) so its shaders compile at start, then hide again (false). */
  warmUp(on: boolean): void {
    for (const b of this.pool) {
      b.group.visible = b.flareGroup.visible = on
      if (!on) b.age = Infinity
    }
  }
}

/**
 * Light lines with a strong golden glow on a transparent 512² canvas texture
 * (origin at the centre): drawn twice, a deep violet glowing pass so the lines
 * stand out against a bright sky, then the bright core on top.
 */
function canvasTexture(draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.translate(256, 256)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const [color, blur] of [[GLOW, 26], ['#fffaf0', 8]] as const) {
    g.save()
    g.strokeStyle = g.fillStyle = color
    g.shadowColor = GLOW
    g.shadowBlur = blur
    draw(g)
    g.restore()
  }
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

/** Glyphs evenly around a ring at radius r, each w × h px. */
function glyphRing(g: CanvasRenderingContext2D, glyphs: Glyph[], r: number, w: number, h: number, lineWidth: number): void {
  g.lineWidth = lineWidth
  glyphs.forEach((gl, i) => {
    g.save()
    g.rotate((i / glyphs.length) * Math.PI * 2)
    g.translate(0, -r)
    for (const [x1, y1, x2, y2] of gl) {
      g.beginPath()
      g.moveTo(x1 * w, y1 * h)
      g.lineTo(x2 * w, y2 * h)
      g.stroke()
    }
    g.restore()
  })
}

/** Regular polygon / star through `points` vertices at radius r, visiting every `step`-th. */
function star(g: CanvasRenderingContext2D, points: number, step: number, r: number, rot: number, w: number): void {
  g.lineWidth = w
  g.beginPath()
  for (let k = 0; k <= points; k++) {
    const a = rot + ((k * step) / points) * Math.PI * 2
    g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  g.stroke()
}

/** All rune textures (outer glyph ring, middle band, star core, aura, flare), drawn once. */
export function makeRuneTextures(): RuneTextures {
  const outer = canvasTexture((g) => {
    circle(g, 240, 8)
    circle(g, 226, 2.5)
    circle(g, 172, 2.5)
    circle(g, 160, 5)
    g.lineWidth = 2
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2
      const r0 = i % 8 === 0 ? 146 : 154
      g.beginPath()
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
      g.lineTo(Math.cos(a) * 160, Math.sin(a) * 160)
      g.stroke()
    }
    glyphRing(g, runeGlyphs(1337, 18), 199, 10, 15, 4)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      g.beginPath()
      g.arc(Math.cos(a) * 240, Math.sin(a) * 240, 10, 0, Math.PI * 2)
      g.fill()
    }
  })
  const band = canvasTexture((g) => {
    circle(g, 250, 3)
    g.setLineDash([14, 10])
    circle(g, 214, 3)
    g.setLineDash([])
    glyphRing(g, runeGlyphs(4242, 28), 232, 6, 9, 2.5)
    star(g, 8, 3, 210, 0, 2.5)
  })
  const inner = canvasTexture((g) => {
    circle(g, 240, 6)
    star(g, 6, 2, 236, -Math.PI / 2, 5)
    star(g, 6, 1, 236, -Math.PI / 2, 2)
    circle(g, 120, 3)
    circle(g, 70, 7)
    circle(g, 40, 2)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2
      g.beginPath()
      g.arc(Math.cos(a) * 120, Math.sin(a) * 120, 11, 0, Math.PI * 2)
      g.fill()
    }
  })
  const aura = canvasTexture((g) => {
    g.shadowBlur = 0
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 256)
    grad.addColorStop(0, 'rgba(255,255,255,0.95)')
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    grad.addColorStop(0.7, 'rgba(255,255,255,0.18)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(-256, -256, 512, 512)
  })
  // Starburst: a hot core and many thin rays of uneven length (fixed seed, same every run).
  const flare = canvasTexture((g) => {
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 70)
    core.addColorStop(0, 'rgba(255,255,255,1)')
    core.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = core
    g.fillRect(-70, -70, 140, 140)
    g.fillStyle = '#fffaf0'
    const rnd = mulberry32(99)
    const rays = 40
    for (let k = 0; k < rays; k++) {
      const long = 90 + rnd() * 160
      const w = 1.5 + rnd() * 3
      g.save()
      g.rotate((k / rays) * Math.PI * 2 + rnd() * 0.12)
      g.beginPath()
      g.moveTo(-w, 0)
      g.lineTo(0, -long)
      g.lineTo(w, 0)
      g.closePath()
      g.fill()
      g.restore()
    }
  })
  return { outer, band, inner, aura, flare }
}
