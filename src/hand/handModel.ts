import * as THREE from 'three'
import { CAMERA_ASPECT, HAND_DISTANCE, HAND_SIZE } from '../config'
import type { Landmark, Vec2 } from '../types'

/** Parent of each landmark 1..20 (MediaPipe hand topology) → 20 bones. */
const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]
const TIPS = [8, 12]
const NAIL_TIPS = [4, 8, 12, 16, 20]
/** How far up the proximal finger bones the webbing between fingers reaches. */
const WEB_REACH = 0.3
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
const NAIL = 0xf0b9a8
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

/** Palm-side skin is lighter and pinker; the back of the hand is tanner. Multiplies SKIN. */
const PALM_TINT = new THREE.Color(1.06, 0.95, 0.93)
const BACK_TINT = new THREE.Color(0.86, 0.73, 0.64)

/**
 * Tint each fragment by which way its surface faces: toward the palm side
 * (uPalmDir, camera space = the hand group's space) gets PALM_TINT, the rest
 * BACK_TINT, blended smoothly over the sides of fingers and forearm.
 */
function addPalmTone(mat: THREE.MeshPhysicalMaterial, palmDir: THREE.Vector3): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPalmDir = { value: palmDir }
    shader.uniforms.uPalmTint = { value: PALM_TINT }
    shader.uniforms.uBackTint = { value: BACK_TINT }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPalmDir;\nuniform vec3 uPalmTint;\nuniform vec3 uBackTint;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n  float palmK = smoothstep(-0.25, 0.35, dot(normalize(vNormal), uPalmDir));\n  diffuseColor.rgb *= mix(uBackTint, uPalmTint, palmK);',
      )
  }
  mat.customProgramCacheKey = () => 'hand-skin'
}

/**
 * Procedural skin detail (original, no image assets). Left half: the palm
 * (u from index to pinky side, v from wrist to finger webbing) with the main
 * creases; right half: the back of the hand with faint knuckle colour and veins.
 */
