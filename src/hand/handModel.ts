import * as THREE from 'three'
import { CAMERA_ASPECT, HAND_DISTANCE, HAND_SIZE } from '../config'
import type { Landmark, Vec2 } from '../types'

/** Parent of each landmark 1..20 (MediaPipe hand topology) → 20 bones. */
const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]
/** Palm outline used for the flat palm polygon. */
const PALM = [0, 1, 5, 9, 13, 17]
const TIPS = [8, 12]
/** The landmark that sits exactly on the screen point (index fingertip). */
const ANCHOR = 8

const SKIN = 0xe0ac85
const BONE_RADIUS = 0.009
const JOINT_RADIUS = 0.011
const GLOW_INTENSITY = 2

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

/** Low-poly 3D hand driven by MediaPipe landmarks, drawn in front of the FPP camera. */
export class HandModel {
  readonly group = new THREE.Group()
  readonly bones: THREE.Mesh[] = []
  /** Forearm (skin) from the wrist to the elbow, the sleeve over it, and the upper arm to the shoulder. */
  readonly forearm: THREE.Mesh
  readonly sleeve: THREE.Mesh
  readonly upperArm: THREE.Mesh
  readonly elbow: THREE.Mesh
  private readonly cuff: THREE.Mesh
  private readonly joints: THREE.Mesh[] = []
  private readonly palm: THREE.Mesh
  private readonly tipMaterial: THREE.MeshStandardMaterial
  private readonly local = Array.from({ length: 21 }, () => new THREE.Vector3())

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: SKIN, flatShading: true })
    this.tipMaterial = new THREE.MeshStandardMaterial({ color: SKIN, flatShading: true, emissive: 0xffc040, emissiveIntensity: 0 })
    const boneGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1).translate(0, 0.5, 0)
    const jointGeo = new THREE.IcosahedronGeometry(1, 0)
    for (let i = 0; i < 21; i++) {
      const j = new THREE.Mesh(jointGeo, TIPS.includes(i) ? this.tipMaterial : skin)
      j.scale.setScalar(JOINT_RADIUS)
      this.joints.push(j)
      this.group.add(j)
      if (i > 0) {
        const b = new THREE.Mesh(boneGeo, skin)
        this.bones.push(b)
        this.group.add(b)
      }
    }
    const palmGeo = new THREE.BufferGeometry()
    palmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM.length * 3), 3))
    const idx: number[] = []
    for (let i = 1; i < PALM.length - 1; i++) idx.push(0, i, i + 1)
    palmGeo.setIndex(idx)
    this.palm = new THREE.Mesh(palmGeo, new THREE.MeshStandardMaterial({ color: SKIN, flatShading: true, side: THREE.DoubleSide }))
    this.group.add(this.palm)

    const cloth = new THREE.MeshStandardMaterial({ color: SLEEVE, flatShading: true })
    const limbGeo = new THREE.CylinderGeometry(1.25, 1, 1, 6, 1).translate(0, 0.5, 0)
    this.forearm = new THREE.Mesh(limbGeo, skin)
    this.sleeve = new THREE.Mesh(limbGeo, cloth)
    this.upperArm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0), cloth)
    this.elbow = new THREE.Mesh(jointGeo, cloth)
    this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: CUFF, flatShading: true }))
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
      b.scale.set(BONE_RADIUS, Math.max(len, 1e-4), BONE_RADIUS)
      if (len > 1e-6) b.quaternion.setFromUnitVectors(UP, v.divideScalar(len))
    }
    this.updateArm(camera)

    const pos = this.palm.geometry.attributes.position as THREE.BufferAttribute
    PALM.forEach((li, k) => pos.setXYZ(k, this.local[li].x, this.local[li].y, this.local[li].z))
    pos.needsUpdate = true
    this.palm.geometry.computeVertexNormals()
    this.palm.geometry.computeBoundingSphere()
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

    placeLimb(this.forearm, wrist, elbow, FOREARM_RADIUS)
    const sleeveStart = wrist.clone().lerp(elbow, SLEEVE_FROM)
    placeLimb(this.sleeve, sleeveStart, elbow, SLEEVE_RADIUS * 0.85)
    placeLimb(this.cuff, sleeveStart, sleeveStart.clone().lerp(elbow, 0.12), SLEEVE_RADIUS * 1.15)
    placeLimb(this.upperArm, elbow, shoulder, UPPER_ARM_RADIUS)
    this.elbow.position.copy(elbow)
    this.elbow.scale.setScalar(UPPER_ARM_RADIUS * 1.05)
  }
}
