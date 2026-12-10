import * as THREE from 'three'
import { hoverHeight, RISE_S, type Npc } from './brain'
import type { Projectile } from './battle'
import type { EnemyKind } from './roster'

/**
 * How the enemies look and move: a small rig of boxes and spheres per kind (all original shapes), animated from
 * the brain's state, with a glow that turns hot during a windup, a health bar once hurt, and a blob shadow.
 */

type Rig = {
  root: THREE.Group
  /** the body that tilts, bobs and squashes */
  body: THREE.Object3D
  legs: THREE.Object3D[]
  arms: THREE.Object3D[]
  wings: THREE.Object3D[]
  /** the material that glows hot while winding up */
  glow: THREE.MeshStandardMaterial
  /** resting glow colour */
  calm: THREE.Color
  /** the body's own size (the colossus is a giant golem) */
  size: number
}

const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra })
const M = {
  stone: std(0x8d887c),
  stoneDark: std(0x5d5a52),
  moss: std(0x587a40),
  slime: std(0x5fd26a, { transparent: true, opacity: 0.82, roughness: 0.3 }),
  eye: std(0x111111, { roughness: 0.3 }),
  white: std(0xf4f1e8),
  batSkin: std(0x2b2433),
  wing: std(0x3b2f48, { side: THREE.DoubleSide }),
  bronze: std(0xa27a3e, { metalness: 0.4, roughness: 0.5 }),
  cloth: std(0x6a2f2a),
  hood: std(0x3e4a3a),
  skin: std(0xc89a78),
  steel: std(0xc7cdd4, { metalness: 0.6, roughness: 0.35 }),
  wood: std(0x6e4a2e),
  fur: std(0x7d7f86),
  furDark: std(0x55575e),
  boar: std(0x6a4a34),
  tusk: std(0xeee2c4),
  feather: std(0x8a5a32),
  beak: std(0xe3b23c),
}
const glowMat = (c: number) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 1.8, roughness: 0.4 })

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  return o
}
const ball = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, detail = 1) => {
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m)
  o.position.set(x, y, z)
  return o
}
/** A pivot at (x, y, z) holding `parts` (built hanging down from the pivot). */
const pivot = (x: number, y: number, z: number, ...parts: THREE.Object3D[]) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.add(...parts)
  return g
}

function rig(body: THREE.Object3D, glow: THREE.MeshStandardMaterial, calm: number, parts: Partial<Pick<Rig, 'legs' | 'arms' | 'wings'>> = {}): Rig {
  const root = new THREE.Group()
  root.add(body)
  return { root, body, legs: parts.legs ?? [], arms: parts.arms ?? [], wings: parts.wings ?? [], glow, calm: new THREE.Color(calm), size: body.scale.x }
}

function golem(scale = 1): Rig {
  const g = glowMat(0x4dffd2)
  const body = new THREE.Group()
  const legs = [-1, 1].map((s) => pivot(s * 0.45, 1.2, 0, box(0.6, 1.2, 0.7, M.stoneDark, 0, -0.6, 0)))
  const torso = box(1.7, 1.4, 1.1, M.stone, 0, 1.95, 0)
  const core = box(0.5, 0.5, 0.15, g, 0, 2.05, 0.56)
  const head = box(0.7, 0.55, 0.7, M.stone, 0, 2.95, 0.1)
  const eyes = box(0.45, 0.1, 0.05, g, 0, 2.98, 0.47)
  const moss = box(1.75, 0.25, 1.15, M.moss, 0, 2.6, 0)
  const arms = [-1, 1].map((s) => pivot(s * 1.1, 2.4, 0, box(0.55, 1.4, 0.6, M.stoneDark, 0, -0.7, 0), box(0.75, 0.6, 0.75, M.stone, 0, -1.55, 0)))
  body.add(...legs, torso, core, head, eyes, moss, ...arms)
  body.scale.setScalar(scale)
  return rig(body, g, 0x4dffd2, { legs, arms })
}

