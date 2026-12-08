import * as THREE from 'three'
import { CITY_SIZE } from '../config'
import type { Cuttable } from '../types'
import { mulberry32 } from './city'
import { stuntPose, STUNT_TIME, thrustJets, TRICKS, type Jet, type Trick } from './neon'
import { carMesh } from './street'

const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
const s = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** Bird: tiny body and two wings whose tips sit at y=1, so scaling y flaps them. */
function birdGeometry(): THREE.BufferGeometry {
  // prettier-ignore
  const p = [
    0.28, 0, 0, -0.22, 0, 0, 0, 1, 0.75, // left wing
    -0.22, 0, 0, 0.28, 0, 0, 0, 1, -0.75, // right wing
    0.34, 0.02, 0, -0.3, 0.02, 0.05, -0.3, 0.02, -0.05, // body
  ]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.computeVertexNormals()
  return g
}

interface Flock {
  centre: THREE.Vector3
  radius: number
  speed: number
  angle: number
}

/** Small flocks circling high over the city in V formation, flapping. */
export class Birds {
  readonly mesh: THREE.InstancedMesh
  private readonly flocks: Flock[] = []
  private readonly perFlock: number
  private readonly phase: number[] = []
  private time = 0

  constructor(scene: THREE.Scene, seed: number, flocks = 3, perFlock = 7, color: THREE.ColorRepresentation = 0x2e2a33) {
    const rand = mulberry32(seed)
    this.perFlock = perFlock
    const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })
    this.mesh = new THREE.InstancedMesh(birdGeometry(), mat, flocks * perFlock)
    this.mesh.frustumCulled = false
    for (let f = 0; f < flocks; f++) {
      this.flocks.push({
        centre: new THREE.Vector3((rand() * 2 - 1) * 60, 32 + rand() * 30, (rand() * 2 - 1) * 60),
        radius: 30 + rand() * 40,
        speed: (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.08),
        angle: rand() * Math.PI * 2,
      })
    }
    for (let i = 0; i < flocks * perFlock; i++) this.phase.push(rand() * Math.PI * 2)
    scene.add(this.mesh)
    this.update(0)
  }

  update(dt: number): void {
    this.time += dt
    this.flocks.forEach((f, fi) => {
      f.angle += f.speed * dt
      const dir = Math.sign(f.speed)
      const leader = new THREE.Vector3(Math.cos(f.angle), 0, Math.sin(f.angle)).multiplyScalar(f.radius).add(f.centre)
      const fwd = new THREE.Vector3(-Math.sin(f.angle) * dir, 0, Math.cos(f.angle) * dir)
      const side = new THREE.Vector3().crossVectors(fwd, UP)
      const yaw = Math.atan2(-fwd.z, fwd.x)
      for (let k = 0; k < this.perFlock; k++) {
        const i = fi * this.perFlock + k
        const rank = Math.ceil(k / 2)
        const lr = k === 0 ? 0 : k % 2 ? 1 : -1
        v.copy(leader).addScaledVector(fwd, -rank * 1.6).addScaledVector(side, lr * rank * 1.3)
        v.y += Math.sin(this.time * 0.8 + this.phase[i]) * 0.4
        const flap = Math.sin(this.time * 9 + this.phase[i]) * 0.45 + 0.1
        q.setFromEuler(e.set(0, yaw, 0))
        s.set(1, flap, 1).multiplyScalar(0.9)
        this.mesh.setMatrixAt(i, m4.compose(v, q, s))
      }
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }

  positions(): THREE.Vector3[] {
    const out: THREE.Vector3[] = []
    for (let i = 0; i < this.mesh.count; i++) {
      this.mesh.getMatrixAt(i, m4)
      out.push(new THREE.Vector3().setFromMatrixPosition(m4))
    }
    return out
  }
}

const LEAF_COLORS = [0x6aa84f, 0x8fbf4a, 0xd9b341, 0xe08a3a, 0x4f9a4a].map((c) => new THREE.Color(c))

interface Leaf {
  p: THREE.Vector3
  fall: number
  sway: number
  phase: number
  spin: THREE.Vector3
  age: number
  life: number
}

/** Leaves fluttering down from tree crowns; they rest on the ground, then vanish. */
export class Leaves {
  private readonly mesh: THREE.InstancedMesh
  private readonly leaves: Leaf[] = []
  private readonly max: number
  private time = 0

  constructor(scene: THREE.Scene, max = 120) {
    this.max = max
    const g = new THREE.PlaneGeometry(0.2, 0.13)
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, flatShading: true, roughness: 0.9 })
    this.mesh = new THREE.InstancedMesh(g, mat, max)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  get count(): number {
    return this.leaves.length
  }

  spawn(at: THREE.Vector3, n: number, radius: number): void {
    for (let k = 0; k < n && this.leaves.length < this.max; k++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * radius
      const i = this.leaves.length
      this.leaves.push({
        p: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + (Math.random() - 0.5) * radius * 0.6, at.z + Math.sin(a) * r),
        fall: 0.7 + Math.random() * 0.6,
        sway: 0.4 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        age: 0,
        life: 6 + Math.random() * 3,
      })
      this.mesh.setColorAt(i, LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)])
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  update(dt: number): void {
    this.time += dt
    const col = new THREE.Color()
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const l = this.leaves[i]
      l.age += dt
      if (l.age >= l.life) {
        const last = this.leaves.pop()!
        if (i < this.leaves.length) {
          this.leaves[i] = last
          this.mesh.getColorAt(this.leaves.length, col)
          this.mesh.setColorAt(i, col)
        }
        continue
      }
      if (l.p.y > 0.03) {
        l.p.y = Math.max(0.03, l.p.y - l.fall * dt)
        l.p.x += Math.sin(this.time * 2.2 + l.phase) * l.sway * dt
        l.p.z += Math.cos(this.time * 1.7 + l.phase) * l.sway * dt
      }
    }
    this.leaves.forEach((l, i) => {
      const grounded = l.p.y <= 0.03
      const t = grounded ? 0 : this.time
      q.setFromEuler(grounded ? e.set(-Math.PI / 2, l.phase, 0) : e.set(l.spin.x * t, l.spin.y * t, l.spin.z * t))
      const shrink = Math.min(1, (l.life - l.age) / 0.6)
      this.mesh.setMatrixAt(i, m4.compose(l.p, q, s.setScalar(shrink)))
    })
    this.mesh.count = this.leaves.length
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  heights(): number[] {
    return this.leaves.map((l) => l.p.y)
  }
}

