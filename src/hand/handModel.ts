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
const PALM_HALF_THICKNESS = 0.015
/** Points around the smoothed palm outline. */
const PALM_SEGMENTS = 28
/** Rings from the rim inward: [shrink toward the centre, lift off the mid-plane in half-thicknesses]. */
const PALM_RINGS: [number, number][] = [
  [1, 0.55],
  [0.85, 0.92],
  [0.55, 1.12],
  [0.25, 1.22],
]
/** Lift of the palm's centre in half-thicknesses. */
const PALM_DOME = 1.25
/** The landmark that sits exactly on the screen point (index fingertip). */
const ANCHOR = 8

const SKIN = 0xeab89a
/** Reddish warm sheen at grazing angles: a cheap stand-in for light scattering under the skin. */
const SKIN_SHEEN = 0xff9a80
const NAIL = 0xf1cdbf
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

/** Player's right shoulder in camera space (m): right, below and just behind the eye. */
const SHOULDER = new THREE.Vector3(0.22, -0.32, 0.08)
const FOREARM_LENGTH = 0.3
/** Forearm radius at the wrist; it swells ~1.5× toward the elbow (muscle belly). */
const FOREARM_RADIUS = 0.025
const UPPER_ARM_RADIUS = 0.042

/** Soft, warm skin: physical material with a reddish sheen and a faint warm glow from within. */
function skinMaterial(emissive = 0x40160a, emissiveIntensity = 0.25): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: SKIN,
    roughness: 0.55,
    sheen: 0.6,
    sheenRoughness: 0.45,
    sheenColor: SKIN_SHEEN,
    emissive,
    emissiveIntensity,
  })
}

/**
 * Unit-length forearm (+y from wrist to elbow), radius 1 at the wrist: it
 * swells toward the elbow with a muscle belly in the middle. Rings are slightly flattened like a real forearm. Built as a
 * CylinderGeometry so tests can read radiusTop / radiusBottom.
 */
function forearmGeometry(): THREE.CylinderGeometry {
  const top = 1.5
  const g = new THREE.CylinderGeometry(top, 1, 1, 20, 8)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.5
    const linear = 1 + (top - 1) * y
    // Widens toward the elbow with a muscle belly bulging around the middle.
    const profile = 1 + (top - 1) * y + 0.22 * Math.sin(Math.PI * y)
    const k = profile / linear
    pos.setX(i, pos.getX(i) * k)
    pos.setZ(i, pos.getZ(i) * k * 0.85)
  }
  g.translate(0, 0.5, 0)
  g.computeVertexNormals()
  return g
}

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
 * fingernails, and a bare forearm running off the lower right of the view.
 */
export class HandModel {
  readonly group = new THREE.Group()
  readonly bones: THREE.Mesh[] = []
  /** Bare forearm from the wrist to the elbow, and the upper arm on to the shoulder. */
  readonly forearm: THREE.Mesh
  readonly upperArm: THREE.Mesh
  readonly elbow: THREE.Mesh
  readonly palm: THREE.Mesh
  /** Nails of the thumb, index, middle, ring and pinky. */
  readonly nails: THREE.Mesh[] = []
  private readonly joints: THREE.Mesh[] = []
  private readonly tipMaterial: THREE.MeshPhysicalMaterial
  private readonly local = Array.from({ length: 21 }, () => new THREE.Vector3())

  constructor() {
    const skin = skinMaterial()
    this.tipMaterial = skinMaterial(0xffc040, 0)
    const jointGeo = new THREE.SphereGeometry(1, 16, 12)
    for (let i = 0; i < 21; i++) {
      const j = new THREE.Mesh(jointGeo, TIPS.includes(i) ? this.tipMaterial : skin)
      j.scale.setScalar(RADIUS[i])
      this.joints.push(j)
      this.group.add(j)
      if (i > 0) {
        // Open tapered tube; the joint spheres round off both ends like a capsule.
        const geo = new THREE.CylinderGeometry(RADIUS[i], baseRadius(i), 1, 16, 1, true).translate(0, 0.5, 0)
        const b = new THREE.Mesh(geo, skin)
        this.bones.push(b)
        this.group.add(b)
      }
    }
    // Pillow-shaped palm: a smoothed outline, shrunk in rings toward a domed
    // centre on both faces (top = palm side, bottom = back of the hand).
    const M = PALM_SEGMENTS
    const ringCount = PALM_RINGS.length
    const perFace = ringCount * M + 1
    const palmGeo = new THREE.BufferGeometry()
    palmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * perFace * 3), 3))
    const idx: number[] = []
    const v = (face: number, ring: number, k: number) => face * perFace + ring * M + (k % M)
    const centreOf = (face: number) => face * perFace + ringCount * M
    for (let face = 0; face < 2; face++) {
      const quad = (a: number, b: number, c: number, d: number) => (face === 0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c))
      for (let r = 0; r + 1 < ringCount; r++) {
        for (let k = 0; k < M; k++) quad(v(face, r, k), v(face, r, k + 1), v(face, r + 1, k + 1), v(face, r + 1, k))
      }
      const last = ringCount - 1
      for (let k = 0; k < M; k++) {
        if (face === 0) idx.push(v(face, last, k), v(face, last, k + 1), centreOf(face))
        else idx.push(v(face, last, k + 1), v(face, last, k), centreOf(face))
      }
    }
    // Rim joining the outer rings of both faces.
    for (let k = 0; k < M; k++) idx.push(v(1, 0, k), v(0, 0, k + 1), v(0, 0, k), v(1, 0, k), v(1, 0, k + 1), v(0, 0, k + 1))
    palmGeo.setIndex(idx)
    this.palm = new THREE.Mesh(palmGeo, skin)
    this.group.add(this.palm)

    const nailMat = new THREE.MeshPhysicalMaterial({ color: NAIL, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.4 })
    const nailGeo = new THREE.SphereGeometry(1, 12, 8)
    for (let k = 0; k < NAIL_TIPS.length; k++) {
      const nail = new THREE.Mesh(nailGeo, nailMat)
      this.nails.push(nail)
      this.group.add(nail)
    }

    this.forearm = new THREE.Mesh(forearmGeometry(), skin)
    this.upperArm = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1, 1, 20, 1).translate(0, 0.5, 0), skin)
    this.elbow = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin)
    this.group.add(this.forearm, this.upperArm, this.elbow)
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
    const smooth = new THREE.CatmullRomCurve3(outline, true, 'centripetal').getSpacedPoints(PALM_SEGMENTS)
    const pos = this.palm.geometry.attributes.position as THREE.BufferAttribute
    const M = PALM_SEGMENTS
    const perFace = PALM_RINGS.length * M + 1
    const t = PALM_HALF_THICKNESS
    const p = new THREE.Vector3()
    for (let face = 0; face < 2; face++) {
      const side = face === 0 ? 1 : -1
      PALM_RINGS.forEach(([shrink, lift], r) => {
        for (let k = 0; k < M; k++) {
          p.copy(smooth[k]).sub(centre).multiplyScalar(shrink).add(centre).addScaledVector(normal, side * t * lift)
          pos.setXYZ(face * perFace + r * M + k, p.x, p.y, p.z)
        }
      })
      p.copy(centre).addScaledVector(normal, side * t * PALM_DOME)
      pos.setXYZ(face * perFace + PALM_RINGS.length * M, p.x, p.y, p.z)
    }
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
    placeLimb(this.upperArm, elbow, shoulder, UPPER_ARM_RADIUS)
    this.elbow.position.copy(elbow)
    this.elbow.scale.setScalar(UPPER_ARM_RADIUS)
  }
}