function slime(r: number): Rig {
  const g = glowMat(0x9dff7a)
  const body = new THREE.Group()
  const blob = ball(r, M.slime, 0, r * 0.85, 0, 2)
  blob.scale.set(1, 0.8, 1)
  const core = ball(r * 0.3, g, 0, r * 0.75, 0)
  const eyes = [-1, 1].map((s) => ball(r * 0.13, M.eye, s * r * 0.32, r * 1.05, r * 0.8))
  body.add(blob, core, ...eyes)
  return rig(body, g, 0x9dff7a)
}

function bat(): Rig {
  const g = glowMat(0xc07bff)
  const body = new THREE.Group()
  const torso = ball(0.25, M.batSkin, 0, 0, 0)
  const head = ball(0.17, M.batSkin, 0, 0.12, 0.2)
  const ears = [-1, 1].map((s) => box(0.06, 0.16, 0.04, M.batSkin, s * 0.09, 0.3, 0.2))
  const eyes = [-1, 1].map((s) => ball(0.04, g, s * 0.07, 0.15, 0.35, 0))
  const wingGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.15), new THREE.Vector3(0.9, 0.1, 0), new THREE.Vector3(0.7, -0.05, -0.35), new THREE.Vector3(0, 0, -0.2)])
  wingGeo.setIndex([0, 1, 2, 0, 2, 3])
  wingGeo.computeVertexNormals()
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Mesh(wingGeo, M.wing)
    w.scale.x = s
    return pivot(s * 0.15, 0.05, 0, w)
  })
  body.add(torso, head, ...ears, ...eyes, ...wings)
  return rig(body, g, 0xc07bff, { wings })
}

function soldier(archer: boolean): Rig {
  const g = glowMat(archer ? 0x8affc8 : 0xffb347)
  const body = new THREE.Group()
  const legs = [-1, 1].map((s) => pivot(s * 0.17, 0.95, 0, box(0.22, 0.95, 0.26, archer ? M.hood : M.cloth, 0, -0.47, 0)))
  const torso = box(0.62, 0.75, 0.36, archer ? M.hood : M.bronze, 0, 1.33, 0)
  const belt = box(0.64, 0.12, 0.38, M.wood, 0, 1.0, 0)
  const head = box(0.32, 0.34, 0.32, M.skin, 0, 1.88, 0)
  const helm = archer ? box(0.44, 0.42, 0.44, M.hood, 0, 1.92, -0.03) : box(0.38, 0.22, 0.38, M.bronze, 0, 2.02, 0)
  const crest = archer ? box(0.3, 0.06, 0.06, g, 0, 1.86, 0.2) : box(0.06, 0.2, 0.36, g, 0, 2.2, 0)
  const arms = [-1, 1].map((s) => pivot(s * 0.42, 1.62, 0, box(0.18, 0.7, 0.2, archer ? M.hood : M.bronze, 0, -0.35, 0)))
  if (archer) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 5, 16, Math.PI), M.wood)
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2)
    bow.position.set(0, -0.7, 0.15)
    arms[0].add(bow)
    body.add(box(0.2, 0.6, 0.2, M.wood, 0.15, 1.45, -0.25))
  } else {
    arms[1].add(box(0.06, 0.95, 0.12, M.steel, 0, -0.95, 0.3))
    arms[0].add(box(0.1, 0.62, 0.5, M.bronze, -0.08, -0.5, 0.1))
  }
  body.add(...legs, torso, belt, head, helm, crest, ...arms)
  return rig(body, g, archer ? 0x8affc8 : 0xffb347, { legs, arms })
}

