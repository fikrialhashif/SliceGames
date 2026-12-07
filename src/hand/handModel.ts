import * as THREE from 'three'
import { CAMERA_ASPECT, HAND_DISTANCE, HAND_SIZE } from '../config'
import type { Landmark, Vec2 } from '../types'

/** Parent of each landmark 1..20 (MediaPipe hand topology) → 20 bones. */
const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]
const TIPS = [8, 12]
const NAIL_TIPS = [4, 8, 12, 16, 20]
/** Palm outline (wrist, thumb base, knuckles); a hypothenar point is added between 17 and 0. */
const PALM_OUTLINE = [0, 1, 2, 5, 9, 13, 17]
/** Half the palm's thickness (m). */
const PALM_HALF_THICKNESS = 0.0135
/** The landmark that sits exactly on the screen point (index fingertip). */
const ANCHOR = 8

const SKIN = 0xe0ac85
const NAIL = 0xf3cfc0
const GLOW_INTENSITY = 2

/**
 * Finger radius (m) at each landmark, from average adult hands: the thumb is
 * the thickest, the pinky the thinnest, and every finger tapers to its tip.
 */
const RADIUS = [
  0.022, // wrist
  0.0145, 0.0132, 0.0115, 0.0101, // thumb
  0.0109, 0.0101, 0.0092, 0.0083, // index
  0.0115, 0.0106, 0.0095, 0.0085, // middle
  0.0108, 0.0099, 0.009, 0.0081, // ring
  0.0095, 0.0087, 0.0079, 0.0072, // pinky
]
/** Radius at the base of the bone ending at landmark i (metacarpals stay inside the palm). */
const baseRadius = (i: number) => (PARENT[i] === 0 ? RADIUS[i] * (i === 1 ? 1 : 0.85) : RADIUS[PARENT[i]])

const UP = new THREE.Vector3(0, 1, 0)

const SLEEVE = 0x2f3f6e
const CUFF = 0xd8c9a8
/** Player's right shoulder in camera space (m): right, below and just behind the eye. */
const SHOULDER = new THREE.Vector3(0.22, -0.32, 0.08)
const FOREARM_LENGTH = 0.27
const FOREARM_RADIUS = 0.024
const SLEEVE_RADIUS = 0.04
const UPPER_ARM_RADIUS = 0.05
/** The sleeve covers the forearm from this fraction of its length (from the wrist). */
const SLEEVE_FROM = 0.4

/** Point a unit-height cylinder (origin at its base, +y up) from `from` to `to`. */
function placeLimb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, radius: number): void {
  const v = to.clone().sub(from)
  const len = v.length()
  mesh.position.copy(from)
  mesh.scale.set(radius, Math.max(len, 1e-4), radius)
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(UP, v.divideScalar(len))
}

/**
 * 3D human hand driven by MediaPipe landmarks, drawn in front of the FPP
 * camera: tapered rounded finger segments with smooth knuckles, a solid palm,
 * fingernails, and the arm in a sleeve.
 */
