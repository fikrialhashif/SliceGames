import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** How long a bolt is drawn (s); the sky keeps glowing a little longer. */
export const BOLT_S = 0.32
const FLASH_FADE_S = 0.6
const TOP = 160

const CORE = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.4, 7), fog: false, depthWrite: false })
const GLOW = new THREE.MeshBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, fog: false, depthWrite: false })

/** Jagged path from `a` to `b` as tubes of radius `r`, with `forks` side branches. */
function boltGeometry(a: THREE.Vector3, b: THREE.Vector3, r: number, rand: () => number, forks: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const tube = (p: THREE.Vector3, q: THREE.Vector3, rad: number) => {
    const len = p.distanceTo(q)
    const g = new THREE.CylinderGeometry(rad, rad, len, 5, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()))
    g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
    parts.push(g)
  }
  const path = (from: THREE.Vector3, to: THREE.Vector3, n: number, rad: number, jag: number) => {
    const pts = [from.clone()]
    for (let i = 1; i < n; i++) {
      const p = from.clone().lerp(to, i / n)
      p.x += (rand() - 0.5) * jag
      p.z += (rand() - 0.5) * jag
      pts.push(p)
    }
    pts.push(to.clone())
    for (let i = 0; i < pts.length - 1; i++) tube(pts[i], pts[i + 1], rad)
    return pts
  }
  const main = path(a, b, 14, r, 9)
  for (let f = 0; f < forks; f++) {
    const s = main[2 + Math.floor(rand() * (main.length - 5))]
    const end = s.clone().add(new THREE.Vector3((rand() - 0.5) * 50, -20 - rand() * 30, (rand() - 0.5) * 50))
    path(s, end, 6, r * 0.6, 6)
  }
  return mergeGeometries(parts)!
}

/** Lightning: a bright forked bolt from the clouds down to a point, and the sky flash that goes with it. */
export class LightningFx {
  private readonly scene: THREE.Scene
  private bolt: THREE.Group | null = null
  private age = 0
  /** Sky flash strength 0..1 (fades on its own). */
  flash = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  get active(): boolean {
    return this.bolt !== null
  }

  /** A bolt down to `to` (world). */
  strike(to: THREE.Vector3, rand: () => number = Math.random): void {
    this.clearBolt()
    const from = to.clone().add(new THREE.Vector3((rand() - 0.5) * 40, 0, (rand() - 0.5) * 40)).setY(TOP)
    const g = new THREE.Group()
    const core = boltGeometry(from, to, 0.35, rand, 3)
    g.add(new THREE.Mesh(core, CORE), new THREE.Mesh(boltGeometryFatter(core), GLOW))
    g.renderOrder = 15
    this.scene.add(g)
    this.bolt = g
    this.age = 0
    this.flash = 1
  }

  /** A flash in the clouds with no bolt. */
  sheet(): void {
    this.flash = Math.max(this.flash, 0.55)
  }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt / FLASH_FADE_S)
    if (!this.bolt) return
    this.age += dt
    // Flickers twice before it goes.
    this.bolt.visible = this.age < BOLT_S && !(this.age > 0.08 && this.age < 0.13)
    if (this.age >= BOLT_S) this.clearBolt()
  }

  private clearBolt(): void {
    if (!this.bolt) return
    this.bolt.removeFromParent()
    for (const c of this.bolt.children) (c as THREE.Mesh).geometry.dispose()
    this.bolt = null
  }
}

/** The glow around a bolt: the same tubes pushed out from their own axis. */
function boltGeometryFatter(core: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = core.clone()
  const pos = g.attributes.position
  const nrm = g.attributes.normal
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + nrm.getX(i) * 0.9, pos.getY(i) + nrm.getY(i) * 0.9, pos.getZ(i) + nrm.getZ(i) * 0.9)
  return g
}