function beast(boar: boolean): Rig {
  const g = glowMat(boar ? 0xff8a3c : 0xffe07a)
  const body = new THREE.Group()
  const fur = boar ? M.boar : M.fur
  const len = boar ? 1.5 : 1.3
  const torso = box(boar ? 0.85 : 0.55, boar ? 0.75 : 0.5, len, fur, 0, boar ? 0.85 : 0.75, 0)
  const head = box(boar ? 0.6 : 0.4, boar ? 0.55 : 0.38, boar ? 0.6 : 0.55, boar ? M.boar : M.furDark, 0, boar ? 0.85 : 0.88, len / 2 + 0.2)
  const eyes = [-1, 1].map((s) => ball(0.045, g, s * (boar ? 0.2 : 0.13), boar ? 0.98 : 0.98, len / 2 + (boar ? 0.5 : 0.45), 0))
  const extra = boar
    ? [-1, 1].map((s) => box(0.07, 0.22, 0.07, M.tusk, s * 0.24, 0.72, len / 2 + 0.5))
    : [-1, 1].map((s) => box(0.1, 0.18, 0.06, M.furDark, s * 0.12, 1.12, len / 2 + 0.05))
  const tail = box(0.1, 0.1, boar ? 0.2 : 0.55, fur, 0, boar ? 1.0 : 0.85, -len / 2 - 0.2)
  tail.rotation.x = boar ? 0 : 0.6
  const legs = [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ].map(([sx, sz]) => pivot(sx * (boar ? 0.3 : 0.2), boar ? 0.55 : 0.55, sz * (len / 2 - 0.2), box(0.16, 0.55, 0.18, boar ? M.boar : M.furDark, 0, -0.27, 0)))
  body.add(torso, head, ...eyes, ...extra, tail, ...legs)
  return rig(body, g, boar ? 0xff8a3c : 0xffe07a, { legs })
}

function hawk(): Rig {
  const g = glowMat(0xfff07a)
  const body = new THREE.Group()
  const torso = box(0.32, 0.3, 0.8, M.feather, 0, 0, 0)
  const head = box(0.26, 0.26, 0.26, M.white, 0, 0.12, 0.45)
  const beak = box(0.08, 0.08, 0.18, M.beak, 0, 0.08, 0.64)
  const eyes = [-1, 1].map((s) => ball(0.035, g, s * 0.1, 0.17, 0.57, 0))
  const tail = box(0.34, 0.05, 0.35, M.feather, 0, 0.02, -0.55)
  const wings = [-1, 1].map((s) => pivot(s * 0.15, 0.08, 0, box(1.1, 0.05, 0.45, M.feather, s * 0.55, 0, 0)))
  body.add(torso, head, beak, ...eyes, tail, ...wings)
  return rig(body, g, 0xfff07a, { wings })
}

function colossus(): Rig {
  const r = golem(2.8)
  // A crown of floating rune shards and a brighter core.
  const crown = new THREE.Group()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const shard = box(0.12, 0.45, 0.12, r.glow, Math.sin(a) * 0.45, 3.45, Math.cos(a) * 0.45 + 0.1)
    shard.rotation.z = Math.sin(a) * 0.3
    crown.add(shard)
  }
  r.body.add(crown)
  return r
}

function build(kind: EnemyKind): Rig {
  switch (kind) {
    case 'golem':
      return golem()
    case 'slime':
      return slime(0.75)
    case 'slimelet':
      return slime(0.4)
    case 'bat':
      return bat()
    case 'soldier':
      return soldier(false)
    case 'archer':
      return soldier(true)
    case 'wolf':
      return beast(false)
    case 'boar':
      return beast(true)
    case 'hawk':
      return hawk()
    case 'boss':
      return colossus()
  }
}

const HOT = new THREE.Color(0xff3a1a)
const SHADOW = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
const SHADOW_GEO = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2)
const BAR_BG = new THREE.MeshBasicMaterial({ color: 0x1a1014, transparent: true, opacity: 0.75, depthTest: false })
const BAR_FG = new THREE.MeshBasicMaterial({ color: 0xff5a4a, depthTest: false })
const BAR_GEO = new THREE.PlaneGeometry(1, 1)
const WARN = new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
const RING_GEO = new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2)
const DISC_GEO = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)
const LANE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)

type Body = {
  rig: Rig
  shadow: THREE.Mesh
  bar: THREE.Group
  fill: THREE.Mesh
  warn: THREE.Mesh | null
  lastX: number
  lastZ: number
  walk: number
  /** death: time it went down, or null */
  died: number | null
  hitFlash: number
  spin: number
}