export class HandModel {
  readonly group = new THREE.Group()
  readonly bones: THREE.Mesh[] = []
  /** Forearm (skin) from the wrist to the elbow, the sleeve over it, and the upper arm to the shoulder. */
  readonly forearm: THREE.Mesh
  readonly sleeve: THREE.Mesh
  readonly upperArm: THREE.Mesh
  readonly elbow: THREE.Mesh
  private readonly cuff: THREE.Mesh
  readonly palm: THREE.Mesh
  /** Nails of the thumb, index, middle, ring and pinky. */
  readonly nails: THREE.Mesh[] = []
  private readonly joints: THREE.Mesh[] = []
  private readonly tipMaterial: THREE.MeshStandardMaterial
  private readonly local = Array.from({ length: 21 }, () => new THREE.Vector3())

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 })
    this.tipMaterial = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6, emissive: 0xffc040, emissiveIntensity: 0 })
    const jointGeo = new THREE.SphereGeometry(1, 12, 8)
    for (let i = 0; i < 21; i++) {
      const j = new THREE.Mesh(jointGeo, TIPS.includes(i) ? this.tipMaterial : skin)
      j.scale.setScalar(RADIUS[i])
      this.joints.push(j)
      this.group.add(j)
      if (i > 0) {
        // Open tapered tube; the joint spheres round off both ends like a capsule.
        const geo = new THREE.CylinderGeometry(RADIUS[i], baseRadius(i), 1, 10, 1, true).translate(0, 0.5, 0)
        const b = new THREE.Mesh(geo, skin)
        this.bones.push(b)
        this.group.add(b)
      }
    }
    // Solid palm: outline (+ hypothenar point) on both faces with a slightly domed centre.
    const n = PALM_OUTLINE.length + 1
    const palmGeo = new THREE.BufferGeometry()
    palmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((2 * n + 2) * 3), 3))
    const idx: number[] = []
    const top = (k: number) => k % n
    const bot = (k: number) => n + (k % n)
    const cTop = 2 * n
    const cBot = 2 * n + 1
    for (let k = 0; k < n; k++) {
      idx.push(cTop, top(k), top(k + 1))
      idx.push(cBot, bot(k + 1), bot(k))
      idx.push(top(k), bot(k), bot(k + 1), top(k), bot(k + 1), top(k + 1))
    }
    palmGeo.setIndex(idx)
    this.palm = new THREE.Mesh(palmGeo, skin)
    this.group.add(this.palm)

    const nailMat = new THREE.MeshStandardMaterial({ color: NAIL, roughness: 0.3 })
    const nailGeo = new THREE.SphereGeometry(1, 10, 6)
    for (let k = 0; k < NAIL_TIPS.length; k++) {
      const nail = new THREE.Mesh(nailGeo, nailMat)
      this.nails.push(nail)
      this.group.add(nail)
    }

    const cloth = new THREE.MeshStandardMaterial({ color: SLEEVE, roughness: 0.85 })
    const limbGeo = new THREE.CylinderGeometry(1.25, 1, 1, 14, 1).translate(0, 0.5, 0)
    this.forearm = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1, 1, 14, 1).translate(0, 0.5, 0), skin)
    this.sleeve = new THREE.Mesh(limbGeo, cloth)
    this.upperArm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1).translate(0, 0.5, 0), cloth)
    this.elbow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), cloth)
    this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: CUFF, roughness: 0.8 }))
    this.group.add(this.forearm, this.sleeve, this.upperArm, this.elbow, this.cuff)
    this.group.visible = false
  }

  /** Joint mesh for landmark i (for tests/effects). */
  joint(i: number): THREE.Mesh {
    return this.joints[i]
  }

  update(lm: Landmark[] | null, screen: Vec2, camera: THREE.PerspectiveCamera, glow: boolean): void {
    if (!lm || lm.length !== 21) {
      this.group.visible = false
      return
    }
    this.group.visible = true
    this.tipMaterial.emissiveIntensity = glow ? GLOW_INTENSITY : 0

    // Place the group on the ray through the screen point, oriented like the camera.
    camera.updateMatrixWorld()
    const camPos = camera.getWorldPosition(new THREE.Vector3())
    const dir = new THREE.Vector3(screen.x, screen.y, 0.5).unproject(camera).sub(camPos).normalize()
    this.group.position.copy(camPos).addScaledVector(dir, HAND_DISTANCE)
    camera.getWorldQuaternion(this.group.quaternion)

    // Landmarks → camera-space offsets from the anchor: mirror x (selfie view),
    // image y down → up, MediaPipe z (smaller = closer) → toward camera (+z).
    const toLocal = (p: Landmark, out: THREE.Vector3) => out.set(-p.x * CAMERA_ASPECT, -p.y, -p.z * CAMERA_ASPECT)
    const a = toLocal(lm[ANCHOR], new THREE.Vector3())
    const w = toLocal(lm[0], new THREE.Vector3())
    const m = toLocal(lm[9], new THREE.Vector3())
    const span = w.distanceTo(m)
    const scale = span > 1e-6 ? HAND_SIZE / span : 0
    for (let i = 0; i < 21; i++) toLocal(lm[i], this.local[i]).sub(a).multiplyScalar(scale)

    for (let i = 0; i < 21; i++) this.joints[i].position.copy(this.local[i])
    for (let i = 1; i < 21; i++) {
      const from = this.local[PARENT[i]]
      const v = this.local[i].clone().sub(from)
      const len = v.length()
      const b = this.bones[i - 1]
      b.position.copy(from)
      b.scale.set(1, Math.max(len, 1e-4), 1)
      if (len > 1e-6) b.quaternion.setFromUnitVectors(UP, v.divideScalar(len))
    }
    this.updateArm(camera)

    const palmNormal = this.updatePalm()
    this.updateNails(palmNormal)
  }

  /** Rebuild the palm volume around the current landmarks; returns the normal of the palm side. */
  private updatePalm(): THREE.Vector3 {
    const L = this.local
    // For a right hand this points out of the palm (the fixture's palm faces the camera).
    const normal = L[5].clone().sub(L[0]).cross(L[17].clone().sub(L[0])).normalize()
    const outline = PALM_OUTLINE.map((i) => L[i].clone())
    const centre = outline.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(outline.length)
    const mid = L[17].clone().lerp(L[0], 0.5)
    outline.push(mid.addScaledVector(mid.clone().sub(centre), 0.35))
    // Keep the outline counter-clockwise around the normal so faces point outward.
    let turn = 0
    for (let k = 0; k < outline.length; k++) {
      const a = outline[k].clone().sub(centre)
      const b = outline[(k + 1) % outline.length].clone().sub(centre)
      turn += a.cross(b).dot(normal)
    }
    if (turn < 0) outline.reverse()
    const pos = this.palm.geometry.attributes.position as THREE.BufferAttribute
    const n = outline.length
    const t = PALM_HALF_THICKNESS
    outline.forEach((p, k) => {
      pos.setXYZ(k, p.x + normal.x * t, p.y + normal.y * t, p.z + normal.z * t)
      pos.setXYZ(n + k, p.x - normal.x * t, p.y - normal.y * t, p.z - normal.z * t)
    })
    const dome = t * 1.15
    pos.setXYZ(2 * n, centre.x + normal.x * dome, centre.y + normal.y * dome, centre.z + normal.z * dome)
    pos.setXYZ(2 * n + 1, centre.x - normal.x * dome, centre.y - normal.y * dome, centre.z - normal.z * dome)
    pos.needsUpdate = true
    this.palm.geometry.computeVertexNormals()
    this.palm.geometry.computeBoundingSphere()
    this.palm.geometry.computeBoundingBox()
    return normal
  }

  /** Each nail lies on the back of its fingertip, along the last segment. */
  private updateNails(palmNormal: THREE.Vector3): void {
    const L = this.local
    const back = palmNormal.clone().negate()
    const m = new THREE.Matrix4()
    NAIL_TIPS.forEach((tip, k) => {
      const r = RADIUS[tip]
      const along = L[tip].clone().sub(L[PARENT[tip]]).normalize()
      // The thumb faces sideways: tilt its nail away from the index finger.
      const out = tip === 4 ? back.clone().add(L[3].clone().sub(L[5]).normalize().multiplyScalar(0.8)) : back.clone()
      const d = out.addScaledVector(along, -out.dot(along)).normalize()
      const side = new THREE.Vector3().crossVectors(along, d)
      const nail = this.nails[k]
      nail.position.copy(L[tip]).addScaledVector(along, -r * 0.9).addScaledVector(d, r * 0.75)
      nail.quaternion.setFromRotationMatrix(m.makeBasis(side, along, d))
      nail.scale.set(r * 0.95, r * 1.5, r * 0.35)
    })
  }

  /** Forearm continues the hand's axis, bending toward the player's shoulder. */
  private updateArm(camera: THREE.PerspectiveCamera): void {
    const wrist = this.local[0]
    const axis = wrist.clone().sub(this.local[9]).normalize()
    // Group origin in camera space → shoulder in group space (same orientation).
    const groupInCam = this.group.position.clone().sub(camera.getWorldPosition(new THREE.Vector3()))
    groupInCam.applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()).invert())
    const shoulder = SHOULDER.clone().sub(groupInCam)
    const toShoulder = shoulder.clone().sub(wrist).normalize()
    const elbow = wrist.clone().addScaledVector(axis.lerp(toShoulder, 0.6).normalize(), FOREARM_LENGTH)

    // Start a little inside the palm so wrist and forearm join without a gap.
    placeLimb(this.forearm, wrist.clone().addScaledVector(axis, -0.02), elbow, FOREARM_RADIUS)
    const sleeveStart = wrist.clone().lerp(elbow, SLEEVE_FROM)
    placeLimb(this.sleeve, sleeveStart, elbow, SLEEVE_RADIUS * 0.85)
    placeLimb(this.cuff, sleeveStart, sleeveStart.clone().lerp(elbow, 0.12), SLEEVE_RADIUS * 1.15)
    placeLimb(this.upperArm, elbow, shoulder, UPPER_ARM_RADIUS)
    this.elbow.position.copy(elbow)
    this.elbow.scale.setScalar(UPPER_ARM_RADIUS * 1.05)
  }
}