interface Puff {
  p: THREE.Vector3
  age: number
  life: number
  size: number
}

interface Emitter {
  mesh: THREE.Mesh
  local: THREE.Vector3
  next: number
}

const SMOKE_WIND = new THREE.Vector3(0.9, 0, 0.4)

/** Grey puffs rising from roof chimneys (city objects with userData.chimney). */
export class Smoke {
  private readonly mesh: THREE.InstancedMesh
  private readonly puffs: Puff[] = []
  private emitterList: Emitter[] = []
  private readonly max: number

  constructor(scene: THREE.Scene, objects: Cuttable[], max = 240) {
    this.max = max
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9d3cf, flatShading: true, roughness: 1, emissive: 0x3a3330 })
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, max)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
    for (const o of objects) {
      const c = o.mesh.userData.chimney as THREE.Vector3 | undefined
      if (c) this.emitterList.push({ mesh: o.mesh, local: c.clone(), next: Math.random() * 0.5 })
    }
  }

  get count(): number {
    return this.puffs.length
  }

  get emitters(): number {
    return this.emitterList.length
  }

  update(dt: number): void {
    this.emitterList = this.emitterList.filter((em) => em.mesh.parent !== null)
    for (const em of this.emitterList) {
      em.next -= dt
      if (em.next > 0 || this.puffs.length >= this.max) continue
      em.next = 0.35 + Math.random() * 0.3
      const p = em.local.clone().applyMatrix4(em.mesh.matrixWorld)
      this.puffs.push({ p, age: 0, life: 3.5 + Math.random() * 1.5, size: 0.35 + Math.random() * 0.2 })
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const f = this.puffs[i]
      f.age += dt
      if (f.age >= f.life) {
        this.puffs[i] = this.puffs[this.puffs.length - 1]
        this.puffs.pop()
        continue
      }
      f.p.y += (1.4 - f.age * 0.15) * dt
      f.p.addScaledVector(SMOKE_WIND, dt * Math.min(1, f.age))
    }
    this.puffs.forEach((f, i) => {
      const k = f.age / f.life
      const grow = f.size * (1 + k * 3)
      const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1
      q.setFromEuler(e.set(f.age * 0.4, f.age * 0.6, 0))
      this.mesh.setMatrixAt(i, m4.compose(f.p, q, s.setScalar(grow * fade)))
    })
    this.mesh.count = this.puffs.length
    this.mesh.instanceMatrix.needsUpdate = true
  }

  heights(): number[] {
    return this.puffs.map((f) => f.p.y)
  }
}