/** All enemy bodies, arrows and rocks in the scene, kept in step with the battle. */
export class NpcView {
  private readonly scene: THREE.Scene
  private readonly bodies = new Map<Npc, Body>()
  private readonly shots = new Map<Projectile, THREE.Object3D>()
  private readonly marks = new Map<Projectile, THREE.Mesh>()
  private readonly arrowGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 5).rotateX(Math.PI / 2)
  private readonly rockGeo = new THREE.IcosahedronGeometry(0.9, 0)

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  /** Make every kind once so its shaders compile before the fight. */
  warmUp(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const g = new THREE.Group()
    for (const k of ['golem', 'slime', 'bat', 'soldier', 'archer', 'wolf', 'boar', 'hawk', 'boss'] as EnemyKind[]) g.add(build(k).root)
    g.position.set(0, -50, 0)
    this.scene.add(g)
    renderer.compile(this.scene, camera)
    this.scene.remove(g)
  }

  private add(n: Npc): Body {
    const rig = build(n.kind)
    const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW)
    shadow.scale.setScalar(n.spec.radius * 1.2)
    shadow.renderOrder = 1
    const bar = new THREE.Group()
    const bg = new THREE.Mesh(BAR_GEO, BAR_BG)
    const fill = new THREE.Mesh(BAR_GEO, BAR_FG)
    const w = Math.max(0.8, n.spec.radius * 1.6)
    bg.scale.set(w + 0.06, 0.16, 1)
    fill.scale.set(w, 0.1, 1)
    fill.position.z = 0.001
    bg.renderOrder = fill.renderOrder = 20
    bar.add(bg, fill)
    bar.visible = false
    bar.userData.w = w
    this.scene.add(rig.root, shadow, bar)
    const b: Body = { rig, shadow, bar, fill, warn: null, lastX: n.x, lastZ: n.z, walk: 0, died: null, hitFlash: 0, spin: 0 }
    this.bodies.set(n, b)
    return b
  }

  /** `n` was just hurt: a white flash. */
  flash(n: Npc): void {
    const b = this.bodies.get(n)
    if (b) b.hitFlash = 1
  }

  /** `n` went down at `t`: it crumbles and fades over a moment. */
  fall(n: Npc, t: number): void {
    const b = this.bodies.get(n)
    if (b && b.died === null) b.died = t
  }

  /** The body of `n`, for hand-held effects (null if it has none). */
  rootOf(n: Npc): THREE.Object3D | null {
    return this.bodies.get(n)?.rig.root ?? null
  }

  update(npcs: readonly Npc[], projectiles: readonly Projectile[], t: number, dt: number, camera: THREE.Camera): void {
    for (const n of npcs) if (!this.bodies.has(n)) this.add(n)
    for (const [n, b] of this.bodies) {
      if (b.died !== null || !npcs.includes(n)) {
        b.died ??= t
        if (this.dissolve(n, b, t)) this.bodies.delete(n)
        continue
      }
      this.pose(n, b, t, dt, camera)
    }
    this.updateShots(projectiles, t)
  }

  private dissolve(n: Npc, b: Body, t: number): boolean {
    const k = (t - b.died!) / 0.7
    const r = b.rig.root
    if (k >= 1) {
      this.scene.remove(r, b.shadow, b.bar)
      if (b.warn) this.scene.remove(b.warn)
      return true
    }
    r.scale.setScalar(Math.max(0.01, 1 - k * k))
    r.position.y = n.y - k * n.spec.height * 0.3
    r.rotation.z = k * 0.6
    b.rig.glow.emissive.copy(b.rig.calm).multiplyScalar(1 + 3 * k)
    b.shadow.scale.setScalar(n.spec.radius * 1.2 * (1 - k))
    b.bar.visible = false
    if (b.warn) b.warn.visible = false
    return false
  }

  private pose(n: Npc, b: Body, t: number, dt: number, camera: THREE.Camera): void {
    const r = b.rig
    const moved = Math.hypot(n.x - b.lastX, n.z - b.lastZ)
    b.lastX = n.x
    b.lastZ = n.z
    b.walk += moved * (n.kind === 'boss' ? 0.6 : n.spec.radius < 0.7 ? 3.2 : 2)
    r.root.position.set(n.x, n.y, n.z)
    r.root.rotation.set(0, n.yaw, 0)
    r.root.scale.setScalar(1)
    const stride = Math.sin(b.walk)
    const moving = moved / Math.max(dt, 1e-3) > 0.3
    // Legs and arms swing with the stride.
    r.legs.forEach((l, i) => (l.rotation.x = moving ? stride * 0.6 * (i % 2 === 0 ? 1 : -1) * (i >= 2 ? -1 : 1) : 0))
    r.arms.forEach((a, i) => (a.rotation.x = moving ? -stride * 0.45 * (i === 0 ? 1 : -1) : 0))
    r.wings.forEach((w, i) => (w.rotation.z = Math.sin(t * (n.kind === 'bat' ? 18 : 7) + i * Math.PI) * 0.6 * (i === 0 ? 1 : -1)))
    r.body.rotation.set(0, 0, 0)
    r.body.position.set(0, 0, 0)
    r.body.scale.setScalar(r.size)
    // Slimes hop and squash.
    if (n.kind === 'slime' || n.kind === 'slimelet') {
      const hop = Math.abs(Math.sin(b.walk * 0.7))
      r.body.position.y = moving ? hop * 0.35 * n.spec.height : 0
      r.body.scale.set(1 + (1 - hop) * 0.15, 1 - (1 - hop) * 0.15, 1 + (1 - hop) * 0.15)
    }
    // State poses.
    const hot = n.state === 'windup' ? 1 - Math.max(0, n.timer) / n.spec.windup : 0
    if (n.state === 'windup') {
      r.arms.forEach((a) => (a.rotation.x = -2.4 * hot))
      r.body.rotation.x = -0.25 * hot
      if (n.spec.attack === 'charge') r.body.position.z = -0.3 * hot
      if (n.kind === 'slime' || n.kind === 'slimelet') r.body.scale.set(1 + 0.3 * hot, 1 - 0.3 * hot, 1 + 0.3 * hot)
    } else if (n.state === 'recover') {
      r.arms.forEach((a) => (a.rotation.x = 0.9 * Math.max(0, n.timer / n.spec.recover)))
      r.body.rotation.x = 0.2 * Math.max(0, n.timer / n.spec.recover)
    } else if (n.state === 'stagger') {
      r.body.rotation.x = 0.4 * Math.sin(t * 30) * 0.5 + 0.3
      r.body.rotation.z = 0.25 * Math.sin(t * 23)
    } else if (n.state === 'strike' && n.spec.attack === 'charge') {
      r.body.rotation.x = 0.25
      r.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 28 + i) * 0.9))
    } else if (n.state === 'held') {
      r.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 20 + i * 1.7) * 0.9))
      r.arms.forEach((a, i) => (a.rotation.x = Math.sin(t * 17 + i) * 1.2 - 1))
      r.body.rotation.z = Math.sin(t * 6) * 0.3
    } else if (n.state === 'flung') {
      b.spin += dt * 9
      r.body.rotation.set(b.spin, 0, b.spin * 0.6)
    } else if (n.state === 'rise') {
      r.body.rotation.x = 0
    }
    // Glow: calm colour, hot while winding up, white when hit.
    b.hitFlash = Math.max(0, b.hitFlash - dt * 5)
    r.glow.emissive.copy(r.calm).lerp(HOT, Math.min(1, hot * 1.3))
    r.glow.emissiveIntensity = 1.8 + hot * (2 + 2 * Math.sin(t * 30)) + b.hitFlash * 4
    if (b.hitFlash > 0) r.glow.emissive.lerp(new THREE.Color(1, 1, 1), b.hitFlash)
    // Shadow on the ground, fainter for flyers high up.
    b.shadow.position.set(n.x, 0.03, n.z)
    const up = Math.max(0, n.y)
    b.shadow.scale.setScalar(n.spec.radius * 1.2 * (1 + up * 0.05))
    b.shadow.visible = n.state !== 'rise' || hoverHeight(n) > 0
    // Health bar over the head once it is hurt (the boss has its own bar on the HUD).
    const hurt = n.hp < n.maxHp && n.kind !== 'boss'
    b.bar.visible = hurt
    if (hurt) {
      const w = b.bar.userData.w as number
      const k = n.hp / n.maxHp
      b.fill.scale.x = Math.max(0.001, w * k)
      b.fill.position.x = -(w * (1 - k)) / 2
      b.bar.position.set(n.x, n.y + n.spec.height + 0.45, n.z)
      b.bar.quaternion.copy(camera.quaternion)
    }
    // Ground warning under a boss slam and along a boar's charge.
    this.warning(n, b, hot)
    if (n.state === 'rise') r.root.position.y = n.y
    void RISE_S
  }

  private warning(n: Npc, b: Body, hot: number): void {
    const wants = n.state === 'windup' && (n.kind === 'boss' || n.spec.attack === 'charge') && n.alt !== 'rock'
    if (!wants) {
      if (b.warn) b.warn.visible = false
      return
    }
    if (!b.warn) {
      b.warn = new THREE.Mesh(n.kind === 'boss' ? DISC_GEO : LANE_GEO, WARN.clone())
      b.warn.renderOrder = 2
      this.scene.add(b.warn)
    }
    const w = b.warn
    w.visible = true
    ;(w.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.35 * hot
    if (n.kind === 'boss') {
      w.position.set(n.x + Math.sin(n.yaw) * n.spec.reach * 0.5, 0.04, n.z + Math.cos(n.yaw) * n.spec.reach * 0.5)
      w.scale.setScalar(n.spec.reach * (0.6 + 0.4 * hot))
    } else {
      w.position.set(n.x, 0.04, n.z)
      w.rotation.y = n.yaw
      w.scale.set(n.spec.radius * 2.4, 1, n.spec.reach + 4)
    }
  }

  private updateShots(projectiles: readonly Projectile[], t: number): void {
    for (const p of projectiles) {
      if (this.shots.has(p)) continue
      const o = p.rock ? new THREE.Mesh(this.rockGeo, M.stoneDark) : new THREE.Group().add(new THREE.Mesh(this.arrowGeo, M.wood), box(0.08, 0.08, 0.18, M.steel, 0, 0, 0.55))
      this.scene.add(o)
      this.shots.set(p, o)
      // Where it will land: a ring on the ground, so it can be stepped out of.
      const mark = new THREE.Mesh(RING_GEO, WARN.clone())
      mark.position.set(p.to.x, 0.05, p.to.z)
      mark.scale.setScalar(p.rock ? 2.6 : 1.3)
      mark.renderOrder = 2
      this.scene.add(mark)
      this.marks.set(p, mark)
    }
    for (const [p, o] of this.shots) {
      if (!projectiles.includes(p)) {
        this.scene.remove(o, this.marks.get(p)!)
        this.shots.delete(p)
        this.marks.delete(p)
        continue
      }
      const k = Math.min(1, (t - p.t0) / p.dur)
      const arc = (p.rock ? 9 : 2.5) * 4 * k * (1 - k)
      const y = p.from.y + (1.2 - p.from.y) * k + arc
      const x = p.from.x + (p.to.x - p.from.x) * k
      const z = p.from.z + (p.to.z - p.from.z) * k
      const prev = o.position.clone()
      o.position.set(x, y, z)
      if (p.rock) o.rotation.set(t * 5, t * 3, 0)
      else if (prev.distanceToSquared(o.position) > 1e-6) o.lookAt(prev.lerp(o.position, 2))
      ;((this.marks.get(p)!.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.5 * k)
    }
  }

  clear(): void {
    for (const [, b] of this.bodies) this.scene.remove(b.rig.root, b.shadow, b.bar, ...(b.warn ? [b.warn] : []))
    for (const [p, o] of this.shots) this.scene.remove(o, this.marks.get(p)!)
    this.bodies.clear()
    this.shots.clear()
    this.marks.clear()
  }
}