function creaseTexture(): THREE.DataTexture {
  const W = 256
  const H = 128
  const data = new Uint8Array(W * H * 4)
  type Curve = { a: [number, number]; b: [number, number]; c: [number, number]; width: number; depth: number }
  const palm: Curve[] = [
    { a: [1.0, 0.66], b: [0.62, 0.6], c: [0.3, 0.76], width: 0.018, depth: 0.28 }, // heart line
    { a: [0.06, 0.6], b: [0.45, 0.53], c: [0.82, 0.43], width: 0.017, depth: 0.25 }, // head line
    { a: [0.09, 0.58], b: [-0.04, 0.28], c: [0.27, 0.04], width: 0.018, depth: 0.27 }, // life line
    { a: [0.12, 0.03], b: [0.5, 0.0], c: [0.88, 0.04], width: 0.016, depth: 0.2 }, // wrist crease
    { a: [0.55, 0.12], b: [0.58, 0.35], c: [0.52, 0.56], width: 0.013, depth: 0.1 }, // faint fate line
    { a: [0.1, 0.86], b: [0.2, 0.84], c: [0.32, 0.87], width: 0.013, depth: 0.14 }, // finger-base creases
    { a: [0.38, 0.88], b: [0.48, 0.86], c: [0.58, 0.88], width: 0.013, depth: 0.14 },
    { a: [0.64, 0.86], b: [0.73, 0.84], c: [0.82, 0.86], width: 0.013, depth: 0.14 },
  ]
  const veins: Curve[] = [
    { a: [0.3, 0.75], b: [0.38, 0.4], c: [0.48, 0.05], width: 0.012, depth: 0.1 },
    { a: [0.68, 0.72], b: [0.58, 0.38], c: [0.55, 0.05], width: 0.012, depth: 0.1 },
  ]
  const dist = (u: number, v: number, k: Curve) => {
    // Distance to the quadratic Bézier, as a chain of short straight segments.
    const at = (t: number): [number, number] => {
      const m = 1 - t
      return [m * m * k.a[0] + 2 * m * t * k.b[0] + t * t * k.c[0], m * m * k.a[1] + 2 * m * t * k.b[1] + t * t * k.c[1]]
    }
    let best = Infinity
    let [px, py] = at(0)
    for (let i = 1; i <= 32; i++) {
      const [qx, qy] = at(i / 32)
      const dx = qx - px
      const dy = qy - py
      const s = Math.max(0, Math.min(1, ((u - px) * dx + (v - py) * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, (px + s * dx - u) ** 2 + (py + s * dy - v) ** 2)
      px = qx
      py = qy
    }
    return Math.sqrt(best)
  }
  const knuckles = [0.14, 0.39, 0.62, 0.86]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const back = x >= W / 2
      const u = ((x % (W / 2)) + 0.5) / (W / 2)
      const v = (y + 0.5) / H
      let r = 1
      let g = 1
      let b = 1
      if (!back) {
        let dark = 0
        for (const k of palm) dark = Math.max(dark, k.depth * Math.exp(-((dist(u, v, k) / k.width) ** 2)))
        r -= dark * 0.75
        g -= dark
        b -= dark
      } else {
        let blush = 0
        for (const ku of knuckles) blush = Math.max(blush, Math.exp(-(((u - ku) / 0.06) ** 2 + ((v - 0.9) / 0.06) ** 2)))
        r -= blush * 0.02
        g -= blush * 0.1
        b -= blush * 0.08
        let vein = 0
        for (const k of veins) vein = Math.max(vein, k.depth * Math.exp(-((dist(u, v, k) / k.width) ** 2)))
        r -= vein
        g -= vein * 0.8
        b -= vein * 0.3
      }
      const o = (y * W + x) * 4
      data[o] = Math.round(255 * r)
      data[o + 1] = Math.round(255 * g)
      data[o + 2] = Math.round(255 * b)
      data[o + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, W, H)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** Soft, warm skin: physical material with a reddish sheen and a faint warm glow from within. */
function skinMaterial(palmDir: THREE.Vector3, emissive = 0x40160a, emissiveIntensity = 0.25): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: SKIN,
    roughness: 0.55,
    sheen: 0.6,
    sheenRoughness: 0.45,
    sheenColor: SKIN_SHEEN,
    emissive,
    emissiveIntensity,
  })
  addPalmTone(mat, palmDir)
  return mat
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
  /** Skin tints, exposed for tests. */
  static readonly PALM_TINT = PALM_TINT
  static readonly BACK_TINT = BACK_TINT
  /** Direction the palm faces, in camera space (shared shader uniform). */
  readonly palmDir = new THREE.Vector3(0, 0, 1)
  private readonly tipMaterial: THREE.MeshPhysicalMaterial
  private readonly local = Array.from({ length: 21 }, () => new THREE.Vector3())

  constructor() {
    const skin = skinMaterial(this.palmDir)
    this.tipMaterial = skinMaterial(this.palmDir, 0xffc040, 0)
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
    palmGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * perFace * 2), 2))
    palmGeo.setIndex(idx)
    const palmSkin = skinMaterial(this.palmDir)
    palmSkin.map = creaseTexture()
    this.palm = new THREE.Mesh(palmGeo, palmSkin)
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
    this.palmDir.copy(normal)
    // Outline: wrist, thumb base, outer index knuckle, the webbing between the
    // fingers (part way up the proximal bones), outer pinky knuckle, hypothenar.
    const web = (a: number, b: number) => L[a].clone().lerp(L[a + 1], WEB_REACH).lerp(L[b].clone().lerp(L[b + 1], WEB_REACH), 0.5)
    const outer = (i: number, inner: number) => L[i].clone().addScaledVector(L[i].clone().sub(L[inner]).normalize(), RADIUS[i] * 0.8)
    const outline = [L[0].clone(), L[1].clone(), L[2].clone(), outer(5, 9), web(5, 9), web(9, 13), web(13, 17), outer(17, 13)]
    const centre = [0, 1, 2, 5, 9, 13, 17].reduce((c, i) => c.add(L[i]), new THREE.Vector3()).divideScalar(7)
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
    // Crease-map coordinates: u across from the index to the pinky side, v from the wrist up.
    const uv = this.palm.geometry.attributes.uv as THREE.BufferAttribute
    const across = L[17].clone().sub(L[5])
    across.addScaledVector(normal, -across.dot(normal)).normalize()
    const up = new THREE.Vector3().crossVectors(normal, across)
    if (up.dot(L[9].clone().sub(L[0])) < 0) up.negate()
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity
    for (const q of smooth) {
      const du = q.clone().sub(centre).dot(across)
      const dv = q.clone().sub(centre).dot(up)
      uMin = Math.min(uMin, du); uMax = Math.max(uMax, du); vMin = Math.min(vMin, dv); vMax = Math.max(vMax, dv)
    }
    const setUv = (i: number, q: THREE.Vector3, face: number) => {
      const d = q.clone().sub(centre)
      const u = THREE.MathUtils.clamp((d.dot(across) - uMin) / Math.max(uMax - uMin, 1e-6), 0, 1)
      const v = THREE.MathUtils.clamp((d.dot(up) - vMin) / Math.max(vMax - vMin, 1e-6), 0, 1)
      uv.setXY(i, face * 0.5 + u * 0.5, v)
    }
    for (let face = 0; face < 2; face++) {
      const side = face === 0 ? 1 : -1
      PALM_RINGS.forEach(([shrink, lift], r) => {
        for (let k = 0; k < M; k++) {
          p.copy(smooth[k]).sub(centre).multiplyScalar(shrink).add(centre)
          setUv(face * perFace + r * M + k, p, face)
          p.addScaledVector(normal, side * t * lift)
          pos.setXYZ(face * perFace + r * M + k, p.x, p.y, p.z)
        }
      })
      setUv(face * perFace + PALM_RINGS.length * M, centre, face)
      p.copy(centre).addScaledVector(normal, side * t * PALM_DOME)
      pos.setXYZ(face * perFace + PALM_RINGS.length * M, p.x, p.y, p.z)
    }
    uv.needsUpdate = true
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