/** Distance of a lane from its road's centre line (keep left: 4 m lanes on an 8 m road). */
export const LANE_OFFSET = 2
const CAR_HALF = 2.1
const BRAKE_LOOKAHEAD = 14
const STOP_GAP = 4

interface Driver {
  obj: Cuttable
  heading: THREE.Vector3
  axis: 'x' | 'z'
  target: number
  speed: number
  /** seconds until the next stunt hop (stunt traffic only) */
  nextStunt: number
  stunt: { t: number; trick: Trick } | null
}

export interface TrafficOptions {
  /** car body to build (default: the plain city car) */
  make?: (rand: () => number) => THREE.Mesh
  /** cars hop now and then and turn over in the air (neon roadsters) */
  stunts?: boolean
  /** each frame of a stunt: the air jets driving it (for the smoke) */
  onThrust?: (mesh: THREE.Mesh, jets: Jet[], dt: number) => void
}

const STUNT_GAP_MIN = 4
const STUNT_GAP_MAX = 11
/** Free road needed ahead before a car will hop (m). */
const STUNT_CLEAR = 22
const qYaw = new THREE.Quaternion()
const qTrick = new THREE.Quaternion()
const eTrick = new THREE.Euler(0, 0, 0, 'YZX')

/**
 * Cars driving along road lanes. Each is a cuttable city object (kind 'car',
 * userData.moving) that the caller adds to the world; `onMove` reports every
 * move so a kinematic physics body can follow. A car cut away (removed from
 * the scene) leaves the traffic. Cars brake for the player and the car ahead.
 */
export class Traffic {
  private drivers: Driver[] = []
  private readonly onMove: (mesh: THREE.Mesh) => void
  private readonly stunts: boolean
  private readonly onThrust: TrafficOptions['onThrust']
  private readonly rand: () => number

  constructor(scene: THREE.Scene, seed: number, roads: number[], n = 10, onMove: (mesh: THREE.Mesh) => void = () => {}, opts: TrafficOptions = {}) {
    const rand = mulberry32(seed)
    this.rand = mulberry32(seed + 1)
    this.stunts = opts.stunts ?? false
    this.onThrust = opts.onThrust
    const make = opts.make ?? carMesh
    this.onMove = onMove
    const half = CITY_SIZE / 2
    for (let i = 0; i < n; i++) {
      const axis: 'x' | 'z' = rand() < 0.5 ? 'x' : 'z'
      const dir = rand() < 0.5 ? 1 : -1
      const road = roads[Math.floor(rand() * roads.length)]
      const heading = axis === 'x' ? new THREE.Vector3(dir, 0, 0) : new THREE.Vector3(0, 0, dir)
      const left = new THREE.Vector3(heading.z, 0, -heading.x)
      const along = (rand() * 2 - 1) * (half - 5)
      const mesh = make(rand)
      mesh.position.set(axis === 'x' ? along : road, 0, axis === 'x' ? road : along).addScaledVector(left, LANE_OFFSET)
      // nose (+x) along the heading
      mesh.rotation.y = Math.atan2(-heading.z, heading.x)
      mesh.castShadow = false // moving casters would re-render the shadow map every frame
      mesh.receiveShadow = true
      mesh.userData.kind = 'car'
      mesh.userData.moving = true
      mesh.updateMatrixWorld()
      scene.add(mesh)
      const target = 9 + rand() * 4
      this.drivers.push({
        obj: { mesh, cuttable: true, dynamic: false },
        heading,
        axis,
        target,
        speed: target,
        nextStunt: this.stunts ? STUNT_GAP_MIN * rand() + 1 : Infinity,
        stunt: null,
      })
    }
  }

  get objects(): Cuttable[] {
    return this.drivers.map((d) => d.obj)
  }

  update(dt: number, player: THREE.Vector3): void {
    this.drivers = this.drivers.filter((d) => d.obj.mesh.parent !== null && d.obj.mesh.userData.moving)
    const half = CITY_SIZE / 2
    for (const d of this.drivers) {
      const p = d.obj.mesh.position
      let ahead = Infinity
      const consider = (x: number, z: number) => {
        const dx = x - p.x
        const dz = z - p.z
        const fwd = dx * d.heading.x + dz * d.heading.z
        const lat = Math.abs(dx * d.heading.z - dz * d.heading.x)
        if (fwd > 0 && lat < 2.2) ahead = Math.min(ahead, fwd)
      }
      consider(player.x, player.z)
      for (const o of this.drivers) if (o !== d) consider(o.obj.mesh.position.x, o.obj.mesh.position.z)
      const gap = ahead - CAR_HALF
      // in the air a car can't brake
      if (!d.stunt) {
        if (gap < STOP_GAP) d.speed = 0
        else if (gap < BRAKE_LOOKAHEAD) d.speed = Math.max(0, d.speed - 25 * dt)
        else d.speed = Math.min(d.target, d.speed + 4 * dt)
      }
      p.addScaledVector(d.heading, d.speed * dt)
      if (this.stunts) this.stunt(d, dt, gap)
      if (p[d.axis] > half) p[d.axis] -= 2 * half
      if (p[d.axis] < -half) p[d.axis] += 2 * half
      d.obj.mesh.updateMatrixWorld()
      this.onMove(d.obj.mesh)
    }
  }

  /** Count down to the next hop; during one, lift the car and turn it over (nose stays on the heading). */
  private stunt(d: Driver, dt: number, gap: number): void {
    const m = d.obj.mesh
    if (!d.stunt) {
      d.nextStunt -= dt
      if (d.nextStunt > 0 || gap < STUNT_CLEAR || d.speed < d.target * 0.7) return
      d.stunt = { t: 0, trick: TRICKS[Math.floor(this.rand() * TRICKS.length)] }
    }
    d.stunt.t += dt
    const u = d.stunt.t / STUNT_TIME
    const pose = stuntPose(u, d.stunt.trick)
    qYaw.setFromAxisAngle(UP, Math.atan2(-d.heading.z, d.heading.x))
    // flip: nose up and over backwards (positive rotation about +z lifts the +x nose)
    qTrick.setFromEuler(eTrick.set(pose.roll, pose.yaw, pose.pitch))
    m.quaternion.copy(qYaw).multiply(qTrick)
    m.position.y = pose.y
    m.updateMatrixWorld()
    this.onThrust?.(m, thrustJets(u, d.stunt.trick), dt)
    if (u >= 1) {
      m.position.y = 0
      m.quaternion.copy(qYaw)
      d.stunt = null
      d.nextStunt = STUNT_GAP_MIN + this.rand() * (STUNT_GAP_MAX - STUNT_GAP_MIN)
    }
  }
}
